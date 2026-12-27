import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { validateContractObject } from '../cutsmith/scripts/contract.mjs';
import { checkEdl } from '../cutsmith/scripts/checks.mjs';
import {
  normalizeArchiveResults, normalizeNasaResults, normalizeWikimediaResults,
  normalizePexelsResults, normalizePixabayResults, recordProvenance
} from '../cutsmith/scripts/search.mjs';
import { buildEditPlan, buildSrt, runSilenceCut } from '../cutsmith/scripts/edit.mjs';
import { parseFfprobeOutput, probeMedia } from '../cutsmith/scripts/probe.mjs';
import {
  parseBlackDetect, parseFreezeDetect, parseSilenceDetect, parseLoudness,
  evaluateRenderMetrics, verifyRenderedVideo
} from '../cutsmith/scripts/verify.mjs';
import { runSceneDetect, runSilenceDetect, runRefBrief } from '../cutsmith/scripts/analyze.mjs';
import { saveCheckpoint, approveCheckpoint, readStatus } from '../cutsmith/scripts/checkpoint.mjs';
import { detectFfmpeg, execBin } from '../cutsmith/scripts/lib/ffutil.mjs';

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const CUT_SCRIPTS = path.join(ROOT, 'cutsmith', 'scripts');

describe('cutsmith suite', () => {
  const tmpDirs = [];
  const makeTmp = async () => {
    const d = await fs.mkdtemp(path.join(os.tmpdir(), 'cutsmith-test-'));
    tmpDirs.push(d);
    return d;
  };

  after(async () => {
    for (const d of tmpDirs) await fs.rm(d, { recursive: true, force: true });
  });

  it('contract.mjs init & validate enforce allowGenerativeApi === false', async () => {
    const tmp = await makeTmp();
    const { stdout } = await execFileAsync('node', [
      path.join(CUT_SCRIPTS, 'contract.mjs'), 'init', '--dir', tmp, '--profile', 'douyin-9x16', '--rhythm', 'energetic', '--json'
    ]);
    const { contract, path: cPath } = JSON.parse(stdout);
    assert.equal(contract.profile.width, 1080);
    assert.equal(contract.profile.height, 1920);
    assert.equal(contract.subtitles.maxCharsPerLine, 12);
    assert.equal(contract.provenance.allowGenerativeApi, false);

    await execFileAsync('node', [path.join(CUT_SCRIPTS, 'contract.mjs'), 'validate', cPath]);

    const bad = structuredClone(contract);
    bad.provenance.allowGenerativeApi = true;
    assert.equal(validateContractObject(bad).ok, false);
  });

  it('checks.mjs passes clean montage EDL and catches VC-02..VC-12 defects', async () => {
    const tmp = await makeTmp();
    for (const name of ['clip1.mp4', 'clip2.mp4', 'clip3.mp4', 'card.png', 'bgm.mp3']) {
      await fs.writeFile(path.join(tmp, name), 'dummy', 'utf8');
    }

    const cleanEdl = {
      version: '1.0', title: '雨夜城市纪实', mode: 'montage', profile: 'bilibili-16x9', rhythm: 'documentary',
      targetDurationSec: 12.5,
      clips: [
        { id: 'c1', src: 'clip1.mp4', kind: 'video', inSec: 1.0, outSec: 5.5, clipDurationSec: 10, shotSize: 'wide', hero: true, transitionIn: 'fade_in', reason: '建立雨夜城市全景', provenance: { source: 'archive.org', url: 'https://archive.org/details/x', license: 'Public Domain' } },
        { id: 'c2', src: 'clip2.mp4', kind: 'video', inSec: 2.0, outSec: 4.5, clipDurationSec: 8, shotSize: 'medium', transitionIn: 'cut', reason: '中景行人撑伞穿过路口', provenance: { source: 'pexels', url: 'https://pexels.com/video/1', license: 'Pexels Free' } },
        { id: 'c3', src: 'clip3.mp4', kind: 'video', inSec: 0.5, outSec: 3.5, clipDurationSec: 9, shotSize: 'closeup', transitionIn: 'dissolve', reason: '霓虹雨滴特写收束', provenance: { source: 'wikimedia', url: 'https://commons.wikimedia.org/wiki/File:a.webm', license: 'CC-BY-4.0' } },
        { id: 'c4', src: 'card.png', kind: 'image-card', inSec: 0, outSec: 2.5, shotSize: 'card', transitionIn: 'fade_black', reason: 'diagsmith 导出结尾卡片', provenance: { source: 'diagsmith', license: 'user-owned' } }
      ],
      audio: { music: 'bgm.mp3', musicVolume: 0.65, ducking: false },
      subtitles: [
        { startSec: 0.5, endSec: 4.5, text: '凌晨四点，整座城市刚洗完澡。' },
        { startSec: 5.0, endSec: 9.0, text: '路灯把每滴雨拉成细线。' }
      ]
    };

    const okRes = await checkEdl(cleanEdl, path.join(tmp, 'clean.edl.json'), { baseDir: tmp });
    assert.equal(okRes.summary.errors, 0, JSON.stringify(okRes.findings, null, 2));

    // Broken EDL triggering multiple rules
    const broken = structuredClone(cleanEdl);
    broken.targetDurationSec = 40; // VC-04
    broken.clips[0].outSec = 15; // VC-02 (> clipDurationSec=10)
    broken.clips[1].src = 'missing.mp4'; // VC-03
    broken.clips[1].transitionIn = 'glitch_wipe'; // VC-08
    broken.clips[1].provenance = { source: 'kling_ai_gen', license: '' }; // VC-09 + VC-12
    broken.clips[2].src = broken.clips[1].src; broken.clips[2].inSec = broken.clips[1].inSec; // VC-05
    broken.subtitles[1].startSec = 3.0; // VC-10 overlap
    broken.subtitles[1].text = '这是一段超级长完全超过十八个字符单行显示上限的字幕测试文案'; // VC-11

    const badRes = await checkEdl(broken, path.join(tmp, 'bad.edl.json'), { baseDir: tmp });
    const rules = new Set(badRes.findings.map((f) => f.rule));
    for (const expected of ['VC-02', 'VC-03', 'VC-04', 'VC-05', 'VC-08', 'VC-09', 'VC-10', 'VC-11', 'VC-12']) {
      assert.ok(rules.has(expected), `expected ${expected} in ${[...rules].join(',')}`);
    }

    // SARIF CLI output
    const edlPath = path.join(tmp, 'clean.edl.json');
    await fs.writeFile(edlPath, JSON.stringify(cleanEdl), 'utf8');
    const { stdout } = await execFileAsync('node', [path.join(CUT_SCRIPTS, 'checks.mjs'), edlPath, '--format', 'sarif', '--strict']);
    assert.equal(JSON.parse(stdout).version, '2.1.0');
  });

  it('search.mjs normalizers handle all 5 free sources and record provenance', async () => {
    const a = normalizeArchiveResults({ response: { docs: [{ identifier: 'rain_1954', title: 'Rain 1954', creator: 'Prelinger', runtime: '45' }] } });
    assert.equal(a[0].source, 'archive.org');
    const n = normalizeNasaResults({ collection: { items: [{ href: 'https://x/col.json', data: [{ nasa_id: 'ISS01', title: 'Earth', center: 'JSC' }] }] } });
    assert.equal(n[0].source, 'nasa');
    const w = normalizeWikimediaResults({ query: { pages: { '1': { pageid: 1, title: 'File:City.webm', imageinfo: [{ url: 'https://upload.wikimedia.org/City.webm', duration: 12.3 }] } } } });
    assert.equal(w[0].source, 'wikimedia');
    const px = normalizePexelsResults({ videos: [{ id: 9, width: 1920, height: 1080, duration: 8, url: 'https://pexels.com/9', user: { name: 'Ana' }, video_files: [{ file_type: 'video/mp4', width: 1920, link: 'https://cdn/9.mp4' }] }] });
    assert.equal(px[0].downloadUrl, 'https://cdn/9.mp4');
    const pb = normalizePixabayResults({ hits: [{ id: 7, tags: 'rain, night', duration: 10, pageURL: 'https://pixabay.com/7', user: 'Bo', videos: { large: { url: 'https://cdn/7.mp4', width: 1920, height: 1080 } } }] });
    assert.equal(pb[0].source, 'pixabay');

    const tmp = await makeTmp();
    const provPath = await recordProvenance(tmp, [...a, ...px]);
    const saved = JSON.parse(await fs.readFile(provPath, 'utf8'));
    assert.equal(saved.length, 2);
  });

  it('edit.mjs generates deterministic FFmpeg filter_complex with ducking, loudnorm & SRT', async () => {
    const tmp = await makeTmp();
    const edl = {
      version: '1.0', title: 'Demo', mode: 'broll-polish', profile: 'bilibili-16x9', targetDurationSec: 8,
      clips: [
        { id: 'c1', src: 'a.mp4', kind: 'video', inSec: 0, outSec: 5, shotSize: 'wide', reason: 'intro' },
        { id: 'c2', src: 'diag.png', kind: 'image-card', inSec: 0, outSec: 3, shotSize: 'card', reason: 'chart' }
      ],
      audio: { voiceover: 'vo.wav', music: 'bgm.mp3', musicVolume: 0.3, ducking: true },
      subtitles: [{ startSec: 0.2, endSec: 3.2, text: '欢迎来到工程现场' }]
    };
    const srt = buildSrt(edl.subtitles);
    assert.ok(srt.includes('00:00:00,200 --> 00:00:03,200'));

    const plan = buildEditPlan(edl, { profile: { width: 1920, height: 1080, fps: 30 }, audio: { targetLufs: -14 } }, path.join(tmp, 'out.mp4'), { baseDir: tmp, srtPath: path.join(tmp, 'out.srt') });
    const fc = plan.ffmpegArgs[plan.ffmpegArgs.indexOf('-filter_complex') + 1];
    assert.ok(fc.includes('sidechaincompress'), 'voiceover + music should wire sidechain ducking');
    assert.ok(fc.includes('loudnorm=I=-14'), 'should normalize loudness');
    assert.ok(fc.includes('concat=n=2:v=1:a=0'), 'should concat 2 clips');
    assert.ok(fc.includes('subtitles='), 'should burn SRT subtitles');
    assert.equal(plan.plannedDurationSec, 8);

    const edlPath = path.join(tmp, 'edl.json');
    await fs.writeFile(edlPath, JSON.stringify(edl), 'utf8');
    const { stdout } = await execFileAsync('node', [
      path.join(CUT_SCRIPTS, 'edit.mjs'), edlPath, '--out', path.join(tmp, 'out.mp4'), '--dry-run', '--json'
    ]);
    assert.equal(JSON.parse(stdout).dryRun, true);
  });

  it('probe.mjs & verify.mjs parse FFmpeg diagnostics and degrade gracefully without FFmpeg', async () => {
    const parsedProbe = parseFfprobeOutput({
      format: { duration: '12.5', size: '5000000', format_name: 'mp4' },
      streams: [
        { codec_type: 'video', codec_name: 'h264', width: 1920, height: 1080, r_frame_rate: '30/1' },
        { codec_type: 'audio', codec_name: 'aac', channels: 2, sample_rate: '48000' }
      ]
    }, 'final.mp4');
    assert.equal(parsedProbe.video.fps, 30);
    assert.equal(parsedProbe.video.aspect, 'landscape');

    const blacks = parseBlackDetect('black_start:0.0 black_end:0.6 black_duration:0.6\nblack_start:5.2 black_end:6.1 black_duration:0.9', 12.5);
    assert.equal(blacks.length, 1, 'bookend fade should be exempted, mid-clip black frame caught');
    assert.equal(parseFreezeDetect('freeze_duration: 3.2').length, 1);
    assert.equal(parseSilenceDetect('silence_duration: 5.1').length, 1);
    assert.equal(parseLoudness('Summary:\n  I: -22.5 LUFS\n  Peak: 0.4 dBFS').integratedLufs, -22.5);

    const evalRes = evaluateRenderMetrics(parsedProbe, {
      blackFrames: blacks, freezeFrames: [{ duration: 3.2 }], silences: [{ duration: 5.1 }],
      loudness: { integratedLufs: -22.5, truePeakDbfs: 0.4 }
    }, { contract: { profile: { width: 1080, height: 1920, fps: 30 }, audio: { targetLufs: -14 } } });
    const vrRules = new Set(evalRes.findings.map((f) => f.rule));
    for (const r of ['VR-02', 'VR-04', 'VR-05', 'VR-06', 'VR-07']) assert.ok(vrRules.has(r));

    const tmp = await makeTmp();
    const dummy = path.join(tmp, 'sample.mp4');
    await fs.writeFile(dummy, 'x', 'utf8');
    assert.equal((await probeMedia(dummy, { noFfmpeg: true })).degraded, true);
    assert.equal((await verifyRenderedVideo(dummy, { noFfmpeg: true })).degraded, true);
  });

  it('real FFmpeg end-to-end probe -> edit -> verify + Contact Sheet when FFmpeg is installed', async () => {
    const ff = await detectFfmpeg();
    if (!ff.available) return;
    const tmp = await makeTmp();
    const srcMp4 = path.join(tmp, 'src.mp4');
    const outMp4 = path.join(tmp, 'final.mp4');
    const sheetPng = path.join(tmp, 'sheet.png');
    await execBin(ff.ffmpeg, [
      '-y', '-f', 'lavfi', '-i', 'testsrc2=duration=4:size=1280x720:rate=30',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', srcMp4
    ]);
    const probed = await probeMedia(srcMp4);
    assert.equal(probed.degraded, false);
    assert.equal(probed.files[0].video.width, 1280);

    const edl = {
      version: '1.0', title: 'FFmpeg E2E', mode: 'montage', profile: 'bilibili-16x9', rhythm: 'energetic',
      targetDurationSec: 3.0,
      clips: [
        { id: 'c1', src: srcMp4, kind: 'video', inSec: 0, outSec: 1.5, clipDurationSec: 4, shotSize: 'wide', reason: 'open', provenance: { source: 'local', license: 'user-owned' } },
        { id: 'c2', src: srcMp4, kind: 'video', inSec: 2.0, outSec: 3.5, clipDurationSec: 4, shotSize: 'closeup', reason: 'close', provenance: { source: 'local', license: 'user-owned' } }
      ]
    };
    const edlPath = path.join(tmp, 'e2e.edl.json');
    await fs.writeFile(edlPath, JSON.stringify(edl), 'utf8');
    const contractRes = await execFileAsync('node', [path.join(CUT_SCRIPTS, 'contract.mjs'), 'init', '--dir', tmp, '--profile', 'bilibili-16x9', '--rhythm', 'energetic', '--json']);
    const cPath = JSON.parse(contractRes.stdout).path;
    const contract = JSON.parse(contractRes.stdout).contract;

    await execFileAsync('node', [path.join(CUT_SCRIPTS, 'edit.mjs'), edlPath, '--contract', cPath, '--out', outMp4]);
    const verified = await verifyRenderedVideo(outMp4, { edl, contract, sheet: sheetPng });
    assert.equal(verified.degraded, false);
    assert.equal(verified.summary.errors, 0, JSON.stringify(verified.findings, null, 2));
    assert.equal(verified.probe.video.width, 1920);
    assert.ok((await fs.stat(sheetPng)).size > 1000, 'Contact Sheet PNG should be rendered');
  });

  it('v0.2: checkpoint gate enforcement, real xfade + colorGrade + voiceEnhance, silence-cut & ref-brief analysis', async () => {
    const tmp = await makeTmp();
    // 1. Checkpoint approval gate rejects unapproved completed on gated stage
    await assert.rejects(() => saveCheckpoint(tmp, { stage: 'edl', status: 'completed', approved: false }), /GATE VIOLATION/);
    await saveCheckpoint(tmp, { stage: 'edl', status: 'awaiting_human', artifact: 'edl.json' });
    await approveCheckpoint(tmp, 'edl', 'looks great');
    const st = await readStatus(tmp);
    assert.equal(st.stages.edl.status, 'completed');
    assert.equal(st.stages.edl.humanApproved, true);

    const ff = await detectFfmpeg();
    if (!ff.available) return;

    // 2. Synthesize clip with 1.5s tone -> 1.5s dead silence -> 1.5s tone for real silence-cut + ref-brief test
    const talkMp4 = path.join(tmp, 'talk.mp4');
    await execBin(ff.ffmpeg, [
      '-y',
      '-f', 'lavfi', '-i', 'testsrc2=duration=4.5:size=640x360:rate=30',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1.5',
      '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono:d=1.5',
      '-f', 'lavfi', '-i', 'sine=frequency=520:duration=1.5',
      '-filter_complex', '[1:a][2:a][3:a]concat=n=3:v=0:a=1[a]',
      '-map', '0:v', '-map', '[a]',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', talkMp4
    ]);
    const sil = await runSilenceDetect(talkMp4, { noise: '-35dB', minDur: 0.6, pad: 0.1 });
    assert.equal(sil.degraded, false);
    assert.ok(sil.silences.length >= 1, 'should detect mid-clip dead air');
    const tightMp4 = path.join(tmp, 'tight.mp4');
    const cutRes = await runSilenceCut(talkMp4, tightMp4, { noise: '-35dB', minDur: 0.6, pad: 0.1 });
    assert.ok(cutRes.keptDurationSec < 3.8, `expected tight cut < 3.8s, got ${cutRes.keptDurationSec}`);

    const brief = await runRefBrief(talkMp4);
    assert.equal(brief.degraded, false);
    assert.equal(brief.audioProfile.hasAudio, true);

    // 3. Real xfade dissolve + warm-film colorGrade + voiceEnhance render
    const xOut = path.join(tmp, 'xfade.mp4');
    const edl = {
      version: '1.0', title: 'Xfade Test', mode: 'montage', profile: 'bilibili-16x9', colorGrade: 'warm-film', targetDurationSec: 3.5,
      clips: [
        { id: 'c1', src: talkMp4, kind: 'video', inSec: 0, outSec: 2.0, shotSize: 'wide', reason: 'open' },
        { id: 'c2', src: talkMp4, kind: 'video', inSec: 2.0, outSec: 4.0, shotSize: 'closeup', transitionIn: 'dissolve', transitionSec: 0.5, reason: 'dissolve' }
      ],
      audio: { voiceover: talkMp4, voiceEnhance: true }
    };
    const plan = buildEditPlan(edl, { profile: { width: 640, height: 360, fps: 30 }, audio: { targetLufs: -14 } }, xOut, { baseDir: tmp });
    assert.equal(plan.hasXfade, true);
    assert.ok(plan.ffmpegArgs.join(' ').includes('xfade=transition=fade'));
    assert.ok(plan.ffmpegArgs.join(' ').includes('afftdn'));
    await execBin(ff.ffmpeg, plan.ffmpegArgs);
    assert.ok((await fs.stat(xOut)).size > 5000);
  });

  it('cutsmith budget.mjs passes', async () => {
    const { stdout } = await execFileAsync('node', [path.join(CUT_SCRIPTS, 'budget.mjs')]);
    assert.ok(stdout.includes('全部在预算内'), stdout);
  });
});
