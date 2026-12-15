// Vismith - Zero-dependency W3C Design Tokens Community Group (DTCG) exporter (v0.5 #6).
// Compiles .vismith/contract.json + optional surfaces.json v2 object into a W3C DTCG JSON document.
import { toOklch } from './colors.mjs';

export const DTCG_SCHEMA = 'https://design-tokens.org/schema.json';
export const TOKEN_EXPORT_FORMATS = ['dtcg'];

const DEFAULT_BODY_FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';

function toKebab(key) {
  return String(key || '')
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^A-Za-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
}

function formatPx(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return `${value}px`;
  const s = String(value ?? '').trim();
  if (/^-?\d+(?:\.\d+)?$/.test(s)) return `${s}px`;
  return s;
}

function flattenColors(colorsObj) {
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

function isDarkColor(raw) {
  const o = raw ? toOklch(raw) : null;
  return !!(o && o.L < 0.4);
}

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
  const sp = (tokens.spacing && typeof tokens.spacing === 'object') ? tokens.spacing : {};
  const spaceBase = typeof sp.base === 'number' && Number.isFinite(sp.base) && sp.base > 0 ? sp.base : 4;
  const rawSpaceScale = Array.isArray(sp.scale)
    ? sp.scale.filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)
    : [];

  const spacing = {
    base: { $type: 'dimension', $value: `${spaceBase}px` }
  };
  const usedSpaceKeys = new Set(['base']);
  for (const n of rawSpaceScale) {
    const ratio = n / spaceBase;
    let key = Number.isInteger(ratio) ? String(ratio) : `${String(n).replace('.', '_')}px`;
    if (usedSpaceKeys.has(key)) key = `${n}px`;
    usedSpaceKeys.add(key);
    spacing[key] = { $type: 'dimension', $value: `${n}px` };
  }

  const radius = {};
  if (tokens.radius && typeof tokens.radius === 'object' && !Array.isArray(tokens.radius)) {
    for (const [k, v] of Object.entries(tokens.radius)) {
      const key = toKebab(k);
      if (key && v !== undefined && v !== null && String(v).trim() !== '') {
        radius[key] = { $type: 'dimension', $value: formatPx(v) };
      }
    }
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
