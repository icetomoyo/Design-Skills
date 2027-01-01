// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Cutsmith - FFmpeg/FFprobe auto-discovery (PATH + standard OS install dirs) and safe execution helpers. Zero dependencies.
import path from 'node:path';
import fs from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export function installHint() {
  if (process.platform === 'win32') return 'Windows 安装 FFmpeg：winget install Gyan.FFmpeg（装完重开终端，或配置 CUTSMITH_FFMPEG / CUTSMITH_FFPROBE）';
  if (process.platform === 'darwin') return 'macOS 安装 FFmpeg：brew install ffmpeg';
  return 'Linux 安装 FFmpeg：sudo apt install ffmpeg';
}

export async function execBin(bin, args, opts = {}) {
  const timeout = opts.timeout || 120000;
  return execFileAsync(bin, args, {
    timeout,
    maxBuffer: 32 * 1024 * 1024,
    windowsHide: true,
    ...opts
  });
}

async function exists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

function candidatePaths(name) {
  const exe = process.platform === 'win32' ? `${name}.exe` : name;
  const list = [name];
  if (process.platform === 'win32') {
    const local = process.env.LOCALAPPDATA || '';
    const profile = process.env.USERPROFILE || '';
    const pf = process.env['ProgramFiles'] || 'C:\\Program Files';
    list.push(
      path.join('C:\\ffmpeg\\bin', exe),
      path.join(pf, 'ffmpeg\\bin', exe),
      local && path.join(local, 'Microsoft\\WinGet\\Links', exe),
      profile && path.join(profile, 'scoop\\shims', exe),
      path.join('C:\\ProgramData\\chocolatey\\bin', exe)
    );
  } else if (process.platform === 'darwin') {
    list.push(`/opt/homebrew/bin/${exe}`, `/usr/local/bin/${exe}`);
  } else {
    list.push(`/usr/bin/${exe}`, `/usr/local/bin/${exe}`);
  }
  return list.filter(Boolean);
}

async function wingetFfmpegBins(name) {
  if (process.platform !== 'win32') return [];
  const local = process.env.LOCALAPPDATA || '';
  if (!local) return [];
  const pkgRoot = path.join(local, 'Microsoft', 'WinGet', 'Packages');
  const found = [];
  try {
    const pkgs = await fs.readdir(pkgRoot);
    for (const pkg of pkgs) {
      if (!/ffmpeg/i.test(pkg)) continue;
      const pkgDir = path.join(pkgRoot, pkg);
      const direct = path.join(pkgDir, 'bin', `${name}.exe`);
      if (await exists(direct)) found.push(direct);
      const subs = await fs.readdir(pkgDir).catch(() => []);
      for (const s of subs) {
        const subBin = path.join(pkgDir, s, 'bin', `${name}.exe`);
        if (await exists(subBin)) found.push(subBin);
      }
    }
  } catch {}
  return found;
}

async function resolveBinary(explicit, name) {
  const wg = await wingetFfmpegBins(name);
  const cands = [...(explicit ? [explicit] : []), ...candidatePaths(name), ...wg];
  for (const bin of cands) {
    if (bin !== name && !(await exists(bin))) continue;
    try {
      const r = await execBin(bin, ['-version'], { timeout: 5000 });
      const ver = (r.stdout || '').split(/\r?\n/)[0] || 'ok';
      return { bin, version: ver };
    } catch {}
  }
  return { bin: null, version: null };
}

export async function detectFfmpeg(forceNone = false) {
  if (forceNone || process.env.CUTSMITH_NO_FFMPEG === '1') {
    return { ffmpeg: null, ffprobe: null, ffmpegVersion: null, ffprobeVersion: null, available: false, hint: installHint() };
  }
  const ff = await resolveBinary(process.env.CUTSMITH_FFMPEG || null, 'ffmpeg');
  const fp = await resolveBinary(process.env.CUTSMITH_FFPROBE || null, 'ffprobe');
  return {
    ffmpeg: ff.bin,
    ffprobe: fp.bin,
    ffmpegVersion: ff.version,
    ffprobeVersion: fp.version,
    available: Boolean(ff.bin && fp.bin),
    canEncode: Boolean(ff.bin),
    hint: installHint()
  };
}
