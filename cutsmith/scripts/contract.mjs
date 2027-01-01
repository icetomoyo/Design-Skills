// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Cutsmith - Video Contract CLI: profiles / rhythms / init / validate. Zero dependencies.
import path from 'node:path';
import fs from 'node:fs/promises';
import { SKILL_ROOT, runMain } from './lib/cli.mjs';

function usage() {
  return [
    'Cutsmith 视频剪辑契约工具（零依赖 Node ESM）。',
    '',
    '用法：',
    '  node scripts/contract.mjs profiles [--json]',
    '  node scripts/contract.mjs rhythms [--json]',
    '  node scripts/contract.mjs init --dir <项目目录> [--profile bilibili-16x9] [--rhythm documentary] [--force]',
    '  node scripts/contract.mjs validate <path/to/.cutsmith/contract.json> [--json]'
  ].join('\n');
}

function getOpt(args, name, fb = null) {
  const i = args.indexOf(name);
  return i !== -1 && i + 1 < args.length ? args[i + 1] : fb;
}

export function validateContractObject(c) {
  const errors = [];
  const warnings = [];
  if (!c || typeof c !== 'object') return { ok: false, errors: ['契约必须为 JSON 对象'], warnings };
  if (c.version !== '1.0') errors.push('version 必须为 "1.0"');
  if (!c.project || typeof c.project !== 'string') errors.push('缺少 project');
  const p = c.profile || {};
  if (!p.id || !Number.isInteger(p.width) || !Number.isInteger(p.height) || !p.fps) {
    errors.push('profile 必须包含 id / width / height / fps');
  }
  const validRhythms = ['elegiac', 'documentary', 'explainer', 'crisp-demo', 'energetic'];
  if (!validRhythms.includes(c.rhythm)) errors.push(`rhythm 必须为 ${validRhythms.join('|')} 之一`);
  if (!c.audio || typeof c.audio.targetLufs !== 'number') errors.push('audio.targetLufs 缺失');
  if (!c.subtitles || typeof c.subtitles.maxCharsPerLine !== 'number' || typeof c.subtitles.maxCps !== 'number') {
    errors.push('subtitles.maxCharsPerLine 与 maxCps 缺失');
  }
  if (!Array.isArray(c.transitions) || c.transitions.length === 0 || c.transitions.length > 4) {
    errors.push('transitions 必须为 1..4 项白名单数组');
  }
  if (!c.provenance || c.provenance.allowGenerativeApi !== false) {
    errors.push('provenance.allowGenerativeApi 必须显式为 false（本技能严禁生图/生视频 API）');
  }
  if (!Array.isArray(c.invariants)) errors.push('invariants 必须为数组');
  return { ok: errors.length === 0, errors, warnings };
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const asJson = args.includes('--json');
  if (!cmd || cmd === '--help' || cmd === '-h') { console.log(usage()); return 0; }

  const profiles = JSON.parse(await fs.readFile(path.join(SKILL_ROOT, 'assets', 'profiles.json'), 'utf8'));
  const rhythmData = JSON.parse(await fs.readFile(path.join(SKILL_ROOT, 'assets', 'rhythm-tables.json'), 'utf8'));

  if (cmd === 'profiles') {
    if (asJson) console.log(JSON.stringify(profiles, null, 2));
    else for (const [id, p] of Object.entries(profiles)) console.log(`${id.padEnd(18)} ${p.width}x${p.height}@${p.fps}fps (${p.aspect})  ${p.label}`);
    return 0;
  }

  if (cmd === 'rhythms') {
    if (asJson) console.log(JSON.stringify(rhythmData, null, 2));
    else for (const [id, r] of Object.entries(rhythmData.rhythms)) console.log(`${id.padEnd(14)} min=${r.minHoldSec}s base=${r.baseHoldSec}s max=${r.maxHoldSec}s  ${r.label}`);
    return 0;
  }

  if (cmd === 'init') {
    const dir = getOpt(args, '--dir', process.cwd());
    const profileId = getOpt(args, '--profile', 'bilibili-16x9');
    const rhythm = getOpt(args, '--rhythm', 'documentary');
    const force = args.includes('--force');
    const prof = profiles[profileId];
    if (!prof) throw new Error(`未知平台画幅预设：${profileId}`);
    if (!rhythmData.rhythms[rhythm]) throw new Error(`未知剪辑节拍基调：${rhythm}`);

    const outDir = path.join(dir, '.cutsmith');
    const outPath = path.join(outDir, 'contract.json');
    if (!force) {
      try { await fs.access(outPath); throw new Error(`已存在 ${outPath}，如需覆盖请加 --force`); } catch (e) { if (e.message.includes('已存在')) throw e; }
    }
    const isVertical = prof.height > prof.width;
    const contract = {
      version: '1.0',
      project: path.basename(path.resolve(dir)),
      profile: { id: profileId, width: prof.width, height: prof.height, fps: prof.fps, aspect: prof.aspect },
      rhythm,
      audio: { targetLufs: -14, duckingDb: -12, musicMode: 'local-library' },
      subtitles: { enabled: true, maxCharsPerLine: isVertical ? 12 : 18, maxCps: 18 },
      transitions: ['cut', 'dissolve', 'fade_black', 'fade_out'],
      provenance: { requireLicenseRecord: true, allowGenerativeApi: false },
      invariants: ['no-generative-image-or-video-api', 'probe-local-media-before-edl', 'max-4-transitions', 'record-all-provenance']
    };
    const v = validateContractObject(contract);
    if (!v.ok) throw new Error('契约校验失败：' + v.errors.join('; '));
    await fs.mkdir(outDir, { recursive: true });
    await fs.writeFile(outPath, JSON.stringify(contract, null, 2) + '\n', 'utf8');
    console.log(asJson ? JSON.stringify({ path: outPath, contract }, null, 2) : `已写入 ${outPath}（画幅=${profileId}，节拍=${rhythm}）`);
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
if (isDirect) runMain(main, 'cutsmith-contract');
