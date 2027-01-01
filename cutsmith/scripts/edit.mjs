// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Cutsmith v0.2 - deterministic FFmpeg edit engine: real xfade transitions, color grading, voice enhance, silence-cut, ducking, SRT. Zero deps.
import path from 'node:path';
import fs from 'node:fs/promises';
import { runMain } from './lib/cli.mjs';
import { detectFfmpeg, execBin } from './lib/ffutil.mjs';
import { runSilenceDetect } from './analyze.mjs';

const COLOR_GRADES = {
  neutral: 'eq=contrast=1.02:saturation=1.0',
  'warm-film': 'eq=contrast=1.06:saturation=0.92:brightness=0.01,colorbalance=rs=0.04:gs=0.01:bs=-0.04',
  'cool-doc': 'eq=contrast=1.05:saturation=0.88,colorbalance=rs=-0.03:gs=0.01:bs=0.05',
  'bw-archive': 'hue=s=0,eq=contrast=1.12'
};

function usage() {
  return [
    'Cutsmith v0.2 FFmpeg 确定性剪辑合成引擎（真 xfade 叠化 / 统一调色 / 人声降噪 / --silence-cut 自动切气口 / --dry-run）。',
    '',
    '用法：',
    '  node scripts/edit.mjs <edl.json> --out <renders/final.mp4> [--contract <path>] [--dry-run] [--json]',
    '  node scripts/edit.mjs --silence-cut <input.mp4> --out <tight.mp4> [--noise -35dB] [--min-dur 0.6] [--pad 0.12] [--json]'
  ].join('\n');
}

export function formatSrtTime(sec) {
  const msTotal = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(msTotal / 3600000);
  const m = Math.floor((msTotal % 3600000) / 60000);
  const s = Math.floor((msTotal % 60000) / 1000);
  const ms = msTotal % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function buildSrt(subtitles) {
  return (subtitles || []).map((s, i) =>
    `${i + 1}\n${formatSrtTime(s.startSec)} --> ${formatSrtTime(s.endSec)}\n${s.text}\n`
  ).join('\n');
}

export function buildEditPlan(edl, contract, outPath, opts = {}) {
  const baseDir = opts.baseDir || process.cwd();
  const width = contract?.profile?.width || 1920;
  const height = contract?.profile?.height || 1080;
  const fps = contract?.profile?.fps || 30;
  const targetLufs = contract?.audio?.targetLufs ?? -14;
  const gradeFilter = edl.colorGrade && COLOR_GRADES[edl.colorGrade] ? `,${COLOR_GRADES[edl.colorGrade]}` : '';

  const args = ['-y'];
  const filters = [];
  const clipDurs = [];
  let inputIdx = 0;

  for (let i = 0; i < edl.clips.length; i++) {
    const c = edl.clips[i];
    const absSrc = path.isAbsolute(c.src) ? c.src : path.resolve(baseDir, c.src);
    const dur = Math.max(0.25, (c.outSec - c.inSec) / (c.speed || 1));
    clipDurs.push(dur);
    const idx = inputIdx++;

    if (c.kind === 'image-card') {
      args.push('-loop', '1', '-t', dur.toFixed(3), '-i', absSrc);
    } else {
      args.push('-ss', String(c.inSec), '-to', String(c.outSec), '-i', absSrc);
    }

    const speedPart = (c.speed && c.speed !== 1 && c.kind !== 'image-card')
      ? `,setpts=${(1 / c.speed).toFixed(4)}*PTS`
      : '';
    const scaleFilter = c.kind === 'image-card'
      ? `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=#f7f6f2`
      : `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}${gradeFilter}`;
    const firstFadeIn = (i === 0 && (c.transitionIn === 'fade_in' || c.transitionIn === 'fade_black'))
      ? `,fade=t=in:st=0:d=${(c.transitionSec || 0.5).toFixed(2)}`
      : '';
    const lastFadeOut = (i === edl.clips.length - 1 && c.transitionOut !== 'none')
      ? `,fade=t=out:st=${Math.max(0, dur - 0.6).toFixed(2)}:d=0.60`
      : '';

    filters.push(`[${idx}:v]fps=${fps},${scaleFilter},setsar=1,settb=AVTB,format=yuv420p${speedPart}${firstFadeIn}${lastFadeOut}[v${i}]`);
  }

  // Decide whether any interior clip requests a real xfade transition (dissolve / fade_black)
  const hasXfade = edl.clips.slice(1).some((c) => c.transitionIn === 'dissolve' || c.transitionIn === 'fade_black');
  let totalDur = 0;

  if (edl.clips.length === 1) {
    filters.push('[v0]null[vbase]');
    totalDur = clipDurs[0];
  } else if (!hasXfade) {
    const labels = edl.clips.map((_, i) => `[v${i}]`).join('');
    filters.push(`${labels}concat=n=${edl.clips.length}:v=1:a=0[vbase]`);
    totalDur = clipDurs.reduce((a, b) => a + b, 0);
  } else {
    // Chain real FFmpeg xfade filters with frame-accurate cumulative offsets
    let prevLabel = '[v0]';
    let accDur = clipDurs[0];
    for (let i = 1; i < edl.clips.length; i++) {
      const c = edl.clips[i];
      const isLast = i === edl.clips.length - 1;
      const outLabel = isLast ? '[vbase]' : `[vx${i}]`;
      const isX = c.transitionIn === 'dissolve' || c.transitionIn === 'fade_black';
      const td = isX ? Math.min(c.transitionSec || 0.5, clipDurs[i - 1] * 0.4, clipDurs[i] * 0.4) : 0.04;
      const trName = c.transitionIn === 'fade_black' ? 'fadeblack' : 'fade';
      const offset = Math.max(0, accDur - td);
      filters.push(`${prevLabel}[v${i}]xfade=transition=${trName}:duration=${td.toFixed(3)}:offset=${offset.toFixed(3)}${outLabel}`);
      accDur = offset + clipDurs[i];
      prevLabel = outLabel;
    }
    totalDur = accDur;
  }

  let videoOut = '[vbase]';
  if (opts.srtPath) {
    const escapedSrt = opts.srtPath.replace(/\\/g, '/').replace(/:/g, '\\:');
    filters.push(`[vbase]subtitles='${escapedSrt}':force_style='FontSize=20,MarginV=36'[vsub]`);
    videoOut = '[vsub]';
  }

  let audioOut = null;
  const voSrc = edl.audio?.voiceover ? (path.isAbsolute(edl.audio.voiceover) ? edl.audio.voiceover : path.resolve(baseDir, edl.audio.voiceover)) : null;
  const musSrc = edl.audio?.music ? (path.isAbsolute(edl.audio.music) ? edl.audio.music : path.resolve(baseDir, edl.audio.music)) : null;

  let voIdx = null, musIdx = null;
  if (voSrc) { voIdx = inputIdx++; args.push('-i', voSrc); }
  if (musSrc) { musIdx = inputIdx++; args.push('-stream_loop', '-1', '-t', totalDur.toFixed(2), '-i', musSrc); }

  const voChain = edl.audio?.voiceEnhance ? 'highpass=f=80,afftdn=nf=-25,dynaudnorm=f=150:g=15' : 'anull';

  if (voIdx !== null && musIdx !== null) {
    const vol = edl.audio?.musicVolume ?? 0.35;
    const fadeStart = Math.max(0, totalDur - 3.5).toFixed(2);
    filters.push(`[${voIdx}:a]${voChain}[vo]`);
    if (edl.audio?.ducking !== false) {
      filters.push(`[${musIdx}:a]volume=${vol},afade=t=in:st=0:d=1.0,afade=t=out:st=${fadeStart}:d=3.5[mus]`);
      filters.push(`[mus][vo]sidechaincompress=threshold=0.04:ratio=6:attack=40:release=350[musduck]`);
      filters.push(`[vo][musduck]amix=inputs=2:duration=longest:normalize=0,loudnorm=I=${targetLufs}:TP=-1.0:LRA=11[aout]`);
    } else {
      filters.push(`[${musIdx}:a]volume=${vol},afade=t=out:st=${fadeStart}:d=3.5[mus]`);
      filters.push(`[vo][mus]amix=inputs=2:duration=longest:normalize=0,loudnorm=I=${targetLufs}:TP=-1.0:LRA=11[aout]`);
    }
    audioOut = '[aout]';
  } else if (voIdx !== null) {
    filters.push(`[${voIdx}:a]${voChain},loudnorm=I=${targetLufs}:TP=-1.0:LRA=11[aout]`);
    audioOut = '[aout]';
  } else if (musIdx !== null) {
    const vol = edl.audio?.musicVolume ?? 0.7;
    const fadeStart = Math.max(0, totalDur - 3.5).toFixed(2);
    filters.push(`[${musIdx}:a]volume=${vol},afade=t=in:st=0:d=1.0,afade=t=out:st=${fadeStart}:d=3.5,loudnorm=I=${targetLufs}:TP=-1.0:LRA=11[aout]`);
    audioOut = '[aout]';
  }

  args.push('-filter_complex', filters.join(';'));
  args.push('-map', videoOut);
  if (audioOut) args.push('-map', audioOut, '-c:a', 'aac', '-b:a', '192k');
  args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-t', totalDur.toFixed(3), path.resolve(outPath));

  return {
    outPath: path.resolve(outPath),
    width, height, fps,
    plannedDurationSec: Math.round(totalDur * 100) / 100,
    hasXfade,
    colorGrade: edl.colorGrade || null,
    hasAudio: Boolean(audioOut),
    hasSubtitles: Boolean(opts.srtPath),
    ffmpegArgs: args
  };
}

// Auto dead-air jump-cut directly on a talking-head / screen-recording video
export async function runSilenceCut(inputPath, outPath, opts = {}) {
  const ff = await detectFfmpeg(Boolean(opts.noFfmpeg));
  if (!ff.available) return { degraded: true, reason: ff.hint };
  const analysis = await runSilenceDetect(inputPath, opts);
  if (!analysis.keep.length) throw new Error('未检测到有效非静音片段');

  const filters = [];
  const pairs = [];
  analysis.keep.forEach((seg, i) => {
    filters.push(`[0:v]trim=start=${seg.startSec}:end=${seg.endSec},setpts=PTS-STARTPTS[v${i}]`);
    filters.push(`[0:a]atrim=start=${seg.startSec}:end=${seg.endSec},asetpts=PTS-STARTPTS[a${i}]`);
    pairs.push(`[v${i}][a${i}]`);
  });
  filters.push(`${pairs.join('')}concat=n=${analysis.keep.length}:v=1:a=1[vout][aout]`);

  await fs.mkdir(path.dirname(path.resolve(outPath)), { recursive: true });
  await execBin(ff.ffmpeg, [
    '-y', '-i', inputPath,
    '-filter_complex', filters.join(';'),
    '-map', '[vout]', '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k', path.resolve(outPath)
  ], { timeout: 600000 });
  return { degraded: false, outPath: path.resolve(outPath), originalDurationSec: analysis.durationSec, keptDurationSec: analysis.keptDurationSec, removedSec: analysis.removedSec, segments: analysis.keep.length };
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('--help') || args.includes('-h')) { console.log(usage()); return 0; }
  const getOpt = (n, fb = null) => { const i = args.indexOf(n); return i !== -1 && i + 1 < args.length ? args[i + 1] : fb; };
  const asJson = args.includes('--json');

  const silInput = getOpt('--silence-cut');
  if (silInput) {
    const outPath = getOpt('--out');
    if (!outPath) throw new Error('--silence-cut 必须指定 --out <output.mp4>');
    const res = await runSilenceCut(silInput, outPath, {
      noise: getOpt('--noise', '-35dB'),
      minDur: getOpt('--min-dur', '0.6'),
      pad: getOpt('--pad', '0.12'),
      noFfmpeg: args.includes('--no-ffmpeg')
    });
    console.log(asJson ? JSON.stringify(res, null, 2) : `cutsmith silence-cut: ${res.originalDurationSec}s -> ${res.keptDurationSec}s (已切除 ${res.removedSec}s 气口，保留 ${res.segments} 段)`);
    return 0;
  }

  const edlPath = args.find((a) => !a.startsWith('--'));
  const outPath = getOpt('--out');
  if (!edlPath || !outPath) throw new Error('必须指定 <edl.json> 与 --out <output.mp4>');

  const contractPath = getOpt('--contract');
  const contract = contractPath ? JSON.parse(await fs.readFile(contractPath, 'utf8')) : null;
  const edl = JSON.parse(await fs.readFile(edlPath, 'utf8'));
  const dryRun = args.includes('--dry-run');

  let srtPath = null;
  if (Array.isArray(edl.subtitles) && edl.subtitles.length > 0) {
    srtPath = outPath.replace(/\.[^.]+$/, '') + '.srt';
    await fs.mkdir(path.dirname(path.resolve(srtPath)), { recursive: true });
    await fs.writeFile(srtPath, buildSrt(edl.subtitles), 'utf8');
  }

  const plan = buildEditPlan(edl, contract, outPath, { baseDir: path.dirname(path.resolve(edlPath)), srtPath });
  if (dryRun) {
    if (asJson) console.log(JSON.stringify({ dryRun: true, srtPath, plan }, null, 2));
    else {
      console.log(`cutsmith edit (DRY-RUN): planned ${plan.plannedDurationSec}s @ ${plan.width}x${plan.height}@${plan.fps}fps (xfade=${plan.hasXfade})`);
      console.log('ffmpeg ' + plan.ffmpegArgs.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' '));
    }
    return 0;
  }

  const ff = await detectFfmpeg(args.includes('--no-ffmpeg'));
  if (!ff.ffmpeg) {
    const out = { degraded: true, reason: '未检测到 FFmpeg，已降级输出可执行渲染计划。' + ff.hint, srtPath, plan };
    console.log(asJson ? JSON.stringify(out, null, 2) : 'cutsmith edit: DEGRADED — ' + out.reason);
    return 0;
  }

  await fs.mkdir(path.dirname(path.resolve(outPath)), { recursive: true });
  await execBin(ff.ffmpeg, plan.ffmpegArgs, { timeout: 600000 });
  const st = await fs.stat(outPath);
  const report = { degraded: false, rendered: true, outPath: plan.outPath, sizeBytes: st.size, srtPath, plan };
  if (asJson) console.log(JSON.stringify(report, null, 2));
  else console.log(`cutsmith edit: 渲染完成 ${plan.outPath} (${(st.size / 1024 / 1024).toFixed(2)} MB)`);
  return 0;
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirect) runMain(main, 'cutsmith-edit');
