// Cutsmith - deterministic FFmpeg edit plan builder & video renderer (with --dry-run & graceful degradation). Zero dependencies.
import path from 'node:path';
import fs from 'node:fs/promises';
import { SKILL_ROOT, runMain } from './lib/cli.mjs';
import { detectFfmpeg, execBin } from './lib/ffutil.mjs';

function usage() {
  return [
    'Cutsmith FFmpeg 确定性剪辑合成引擎（支持 --dry-run 输出完整可审计 FFmpeg 命令，无 FFmpeg 时优雅降级）。',
    '',
    '用法：',
    '  node scripts/edit.mjs <edl.json> --out <renders/final.mp4> [options]',
    '',
    '选项：',
    '  --contract <path>   加载 .cutsmith/contract.json',
    '  --dry-run           仅生成并打印 FFmpeg 渲染计划与 SRT 字幕，不调用 FFmpeg',
    '  --no-ffmpeg         强制模拟无 FFmpeg 降级',
    '  --json              输出结构化 JSON'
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

// Build deterministic FFmpeg argument list + filter_complex from EDL & Contract
export function buildEditPlan(edl, contract, outPath, opts = {}) {
  const baseDir = opts.baseDir || process.cwd();
  const width = contract?.profile?.width || 1920;
  const height = contract?.profile?.height || 1080;
  const fps = contract?.profile?.fps || 30;
  const targetLufs = contract?.audio?.targetLufs ?? -14;

  const args = ['-y'];
  const filters = [];
  const concatLabels = [];
  let inputIdx = 0;

  for (let i = 0; i < edl.clips.length; i++) {
    const c = edl.clips[i];
    const absSrc = path.isAbsolute(c.src) ? c.src : path.resolve(baseDir, c.src);
    const dur = Math.max(0.2, (c.outSec - c.inSec) / (c.speed || 1));
    const idx = inputIdx++;

    if (c.kind === 'image-card') {
      args.push('-loop', '1', '-t', dur.toFixed(3), '-i', absSrc);
    } else {
      args.push('-ss', String(c.inSec), '-to', String(c.outSec), '-i', absSrc);
    }

    const speedPart = (c.speed && c.speed !== 1 && c.kind !== 'image-card')
      ? `,setpts=${(1 / c.speed).toFixed(4)}*PTS`
      : '';
    const fadeIn = (c.transitionIn === 'fade_in' || c.transitionIn === 'fade_black')
      ? `,fade=t=in:st=0:d=${(c.transitionSec || 0.5).toFixed(2)}`
      : '';
    const fadeOut = (i === edl.clips.length - 1 && c.transitionOut !== 'none')
      ? `,fade=t=out:st=${Math.max(0, dur - 0.6).toFixed(2)}:d=0.60`
      : '';

    // Video footage uses cover (increase+crop); image-card uses contain (decrease+pad) so diagram text is never clipped
    const scaleFilter = c.kind === 'image-card'
      ? `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=#f7f6f2`
      : `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`;
    const vf = `[${idx}:v]fps=${fps},${scaleFilter},setsar=1,format=yuv420p${speedPart}${fadeIn}${fadeOut}[v${i}]`;
    filters.push(vf);
    concatLabels.push(`[v${i}]`);
  }

  const totalDur = edl.clips.reduce((acc, c) => acc + Math.max(0.2, (c.outSec - c.inSec) / (c.speed || 1)), 0);
  filters.push(`${concatLabels.join('')}concat=n=${edl.clips.length}:v=1:a=0[vbase]`);

  let videoOut = '[vbase]';
  if (opts.srtPath) {
    const escapedSrt = opts.srtPath.replace(/\\/g, '/').replace(/:/g, '\\:');
    filters.push(`[vbase]subtitles='${escapedSrt}':force_style='FontSize=20,MarginV=36'[vsub]`);
    videoOut = '[vsub]';
  }

  // Audio track routing: optional voiceover + optional music with sidechain ducking + loudnorm
  let audioOut = null;
  const voSrc = edl.audio?.voiceover ? (path.isAbsolute(edl.audio.voiceover) ? edl.audio.voiceover : path.resolve(baseDir, edl.audio.voiceover)) : null;
  const musSrc = edl.audio?.music ? (path.isAbsolute(edl.audio.music) ? edl.audio.music : path.resolve(baseDir, edl.audio.music)) : null;

  let voIdx = null, musIdx = null;
  if (voSrc) { voIdx = inputIdx++; args.push('-i', voSrc); }
  if (musSrc) { musIdx = inputIdx++; args.push('-stream_loop', '-1', '-t', totalDur.toFixed(2), '-i', musSrc); }

  if (voIdx !== null && musIdx !== null) {
    const vol = edl.audio?.musicVolume ?? 0.35;
    const fadeStart = Math.max(0, totalDur - 3.5).toFixed(2);
    if (edl.audio?.ducking !== false) {
      filters.push(`[${musIdx}:a]volume=${vol},afade=t=in:st=0:d=1.0,afade=t=out:st=${fadeStart}:d=3.5[mus]`);
      filters.push(`[mus][${voIdx}:a]sidechaincompress=threshold=0.04:ratio=6:attack=40:release=350[musduck]`);
      filters.push(`[${voIdx}:a][musduck]amix=inputs=2:duration=longest:normalize=0,loudnorm=I=${targetLufs}:TP=-1.0:LRA=11[aout]`);
    } else {
      filters.push(`[${musIdx}:a]volume=${vol},afade=t=out:st=${fadeStart}:d=3.5[mus]`);
      filters.push(`[${voIdx}:a][mus]amix=inputs=2:duration=longest:normalize=0,loudnorm=I=${targetLufs}:TP=-1.0:LRA=11[aout]`);
    }
    audioOut = '[aout]';
  } else if (voIdx !== null) {
    filters.push(`[${voIdx}:a]loudnorm=I=${targetLufs}:TP=-1.0:LRA=11[aout]`);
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
    hasAudio: Boolean(audioOut),
    hasSubtitles: Boolean(opts.srtPath),
    ffmpegArgs: args
  };
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('--help') || args.includes('-h')) { console.log(usage()); return 0; }
  const edlPath = args.find((a) => !a.startsWith('--'));
  const getOpt = (n, fb = null) => { const i = args.indexOf(n); return i !== -1 && i + 1 < args.length ? args[i + 1] : fb; };
  const outPath = getOpt('--out');
  if (!edlPath || !outPath) throw new Error('必须指定 <edl.json> 与 --out <output.mp4>');

  const contractPath = getOpt('--contract');
  const contract = contractPath ? JSON.parse(await fs.readFile(contractPath, 'utf8')) : null;
  const edl = JSON.parse(await fs.readFile(edlPath, 'utf8'));
  const dryRun = args.includes('--dry-run');
  const asJson = args.includes('--json');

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
      console.log(`cutsmith edit (DRY-RUN): planned ${plan.plannedDurationSec}s @ ${plan.width}x${plan.height}@${plan.fps}fps`);
      console.log('ffmpeg ' + plan.ffmpegArgs.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' '));
    }
    return 0;
  }

  const ff = await detectFfmpeg(args.includes('--no-ffmpeg'));
  if (!ff.ffmpeg) {
    const out = { degraded: true, reason: '未检测到 FFmpeg，已降级输出可执行渲染计划。' + ff.hint, srtPath, plan };
    if (asJson) console.log(JSON.stringify(out, null, 2));
    else {
      console.log('cutsmith edit: DEGRADED — ' + out.reason);
      console.log('安装 FFmpeg 后可直接执行：');
      console.log('ffmpeg ' + plan.ffmpegArgs.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' '));
    }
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
