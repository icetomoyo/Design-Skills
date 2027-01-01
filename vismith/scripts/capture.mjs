// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Vismith - zero-dependency headless browser capture & rendered-DOM visual gates (M4/M5, HLD §7).
// Usage: node scripts/capture.mjs <file.html|url> [--out dir] [--viewports 1280x800,390x844] [--slices] [--wait 450] [--emulate-dark] [--browser path] [--config rules.json] [--json] [--strict]
import path from 'node:path';
import fs from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runMain } from './lib/cli.mjs';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf'
};

function usage() {
  return [
    'Vismith 渲染态截图与确定性视觉检查（零依赖，自动探测本机 Chrome/Edge；无浏览器时优雅降级）。',
    '',
    '用法：',
    '  node scripts/capture.mjs <file.html|http://url> [options]',
    '',
    '选项：',
    '  --out <dir>              截图输出目录（默认 .vismith/captures）',
    '  --viewports <WxH,...>    视口列表（默认 1280x800,390x844）',
    '  --slices                 按视口高度逐屏切原尺寸图（用于视觉打磨环，最多 --max-slices 张）',
    '  --max-slices <N>         逐屏切片上限（默认 5）',
    '  --scale <1|2>            设备像素比 deviceScaleFactor（默认 1；高清审图可设 2）',
    '  --wait <ms>              load 后稳定等待时间（默认 450ms）',
    '  --emulate-dark           通过 CDP 模拟 prefers-color-scheme: dark 媒体查询',
    '  --browser <path>         指定 Chrome/Edge/Chromium 可执行文件路径（亦可用 VISMITH_BROWSER）',
    '  --config <rules.json>    豁免配置文件（默认 .vismith/rules.json）',
    '  --no-shots               只跑渲染态检查，不落盘截图',
    '  --json                   输出结构化 JSON（与 checks.mjs findings 同构）',
    '  --strict                 存在 error 或确定性 warning（如 V-12）时以退出码 1 结束（无浏览器降级恒返回 0）',
    '  --help                   打印本帮助',
    '',
    '确定性视觉门禁（V-01 ~ V-12）：',
    '  V-01 render-contrast       HTML 与 SVG <text> 真实计算前景/背景 WCAG 对比度（正文 4.5 / 大字 3.0）',
    '  V-02 horizontal-overflow   视口横向溢出或被 overflow-x:hidden 裁切的越界内容',
    '  V-03 runtime-error         页面加载期未捕获异常或 console.error',
    '  V-04 broken-media          可见 <img> 加载失败或字体/样式表 404 回退',
    '  V-05 blank-or-hidden       首屏空白或大批内容卡在 opacity:0',
    '  V-06 accent-footprint      首屏高彩度色块（OKLCH C >= 0.11）占视口面积 > 12%',
    '  V-07 non-text-contrast     表单控件/图标边界（<3:1）与 SVG 图形主线条/描边按钮过淡',
    '  V-08 perceptual-readability 暗面/小字 APCA 感知可读性过低（抓 WCAG 通过但肉眼发灰）与过小微字',
    '  V-09 fold-clip-occlusion   首屏标题/主钮被底边腰斩、容器截字或元素遮挡文字',
    '  V-10 keyboard-focus-ring   真实 Tab 键焦点可见性、焦点环对比度（>=3:1）与防 overflow:hidden 裁切',
    '  V-11 mobile-ergonomics     移动端（<640px）触控热区（<44x44px，排除行内链接）与主标题折行/水平溢出',
    '  V-12 hover-layout-shift    桌面端（>=640px）真实悬停交互控件引发自身布局尺寸或邻近元素位移 >= 1px'
  ].join('\n');
}

function parseArgs(argv) {
  const opts = {
    target: null, out: null, viewports: [{ w: 1280, h: 800 }, { w: 390, h: 844 }],
    slices: false, maxSlices: 5, scale: 1, wait: 450, browser: null, config: null,
    emulateDark: false, noShots: false, json: false, strict: false, help: false
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--strict') opts.strict = true;
    else if (a === '--slices') opts.slices = true;
    else if (a === '--no-shots') opts.noShots = true;
    else if (a === '--emulate-dark') opts.emulateDark = true;
    else if (a === '--out') opts.out = argv[++i];
    else if (a === '--browser') opts.browser = argv[++i];
    else if (a === '--config') opts.config = argv[++i];
    else if (a === '--scale') opts.scale = Math.max(1, Math.min(2, parseFloat(argv[++i]) || 1));
    else if (a === '--wait') opts.wait = Math.max(0, parseInt(argv[++i], 10) || 450);
    else if (a === '--max-slices') opts.maxSlices = Math.max(1, Math.min(12, parseInt(argv[++i], 10) || 5));
    else if (a === '--viewports' || a === '--viewport') {
      const parsed = String(argv[++i] || '').split(',').map((s) => {
        const m = /^(\d{3,4})x(\d{3,4})$/i.exec(s.trim());
        return m ? { w: parseInt(m[1], 10), h: parseInt(m[2], 10) } : null;
      }).filter(Boolean);
      if (parsed.length) opts.viewports = parsed;
    } else if (!a.startsWith('--') && !opts.target) opts.target = a;
  }
  return opts;
}

async function exists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

export async function findBrowser(explicit) {
  if (explicit === 'none') return null;
  const cand = [];
  if (explicit) cand.push(explicit);
  if (process.env.VISMITH_BROWSER) cand.push(process.env.VISMITH_BROWSER);
  if (process.platform === 'win32') {
    const pf = process.env['ProgramFiles'] || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const local = process.env['LOCALAPPDATA'] || '';
    cand.push(
      path.join(pf, 'Google\\Chrome\\Application\\chrome.exe'),
      path.join(pf86, 'Google\\Chrome\\Application\\chrome.exe'),
      local && path.join(local, 'Google\\Chrome\\Application\\chrome.exe'),
      path.join(pf86, 'Microsoft\\Edge\\Application\\msedge.exe'),
      path.join(pf, 'Microsoft\\Edge\\Application\\msedge.exe'),
      local && path.join(local, 'Chromium\\Application\\chrome.exe')
    );
  } else if (process.platform === 'darwin') {
    cand.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium'
    );
  } else {
    for (const bin of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge']) {
      try {
        const found = execFileSync('which', [bin], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
        if (found) cand.push(found);
      } catch {}
    }
  }
  for (const p of cand) if (p && await exists(p)) return p;
  return null;
}

// ---------------- tiny zero-dep RFC-6455 WebSocket fallback (for Node 18/20) ----------------
function connectRawWs(wsUrl) {
  return new Promise((resolve, reject) => {
    const u = new URL(wsUrl);
    const sock = net.connect(Number(u.port), u.hostname);
    const key = crypto.randomBytes(16).toString('base64');
    let upgraded = false;
    let buf = Buffer.alloc(0);
    const listeners = { message: [], close: [], error: [] };
    const api = {
      send(str) {
        const data = Buffer.from(str, 'utf8');
        const mask = crypto.randomBytes(4);
        let head;
        if (data.length < 126) {
          head = Buffer.alloc(6); head[0] = 0x81; head[1] = 0x80 | data.length; mask.copy(head, 2);
        } else if (data.length < 65536) {
          head = Buffer.alloc(8); head[0] = 0x81; head[1] = 0x80 | 126; head.writeUInt16BE(data.length, 2); mask.copy(head, 4);
        } else {
          head = Buffer.alloc(14); head[0] = 0x81; head[1] = 0x80 | 127; head.writeBigUInt64BE(BigInt(data.length), 2); mask.copy(head, 10);
        }
        const masked = Buffer.alloc(data.length);
        for (let i = 0; i < data.length; i++) masked[i] = data[i] ^ mask[i & 3];
        sock.write(Buffer.concat([head, masked]));
      },
      on(ev, fn) { if (listeners[ev]) listeners[ev].push(fn); },
      close() { try { sock.end(); } catch {} }
    };
    sock.on('connect', () => {
      sock.write(
        `GET ${u.pathname}${u.search} HTTP/1.1\r\nHost: ${u.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`
      );
    });
    let frag = [];
    sock.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (!upgraded) {
        const idx = buf.indexOf('\r\n\r\n');
        if (idx === -1) return;
        const hdr = buf.slice(0, idx).toString('utf8');
        if (!/^HTTP\/1\.1 101 /i.test(hdr)) { reject(new Error('WS upgrade failed: ' + hdr.split('\r\n')[0])); sock.destroy(); return; }
        upgraded = true;
        buf = buf.slice(idx + 4);
        resolve(api);
      }
      while (buf.length >= 2) {
        const fin = (buf[0] & 0x80) !== 0;
        const op = buf[0] & 0x0f;
        const masked = (buf[1] & 0x80) !== 0;
        let len = buf[1] & 0x7f;
        let off = 2;
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
        else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
        const maskLen = masked ? 4 : 0;
        if (buf.length < off + maskLen + len) return;
        let payload = buf.slice(off + maskLen, off + maskLen + len);
        if (masked) {
          const m = buf.slice(off, off + 4);
          payload = Buffer.from(payload);
          for (let i = 0; i < payload.length; i++) payload[i] ^= m[i & 3];
        }
        buf = buf.slice(off + maskLen + len);
        if (op === 8) { sock.end(); return; }
        if (op === 9) { // pong
          const pong = Buffer.alloc(6); pong[0] = 0x8a; pong[1] = 0x80; sock.write(pong); continue;
        }
        if (op === 1 || op === 0) {
          frag.push(payload);
          if (fin) {
            const msg = Buffer.concat(frag).toString('utf8'); frag = [];
            for (const fn of listeners.message) fn(msg);
          }
        }
      }
    });
    sock.on('error', (e) => { if (!upgraded) reject(e); else for (const fn of listeners.error) fn(e); });
    sock.on('close', () => { for (const fn of listeners.close) fn(); });
  });
}

async function connectWs(wsUrl) {
  if (typeof globalThis.WebSocket === 'function') {
    return new Promise((resolve, reject) => {
      const ws = new globalThis.WebSocket(wsUrl);
      const listeners = { message: [], close: [], error: [] };
      ws.addEventListener('open', () => resolve({
        send: (s) => ws.send(s),
        on: (ev, fn) => { if (listeners[ev]) listeners[ev].push(fn); },
        close: () => { try { ws.close(); } catch {} }
      }));
      ws.addEventListener('message', (e) => { for (const fn of listeners.message) fn(String(e.data)); });
      ws.addEventListener('close', () => { for (const fn of listeners.close) fn(); });
      ws.addEventListener('error', (e) => { reject(new Error('WebSocket error')); for (const fn of listeners.error) fn(e); });
    });
  }
  return connectRawWs(wsUrl);
}

function httpGetJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch (e) { reject(e); } });
    }).on('error', reject);
  });
}

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const absRoot = path.resolve(rootDir);
    const srv = http.createServer(async (req, res) => {
      try {
        const u = new URL(req.url, 'http://127.0.0.1');
        const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
        const full = path.resolve(absRoot, rel);
        if (!full.startsWith(absRoot)) { res.writeHead(403); res.end('Forbidden'); return; }
        const data = await fs.readFile(full);
        const ext = path.extname(full).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        res.end(data);
      } catch {
        res.writeHead(404); res.end('Not Found');
      }
    });
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      resolve({ server: srv, port: addr.port, close: () => new Promise((r) => srv.close(() => r())) });
    });
  });
}

async function launchBrowser(browserPath) {
  const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-cdp-'));
  const args = [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
    '--force-device-scale-factor=1', '--remote-debugging-port=0',
    '--user-data-dir=' + userDataDir, '--hide-scrollbars', '--mute-audio',
    '--no-first-run', '--no-default-browser-check', 'about:blank'
  ];
  const proc = spawn(browserPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  const wsBrowser = await new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => reject(new Error('浏览器启动超时（15s）：' + stderr.slice(-240))), 15000);
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
      const m = /DevTools listening on (ws:\/\/[^\s]+)/.exec(stderr);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
    proc.on('exit', (code) => { clearTimeout(timer); reject(new Error('浏览器提前退出（code ' + code + '）：' + stderr.slice(-240))); });
    proc.on('error', (e) => { clearTimeout(timer); reject(e); });
  });
  const port = new URL(wsBrowser).port;
  let pageWs = null;
  for (let i = 0; i < 20; i++) {
    const list = await httpGetJson(`http://127.0.0.1:${port}/json/list`);
    const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    if (page) { pageWs = page.webSocketDebuggerUrl; break; }
    await new Promise((r) => setTimeout(r, 100));
  }
  if (!pageWs) throw new Error('未找到可连接的浏览器页面目标');
  const ws = await connectWs(pageWs);
  let seq = 0;
  const pending = new Map();
  const evListeners = new Map();
  ws.on('message', (raw) => {
    let msg; try { msg = JSON.parse(raw); } catch { return; }
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else resolve(msg.result);
    } else if (msg.method && evListeners.has(msg.method)) {
      for (const fn of evListeners.get(msg.method)) fn(msg.params || {});
    }
  });
  const send = (method, params) => new Promise((resolve, reject) => {
    const id = ++seq;
    const t = setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error('CDP 超时: ' + method)); } }, 20000);
    pending.set(id, { resolve: (v) => { clearTimeout(t); resolve(v); }, reject: (e) => { clearTimeout(t); reject(e); } });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
  });
  const on = (method, fn) => {
    if (!evListeners.has(method)) evListeners.set(method, []);
    evListeners.get(method).push(fn);
  };
  const close = async () => {
    try { ws.close(); } catch {}
    try { proc.kill(); } catch {}
    await new Promise((r) => setTimeout(r, 200));
    try { await fs.rm(userDataDir, { recursive: true, force: true }); } catch {}
  };
  return { send, on, close };
}

// ---------------- Shared in-page DOM color & background helpers ----------------
const DOM_COLOR_HELPERS = `
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const cache = {};
  const rgba = (s) => {
    if (!s || s === 'transparent') return [0, 0, 0, 0];
    if (cache[s]) return cache[s];
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = s; cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data;
    let a = 1;
    const inner = (/\\(([^)]*)\\)/.exec(s) || [])[1] || '';
    const parts = inner.split(/[\\s,/]+/).filter(Boolean);
    const raw = inner.includes('/') ? parts[parts.length - 1] : (/^(rgba|hsla)\\(/.test(s) && parts.length === 4 ? parts[3] : null);
    if (raw) a = raw.endsWith('%') ? parseFloat(raw) / 100 : parseFloat(raw);
    return (cache[s] = [d[0], d[1], d[2], isNaN(a) ? 1 : a]);
  };
  const lum = ([r, g, b]) => {
    const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const blend = (fg, bg) => {
    const a = Math.max(0, Math.min(1, fg[3]));
    return [Math.round(fg[0] * a + bg[0] * (1 - a)), Math.round(fg[1] * a + bg[1] * (1 - a)), Math.round(fg[2] * a + bg[2] * (1 - a)), 1];
  };
  const classStr = (el) => {
    if (!el) return '';
    if (typeof el.className === 'string') return el.className;
    if (el.className && typeof el.className.baseVal === 'string') return el.className.baseVal;
    return '';
  };
  const selOf = (el) => {
    if (!el || el.nodeType !== 1) return '?';
    let s = el.tagName.toLowerCase();
    if (el.id) s += '#' + el.id;
    else {
      const cls = classStr(el).trim();
      if (cls) s += '.' + cls.split(/\\s+/).slice(0, 2).join('.');
    }
    return s;
  };
  const isSrOnly = (cs, rect) => (rect.width <= 2 && rect.height <= 2) || (cs.clip === 'rect(0px, 0px, 0px, 0px)') || (cs.clipPath === 'inset(50%)');
  const isAriaHidden = (el) => {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (e.getAttribute('aria-hidden') === 'true') return true;
    }
    return false;
  };
  const isDisabled = (el) => {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (e.disabled || e.getAttribute('aria-disabled') === 'true') return true;
    }
    return false;
  };
  const isEffectivelyHidden = (el) => {
    if (!el || el.nodeType !== 1 || !el.isConnected) return true;
    for (let e = el; e && e.nodeType === 1; e = e.parentElement || (e.parentNode && e.parentNode.host) || null) {
      const tag = e.tagName.toUpperCase();
      if (tag === 'TEMPLATE') return true;
      if (tag === 'DIALOG' && !e.hasAttribute('open')) return true;
      if (e.hasAttribute('hidden')) return true;
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return true;
      if (cs.contentVisibility === 'hidden') return true;
    }
    return false;
  };
  const effOpacity = (el) => {
    let o = 1;
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden') return 0;
      o *= parseFloat(cs.opacity);
      if (o <= 0.01) return 0;
    }
    return o;
  };
  const COLOR_TOKEN_RE = /rgba?\\([^)]+\\)|hsla?\\([^)]+\\)|oklch\\([^)]+\\)|oklab\\([^)]+\\)|color\\([^)]+\\)|#[0-9a-fA-F]{3,8}/g;
  const splitTopComma = (str) => {
    const out = [];
    let depth = 0, start = 0, quote = '';
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (quote) {
        if (ch === '\\\\' && i + 1 < str.length) { i++; continue; }
        if (ch === quote) quote = '';
        continue;
      }
      if (ch === '"' || ch === "'") { quote = ch; continue; }
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (ch === ',' && depth === 0) {
        const part = str.slice(start, i).trim();
        if (part) out.push(part);
        start = i + 1;
      }
    }
    const tail = str.slice(start).trim();
    if (tail) out.push(tail);
    return out;
  };
  const parseBgImage = (bgImg) => {
    if (!bgImg || bgImg === 'none') return { ok: true, stops: null };
    const layers = splitTopComma(bgImg);
    const stops = [];
    for (const layer of layers) {
      if (layer === 'none') continue;
      if (/^url\\(/i.test(layer)) {
        if (/data:image\\/svg\\+xml/i.test(layer)) continue; // subtle procedural SVG texture
        return { ok: false, stops: null };
      }
      if (/gradient\\(/i.test(layer)) {
        const matches = layer.match(COLOR_TOKEN_RE);
        if (!matches || !matches.length) return { ok: false, stops: null };
        for (const m of matches) stops.push(rgba(m));
        continue;
      }
      return { ok: false, stops: null };
    }
    return { ok: true, stops: stops.length ? stops.slice(0, 24) : null };
  };
  const effBgStops = (el) => {
    const stack = [];
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const cs = getComputedStyle(e);
      let gradStops = null;
      if (cs.backgroundImage && cs.backgroundImage !== 'none') {
        const bh = parseFloat(cs.backgroundSize && cs.backgroundSize.split(/\\s+/)[1]);
        if (!(bh > 0 && bh <= 6)) {
          const parsed = parseBgImage(cs.backgroundImage);
          if (!parsed.ok) return null;
          gradStops = parsed.stops;
        }
      }
      const c = rgba(cs.backgroundColor);
      if (c[3] > 0.02 || gradStops) stack.push({ color: c, gradStops });
      if (c[3] >= 0.99 || (gradStops && gradStops.every((s) => s[3] >= 0.99))) break;
    }
    let out = [[255, 255, 255, 1]];
    for (let i = stack.length - 1; i >= 0; i--) {
      const layer = stack[i];
      if (layer.color[3] > 0.02) out = out.map((bg) => blend(layer.color, bg));
      if (layer.gradStops) {
        const seen = new Set();
        const next = [];
        for (const bg of out) {
          for (const st of layer.gradStops) {
            const b = blend(st, bg);
            const k = b[0] + ',' + b[1] + ',' + b[2];
            if (!seen.has(k)) { seen.add(k); next.push(b); }
          }
        }
        out = next.slice(0, 32);
      }
    }
    return out;
  };
  const effBg = (el) => {
    const stops = effBgStops(el);
    return stops && stops.length ? stops[0] : null;
  };
`;

// ---------------- In-page rendered DOM measurement script ----------------
const INSPECT_EXPR = `(() => {
${DOM_COLOR_HELPERS}
  const apcaY = ([r, g, b]) => {
    const y = 0.2126729 * Math.pow(r / 255, 2.4) + 0.7151522 * Math.pow(g / 255, 2.4) + 0.0721750 * Math.pow(b / 255, 2.4);
    return y > 0.022 ? y : y + Math.pow(0.022 - y, 1.414);
  };
  const apcaLc = (fg, bg) => {
    const yt = apcaY(fg), yb = apcaY(bg);
    if (Math.abs(yb - yt) < 0.0005) return 0;
    if (yb > yt) { const s = (Math.pow(yb, 0.56) - Math.pow(yt, 0.57)) * 1.14; return s < 0.1 ? 0 : (s - 0.027) * 100; }
    const s = (Math.pow(yb, 0.65) - Math.pow(yt, 0.62)) * 1.14; return s > -0.1 ? 0 : (s + 0.027) * 100;
  };
  const svgCache = new WeakMap();
  const getSvgShapes = (svg) => {
    if (svgCache.has(svg)) return svgCache.get(svg);
    const list = [];
    for (const sh of svg.querySelectorAll('rect, circle, ellipse, polygon, path')) {
      const cs = getComputedStyle(sh);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (!cs.fill || cs.fill === 'none') continue;
      const r = sh.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      list.push({ el: sh, rect: r, cs });
    }
    svgCache.set(svg, list);
    return list;
  };
  const resolveSvgPaint = (svg, paintStr, fillOp, elOp) => {
    if (!paintStr || paintStr === 'none') return null;
    if (paintStr.startsWith('url(')) {
      const m = /#([^)"'\\s]+)/.exec(paintStr);
      if (!m) return null;
      const grad = svg.querySelector('#' + CSS.escape(m[1]));
      if (!grad || !/gradient$/i.test(grad.tagName)) return null;
      const stops = Array.from(grad.querySelectorAll('stop'));
      if (!stops.length) return null;
      const sc = getComputedStyle(stops[Math.floor(stops.length / 2)]);
      const c = rgba(sc.stopColor);
      const so = parseFloat(sc.stopOpacity);
      return [c[0], c[1], c[2], c[3] * (isNaN(so) ? 1 : so) * fillOp * elOp];
    }
    const c = rgba(paintStr);
    return [c[0], c[1], c[2], c[3] * fillOp * elOp];
  };
  const effSvgBg = (el) => {
    const svg = el.ownerSVGElement || (el.tagName.toLowerCase() === 'svg' ? el : null);
    if (!svg) return effBg(el);
    const base = effBg(svg) || [255, 255, 255, 1];
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return base;
    const cxPt = r.left + r.width / 2, cyPt = r.top + r.height / 2;
    let out = base;
    const shapes = getSvgShapes(svg);
    for (const item of shapes) {
      if (item.el === el) break;
      const pos = item.el.compareDocumentPosition(el);
      if (!(pos & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
      const sr = item.rect;
      if (cxPt < sr.left || cxPt > sr.right || cyPt < sr.top || cyPt > sr.bottom) continue;
      let hit = false;
      try {
        if (typeof item.el.isPointInFill === 'function' && item.el.getScreenCTM) {
          const ctm = item.el.getScreenCTM();
          if (ctm) {
            const pt = svg.createSVGPoint(); pt.x = cxPt; pt.y = cyPt;
            hit = item.el.isPointInFill(pt.matrixTransform(ctm.inverse()));
          }
        } else { hit = true; }
      } catch { hit = true; }
      if (!hit) continue;
      const fo = parseFloat(item.cs.fillOpacity);
      const op = effOpacity(item.el);
      if (op <= 0.02) continue;
      const col = resolveSvgPaint(svg, item.cs.fill, isNaN(fo) ? 1 : fo, op);
      if (col && col[3] > 0.02) out = blend(col, out);
    }
    return out;
  };

  const vw = window.innerWidth, vh = window.innerHeight;
  const sw = Math.max(document.documentElement.scrollWidth, document.body ? document.body.scrollWidth : 0);
  const sh = Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0);

  // 1. Overflow offender (scrollWidth + hidden-spill)
  let overflowOffender = null;
  let clippedSpill = null;
  if (sw > vw + 1) {
    let maxR = vw;
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.right > maxR) { maxR = r.right; overflowOffender = selOf(el) + ' (right=' + Math.round(r.right) + 'px)'; }
    }
  } else {
    const rootOx = getComputedStyle(document.documentElement).overflowX;
    const bodyOx = document.body ? getComputedStyle(document.body).overflowX : 'visible';
    if (rootOx === 'hidden' || rootOx === 'clip' || bodyOx === 'hidden' || bodyOx === 'clip') {
      for (const el of document.querySelectorAll('h1, h2, h3, p, button, a, input, table, pre, code')) {
        if (isAriaHidden(el)) continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') continue;
        let inScroll = false;
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          const pox = getComputedStyle(p).overflowX;
          if (pox === 'auto' || pox === 'scroll') { inScroll = true; break; }
        }
        if (inScroll) continue;
        const r = el.getBoundingClientRect();
        if (r.width > 12 && r.height > 8 && r.right > vw + 4 && r.left < vw) {
          clippedSpill = selOf(el) + ' (right=' + Math.round(r.right) + 'px > ' + vw + 'px)';
          break;
        }
      }
    }
  }

  // 2. Broken images
  const brokenMedia = [];
  for (const img of document.querySelectorAll('img')) {
    if (isEffectivelyHidden(img)) continue;
    if (!img.complete || img.naturalWidth === 0) {
      brokenMedia.push({ selector: selOf(img), src: (img.getAttribute('src') || '').slice(0, 80) });
    }
  }

  // 3. Contrast (HTML + SVG <text>) & Perceptual Readability (V-08 APCA + micro-type)
  const lowContrast = [];
  const seenContrast = new Set();
  const perceptualIssues = [];
  const seenPerceptual = new Set();
  let visibleChars = 0;
  let visibleFoldChars = 0;
  let visibleFoldGraphics = 0;
  for (const g of document.querySelectorAll('svg, canvas, img, video')) {
    const r = g.getBoundingClientRect();
    if (r.width >= 20 && r.height >= 20 && r.top < vh && r.bottom > 0 && effOpacity(g) > 0.05) visibleFoldGraphics++;
  }

  const walker = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
  let node;
  let checkedNodes = 0;
  while ((node = walker.nextNode()) && checkedNodes < 2000) {
    const txt = (node.nodeValue || '').trim();
    if (!txt) continue;
    const el = node.parentElement;
    if (!el || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TITLE|DESC)$/.test(el.tagName.toUpperCase())) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const cs = getComputedStyle(el);
    if (isSrOnly(cs, rect)) continue;
    const op = effOpacity(el);
    if (op <= 0.05) continue;
    checkedNodes++;
    visibleChars += txt.length;
    if (rect.top < vh && rect.bottom > 0) visibleFoldChars += txt.length;
    if (isDisabled(el) || isAriaHidden(el)) continue;
    const isSvgText = el instanceof SVGElement;
    if (!isSvgText && (cs.backgroundClip === 'text' || cs.webkitBackgroundClip === 'text')) continue;

    let fgRaw, bgList;
    if (isSvgText) {
      if (!cs.fill || cs.fill === 'none' || cs.fill.startsWith('url(')) continue;
      fgRaw = rgba(cs.fill);
      const fo = parseFloat(cs.fillOpacity);
      if (!isNaN(fo)) fgRaw = [fgRaw[0], fgRaw[1], fgRaw[2], fgRaw[3] * fo];
      const sbg = effSvgBg(el);
      if (!sbg) continue;
      bgList = [sbg];
    } else {
      bgList = effBgStops(el);
      if (!bgList || !bgList.length) continue;
      fgRaw = rgba(cs.color);
    }

    const fs = parseFloat(cs.fontSize) || 16;
    const fw = parseInt(cs.fontWeight, 10) || 400;
    const large = fs >= 24 || (fs >= 18.66 && fw >= 700);
    const th = large ? 3.0 : 4.5;

    let worstRatio = Infinity, worstFg = null, worstBg = null;
    for (const bg of bgList) {
      const fg = blend([fgRaw[0], fgRaw[1], fgRaw[2], fgRaw[3] * op], bg);
      const r = contrast(fg, bg);
      if (r < worstRatio) { worstRatio = r; worstFg = fg; worstBg = bg; }
    }
    if (worstRatio < th) {
      const key = selOf(el) + '|' + worstFg.slice(0, 3).join(',') + '|' + worstBg.slice(0, 3).join(',');
      if (!seenContrast.has(key)) {
        seenContrast.add(key);
        lowContrast.push({
          selector: selOf(el), text: txt.slice(0, 28), ratio: Number(worstRatio.toFixed(2)),
          threshold: th, fontSize: Math.round(fs), isSvg: isSvgText,
          fg: 'rgb(' + worstFg.slice(0, 3).join(',') + ')', bg: 'rgb(' + worstBg.slice(0, 3).join(',') + ')'
        });
      }
    } else if (!/^(SUP|SUB)$/.test(el.tagName.toUpperCase()) && txt.replace(/[\\s·•|/\\-–—]/g, '').length >= 1) {
      const lc = Math.abs(apcaLc(worstFg, worstBg));
      const bgLum = lum(worstBg);
      const darkDim = bgLum < 0.18 && fs < 18 && lc < 55;
      const smallLightDim = fs <= 13 && fw <= 400 && lc < 58;
      const microText = fs < 10.5 || (/^(P|LI|DD|BLOCKQUOTE)$/.test(el.tagName.toUpperCase()) && txt.length > 60 && fs < 11.8);
      if (darkDim || smallLightDim || microText) {
        const kind = microText ? 'micro-type' : (darkDim ? 'dark-apca-dim' : 'small-apca-dim');
        const pkey = kind + '|' + selOf(el) + '|' + worstFg.slice(0, 3).join(',');
        if (!seenPerceptual.has(pkey)) {
          seenPerceptual.add(pkey);
          perceptualIssues.push({
            kind, selector: selOf(el), text: txt.slice(0, 24), fontSize: Number(fs.toFixed(1)),
            fontWeight: fw, apca: Number(lc.toFixed(1)), wcag: Number(worstRatio.toFixed(2)),
            fg: 'rgb(' + worstFg.slice(0, 3).join(',') + ')', bg: 'rgb(' + worstBg.slice(0, 3).join(',') + ')'
          });
        }
      }
    }
  }
  lowContrast.sort((a, b) => a.ratio - b.ratio);
  perceptualIssues.sort((a, b) => a.apca - b.apca);

  // 4. Opacity-0 trap detection
  const blocks = document.querySelectorAll('main, section, article, header, h1, h2, .card, [class*="reveal"]');
  let blockTotal = 0, blockZero = 0;
  for (const b of blocks) {
    const cs = getComputedStyle(b);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = b.getBoundingClientRect();
    if (r.width < 20 || r.height < 12) continue;
    blockTotal++;
    if (parseFloat(cs.opacity) <= 0.02) blockZero++;
  }

  // 5. Accent footprint sampling (24x16 grid across first viewport, OKLCH chroma >= 0.11)
  const srgbToOklchC = ([r, g, b]) => {
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const R = lin(r), G = lin(g), B = lin(b);
    const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
    const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
    const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
    const a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
    const b2 = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
    return Math.hypot(a, b2);
  };
  let highChromaHits = 0, sampleTotal = 0;
  if (vw >= 800) {
    const cols = 24, rows = 16;
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        sampleTotal++;
        const x = Math.round(((gx + 0.5) / cols) * vw);
        const y = Math.round(((gy + 0.5) / rows) * vh);
        const stack = document.elementsFromPoint(x, y);
        let painted = null;
        for (const el of stack) {
          if (el === document.documentElement || el === document.body) break;
          const cs = getComputedStyle(el);
          if (parseFloat(cs.opacity) <= 0.1) continue;
          if (el instanceof SVGElement && el.tagName.toLowerCase() !== 'svg') {
            const fill = cs.fill;
            if (fill && fill !== 'none' && !fill.startsWith('url(')) {
              const c = rgba(fill);
              if (c[3] >= 0.45) { painted = c; break; }
            }
          } else {
            const c = rgba(cs.backgroundColor);
            if (c[3] >= 0.45) { painted = c; break; }
          }
        }
        if (painted && srgbToOklchC(painted) >= 0.11) highChromaHits++;
      }
    }
  }
  const highChromaPct = sampleTotal ? Number(((highChromaHits / sampleTotal) * 100).toFixed(1)) : 0;

  // 6. V-07 Non-text contrast (form controls, UI icons <=48px, outlined buttons, SVG diagram strokes >48px)
  const nonTextFloor = [];
  const nonTextWarn = [];
  const seenNt = new Set();
  const maxBorderContrast = (cs, parentBg) => {
    let best = 1;
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      const bw = parseFloat(cs['border' + side + 'Width']) || 0;
      const bs = cs['border' + side + 'Style'];
      if (bw < 0.5 || bs === 'none' || bs === 'hidden') continue;
      const bc = rgba(cs['border' + side + 'Color']);
      if (bc[3] <= 0.02) continue;
      best = Math.max(best, contrast(blend(bc, parentBg), parentBg));
    }
    return best;
  };
  const shadowRingColors = (cs) => {
    if (!cs.boxShadow || cs.boxShadow === 'none') return [];
    const matches = cs.boxShadow.match(COLOR_TOKEN_RE);
    if (!matches || !matches.length) return [];
    return matches.map(rgba).filter((c) => c[3] > 0.02);
  };
  const shadowRingContrast = (cs, parentBg) => {
    const cols = shadowRingColors(cs);
    if (!cols.length) return 1;
    let best = 1;
    for (const c of cols) best = Math.max(best, contrast(blend(c, parentBg), parentBg));
    return best;
  };
  // 6a. Form controls (Floor)
  for (const ctrl of document.querySelectorAll('input:not([type=hidden]):not([type=range]):not([type=color]):not([type=file]):not([type=button]):not([type=submit]):not([type=reset]), textarea, select, [role="switch"], [role="checkbox"], [role="radio"], [role="combobox"]')) {
    if (isDisabled(ctrl) || isAriaHidden(ctrl)) continue;
    const r = ctrl.getBoundingClientRect();
    if (r.width < 12 || r.height < 12 || effOpacity(ctrl) <= 0.1) continue;
    const cs = getComputedStyle(ctrl);
    if (isSrOnly(cs, r)) continue;
    const pbg = effBg(ctrl.parentElement || document.body);
    if (!pbg) continue;
    const bgc = rgba(cs.backgroundColor);
    const fillCr = bgc[3] > 0.05 ? contrast(blend(bgc, pbg), pbg) : 1;
    let best = Math.max(fillCr, maxBorderContrast(cs, pbg), shadowRingContrast(cs, pbg));
    const par = ctrl.parentElement;
    if (best < 2.95 && par && par !== document.body) {
      const pr = par.getBoundingClientRect();
      if (pr.height <= r.height + 24) {
        const pcs = getComputedStyle(par);
        const ppbg = effBg(par.parentElement || document.body) || pbg;
        const pbgc = rgba(pcs.backgroundColor);
        best = Math.max(best, pbgc[3] > 0.05 ? contrast(blend(pbgc, ppbg), ppbg) : 1, maxBorderContrast(pcs, ppbg), shadowRingContrast(pcs, ppbg));
      }
    }
    if (best < 1.35) {
      const k = 'ctrl|' + selOf(ctrl);
      if (!seenNt.has(k)) {
        seenNt.add(k);
        nonTextFloor.push({ kind: 'form-control', selector: selOf(ctrl), ratio: Number(best.toFixed(2)), threshold: 1.35 });
      }
    } else if (best < 2.95) {
      const k = 'ctrlw|' + selOf(ctrl);
      if (!seenNt.has(k)) {
        seenNt.add(k);
        nonTextWarn.push({ kind: 'form-control', selector: selOf(ctrl), ratio: Number(best.toFixed(2)), threshold: 3.0 });
      }
    }
  }
  // 6b. Interactive icons <=48px inside buttons/links (Floor)
  for (const svg of document.querySelectorAll('button svg, a svg, [role="button"] svg')) {
    const host = svg.closest('button, a, [role="button"]');
    if (!host || isDisabled(host)) continue;
    if (effOpacity(svg) <= 0.1) continue;
    const r = svg.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || r.width > 48 || r.height > 48) continue;
    const bg = effBg(host);
    if (!bg) continue;
    let best = 0;
    for (const sh of svg.querySelectorAll('path, circle, rect, line, polyline, polygon, ellipse')) {
      const cs = getComputedStyle(sh);
      if (cs.fill && cs.fill !== 'none' && !cs.fill.startsWith('url(')) {
        const c = rgba(cs.fill);
        if (c[3] > 0.05) best = Math.max(best, contrast(blend(c, bg), bg));
      }
      if (cs.stroke && cs.stroke !== 'none' && !cs.stroke.startsWith('url(')) {
        const c = rgba(cs.stroke);
        if (c[3] > 0.05) best = Math.max(best, contrast(blend(c, bg), bg));
      }
    }
    if (best > 0 && best < 2.95) {
      const k = 'icon|' + selOf(host);
      if (!seenNt.has(k)) {
        seenNt.add(k);
        nonTextFloor.push({ kind: 'ui-icon', selector: selOf(host) + ' svg', ratio: Number(best.toFixed(2)), threshold: 3.0 });
      }
    }
  }
  // 6c. Outlined buttons with dim border or shadow rim (Reflex)
  for (const btn of document.querySelectorAll('button, a[role="button"]')) {
    if (isDisabled(btn) || isAriaHidden(btn) || effOpacity(btn) <= 0.1) continue;
    const r = btn.getBoundingClientRect();
    if (r.width < 24 || r.height < 20) continue;
    const cs = getComputedStyle(btn);
    const pbg = effBg(btn.parentElement || document.body);
    if (!pbg) continue;
    const bgc = rgba(cs.backgroundColor);
    const fillCr = bgc[3] > 0.05 ? contrast(blend(bgc, pbg), pbg) : 1;
    if (fillCr >= 1.35) continue;
    const bcr = maxBorderContrast(cs, pbg);
    const scr = shadowRingContrast(cs, pbg);
    const hasBorder = ['Top', 'Right', 'Bottom', 'Left'].some((s) => (parseFloat(cs['border' + s + 'Width']) || 0) >= 0.75 && cs['border' + s + 'Style'] !== 'none' && rgba(cs['border' + s + 'Color'])[3] > 0.02);
    const hasShadow = shadowRingColors(cs).length > 0;
    const edgeCr = Math.max(bcr, scr);
    if ((hasBorder || hasShadow) && edgeCr < 1.45) {
      const k = 'btn|' + selOf(btn);
      if (!seenNt.has(k)) {
        seenNt.add(k);
        nonTextWarn.push({ kind: 'outlined-button', selector: selOf(btn), ratio: Number(edgeCr.toFixed(2)), threshold: 1.45 });
      }
    }
  }
  // 6d. SVG diagram/chart strokes >48px (Reflex)
  for (const svg of document.querySelectorAll('svg')) {
    if (isAriaHidden(svg) || effOpacity(svg) <= 0.1) continue;
    const sr = svg.getBoundingClientRect();
    if (sr.width <= 48 && sr.height <= 48) continue;
    const svgArea = sr.width * sr.height;
    let sampled = 0;
    for (const sh of svg.querySelectorAll('path, circle, ellipse, polygon, polyline, rect, line')) {
      if (sampled >= 120) break;
      const cs = getComputedStyle(sh);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (!cs.stroke || cs.stroke === 'none' || cs.stroke.startsWith('url(')) continue;
      const swPx = parseFloat(cs.strokeWidth) || 0;
      if (swPx < 0.75) continue;
      const r = sh.getBoundingClientRect();
      if (r.width < 8 && r.height < 8) continue;
      if (sh.tagName.toLowerCase() === 'rect' && (r.width * r.height) >= svgArea * 0.75) continue;
      const idCls = (sh.id || '') + ' ' + classStr(sh);
      if (/grid|rule|tick|guide|hairline|track|axis-grid|bg-ring/i.test(idCls)) continue;
      const stOp = parseFloat(cs.strokeOpacity);
      const op = effOpacity(sh) * (isNaN(stOp) ? 1 : stOp);
      if (op <= 0.02) continue;
      // Skip subtle horizontal/vertical chart grid lines spanning >60% of SVG width/height
      const isFlatLine = (sh.tagName.toLowerCase() === 'line' || sh.tagName.toLowerCase() === 'path') &&
        ((r.height <= 2 && r.width >= sr.width * 0.6) || (r.width <= 2 && r.height >= sr.height * 0.6)) &&
        swPx <= 1.25 && (!cs.fill || cs.fill === 'none');
      if (isFlatLine && op <= 0.16) continue;
      const bg = effSvgBg(sh);
      if (!bg) continue;
      // If the shape itself has a clearly visible fill, its boundary is already legible via fill
      if (cs.fill && cs.fill !== 'none' && !cs.fill.startsWith('url(')) {
        const fc = rgba(cs.fill);
        if (fc[3] > 0.2 && contrast(blend([fc[0], fc[1], fc[2], fc[3] * effOpacity(sh)], bg), bg) >= 1.55) continue;
      }
      sampled++;
      const sc = rgba(cs.stroke);
      if (sc[3] <= 0.02) continue;
      const effStroke = blend([sc[0], sc[1], sc[2], sc[3] * op], bg);
      const cr = contrast(effStroke, bg);
      if (cr < 1.45) {
        const k = 'svgstroke|' + selOf(svg) + '|' + selOf(sh) + '|' + effStroke.slice(0, 3).join(',');
        if (!seenNt.has(k)) {
          seenNt.add(k);
          nonTextWarn.push({ kind: 'svg-stroke', selector: selOf(svg) + ' ' + selOf(sh), ratio: Number(cr.toFixed(2)), threshold: 1.45 });
        }
      }
    }
  }

  // 7. V-09 Fold clipping, overflow:hidden text clipping, & text occlusion
  const clipOcclusion = [];
  const seenCo = new Set();
  if (vw >= 1024) {
    const foldTargets = document.querySelectorAll('h1, h2, main button, main a[role="button"], .hero button, .btn-primary');
    for (const el of foldTargets) {
      if (isAriaHidden(el) || effOpacity(el) <= 0.1) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 12 || r.height < 12 || r.height > 180) continue;
      const tag = el.tagName.toLowerCase();
      if (tag === 'h1' && r.top >= vh) {
        clipOcclusion.push({ kind: 'fold-clip', selector: selOf(el), detail: 'h1 整体落于首屏折线之下 (top=' + Math.round(r.top) + 'px)' });
      } else if (r.top < vh - 2 && r.bottom > vh + 5 && (tag === 'h1' || tag === 'h2' || r.top >= vh - 36)) {
        const k = 'fold|' + selOf(el);
        if (!seenCo.has(k)) {
          seenCo.add(k);
          clipOcclusion.push({ kind: 'fold-clip', selector: selOf(el), detail: selOf(el) + ' 被首屏底边腰斩 (top=' + Math.round(r.top) + 'px, bottom=' + Math.round(r.bottom) + 'px, vh=' + vh + 'px)' });
        }
      }
    }
  }
  for (const el of document.querySelectorAll('div, section, article, aside, p, h1, h2, h3, li, td, th, button')) {
    if (clipOcclusion.length >= 6) break;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || isSrOnly(cs, el.getBoundingClientRect())) continue;
    if (cs.overflowY !== 'hidden' && cs.overflowY !== 'clip') continue;
    if (cs.textOverflow === 'ellipsis' || (cs.webkitLineClamp && cs.webkitLineClamp !== 'none')) continue;
    if (el.clientHeight < 16 || el.scrollHeight <= el.clientHeight + 8) continue;
    if (!(el.innerText || '').trim()) continue;
    const k = 'ovclip|' + selOf(el);
    if (!seenCo.has(k)) {
      seenCo.add(k);
      clipOcclusion.push({ kind: 'container-clip', selector: selOf(el), detail: selOf(el) + ' 内容被 overflow:hidden 截断 (scrollH=' + el.scrollHeight + ' > clientH=' + el.clientHeight + ')' });
    }
  }
  let occChecked = 0;
  for (const el of document.querySelectorAll('h1, h2, h3, p, button, a, label')) {
    if (occChecked >= 60 || clipOcclusion.length >= 8) break;
    if (isAriaHidden(el) || effOpacity(el) <= 0.1) continue;
    if (!(el.innerText || '').trim()) continue;
    const cs = getComputedStyle(el);
    if (cs.position === 'fixed' || cs.position === 'sticky') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 12 || r.height < 10 || r.top < 10 || r.bottom > vh - 10 || r.left < 0 || r.right > vw) continue;
    occChecked++;
    const topEl = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!topEl || topEl === el || el.contains(topEl) || topEl.contains(el)) continue;
    const tcs = getComputedStyle(topEl);
    if (tcs.position === 'fixed' || tcs.position === 'sticky' || tcs.pointerEvents === 'none') continue;
    const tbg = rgba(tcs.backgroundColor);
    if (tbg[3] >= 0.85) {
      const k = 'occ|' + selOf(el);
      if (!seenCo.has(k)) {
        seenCo.add(k);
        clipOcclusion.push({ kind: 'text-occlusion', selector: selOf(el), detail: selOf(el) + ' 被同屏不透明元素 ' + selOf(topEl) + ' 遮挡' });
      }
    }
  }

  // 8. V-11 Mobile ergonomics (touch targets <44x44px & heading wrap/overflow; mobile viewports vw < 640 only)
  const smallTouchTargets = [];
  const headingIssues = [];
  if (vw < 640) {
    const seenTouch = new Set();
    const TOUCH_SEL = 'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [tabindex="0"]';
    for (const el of document.querySelectorAll(TOUCH_SEL)) {
      if (isDisabled(el) || isAriaHidden(el)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      const cs = getComputedStyle(el);
      if (isSrOnly(cs, rect) || effOpacity(el) <= 0.05) continue;
      if (el.tagName.toLowerCase() === 'a' && cs.display === 'inline' && el.closest('p, li, footer, small, blockquote, dd, figcaption')) continue;
      let hitW = rect.width;
      let hitH = rect.height;
      const anc = el.parentElement ? el.parentElement.closest('label, button, a, [role="button"]') : null;
      if (anc && anc !== document.body && anc !== document.documentElement) {
        const ar = anc.getBoundingClientRect();
        if (ar.width >= 1 && ar.height >= 1) {
          hitW = Math.max(hitW, ar.width);
          hitH = Math.max(hitH, ar.height);
        }
      }
      if (el.labels && el.labels.length) {
        for (const lbl of el.labels) {
          const lr = lbl.getBoundingClientRect();
          if (lr.width >= 1 && lr.height >= 1 && effOpacity(lbl) > 0.05) {
            hitW = Math.max(hitW, lr.width);
            hitH = Math.max(hitH, lr.height);
          }
        }
      }
      if (hitW < 44 || hitH < 44) {
        const wInt = Math.round(hitW);
        const hInt = Math.round(hitH);
        const sel = selOf(el);
        const k = sel + '|' + wInt + 'x' + hInt;
        if (!seenTouch.has(k)) {
          seenTouch.add(k);
          smallTouchTargets.push({
            selector: sel,
            width: wInt,
            height: hInt,
            minDim: Math.min(hitW, hitH),
            area: hitW * hitH,
            text: (el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().slice(0, 24)
          });
        }
      }
    }
    smallTouchTargets.sort((a, b) => a.minDim - b.minDim || a.area - b.area);

    const seenHead = new Set();
    for (const el of document.querySelectorAll('h1, h2, h3')) {
      if (isAriaHidden(el) || effOpacity(el) <= 0.05) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      const cs = getComputedStyle(el);
      if (isSrOnly(cs, rect)) continue;
      const text = (el.innerText || '').trim();
      if (!text) continue;
      const horizOverflow = el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2;
      const fs = parseFloat(cs.fontSize) || 16;
      const rawLh = parseFloat(cs.lineHeight);
      const lh = isNaN(rawLh) ? fs * 1.2 : rawLh;
      const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      const borderY = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
      const contentH = Math.max(0, rect.height - padY - borderY);
      let lines = lh > 0 ? Math.round(contentH / lh) : 1;
      try {
        const range = document.createRange();
        range.selectNodeContents(el);
        const rects = Array.from(range.getClientRects()).filter((rr) => rr.width >= 1 && rr.height >= 1);
        if (rects.length) {
          const lineTops = [];
          const tol = Math.max(4, fs * 0.45);
          for (const rr of rects) {
            if (!lineTops.some((t) => Math.abs(t - rr.top) < tol)) lineTops.push(rr.top);
          }
          if (lineTops.length) lines = lineTops.length;
        }
      } catch {}
      if (horizOverflow || lines > 4) {
        const sel = selOf(el);
        const k = sel + '|' + (horizOverflow ? 'ov' : 'wrap');
        if (!seenHead.has(k)) {
          seenHead.add(k);
          headingIssues.push({
            selector: sel,
            text: text.slice(0, 28),
            overflow: horizOverflow,
            scrollWidth: Math.round(el.scrollWidth),
            clientWidth: Math.round(el.clientWidth),
            lines
          });
        }
      }
    }
  }

  return {
    viewport: { w: vw, h: vh },
    document: { scrollWidth: sw, scrollHeight: sh, screens: Math.max(1, Math.ceil(sh / vh)) },
    overflowPx: Math.max(0, sw - vw),
    overflowOffender,
    clippedSpill,
    brokenMedia: brokenMedia.slice(0, 8),
    lowContrast: lowContrast.slice(0, 8),
    lowContrastTotal: lowContrast.length,
    perceptualIssues: perceptualIssues.slice(0, 8),
    perceptualTotal: perceptualIssues.length,
    nonTextFloor: nonTextFloor.slice(0, 8),
    nonTextWarn: [
      ...nonTextWarn.filter((x) => x.kind === 'svg-stroke').slice(0, 4),
      ...nonTextWarn.filter((x) => x.kind === 'form-control').slice(0, 2),
      ...nonTextWarn.filter((x) => x.kind === 'outlined-button').slice(0, 2)
    ],
    clipOcclusion: clipOcclusion.slice(0, 8),
    mobileErgonomics: {
      smallTouchTargets: smallTouchTargets.slice(0, 8),
      headingIssues: headingIssues.slice(0, 6)
    },
    visibleChars,
    visibleFoldChars,
    visibleFoldGraphics,
    opacityZeroBlocks: { zero: blockZero, total: blockTotal },
    highChromaPct
  };
})()`;

// ---------------- V-10 Real CDP Tab keyboard focus-ring probe ----------------
const FOCUS_PREPARE_EXPR = `(() => {
${DOM_COLOR_HELPERS}
  const sameRgba = (a, b) =>
    Math.abs(a[0] - b[0]) <= 3 && Math.abs(a[1] - b[1]) <= 3 &&
    Math.abs(a[2] - b[2]) <= 3 && Math.abs(a[3] - b[3]) <= 0.03;
  const minStopContrast = (col, bgStops) => {
    if (!bgStops || !bgStops.length) return null;
    let worst = Infinity;
    for (const bg of bgStops) {
      const r = contrast(blend(col, bg), bg);
      if (r < worst) worst = r;
    }
    return worst;
  };
  const parseShadowLayers = (boxShadow, fallbackColor) => {
    if (!boxShadow || boxShadow === 'none') return [];
    const out = [];
    for (const raw of splitTopComma(boxShadow)) {
      const inset = /\\binset\\b/i.test(raw);
      const cMatches = raw.match(COLOR_TOKEN_RE);
      const colStr = cMatches && cMatches.length ? cMatches[0] : fallbackColor;
      const color = rgba(colStr);
      const stripped = raw.replace(COLOR_TOKEN_RE, ' ').replace(/\\binset\\b/gi, ' ');
      const nums = (stripped.match(/-?\\d+(?:\\.\\d+)?(?:px)?/g) || []).map((v) => parseFloat(v));
      const offsetX = nums[0] || 0;
      const offsetY = nums[1] || 0;
      const blur = Math.max(0, nums[2] || 0);
      const spread = nums[3] || 0;
      const visible = color[3] > 0.02 && (Math.abs(offsetX) >= 0.5 || Math.abs(offsetY) >= 0.5 || blur >= 0.5 || spread >= 0.5);
      out.push({ key: raw.replace(/\\s+/g, ' ').trim(), inset, color, offsetX, offsetY, blur, spread, visible });
    }
    return out;
  };
  const snapStyle = (el) => {
    const cs = getComputedStyle(el);
    const outlineWidth = parseFloat(cs.outlineWidth) || 0;
    const outlineOffset = parseFloat(cs.outlineOffset) || 0;
    const outlineRgba = rgba(cs.outlineColor);
    const hasOutline = cs.outlineStyle !== 'none' && cs.outlineStyle !== 'hidden' && outlineWidth >= 0.5 && outlineRgba[3] > 0.02;
    const borders = {};
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      const w = parseFloat(cs['border' + side + 'Width']) || 0;
      const st = cs['border' + side + 'Style'];
      const col = rgba(cs['border' + side + 'Color']);
      borders[side] = { width: w, style: st, rgba: col, visible: w >= 0.5 && st !== 'none' && st !== 'hidden' && col[3] > 0.02 };
    }
    return {
      outlineStyle: cs.outlineStyle,
      outlineWidth,
      outlineOffset,
      outlineRgba,
      hasOutline,
      boxShadow: cs.boxShadow || 'none',
      shadowLayers: parseShadowLayers(cs.boxShadow, cs.color),
      borders,
      bgRgba: rgba(cs.backgroundColor)
    };
  };
  const FOCUSABLE_SEL = 'a[href], area[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex], [contenteditable="true"], [contenteditable=""], audio[controls], video[controls]';
  const isInteractiveFocusable = (el) => {
    if (!el || el.nodeType !== 1) return false;
    if (!el.matches(FOCUSABLE_SEL)) return false;
    const ti = el.getAttribute('tabindex');
    if (ti !== null && parseInt(ti, 10) < 0) return false;
    return !isDisabled(el) && !isAriaHidden(el);
  };
  const outerBgHost = (el, r) => {
    for (let p = el.parentElement; p && p.nodeType === 1; p = p.parentElement) {
      if (p === document.body || p === document.documentElement) return p;
      const pr = p.getBoundingClientRect();
      if (pr.width >= r.width - 1 && pr.height >= r.height - 1) return p;
    }
    return document.body || document.documentElement;
  };

  // Blur any initial focus so Tab starts cleanly from the top of the document
  if (document.activeElement && document.activeElement !== document.body && document.activeElement !== document.documentElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
  try { const sel = window.getSelection(); if (sel) sel.removeAllRanges(); } catch {}

  const baseline = new WeakMap();
  let focusableCount = 0;
  for (const el of document.querySelectorAll(FOCUSABLE_SEL)) {
    if (!isInteractiveFocusable(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || effOpacity(el) <= 0.05) continue;
    const cs = getComputedStyle(el);
    if (isSrOnly(cs, r)) continue;
    baseline.set(el, snapStyle(el));
    focusableCount++;
  }

  const visited = new Set();
  const seenIssues = new Set();

  window.__vismithFocusProbe = {
    inspectActive() {
      return new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => {
          const el = document.activeElement;
          if (!el || el === document.body || el === document.documentElement) {
            resolve({ done: true, reason: 'body' });
            return;
          }
          if (visited.has(el)) {
            resolve({ done: true, reason: 'cycle' });
            return;
          }
          visited.add(el);
          if (!isInteractiveFocusable(el)) {
            resolve({ done: false, skip: true });
            return;
          }
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          if (r.width < 1 || r.height < 1 || effOpacity(el) <= 0.05 || isSrOnly(cs, r)) {
            resolve({ done: false, skip: true });
            return;
          }
          // Finish running CSS transitions on the newly focused element so steady-state ring styles are measured
          if (typeof el.getAnimations === 'function') {
            for (const anim of el.getAnimations()) {
              if ('transitionProperty' in anim) { try { anim.finish(); } catch {} }
            }
          }
          const base = baseline.get(el);
          if (!base) {
            resolve({ done: false, skip: true });
            return;
          }
          const foc = snapStyle(el);
          const sel = selOf(el);
          const issues = [];

          const outlineChanged = foc.hasOutline && (
            !base.hasOutline ||
            foc.outlineStyle !== base.outlineStyle ||
            Math.abs(foc.outlineWidth - base.outlineWidth) >= 0.5 ||
            !sameRgba(foc.outlineRgba, base.outlineRgba) ||
            Math.abs(foc.outlineOffset - base.outlineOffset) >= 0.5
          );
          const baseShadowKeys = new Set(base.shadowLayers.map((l) => l.key));
          const addedShadows = foc.shadowLayers.filter((l) => l.visible && !baseShadowKeys.has(l.key));
          const changedBorderSides = [];
          for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
            const fs = foc.borders[side], bs = base.borders[side];
            if (fs.visible && (!bs.visible || !sameRgba(fs.rgba, bs.rgba) || Math.abs(fs.width - bs.width) >= 0.5)) {
              changedBorderSides.push(fs);
            }
          }
          const bgChanged = !sameRgba(foc.bgRgba, base.bgRgba);
          const hasAnyChange = outlineChanged || addedShadows.length > 0 || changedBorderSides.length > 0 || bgChanged;

          if (!hasAnyChange) {
            const k = 'novis|' + sel;
            if (!seenIssues.has(k)) {
              seenIssues.add(k);
              issues.push({
                kind: 'focus-not-visible',
                selector: sel,
                detail: sel + ' 键盘 Tab 聚焦前后无可见焦点样式变化（outline=' + foc.outlineStyle + ' ' + foc.outlineWidth + 'px，无替代焦点阴影/边框/背景变化）'
              });
            }
            resolve({ done: false, checked: true, issues });
            return;
          }

          // Case B: contrast of active focus indicator(s) >= 3.0:1
          const parentStops = effBgStops(outerBgHost(el, r));
          const selfStops = effBgStops(el);
          const nativeAutoOutline = outlineChanged && foc.outlineStyle === 'auto';
          let bestContrast = 0;
          let measured = false;

          if (outlineChanged && !nativeAutoOutline) {
            const outExt = foc.outlineWidth + foc.outlineOffset;
            if (foc.outlineOffset >= 0) {
              const cr = minStopContrast(foc.outlineRgba, parentStops);
              if (cr !== null) { measured = true; bestContrast = Math.max(bestContrast, cr); }
            } else if (outExt <= 0) {
              const cr = minStopContrast(foc.outlineRgba, selfStops);
              if (cr !== null) { measured = true; bestContrast = Math.max(bestContrast, cr); }
            } else {
              const crP = minStopContrast(foc.outlineRgba, parentStops);
              const crS = minStopContrast(foc.outlineRgba, selfStops);
              if (crP !== null) { measured = true; bestContrast = Math.max(bestContrast, crP); }
              if (crS !== null) { measured = true; bestContrast = Math.max(bestContrast, crS); }
            }
          }
          for (const sh of addedShadows) {
            const stops = sh.inset ? selfStops : parentStops;
            const cr = minStopContrast(sh.color, stops);
            if (cr !== null) { measured = true; bestContrast = Math.max(bestContrast, cr); }
          }
          for (const bs of changedBorderSides) {
            const cr = minStopContrast(bs.rgba, parentStops);
            if (cr !== null) { measured = true; bestContrast = Math.max(bestContrast, cr); }
          }
          if (bgChanged && parentStops && parentStops.length) {
            let worstBgCr = Infinity;
            for (const pbg of parentStops) {
              const cr = contrast(blend(foc.bgRgba, pbg), blend(base.bgRgba, pbg));
              if (cr < worstBgCr) worstBgCr = cr;
            }
            if (isFinite(worstBgCr)) { measured = true; bestContrast = Math.max(bestContrast, worstBgCr); }
          }

          if (!nativeAutoOutline && measured && bestContrast < 3.0) {
            const k = 'lowcr|' + sel;
            if (!seenIssues.has(k)) {
              seenIssues.add(k);
              issues.push({
                kind: 'focus-ring-low-contrast',
                selector: sel,
                ratio: Number(bestContrast.toFixed(2)),
                threshold: 3.0,
                detail: sel + ' 焦点指示器对比度不足：' + bestContrast.toFixed(2) + ':1 < 3.0:1'
              });
            }
          }

          // Case C: outer focus ring clipped by ancestor overflow:hidden|clip
          const outlineOut = outlineChanged ? Math.max(0, foc.outlineWidth + foc.outlineOffset) : 0;
          let extL = outlineOut, extR = outlineOut, extT = outlineOut, extB = outlineOut;
          for (const sh of addedShadows) {
            if (sh.inset) continue;
            extL = Math.max(extL, Math.max(0, -sh.offsetX + sh.spread + sh.blur * 0.5));
            extR = Math.max(extR, Math.max(0, sh.offsetX + sh.spread + sh.blur * 0.5));
            extT = Math.max(extT, Math.max(0, -sh.offsetY + sh.spread + sh.blur * 0.5));
            extB = Math.max(extB, Math.max(0, sh.offsetY + sh.spread + sh.blur * 0.5));
          }
          if (Math.max(extL, extR, extT, extB) >= 1 && cs.position !== 'fixed') {
            for (let anc = el.parentElement; anc && anc !== document.documentElement; anc = anc.parentElement) {
              const acs = getComputedStyle(anc);
              const clipsX = acs.overflowX === 'hidden' || acs.overflowX === 'clip';
              const clipsY = acs.overflowY === 'hidden' || acs.overflowY === 'clip';
              if (clipsX || clipsY) {
                const ar = anc.getBoundingClientRect();
                const clipL = ar.left + (parseFloat(acs.borderLeftWidth) || 0);
                const clipR = ar.right - (parseFloat(acs.borderRightWidth) || 0);
                const clipT = ar.top + (parseFloat(acs.borderTopWidth) || 0);
                const clipB = ar.bottom - (parseFloat(acs.borderBottomWidth) || 0);
                const sides = [];
                if (clipsX && extL >= 1 && (r.left - extL) < clipL - 0.75) sides.push('left');
                if (clipsX && extR >= 1 && (r.right + extR) > clipR + 0.75) sides.push('right');
                if (clipsY && extT >= 1 && (r.top - extT) < clipT - 0.75) sides.push('top');
                if (clipsY && extB >= 1 && (r.bottom + extB) > clipB + 0.75) sides.push('bottom');
                if (sides.length) {
                  const k = 'clip|' + sel;
                  if (!seenIssues.has(k)) {
                    seenIssues.add(k);
                    issues.push({
                      kind: 'focus-ring-clipped',
                      selector: sel,
                      ancestor: selOf(anc),
                      sides: sides.join('/'),
                      detail: sel + ' 外扩焦点环（约 ' + Math.round(Math.max(extL, extR, extT, extB)) + 'px）被祖先 ' + selOf(anc) + ' 的 overflow:' + (clipsX && clipsY ? acs.overflowX : (clipsX ? 'x-' + acs.overflowX : 'y-' + acs.overflowY)) + ' 裁切（' + sides.join('/') + '）'
                    });
                  }
                  break;
                }
              }
              if (acs.position === 'fixed') break;
            }
          }

          resolve({ done: false, checked: true, issues });
        }));
      });
    },
    finish() {
      if (document.activeElement && document.activeElement !== document.body && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
      delete window.__vismithFocusProbe;
    }
  };

  return { focusableCount };
})()`;

async function runFocusProbe(cdp, maxSteps = 16) {
  await cdp.send('Page.bringToFront').catch(() => {});
  const prepRes = await cdp.send('Runtime.evaluate', { expression: FOCUS_PREPARE_EXPR, returnByValue: true });
  const prep = prepRes && prepRes.result && prepRes.result.value;
  if (!prep || !prep.focusableCount) {
    await cdp.send('Runtime.evaluate', { expression: 'window.__vismithFocusProbe && window.__vismithFocusProbe.finish()' }).catch(() => {});
    return { steps: 0, checked: 0, issues: [] };
  }

  const issues = [];
  let steps = 0;
  let checked = 0;
  try {
    for (let i = 0; i < maxSteps; i++) {
      steps++;
      await cdp.send('Input.dispatchKeyEvent', {
        type: 'rawKeyDown', key: 'Tab', code: 'Tab',
        windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9
      });
      await cdp.send('Input.dispatchKeyEvent', {
        type: 'keyUp', key: 'Tab', code: 'Tab',
        windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9
      });
      const stepRes = await cdp.send('Runtime.evaluate', {
        expression: 'window.__vismithFocusProbe ? window.__vismithFocusProbe.inspectActive() : Promise.resolve({ done: true })',
        awaitPromise: true,
        returnByValue: true
      });
      const val = stepRes && stepRes.result && stepRes.result.value;
      if (!val || val.done) break;
      if (val.skip) continue;
      if (val.checked) checked++;
      if (Array.isArray(val.issues) && val.issues.length) issues.push(...val.issues);
    }
  } finally {
    await cdp.send('Runtime.evaluate', { expression: 'window.__vismithFocusProbe && window.__vismithFocusProbe.finish()' }).catch(() => {});
  }
  return { steps, checked, issues };
}

// ---------------- V-12 Real CDP hover layout-shift probe ----------------
const HOVER_PREPARE_EXPR = `(maxItems) => {
${DOM_COLOR_HELPERS}
  const vw = window.innerWidth, vh = window.innerHeight;
  const HOVER_SEL = 'button, a[href], [role="button"], [role="tab"], input:not([type="hidden"]), summary';
  const finishTransitions = (nodes) => {
    for (const el of nodes) {
      if (el && typeof el.getAnimations === 'function') {
        for (const anim of el.getAnimations()) {
          if ('transitionProperty' in anim) { try { anim.finish(); } catch {} }
        }
      }
    }
  };
  const snapRect = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  };
  const finiteDelta = (a, b) => (Number.isFinite(a) && Number.isFinite(b) ? Math.abs(a - b) : 0);
  const collectSiblings = (el) => {
    const pickFromParent = (target, parent) => {
      if (!parent || parent.nodeType !== 1) return [];
      const kids = Array.from(parent.children);
      const idx = kids.indexOf(target);
      const visible = [];
      for (let i = 0; i < kids.length; i++) {
        const s = kids[i];
        if (s === target || isEffectivelyHidden(s) || effOpacity(s) <= 0.05) continue;
        const scs = getComputedStyle(s);
        if (scs.position === 'fixed' || scs.position === 'absolute') continue;
        const sr = s.getBoundingClientRect();
        if (sr.width < 1 || sr.height < 1) continue;
        visible.push({ el: s, dist: idx >= 0 ? Math.abs(i - idx) : i });
      }
      visible.sort((a, b) => a.dist - b.dist);
      return visible.slice(0, 8).map((v) => v.el);
    };
    const direct = pickFromParent(el, el.parentElement);
    if (direct.length) return direct;
    const parent = el.parentElement;
    if (parent && parent !== document.body && parent !== document.documentElement && parent.children.length === 1) {
      return pickFromParent(parent, parent.parentElement);
    }
    return [];
  };

  const targets = [];
  for (const el of document.querySelectorAll(HOVER_SEL)) {
    if (targets.length >= maxItems) break;
    if (isEffectivelyHidden(el) || isDisabled(el) || isAriaHidden(el)) continue;
    if (effOpacity(el) <= 0.05) continue;
    const cs = getComputedStyle(el);
    if (cs.pointerEvents === 'none') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || isSrOnly(cs, r)) continue;
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    if (cx < 1 || cx > vw - 1 || cy < 1 || cy > vh - 1) continue;
    const hit = document.elementFromPoint(cx, cy);
    if (!hit || (hit !== el && !el.contains(hit))) continue;
    if (targets.some((t) => t.el.contains(el) || el.contains(t.el))) continue;
    targets.push({ el, selector: selOf(el), siblings: collectSiblings(el) });
  }

  const corners = [
    { x: 0, y: 0 },
    { x: Math.max(0, vw - 1), y: Math.max(0, vh - 1) },
    { x: 0, y: Math.max(0, vh - 1) },
    { x: Math.max(0, vw - 1), y: 0 }
  ];
  let safePos = corners[0];
  for (const pt of corners) {
    const h = document.elementFromPoint(pt.x, pt.y);
    if (!h || !targets.some((t) => t.el === h || t.el.contains(h))) {
      safePos = pt;
      break;
    }
  }

  const seenIssues = new Set();
  let current = null;

  window.__vismithHoverProbe = {
    before(index) {
      const item = targets[index];
      if (!item || !item.el.isConnected || isEffectivelyHidden(item.el)) return null;
      const el = item.el;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      if (r.width < 2 || r.height < 2 || cx < 1 || cx > vw - 1 || cy < 1 || cy > vh - 1) return null;
      const hit = document.elementFromPoint(cx, cy);
      if (!hit || (hit !== el && !el.contains(hit))) return null;
      const cs = getComputedStyle(el);
      current = {
        item,
        self: {
          ow: Number.isFinite(el.offsetWidth) ? el.offsetWidth : null,
          oh: Number.isFinite(el.offsetHeight) ? el.offsetHeight : null,
          rect: { x: r.x, y: r.y, width: r.width, height: r.height },
          transform: cs.transform || 'none'
        },
        siblings: item.siblings
          .filter((s) => s.isConnected && !isEffectivelyHidden(s))
          .map((s) => ({ el: s, selector: selOf(s), rect: snapRect(s) }))
      };
      return { x: Math.round(cx), y: Math.round(cy) };
    },
    measure() {
      return new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (!current) { resolve({ checked: false, issue: null }); return; }
          const { item, self: beforeSelf, siblings: beforeSibs } = current;
          const el = item.el;
          if (!el.isConnected) { resolve({ checked: false, issue: null }); return; }
          finishTransitions([el, el.parentElement, ...beforeSibs.map((s) => s.el)]);
          if (Number.isFinite(el.offsetWidth)) void el.offsetWidth;
          else void document.documentElement.offsetHeight;
          const afterCs = getComputedStyle(el);
          const afterRect = snapRect(el);
          const afterTransform = afterCs.transform || 'none';
          const transformChanged = beforeSelf.transform !== afterTransform;

          let selfDw = (beforeSelf.ow !== null && Number.isFinite(el.offsetWidth))
            ? Math.abs(el.offsetWidth - beforeSelf.ow)
            : 0;
          let selfDh = (beforeSelf.oh !== null && Number.isFinite(el.offsetHeight))
            ? Math.abs(el.offsetHeight - beforeSelf.oh)
            : 0;
          if (!transformChanged) {
            selfDw = Math.max(selfDw, finiteDelta(afterRect.width, beforeSelf.rect.width));
            selfDh = Math.max(selfDh, finiteDelta(afterRect.height, beforeSelf.rect.height));
          }
          const selfShift = Math.max(0, selfDw, selfDh);

          let sibShift = 0;
          let shiftedSib = '';
          for (const sb of beforeSibs) {
            if (!sb.el.isConnected) continue;
            const ar = snapRect(sb.el);
            const d = Math.max(
              finiteDelta(ar.x, sb.rect.x),
              finiteDelta(ar.y, sb.rect.y),
              finiteDelta(ar.width, sb.rect.width),
              finiteDelta(ar.height, sb.rect.height)
            );
            if (Number.isFinite(d) && d > sibShift) {
              sibShift = d;
              shiftedSib = sb.selector;
            }
          }

          const maxShift = Math.max(selfShift, sibShift);
          let issue = null;
          if (Number.isFinite(maxShift) && maxShift >= 1.0 && !seenIssues.has(item.selector)) {
            seenIssues.add(item.selector);
            const parts = [];
            if (selfShift >= 1.0) parts.push('自身布局尺寸变化 ' + selfShift.toFixed(1) + 'px');
            if (sibShift >= 1.0 && shiftedSib) parts.push('邻近元素 ' + shiftedSib + ' 位移 ' + sibShift.toFixed(1) + 'px');
            issue = {
              selector: item.selector,
              selfShift: Number(selfShift.toFixed(1)),
              siblingShift: Number(sibShift.toFixed(1)),
              shiftedSibling: shiftedSib,
              maxShift: Number(maxShift.toFixed(1)),
              detail: '悬停触发布局抖动：' + item.selector + ' ' + parts.join('，') + '（最大位移 ' + maxShift.toFixed(1) + 'px >= 1.0px）'
            };
          }
          resolve({ checked: true, issue });
        }));
      });
    },
    settle() {
      return new Promise((resolve) => {
        requestAnimationFrame(() => {
          if (current) {
            finishTransitions([current.item.el, current.item.el.parentElement, ...current.siblings.map((s) => s.el)]);
            void document.documentElement.offsetHeight;
          }
          current = null;
          resolve();
        });
      });
    },
    finish() {
      current = null;
      delete window.__vismithHoverProbe;
    }
  };

  return { count: targets.length, safePos };
}`;

async function runHoverProbe(cdp, maxItems = 16) {
  await cdp.send('Page.bringToFront').catch(() => {});
  const prepRes = await cdp.send('Runtime.evaluate', {
    expression: `(${HOVER_PREPARE_EXPR})(${maxItems})`,
    returnByValue: true
  });
  const prep = prepRes && prepRes.result && prepRes.result.value;
  if (!prep || !prep.count) {
    await cdp.send('Runtime.evaluate', { expression: 'window.__vismithHoverProbe && window.__vismithHoverProbe.finish()' }).catch(() => {});
    return { sampled: 0, checked: 0, issues: [] };
  }

  const safePos = prep.safePos || { x: 0, y: 0 };
  const issues = [];
  let checked = 0;
  try {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: safePos.x, y: safePos.y });
    await cdp.send('Runtime.evaluate', {
      expression: 'new Promise((r) => requestAnimationFrame(() => r()))',
      awaitPromise: true
    });

    for (let i = 0; i < prep.count; i++) {
      const posRes = await cdp.send('Runtime.evaluate', {
        expression: `window.__vismithHoverProbe ? window.__vismithHoverProbe.before(${i}) : null`,
        returnByValue: true
      });
      const pt = posRes && posRes.result && posRes.result.value;
      if (!pt) continue;

      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x, y: pt.y });
      const measRes = await cdp.send('Runtime.evaluate', {
        expression: 'window.__vismithHoverProbe ? window.__vismithHoverProbe.measure() : Promise.resolve({ checked: false, issue: null })',
        awaitPromise: true,
        returnByValue: true
      });
      const val = measRes && measRes.result && measRes.result.value;
      if (val && val.checked) checked++;
      if (val && val.issue) issues.push(val.issue);

      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: safePos.x, y: safePos.y });
      await cdp.send('Runtime.evaluate', {
        expression: 'window.__vismithHoverProbe ? window.__vismithHoverProbe.settle() : Promise.resolve()',
        awaitPromise: true
      });
    }
  } finally {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: safePos.x, y: safePos.y }).catch(() => {});
    await cdp.send('Runtime.evaluate', {
      expression: 'new Promise((r) => requestAnimationFrame(() => { if (window.__vismithHoverProbe) window.__vismithHoverProbe.finish(); r(); }))',
      awaitPromise: true
    }).catch(() => {});
  }
  return { sampled: prep.count, checked, issues };
}

// ---------------- ignore/tier helpers (same contract as checks.mjs) ----------------
function wildcardToRe(pat) {
  let out = '';
  for (let i = 0; i < pat.length; i++) {
    const c = pat[i];
    if (c === '*' && pat[i + 1] === '*') { out += '[\\s\\S]*'; i++; }
    else if (c === '*') out += '[^/\\\\]*';
    else out += c.replace(/[.+?^${}()|[\]\\]/g, '\\' + c);
  }
  return new RegExp('^' + out + '$');
}

async function loadIgnores(cfgPath) {
  if (!cfgPath) return {};
  try { return JSON.parse(await fs.readFile(cfgPath, 'utf8')); } catch { return {}; }
}

function matchIgnore(ruleId, targetStr, ignores) {
  const rule = ignores[ruleId];
  if (!rule || !Array.isArray(rule.files)) return null;
  const norm = String(targetStr).replace(/\\/g, '/');
  for (const pat0 of rule.files) {
    const pat = String(pat0).replace(/\\/g, '/');
    if (wildcardToRe(pat).test(norm) || norm.includes(pat)) return { reason: rule.reason || 'ignored', evidence: rule.evidence || '' };
  }
  return null;
}

function effectiveLen(s) { return String(s || '').replace(/[\s\p{P}\p{S}]/gu, '').length; }
function tierOf(fd) { return fd.severity === 'error' && fd.confidence === 'certain' ? 'floor' : 'reflex'; }

function makeFinding(id, o) {
  return {
    id, severity: o.severity, confidence: o.confidence || 'certain',
    tier: o.severity === 'error' && (o.confidence || 'certain') === 'certain' ? 'floor' : 'reflex',
    rule: o.rule,
    evidence: { file: o.file || '-', line: 0, viewport: o.viewport || '', selector: o.selector || '', detail: o.detail },
    fix_hint: o.fixHint || '', verify: o.verify || '修复后重跑 node scripts/capture.mjs 验证'
  };
}

export async function runCapture(opts) {
  const browserPath = await findBrowser(opts.browser);
  if (!browserPath) {
    return {
      tool: 'vismith-capture', version: 1, status: 'degraded',
      reason: '未探测到本机 Chrome / Edge / Chromium（可用 --browser 或 VISMITH_BROWSER 指定路径），已跳过渲染态检查与截图',
      generated_at: new Date().toISOString(), target: opts.target,
      meta: { emulateDark: Boolean(opts.emulateDark) },
      browser: null, shots: [], metrics: [],
      summary: { error: 0, warning: 0, info: 1 },
      findings: [makeFinding('V-00', {
        severity: 'info', confidence: 'certain', rule: 'browser-unavailable', file: opts.target || '-',
        detail: '未检测到本地浏览器，跳过渲染层检查与截图（降级诚实：静态检查仍可用）',
        fixHint: '安装 Chrome/Edge 或通过 --browser 指定路径后重跑', verify: ''
      })]
    };
  }

  const isUrl = /^https?:\/\//i.test(opts.target);
  let srv = null;
  let url = opts.target;
  let stem = 'page';
  if (!isUrl) {
    const abs = path.resolve(opts.target);
    await fs.access(abs);
    stem = path.basename(abs, path.extname(abs)).replace(/[^a-zA-Z0-9_-]+/g, '-');
    srv = await startStaticServer(path.dirname(abs));
    url = `http://127.0.0.1:${srv.port}/${encodeURIComponent(path.basename(abs))}`;
  } else {
    const u = new URL(url);
    stem = (u.hostname + u.pathname).replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'page';
  }

  const outDir = opts.out ? path.resolve(opts.out) : path.join(process.cwd(), '.vismith', 'captures');
  if (!opts.noShots) await fs.mkdir(outDir, { recursive: true });

  const cfgPath = opts.config || path.join(process.cwd(), '.vismith', 'rules.json');
  const ignores = await loadIgnores(cfgPath);

  const cdp = await launchBrowser(browserPath);
  const findings = [];
  const shots = [];
  const metrics = [];

  try {
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Network.enable');

    let runtimeErrors = [];
    let assetErrors = [];
    const reqTypes = new Map();
    cdp.on('Network.requestWillBeSent', (p) => {
      if (p.requestId && p.type) reqTypes.set(p.requestId, { type: p.type, url: (p.request && p.request.url) || '' });
    });
    cdp.on('Network.loadingFailed', (p) => {
      if (p.canceled) return;
      const meta = reqTypes.get(p.requestId) || { type: p.type || '', url: '' };
      if ((meta.type === 'Font' || meta.type === 'Stylesheet') && !/favicon\.ico/i.test(meta.url)) {
        assetErrors.push(`${meta.type} 加载失败：${meta.url.slice(0, 80)} (${p.errorText || 'failed'})`);
      }
    });
    cdp.on('Network.responseReceived', (p) => {
      const st = p.response && p.response.status;
      const t = p.type || (reqTypes.get(p.requestId) || {}).type || '';
      const u = (p.response && p.response.url) || '';
      if (st >= 400 && (t === 'Font' || t === 'Stylesheet') && !/favicon\.ico/i.test(u)) {
        assetErrors.push(`${t} HTTP ${st}：${u.slice(0, 80)}`);
      }
    });
    cdp.on('Runtime.exceptionThrown', (p) => {
      const ex = p.exceptionDetails || {};
      const msg = (ex.exception && ex.exception.description) || ex.text || 'Uncaught exception';
      runtimeErrors.push(String(msg).split('\n')[0].slice(0, 180));
    });
    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') {
        const msg = (p.args || []).map((a) => a.value !== undefined ? a.value : (a.description || a.type)).join(' ');
        if (!/favicon\.ico/i.test(msg)) runtimeErrors.push(String(msg).slice(0, 180));
      }
    });

    const focusVpIdx = (() => {
      const idx = opts.viewports.findIndex((v) => v.w >= 640);
      return idx >= 0 ? idx : 0;
    })();

    for (let vpIdx = 0; vpIdx < opts.viewports.length; vpIdx++) {
      const vp = opts.viewports[vpIdx];
      const vpTag = `${vp.w}x${vp.h}`;
      runtimeErrors = [];
      assetErrors = [];
      reqTypes.clear();
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: vp.w, height: vp.h, deviceScaleFactor: opts.scale || 1, mobile: false
      });
      if (opts.emulateDark) {
        await cdp.send('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-color-scheme', value: 'dark' }]
        });
      }

      const loaded = new Promise((resolve) => {
        let done = false;
        const finish = () => { if (!done) { done = true; resolve(); } };
        cdp.on('Page.loadEventFired', finish);
        setTimeout(finish, 10000);
      });
      await cdp.send('Page.navigate', { url });
      await loaded;
      await cdp.send('Runtime.evaluate', { expression: 'document.fonts ? document.fonts.ready.catch(() => {}) : Promise.resolve()', awaitPromise: true });
      if (opts.wait > 0) await new Promise((r) => setTimeout(r, opts.wait));

      const evalRes = await cdp.send('Runtime.evaluate', { expression: INSPECT_EXPR, returnByValue: true });
      const m = evalRes && evalRes.result && evalRes.result.value;
      if (m) {
        metrics.push(m);
        if (runtimeErrors.length) {
          findings.push(makeFinding('V-03', {
            severity: 'error', confidence: 'certain', rule: 'runtime-error',
            file: opts.target, viewport: vpTag,
            detail: `${vpTag} 加载期出现 ${runtimeErrors.length} 条运行错误：${runtimeErrors.slice(0, 2).join(' | ')}`,
            fixHint: '先修复控制台/未捕获脚本错误（静态通过但脚本报错常导致交互失效或整页空白）'
          }));
        }
        if (m.overflowPx > 1) {
          findings.push(makeFinding('V-02', {
            severity: 'error', confidence: 'certain', rule: 'horizontal-overflow',
            file: opts.target, viewport: vpTag, selector: m.overflowOffender || '',
            detail: `${vpTag} 横向溢出 +${m.overflowPx}px（scrollWidth=${m.document.scrollWidth} > innerWidth=${vp.w}${m.overflowOffender ? '，越界元素 ' + m.overflowOffender : ''}）`,
            fixHint: '检查固定宽容器、长词断行或负 margin，窄屏改用 max-width: 100% / overflow-x 约束'
          }));
        } else if (m.clippedSpill) {
          findings.push(makeFinding('V-02', {
            severity: 'warning', confidence: 'heuristic', rule: 'clipped-horizontal-spill',
            file: opts.target, viewport: vpTag, selector: m.clippedSpill,
            detail: `${vpTag} 检测到被 overflow-x:hidden 掩盖的越界元素：${m.clippedSpill}`,
            fixHint: '不要仅靠 html/body overflow-x:hidden 遮丑，修复越界组件的响应式宽度'
          }));
        }
        for (const bm of m.brokenMedia || []) {
          findings.push(makeFinding('V-04', {
            severity: 'error', confidence: 'certain', rule: 'broken-media',
            file: opts.target, viewport: vpTag, selector: bm.selector,
            detail: `${vpTag} 可见图片加载失败：${bm.selector}（src="${bm.src}"）`,
            fixHint: '修正图片路径、补齐本地资源或改为有效内联/真实图源'
          }));
        }
        if (assetErrors.length) {
          findings.push(makeFinding('V-04', {
            severity: 'warning', confidence: 'heuristic', rule: 'missing-font-or-style',
            file: opts.target, viewport: vpTag,
            detail: `${vpTag} 字体或样式表加载失败（${assetErrors.length} 项）：${assetErrors.slice(0, 2).join(' | ')}`,
            fixHint: '修复字体/CSS 路径或改用本地系统字体栈，避免回退字体污染视觉评审'
          }));
        }
        const lcList = m.lowContrast || [];
        for (const lc of lcList.slice(0, 5)) {
          findings.push(makeFinding('V-01', {
            severity: 'error', confidence: 'certain', rule: 'render-contrast',
            file: opts.target, viewport: vpTag, selector: lc.selector,
            detail: `${vpTag} 渲染对比度不足${lc.isSvg ? '（SVG）' : ''}：${lc.selector}（"${lc.text}"）${lc.fg} on ${lc.bg} = ${lc.ratio}:1 < ${lc.threshold}:1（${lc.fontSize}px）`,
            fixHint: '提高前景色与真实渲染背景色的对比度至 >= 4.5:1（大字 >= 3.0:1）'
          }));
        }
        if (m.lowContrastTotal > 5) {
          findings.push(makeFinding('V-01', {
            severity: 'info', confidence: 'certain', rule: 'render-contrast-summary',
            file: opts.target, viewport: vpTag,
            detail: `${vpTag} 共检出 ${m.lowContrastTotal} 处文字对比度不达标（上方仅列出最严重的 5 处）`,
            fixHint: '逐一排查全页低对比度文字/SVG 标签后复测'
          }));
        }
        const emptyFold = m.visibleFoldChars === 0 && m.visibleFoldGraphics === 0;
        const zeroTrap = m.opacityZeroBlocks.total >= 2 && (m.opacityZeroBlocks.zero / m.opacityZeroBlocks.total) >= 0.6;
        if (emptyFold || zeroTrap) {
          findings.push(makeFinding('V-05', {
            severity: 'error', confidence: 'certain', rule: 'blank-or-hidden-fold',
            file: opts.target, viewport: vpTag,
            detail: emptyFold
              ? `${vpTag} 首屏无任何可见文本与图形（疑似渲染失败或内容被隐藏）`
              : `${vpTag} ${m.opacityZeroBlocks.zero}/${m.opacityZeroBlocks.total} 个主要区块卡在 opacity:0（疑似入场动效或脚本未触发）`,
            fixHint: '确保首屏核心内容默认可见（不依赖未触发的 JS/IntersectionObserver 才从 opacity:0 显现）'
          }));
        }
        if (m.highChromaPct > 12) {
          findings.push(makeFinding('V-06', {
            severity: 'warning', confidence: 'heuristic', rule: 'accent-footprint',
            file: opts.target, viewport: vpTag,
            detail: `${vpTag} 首屏高彩度色块（OKLCH C >= 0.11）占视口约 ${m.highChromaPct}%（> 12% 上限，强调色面积过大易显花哨）`,
            fixHint: '收束高饱和色面积至信号点/主按钮/激活态（<5–10%），大面积交互部件改用中性阶梯 + 细信号边/点',
            verify: '调整色块饱和度与占比后重跑 capture.mjs，V-06 清零或在 rules.json 留痕豁免'
          }));
        }
        for (const nt of (m.nonTextFloor || []).slice(0, 4)) {
          findings.push(makeFinding('V-07', {
            severity: 'error', confidence: 'certain', rule: 'non-text-contrast',
            file: opts.target, viewport: vpTag, selector: nt.selector,
            detail: `${vpTag} 交互控件/图标边界对比度不足（${nt.kind}）：${nt.selector} = ${nt.ratio}:1 < ${nt.threshold}:1`,
            fixHint: '依据 WCAG 1.4.11 提高输入框/开关/交互图标的边线或填充对比度至 >= 3.0:1'
          }));
        }
        for (const nt of (m.nonTextWarn || []).slice(0, 6)) {
          findings.push(makeFinding('V-07', {
            severity: 'warning', confidence: 'heuristic', rule: 'non-text-contrast',
            file: opts.target, viewport: vpTag, selector: nt.selector,
            detail: `${vpTag} 非文本边界或图形线条偏淡（${nt.kind}）：${nt.selector} = ${nt.ratio}:1 < ${nt.threshold}:1（易融进背景）`,
            fixHint: nt.kind === 'form-control'
              ? '依据 WCAG 1.4.11 适当加深表单输入框边线或填充对比度（目标 >= 3.0:1，底线 >= 1.35:1）'
              : '暗底 SVG 结构线建议 >= 1.25px 且 >= rgba(255,255,255,0.22)，描边/影环按钮边界对比度 >= 1.45:1'
          }));
        }
        for (const pi of (m.perceptualIssues || []).slice(0, 4)) {
          findings.push(makeFinding('V-08', {
            severity: 'warning', confidence: 'heuristic', rule: 'perceptual-readability',
            file: opts.target, viewport: vpTag, selector: pi.selector,
            detail: pi.kind === 'micro-type'
              ? `${vpTag} 过小微字影响阅读：${pi.selector}（"${pi.text}"，${pi.fontSize}px / weight ${pi.fontWeight}）`
              : `${vpTag} 感知可读性偏暗（${pi.kind}）：${pi.selector}（"${pi.text}"，${pi.fontSize}px / weight ${pi.fontWeight}，WCAG ${pi.wcag}:1 但 APCA |Lc|=${pi.apca}）`,
            fixHint: '暗底小字（<=13px）建议提亮至 >= #B0B6C2（APCA |Lc|>=60）并采用字重 500–600；避免 <11px 功能微字'
          }));
        }
        for (const co of (m.clipOcclusion || []).slice(0, 4)) {
          findings.push(makeFinding('V-09', {
            severity: 'warning', confidence: 'heuristic', rule: 'fold-clip-occlusion',
            file: opts.target, viewport: vpTag, selector: co.selector,
            detail: `${vpTag} 裁切或遮挡风险（${co.kind}）：${co.detail}`,
            fixHint: '调整首屏高度/内边距使底部干净收边，或放宽固定高度容器避免文字被截断/遮挡'
          }));
        }
        if (vp.w < 640 && m.mobileErgonomics) {
          for (const st of (m.mobileErgonomics.smallTouchTargets || []).slice(0, 8)) {
            findings.push(makeFinding('V-11', {
              severity: 'warning', confidence: 'heuristic', rule: 'small-touch-target',
              file: opts.target, viewport: vpTag, selector: st.selector,
              detail: `${vpTag} 移动端触控目标过小：${st.selector}${st.text ? '（"' + st.text + '"）' : ''} 有效热区 ${st.width}×${st.height}px < 44×44px`,
              fixHint: '移动端可交互控件建议保证至少 44×44px 触控热区（增大 padding/min-height，或通过外层 label/伪元素扩大点击区域）'
            }));
          }
          for (const hi of (m.mobileErgonomics.headingIssues || []).slice(0, 6)) {
            const parts = [];
            if (hi.overflow) parts.push(`水平溢出 scrollWidth=${hi.scrollWidth}px > clientWidth=${hi.clientWidth}px`);
            if (hi.lines > 4) parts.push(`渲染折行 ${hi.lines} 行 > 4 行`);
            findings.push(makeFinding('V-11', {
              severity: 'warning', confidence: 'heuristic', rule: 'heading-wrap-overflow',
              file: opts.target, viewport: vpTag, selector: hi.selector,
              detail: `${vpTag} 移动端标题异常（${parts.join('，')}）：${hi.selector}（"${hi.text}"）`,
              fixHint: '移动端使用 clamp() 收窄主标题字号、精简文案或允许合理断词（overflow-wrap: anywhere），避免单行溢出或超过 4 行挤压首屏'
            }));
          }
        }
      }

      if (!opts.noShots) {
        if (opts.slices && m && m.document.screens > 1) {
          const count = Math.min(opts.maxSlices, m.document.screens);
          for (let s = 0; s < count; s++) {
            const y = s * vp.h;
            await cdp.send('Runtime.evaluate', { expression: `window.scrollTo(0, ${y})` });
            await new Promise((r) => setTimeout(r, 150));
            const cap = await cdp.send('Page.captureScreenshot', { format: 'png' });
            const fpath = path.join(outDir, `${stem}-${vpTag}-s${s + 1}.png`);
            await fs.writeFile(fpath, Buffer.from(cap.data, 'base64'));
            shots.push({ viewport: vpTag, slice: s + 1, path: fpath });
          }
          await cdp.send('Runtime.evaluate', { expression: 'window.scrollTo(0, 0)' });
        } else {
          const cap = await cdp.send('Page.captureScreenshot', { format: 'png' });
          const fpath = path.join(outDir, `${stem}-${vpTag}.png`);
          await fs.writeFile(fpath, Buffer.from(cap.data, 'base64'));
          shots.push({ viewport: vpTag, slice: 1, path: fpath });
        }
      }

      if (vp.w >= 640) {
        const hp = await runHoverProbe(cdp, 16);
        if (m) m.hoverProbe = { sampled: hp.sampled, checked: hp.checked, issues: hp.issues.length };
        for (const it of hp.issues.slice(0, 8)) {
          findings.push(makeFinding('V-12', {
            severity: 'warning', confidence: 'certain', rule: 'hover-layout-shift',
            file: opts.target, viewport: vpTag, selector: it.selector,
            detail: `${vpTag} ${it.detail}`,
            fixHint: '悬停态勿直接增减 border-width/padding/margin 或切换引发换宽的 font-weight；改用预留等宽透明边框（仅改 border-color）、color/background、box-shadow、outline 或 transform'
          }));
        }
      }

      if (vpIdx === focusVpIdx) {
        const fp = await runFocusProbe(cdp, 16);
        if (m) m.focusProbe = { steps: fp.steps, checked: fp.checked, issues: fp.issues.length };
        const noVis = fp.issues.filter((x) => x.kind === 'focus-not-visible').slice(0, 6);
        const lowCr = fp.issues.filter((x) => x.kind === 'focus-ring-low-contrast').slice(0, 6);
        const clipped = fp.issues.filter((x) => x.kind === 'focus-ring-clipped').slice(0, 4);
        for (const it of noVis) {
          findings.push(makeFinding('V-10', {
            severity: 'error', confidence: 'certain', rule: 'focus-not-visible',
            file: opts.target, viewport: vpTag, selector: it.selector,
            detail: `${vpTag} ${it.detail}`,
            fixHint: '保留或显式声明 :focus-visible 焦点环（如 outline: 2px solid var(--color-primary); outline-offset: 2px），切勿仅写 outline: none 而不给替代焦点态'
          }));
        }
        for (const it of lowCr) {
          findings.push(makeFinding('V-10', {
            severity: 'error', confidence: 'certain', rule: 'focus-ring-low-contrast',
            file: opts.target, viewport: vpTag, selector: it.selector,
            detail: `${vpTag} ${it.detail}`,
            fixHint: '依据 WCAG 2.4.11 / 1.4.11 将焦点指示环与周边背景的对比度提高至 >= 3.0:1'
          }));
        }
        for (const it of clipped) {
          findings.push(makeFinding('V-10', {
            severity: 'warning', confidence: 'heuristic', rule: 'focus-ring-clipped',
            file: opts.target, viewport: vpTag, selector: it.selector,
            detail: `${vpTag} ${it.detail}`,
            fixHint: '给外层容器留出 >= 焦点环外扩宽度的 padding、改为 overflow: visible，或对容器内控件使用负 outline-offset / inset box-shadow 内嵌焦点环'
          }));
        }
      }
    }
  } finally {
    await cdp.close();
    if (srv) await srv.close();
  }

  for (const fd of findings) {
    fd.tier = tierOf(fd);
    const ign = matchIgnore(fd.id, opts.target, ignores);
    if (ign) {
      if (fd.tier === 'floor') fd.evidence.detail += '（豁免被拒：该发现为 floor 级（确定性 error），不可豁免——修复它）';
      else if (effectiveLen(ign.reason) < 12) fd.evidence.detail += '（豁免无效：理由有效字符不足 12）';
      else { fd.severity = 'info'; fd.evidence.detail += `（已豁免：${ign.reason}｜证据：${ign.evidence || '未提供'}）`; }
    }
  }

  const order = { error: 0, warning: 1, info: 2 };
  findings.sort((a, b) => order[a.severity] - order[b.severity]);
  const summary = { error: 0, warning: 0, info: 0 };
  for (const f of findings) summary[f.severity]++;

  return {
    tool: 'vismith-capture', version: 1, status: 'ok',
    generated_at: new Date().toISOString(), target: opts.target,
    meta: { emulateDark: Boolean(opts.emulateDark) },
    browser: browserPath, shots, metrics, summary, findings
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || !opts.target) {
    console.log(usage());
    return opts.help ? 0 : 2;
  }
  const res = await runCapture(opts);
  if (opts.json) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    if (res.status === 'degraded') {
      console.log('Vismith 渲染检查 [降级]：' + res.reason);
      return 0;
    }
    console.log(`Vismith 渲染检查：${res.target}（视口 ${res.metrics.map((m) => m.viewport.w + 'x' + m.viewport.h).join(', ')}）`);
    console.log(`error ${res.summary.error} | warning ${res.summary.warning} | info ${res.summary.info}`);
    for (const f of res.findings) console.log(`[${f.severity}] ${f.id} ${f.evidence.viewport} — ${f.evidence.detail}${f.fix_hint ? ' → ' + f.fix_hint : ''}`);
    if (res.shots.length) {
      console.log('截图：');
      for (const s of res.shots) console.log(`  - [${s.viewport}${opts.slices ? ' #' + s.slice : ''}] ${s.path}`);
    }
  }
  if (opts.strict && res.status === 'ok' && (res.summary.error > 0 || res.findings.some((f) => f.severity === 'warning' && f.confidence === 'certain'))) return 1;
  return 0;
}

if (process.argv[1] && path.resolve(fileURLToPath(import.meta.url)).toLowerCase() === path.resolve(process.argv[1]).toLowerCase()) {
  runMain(main, 'vismith-capture');
}
