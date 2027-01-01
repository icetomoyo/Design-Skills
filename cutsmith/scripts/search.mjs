// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Cutsmith - multi-source free stock video search & downloader with provenance logging. Zero generative APIs, zero npm deps.
import path from 'node:path';
import fs from 'node:fs/promises';
import { runMain } from './lib/cli.mjs';
import { detectFfmpeg, execBin } from './lib/ffutil.mjs';

function usage() {
  return [
    'Cutsmith 免费真实视频素材寻源器（Archive.org / NASA / Wikimedia 免 Key；Pexels / Pixabay 免费 Key）。',
    '',
    '用法：',
    '  node scripts/search.mjs "<关键词>" [options]',
    '',
    '选项：',
    '  --sources <list>    来源列表，逗号分隔：archive,nasa,wikimedia,pexels,pixabay（默认全部可用源）',
    '  --limit <N>         每源最多返回条数（默认 4）',
    '  --out <dir>         下载与 provenance.json 输出目录',
    '  --download          下载匹配视频到本地 --out 目录并登记版权溯源',
    '  --thumbs            下载后自动用 FFmpeg 抽取中帧缩略图至 <out>/thumbnails/ 供目视挑片',
    '  --json              输出结构化 JSON'
  ].join('\n');
}

// Pure response normalizers (exported for deterministic unit tests)
export function normalizeArchiveResults(json, limit = 4) {
  const docs = json?.response?.docs || [];
  return docs.slice(0, limit).map((d) => ({
    id: `archive_${d.identifier}`,
    source: 'archive.org',
    title: String(d.title || d.identifier),
    url: `https://archive.org/details/${encodeURIComponent(d.identifier)}`,
    downloadUrl: `https://archive.org/download/${encodeURIComponent(d.identifier)}/${encodeURIComponent(d.identifier)}.mp4`,
    license: String(d.licenseurl || 'Public Domain / Internet Archive'),
    author: String(d.creator || 'Internet Archive'),
    durationSec: d.runtime ? parseFloat(String(d.runtime)) || null : null
  }));
}

export function normalizeNasaResults(json, limit = 4) {
  const items = json?.collection?.items || [];
  return items.slice(0, limit).map((it) => {
    const meta = (it.data && it.data[0]) || {};
    const thumb = (it.links || []).find((l) => l.rel === 'preview')?.href || null;
    return {
      id: `nasa_${meta.nasa_id || 'item'}`,
      source: 'nasa',
      title: String(meta.title || meta.nasa_id || 'NASA Video'),
      url: `https://images.nasa.gov/details-${encodeURIComponent(meta.nasa_id || '')}`,
      assetManifestUrl: it.href || null,
      thumbnailUrl: thumb,
      license: 'NASA Public Domain (US Government Work)',
      author: String(meta.center || 'NASA'),
      durationSec: null
    };
  });
}

export function normalizeWikimediaResults(json, limit = 4) {
  const pages = Object.values(json?.query?.pages || {});
  const out = [];
  for (const p of pages) {
    const info = (p.imageinfo && p.imageinfo[0]) || null;
    if (!info || !info.url) continue;
    if (!/\.(webm|mp4|ogv)$/i.test(info.url)) continue;
    out.push({
      id: `wiki_${p.pageid}`,
      source: 'wikimedia',
      title: String(p.title || '').replace(/^File:/, ''),
      url: info.descriptionurl || info.url,
      downloadUrl: info.url,
      license: info.extmetadata?.LicenseShortName?.value || 'Wikimedia Commons Free License',
      author: (info.extmetadata?.Artist?.value || 'Wikimedia Commons').replace(/<[^>]+>/g, '').trim(),
      durationSec: info.duration ? Math.round(info.duration * 10) / 10 : null
    });
    if (out.length >= limit) break;
  }
  return out;
}

export function normalizePexelsResults(json, limit = 4) {
  const vids = json?.videos || [];
  return vids.slice(0, limit).map((v) => {
    const files = (v.video_files || []).filter((f) => f.file_type === 'video/mp4').sort((a, b) => (b.width || 0) - (a.width || 0));
    const best = files.find((f) => (f.width || 0) <= 1920) || files[0] || {};
    return {
      id: `pexels_${v.id}`,
      source: 'pexels',
      title: `Pexels #${v.id} (${v.width}x${v.height})`,
      url: v.url,
      downloadUrl: best.link || null,
      thumbnailUrl: v.image || null,
      license: 'Pexels Free License (attribution optional)',
      author: v.user?.name || 'Pexels Creator',
      durationSec: v.duration || null,
      width: best.width || v.width,
      height: best.height || v.height
    };
  });
}

export function normalizePixabayResults(json, limit = 4) {
  const hits = json?.hits || [];
  return hits.slice(0, limit).map((h) => {
    const best = h.videos?.large || h.videos?.medium || h.videos?.small || {};
    return {
      id: `pixabay_${h.id}`,
      source: 'pixabay',
      title: h.tags || `Pixabay #${h.id}`,
      url: h.pageURL,
      downloadUrl: best.url || null,
      license: 'Pixabay Content License',
      author: h.user || 'Pixabay Creator',
      durationSec: h.duration || null,
      width: best.width || null,
      height: best.height || null
    };
  });
}

async function fetchJson(url, headers = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'Cutsmith/1.0 (Design-Skills)', ...headers }, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function searchSources(query, opts = {}) {
  const limit = opts.limit || 4;
  const requested = opts.sources || ['archive', 'nasa', 'wikimedia', 'pexels', 'pixabay'];
  const results = [];
  const notes = [];

  for (const src of requested) {
    try {
      if (src === 'archive') {
        const q = encodeURIComponent(`(${query}) AND mediatype:movies AND format:MPEG4`);
        const url = `https://archive.org/advancedsearch.php?q=${q}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=licenseurl&fl[]=runtime&rows=${limit}&output=json`;
        results.push(...normalizeArchiveResults(await fetchJson(url), limit));
      } else if (src === 'nasa') {
        const url = `https://images-api.nasa.gov/search?q=${encodeURIComponent(query)}&media_type=video&page_size=${limit}`;
        results.push(...normalizeNasaResults(await fetchJson(url), limit));
      } else if (src === 'wikimedia') {
        const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(query + ' filetype:video')}&gsrlimit=${limit * 2}&prop=imageinfo&iiprop=url|extmetadata|size&format=json`;
        results.push(...normalizeWikimediaResults(await fetchJson(url), limit));
      } else if (src === 'pexels') {
        const key = process.env.PEXELS_API_KEY;
        if (!key) { notes.push('跳过 pexels：未配置环境变量 PEXELS_API_KEY（可免费申请）'); continue; }
        const url = `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=${limit}`;
        results.push(...normalizePexelsResults(await fetchJson(url, { Authorization: key }), limit));
      } else if (src === 'pixabay') {
        const key = process.env.PIXABAY_API_KEY;
        if (!key) { notes.push('跳过 pixabay：未配置环境变量 PIXABAY_API_KEY（可免费申请）'); continue; }
        const url = `https://pixabay.com/api/videos/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(query)}&per_page=${limit}`;
        results.push(...normalizePixabayResults(await fetchJson(url), limit));
      }
    } catch (e) {
      notes.push(`${src} 检索失败：${e.message}`);
    }
  }
  return { query, count: results.length, results, notes };
}

export async function recordProvenance(outDir, entries) {
  await fs.mkdir(outDir, { recursive: true });
  const provPath = path.join(outDir, 'provenance.json');
  let existing = [];
  try { existing = JSON.parse(await fs.readFile(provPath, 'utf8')); } catch {}
  const byId = new Map(existing.map((e) => [e.id, e]));
  for (const e of entries) byId.set(e.id, { ...e, recordedAt: new Date().toISOString() });
  const merged = [...byId.values()];
  await fs.writeFile(provPath, JSON.stringify(merged, null, 2) + '\n', 'utf8');
  return provPath;
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('--help') || args.includes('-h')) { console.log(usage()); return 0; }
  const query = args.find((a) => !a.startsWith('--'));
  if (!query) throw new Error('请提供检索关键词');
  const getOpt = (n, fb = null) => { const i = args.indexOf(n); return i !== -1 && i + 1 < args.length ? args[i + 1] : fb; };
  const sourcesArg = getOpt('--sources');
  const sources = sourcesArg ? sourcesArg.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) : undefined;
  const limit = parseInt(getOpt('--limit', '4'), 10) || 4;
  const outDir = getOpt('--out');
  const doDownload = args.includes('--download');
  const asJson = args.includes('--json');

  const res = await searchSources(query, { sources, limit });
  const downloaded = [];
  if (doDownload) {
    if (!outDir) throw new Error('--download 必须配合 --out <目录>');
    await fs.mkdir(outDir, { recursive: true });
    for (const item of res.results) {
      let dlUrl = item.downloadUrl;
      if (!dlUrl && item.assetManifestUrl) {
        try {
          const urls = await fetchJson(item.assetManifestUrl);
          dlUrl = (urls || []).find((u) => /\.mp4$/i.test(u));
        } catch {}
      }
      if (!dlUrl) continue;
      const ext = path.extname(new URL(dlUrl).pathname) || '.mp4';
      const localPath = path.join(outDir, `${item.id.replace(/[^a-zA-Z0-9_-]/g, '_')}${ext}`);
      try {
        const resp = await fetch(dlUrl, { headers: { 'User-Agent': 'Cutsmith/1.0' } });
        if (!resp.ok) continue;
        const buf = Buffer.from(await resp.arrayBuffer());
        await fs.writeFile(localPath, buf);
        let thumbnailPath = null;
        if (args.includes('--thumbs')) {
          const ff = await detectFfmpeg();
          if (ff.ffmpeg) {
            const thumbDir = path.join(outDir, 'thumbnails');
            await fs.mkdir(thumbDir, { recursive: true });
            thumbnailPath = path.join(thumbDir, `${item.id.replace(/[^a-zA-Z0-9_-]/g, '_')}.jpg`);
            await execBin(ff.ffmpeg, ['-y', '-ss', '1', '-i', localPath, '-frames:v', '1', '-vf', 'scale=480:-1', thumbnailPath]).catch(() => { thumbnailPath = null; });
          }
        }
        downloaded.push({ ...item, localPath, thumbnailPath });
      } catch (e) {
        res.notes.push(`下载 ${item.id} 失败：${e.message}`);
      }
    }
    if (downloaded.length) res.provenancePath = await recordProvenance(outDir, downloaded);
  }

  if (asJson) {
    console.log(JSON.stringify({ ...res, downloaded }, null, 2));
  } else {
    console.log(`cutsmith search: "${query}" -> 命中 ${res.count} 条真实素材`);
    for (const r of res.results) {
      console.log(`  [${r.source}] ${r.id} | ${r.title} (${r.durationSec ? r.durationSec + 's' : '时长未知'}) | ${r.license}`);
      console.log(`    ${r.url}`);
    }
    for (const n of res.notes) console.log(`  [note] ${n}`);
    if (downloaded.length) console.log(`已下载 ${downloaded.length} 个素材并登记溯源：${res.provenancePath}`);
  }
  return 0;
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirect) runMain(main, 'cutsmith-search');
