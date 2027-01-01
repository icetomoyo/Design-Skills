// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Vismith - Shared zero-dependency design token helpers for CSS & W3C DTCG exporters.
import { toOklch } from './colors.mjs';

export const DEFAULT_BODY_FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';

export function toKebab(key) {
  return String(key || '')
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^A-Za-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
}

export function formatPx(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return `${value}px`;
  const s = String(value ?? '').trim();
  if (/^-?\d+(?:\.\d+)?$/.test(s)) return `${s}px`;
  return s;
}

export function flattenColors(colorsObj) {
  const entries = [];
  if (!colorsObj || typeof colorsObj !== 'object') return entries;

  const visit = (prefix, val) => {
    if (typeof val === 'string' && val.trim()) {
      entries.push([prefix, val.trim()]);
    } else if (Array.isArray(val)) {
      const base = prefix === 'neutrals' ? 'neutral' : prefix === 'chart-series' ? 'chart' : prefix;
      val.forEach((item, idx) => {
        if (typeof item === 'string' && item.trim()) {
          entries.push([`${base}-${idx + 1}`, item.trim()]);
        }
      });
    } else if (val && typeof val === 'object') {
      for (const [subKey, subVal] of Object.entries(val)) {
        const sub = toKebab(subKey);
        if (!sub) continue;
        visit(prefix ? `${prefix}-${sub}` : sub, subVal);
      }
    }
  };

  for (const [k, v] of Object.entries(colorsObj)) {
    const key = toKebab(k);
    if (!key) continue;
    visit(key, v);
  }
  return entries;
}

export function isDarkColor(raw) {
  const o = raw ? toOklch(raw) : null;
  return !!(o && o.L < 0.4);
}

export function deriveSpacingScale(spacingObj, opts = {}) {
  const sp = spacingObj && typeof spacingObj === 'object' ? spacingObj : {};
  const base = typeof sp.base === 'number' && Number.isFinite(sp.base) && sp.base > 0 ? sp.base : 4;
  const rawScale = Array.isArray(sp.scale)
    ? sp.scale.filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)
    : [];
  const entries = [];
  const usedKeys = new Set(Array.isArray(opts.reservedKeys) ? opts.reservedKeys : []);
  for (const n of rawScale) {
    const ratio = n / base;
    let key = Number.isInteger(ratio) ? String(ratio) : `${String(n).replace('.', '_')}px`;
    if (usedKeys.has(key)) key = `${n}px`;
    usedKeys.add(key);
    entries.push([key, `${n}px`]);
  }
  return { base, entries };
}

export function extractRadiusEntries(radiusObj) {
  const entries = [];
  if (radiusObj && typeof radiusObj === 'object' && !Array.isArray(radiusObj)) {
    for (const [k, v] of Object.entries(radiusObj)) {
      const key = toKebab(k);
      if (key && v !== undefined && v !== null && String(v).trim() !== '') {
        entries.push([key, formatPx(v)]);
      }
    }
  }
  return entries;
}
