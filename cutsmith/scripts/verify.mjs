// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Cutsmith - post-render FFmpeg/FFprobe quality gates (VR-01 ~ VR-08) + Contact Sheet. Zero dependencies.
import path from 'node:path';
import fs from 'node:fs/promises';
import { runMain } from './lib/cli.mjs';
import { detectFfmpeg, execBin } from './lib/ffutil.mjs';
import { parseFfprobeOutput } from './probe.mjs';

function usage() {
  return [
    'Cutsmith 成片渲染后实测门禁（VR-01 ~ VR-08：黑帧/冻帧/静音/响度/Contact Sheet，无 FFmpeg 时优雅降级）。',
    '',
    '用法：',
    '  node scripts/verify.mjs <final.mp4> [options]',
    '',
    '选项：',
    '  --edl <edl.json>        比对计划时长与音轨预期',
    '  --contract <path>       比对目标画幅、帧率与 LUFS 响度',
    '  --sheet <out.png>       生成 3x3 关键帧拼图（Contact Sheet）用于看图巡检',
    '  --no-ffmpeg             强制测试无 FFmpeg 降级路径',
    '  --json                  输出结构化 JSON',
    '  --strict                存在 error 时退出码 1（无 FFmpeg 降级恒返回 0）'
  ].join('\n');
}

// Pure parsers for FFmpeg stderr filter logs (exported for unit tests!)
export function parseBlackDetect(stderr, totalDurSec) {
  const hits = [];
  const re = /black_start:([\d.]+)\s+black_end:([\d.]+)\s+black_duration:([\d.]+)/g;
  let m;
  while ((m = re.exec(stderr)) !== null) {
    const start = parseFloat(m[1]), end = parseFloat(m[2]), dur = parseFloat(m[3]);
    // Exempt intentional bookend fade-in / fade-out within 1.5s of edges
    const isBookend = start < 1.5 || (totalDurSec > 3 && end > totalDurSec - 1.5);
    if (!isBookend && dur >= 0.4) hits.push({ start, end, duration: dur });
  }
  return hits;
}

export function parseFreezeDetect(stderr) {
  const hits = [];
  const re = /freeze_duration:\s*([\d.]+)/g;
  let m;
  while ((m = re.exec(stderr)) !== null) {
    const dur = parseFloat(m[1]);
    if (dur >= 2.5) hits.push({ duration: dur });
  }
  return hits;
}

export function parseSilenceDetect(stderr) {
  const hits = [];
  const re = /silence_duration:\s*([\d.]+)/g;
  let m;
  while ((m = re.exec(stderr)) !== null) {
    const dur = parseFloat(m[1]);
    if (dur >= 4.0) hits.push({ duration: dur });
  }
  return hits;
}

export function parseLoudness(stderr) {
  const iMatch = /I:\s*(-?[\d.]+)\s*LUFS/.exec(stderr);
  const tpMatch = /Peak:\s*(-?[\d.]+)\s*dBFS/.exec(stderr);
  return {
    integratedLufs: iMatch ? parseFloat(iMatch[1]) : null,
    truePeakDbfs: tpMatch ? parseFloat(tpMatch[1]) : null
  };
}

export function evaluateRenderMetrics(probe, filterStats, opts = {}) {
  const findings = [];
  const add = (rule, severity, confidence, message, fix = '') => findings.push({ rule, severity, confidence, message, fix });
  const contract = opts.contract || null;
  const edl = opts.edl || null;

  // VR-01: valid video stream
  if (!probe.video || probe.durationSec <= 0) {
    add('VR-01', 'error', 'certain', '输出文件无有效视频流或时长为 0', '检查 FFmpeg 编码参数与源素材完整性');
  }

  // VR-02: resolution & fps match contract
  if (contract?.profile && probe.video) {
    if (probe.video.width !== contract.profile.width || probe.video.height !== contract.profile.height) {
      add('VR-02', 'error', 'certain',
        `实测分辨率 ${probe.video.width}x${probe.video.height} 与契约 ${contract.profile.width}x${contract.profile.height} 不一致`,
        '通过 edit.mjs 统一 scale+crop 编码');
    }
    if (probe.video.fps && Math.abs(probe.video.fps - contract.profile.fps) > 1.0) {
      add('VR-02', 'warning', 'certain', `实测帧率 ${probe.video.fps}fps 偏离契约 ${contract.profile.fps}fps`, '统一 fps 滤镜重采样');
    }
  }

  // VR-03: duration accuracy vs EDL
  if (edl && Array.isArray(edl.clips)) {
    const planned = edl.clips.reduce((acc, c) => acc + Math.max(0.2, (c.outSec - c.inSec) / (c.speed || 1)), 0);
    if (Math.abs(probe.durationSec - planned) > 1.5) {
      add('VR-03', 'error', 'certain',
        `实测时长 ${probe.durationSec}s 与 EDL 计划 ${planned.toFixed(2)}s 偏差超过 1.5s`,
        '检查裁剪区间或音频长度截断设置');
    }
  }

  // VR-04: black frames
  for (const b of filterStats.blackFrames || []) {
    add('VR-04', 'error', 'certain', `中段检测到异常黑屏 (${b.start}s..${b.end}s, 持续 ${b.duration}s)`, '排查对应时间点素材损坏或裁剪越界');
  }

  // VR-05: freeze frames
  for (const f of filterStats.freezeFrames || []) {
    add('VR-05', 'warning', 'heuristic', `检测到持续 ${f.duration}s 静止冻帧（>= 2.5s）`, '确认是否为预期静态信息卡，否则收紧裁剪出点');
  }

  // VR-06: long silence
  for (const s of filterStats.silences || []) {
    add('VR-06', 'warning', 'heuristic', `检测到持续 ${s.duration}s 连续静音（>= 4.0s）`, '检查 BGM/配音是否漏接或过早结束');
  }

  // VR-07: loudness & clipping
  const targetLufs = contract?.audio?.targetLufs ?? -14;
  if (filterStats.loudness?.integratedLufs !== null && filterStats.loudness?.integratedLufs !== undefined) {
    const diff = Math.abs(filterStats.loudness.integratedLufs - targetLufs);
    if (diff > 4.0) {
      add('VR-07', 'warning', 'certain',
        `成片综合响度 ${filterStats.loudness.integratedLufs} LUFS 偏离目标 ${targetLufs} LUFS 超过 4 LU`,
        '开启 edit.mjs 内置 loudnorm 响度归一化');
    }
  }
  if (filterStats.loudness?.truePeakDbfs !== null && filterStats.loudness?.truePeakDbfs >= 0) {
    add('VR-07', 'error', 'certain', `音频真峰值达到 ${filterStats.loudness.truePeakDbfs} dBFS，存在爆音削波风险`, '设置 loudnorm TP=-1.0');
  }

  const errors = findings.filter((f) => f.severity === 'error').length;
  return { findings, summary: { total: findings.length, errors, warnings: findings.length - errors } };
}

export async function verifyRenderedVideo(videoPath, opts = {}) {
  const ff = await detectFfmpeg(Boolean(opts.noFfmpeg));
  if (!ff.available) {
    return {
      degraded: true,
      reason: '未检测到本机 ffmpeg/ffprobe，已优雅降级跳过成片实测门禁与 Contact Sheet 抽帧。' + ff.hint,
      sheet: null,
      findings: [],
      summary: { total: 0, errors: 0, warnings: 0 }
    };
  }

  const fpOut = await execBin(ff.ffprobe, ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', videoPath]);
  const probe = parseFfprobeOutput(fpOut.stdout, videoPath);

  const vfScan = await execBin(ff.ffmpeg, [
    '-i', videoPath,
    '-vf', 'blackdetect=d=0.4:pix_th=0.10,freezedetect=n=-60dB:d=2.5',
    '-f', 'null', '-'
  ]).catch((e) => ({ stderr: e.stderr || '' }));

  let afStderr = '';
  if (probe.audio) {
    const afScan = await execBin(ff.ffmpeg, [
      '-i', videoPath,
      '-af', 'silencedetect=noise=-45dB:d=4.0,ebur128=peak=true',
      '-f', 'null', '-'
    ]).catch((e) => ({ stderr: e.stderr || '' }));
    afStderr = afScan.stderr || '';
  }

  const filterStats = {
    blackFrames: parseBlackDetect(vfScan.stderr || '', probe.durationSec),
    freezeFrames: parseFreezeDetect(vfScan.stderr || ''),
    silences: parseSilenceDetect(afStderr),
    loudness: parseLoudness(afStderr)
  };

  let sheet = null;
  if (opts.sheet && probe.video) {
    const interval = Math.max(0.5, (probe.durationSec || 9) / 9);
    await fs.mkdir(path.dirname(path.resolve(opts.sheet)), { recursive: true });
    await execBin(ff.ffmpeg, [
      '-y', '-i', videoPath,
      '-vf', `fps=1/${interval.toFixed(2)},scale=426:-1,tile=3x3:padding=8:margin=8:color=#16212c`,
      '-frames:v', '1', opts.sheet
    ]);
    sheet = opts.sheet;
  }

  const evalRes = evaluateRenderMetrics(probe, filterStats, opts);
  return { degraded: false, probe, filterStats, sheet, ...evalRes };
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('--help') || args.includes('-h')) { console.log(usage()); return 0; }
  const target = args.find((a) => !a.startsWith('--'));
  if (!target) throw new Error('请指定成片视频路径');
  const getOpt = (n, fb = null) => { const i = args.indexOf(n); return i !== -1 && i + 1 < args.length ? args[i + 1] : fb; };
  const edlPath = getOpt('--edl');
  const contractPath = getOpt('--contract');
  const edl = edlPath ? JSON.parse(await fs.readFile(edlPath, 'utf8')) : null;
  const contract = contractPath ? JSON.parse(await fs.readFile(contractPath, 'utf8')) : null;

  const res = await verifyRenderedVideo(target, {
    edl, contract,
    sheet: getOpt('--sheet'),
    noFfmpeg: args.includes('--no-ffmpeg')
  });

  if (args.includes('--json')) {
    console.log(JSON.stringify(res, null, 2));
  } else if (res.degraded) {
    console.log('cutsmith verify: DEGRADED — ' + res.reason);
  } else {
    console.log(`cutsmith verify: ${target} -> ${res.summary.errors} error, ${res.summary.warnings} warning`);
    for (const f of res.findings) {
      console.log(`  [${f.severity.toUpperCase()}/${f.confidence}] ${f.rule}: ${f.message}`);
      if (f.fix) console.log(`    -> ${f.fix}`);
    }
    if (res.sheet) console.log(`  Contact Sheet 巡检拼图: ${res.sheet}`);
  }
  return (args.includes('--strict') && !res.degraded && res.summary.errors > 0) ? 1 : 0;
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirect) runMain(main, 'cutsmith-verify');
