// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Wordsmith - Voice Contract CLI: registers / init / validate. Zero dependencies.
import path from 'node:path';
import fs from 'node:fs/promises';
import { SKILL_ROOT, runMain } from './lib/cli.mjs';

function usage() {
  return [
    'Wordsmith 中英双语文风契约工具（零依赖 Node ESM）。',
    '',
    '用法：',
    '  node scripts/contract.mjs registers [--json]',
    '  node scripts/contract.mjs init --dir <项目目录> [--lang zh|en|bilingual] [--register tech-doc] [--force]',
    '  node scripts/contract.mjs validate <path/to/.wordsmith/contract.json> [--json]'
  ].join('\n');
}

function getOpt(args, name, fb = null) {
  const i = args.indexOf(name);
  return i !== -1 && i + 1 < args.length ? args[i + 1] : fb;
}

export function validateContractObject(c) {
  const errors = [];
  if (!c || typeof c !== 'object') return { ok: false, errors: ['契约必须为 JSON 对象'] };
  if (c.version !== '1.0') errors.push('version 必须为 "1.0"');
  if (!c.project) errors.push('缺少 project');
  if (!['zh', 'en', 'bilingual'].includes(c.language)) errors.push('language 必须为 zh | en | bilingual');
  if (!['tech-doc', 'editorial', 'social', 'work-msg', 'academic'].includes(c.register)) errors.push('register 无效');
  if (!c.protect || !Array.isArray(c.protect.glossary)) errors.push('protect.glossary 必须为数组');
  if (!c.thresholds || typeof c.thresholds.maxScore !== 'number') errors.push('thresholds.maxScore 缺失');
  if (!Array.isArray(c.invariants)) errors.push('invariants 必须为数组');
  return { ok: errors.length === 0, errors };
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const asJson = args.includes('--json');
  if (!cmd || cmd === '--help' || cmd === '-h') { console.log(usage()); return 0; }

  const registers = JSON.parse(await fs.readFile(path.join(SKILL_ROOT, 'assets', 'registers.json'), 'utf8'));

  if (cmd === 'registers') {
    if (asJson) console.log(JSON.stringify(registers, null, 2));
    else for (const [id, r] of Object.entries(registers)) console.log(`${id.padEnd(12)} [maxScore=${r.maxScore}] ${r.label} — ${r.tone}`);
    return 0;
  }

  if (cmd === 'init') {
    const dir = getOpt(args, '--dir', process.cwd());
    const language = getOpt(args, '--lang', 'bilingual');
    const register = getOpt(args, '--register', 'tech-doc');
    const force = args.includes('--force');
    if (!['zh', 'en', 'bilingual'].includes(language)) throw new Error(`无效语言：${language}`);
    if (!registers[register]) throw new Error(`无效语域：${register}`);

    const outDir = path.join(dir, '.wordsmith');
    const outPath = path.join(outDir, 'contract.json');
    if (!force) {
      try { await fs.access(outPath); throw new Error(`已存在 ${outPath}，如需覆盖请加 --force`); } catch (e) { if (e.message.includes('已存在')) throw e; }
    }
    const reg = registers[register];
    const contract = {
      version: '1.0',
      project: path.basename(path.resolve(dir)),
      language,
      register,
      voice: { audience: 'readers', tone: reg.tone, firstPerson: 'auto', sampleNotes: '' },
      protect: { glossary: [], allowWords: [], banWords: [] },
      thresholds: { maxScore: reg.maxScore, maxDashPer500Chars: 2.5 },
      invariants: ['preserve-direct-quotes-verbatim', 'preserve-numbers-and-dates', 'preserve-code-and-urls', 'zero-chatbot-residue']
    };
    await fs.mkdir(outDir, { recursive: true });
    await fs.writeFile(outPath, JSON.stringify(contract, null, 2) + '\n', 'utf8');
    console.log(asJson ? JSON.stringify({ path: outPath, contract }, null, 2) : `已写入 ${outPath}（lang=${language}, register=${register}）`);
    return 0;
  }

  if (cmd === 'validate') {
    const target = args[1];
    if (!target) throw new Error('请指定契约文件路径');
    const c = JSON.parse(await fs.readFile(target, 'utf8'));
    const res = validateContractObject(c);
    if (asJson) console.log(JSON.stringify(res, null, 2));
    else {
      console.log(res.ok ? `OK: ${target} 校验通过` : `FAIL: ${target}`);
      for (const e of res.errors) console.error('  [error] ' + e);
    }
    return res.ok ? 0 : 1;
  }

  throw new Error(`未知子命令：${cmd}`);
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirect) runMain(main, 'wordsmith-contract');
