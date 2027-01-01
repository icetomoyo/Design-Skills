// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Vismith - color parsing + WCAG 2.x contrast math (M4 / CHK-01) + OKLCH (CHK-11). Zero dependencies.
function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

// oklch(L C H[ / a])：L 为 0–1 小数或百分比，H 可带 deg，分量可用空格或逗号分隔
const OKLCH_RE = /^oklch\(\s*([\d.]+%?)\s*[, ]\s*([\d.]+)\s*[, ]\s*(-?[\d.]+)(?:deg)?\s*(?:\/\s*[\d.]+%?\s*)?\)$/;

export function parseColor(input) {
  if (typeof input !== 'string') return null;
  let s = input.trim().toLowerCase();
  if (OKLCH_RE.test(s)) {
    const o = parseOklch(s);
    return o ? oklchToSrgb(o) : null;
  }
  const rgbMatch = /^rgba?\(([\d.]+%?),\s*([\d.]+%?),\s*([\d.]+%?)(?:,\s*[\d.]+)?\)$/.exec(s);
  if (rgbMatch) {
    const part = (t) => t.endsWith('%') ? clamp(parseFloat(t) / 100 * 255, 0, 255) : clamp(parseFloat(t), 0, 255);
    return { r: part(rgbMatch[1]), g: part(rgbMatch[2]), b: part(rgbMatch[3]) };
  }
  const hslMatch = /^hsla?\([\d.]+(?:deg|turn)?,\s*([\d.]+)%,\s*([\d.]+)%(?:,\s*[\d.]+)?\)$/.exec(s);
  if (hslMatch) {
    const hm = /^hsla?\(\s*(-?[\d.]+)/.exec(s);
    if (!hm) return null;
    let v = parseFloat(hm[1]);
    if (/turn\s*[,)]/.test(s)) v *= 360;
    v = (v % 360 + 360) % 360;
      return hslToRgb(v, clamp(parseFloat(hslMatch[1]), 0, 100) / 100, clamp(parseFloat(hslMatch[2]), 0, 100) / 100);  }
  if (s[0] === '#') {
    s = s.slice(1);
    if (s.length === 3 || s.length === 4) s = s.split('').map((c) => c + c).join('');
    if (s.length !== 6 && s.length !== 8) return null;
    if (!/^[0-9a-f]+$/.test(s)) return null;
    return { r: parseInt(s.slice(0, 2), 16), g: parseInt(s.slice(2, 4), 16), b: parseInt(s.slice(4, 6), 16) };
  }
  return null;
}

function hslToRgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = h / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r = 0, g = 0, b = 0;
  if (hp < 1) { r = c; g = x; }
  else if (hp < 2) { r = x; g = c; }
  else if (hp < 3) { g = c; b = x; }
  else if (hp < 4) { g = x; b = c; }
  else if (hp < 5) { r = x; b = c; }
  else { r = c; b = x; }
  const m = l - c / 2;
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
}

function channel(v) {
  const c = clamp(v, 0, 255) / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(rgb) {
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

export function contrastRatio(a, b) {
  const la = relativeLuminance(a), lb = relativeLuminance(b);
  const hi = Math.max(la, lb), lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

export function fmtRatio(n) { return n.toFixed(2) + ':1'; }

// ---------------- OKLCH（标准 OKLab 换算，Björn Ottosson 公开系数；自实现） ----------------
// 供 CHK-11 命名长相判定与后续脚本共用。输入 0–255 的 sRGB，输出 L 0–1、C、H（度，[0,360)）。
export function srgbToOklch(rgb) {
  if (!rgb || typeof rgb !== 'object') return null;
  const r = channel(rgb.r), g = channel(rgb.g), b = channel(rgb.b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
  const C = Math.sqrt(a * a + bb * bb);
  let H = (Math.atan2(bb, a) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { L, C, H };
}

// oklch() 字面量 → {L, C, H}；不合法返回 null。色相按 360 归一。
export function parseOklch(input) {
  if (typeof input !== 'string') return null;
  const m = OKLCH_RE.exec(input.trim().toLowerCase());
  if (!m) return null;
  const L = m[1].endsWith('%') ? clamp(parseFloat(m[1]) / 100, 0, 1) : clamp(parseFloat(m[1]), 0, 1);
  const C = clamp(parseFloat(m[2]), 0, 0.5);
  let H = parseFloat(m[3]);
  H = ((H % 360) + 360) % 360;
  if ([L, C, H].some((v) => !Number.isFinite(v))) return null;
  return { L, C, H };
}

// OKLCH → sRGB（0–255），超出色域的分量直接裁剪到边界
export function oklchToSrgb(o) {
  const { L, C, H } = o;
  const rad = (H * Math.PI) / 180;
  const a = C * Math.cos(rad), b = C * Math.sin(rad);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  const l = l_ * l_ * l_, m = m_ * m_ * m_, s = s_ * s_ * s_;
  const enc = (v) => {
    const c = clamp(v, 0, 1);
    return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  };
  return {
    r: enc(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) * 255,
    g: enc(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) * 255,
    b: enc(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s) * 255
  };
}

// 任意支持的颜色写法（hex/rgb/hsl/oklch）→ OKLCH；oklch 字面量直接取值，避免经 sRGB 往返失真
export function toOklch(input) {
  if (typeof input !== 'string') return null;
  const direct = parseOklch(input);
  if (direct) return direct;
  const rgb = parseColor(input);
  return rgb ? srgbToOklch(rgb) : null;
}

// 打印 L/C/H（三位小数），无彩色时色相无意义，显示 H–
export function fmtOklch(o) {
  if (!o) return '—';
  return 'L' + o.L.toFixed(3) + ' C' + o.C.toFixed(3) + (o.C < 0.0005 ? ' H–' : ' H' + o.H.toFixed(0));
}
