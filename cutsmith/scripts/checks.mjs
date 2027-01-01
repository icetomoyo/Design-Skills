// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Cutsmith - 12 pre-render EDL static quality gates (VC-01 ~ VC-12). Zero dependencies.
import path from 'node:path';
import fs from 'node:fs/promises';
import { SKILL_ROOT, runMain } from './lib/cli.mjs';

const GEN_API_RE = /(?:^|[^a-z0-9])(sora|veo|kling|runway|midjourney|flux|imagen|seedance|minimax|pika|stable[-_ ]?diffusion|dall[-_ ]?e|ltx|wan2)(?:[^a-z0-9]|$)/i;

function usage() {
  return [
    'Cutsmith 剪辑前 EDL 静态门禁（VC-01 ~ VC-12，零依赖 Node ESM）。',
    '',
    '用法：',
    '  node scripts/checks.mjs <edl.json> [options]',
    '',
    '选项：',
    '  --contract <path>   加载 .cutsmith/contract.json',
    '  --skip-files        跳过磁盘文件存在性检查（仅用于干跑方案评估）',
    '  --json              输出结构化 JSON',
    '  --format sarif      输出 SARIF 2.1.0',
    '  --strict            存在 error 时以退出码 1 结束'
  ].join('\n');
}

async function fileExists(p, baseDir) {
  const full = path.isAbsolute(p) ? p : path.resolve(baseDir, p);
  try { await fs.access(full); return true; } catch { return false; }
}

function summarize(findings) {
  let errors = 0, warnings = 0, certain = 0, heuristic = 0;
  for (const f of findings) {
    if (f.severity === 'error') errors++; else warnings++;
    if (f.confidence === 'certain') certain++; else heuristic++;
  }
  return { total: findings.length, errors, warnings, certain, heuristic };
}

export async function checkEdl(edl, edlPath, opts = {}) {
  const findings = [];
  const add = (rule, severity, confidence, clipId, message, fix = '') => {
    findings.push({ rule, severity, confidence, file: edlPath, clipId: clipId || null, message, fix });
  };

  const rhythmsJson = JSON.parse(await fs.readFile(path.join(SKILL_ROOT, 'assets', 'rhythm-tables.json'), 'utf8'));
  const contract = opts.contract || null;
  const baseDir = opts.baseDir || path.dirname(path.resolve(edlPath));
  const skipFiles = Boolean(opts.skipFiles);

  // VC-01: Schema completeness
  if (!edl || typeof edl !== 'object') {
    add('VC-01', 'error', 'certain', null, 'EDL 必须为合法 JSON 对象', '按 assets/edl.schema.json 修正格式');
    return { findings, summary: summarize(findings), metrics: {} };
  }
  if (edl.version !== '1.0') add('VC-01', 'error', 'certain', null, 'EDL version 必须为 "1.0"', '设置 "version": "1.0"');
  if (!edl.title) add('VC-01', 'error', 'certain', null, 'EDL 缺少 title', '补充视频标题');
  if (!['montage', 'clip-cut', 'broll-polish'].includes(edl.mode)) {
    add('VC-01', 'error', 'certain', null, `不支持的剪辑模式 mode="${edl.mode}"`, '改为 montage | clip-cut | broll-polish');
  }
  if (!Array.isArray(edl.clips) || edl.clips.length === 0) {
    add('VC-01', 'error', 'certain', null, 'EDL clips 不能为空', '至少编排 1 个镜头');
    return { findings, summary: summarize(findings), metrics: {} };
  }

  const rhythmId = edl.rhythm || contract?.rhythm || 'documentary';
  const rhythmSpec = rhythmsJson.rhythms[rhythmId] || rhythmsJson.rhythms.documentary;
  const allowedTrans = new Set(contract?.transitions || rhythmsJson.allowedTransitions);
  const usedTrans = new Set();
  const seenSrc = new Map();

  let totalDur = 0;
  let imageCardDur = 0;
  const holds = [];
  let prevClip = null;

  for (let i = 0; i < edl.clips.length; i++) {
    const c = edl.clips[i];
    const cid = c.id || `clip_${i + 1}`;

    if (!c.src) add('VC-01', 'error', 'certain', cid, `镜头 ${cid} 缺少 src 文件路径`, '填写本地视频或信息图 PNG 路径');
    if (!c.reason || !String(c.reason).trim()) {
      add('VC-01', 'warning', 'heuristic', cid, `镜头 ${cid} 缺少剪辑理由 reason`, '说明该镜头在叙事中的作用');
    }

    // VC-12: forbid generative API sources
    const provText = JSON.stringify(c.provenance || {}) + ' ' + String(c.src || '');
    if (GEN_API_RE.test(provText)) {
      add('VC-12', 'error', 'certain', cid, `镜头 ${cid} 检测到疑似 AI 生图/生视频来源标记`, '替换为真实素材（本地/Archive/NASA/Wikimedia/Pexels/Pixabay）或 diagsmith 矢量卡');
    }

    // VC-02: trim bounds
    const inSec = Number(c.inSec);
    const outSec = Number(c.outSec);
    const speed = Number(c.speed || 1);
    if (!Number.isFinite(inSec) || !Number.isFinite(outSec) || inSec < 0 || outSec <= inSec) {
      add('VC-02', 'error', 'certain', cid, `镜头 ${cid} 裁剪区间无效（inSec=${c.inSec}, outSec=${c.outSec}）`, '确保 0 <= inSec < outSec');
    } else {
      const dur = (outSec - inSec) / (speed > 0 ? speed : 1);
      totalDur += dur;
      holds.push(dur);
      if (c.kind === 'image-card') imageCardDur += dur;

      if (Number.isFinite(c.clipDurationSec) && c.kind !== 'image-card' && outSec > c.clipDurationSec + 0.05) {
        add('VC-02', 'error', 'certain', cid,
          `镜头 ${cid} outSec=${outSec}s 超出素材真实时长 ${c.clipDurationSec}s，会导致尾帧冻结`,
          `将 outSec 缩减至 <= ${(c.clipDurationSec - 0.15).toFixed(2)}s`);
      }

      // VC-07: rhythm hold range (±25% tolerance)
      if (dur < rhythmSpec.minHoldSec * 0.75 || dur > rhythmSpec.maxHoldSec * 1.25) {
        add('VC-07', 'warning', 'heuristic', cid,
          `镜头 ${cid} 停留 ${dur.toFixed(2)}s 偏离 ${rhythmId} 节拍区间 (${rhythmSpec.minHoldSec}s..${rhythmSpec.maxHoldSec}s)`,
          '调整 inSec/outSec 或为关键镜头标 hero:true');
      }
    }

    // VC-03: file existence
    if (!skipFiles && c.src) {
      const ok = await fileExists(c.src, baseDir);
      if (!ok) add('VC-03', 'error', 'certain', cid, `镜头 ${cid} 素材文件不存在：${c.src}`, '先下载素材或修正路径');
    }

    // VC-05: duplicate clip or adjacent same-source+same-shotSize
    if (c.src) {
      if (prevClip && prevClip.src === c.src && Math.abs((c.inSec || 0) - (prevClip.inSec || 0)) < 0.5) {
        add('VC-05', 'error', 'certain', cid, `镜头 ${cid} 与上一镜重复使用相同素材区间`, '换用备选片段或截取不同时间段');
      }
      if (prevClip && prevClip.shotSize === c.shotSize && prevClip.provenance?.source && prevClip.provenance.source === c.provenance?.source && c.kind !== 'image-card') {
        add('VC-05', 'warning', 'heuristic', cid, `镜头 ${cid} 与上一镜同来源且同景别 (${c.shotSize})，视觉变化偏弱`, '交替景别（如 wide -> closeup）或穿插不同来源镜头');
      }
      seenSrc.set(c.src, (seenSrc.get(c.src) || 0) + 1);
    }

    // VC-08: transition vocabulary
    const tr = c.transitionIn || 'cut';
    usedTrans.add(tr);
    if (!allowedTrans.has(tr)) {
      add('VC-08', 'error', 'certain', cid, `镜头 ${cid} 使用了契约白名单外的转场 "${tr}"`, `改用白名单转场：${[...allowedTrans].join(', ')}`);
    }

    // VC-09: provenance completeness
    const requireProv = contract ? contract.provenance?.requireLicenseRecord !== false : true;
    if (requireProv) {
      const p = c.provenance || {};
      if (!p.source || !p.license) {
        add('VC-09', 'error', 'certain', cid, `镜头 ${cid} 缺少版权溯源字段 provenance.source 或 license`, '本地素材填 source="local", license="user-owned"；外部素材补充 URL 与许可');
      } else if (p.source !== 'local' && p.source !== 'diagsmith' && !p.url) {
        add('VC-09', 'warning', 'certain', cid, `镜头 ${cid} 外部素材 (${p.source}) 缺少原始来源 url`, '补充 provenance.url 以便归档署名');
      }
    }

    prevClip = c;
  }

  if (usedTrans.size > 4) {
    add('VC-08', 'error', 'certain', null, `整片使用了 ${usedTrans.size} 种不同转场（上限 4 种）`, '收拢为硬切 + 少量 dissolve/fade_black');
  }

  // VC-04: total duration drift
  const targetDur = Number(edl.targetDurationSec);
  if (Number.isFinite(targetDur) && targetDur > 0 && totalDur > 0) {
    const drift = Math.abs(totalDur - targetDur) / targetDur;
    if (drift > 0.15) {
      add('VC-04', 'error', 'certain', null,
        `时间轴累计时长 ${totalDur.toFixed(1)}s 偏离目标 ${targetDur}s 达 ${(drift * 100).toFixed(0)}%（超 ±15%）`,
        '优先增减过渡空镜时长以对齐目标时长，保留 hero 镜头');
    } else if (drift > 0.10) {
      add('VC-04', 'warning', 'heuristic', null,
        `时间轴累计时长 ${totalDur.toFixed(1)}s 偏离目标 ${targetDur}s 达 ${(drift * 100).toFixed(0)}%（建议 <= ±10%）`,
        '微调非核心镜头停留');
    }
  }

  // VC-06: anti-slideshow risk (monotonous identical holds OR too many static image cards)
  if (holds.length >= 4) {
    const avg = holds.reduce((a, b) => a + b, 0) / holds.length;
    const variance = holds.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / holds.length;
    const std = Math.sqrt(variance);
    if (std < 0.25) {
      add('VC-06', 'warning', 'heuristic', null,
        `全部 ${holds.length} 个镜头停留几乎完全等长（标准差 ${std.toFixed(2)}s），存在幻灯片机械感风险`,
        '拉开 hero 长镜头与过渡短镜头的时长节奏差');
    }
  }
  const imageCardRatio = totalDur > 0 ? imageCardDur / totalDur : 0;
  if (imageCardRatio > 0.35) {
    add('VC-06', 'warning', 'heuristic', null,
      `静态信息图/标题卡占比 ${(imageCardRatio * 100).toFixed(0)}% 超过 35% 红线`,
      '补充更多动态真实视频素材镜头以维持电影感');
  }

  // Audio file checks (VC-03)
  if (!skipFiles && edl.audio) {
    for (const k of ['voiceover', 'music']) {
      if (edl.audio[k] && !(await fileExists(edl.audio[k], baseDir))) {
        add('VC-03', 'error', 'certain', null, `音频轨道 audio.${k} 文件不存在：${edl.audio[k]}`, '检查音频文件路径');
      }
    }
  }

  // VC-10 & VC-11: subtitles timeline & readability
  const maxChars = contract?.subtitles?.maxCharsPerLine || 18;
  const maxCps = contract?.subtitles?.maxCps || 18;
  const subs = Array.isArray(edl.subtitles) ? edl.subtitles : [];
  let prevEnd = -1;
  for (let i = 0; i < subs.length; i++) {
    const s = subs[i];
    const sid = `sub_${i + 1}`;
    if (s.endSec <= s.startSec) {
      add('VC-10', 'error', 'certain', sid, `字幕 #${i + 1} 起止时间无效 (${s.startSec}s -> ${s.endSec}s)`, '确保 endSec > startSec');
      continue;
    }
    if (s.startSec < prevEnd - 0.01) {
      add('VC-10', 'error', 'certain', sid, `字幕 #${i + 1} 与上一条时间重叠 (${s.startSec}s < ${prevEnd}s)`, '错开相邻字幕起止时间');
    }
    if (totalDur > 0 && s.endSec > totalDur + 0.5) {
      add('VC-10', 'error', 'certain', sid, `字幕 #${i + 1} 结束于 ${s.endSec}s，超出成片总时长 ${totalDur.toFixed(1)}s`, '裁剪字幕时长至成片范围内');
    }
    prevEnd = s.endSec;

    const lines = String(s.text || '').split(/\r?\n/);
    const maxLineLen = Math.max(...lines.map((l) => [...l.trim()].length));
    if (maxLineLen > maxChars) {
      add('VC-11', 'warning', 'certain', sid, `字幕 #${i + 1} 单行 ${maxLineLen} 字超出上限 ${maxChars} 字`, '拆分为两条字幕或折行精简');
    }
    const totalChars = [...String(s.text || '').replace(/\s+/g, '')].length;
    const cps = totalChars / (s.endSec - s.startSec);
    if (cps > maxCps) {
      add('VC-11', 'warning', 'heuristic', sid, `字幕 #${i + 1} 语速 ${cps.toFixed(1)} 字/秒超过上限 ${maxCps}`, '精简文案或延长展示时间');
    }
  }

  return {
    findings,
    summary: summarize(findings),
    metrics: {
      clipCount: edl.clips.length,
      totalDurationSec: Math.round(totalDur * 100) / 100,
      imageCardRatio: Math.round(imageCardRatio * 1000) / 1000,
      uniqueTransitions: [...usedTrans]
    }
  };
}

function toSarif(filePath, findings) {
  return {
    version: '2.1.0',
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    runs: [{
      tool: { driver: { name: 'cutsmith', version: '1.0.0' } },
      results: findings.map((f) => ({
        ruleId: f.rule,
        level: f.severity === 'error' ? 'error' : 'warning',
        message: { text: f.fix ? `${f.message}。建议：${f.fix}` : f.message },
        properties: { confidence: f.confidence, clipId: f.clipId },
        locations: [{ physicalLocation: { artifactLocation: { uri: path.basename(filePath) } } }]
      }))
    }]
  };
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('--help') || args.includes('-h')) { console.log(usage()); return 0; }
  const target = args.find((a) => !a.startsWith('--'));
  if (!target) throw new Error('请指定 EDL JSON 文件');
  const getOpt = (n, fb = null) => { const i = args.indexOf(n); return i !== -1 && i + 1 < args.length ? args[i + 1] : fb; };
  const contractPath = getOpt('--contract');
  const contract = contractPath ? JSON.parse(await fs.readFile(contractPath, 'utf8')) : null;
  const edl = JSON.parse(await fs.readFile(target, 'utf8'));

  const res = await checkEdl(edl, target, { contract, skipFiles: args.includes('--skip-files') });
  const format = getOpt('--format');
  if (format === 'sarif') {
    console.log(JSON.stringify(toSarif(target, res.findings), null, 2));
  } else if (args.includes('--json')) {
    console.log(JSON.stringify({ file: target, ...res }, null, 2));
  } else {
    console.log(`cutsmith checks: ${target} (${res.metrics.clipCount || 0} clips, ${res.metrics.totalDurationSec || 0}s) -> ${res.summary.errors} error, ${res.summary.warnings} warning`);
    for (const f of res.findings) {
      console.log(`  [${f.severity.toUpperCase()}/${f.confidence}] ${f.rule}${f.clipId ? ` (${f.clipId})` : ''}: ${f.message}`);
      if (f.fix) console.log(`    -> ${f.fix}`);
    }
  }
  return (args.includes('--strict') && res.summary.errors > 0) ? 1 : 0;
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirect) runMain(main, 'cutsmith-checks');
