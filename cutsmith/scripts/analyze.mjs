// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Cutsmith v0.2 - FFmpeg video/audio analysis: scene-detect, silence-detect, beat-detect, reference-video pacing brief. Zero deps.
import path from 'node:path';
import { runMain } from './lib/cli.mjs';
import { detectFfmpeg, execBin } from './lib/ffutil.mjs';
import { parseFfprobeOutput } from './probe.mjs';

function usage() {
  return [
    'Cutsmith 真实音视频分析工具（镜头切分 / 静音气口区间 / 音乐节拍能量 / 参考片节奏拆解）。',
    '',
    '用法：',
    '  node scripts/analyze.mjs scene-detect <video> [--threshold 0.35] [--json]',
    '  node scripts/analyze.mjs silence-detect <video|audio> [--noise -35dB] [--min-dur 0.6] [--pad 0.12] [--json]',
    '  node scripts/analyze.mjs beat-detect <audio|video> [--step 0.5] [--json]',
    '  node scripts/analyze.mjs ref-brief <reference.mp4> [--threshold 0.35] [--json]'
  ].join('\n');
}

function getOpt(args, name, fb = null) {
  const i = args.indexOf(name);
  return i !== -1 && i + 1 < args.length ? args[i + 1] : fb;
}

export function parseSceneShowinfo(stderr) {
  const cuts = [];
  const re = /pts_time:([\d.]+)/g;
  let m;
  while ((m = re.exec(stderr)) !== null) {
    const t = Math.round(parseFloat(m[1]) * 100) / 100;
    if (t > 0.05 && (!cuts.length || t - cuts[cuts.length - 1] > 0.2)) cuts.push(t);
  }
  return cuts;
}

export function parseSilenceIntervals(stderr, totalDurSec, padSec = 0.12) {
  const silences = [];
  const re = /silence_start:\s*([\d.]+)[\s\S]*?silence_end:\s*([\d.]+)\s*\|\s*silence_duration:\s*([\d.]+)/g;
  let m;
  while ((m = re.exec(stderr)) !== null) {
    silences.push({ startSec: parseFloat(m[1]), endSec: parseFloat(m[2]), durationSec: parseFloat(m[3]) });
  }
  // Invert silence intervals into speech/keep segments with padding
  const keep = [];
  let cursor = 0;
  for (const s of silences) {
    const segEnd = Math.min(totalDurSec, s.startSec + padSec);
    if (segEnd - cursor >= 0.25) keep.push({ startSec: Math.round(cursor * 100) / 100, endSec: Math.round(segEnd * 100) / 100 });
    cursor = Math.max(cursor, s.endSec - padSec);
  }
  if (totalDurSec - cursor >= 0.25) {
    keep.push({ startSec: Math.round(cursor * 100) / 100, endSec: Math.round(totalDurSec * 100) / 100 });
  }
  return { silences, keep };
}

export function classifyPacing(avgShotSec) {
  if (avgShotSec >= 4.0) return 'elegiac';
  if (avgShotSec >= 2.8) return 'documentary';
  if (avgShotSec >= 2.0) return 'explainer';
  if (avgShotSec >= 1.4) return 'crisp-demo';
  return 'energetic';
}

export async function runSceneDetect(videoPath, opts = {}) {
  const ff = await detectFfmpeg(Boolean(opts.noFfmpeg));
  if (!ff.available) return { degraded: true, reason: ff.hint, cuts: [] };
  const threshold = Number(opts.threshold ?? 0.35);
  const fpOut = await execBin(ff.ffprobe, ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', videoPath]);
  const probe = parseFfprobeOutput(fpOut.stdout, videoPath);
  const scan = await execBin(ff.ffmpeg, [
    '-i', videoPath, '-vf', `select='gt(scene,${threshold})',showinfo`, '-f', 'null', '-'
  ]).catch((e) => ({ stderr: e.stderr || '' }));
  const cuts = parseSceneShowinfo(scan.stderr || '');
  const boundaries = [0, ...cuts, probe.durationSec];
  const shots = [];
  for (let i = 0; i < boundaries.length - 1; i++) {
    const dur = Math.round((boundaries[i + 1] - boundaries[i]) * 100) / 100;
    if (dur > 0.05) shots.push({ index: i + 1, startSec: boundaries[i], endSec: boundaries[i + 1], durationSec: dur });
  }
  const avgShotSec = shots.length ? Math.round((probe.durationSec / shots.length) * 100) / 100 : probe.durationSec;
  return { degraded: false, durationSec: probe.durationSec, shotCount: shots.length, avgShotSec, pacingStyle: classifyPacing(avgShotSec), cuts, shots };
}

export async function runSilenceDetect(mediaPath, opts = {}) {
  const ff = await detectFfmpeg(Boolean(opts.noFfmpeg));
  if (!ff.available) return { degraded: true, reason: ff.hint, silences: [], keep: [] };
  const noise = opts.noise || '-35dB';
  const minDur = Number(opts.minDur ?? 0.6);
  const pad = Number(opts.pad ?? 0.12);
  const fpOut = await execBin(ff.ffprobe, ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', mediaPath]);
  const probe = parseFfprobeOutput(fpOut.stdout, mediaPath);
  const scan = await execBin(ff.ffmpeg, [
    '-i', mediaPath, '-af', `silencedetect=noise=${noise}:d=${minDur}`, '-f', 'null', '-'
  ]).catch((e) => ({ stderr: e.stderr || '' }));
  const { silences, keep } = parseSilenceIntervals(scan.stderr || '', probe.durationSec, pad);
  const keptSec = Math.round(keep.reduce((a, b) => a + (b.endSec - b.startSec), 0) * 100) / 100;
  return { degraded: false, durationSec: probe.durationSec, keptDurationSec: keptSec, removedSec: Math.round((probe.durationSec - keptSec) * 100) / 100, silences, keep };
}

export async function runBeatDetect(mediaPath, opts = {}) {
  const ff = await detectFfmpeg(Boolean(opts.noFfmpeg));
  if (!ff.available) return { degraded: true, reason: ff.hint, beats: [] };
  const scan = await execBin(ff.ffmpeg, [
    '-i', mediaPath, '-af', 'astats=metadata=1:reset=15,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-', '-f', 'null', '-'
  ]).catch((e) => ({ stdout: e.stdout || '', stderr: e.stderr || '' }));
  const text = (scan.stdout || '') + '\n' + (scan.stderr || '');
  const samples = [];
  const re = /pts_time:([\d.]+)[\s\S]{0,120}?RMS_level=(-?[\d.]+)/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const t = parseFloat(m[1]), db = parseFloat(m[2]);
    if (Number.isFinite(t) && Number.isFinite(db)) samples.push({ t, db });
  }
  const avgDb = samples.length ? samples.reduce((a, b) => a + b.db, 0) / samples.length : -20;
  const beats = [];
  for (let i = 1; i < samples.length - 1; i++) {
    if (samples[i].db > avgDb + 2.5 && samples[i].db >= samples[i - 1].db && samples[i].db >= samples[i + 1].db) {
      const t = Math.round(samples[i].t * 100) / 100;
      if (!beats.length || t - beats[beats.length - 1] >= 0.45) beats.push(t);
    }
  }
  return { degraded: false, sampleCount: samples.length, avgRmsDb: Math.round(avgDb * 10) / 10, beatCount: beats.length, beats };
}

export async function runRefBrief(videoPath, opts = {}) {
  const ff = await detectFfmpeg(Boolean(opts.noFfmpeg));
  if (!ff.available) return { degraded: true, reason: ff.hint };
  const fpOut = await execBin(ff.ffprobe, ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', videoPath]);
  const probe = parseFfprobeOutput(fpOut.stdout, videoPath);
  const scenes = await runSceneDetect(videoPath, opts);
  const silence = probe.audio ? await runSilenceDetect(videoPath, { ...opts, minDur: 1.0 }) : null;
  return {
    degraded: false,
    referenceFile: videoPath,
    technical: probe,
    pacing: {
      shotCount: scenes.shotCount,
      avgShotSec: scenes.avgShotSec,
      recommendedRhythm: scenes.pacingStyle,
      cutTimestamps: scenes.cuts
    },
    audioProfile: probe.audio
      ? { hasAudio: true, silentBreaks: silence?.silences?.length || 0, activeAudioRatio: probe.durationSec ? Math.round(((silence?.keptDurationSec || 0) / probe.durationSec) * 100) / 100 : 1 }
      : { hasAudio: false }
  };
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];
  if (!cmd || cmd === '--help' || cmd === '-h') { console.log(usage()); return 0; }
  const target = args.slice(1).find((a) => !a.startsWith('--'));
  if (!target) throw new Error('请指定待分析媒体文件');
  const asJson = args.includes('--json');
  const noFfmpeg = args.includes('--no-ffmpeg');

  let res;
  if (cmd === 'scene-detect') res = await runSceneDetect(target, { threshold: getOpt(args, '--threshold', '0.35'), noFfmpeg });
  else if (cmd === 'silence-detect') res = await runSilenceDetect(target, { noise: getOpt(args, '--noise', '-35dB'), minDur: getOpt(args, '--min-dur', '0.6'), pad: getOpt(args, '--pad', '0.12'), noFfmpeg });
  else if (cmd === 'beat-detect') res = await runBeatDetect(target, { noFfmpeg });
  else if (cmd === 'ref-brief') res = await runRefBrief(target, { threshold: getOpt(args, '--threshold', '0.35'), noFfmpeg });
  else throw new Error(`未知子命令：${cmd}`);

  console.log(asJson ? JSON.stringify(res, null, 2) : JSON.stringify(res, null, 2));
  return 0;
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirect) runMain(main, 'cutsmith-analyze');
