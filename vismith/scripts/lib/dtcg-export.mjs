// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Vismith - Zero-dependency W3C Design Tokens Community Group (DTCG) exporter (v0.5 #6).
// Compiles .vismith/contract.json + optional surfaces.json v2 object into a W3C DTCG JSON document.
import {
  DEFAULT_BODY_FONT,
  toKebab,
  flattenColors,
  isDarkColor,
  deriveSpacingScale,
  extractRadiusEntries
} from './token-utils.mjs';

export const DTCG_SCHEMA = 'https://design-tokens.org/schema.json';
export const TOKEN_EXPORT_FORMATS = ['dtcg'];

function extractPaletteId(contract) {
  const note = contract && contract.provenance && typeof contract.provenance.note === 'string'
    ? contract.provenance.note
    : '';
  const m = /\bpalette\s+([a-z0-9-]+)/i.exec(note);
  return m ? m[1] : '';
}

function collectSurfaceShadowTokens(surface, cardShadowNone) {
  const entries = [];
  if (!surface || !surface.css_tokens || typeof surface.css_tokens !== 'object') return entries;

  const boxShadowVars = new Set();
  if (surface.state_css && typeof surface.state_css === 'object') {
    const re = /box-shadow\s*:\s*var\(\s*(--[A-Za-z0-9_-]+)/gi;
    for (const decl of Object.values(surface.state_css)) {
      if (typeof decl !== 'string') continue;
      let m;
      while ((m = re.exec(decl)) !== null) {
        boxShadowVars.add(m[1]);
      }
    }
  }

  for (const [k, v] of Object.entries(surface.css_tokens)) {
    if (typeof v !== 'string' || !v.trim()) continue;
    const isShadowVar = /shadow/i.test(k) || boxShadowVars.has(k) || /^inset\s+/i.test(v.trim());
    if (!isShadowVar) continue;
    let val = v.trim();
    if (surface.id === 'clean-layered' && cardShadowNone && (k === '--surface-shadow' || k === '--surface-shadow-hover')) {
      val = 'none';
    }
    const tokenKey = toKebab(k.replace(/^--/, ''));
    if (tokenKey) entries.push([tokenKey, val]);
  }
  return entries;
}

export function exportContractDtcg(contract, opts = {}) {
  if (!contract || typeof contract !== 'object' || Array.isArray(contract)) {
    throw new Error('Contract must be a valid JSON object');
  }
  const surface = opts && opts.surface && typeof opts.surface === 'object' ? opts.surface : null;
  const tokens = (contract.tokens && typeof contract.tokens === 'object') ? contract.tokens : {};

  // Colors
  const colorsList = flattenColors(tokens.colors);
  const colorMap = new Map(colorsList);
  const colorGroup = {};
  for (const [k, v] of colorsList) {
    colorGroup[k] = { $type: 'color', $value: v };
  }

  // Metadata description
  const productType = (contract.meta && typeof contract.meta.product_type === 'string' && contract.meta.product_type.trim()) || 'generic';
  const surfaceId = (surface && surface.id) || (contract.style && typeof contract.style.surface === 'string' && contract.style.surface.trim()) || 'default';
  const paletteId = extractPaletteId(contract);
  const pageColor = colorMap.get('surface-page') || colorMap.get('surface') || colorMap.get('background') || '';
  const mode = isDarkColor(pageColor) ? 'dark' : 'light';
  const metaParts = [`product: ${productType}`, `surface: ${surfaceId}`];
  if (paletteId) metaParts.push(`palette: ${paletteId}`);
  metaParts.push(`mode: ${mode}`);
  const description = `Vismith W3C DTCG design tokens (${metaParts.join(', ')})`;

  // Typography
  const ty = (tokens.typography && typeof tokens.typography === 'object') ? tokens.typography : {};
  const bodyFont = (typeof ty.body === 'string' && ty.body.trim()) || DEFAULT_BODY_FONT;
  const displayFont = (typeof ty.display === 'string' && ty.display.trim()) || bodyFont;
  const monoFont = typeof ty.mono === 'string' && ty.mono.trim() ? ty.mono.trim() : '';

  const fontFamily = {
    display: { $type: 'fontFamily', $value: displayFont },
    body: { $type: 'fontFamily', $value: bodyFont }
  };
  if (monoFont) {
    fontFamily.mono = { $type: 'fontFamily', $value: monoFont };
  }

  const fontSize = {};
  const typeScale = Array.isArray(ty.scale)
    ? ty.scale.filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)
    : [];
  typeScale.forEach((px, i) => {
    fontSize[`scale-${i + 1}`] = { $type: 'dimension', $value: `${px}px` };
  });

  // Dimension: spacing & radius
  const { base: spaceBase, entries: spaceEntries } = deriveSpacingScale(tokens.spacing, { reservedKeys: ['base'] });
  const spacing = {
    base: { $type: 'dimension', $value: `${spaceBase}px` }
  };
  for (const [key, val] of spaceEntries) {
    spacing[key] = { $type: 'dimension', $value: val };
  }

  const radius = {};
  for (const [key, val] of extractRadiusEntries(tokens.radius)) {
    radius[key] = { $type: 'dimension', $value: val };
  }

  // Shadow: contract tokens.shadow + optional surface.css_tokens shadows
  const shadow = {};
  let cardShadowNone = false;
  if (typeof tokens.shadow === 'string' && tokens.shadow.trim()) {
    const val = tokens.shadow.trim();
    shadow.default = { $type: 'shadow', $value: val };
    cardShadowNone = val.toLowerCase() === 'none';
  } else if (tokens.shadow && typeof tokens.shadow === 'object' && !Array.isArray(tokens.shadow)) {
    cardShadowNone = String(tokens.shadow.card || '').trim().toLowerCase() === 'none';
    for (const [k, v] of Object.entries(tokens.shadow)) {
      const key = toKebab(k);
      if (key && typeof v === 'string' && v.trim()) {
        shadow[key] = { $type: 'shadow', $value: v.trim() };
      }
    }
  }

  for (const [k, v] of collectSurfaceShadowTokens(surface, cardShadowNone)) {
    if (!(k in shadow)) {
      shadow[k] = { $type: 'shadow', $value: v };
    }
  }

  return {
    $schema: DTCG_SCHEMA,
    $description: description,
    color: colorGroup,
    typography: {
      fontFamily,
      fontSize
    },
    dimension: {
      spacing,
      radius
    },
    shadow
  };
}

export function formatContractDtcg(contract, opts = {}) {
  return JSON.stringify(exportContractDtcg(contract, opts), null, 2) + '\n';
}
