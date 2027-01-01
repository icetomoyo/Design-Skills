// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Diagsmith - deterministic zero-dep HTML/SVG tokenizer, transform tracker & SVG path flattener.
const TAG_RE = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>/g;
const ATTR_RE = /([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>/=`]+)))?/g;
const TRANSLATE_RE = /translate\(\s*([-+]?[\d.]+)(?:[\s,]+([-+]?[\d.]+))?\s*\)/i;
const PATH_CMD_RE = /([MmLlHhVvQqCcSsTtAaZz])|([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/g;

export function decodeEntities(str) {
  return String(str || '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)));
}

export function parseAttrs(raw) {
  const out = {};
  if (!raw) return out;
  ATTR_RE.lastIndex = 0;
  let m;
  while ((m = ATTR_RE.exec(raw)) !== null) {
    const k = m[1].toLowerCase();
    const v = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : (m[4] !== undefined ? m[4] : ''));
    out[k] = decodeEntities(v);
  }
  return out;
}

export function parseStyle(styleStr) {
  const out = {};
  if (!styleStr) return out;
  for (const part of String(styleStr).split(';')) {
    const idx = part.indexOf(':');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim().toLowerCase();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

export function lineOf(src, offset) {
  let line = 1;
  for (let i = 0; i < offset && i < src.length; i++) if (src.charCodeAt(i) === 10) line++;
  return line;
}

export function num(v, fallback = null) {
  if (v === undefined || v === null || v === '') return fallback;
  const n = parseFloat(String(v));
  return Number.isFinite(n) ? n : fallback;
}

// Parse CSS custom properties (--var: val) from <style> blocks
export function extractCssVars(src) {
  const vars = {};
  const styleRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let m;
  while ((m = styleRe.exec(src)) !== null) {
    const body = m[1].replace(/\/\*[\s\S]*?\*\//g, '');
    const varRe = /(--[\w-]+)\s*:\s*([^;{}]+)/g;
    let vm;
    while ((vm = varRe.exec(body)) !== null) {
      vars[vm[1].trim()] = vm[2].trim();
    }
  }
  return vars;
}

export function resolveCssColor(val, cssVars) {
  if (!val) return null;
  const s = String(val).trim();
  const m = /^var\(\s*(--[\w-]+)\s*(?:,\s*([^)]+))?\)$/.exec(s);
  if (m) return cssVars[m[1]] || (m[2] ? m[2].trim() : null);
  return s;
}

// Estimate rendered text width in px (CJK-aware: wide chars = 1.0em, sans = 0.60em, mono = 0.62em)
export function estimateTextWidth(text, fontSize, isMono = false) {
  let em = 0;
  let prevCjk = null;
  let switches = 0;
  for (const ch of String(text || '')) {
    const cp = ch.codePointAt(0);
    const isWide =
      (cp >= 0x2e80 && cp <= 0x9fff) ||
      (cp >= 0xf900 && cp <= 0xfaff) ||
      (cp >= 0xff00 && cp <= 0xff60) ||
      (cp >= 0x3000 && cp <= 0x303f) ||
      (cp >= 0xac00 && cp <= 0xd7af);
    if (ch === ' ' || ch === '\t') {
      em += 0.30;
    } else if (isWide) {
      em += 1.0;
      if (prevCjk === false) switches++;
      prevCjk = true;
    } else {
      em += isMono ? 0.62 : 0.60;
      if (prevCjk === true) switches++;
      prevCjk = false;
    }
  }
  return em * fontSize + switches * 2;
}

// Flatten an SVG path `d` attribute into polyline segments [{kind:'line'|'curve', x1,y1,x2,y2}]
export function flattenPath(d, dx = 0, dy = 0) {
  if (!d) return { segments: [], points: [], unparseable: false };
  const tokens = [];
  PATH_CMD_RE.lastIndex = 0;
  let m;
  while ((m = PATH_CMD_RE.exec(d)) !== null) {
    tokens.push(m[1] ? { type: 'cmd', val: m[1] } : { type: 'num', val: parseFloat(m[2]) });
  }
  const segments = [];
  const points = [];
  let i = 0, cmd = null;
  let cx = 0, cy = 0, sx = 0, sy = 0, lastCtrlX = 0, lastCtrlY = 0;

  const take = () => (i < tokens.length && tokens[i].type === 'num' ? tokens[i++].val : null);
  const pushSeg = (kind, x1, y1, x2, y2) => {
    segments.push({ kind, x1: x1 + dx, y1: y1 + dy, x2: x2 + dx, y2: y2 + dy });
    points.push([x1 + dx, y1 + dy], [x2 + dx, y2 + dy]);
  };
  const quadSteps = (x0, y0, qx, qy, x1, y1) => {
    const steps = 8;
    let px = x0, py = y0;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps, u = 1 - t;
      const nx = u * u * x0 + 2 * u * t * qx + t * t * x1;
      const ny = u * u * y0 + 2 * u * t * qy + t * t * y1;
      pushSeg('curve', px, py, nx, ny);
      px = nx; py = ny;
    }
  };
  const cubicSteps = (x0, y0, c1x, c1y, c2x, c2y, x1, y1) => {
    const steps = 10;
    let px = x0, py = y0;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps, u = 1 - t;
      const nx = u * u * u * x0 + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * x1;
      const ny = u * u * u * y0 + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * y1;
      pushSeg('curve', px, py, nx, ny);
      px = nx; py = ny;
    }
  };

  while (i < tokens.length) {
    if (tokens[i].type === 'cmd') cmd = tokens[i++].val;
    if (!cmd) return { segments, points, unparseable: true };
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    if (C === 'M') {
      const x = take(), y = take();
      if (x === null || y === null) return { segments, points, unparseable: true };
      cx = rel ? cx + x : x; cy = rel ? cy + y : y;
      sx = cx; sy = cy;
      points.push([cx + dx, cy + dy]);
      cmd = rel ? 'l' : 'L';
    } else if (C === 'L') {
      const x = take(), y = take();
      if (x === null || y === null) return { segments, points, unparseable: true };
      const nx = rel ? cx + x : x, ny = rel ? cy + y : y;
      pushSeg('line', cx, cy, nx, ny);
      cx = nx; cy = ny;
    } else if (C === 'H') {
      const x = take();
      if (x === null) return { segments, points, unparseable: true };
      const nx = rel ? cx + x : x;
      pushSeg('line', cx, cy, nx, cy);
      cx = nx;
    } else if (C === 'V') {
      const y = take();
      if (y === null) return { segments, points, unparseable: true };
      const ny = rel ? cy + y : y;
      pushSeg('line', cx, cy, cx, ny);
      cy = ny;
    } else if (C === 'Q') {
      const qx = take(), qy = take(), x = take(), y = take();
      if ([qx, qy, x, y].includes(null)) return { segments, points, unparseable: true };
      const aqx = rel ? cx + qx : qx, aqy = rel ? cy + qy : qy;
      const nx = rel ? cx + x : x, ny = rel ? cy + y : y;
      quadSteps(cx, cy, aqx, aqy, nx, ny);
      lastCtrlX = aqx; lastCtrlY = aqy; cx = nx; cy = ny;
    } else if (C === 'T') {
      const x = take(), y = take();
      if (x === null || y === null) return { segments, points, unparseable: true };
      const aqx = 2 * cx - lastCtrlX, aqy = 2 * cy - lastCtrlY;
      const nx = rel ? cx + x : x, ny = rel ? cy + y : y;
      quadSteps(cx, cy, aqx, aqy, nx, ny);
      lastCtrlX = aqx; lastCtrlY = aqy; cx = nx; cy = ny;
    } else if (C === 'C') {
      const x1 = take(), y1 = take(), x2 = take(), y2 = take(), x = take(), y = take();
      if ([x1, y1, x2, y2, x, y].includes(null)) return { segments, points, unparseable: true };
      const ax1 = rel ? cx + x1 : x1, ay1 = rel ? cy + y1 : y1;
      const ax2 = rel ? cx + x2 : x2, ay2 = rel ? cy + y2 : y2;
      const nx = rel ? cx + x : x, ny = rel ? cy + y : y;
      cubicSteps(cx, cy, ax1, ay1, ax2, ay2, nx, ny);
      lastCtrlX = ax2; lastCtrlY = ay2; cx = nx; cy = ny;
    } else if (C === 'S') {
      const x2 = take(), y2 = take(), x = take(), y = take();
      if ([x2, y2, x, y].includes(null)) return { segments, points, unparseable: true };
      const ax1 = 2 * cx - lastCtrlX, ay1 = 2 * cy - lastCtrlY;
      const ax2 = rel ? cx + x2 : x2, ay2 = rel ? cy + y2 : y2;
      const nx = rel ? cx + x : x, ny = rel ? cy + y : y;
      cubicSteps(cx, cy, ax1, ay1, ax2, ay2, nx, ny);
      lastCtrlX = ax2; lastCtrlY = ay2; cx = nx; cy = ny;
    } else if (C === 'A') {
      const rx = take(), ry = take(), rot = take(), laf = take(), swf = take(), x = take(), y = take();
      if ([rx, ry, rot, laf, swf, x, y].includes(null)) return { segments, points, unparseable: true };
      const nx = rel ? cx + x : x, ny = rel ? cy + y : y;
      // Approximate small bridge arc as curved chord so it is not flagged as diagonal
      const mx = (cx + nx) / 2, my = (cy + ny) / 2 - Math.min(Math.abs(ry), 8);
      quadSteps(cx, cy, mx, my, nx, ny);
      cx = nx; cy = ny;
    } else if (C === 'Z') {
      if (cx !== sx || cy !== sy) pushSeg('line', cx, cy, sx, sy);
      cx = sx; cy = sy;
      cmd = null;
    } else {
      return { segments, points, unparseable: true };
    }
  }
  return { segments, points, unparseable: false };
}

// Parse an HTML/SVG file and extract structured diagram geometry
export function parseDiagramDocument(src) {
  const cssVars = extractCssVars(src);
  const svgs = [];
  const unsafe = [];
  const remoteRefs = [];
  const ids = new Map();
  const styles = [];
  const unpaired = {};

  const styleRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let sm;
  while ((sm = styleRe.exec(src)) !== null) styles.push(sm[1]);

  const PAIRED = new Set(['svg', 'g', 'defs', 'text', 'title', 'desc', 'style', 'script', 'div', 'main', 'section', 'article']);
  const UNPAINTED = new Set(['defs', 'marker', 'symbol', 'pattern', 'clippath', 'mask']);

  let curSvg = null;
  const txStack = [[0, 0]];
  let unpaintedDepth = 0;

  TAG_RE.lastIndex = 0;
  let m;
  while ((m = TAG_RE.exec(src)) !== null) {
    if (m[0].startsWith('<!--')) continue;
    const isClose = m[1] === '/';
    const tag = m[2].toLowerCase();
    const rawAttrs = m[3] || '';
    const selfClose = m[4] === '/';
    const offset = m.index;
    const line = lineOf(src, offset);

    if (PAIRED.has(tag) && !selfClose) {
      unpaired[tag] = (unpaired[tag] || 0) + (isClose ? -1 : 1);
    }

    if (isClose) {
      if (curSvg) {
        if (UNPAINTED.has(tag) && unpaintedDepth > 0) unpaintedDepth--;
        if (tag === 'g' && txStack.length > 1) txStack.pop();
        if (tag === 'svg') curSvg = null;
      }
      continue;
    }

    const attrs = parseAttrs(rawAttrs);
    if (attrs.id) ids.set(attrs.id, (ids.get(attrs.id) || 0) + 1);

    // Safety checks
    if (['iframe', 'embed', 'object', 'base'].includes(tag)) {
      unsafe.push({ line, reason: `<${tag}> 不允许出现在自包含图表中` });
    }
    if (tag === 'script' && !attrs['data-diagsmith-controller']) {
      unsafe.push({ line, reason: '默认静态图表不允许包含内联或外链 <script>' });
    }
    for (const [k, v] of Object.entries(attrs)) {
      if (k.startsWith('on')) unsafe.push({ line, reason: `禁止可执行事件属性 ${k} on <${tag}>` });
      if (['src', 'href', 'xlink:href', 'srcset'].includes(k) && /^(https?:)?\/\//i.test(v)) {
        remoteRefs.push({ line, tag, attr: k, value: v });
      }
    }

    if (tag === 'svg') {
      const vbParts = (attrs.viewbox || '').trim().split(/[\s,]+/).map(Number);
      const viewBox = vbParts.length === 4 && vbParts.every(Number.isFinite)
        ? { x: vbParts[0], y: vbParts[1], w: vbParts[2], h: vbParts[3] }
        : null;
      curSvg = {
        line, offset, attrs, viewBox,
        firstChildTag: null, title: null, desc: null,
        rects: [], texts: [], connectors: [], lifelines: [], primitives: [],
        filters: []
      };
      svgs.push(curSvg);
      txStack.length = 0;
      txStack.push([0, 0]);
      unpaintedDepth = 0;
      continue;
    }

    if (!curSvg) continue;

    if (!curSvg.firstChildTag) curSvg.firstChildTag = tag;

    if (tag === 'fedropshadow' || tag === 'fegaussianblur') {
      curSvg.filters.push({ tag, line });
    }

    if (tag === 'title' && unpaintedDepth === 0 && !curSvg.title) {
      const end = src.indexOf('</title>', offset);
      const inner = end > offset ? decodeEntities(src.slice(m.index + m[0].length, end).replace(/<[^>]+>/g, '').trim()) : '';
      curSvg.title = { id: attrs.id || null, text: inner, line };
      continue;
    }
    if (tag === 'desc' && unpaintedDepth === 0 && !curSvg.desc) {
      const end = src.indexOf('</desc>', offset);
      const inner = end > offset ? decodeEntities(src.slice(m.index + m[0].length, end).replace(/<[^>]+>/g, '').trim()) : '';
      curSvg.desc = { id: attrs.id || null, text: inner, line };
      continue;
    }

    if (UNPAINTED.has(tag)) {
      if (!selfClose) unpaintedDepth++;
      continue;
    }

    const curTx = txStack[txStack.length - 1];
    let dx = curTx[0], dy = curTx[1];
    if (attrs.transform) {
      const tm = TRANSLATE_RE.exec(attrs.transform);
      if (tm) {
        dx += parseFloat(tm[1]) || 0;
        dy += parseFloat(tm[2]) || 0;
      }
    }

    if (tag === 'g') {
      if (!selfClose) txStack.push([dx, dy]);
      continue;
    }

    if (unpaintedDepth > 0) continue;

    const style = parseStyle(attrs.style);
    const fill = resolveCssColor(style.fill ?? attrs.fill, cssVars);
    const stroke = resolveCssColor(style.stroke ?? attrs.stroke, cssVars);
    const strokeWidth = num(style['stroke-width'] ?? attrs['stroke-width'], stroke && stroke !== 'none' ? 1 : 0);

    if (tag === 'rect') {
      const x = num(attrs.x, 0) + dx;
      const y = num(attrs.y, 0) + dy;
      const w = num(attrs.width, 0);
      const h = num(attrs.height, 0);
      if (w > 0 && h > 0) {
        const isBackground = curSvg.viewBox && Math.abs(x - curSvg.viewBox.x) <= 2 && Math.abs(y - curSvg.viewBox.y) <= 2
          && Math.abs(w - curSvg.viewBox.w) <= 4 && Math.abs(h - curSvg.viewBox.h) <= 4;
        const rect = {
          x, y, w, h, right: x + w, bottom: y + h,
          line, offset, fill, stroke, strokeWidth,
          dasharray: style['stroke-dasharray'] ?? attrs['stroke-dasharray'] ?? null,
          rx: num(attrs.rx, 0),
          role: attrs['data-role'] || null,
          cls: attrs.class || '',
          isBackground,
          name: null
        };
        curSvg.rects.push(rect);
        curSvg.primitives.push({ tag: 'rect', line, minX: x, minY: y, maxX: x + w, maxY: y + h });
      }
    } else if (tag === 'line') {
      const x1 = num(attrs.x1, 0) + dx, y1 = num(attrs.y1, 0) + dy;
      const x2 = num(attrs.x2, 0) + dx, y2 = num(attrs.y2, 0) + dy;
      const isConn = Boolean(attrs['marker-end'] || attrs['marker-start'] || attrs['data-connector']);
      const item = {
        tag: 'line', line, offset, cls: attrs.class || '',
        segments: [{ kind: 'line', x1, y1, x2, y2 }],
        unparseable: false, stroke, dasharray: attrs['stroke-dasharray'] || null
      };
      if (isConn) curSvg.connectors.push(item);
      else if (Math.abs(x1 - x2) <= 0.5 && Math.abs(y2 - y1) >= 120 && attrs['stroke-dasharray']) {
        curSvg.lifelines.push({ x: x1, y1: Math.min(y1, y2), y2: Math.max(y1, y2), line, offset });
      }
      curSvg.primitives.push({
        tag: 'line', line,
        minX: Math.min(x1, x2), minY: Math.min(y1, y2),
        maxX: Math.max(x1, x2), maxY: Math.max(y1, y2)
      });
    } else if (tag === 'path') {
      const flat = flattenPath(attrs.d || '', dx, dy);
      const isConn = Boolean(attrs['marker-end'] || attrs['marker-start'] || attrs['data-connector']);
      if (isConn) {
        curSvg.connectors.push({
          tag: 'path', line, offset, cls: attrs.class || '',
          segments: flat.segments, unparseable: flat.unparseable,
          stroke, dasharray: attrs['stroke-dasharray'] || null
        });
      }
      if (flat.points.length) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const [px, py] of flat.points) {
          if (px < minX) minX = px; if (py < minY) minY = py;
          if (px > maxX) maxX = px; if (py > maxY) maxY = py;
        }
        curSvg.primitives.push({ tag: 'path', line, minX, minY, maxX, maxY });
      }
    } else if (tag === 'circle') {
      const cx = num(attrs.cx, 0) + dx, cy = num(attrs.cy, 0) + dy, r = num(attrs.r, 0);
      curSvg.primitives.push({ tag: 'circle', line, minX: cx - r, minY: cy - r, maxX: cx + r, maxY: cy + r });
    } else if (tag === 'text') {
      const end = src.indexOf('</text>', offset);
      const rawInner = end > offset ? src.slice(m.index + m[0].length, end) : '';
      const text = decodeEntities(rawInner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
      const x = num(attrs.x, 0) + dx;
      const y = num(attrs.y, 0) + dy;
      const fontSize = num(style['font-size'] ?? attrs['font-size'], 12);
      const fontFamily = String(style['font-family'] ?? attrs['font-family'] ?? '');
      const fontWeight = String(style['font-weight'] ?? attrs['font-weight'] ?? '400');
      const anchor = String(style['text-anchor'] ?? attrs['text-anchor'] ?? 'start').toLowerCase();
      const writingMode = String(style['writing-mode'] ?? attrs['writing-mode'] ?? '');
      const isMono = /mono|consolas|menlo|courier|ds-font-mono/i.test(fontFamily);
      const estW = estimateTextWidth(text, fontSize, isMono);
      const left = anchor === 'middle' ? x - estW / 2 : (anchor === 'end' ? x - estW : x);
      const right = left + estW;
      curSvg.texts.push({
        text, x, y, left, right, estW, fontSize, fontFamily, fontWeight, anchor, writingMode, isMono,
        fill: fill || cssVars['--ds-ink'] || '#1f2430',
        line, offset
      });
      if (text) {
        curSvg.primitives.push({ tag: 'text', line, minX: left, minY: y - fontSize, maxX: right, maxY: y + fontSize * 0.25 });
      }
    }
  }

  // Name rects after the first text anchored inside them
  for (const svg of svgs) {
    for (const t of svg.texts) {
      if (!t.text) continue;
      let owner = null;
      for (const r of svg.rects) {
        if (r.isBackground) continue;
        if (r.offset > t.offset) break;
        if (t.x >= r.x && t.x <= r.right && t.y >= r.y && t.y <= r.bottom) owner = r;
      }
      if (owner && !owner.name) owner.name = t.text.slice(0, 36);
    }
  }

  return { cssVars, svgs, unsafe, remoteRefs, ids, styles, unpaired };
}
