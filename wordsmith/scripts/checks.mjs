// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Wordsmith - 12 deterministic ZH+EN bilingual AI-smell checks (WS-01 ~ WS-12) + quantified aiScore. Zero dependencies.
import path from 'node:path';
import fs from 'node:fs/promises';
import { SKILL_ROOT, runMain } from './lib/cli.mjs';
import { analyzeDocument, lineOf } from './lib/prose-mask.mjs';

function usage() {
  return [
    'Wordsmith v0.2 中英双语 AI 味与文风检查器（WS-01 ~ WS-15，自动屏蔽代码块与直接引语，零依赖）。',
    '',
    '用法：',
    '  node scripts/checks.mjs <file.md|file.txt> [options]',
    '',
    '选项：',
    '  --contract <path>   加载 .wordsmith/contract.json（自定义术语白名单/禁用词与分数阈值）',
    '  --compare <before>  对比改写前原稿，输出 aiScore 降噪差值',
    '  --json              输出结构化 JSON（含 aiScore 0-100 与句长节奏指标）',
    '  --format sarif      输出 SARIF 2.1.0',
    '  --strict            存在 error 或 aiScore 超出契约阈值时以退出码 1 结束'
  ].join('\n');
}

function summarize(findings) {
  let errors = 0, warnings = 0, certain = 0, heuristic = 0;
  for (const f of findings) {
    if (f.severity === 'error') errors++; else warnings++;
    if (f.confidence === 'certain') certain++; else heuristic++;
  }
  return { total: findings.length, errors, warnings, certain, heuristic };
}

export async function checkProse(rawText, filePath, opts = {}) {
  const lex = JSON.parse(await fs.readFile(path.join(SKILL_ROOT, 'assets', 'lexicons.json'), 'utf8'));
  const contract = opts.contract || null;
  const allowSet = new Set((contract?.protect?.allowWords || []).map((w) => w.toLowerCase()));
  const banWords = contract?.protect?.banWords || [];

  const { masked } = analyzeDocument(rawText);
  const findings = [];
  const add = (rule, severity, confidence, line, message, fix = '', weight = 8) => {
    findings.push({ rule, severity, confidence, file: filePath, line: line || 1, message, fix, _w: weight });
  };

  // WS-01: Chatbot residue (ZH + EN)
  for (const pat of lex.chatbotResidue) {
    const re = new RegExp(pat, 'gi');
    let m;
    while ((m = re.exec(masked)) !== null) {
      add('WS-01', 'error', 'certain', lineOf(masked, m.index),
        `检测到聊天机器人残渣："${m[0].trim()}"`,
        '直接删除对话包装，保留独立正文内容', 18);
    }
  }

  // WS-02: Chinese staged contrasts, macro openers, forced moral closers
  for (const pat of lex.zhStagedPatterns) {
    const re = new RegExp(pat, 'g');
    let m;
    while ((m = re.exec(masked)) !== null) {
      add('WS-02', 'error', 'certain', lineOf(masked, m.index),
        `命中中文套路化表达："${m[0].slice(0, 40)}"`,
        '删掉假转折/时代大帽/强行升华句，直接用具体事实与动词表述', 12);
    }
  }

  // WS-03: Chinese stock AI/buzzword clusters (weak alone -> escalate when >=2 hits)
  const zhHits = [];
  for (const word of lex.zhStockWords) {
    if (allowSet.has(word.toLowerCase())) continue;
    let idx = masked.indexOf(word);
    while (idx !== -1) {
      zhHits.push({ word, line: lineOf(masked, idx) });
      idx = masked.indexOf(word, idx + word.length);
    }
  }
  if (zhHits.length >= 2) {
    const sev = zhHits.length >= 3 ? 'error' : 'warning';
    const uniq = [...new Set(zhHits.map((h) => h.word))];
    add('WS-03', sev, zhHits.length >= 3 ? 'certain' : 'heuristic', zhHits[0].line,
      `中文 AI/空洞热词聚集（命中 ${zhHits.length} 次：${uniq.slice(0, 6).join('、')}）`,
      '把抽象黑话替换为具体动作、对象或量化结果', Math.min(28, zhHits.length * 6));
  }

  // WS-04: Chinese nested 的-chain translationese & stacked hedges
  const deChainRe = /[\u4e00-\u9fff]{1,10}的[\u4e00-\u9fff、]{1,12}的[\u4e00-\u9fff、]{1,12}的[\u4e00-\u9fff]{2,8}/g;
  let dm;
  while ((dm = deChainRe.exec(masked)) !== null) {
    add('WS-04', 'warning', 'heuristic', lineOf(masked, dm.index),
      `检测到三重「的」字欧化长定语："${dm[0].slice(0, 36)}"`,
      '拆成两个短句，把定语转化为动词短语', 7);
  }
  const zhHedgeRe = /(?:在某种程度上|某种意义上).{0,6}(?:或许|可能|也许)/g;
  let hm;
  while ((hm = zhHedgeRe.exec(masked)) !== null) {
    add('WS-04', 'warning', 'heuristic', lineOf(masked, hm.index),
      `中文限定词堆叠："${hm[0]}"`,
      '合并为一个诚实、准确的限定词', 5);
  }

  // WS-05: English Not-X-but-Y, staged openers, one-line closers, stacked hedges
  for (const pat of lex.enStagedPatterns) {
    const re = new RegExp(pat, 'gi');
    let m;
    while ((m = re.exec(masked)) !== null) {
      add('WS-05', 'error', 'certain', lineOf(masked, m.index),
        `English staged AI phrasing: "${m[0].trim().slice(0, 50)}"`,
        'State the point directly without phantom contrast or dramatic staging', 12);
    }
  }

  // WS-06: English stock AI word clusters (weak alone -> flag when >= 2)
  const enHits = [];
  for (const word of lex.enStockWords) {
    if (allowSet.has(word.toLowerCase())) continue;
    const re = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
    let m;
    while ((m = re.exec(masked)) !== null) {
      enHits.push({ word: m[0].toLowerCase(), line: lineOf(masked, m.index) });
    }
  }
  if (enHits.length >= 2) {
    const sev = enHits.length >= 3 ? 'error' : 'warning';
    const uniq = [...new Set(enHits.map((h) => h.word))];
    add('WS-06', sev, enHits.length >= 3 ? 'certain' : 'heuristic', enHits[0].line,
      `English stock AI vocabulary cluster (${enHits.length} hits: ${uniq.slice(0, 6).join(', ')})`,
      'Replace inflated abstract words with plain, concrete nouns and verbs', Math.min(28, enHits.length * 6));
  }

  // WS-07: English shallow -ing participial commentary
  for (const pat of lex.enShallowIng) {
    const re = new RegExp(pat, 'gi');
    let m;
    while ((m = re.exec(masked)) !== null) {
      add('WS-07', 'warning', 'heuristic', lineOf(masked, m.index),
        `Shallow participial commentary "${m[0].trim()}"`,
        'Cut the tacked-on interpretation unless it states a concrete consequence', 7);
    }
  }

  // WS-08: Bold-label bullet spam (3+ consecutive "- **Label:** ...")
  const lines = masked.split(/\r?\n/);
  let boldBulletRun = 0, runStart = 1;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*[-*]\s+\*\*[^*\r\n]{1,28}[:：]?\*\*\s*[:：]?/.test(lines[i])) {
      if (boldBulletRun === 0) runStart = i + 1;
      boldBulletRun++;
    } else {
      if (boldBulletRun >= 3) {
        add('WS-08', 'warning', 'heuristic', runStart,
          `连续 ${boldBulletRun} 条列表采用「- **加粗标签：**」模板格式`,
          '如果标签只是复述条目内容，改为自然段落或去掉冗余加粗前缀', 8);
      }
      boldBulletRun = 0;
    }
  }
  if (boldBulletRun >= 3) {
    add('WS-08', 'warning', 'heuristic', runStart,
      `连续 ${boldBulletRun} 条列表采用「- **加粗标签：**」模板格式`,
      '如果标签只是复述条目内容，改为自然段落或去掉冗余加粗前缀', 8);
  }

  // WS-09: Decorative emoji headings in non-social registers
  const emojiHeadingLines = [];
  const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (let i = 0; i < lines.length; i++) {
    if (/^#{1,6}\s+/.test(lines[i]) && EMOJI_RE.test(lines[i])) emojiHeadingLines.push(i + 1);
  }
  if (emojiHeadingLines.length >= 2 && contract?.register !== 'social') {
    add('WS-09', 'warning', 'heuristic', emojiHeadingLines[0],
      `发现 ${emojiHeadingLines.length} 个带装饰 Emoji 的标题`,
      '技术与正式文档去掉装饰性标题图标，让标题文字本身承担导航职责', 6);
  }

  // WS-10: Dash overload (—— or —)
  const cleanChars = masked.replace(/\s+/g, '').length;
  const dashCount = (masked.match(/——|—/g) || []).length;
  const maxDashPer500 = contract?.thresholds?.maxDashPer500Chars ?? 2.5;
  if (dashCount >= 3 && cleanChars > 0 && (dashCount / (cleanChars / 500)) > maxDashPer500) {
    add('WS-10', 'warning', 'heuristic', 1,
      `破折号出现 ${dashCount} 次（密度 ${(dashCount / (cleanChars / 500)).toFixed(1)} 次/500字），高于阈值 ${maxDashPer500}`,
      '把大部分破折号改写为逗号、括号、句号或明确连词，只保留真正需要停顿的一两处', 8);
  }

  // WS-11: Consecutive mechanical sentence openings & sentence rhythm metrics
  const sentences = masked
    .replace(/^#{1,6}\s+.*$/gm, '')
    .split(/(?<=[。！？.!?])\s+|\r?\n{2,}/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);
  const lengths = sentences.map((s) => s.length);
  const avgLen = lengths.length ? lengths.reduce((a, b) => a + b, 0) / lengths.length : 0;
  const stdLen = lengths.length >= 3
    ? Math.sqrt(lengths.reduce((a, b) => a + Math.pow(b - avgLen, 2), 0) / lengths.length)
    : null;

  let repeatRun = 1;
  for (let i = 1; i < sentences.length; i++) {
    const prevHead = sentences[i - 1].slice(0, 3).toLowerCase();
    const curHead = sentences[i].slice(0, 3).toLowerCase();
    if (prevHead === curHead && /[\u4e00-\u9fffA-Za-z]/.test(prevHead)) {
      repeatRun++;
      if (repeatRun === 3) {
        add('WS-11', 'warning', 'heuristic', 1,
          `检测到连续 3 句以上以相同开头 "${sentences[i].slice(0, 4)}..." 机械排比`,
          '合并同类动作或变换主语与起笔方式，打破模板节奏', 7);
      }
    } else {
      repeatRun = 1;
    }
  }

  // WS-12: Contract custom banned words
  for (const bw of banWords) {
    if (!bw) continue;
    const idx = masked.indexOf(bw);
    if (idx !== -1) {
      add('WS-12', 'error', 'certain', lineOf(masked, idx),
        `命中项目契约禁用词："${bw}"`,
        '按 .wordsmith/contract.json 约定替换为平实表述', 12);
    }
  }

  // WS-13: Heading repeated in the very next sentence ("## Uptime\n\nUptime is critical.")
  for (let i = 0; i < lines.length - 1; i++) {
    const hm = /^#{1,6}\s+(.+)$/.exec(lines[i].trim());
    if (!hm) continue;
    const headWord = hm[1].replace(/[^\u4e00-\u9fffA-Za-z0-9]/g, '').toLowerCase();
    if (headWord.length < 2) continue;
    let nextIdx = i + 1;
    while (nextIdx < lines.length && !lines[nextIdx].trim()) nextIdx++;
    if (nextIdx >= lines.length) continue;
    const firstSent = lines[nextIdx].trim().split(/[。！？.!?]/)[0] || '';
    const normSent = firstSent.replace(/[^\u4e00-\u9fffA-Za-z0-9]/g, '').toLowerCase();
    if (normSent.startsWith(headWord) && /(?:非常重要|至关重要|很关键|is critical|is important|matters)/i.test(firstSent)) {
      add('WS-13', 'warning', 'heuristic', nextIdx + 1,
        `标题 "${hm[1].trim()}" 后的首句空洞复读标题："${firstSent.slice(0, 36)}"`,
        '删去空泛首句，直接给出事实、数据或结论', 7);
    }
  }

  // WS-14: Meta-narration about the document itself
  const metaRe = /(?:下文(?:表格|内容)?(?:详细)?(?:展示|对比|介绍)了|本文旨在(?:探讨|介绍)|the table below (?:compares|shows|summarizes)|this section (?:outlines|explores|discusses))/gi;
  let mm;
  while ((mm = metaRe.exec(masked)) !== null) {
    add('WS-14', 'warning', 'heuristic', lineOf(masked, mm.index),
      `文档元叙述："${mm[0]}"`,
      '去掉对文档自身结构的播报，直接切入主题内容', 6);
  }

  // WS-15: Half-width English punctuation sandwiched directly between Chinese characters
  const zhPunctRe = /[\u4e00-\u9fff][,?!;][\u4e00-\u9fff]/g;
  const punctHits = [];
  let pm;
  while ((pm = zhPunctRe.exec(masked)) !== null) punctHits.push({ text: pm[0], line: lineOf(masked, pm.index) });
  if (punctHits.length >= 2) {
    add('WS-15', 'warning', 'certain', punctHits[0].line,
      `中文句内混用半角标点 ${punctHits.length} 处（如 "${punctHits[0].text}"）`,
      '中文句子内部统一使用中文全角标点（，？！；）', 6);
  }

  const aiScore = Math.min(100, findings.reduce((acc, f) => acc + f._w, 0));
  const cleanFindings = findings.map(({ _w, ...rest }) => rest);
  return {
    findings: cleanFindings,
    summary: summarize(cleanFindings),
    metrics: {
      aiScore,
      maxAllowedScore: contract?.thresholds?.maxScore ?? 25,
      charCount: cleanChars,
      sentenceCount: sentences.length,
      avgSentenceLen: Math.round(avgLen * 10) / 10,
      sentenceLenStd: stdLen !== null ? Math.round(stdLen * 10) / 10 : null,
      dashCount
    }
  };
}

function toSarif(filePath, findings) {
  return {
    version: '2.1.0',
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    runs: [{
      tool: { driver: { name: 'wordsmith', version: '1.0.0' } },
      results: findings.map((f) => ({
        ruleId: f.rule,
        level: f.severity === 'error' ? 'error' : 'warning',
        message: { text: f.fix ? `${f.message}。建议：${f.fix}` : f.message },
        properties: { confidence: f.confidence },
        locations: [{ physicalLocation: { artifactLocation: { uri: path.basename(filePath) }, region: { startLine: f.line } } }]
      }))
    }]
  };
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('--help') || args.includes('-h')) { console.log(usage()); return 0; }
  const target = args.find((a) => !a.startsWith('--'));
  if (!target) throw new Error('请指定待检查的文本或 Markdown 文件');
  const getOpt = (n, fb = null) => { const i = args.indexOf(n); return i !== -1 && i + 1 < args.length ? args[i + 1] : fb; };
  const contractPath = getOpt('--contract');
  const comparePath = getOpt('--compare');
  const contract = contractPath ? JSON.parse(await fs.readFile(contractPath, 'utf8')) : null;

  const raw = await fs.readFile(target, 'utf8');
  const res = await checkProse(raw, target, { contract });
  if (comparePath) {
    const beforeRaw = await fs.readFile(comparePath, 'utf8');
    const beforeRes = await checkProse(beforeRaw, comparePath, { contract });
    res.comparison = {
      beforeScore: beforeRes.metrics.aiScore,
      afterScore: res.metrics.aiScore,
      delta: res.metrics.aiScore - beforeRes.metrics.aiScore
    };
  }
  const format = getOpt('--format');

  if (format === 'sarif') {
    console.log(JSON.stringify(toSarif(target, res.findings), null, 2));
  } else if (args.includes('--json')) {
    console.log(JSON.stringify({ file: target, ...res }, null, 2));
  } else {
    const cmpStr = res.comparison ? ` | 对比原稿 ${res.comparison.beforeScore} -> ${res.comparison.afterScore} (${res.comparison.delta >= 0 ? '+' : ''}${res.comparison.delta})` : '';
    console.log(`wordsmith checks: ${target} | aiScore=${res.metrics.aiScore}/100 (阈值 <= ${res.metrics.maxAllowedScore})${cmpStr} -> ${res.summary.errors} error, ${res.summary.warnings} warning`);
    for (const f of res.findings) {
      console.log(`  [${f.severity.toUpperCase()}/${f.confidence}] ${f.rule} L${f.line}: ${f.message}`);
      if (f.fix) console.log(`    -> ${f.fix}`);
    }
  }
  const overThreshold = res.metrics.aiScore > res.metrics.maxAllowedScore;
  return (args.includes('--strict') && (res.summary.errors > 0 || overThreshold)) ? 1 : 0;
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirect) runMain(main, 'wordsmith-checks');
