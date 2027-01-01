// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Cutsmith - local media inspection via ffprobe + optional thumbnail contact sheet. Zero dependencies.
import path from 'node:path';
import fs from 'node:fs/promises';
import { runMain } from './lib/cli.mjs';
import { detectFfmpeg, execBin } from './lib/ffutil.mjs';

const MEDIA_EXTS = new Set(['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v', '.mp3', '.wav', '.m4a', '.aac', '.flac', '.png', '.jpg', '.jpeg', '.webp']);

function usage() {
  return [
    'Cutsmith 本地素材探测工具（ffprobe 实测，防凭文件名瞎猜；无 FFmpeg 时优雅降级）。',
    '',
    '用法：',
    '  node scripts/probe.mjs <file-or-dir> [--sheet <out.png>] [--no-ffmpeg] [--json]'
  ].join('\n');
}

export function parseFfprobeOutput(rawJson, filePath) {
  const data = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
  const streams = Array.isArray(data.streams) ? data.streams : [];
  const fmt = data.format || {};
  const v = streams.find((s) => s.codec_type === 'video') || null;
  const a = streams.find((s) => s.codec_type === 'audio') || null;

  let fps = null;
  if (v && v.r_frame_rate && v.r_frame_rate.includes('/')) {
    const [n, d] = v.r_frame_rate.split('/').map(Number);
    if (d > 0) fps = Math.round((n / d) * 100) / 100;
  }
  const durationSec = fmt.duration ? Math.round(parseFloat(fmt.duration) * 100) / 100 : (v?.duration ? parseFloat(v.duration) : 0);
  const width = v ? Number(v.width) : 0;
  const height = v ? Number(v.height) : 0;
  const aspect = (width && height) ? (width > height ? 'landscape' : height > width ? 'portrait' : 'square') : 'audio-only';

  const risks = [];
  if (v && width < 1280 && height < 1280) risks.push(`低分辨率 (${width}x${height})，放大到 1080p 可能发虚`);
  if (v && !a) risks.push('无音轨（纯画面素材，适合 B-Roll）');
  if (fps && (fps < 23 || fps > 61)) risks.push(`非常规帧率 (${fps} fps)，剪辑时将统一重采样`);

  return {
    file: filePath,
    durationSec,
    sizeBytes: fmt.size ? Number(fmt.size) : null,
    format: fmt.format_name || null,
    video: v ? { codec: v.codec_name, width, height, fps, aspect } : null,
    audio: a ? { codec: a.codec_name, channels: a.channels, sampleRate: Number(a.sample_rate) || null } : null,
    risks
  };
}

async function collectFiles(target) {
  const st = await fs.stat(target);
  if (st.isFile()) return [target];
  const entries = await fs.readdir(target, { withFileTypes: true });
  const out = [];
  for (const e of entries) {
    if (e.isFile() && MEDIA_EXTS.has(path.extname(e.name).toLowerCase())) {
      out.push(path.join(target, e.name));
    }
  }
  return out.sort();
}

export async function probeMedia(target, opts = {}) {
  const ff = await detectFfmpeg(Boolean(opts.noFfmpeg));
  const files = await collectFiles(target);
  if (!ff.available) {
    return {
      degraded: true,
      reason: '未检测到本机 ffmpeg/ffprobe，无法实测视频元数据。' + ff.hint,
      files: files.map((f) => ({ file: f, probed: false })),
      sheet: null
    };
  }
  const results = [];
  for (const f of files) {
    const { stdout } = await execBin(ff.ffprobe, ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', f]);
    results.push({ ...parseFfprobeOutput(stdout, f), probed: true });
  }
  let sheet = null;
  if (opts.sheet && results.length === 1 && results[0].video) {
    const dur = Math.max(1, results[0].durationSec || 6);
    const interval = Math.max(0.5, dur / 9);
    await fs.mkdir(path.dirname(path.resolve(opts.sheet)), { recursive: true });
    await execBin(ff.ffmpeg, [
      '-y', '-i', files[0],
      '-vf', `fps=1/${interval.toFixed(2)},scale=320:-1,tile=3x3`,
      '-frames:v', '1', opts.sheet
    ]);
    sheet = opts.sheet;
  }
  return { degraded: false, count: results.length, files: results, sheet };
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('--help') || args.includes('-h')) { console.log(usage()); return 0; }
  const target = args.find((a) => !a.startsWith('--'));
  if (!target) throw new Error('请指定媒体文件或目录');
  const sheetIdx = args.indexOf('--sheet');
  const sheet = sheetIdx !== -1 ? args[sheetIdx + 1] : null;
  const res = await probeMedia(target, { sheet, noFfmpeg: args.includes('--no-ffmpeg') });
  if (args.includes('--json')) {
    console.log(JSON.stringify(res, null, 2));
  } else if (res.degraded) {
    console.log('cutsmith probe: DEGRADED — ' + res.reason);
    console.log(`  发现候选媒体文件 ${res.files.length} 个（未探测编码与时长）`);
  } else {
    console.log(`cutsmith probe: 已实测 ${res.count} 个文件`);
    for (const f of res.files) {
      const v = f.video ? `${f.video.width}x${f.video.height}@${f.video.fps || '?'}fps` : 'no-video';
      const a = f.audio ? `${f.audio.codec}/${f.audio.channels}ch` : 'no-audio';
      console.log(`  - ${path.basename(f.file)}: ${f.durationSec}s | ${v} | ${a}`);
      for (const r of f.risks) console.log(`      [risk] ${r}`);
    }
    if (res.sheet) console.log(`  缩略图拼图: ${res.sheet}`);
  }
  return 0;
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirect) runMain(main, 'cutsmith-probe');
