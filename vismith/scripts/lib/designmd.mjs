// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Vismith - zero-dependency DESIGN.md parser & exporter (compatible with VoltAgent/awesome-design-md & Google Stitch 9-section spec).
import { parseColor, contrastRatio } from './colors.mjs';

const VALID_INVARIANT_TYPES = new Set(['functional', 'behavior', 'visual']);
const VALID_PRODUCT_TYPES = new Set([
  'saas-dashboard',
  'admin-console',
  'marketing-site',
  'consumer-app',
  'creative',
  'data-intensive'
]);

function inferProductType(category) {
  const raw = String(category || '').trim().toLowerCase();
  if (!raw) return 'saas-dashboard';
  if (VALID_PRODUCT_TYPES.has(raw)) return raw;
  if (/\b(admin|console|internal|ops|backoffice|cms)\b/.test(raw)) return 'admin-console';
  if (/\b(marketing|landing|brand|agency|ecommerce|e-commerce|store|shop|blog|editorial|news|media)\b/.test(raw)) return 'marketing-site';
  if (/\b(consumer|social|mobile|lifestyle|entertainment|music|travel|food|health|fitness|fintech)\b/.test(raw)) return 'consumer-app';
  if (/\b(creative|design|portfolio|art|studio|photography|showcase|gallery)\b/.test(raw)) return 'creative';
  if (/\b(data|analytics|bi|monitoring|observability|telemetry|trading|financial|devtool|developer|ide|terminal|ai)\b/.test(raw)) return 'data-intensive';
  if (/\b(saas|dashboard|productivity|workspace|b2b|enterprise|crm|project)\b/.test(raw)) return 'saas-dashboard';
  return 'saas-dashboard';
}

export function formatInvariant(inv) {
  if (typeof inv === 'string') return inv.trim();
  if (inv && typeof inv === 'object') {
    const id = inv.id ? String(inv.id).trim() : '';
    const type = inv.type ? String(inv.type).trim() : 'visual';
    const desc = inv.description !== undefined ? String(inv.description).trim() : '';
    if (id && desc) return `[${id}|${type}] ${desc}`;
    if (desc) return desc;
    if (id) return `[${id}|${type}]`;
  }
  return String(inv ?? '').trim();
}

export function parseInvariant(text, index = 0) {
  const clean = String(text || '').trim();
  const m = /^\[([^|\]]+)\|([^\]]+)\]\s*(.+)$/.exec(clean);
  if (m) {
    const rawType = m[2].trim().toLowerCase();
    return {
      id: m[1].trim(),
      type: VALID_INVARIANT_TYPES.has(rawType) ? rawType : 'visual',
      description: m[3].trim()
    };
  }
  return {
    id: `INV-${String(index + 1).padStart(2, '0')}`,
    type: 'visual',
    description: clean
  };
}

function splitSections(md) {
  const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
  const sections = [];
  let cur = { heading: '', level: 0, lines: [] };
  for (const line of lines) {
    const m = /^(#{1,3})\s+(.+?)\s*$/.exec(line);
    if (m) {
      sections.push(cur);
      cur = { heading: m[2].trim(), level: m[1].length, lines: [] };
    } else {
      cur.lines.push(line);
    }
  }
  sections.push(cur);
  return sections;
}

function pickOnColor(bgHex) {
  const bg = parseColor(bgHex);
  if (!bg) return '#FFFFFF';
  const cW = contrastRatio(parseColor('#FFFFFF'), bg);
  const cB = contrastRatio(parseColor('#0A0A0A'), bg);
  return cW >= cB ? '#FFFFFF' : '#0A0A0A';
}

function isLightHex(hex) {
  const c = parseColor(hex);
  if (!c) return true;
  return (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) > 128;
}

const COLOR_TOKEN_RE = /(#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\(\s*[^)]+\))/i;

function normalizeColorToken(tok) {
  const s = String(tok || '').trim();
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  }
  return s;
}

function extractColorEntries(lines) {
  const out = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    // Bullet with bold name: - **Name** ... `#hex` or - **Name:** `#hex`
    const bm = /^[-*]\s+\*\*([^*]+?)\*\*\s*(.*)$/.exec(line);
    if (bm) {
      const name = bm[1].replace(/[:：]\s*$/, '').trim();
      const rest = bm[2];
      const cm = COLOR_TOKEN_RE.exec(rest);
      if (cm) {
        const after = rest.slice(cm.index + cm[0].length).replace(/^[\s)`/:—–-]+/, '').trim();
        const before = rest.slice(0, cm.index).replace(/^[\s(:—–-]+|[\s(`:—–-]+$/g, '').trim();
        out.push({ name, value: normalizeColorToken(cm[1]), desc: after || before });
        continue;
      }
    }
    // Plain bullet without bold: - Name: `#hex` ...
    const pm = /^[-*]\s+`?([^:`#*]+?)`?\s*[:—–-]\s*(.*)$/.exec(line);
    if (pm) {
      const rest = pm[2];
      const cm = COLOR_TOKEN_RE.exec(rest);
      if (cm) {
        const after = rest.slice(cm.index + cm[0].length).replace(/^[\s)`/:—–-]+/, '').trim();
        const before = rest.slice(0, cm.index).replace(/^[\s(:—–-]+|[\s(`:—–-]+$/g, '').trim();
        out.push({ name: pm[1].trim(), value: normalizeColorToken(cm[1]), desc: after || before });
        continue;
      }
    }
    // Table format: | Role | `--token` | `#hex` | Usage |
    if (line.startsWith('|')) {
      const cells = line.split('|').map((c) => c.trim());
      if (cells[0] === '') cells.shift();
      if (cells.length && cells[cells.length - 1] === '') cells.pop();
      const colIdx = cells.findIndex((c) => COLOR_TOKEN_RE.test(c));
      if (colIdx > 0) {
        const cm = COLOR_TOKEN_RE.exec(cells[colIdx]);
        const name = cells.slice(0, colIdx).map((c) => c.replace(/[`*]/g, '').trim()).filter((c) => c && !/^-+$/.test(c)).join(' ');
        const desc = cells.slice(colIdx + 1).map((c) => c.replace(/[`*]/g, '').trim()).filter(Boolean).join(' ');
        if (cm && name) {
          out.push({ name, value: normalizeColorToken(cm[1]), desc });
        }
      }
    }
  }
  return out;
}

function bucketColorEntry(sub, isFlatColorSec, e, buckets) {
  const nameL = e.name.toLowerCase();
  const subHasSurface = /surface|background|canvas/.test(sub);
  const subHasBorder = /border|divider|line|ring|outline/.test(sub);
  const subHasOverlay = /overlay|scrim|backdrop/.test(sub);
  const subHasStatus = /status|semantic|error|success|warning|danger|feedback|alert/.test(sub);
  const subHasText = /text|neutral|ink|content/.test(sub);
  const subHasPrimary = /primary|brand/.test(sub);
  const subHasAccent = /accent|secondary/.test(sub);

  const isBorderName = /border|divider|outline|hairline|stroke|ring|separator/.test(nameL);
  const isSurfaceName = /surface|background|canvas|card|panel|elevated|raised|base|page/.test(nameL);
  const isOverlayName = /\b(overlay|scrim|backdrop|dim|mask)\b/.test(nameL) && !/\b(surface|canvas|page|card|panel)\b/.test(nameL);
  const isStatusName = /\b(error|danger|crimson|success|warning|emerald|destructive)\b/.test(nameL);

  if (subHasSurface && (subHasBorder || subHasOverlay)) {
    if (/light mode/.test(sub)) return;
    if (isBorderName && !isSurfaceName) buckets.border.push(e);
    else if (!isOverlayName) buckets.surfaces.push(e);
    return;
  }
  if (subHasBorder) {
    buckets.border.push(e);
    return;
  }
  if (subHasStatus) {
    buckets.status.push(e);
    return;
  }
  if (subHasSurface) {
    if (/light mode/.test(sub)) return;
    if (isBorderName && !isSurfaceName) buckets.border.push(e);
    else if (!isOverlayName) buckets.surfaces.push(e);
    return;
  }
  if (subHasText) {
    if (/light mode/.test(sub)) return;
    if (isBorderName && !/text|ink/.test(nameL)) buckets.border.push(e);
    else buckets.text.push(e);
    return;
  }
  if (subHasPrimary && subHasAccent) {
    if (isStatusName) buckets.status.push(e);
    else if (/accent|secondary/.test(nameL) && !/primary|brand/.test(nameL)) buckets.accent.push(e);
    else buckets.primary.push(e);
    return;
  }
  if (subHasPrimary) {
    if (isStatusName) buckets.status.push(e);
    else buckets.primary.push(e);
    return;
  }
  if (subHasAccent) {
    if (isStatusName) buckets.status.push(e);
    else buckets.accent.push(e);
    return;
  }
  if (isFlatColorSec) {
    if (isBorderName && !isSurfaceName) buckets.border.push(e);
    else if (isStatusName) buckets.status.push(e);
    else if (isOverlayName) return;
    else if (isSurfaceName) buckets.surfaces.push(e);
    else if (/text|ink|foreground|heading|body|muted|neutral/.test(nameL)) buckets.text.push(e);
    else if (/primary|brand/.test(nameL)) buckets.primary.push(e);
    else buckets.accent.push(e);
    return;
  }
  if (!/light mode|overlay/.test(sub)) {
    if (isBorderName && !isSurfaceName) buckets.border.push(e);
    else if (isStatusName) buckets.status.push(e);
    else if (/primary|brand/.test(nameL)) buckets.primary.push(e);
    else buckets.accent.push(e);
  }
}

function extractFontName(rawVal) {
  const backtick = /`([^`]+)`/.exec(rawVal);
  if (backtick) return backtick[1].split(',')[0].replace(/['"]/g, '').trim();
  return rawVal
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+[—–-]\s+.*$/, '')
    .split(';')[0]
    .split(',')[0]
    .replace(/['"`]/g, '')
    .trim();
}

export function parseDesignMd(mdText) {
  const sections = splitSections(mdText);
  const result = {
    title: '',
    category: '',
    product_type: 'saas-dashboard',
    audience: '',
    surface: '',
    direction: '',
    colors: {},
    typography: { body: '', display: '', scale: [] },
    spacing: {},
    radius: {},
    shadow: {},
    do_not: [],
    invariants: [],
    constraints: []
  };

  let curH2 = '';
  const colorBuckets = { surfaces: [], text: [], primary: [], accent: [], border: [], status: [] };
  const explicitRadius = {};
  const unnamedRadii = [];

  for (const sec of sections) {
    if (sec.level === 1 && !result.title) {
      result.title = sec.heading;
      for (const l of sec.lines) {
        const trimmed = l.trim();
        const cm = /^>\s*Category\s*:\s*(.+)$/i.exec(trimmed);
        if (cm) {
          result.category = cm[1].trim();
          result.product_type = inferProductType(result.category);
        }
        const am = /^>\s*Audience\s*:\s*(.+)$/i.exec(trimmed);
        if (am) result.audience = am[1].trim();
        const sm = /^>\s*Surface(?:\s+Grammar)?\s*:\s*`?([^`\s]+)`?/i.exec(trimmed);
        if (sm) result.surface = sm[1].trim();
      }
      continue;
    }
    if (sec.level === 2) curH2 = sec.heading.toLowerCase();

    // 1. Visual Theme & Atmosphere
    if (/visual theme|atmosphere|overview|philosophy/.test(curH2) && sec.level === 2) {
      const paras = sec.lines.map((l) => l.trim()).filter((l) => l && !l.startsWith('**') && !l.startsWith('-'));
      if (paras.length) result.direction = paras[0].slice(0, 220);
      for (const l of sec.lines) {
        const sg = /^[-*]\s+\*\*Surface(?:\s+Grammar)?(?:[:：]\*\*|\*\*\s*[:：])\s*`?([a-z0-9-]+)`?/i.exec(l.trim());
        if (sg && !result.surface) result.surface = sg[1].trim();
      }
    }

    // 2. Color Palette & Roles (also supports singular "## 2. Color")
    if (/\bcolors?\b|\bpalette\b/i.test(curH2)) {
      const sub = sec.heading.toLowerCase();
      const isFlatColorSec = sec.level === 2;
      const entries = extractColorEntries(sec.lines);
      for (const e of entries) {
        bucketColorEntry(sub, isFlatColorSec, e, colorBuckets);
      }
    }

    // 3. Typography Rules
    if (/typography|font/.test(curH2)) {
      for (const raw of sec.lines) {
        const l = raw.trim();
        const fm = /^(?:[-*]\s+)?\*\*([^*]+?)(?:[:：]\*\*|\*\*\s*[:：])\s*(.+)$/.exec(l);
        if (fm) {
          const role = fm[1].toLowerCase().trim();
          if (!/\b(?:scale|size|weight|line[\s-]?height|tracking|leading|mono|code)\b/.test(role)) {
            const font = extractFontName(fm[2]);
            if (font) {
              if (/headline|display|heading|title/.test(role) && !result.typography.display) result.typography.display = font;
              else if (/body|primary|ui|sans|base|text/.test(role) && !result.typography.body) result.typography.body = font;
            }
          }
        }
        // Explicit Scale line: - **Scale (px)**: 12, 14, 16, 20, 24, 32
        const scl = /^(?:[-*]\s+)?(?:\*\*)?Scale(?:\s*\(px\))?(?:[:：]\*\*|\*\*\s*[:：]|[:：])\s*(.+)$/i.exec(l);
        if (scl) {
          for (const numMatch of scl[1].matchAll(/\b(\d{1,3})(?:px)?\b/gi)) {
            const px = parseInt(numMatch[1], 10);
            if (px >= 8 && px <= 144) result.typography.scale.push(px);
          }
        }
        // Hierarchy table px sizes
        if (l.startsWith('|')) {
          const sm = /\|\s*(\d{2})(?:\.\d+)?px\b/i.exec(l);
          if (sm) {
            const px = parseInt(sm[1], 10);
            if (px >= 11 && px <= 72) result.typography.scale.push(px);
          }
        }
      }
    }

    // 4/5/6. Component / Layout / Elevation -> spacing, radius & shadow
    if (/component|layout|depth|elevation|spacing/.test(curH2)) {
      for (const raw of sec.lines) {
        const l = raw.trim();
        const spm = /spacing\s+base(?:[:：]\*\*|\*\*\s*[:：]|[:：])\s*(\d{1,2})px(?:\s*\(scale\s*:\s*([^)]+)\))?/i.exec(l);
        if (spm) {
          result.spacing.base = parseInt(spm[1], 10);
          if (spm[2]) {
            const sScale = [...spm[2].matchAll(/\b(\d{1,3})\b/g)].map((m) => parseInt(m[1], 10)).filter((n) => n > 0);
            if (sScale.length) result.spacing.scale = [...new Set(sScale)].sort((a, b) => a - b);
          }
        }
        if (/radius/i.test(l)) {
          const noShadow = l.replace(/shadow[^`]*`[^`]*`/gi, '');
          let matchedKeyed = false;
          for (const km of noShadow.matchAll(/\b(sm|md|lg|xl|full)\s*[:=]\s*(\d{1,3})px\b/gi)) {
            explicitRadius[km[1].toLowerCase()] = parseInt(km[2], 10);
            matchedKeyed = true;
          }
          if (!matchedKeyed) {
            for (const rm of noShadow.matchAll(/radius[^0-9\n]*?(\d{1,2})px/gi)) {
              const v = parseInt(rm[1], 10);
              if (v >= 0 && v <= 64 && !unnamedRadii.includes(v)) unnamedRadii.push(v);
            }
          }
        }
        const shm = /shadow[^`]*`([^`]*\d+px[^`]*)`/i.exec(l);
        if (shm && !result.shadow.card) result.shadow.card = shm[1].trim();
      }
    }

    // 5/7. Do's and Don'ts
    if (/do'?s?\s*(and|&|\/)\s*don'?ts?|guardrail|anti-pattern/.test(curH2)) {
      const isDontSub = sec.level === 3 && /don'?t|avoid|never/i.test(sec.heading);
      const isDoSub = sec.level === 3 && !isDontSub;
      for (const raw of sec.lines) {
        const bm = /^[-*]\s+(.+)$/.exec(raw.trim());
        if (!bm) continue;
        const txt = bm[1].replace(/\*\*/g, '').trim().slice(0, 200);
        const hasInvPrefix = /^\[[^|\]]+\|[^\]]+\]\s*/.test(txt);
        if (hasInvPrefix) {
          result.invariants.push(parseInvariant(txt, result.invariants.length));
        } else if (isDontSub || (!isDoSub && /^(don'?t|never|avoid|do not|禁|不要)/i.test(txt))) {
          if (result.do_not.length < 12) result.do_not.push(txt);
        } else if (result.invariants.length < 20) {
          result.invariants.push(parseInvariant(txt, result.invariants.length));
        }
      }
    }
  }

  // Normalize color roles
  const hexOnly = (arr) => arr.filter((x) => /^#[0-9a-fA-F]{6}$/.test(x.value));
  const surfs = hexOnly(colorBuckets.surfaces);
  if (surfs.length) {
    const pageIdx = surfs.findIndex((x) => /page|canvas|backdrop|root|base/i.test(x.name));
    const pageSurf = pageIdx >= 0 ? surfs[pageIdx] : surfs[0];
    const restSurfs = surfs.filter((_, i) => i !== (pageIdx >= 0 ? pageIdx : 0));
    result.colors.surface_page = pageSurf.value.toUpperCase();
    result.colors.surface = (restSurfs[0] || pageSurf).value.toUpperCase();
    if (restSurfs[1]) result.colors.surface_raised = restSurfs[1].value.toUpperCase();
  }
  const surfaceHex = result.colors.surface || result.colors.surface_page || '#FFFFFF';
  const pageLight = isLightHex(surfaceHex);

  const texts = hexOnly(colorBuckets.text);
  const readableTexts = [];
  for (const t of texts) {
    const h = t.value.toUpperCase();
    const c = parseColor(h), s = parseColor(surfaceHex);
    if (c && s && contrastRatio(c, s) >= 4.5 && !readableTexts.includes(h)) readableTexts.push(h);
  }
  if (!readableTexts.length) {
    readableTexts.push(pageLight ? '#171717' : '#F4F5F7', pageLight ? '#4A4A4A' : '#B4BAC6');
  }
  result.colors.neutrals = readableTexts.slice(0, 4);

  const prims = hexOnly(colorBuckets.primary);
  const accs = hexOnly(colorBuckets.accent);
  // Prefer a chromatic or explicit brand CTA color over page background
  const pickPrimary = prims.find((x) => x.value.toUpperCase() !== result.colors.surface_page && !/background|page/i.test(x.name))
    || accs[0] || prims[0];
  if (pickPrimary) {
    result.colors.primary = pickPrimary.value.toUpperCase();
    const explicitOn = /text on primary\s*:\s*`?(#[0-9a-fA-F]{6})`?/i.exec(pickPrimary.desc || '');
    result.colors.text_on_primary = explicitOn ? explicitOn[1].toUpperCase() : pickOnColor(result.colors.primary);
  }
  const pickAccent = accs.find((x) => x.value.toUpperCase() !== result.colors.primary) || prims[1] || pickPrimary;
  if (pickAccent) {
    result.colors.accent = pickAccent.value.toUpperCase();
    const explicitOnAcc = /text on accent\s*:\s*`?(#[0-9a-fA-F]{6})`?/i.exec(pickAccent.desc || '');
    result.colors.text_on_accent = explicitOnAcc ? explicitOnAcc[1].toUpperCase() : pickOnColor(result.colors.accent);
  }
  if (colorBuckets.border.length) {
    result.colors.border = colorBuckets.border[0].value;
  }
  for (const st of hexOnly(colorBuckets.status)) {
    const k = (st.name + ' ' + st.desc).toLowerCase();
    if (/success|green|emerald|progress/.test(k) && !result.colors.success) result.colors.success = st.value.toUpperCase();
    else if (/warn|amber|yellow/.test(k) && !result.colors.warning) result.colors.warning = st.value.toUpperCase();
    else if (/error|danger|crimson|red|destructive/.test(k) && !result.colors.danger) result.colors.danger = st.value.toUpperCase();
    else if (/info|notice/.test(k) && !result.colors.info) result.colors.info = st.value.toUpperCase();
  }

  if (result.typography.scale.length) {
    result.typography.scale = [...new Set(result.typography.scale)].sort((a, b) => a - b);
  }
  if (!result.typography.display && result.typography.body) result.typography.display = result.typography.body;
  if (Object.keys(explicitRadius).length) {
    result.radius = explicitRadius;
  } else if (unnamedRadii.length) {
    const rVals = unnamedRadii.sort((a, b) => a - b);
    result.radius = { sm: rVals[0], md: rVals[1] ?? rVals[0], lg: rVals[2] ?? rVals[rVals.length - 1] };
  }
  return result;
}

export function exportDesignMd(contract) {
  const c = (contract.tokens && contract.tokens.colors) || {};
  const ty = (contract.tokens && contract.tokens.typography) || {};
  const sp = (contract.tokens && contract.tokens.spacing) || {};
  const rd = (contract.tokens && contract.tokens.radius) || {};
  const sh = (contract.tokens && contract.tokens.shadow) || {};
  const meta = contract.meta || {};
  const title = (contract.brand && contract.brand.references && contract.brand.references[0]) || meta.product_type || 'Project Design System';
  const hasStatus = Boolean(c.success || c.warning || c.danger || c.info);

  const lines = [
    `# Design System — ${title}`,
    '',
    `> Category: ${meta.product_type || 'saas-dashboard'}`,
    meta.audience ? `> Audience: ${meta.audience}` : '',
    contract.style && contract.style.surface ? `> Surface: ${contract.style.surface}` : '',
    '',
    '## 1. Visual Theme & Atmosphere',
    (contract.style && contract.style.direction) || 'Defined by Vismith `.vismith/contract.json`.',
    contract.style && contract.style.surface ? `- **Surface Grammar**: \`${contract.style.surface}\`` : '',
    '',
    '## 2. Color Palette & Roles',
    '### Surface & Background',
    c.surface_page ? `- **Page Canvas** (\`${c.surface_page}\`): Primary page background.` : '',
    c.surface ? `- **Card Surface** (\`${c.surface}\`): Primary container and card surface.` : '',
    c.surface_raised ? `- **Raised Surface** (\`${c.surface_raised}\`): Hover, popover, and elevated state.` : '',
    '### Primary & Accent',
    c.primary ? `- **Primary** (\`${c.primary}\`): Main CTA and brand anchor (text on primary: \`${c.text_on_primary || '#FFFFFF'}\`).` : '',
    c.accent ? `- **Accent** (\`${c.accent}\`): Active focus, selection, and key data signal${c.text_on_accent ? ` (text on accent: \`${c.text_on_accent}\`)` : ''}.` : '',
    '### Neutrals & Text',
    ...(Array.isArray(c.neutrals) ? c.neutrals.map((hex, i) => `- **Ink Level ${i + 1}** (\`${hex}\`): ${['Primary heading & key data', 'Standard body copy', 'Secondary labels & metadata', 'Muted captions'][i] || 'Neutral ink'}.`) : []),
    c.border ? '### Border & Divider' : '',
    c.border ? `- **Standard Border** (\`${c.border}\`): Hairline structural divider.` : '',
    hasStatus ? '### Status Colors' : '',
    c.success ? `- **Success** (\`${c.success}\`): Positive and completed state.` : '',
    c.warning ? `- **Warning** (\`${c.warning}\`): Caution and pending alert.` : '',
    c.danger ? `- **Danger** (\`${c.danger}\`): Destructive and error state.` : '',
    c.info ? `- **Info** (\`${c.info}\`): Informational highlight.` : '',
    '',
    '## 3. Typography Rules',
    `- **Display**: \`${ty.display || 'system-ui'}\``,
    `- **Body**: \`${ty.body || 'system-ui'}\``,
    Array.isArray(ty.scale) && ty.scale.length ? `- **Scale (px)**: ${ty.scale.join(', ')}` : '',
    '',
    '## 4. Layout & Spacing',
    `- **Spacing Base**: ${sp.base || 4}px${Array.isArray(sp.scale) && sp.scale.length ? ` (scale: ${sp.scale.join(', ')})` : ''}`,
    Object.keys(rd).length ? `- **Radius**: ${Object.entries(rd).map(([k, v]) => `${k}=${v}px`).join(', ')}` : '',
    sh.card ? `- **Elevation / Card Shadow**: \`${sh.card}\`` : '',
    '',
    "## 5. Do's and Don'ts (Invariants & Guardrails)",
    '### Do (Invariants)',
    ...(Array.isArray(contract.invariants) && contract.invariants.length ? contract.invariants.map((x) => `- ${formatInvariant(x)}`) : ['- Keep all text contrast >= 4.5:1 (WCAG) and maintain visible keyboard focus rings.']),
    "### Don't",
    ...(contract.style && Array.isArray(contract.style.do_not) && contract.style.do_not.length ? contract.style.do_not.map((x) => `- ${x}`) : ['- Do not bypass contract tokens with ad-hoc hard-coded colors.']),
    '',
    '---',
    '*Exported by Vismith `contract.mjs export-md` from `.vismith/contract.json`.*'
  ];
  return lines.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n').trim() + '\n';
}
