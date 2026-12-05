// Vismith - zero-dependency DESIGN.md parser & exporter (compatible with VoltAgent/awesome-design-md & Google Stitch 9-section spec).
import { parseColor, contrastRatio } from './colors.mjs';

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

function extractColorEntries(lines) {
  const out = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    // Bullet format: - **Name** (`#hex` / `rgba(...)`): desc
    const bm = /^[-*]\s+\*\*([^*]+)\*\*[^#r]*(#[0-9a-fA-F]{6}|rgba?\([^)]+\))(.*)$/i.exec(line);
    if (bm) {
      out.push({ name: bm[1].trim(), value: bm[2].trim(), desc: bm[3].replace(/^[\s)`/:—–-]+/, '').trim() });
      continue;
    }
    // Table format: | `--token` | `#hex` | ... |
    const tm = /^\|\s*`?([^|`]+?)`?\s*\|\s*`?(#[0-9a-fA-F]{6}|rgba?\([^)]+\))`?\s*\|(.*)$/i.exec(line);
    if (tm) {
      out.push({ name: tm[1].trim(), value: tm[2].trim(), desc: tm[3].replace(/\|/g, ' ').trim() });
    }
  }
  return out;
}

export function parseDesignMd(mdText) {
  const sections = splitSections(mdText);
  const result = {
    title: '',
    category: '',
    direction: '',
    colors: {},
    typography: { body: '', display: '', scale: [] },
    radius: {},
    shadow: {},
    do_not: [],
    invariants: [],
    constraints: []
  };

  let curH2 = '';
  const colorBuckets = { surfaces: [], text: [], primary: [], accent: [], border: [], status: [] };

  for (const sec of sections) {
    if (sec.level === 1 && !result.title) {
      result.title = sec.heading;
      for (const l of sec.lines) {
        const cm = /^>\s*Category\s*:\s*(.+)$/i.exec(l.trim());
        if (cm) result.category = cm[1].trim();
      }
      continue;
    }
    if (sec.level === 2) curH2 = sec.heading.toLowerCase();

    // 1. Visual Theme & Atmosphere
    if (/visual theme|atmosphere|overview|philosophy/.test(curH2) && sec.level === 2) {
      const paras = sec.lines.map((l) => l.trim()).filter((l) => l && !l.startsWith('**') && !l.startsWith('-'));
      if (paras.length) result.direction = paras[0].slice(0, 220);
    }

    // 2. Color Palette & Roles
    if (/color palette|colors|palette/.test(curH2)) {
      const sub = sec.heading.toLowerCase();
      const entries = extractColorEntries(sec.lines);
      for (const e of entries) {
        const hay = (sub + ' ' + e.name + ' ' + e.desc).toLowerCase();
        if (/border|divider|line|ring/.test(sub) || (/border|divider/.test(e.name.toLowerCase()) && !/surface|background/.test(e.name.toLowerCase()))) {
          colorBuckets.border.push(e);
        } else if (/status|semantic|error|success|warning|danger/.test(sub) || /\b(error|danger|crimson|success|warning|emerald)\b/.test(e.name.toLowerCase())) {
          colorBuckets.status.push(e);
        } else if (/surface|background/.test(sub) && !/light mode/.test(sub)) {
          colorBuckets.surfaces.push(e);
        } else if (/text|neutral|ink|content/.test(sub) && !/light mode/.test(sub)) {
          colorBuckets.text.push(e);
        } else if (/primary|brand/.test(sub) || /primary|brand/.test(hay)) {
          colorBuckets.primary.push(e);
        } else if (/accent|secondary/.test(sub)) {
          colorBuckets.accent.push(e);
        } else if (!/light mode|overlay/.test(sub)) {
          colorBuckets.accent.push(e);
        }
      }
    }

    // 3. Typography Rules
    if (/typography|font/.test(curH2)) {
      for (const raw of sec.lines) {
        const l = raw.trim();
        const fm = /^[-*]\s+\*\*([^*]+)\*\*\s*:\s*`([^`]+)`/i.exec(l);
        if (fm) {
          const role = fm[1].toLowerCase();
          const font = fm[2].split(',')[0].replace(/['"]/g, '').trim();
          if (/headline|display|heading/.test(role) && !result.typography.display) result.typography.display = font;
          else if (/body|primary|ui|sans/.test(role) && !result.typography.body) result.typography.body = font;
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

    // 4/5/6. Component / Layout / Elevation -> radius & shadow
    if (/component|layout|depth|elevation/.test(curH2)) {
      for (const raw of sec.lines) {
        const l = raw.trim();
        const rm = /radius[^0-9]*(\d{1,2})px/i.exec(l);
        if (rm) {
          const v = parseInt(rm[1], 10);
          if (v >= 0 && v <= 32) {
            if (result.radius.sm === undefined) result.radius.sm = v;
            else if (result.radius.md === undefined && v !== result.radius.sm) result.radius.md = v;
            else if (result.radius.lg === undefined && v !== result.radius.sm && v !== result.radius.md) result.radius.lg = v;
          }
        }
        const shm = /shadow[^`]*`([^`]*\d+px[^`]*)`/i.exec(l);
        if (shm && !result.shadow.card) result.shadow.card = shm[1].trim();
      }
    }

    // 7. Do's and Don'ts
    if (/do'?s?\s*(and|&|\/)\s*don'?ts?|guardrail|anti-pattern/.test(curH2)) {
      const isDontSub = /don'?t|avoid|never/i.test(sec.heading);
      for (const raw of sec.lines) {
        const bm = /^[-*]\s+(.+)$/.exec(raw.trim());
        if (!bm) continue;
        const txt = bm[1].replace(/\*\*/g, '').trim().slice(0, 140);
        if (isDontSub || /^(don'?t|never|avoid|do not|禁|不要)/i.test(txt)) {
          if (result.do_not.length < 6) result.do_not.push(txt);
        } else if (result.invariants.length < 5) {
          result.invariants.push(txt);
        }
      }
    }
  }

  // Normalize color roles
  const hexOnly = (arr) => arr.filter((x) => /^#[0-9a-fA-F]{6}$/.test(x.value));
  const surfs = hexOnly(colorBuckets.surfaces);
  if (surfs.length) {
    result.colors.surface_page = surfs[0].value.toUpperCase();
    result.colors.surface = (surfs[1] || surfs[0]).value.toUpperCase();
    if (surfs[2]) result.colors.surface_raised = surfs[2].value.toUpperCase();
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
    result.colors.text_on_primary = pickOnColor(result.colors.primary);
  }
  const pickAccent = accs.find((x) => x.value.toUpperCase() !== result.colors.primary) || prims[1] || pickPrimary;
  if (pickAccent) {
    result.colors.accent = pickAccent.value.toUpperCase();
    result.colors.text_on_accent = pickOnColor(result.colors.accent);
  }
  if (colorBuckets.border.length) {
    result.colors.border = colorBuckets.border[0].value;
  }
  for (const st of hexOnly(colorBuckets.status)) {
    const k = (st.name + ' ' + st.desc).toLowerCase();
    if (/success|green|emerald|progress/.test(k) && !result.colors.success) result.colors.success = st.value.toUpperCase();
    else if (/warn|amber|yellow/.test(k) && !result.colors.warning) result.colors.warning = st.value.toUpperCase();
    else if (/error|danger|crimson|red|destructive/.test(k) && !result.colors.danger) result.colors.danger = st.value.toUpperCase();
  }

  if (result.typography.scale.length) {
    result.typography.scale = [...new Set(result.typography.scale)].sort((a, b) => a - b);
  }
  if (!result.typography.display && result.typography.body) result.typography.display = result.typography.body;
  const rVals = Object.values(result.radius).sort((a, b) => a - b);
  if (rVals.length) {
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

  const lines = [
    `# Design System — ${title}`,
    '',
    `> Category: ${meta.product_type || 'web-app'}`,
    meta.audience ? `> Audience: ${meta.audience}` : '',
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
    c.accent ? `- **Accent** (\`${c.accent}\`): Active focus, selection, and key data signal.` : '',
    '### Neutrals & Text',
    ...(Array.isArray(c.neutrals) ? c.neutrals.map((hex, i) => `- **Ink Level ${i + 1}** (\`${hex}\`): ${['Primary heading & key data', 'Standard body copy', 'Secondary labels & metadata', 'Muted captions'][i] || 'Neutral ink'}.`) : []),
    c.border ? '### Border & Divider' : '',
    c.border ? `- **Standard Border** (\`${c.border}\`): Hairline structural divider.` : '',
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
    ...(Array.isArray(contract.invariants) && contract.invariants.length ? contract.invariants.map((x) => `- ${x}`) : ['- Keep all text contrast >= 4.5:1 (WCAG) and maintain visible keyboard focus rings.']),
    "### Don't",
    ...(contract.style && Array.isArray(contract.style.do_not) && contract.style.do_not.length ? contract.style.do_not.map((x) => `- ${x}`) : ['- Do not bypass contract tokens with ad-hoc hard-coded colors.']),
    '',
    '---',
    '*Exported by Vismith `contract.mjs export-md` from `.vismith/contract.json`.*'
  ];
  return lines.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n').trim() + '\n';
}
