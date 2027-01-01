// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Diagsmith - Diagram Contract CLI: palettes / presets / init / inherit (from Vismith) / validate. Zero dependencies.
import path from 'node:path';
import fs from 'node:fs/promises';
import { SKILL_ROOT, runMain } from './lib/cli.mjs';
import { parseColor, contrastRatio, fmtRatio, ensureContrast, mixHex, relativeLuminance } from './lib/colors.mjs';

const DEFAULT_FONTS = {
  title: '"Noto Serif SC", "Songti SC", Georgia, "Times New Roman", serif',
  sans: '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  mono: '"SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace',
  fontSource: 'system'
};

function usage() {
  return [
    'Diagsmith 图表设计契约工具（零依赖 Node ESM）。',
    '',
    '用法：',
    '  node scripts/contract.mjs palettes [--tone light|dark] [--json]',
    '  node scripts/contract.mjs roll [--tone light|dark] [--dir <项目目录>] [--record] [--json]',
    '  node scripts/contract.mjs presets [--json]',
    '  node scripts/contract.mjs init --dir <项目目录> [--palette <id>] [--preset <id>] [--force]',
    '  node scripts/contract.mjs inherit --vismith <path/to/.vismith/contract.json> --dir <项目目录> [--preset <id>] [--force]',
    '  node scripts/contract.mjs validate <path/to/.diagsmith/contract.json> [--json]'
  ].join('\n');
}

async function loadJson(p) {
  return JSON.parse(await fs.readFile(p, 'utf8'));
}

function getOpt(args, name, fallback = null) {
  const idx = args.indexOf(name);
  return idx !== -1 && idx + 1 < args.length ? args[idx + 1] : fallback;
}

export function validateContractObject(c) {
  const errors = [];
  const warnings = [];
  if (!c || typeof c !== 'object') return { ok: false, errors: ['契约必须为 JSON 对象'], warnings };
  if (c.version !== '1.0') errors.push('version 必须为 "1.0"');
  if (!c.project || typeof c.project !== 'string') errors.push('缺少 project 名称');
  const p = c.palette || {};
  for (const k of ['id', 'tone', 'paper', 'paper2', 'ink', 'muted', 'rule', 'accent', 'accentTint', 'link']) {
    if (!p[k]) errors.push(`palette.${k} 缺失`);
  }
  if (p.tone && !['light', 'dark'].includes(p.tone)) errors.push('palette.tone 必须为 light 或 dark');

  const paper2 = parseColor(p.paper2);
  const ink = parseColor(p.ink);
  const muted = parseColor(p.muted);
  const accent = parseColor(p.accent);
  const accentTint = parseColor(p.accentTint);
  const link = parseColor(p.link);

  if (paper2 && ink) {
    const r = contrastRatio(ink, paper2);
    if (r < 4.5) errors.push(`ink/paper2 对比度不足：${fmtRatio(r)}（需 >= 4.5:1）`);
    else if (r < 7.0) warnings.push(`ink/paper2 对比度 ${fmtRatio(r)}，建议 >= 7.0:1 以提升图表清晰度`);
  }
  if (paper2 && muted) {
    const r = contrastRatio(muted, paper2);
    if (r < 4.5) errors.push(`muted/paper2 对比度不足：${fmtRatio(r)}（需 >= 4.5:1）`);
  }
  if (paper2 && accent) {
    const r = contrastRatio(accent, paper2);
    if (r < 4.5) errors.push(`accent/paper2 对比度不足：${fmtRatio(r)}（需 >= 4.5:1）`);
  }
  if (accentTint && accent) {
    const r = contrastRatio(accent, accentTint);
    if (r < 3.0) errors.push(`accent/accentTint 对比度不足：${fmtRatio(r)}（需 >= 3.0:1）`);
  }
  if (paper2 && link) {
    const r = contrastRatio(link, paper2);
    if (r < 4.5) errors.push(`link/paper2 对比度不足：${fmtRatio(r)}（需 >= 4.5:1）`);
  }

  const l = c.layout || {};
  if (![4, 8].includes(l.grid)) errors.push('layout.grid 必须为 4 或 8');
  if (!Number.isInteger(l.maxNodes) || l.maxNodes < 4 || l.maxNodes > 24) errors.push('layout.maxNodes 必须在 4..24');
  if (!Number.isInteger(l.maxFocal) || l.maxFocal < 1 || l.maxFocal > 3) errors.push('layout.maxFocal 必须在 1..3');
  if (!Array.isArray(c.invariants)) errors.push('invariants 必须为字符串数组');

  return { ok: errors.length === 0, errors, warnings };
}

export function buildInheritedContract(vismithContract, projectName, preset = 'doc-inline') {
  const colors = (vismithContract && vismithContract.tokens && vismithContract.tokens.colors) || {};
  const bg = colors.bg || colors.background || '#f7f6f2';
  const surface = colors.surface || colors.card || '#ffffff';
  const bgRgb = parseColor(bg) || { r: 247, g: 246, b: 242 };
  const tone = relativeLuminance(bgRgb) < 0.25 ? 'dark' : 'light';
  const paper = bg;
  const paper2 = surface;
  const rawInk = colors.text || colors.fg || (tone === 'dark' ? '#eef1f6' : '#1f2430');
  const rawMuted = colors.muted || colors.textMuted || (tone === 'dark' ? '#a3adbd' : '#525b6c');
  const rawAccent = colors.accent || colors.primary || (tone === 'dark' ? '#f28b50' : '#b83f1d');
  const rawRule = colors.border || (tone === 'dark' ? '#353c4a' : '#d5d8de');
  const rawLink = colors.info || colors.link || (tone === 'dark' ? '#6db4f2' : '#1f5b8f');

  const inkCal = ensureContrast(rawInk, paper2, 7.0);
  const mutedCal = ensureContrast(rawMuted, paper2, 4.5);
  const accentCal = ensureContrast(rawAccent, paper2, 4.5);
  const linkCal = ensureContrast(rawLink, paper2, 4.5);
  const accentTint = mixHex(accentCal.hex, paper2, tone === 'dark' ? 0.18 : 0.10);
  const soft = mixHex(mutedCal.hex, paper2, 0.82);

  const typo = (vismithContract && vismithContract.tokens && vismithContract.tokens.typography) || {};
  const adjustments = [];
  if (inkCal.adjusted) adjustments.push(`ink ${rawInk} -> ${inkCal.hex}`);
  if (mutedCal.adjusted) adjustments.push(`muted ${rawMuted} -> ${mutedCal.hex}`);
  if (accentCal.adjusted) adjustments.push(`accent ${rawAccent} -> ${accentCal.hex}`);
  if (linkCal.adjusted) adjustments.push(`link ${rawLink} -> ${linkCal.hex}`);

  return {
    contract: {
      version: '1.0',
      project: projectName || vismithContract.project || 'project',
      source: { kind: 'vismith', ref: '.vismith/contract.json' },
      palette: {
        id: 'vismith-' + (vismithContract.palette || tone),
        tone,
        paper, paper2,
        ink: inkCal.hex,
        muted: mutedCal.hex,
        soft,
        rule: rawRule,
        accent: accentCal.hex,
        accentTint,
        link: linkCal.hex
      },
      typography: {
        title: typo.heading || typo.display || DEFAULT_FONTS.title,
        sans: typo.body || typo.sans || DEFAULT_FONTS.sans,
        mono: typo.mono || DEFAULT_FONTS.mono,
        fontSource: 'system'
      },
      layout: {
        grid: 4,
        maxNodes: 9,
        maxArrows: 12,
        maxFocal: 2,
        defaultPreset: preset
      },
      invariants: [
        'no-shadows',
        'orthogonal-connectors-only',
        'max-2-focal-elements',
        'accessible-svg-title-desc',
        'offline-self-contained'
      ]
    },
    adjustments
  };
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const asJson = args.includes('--json');
  if (!cmd || cmd === '--help' || cmd === '-h') {
    console.log(usage());
    return 0;
  }

  const palettes = await loadJson(path.join(SKILL_ROOT, 'assets', 'palettes.json'));
  const presets = await loadJson(path.join(SKILL_ROOT, 'assets', 'presets.json'));

  if (cmd === 'palettes') {
    const tone = getOpt(args, '--tone');
    const list = tone ? palettes.filter((p) => p.tone === tone) : palettes;
    if (asJson) console.log(JSON.stringify(list, null, 2));
    else for (const p of list) console.log(`${p.id.padEnd(20)} [${p.tone.padEnd(5)}] ${p.name}  (paper=${p.paper} accent=${p.accent})`);
    return 0;
  }

  if (cmd === 'roll') {
    const tone = getOpt(args, '--tone');
    const dir = getOpt(args, '--dir', process.cwd());
    const record = args.includes('--record');
    const recentPath = path.join(dir, '.diagsmith', 'recent.json');
    let recent = [];
    try { recent = JSON.parse(await fs.readFile(recentPath, 'utf8')); } catch {}
    const pool = tone ? palettes.filter((p) => p.tone === tone) : palettes;
    const fresh = pool.filter((p) => !recent.slice(-4).includes(p.id));
    const candidates = fresh.length ? fresh : pool;
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    if (record) {
      await fs.mkdir(path.dirname(recentPath), { recursive: true });
      const next = [...recent.filter((x) => x !== picked.id), picked.id].slice(-8);
      await fs.writeFile(recentPath, JSON.stringify(next, null, 2) + '\n', 'utf8');
    }
    if (asJson) console.log(JSON.stringify({ picked, avoided: recent.slice(-4) }, null, 2));
    else console.log(`抽中色板：${picked.id} [${picked.tone}] ${picked.name}（paper=${picked.paper} accent=${picked.accent}）`);
    return 0;
  }

  if (cmd === 'presets') {
    if (asJson) console.log(JSON.stringify(presets, null, 2));
    else for (const [id, p] of Object.entries(presets)) console.log(`${id.padEnd(16)} ${p.width}x${p.height}  ${p.label}`);
    return 0;
  }

  if (cmd === 'init') {
    const dir = getOpt(args, '--dir', process.cwd());
    const palId = getOpt(args, '--palette', 'editorial-stone');
    const preset = getOpt(args, '--preset', 'doc-inline');
    const force = args.includes('--force');
    const pal = palettes.find((p) => p.id === palId);
    if (!pal) throw new Error(`未找到色板：${palId}`);
    if (!presets[preset]) throw new Error(`未找到尺寸预设：${preset}`);

    const outDir = path.join(dir, '.diagsmith');
    const outPath = path.join(outDir, 'contract.json');
    if (!force) {
      try { await fs.access(outPath); throw new Error(`已存在 ${outPath}，如需覆盖请加 --force`); } catch (e) { if (e.message.includes('已存在')) throw e; }
    }
    const contract = {
      version: '1.0',
      project: path.basename(path.resolve(dir)),
      source: { kind: 'palette', ref: pal.id },
      palette: {
        id: pal.id, tone: pal.tone,
        paper: pal.paper, paper2: pal.paper2, ink: pal.ink,
        muted: pal.muted, soft: pal.soft, rule: pal.rule,
        accent: pal.accent, accentTint: pal.accentTint, link: pal.link
      },
      typography: { ...DEFAULT_FONTS },
      layout: { grid: 4, maxNodes: 9, maxArrows: 12, maxFocal: 2, defaultPreset: preset },
      invariants: ['no-shadows', 'orthogonal-connectors-only', 'max-2-focal-elements', 'accessible-svg-title-desc', 'offline-self-contained']
    };
    const v = validateContractObject(contract);
    if (!v.ok) throw new Error('生成契约校验失败：' + v.errors.join('; '));
    await fs.mkdir(outDir, { recursive: true });
    await fs.writeFile(outPath, JSON.stringify(contract, null, 2) + '\n', 'utf8');
    console.log(asJson ? JSON.stringify({ path: outPath, contract }, null, 2) : `已写入 ${outPath}（色板=${pal.id}，预设=${preset}）`);
    return 0;
  }

  if (cmd === 'inherit') {
    const vismithPath = getOpt(args, '--vismith');
    const dir = getOpt(args, '--dir', process.cwd());
    const preset = getOpt(args, '--preset', 'doc-inline');
    const force = args.includes('--force');
    if (!vismithPath) throw new Error('缺少 --vismith <path/to/.vismith/contract.json>');
    const vis = await loadJson(vismithPath);
    const outDir = path.join(dir, '.diagsmith');
    const outPath = path.join(outDir, 'contract.json');
    if (!force) {
      try { await fs.access(outPath); throw new Error(`已存在 ${outPath}，如需覆盖请加 --force`); } catch (e) { if (e.message.includes('已存在')) throw e; }
    }
    const { contract, adjustments } = buildInheritedContract(vis, path.basename(path.resolve(dir)), preset);
    const v = validateContractObject(contract);
    if (!v.ok) throw new Error('继承契约校验失败：' + v.errors.join('; '));
    await fs.mkdir(outDir, { recursive: true });
    await fs.writeFile(outPath, JSON.stringify(contract, null, 2) + '\n', 'utf8');
    if (asJson) console.log(JSON.stringify({ path: outPath, adjustments, contract }, null, 2));
    else {
      console.log(`已从 ${vismithPath} 继承并写入 ${outPath}`);
      if (adjustments.length) console.log('WCAG 对比度自动微调：' + adjustments.join(' | '));
    }
    return 0;
  }

  if (cmd === 'validate') {
    const target = args[1];
    if (!target) throw new Error('请指定契约文件路径');
    const c = await loadJson(target);
    const res = validateContractObject(c);
    if (asJson) console.log(JSON.stringify(res, null, 2));
    else {
      console.log(res.ok ? `OK: ${target} 校验通过` : `FAIL: ${target}`);
      for (const e of res.errors) console.error('  [error] ' + e);
      for (const w of res.warnings) console.log('  [warn]  ' + w);
    }
    return res.ok ? 0 : 1;
  }

  throw new Error(`未知子命令：${cmd}`);
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirect) runMain(main, 'diagsmith-contract');
