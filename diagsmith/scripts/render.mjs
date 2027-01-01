// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Diagsmith - zero-dep Chrome/Edge CDP rendered-DOM verification (DV-01 ~ DV-08) + PNG/SVG export.
import path from 'node:path';
import fs from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { runMain } from './lib/cli.mjs';

function usage() {
  return [
    'Diagsmith 真实浏览器渲染门禁（DV-01 ~ DV-08，基于真实 getBBox()）与 PNG/SVG 导出（零依赖）。',
    '',
    '用法：',
    '  node scripts/render.mjs <file.html> [options]',
    '',
    '选项：',
    '  --preview <out.png>     渲染 1:1 预览图（写入临时目录供看图巡检）',
    '  --export-png <out.png>  导出高清 PNG（默认仅裁切 <svg>；配合 --scale 2）',
    '  --export-svg <out.svg>  导出独立自包含 .svg（内联 CSS 变量，无需浏览器）',
    '  --export-pdf <out.pdf>  通过本地 Chrome CDP 导出矢量 PDF（支持打印/幻灯片）',
    '  --full-page             --export-png 时导出整页而非仅 <svg>',
    '  --scale <1|2>           导出缩放倍数（默认 preview=1, export-png=2）',
    '  --browser <path|none>   指定 Chrome/Edge 路径（传 none 测试无浏览器降级）',
    '  --json                  输出结构化 JSON',
    '  --strict                存在渲染 error 时退出码 1（无浏览器降级恒返回 0）',
    '  --help                  显示帮助'
  ].join('\n');
}

async function exists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

export async function findBrowser(explicit) {
  if (explicit === 'none') return null;
  const cand = [];
  if (explicit) cand.push(explicit);
  if (process.env.DIAGSMITH_BROWSER) cand.push(process.env.DIAGSMITH_BROWSER);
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
      path.join(pf, 'Microsoft\\Edge\\Application\\msedge.exe')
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

// Standalone SVG export (pure text transform, works even without Chrome)
export function extractStandaloneSvg(htmlSrc) {
  const svgMatch = /<svg\b[\s\S]*?<\/svg>/i.exec(htmlSrc);
  if (!svgMatch) throw new Error('文件中未找到 <svg> 元素');
  let svg = svgMatch[0];
  if (!/\bxmlns=/.test(svg)) {
    svg = svg.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  // Collect :root CSS variables from HTML <style> and inject scoped style into SVG
  const vars = [];
  const styleRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let m;
  while ((m = styleRe.exec(htmlSrc)) !== null) {
    const varRe = /(--[\w-]+\s*:\s*[^;{}]+;)/g;
    let vm;
    while ((vm = varRe.exec(m[1])) !== null) vars.push(vm[1].trim());
  }
  if (vars.length) {
    const styleBlock = `\n<style><![CDATA[\n  :root, svg { ${vars.join(' ')} }\n]]></style>`;
    if (/<defs\b[^>]*>/i.test(svg)) {
      svg = svg.replace(/<defs\b[^>]*>/i, (tag) => tag + styleBlock);
    } else {
      svg = svg.replace(/(<svg\b[^>]*>)/i, `$1<defs>${styleBlock}</defs>`);
    }
  }
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + svg + '\n';
}

// Minimal RFC-6455 raw WebSocket client (zero dependencies, Node 18+)
function connectRawWs(wsUrl) {
  return new Promise((resolve, reject) => {
    const u = new URL(wsUrl);
    const sock = net.connect(Number(u.port), u.hostname);
    const key = crypto.randomBytes(16).toString('base64');
    let upgraded = false;
    let buf = Buffer.alloc(0);
    let frag = [];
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
      sock.write(`GET ${u.pathname}${u.search} HTTP/1.1\r\nHost: ${u.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
    });
    sock.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (!upgraded) {
        const idx = buf.indexOf('\r\n\r\n');
        if (idx === -1) return;
        const hdr = buf.slice(0, idx).toString('utf8');
        if (!/^HTTP\/1\.1 101 /i.test(hdr)) { reject(new Error('WS upgrade failed')); sock.destroy(); return; }
        upgraded = true;
        buf = buf.slice(idx + 4);
        resolve(api);
      }
      while (buf.length >= 2) {
        const fin = (buf[0] & 0x80) !== 0;
        const op = buf[0] & 0x0f;
        const masked = (buf[1] & 0x80) !== 0;
        let len = buf[1] & 0x7f, off = 2;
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
        if (op === 9) { const pong = Buffer.alloc(6); pong[0] = 0x8a; pong[1] = 0x80; sock.write(pong); continue; }
        if (op === 1 || op === 0) {
          frag.push(payload);
          if (fin) {
            const msg = Buffer.concat(frag).toString('utf8'); frag = [];
            for (const fn of listeners.message) fn(msg);
          }
        }
      }
    });
    sock.on('error', (e) => { if (!upgraded) reject(e); for (const fn of listeners.error) fn(e); });
    sock.on('close', () => { for (const fn of listeners.close) fn(); });
  });
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
    s.on('error', reject);
  });
}

async function waitForJson(url, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error('等待浏览器 CDP 端口超时');
}

// Browser-side DOM audit expression (DV-01 ~ DV-08 using real getBBox())
const DOM_AUDIT_EXPR = `(() => {
  const findings = [];
  const add = (rule, severity, confidence, message, fix) => findings.push({ rule, severity, confidence, message, fix });
  const svg = document.querySelector('svg');
  if (!svg) {
    add('DV-08', 'error', 'certain', '渲染 DOM 中未找到 <svg> 元素', '确保页面包含有效 <svg>');
    return { findings, svgRect: null };
  }
  const svgClient = svg.getBoundingClientRect();
  if (svgClient.width < 10 || svgClient.height < 10) {
    add('DV-08', 'error', 'certain', '渲染后的 <svg> 面积为零或极小', '检查 viewBox 与 CSS 宽高');
    return { findings, svgRect: null };
  }
  const vb = svg.viewBox && svg.viewBox.baseVal;
  const vbW = vb && vb.width ? vb.width : svgClient.width;
  const vbH = vb && vb.height ? vb.height : svgClient.height;
  const vbX = vb ? vb.x : 0;
  const vbY = vb ? vb.y : 0;

  const parseRgb = (s) => {
    const m = /rgba?\\(\\s*([\\d.]+)[,\\s]+([\\d.]+)[,\\s]+([\\d.]+)(?:[,/\\s]+([\\d.]+))?/.exec(String(s || ''));
    if (!m) return null;
    if (m[4] !== undefined && parseFloat(m[4]) <= 0.05) return null;
    return { r: +m[1], g: +m[2], b: +m[3] };
  };
  const lum = (c) => {
    const ch = (v) => { const n = v / 255; return n <= 0.04045 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4); };
    return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
  };
  const cr = (a, b) => { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };

  // Collect rects in SVG coordinate space
  const allRects = [...svg.querySelectorAll('rect')].map((el) => {
    const b = el.getBBox();
    const cs = getComputedStyle(el);
    const isBg = Math.abs(b.width - vbW) <= 4 && Math.abs(b.height - vbH) <= 4;
    return { el, b, fill: cs.fill, stroke: cs.stroke, isBg };
  });
  const bgRect = allRects.find((r) => r.isBg);
  const paperRgb = parseRgb(bgRect?.fill) || parseRgb(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255 };
  const nodeRects = allRects.filter((r) => !r.isBg && r.b.width >= 60 && r.b.height >= 40 && r.stroke && r.stroke !== 'none');
  const maskRects = allRects.filter((r) => !r.isBg && r.b.width >= 16 && r.b.width <= 280 && r.b.height >= 8 && r.b.height <= 26 && (!r.stroke || r.stroke === 'none'));

  // Texts with real getBBox()
  const texts = [...svg.querySelectorAll('text')].map((el) => {
    const txt = (el.textContent || '').trim();
    const b = el.getBBox();
    const cs = getComputedStyle(el);
    const fs = parseFloat(cs.fontSize) || 12;
    const fw = parseInt(cs.fontWeight, 10) || 400;
    return { el, txt, b, fill: cs.fill, fs, fw };
  }).filter((t) => t.txt.length > 0 && t.b.width > 0 && t.b.height > 0);

  // DV-01: real rendered text overflow inside owning node rect
  for (const t of texts) {
    const cx = t.b.x + t.b.width / 2, cy = t.b.y + t.b.height / 2;
    const owners = nodeRects.filter((r) => cx >= r.b.x && cx <= r.b.x + r.b.width && cy >= r.b.y && cy <= r.b.y + r.b.height);
    if (owners.length) {
      owners.sort((a, b) => (a.b.width * a.b.height) - (b.b.width * b.b.height));
      const owner = owners[0];
      const leftOver = owner.b.x + 4 - t.b.x;
      const rightOver = (t.b.x + t.b.width) - (owner.b.x + owner.b.width - 4);
      if (leftOver > 1 || rightOver > 1) {
        const overflowPx = Math.ceil(Math.max(leftOver, rightOver));
        add('DV-01', 'error', 'certain',
          '真实渲染文字 "' + t.txt + '" 溢出所在节点框 ' + overflowPx + 'px（实测宽 ' + Math.round(t.b.width) + 'px，框宽 ' + Math.round(owner.b.width) + 'px）',
          '扩宽该节点至少 ' + (Math.ceil((overflowPx * 2 + 12) / 4) * 4) + 'px 或将文案换行/精简');
      }
    }

    // DV-04: rendered viewBox clip
    if (t.b.x < vbX - 2 || t.b.y < vbY - 2 || t.b.x + t.b.width > vbX + vbW + 2 || t.b.y + t.b.height > vbY + vbH + 2) {
      add('DV-04', 'error', 'certain',
        '真实渲染文字 "' + t.txt + '" 超出 viewBox 边界',
        '内缩坐标或扩大 viewBox');
    }

    // DV-06: min font size
    const effScale = svgClient.width / vbW;
    const renderedFs = t.fs * effScale;
    if (renderedFs < 8.5) {
      add('DV-06', 'warning', 'certain',
        '文字 "' + t.txt + '" 实际渲染字号仅 ' + renderedFs.toFixed(1) + 'px（低于 9px 可读底线）',
        '提高 font-size 或选用更大字号阶梯预设');
    }

    // DV-05: computed contrast
    const fg = parseRgb(t.fill);
    const bg = (owners.length && parseRgb(owners[0].fill)) || paperRgb;
    if (fg && bg) {
      const ratio = cr(fg, bg);
      const req = (t.fs >= 18 || (t.fs >= 14 && t.fw >= 600)) ? 3.0 : 4.5;
      if (ratio < req) {
        add('DV-05', 'error', 'certain',
          '渲染文字 "' + t.txt + '" 实际对比度 ' + ratio.toFixed(2) + ':1 低于 ' + req + ':1',
          '改用契约中通过 WCAG AA 的前景色或底色');
      }
    }
  }

  // DV-02: rendered text-text collision
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i], b = texts[j];
      const ow = Math.min(a.b.x + a.b.width, b.b.x + b.b.width) - Math.max(a.b.x, b.b.x);
      const oh = Math.min(a.b.y + a.b.height, b.b.y + b.b.height) - Math.max(a.b.y, b.b.y);
      if (ow > 2 && oh > 2) {
        add('DV-02', 'error', 'certain',
          '渲染文字 "' + a.txt + '" 与 "' + b.txt + '" 发生碰撞重叠 ' + Math.round(ow) + 'x' + Math.round(oh) + 'px',
          '拉大两个标签间距或调整其中一方的 y 坐标');
      }
    }
  }

  // DV-03: unmasked free label overlapping connector bbox
  const conns = [...svg.querySelectorAll('path[marker-end], path[marker-start], line[marker-end], line[marker-start], [data-connector]')].map((el) => el.getBBox());
  for (const t of texts) {
    const cx = t.b.x + t.b.width / 2, cy = t.b.y + t.b.height / 2;
    const inNode = nodeRects.some((r) => cx >= r.b.x && cx <= r.b.x + r.b.width && cy >= r.b.y && cy <= r.b.y + r.b.height);
    const inMask = maskRects.some((m) => cx >= m.b.x - 2 && cx <= m.b.x + m.b.width + 2 && cy >= m.b.y - 2 && cy <= m.b.y + m.b.height + 2);
    if (inNode || inMask) continue;
    for (const cb of conns) {
      const ow = Math.min(t.b.x + t.b.width, cb.x + cb.width) - Math.max(t.b.x, cb.x);
      const oh = Math.min(t.b.y + t.b.height, cb.y + cb.height) - Math.max(t.b.y, cb.y);
      if (ow > 2 && oh > 2 && (cb.width < 4 || cb.height < 4)) {
        add('DV-03', 'warning', 'heuristic',
          '无遮罩文字 "' + t.txt + '" 与连线路径可能压线相交',
          '在文字下方放置 fill=paper2 的不透明遮罩 <rect> 或将标签偏离线段 8px');
        break;
      }
    }
  }

  return {
    findings,
    svgRect: { x: svgClient.x, y: svgClient.y, width: svgClient.width, height: svgClient.height }
  };
})()`;

export async function runRenderAudit(targetPath, opts = {}) {
  const absTarget = path.resolve(targetPath);
  const htmlSrc = await fs.readFile(absTarget, 'utf8');

  // Optional SVG export works even without Chrome
  let exportedSvg = null;
  if (opts.exportSvg) {
    const standalone = extractStandaloneSvg(htmlSrc);
    await fs.mkdir(path.dirname(path.resolve(opts.exportSvg)), { recursive: true });
    await fs.writeFile(opts.exportSvg, standalone, 'utf8');
    exportedSvg = opts.exportSvg;
  }

  const browserPath = await findBrowser(opts.browser);
  if (!browserPath) {
    return {
      degraded: true,
      reason: '未检测到本机 Chrome/Edge/Chromium，已优雅降级跳过真实渲染门禁与 PNG 导出',
      exportedSvg,
      exportedPng: null,
      previewPng: null,
      findings: [],
      summary: { total: 0, errors: 0, warnings: 0 }
    };
  }

  const dir = path.dirname(absTarget);
  const fileName = path.basename(absTarget);
  const httpPort = await freePort();
  const cdpPort = await freePort();
  const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'diagsmith-cdp-'));

  const server = http.createServer(async (req, res) => {
    try {
      const reqName = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '') || fileName;
      if (reqName === 'favicon.ico') { res.writeHead(204); res.end(); return; }
      const full = path.resolve(dir, reqName);
      if (!full.startsWith(dir)) { res.writeHead(403); res.end(); return; }
      const data = await fs.readFile(full);
      const ext = path.extname(full).toLowerCase();
      const ct = ext === '.svg' ? 'image/svg+xml' : ext === '.css' ? 'text/css' : 'text/html; charset=utf-8';
      res.writeHead(200, { 'Content-Type': ct });
      res.end(data);
    } catch {
      res.writeHead(404); res.end('Not found');
    }
  });

  await new Promise((r) => server.listen(httpPort, '127.0.0.1', r));
  const chrome = spawn(browserPath, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-extensions',
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${userDataDir}`,
    'about:blank'
  ], { stdio: 'ignore' });

  let ws = null;
  try {
    const targets = await waitForJson(`http://127.0.0.1:${cdpPort}/json`);
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    if (!pageTarget || !pageTarget.webSocketDebuggerUrl) throw new Error('未找到 CDP 页面目标');

    ws = await connectRawWs(pageTarget.webSocketDebuggerUrl);
    let seq = 0;
    const pending = new Map();
    const runtimeErrors = [];
    let loadResolve = null;

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw);
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || 'CDP error'));
        else resolve(msg.result);
      } else if (msg.method === 'Page.loadEventFired' && loadResolve) {
        loadResolve(); loadResolve = null;
      } else if (msg.method === 'Runtime.exceptionThrown') {
        runtimeErrors.push(msg.params?.exceptionDetails?.text || 'Uncaught exception');
      } else if (msg.method === 'Log.entryAdded' && msg.params?.entry?.level === 'error') {
        runtimeErrors.push(msg.params.entry.text || 'Console error');
      }
    });

    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++seq;
      const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 15000);
      pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); }
      });
      ws.send(JSON.stringify({ id, method, params }));
    });

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Log.enable');
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1400, height: 960, deviceScaleFactor: opts.scale || 1, mobile: false
    });

    const loaded = new Promise((r) => { loadResolve = r; setTimeout(r, 4000); });
    await send('Page.navigate', { url: `http://127.0.0.1:${httpPort}/${encodeURIComponent(fileName)}` });
    await loaded;
    await new Promise((r) => setTimeout(r, 250));

    const evalRes = await send('Runtime.evaluate', { expression: DOM_AUDIT_EXPR, returnByValue: true });
    const audit = evalRes?.result?.value || { findings: [], svgRect: null };
    const findings = audit.findings || [];
    for (const err of runtimeErrors) {
      findings.push({ rule: 'DV-07', severity: 'error', confidence: 'certain', message: `渲染期运行错误：${err}`, fix: '修复页面脚本或资源引用错误' });
    }

    const takeShot = async (outPath, scale, fullPage) => {
      await send('Emulation.setDeviceMetricsOverride', {
        width: 1400, height: 960, deviceScaleFactor: scale, mobile: false
      });
      await new Promise((r) => setTimeout(r, 120));
      const params = { format: 'png' };
      if (!fullPage && audit.svgRect && audit.svgRect.width > 0) {
        params.clip = {
          x: Math.max(0, Math.floor(audit.svgRect.x)),
          y: Math.max(0, Math.floor(audit.svgRect.y)),
          width: Math.ceil(audit.svgRect.width),
          height: Math.ceil(audit.svgRect.height),
          scale: 1
        };
      } else {
        params.captureBeyondViewport = true;
      }
      const shot = await send('Page.captureScreenshot', params);
      await fs.mkdir(path.dirname(path.resolve(outPath)), { recursive: true });
      await fs.writeFile(outPath, Buffer.from(shot.data, 'base64'));
      return outPath;
    };

    let previewPng = null, exportedPng = null, exportedPdf = null;
    if (opts.preview) previewPng = await takeShot(opts.preview, 1, false);
    if (opts.exportPng) exportedPng = await takeShot(opts.exportPng, opts.scale || 2, Boolean(opts.fullPage));
    if (opts.exportPdf) {
      const pdfRes = await send('Page.printToPDF', { landscape: true, printBackground: true, preferCSSPageSize: false });
      await fs.mkdir(path.dirname(path.resolve(opts.exportPdf)), { recursive: true });
      await fs.writeFile(opts.exportPdf, Buffer.from(pdfRes.data, 'base64'));
      exportedPdf = opts.exportPdf;
    }

    const errors = findings.filter((f) => f.severity === 'error').length;
    const warnings = findings.length - errors;
    return {
      degraded: false,
      browser: browserPath,
      exportedSvg, exportedPng, exportedPdf, previewPng,
      findings,
      summary: { total: findings.length, errors, warnings }
    };
  } finally {
    if (ws) ws.close();
    try { chrome.kill('SIGKILL'); } catch {}
    await new Promise((r) => server.close(r));
    await new Promise((r) => setTimeout(r, 150));
    try { await fs.rm(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('--help') || args.includes('-h')) {
    console.log(usage());
    return 0;
  }
  const target = args.find((a) => !a.startsWith('--'));
  if (!target) throw new Error('请指定待渲染检查的 .html 文件');
  const getOpt = (n, fb = null) => { const i = args.indexOf(n); return i !== -1 && i + 1 < args.length ? args[i + 1] : fb; };

  const opts = {
    preview: getOpt('--preview'),
    exportPng: getOpt('--export-png'),
    exportSvg: getOpt('--export-svg'),
    exportPdf: getOpt('--export-pdf'),
    fullPage: args.includes('--full-page'),
    scale: parseFloat(getOpt('--scale', '2')) || 2,
    browser: getOpt('--browser')
  };
  const asJson = args.includes('--json');
  const strict = args.includes('--strict');

  const res = await runRenderAudit(target, opts);
  if (asJson) {
    console.log(JSON.stringify(res, null, 2));
  } else if (res.degraded) {
    console.log(`diagsmith render: DEGRADED — ${res.reason}`);
    if (res.exportedSvg) console.log(`  已导出 SVG: ${res.exportedSvg}`);
  } else {
    console.log(`diagsmith render: ${target} -> ${res.summary.errors} error, ${res.summary.warnings} warning`);
    for (const f of res.findings) {
      console.log(`  [${f.severity.toUpperCase()}/${f.confidence}] ${f.rule}: ${f.message}`);
      if (f.fix) console.log(`    -> ${f.fix}`);
    }
    if (res.previewPng) console.log(`  预览图: ${res.previewPng}`);
    if (res.exportedPng) console.log(`  导出 PNG: ${res.exportedPng}`);
    if (res.exportedSvg) console.log(`  导出 SVG: ${res.exportedSvg}`);
    if (res.exportedPdf) console.log(`  导出 PDF: ${res.exportedPdf}`);
  }
  return (strict && !res.degraded && res.summary.errors > 0) ? 1 : 0;
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirect) runMain(main, 'diagsmith-render');
