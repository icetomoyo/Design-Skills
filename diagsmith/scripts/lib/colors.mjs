// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Diagsmith - color parsing, WCAG 2.x contrast, OKLCH conversion & contrast calibration. Zero dependencies.
function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

const NAMED = {
  white: '#ffffff', black: '#000000', transparent: null, none: null,
  red: '#ff0000', green: '#008000', blue: '#0000ff', gray: '#808080', grey: '#808080',
  cyan: '#00ffff', aqua: '#00ffff', magenta: '#ff00ff', purple: '#800080', yellow: '#ffff00'
};

const OKLCH_RE = /^oklch\(\s*([\d.]+%?)\s*[, ]\s*([\d.]+)\s*[, ]\s*(-?[\d.]+)(?:deg)?\s*(?:\/\s*[\d.]+%?\s*)?\)$/;

export function parseColor(input) {
  if (typeof input !== 'string') return null;
  let s = input.trim().toLowerCase();
  if (!s) return null;
  if (Object.prototype.hasOwnProperty.call(NAMED, s)) {
    if (!NAMED[s]) return null;
    s = NAMED[s];
  }
  if (OKLCH_RE.test(s)) {
    const o = parseOklch(s);
    return o ? oklchToSrgb(o) : null;
  }
  const rgbMatch = /^rgba?\(\s*([\d.]+%?)\s*[,\s]\s*([\d.]+%?)\s*[,\s]\s*([\d.]+%?)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(s);
  if (rgbMatch) {
    const alpha = rgbMatch[4] ? (rgbMatch[4].endsWith('%') ? parseFloat(rgbMatch[4]) / 100 : parseFloat(rgbMatch[4])) : 1;
    if (alpha <= 0.01) return null;
    const part = (t) => t.endsWith('%') ? clamp(parseFloat(t) / 100 * 255, 0, 255) : clamp(parseFloat(t), 0, 255);
    return { r: part(rgbMatch[1]), g: part(rgbMatch[2]), b: part(rgbMatch[3]), a: clamp(alpha, 0, 1) };
  }
  if (s[0] === '#') {
    const hex = s.slice(1);
    const full = (hex.length === 3 || hex.length === 4) ? hex.split('').map((c) => c + c).join('') : hex;
    if ((full.length !== 6 && full.length !== 8) || !/^[0-9a-f]+$/.test(full)) return null;
    const a = full.length === 8 ? parseInt(full.slice(6, 8), 16) / 255 : 1;
    if (a <= 0.01) return null;
    return {
      r: parseInt(full.slice(0, 2), 16),
      g: parseInt(full.slice(2, 4), 16),
      b: parseInt(full.slice(4, 6), 16),
      a
    };
  }
  return null;
}

export function rgbToHex(rgb) {
  const h = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return '#' + h(rgb.r) + h(rgb.g) + h(rgb.b);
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

export function parseOklch(input) {
  if (typeof input !== 'string') return null;
  const m = OKLCH_RE.exec(input.trim().toLowerCase());
  if (!m) return null;
  const L = m[1].endsWith('%') ? clamp(parseFloat(m[1]) / 100, 0, 1) : clamp(parseFloat(m[1]), 0, 1);
  const C = clamp(parseFloat(m[2]), 0, 0.5);
  const H = ((parseFloat(m[3]) % 360) + 360) % 360;
  if ([L, C, H].some((v) => !Number.isFinite(v))) return null;
  return { L, C, H };
}

export function srgbToOklch(rgb) {
  if (!rgb) return null;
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

export function oklchToSrgb(o) {
  const rad = (o.H * Math.PI) / 180;
  const a = o.C * Math.cos(rad), b = o.C * Math.sin(rad);
  const l_ = o.L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = o.L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = o.L - 0.0894841775 * a - 1.2914855480 * b;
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

export function toOklch(input) {
  if (typeof input === 'string') {
    const direct = parseOklch(input);
    if (direct) return direct;
    const rgb = parseColor(input);
    return rgb ? srgbToOklch(rgb) : null;
  }
  return srgbToOklch(input);
}

// Blend fg over bg by alpha (0..1)
export function mixHex(fgHex, bgHex, ratio) {
  const a = parseColor(fgHex), b = parseColor(bgHex);
  if (!a || !b) return bgHex;
  const t = clamp(ratio, 0, 1);
  return rgbToHex({
    r: a.r * t + b.r * (1 - t),
    g: a.g * t + b.g * (1 - t),
    b: a.b * t + b.b * (1 - t)
  });
}

// Adjust fg lightness in OKLCH until contrastRatio(fg, bg) >= minRatio
export function ensureContrast(fgHex, bgHex, minRatio = 4.5) {
  const fg = parseColor(fgHex), bg = parseColor(bgHex);
  if (!fg || !bg) return { hex: fgHex, adjusted: false, ratio: null };
  const initial = contrastRatio(fg, bg);
  if (initial >= minRatio) return { hex: rgbToHex(fg), adjusted: false, ratio: initial };
  const bgLum = relativeLuminance(bg);
  const darkBg = bgLum < 0.25;
  const o = srgbToOklch(fg);
  let best = fg, bestRatio = initial;
  for (let step = 1; step <= 40; step++) {
    const L = darkBg ? clamp(o.L + step * 0.02, 0, 0.98) : clamp(o.L - step * 0.02, 0.05, 1);
    const cand = oklchToSrgb({ L, C: o.C, H: o.H });
    const r = contrastRatio(cand, bg);
    if (r > bestRatio) { best = cand; bestRatio = r; }
    if (r >= minRatio) return { hex: rgbToHex(cand), adjusted: true, ratio: r };
  }
  return { hex: rgbToHex(best), adjusted: true, ratio: bestRatio };
}
