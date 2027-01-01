// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Wordsmith - before/after rewrite integrity gate (WD-01 ~ WD-05): protects quotes, numbers, code blocks, URLs, glossary. Zero deps.
import path from 'node:path';
import fs from 'node:fs/promises';
import { runMain } from './lib/cli.mjs';
import { analyzeDocument } from './lib/prose-mask.mjs';

function usage() {
  return [
    'Wordsmith 改写保真门禁（WD-01 ~ WD-05）：校验原稿与改写稿之间的引语、数字、代码、链接与保护术语零损。',
    '',
    '用法：',
    '  node scripts/verify-diff.mjs <before.md> <after.md> [--contract .wordsmith/contract.json] [--json] [--strict]'
  ].join('\n');
}

function countMap(arr) {
  const m = new Map();
  for (const x of arr) m.set(x, (m.get(x) || 0) + 1);
  return m;
}

export function verifyRewriteDiff(beforeText, afterText, opts = {}) {
  const b = analyzeDocument(beforeText);
  const a = analyzeDocument(afterText);
  const findings = [];
  const add = (rule, severity, confidence, message, fix = '') => findings.push({ rule, severity, confidence, message, fix });

  // WD-01: Direct quotes preserved verbatim
  for (const q of b.quotes) {
    if (!afterText.includes(q)) {
      add('WD-01', 'error', 'certain', `直接引语在改写后丢失或被改动：${q}`, '按原字原标点完整恢复直接引语');
    }
  }

  // WD-02: Numeric facts / dates / percentages / versions preserved
  const bNums = countMap(b.numbers);
  const aNums = countMap(a.numbers);
  for (const [tok, cnt] of bNums.entries()) {
    const afterCnt = aNums.get(tok) || 0;
    if (afterCnt < cnt) {
      add('WD-02', 'error', 'certain', `数值/日期/版本 "${tok}" 在原稿出现 ${cnt} 次，改写后仅剩 ${afterCnt} 次`, '核对是否误删或篡改了原文客观数据');
    }
  }

  // WD-03: Fenced code blocks preserved verbatim
  if (b.codeBlocks.length !== a.codeBlocks.length) {
    add('WD-03', 'error', 'certain', `代码块数量变化：原稿 ${b.codeBlocks.length} 个 -> 改写后 ${a.codeBlocks.length} 个`, '完整保留所有围栏代码块');
  } else {
    for (let i = 0; i < b.codeBlocks.length; i++) {
      if (b.codeBlocks[i] !== a.codeBlocks[i]) {
        add('WD-03', 'error', 'certain', `第 ${i + 1} 个代码块内容在改写过程中被意外修改`, '逐字符恢复原代码块');
      }
    }
  }

  // WD-04: Link URLs preserved
  for (const u of b.urls) {
    if (!a.urls.includes(u)) {
      add('WD-04', 'error', 'certain', `链接 URL 在改写后丢失或变更：${u}`, '恢复原链接地址');
    }
  }

  // WD-05: Contract glossary terms preserved
  const glossary = opts.contract?.protect?.glossary || [];
  for (const term of glossary) {
    if (!term) continue;
    if (beforeText.includes(term) && !afterText.includes(term)) {
      add('WD-05', 'error', 'certain', `契约保护术语 "${term}" 在改写后丢失`, '恢复项目固定术语写法');
    }
  }

  const errors = findings.filter((f) => f.severity === 'error').length;
  return {
    ok: errors === 0,
    findings,
    summary: { total: findings.length, errors, warnings: findings.length - errors },
    stats: {
      quotesChecked: b.quotes.length,
      numbersChecked: b.numbers.length,
      codeBlocksChecked: b.codeBlocks.length,
      urlsChecked: b.urls.length
    }
  };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length < 2 || args.includes('--help') || args.includes('-h')) { console.log(usage()); return 0; }
  const pos = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--contract');
  if (pos.length < 2) throw new Error('需要两个路径：<before> <after>');
  const cIdx = args.indexOf('--contract');
  const contract = cIdx !== -1 && args[cIdx + 1] ? JSON.parse(await fs.readFile(args[cIdx + 1], 'utf8')) : null;

  const beforeText = await fs.readFile(pos[0], 'utf8');
  const afterText = await fs.readFile(pos[1], 'utf8');
  const res = verifyRewriteDiff(beforeText, afterText, { contract });

  if (args.includes('--json')) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    console.log(`wordsmith verify-diff: ${res.ok ? 'PASS' : 'FAIL'} (${res.summary.errors} error) | quotes=${res.stats.quotesChecked} numbers=${res.stats.numbersChecked} code=${res.stats.codeBlocksChecked} urls=${res.stats.urlsChecked}`);
    for (const f of res.findings) {
      console.log(`  [${f.severity.toUpperCase()}/${f.confidence}] ${f.rule}: ${f.message}`);
      if (f.fix) console.log(`    -> ${f.fix}`);
    }
  }
  return (args.includes('--strict') && !res.ok) ? 1 : 0;
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirect) runMain(main, 'wordsmith-verify-diff');
