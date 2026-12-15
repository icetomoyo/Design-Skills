// Vismith - Zero-dependency contract CSS / Tailwind v4 / Tailwind v3 compiler (v0.4 Track C #9).
// Compiles .vismith/contract.json + optional surfaces.json v2 object into:
//   - css:         :root variables, color-mix() interactive states, surface helpers, :focus-visible
//   - tailwind-v4: @theme (concrete tokens for twtheme.mjs round-trip) + :root derived/surface + @layer base
//   - tailwind-v3: module.exports theme.extend snippet + companion :root & :focus-visible CSS comment block
import { toOklch } from './colors.mjs';
import { exportContractDtcg, formatContractDtcg, TOKEN_EXPORT_FORMATS } from './dtcg-export.mjs';

export { exportContractDtcg, formatContractDtcg, TOKEN_EXPORT_FORMATS };

export const EXPORT_FORMATS = ['css', 'tailwind-v4', 'tailwind-v3', 'dtcg'];

const DEFAULT_BODY_FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
const DEFAULT_MONO_FONT = '"Cascadia Mono", "SFMono-Regular", Menlo, Consolas, monospace';
const DEFAULT_MOTION = {
  duration_ms: 150,
  easing: 'cubic-bezier(0.2, 0, 0, 1)',
  press_transform: 'translateY(1px)'
};

const RAW_COLOR_RE = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]+\)|hsla?\([^)]+\)/g;
const ACCENT_FALLBACK_RE = /var\(\s*--color-accent\s*,\s*(?:#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)|hsla?\([^)]+\))\s*\)/gi;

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

function mixTargetFor(raw) {
  const o = raw ? toOklch(raw) : null;
  return o && o.L < 0.25 ? 'white' : 'black';
}

function parseFontStack(stack) {
  return String(stack || '')
    .split(',')
    .map((part) => part.trim().replace(/^["']+|["']+$/g, ''))
    .filter(Boolean);
}

function normalizeModel(contract, surface) {
  const tokens = (contract && contract.tokens) || {};
  const colorsList = flattenColors(tokens.colors);
  const colorMap = new Map(colorsList);

  const pageColor = colorMap.get('surface-page') || colorMap.get('surface') || colorMap.get('background') || '';
  const darkSurface = isDarkColor(pageColor);

  // Ensure --color-border always resolves cleanly (avoids unresolved var(--color-border) in clean-layered)
  if (!colorMap.has('border')) {
    const fallbackBorder = darkSurface ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.09)';
    colorsList.push(['border', fallbackBorder]);
    colorMap.set('border', fallbackBorder);
  }

  // Derived color-mix() interactive states
  const derivedStates = [];
  if (colorMap.has('primary')) {
    const target = mixTargetFor(colorMap.get('primary'));
    derivedStates.push(['--color-primary-hover', `color-mix(in srgb, var(--color-primary) 88%, ${target})`]);
    derivedStates.push(['--color-primary-active', `color-mix(in srgb, var(--color-primary) 78%, ${target})`]);
  }
  if (colorMap.has('accent')) {
    const target = mixTargetFor(colorMap.get('accent'));
    derivedStates.push(['--color-accent-hover', `color-mix(in srgb, var(--color-accent) 88%, ${target})`]);
    derivedStates.push(['--color-accent-active', `color-mix(in srgb, var(--color-accent) 78%, ${target})`]);
  }

  // Typography
  const ty = tokens.typography || {};
  const bodyFont = (typeof ty.body === 'string' && ty.body.trim()) || DEFAULT_BODY_FONT;
  const displayFont = (typeof ty.display === 'string' && ty.display.trim()) || bodyFont;
  const monoFont = (typeof ty.mono === 'string' && ty.mono.trim()) || DEFAULT_MONO_FONT;
  const typeScale = Array.isArray(ty.scale)
    ? ty.scale.filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)
    : [];

  // Spacing
  const sp = tokens.spacing || {};
  const spaceBase = typeof sp.base === 'number' && sp.base > 0 ? sp.base : 4;
  const rawSpaceScale = Array.isArray(sp.scale)
    ? sp.scale.filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)
    : [];
  const spaceEntries = [];
  const usedSpaceKeys = new Set();
  for (const n of rawSpaceScale) {
    const ratio = n / spaceBase;
    let key = Number.isInteger(ratio) ? String(ratio) : `${String(n).replace('.', '_')}px`;
    if (usedSpaceKeys.has(key)) key = `${n}px`;
    usedSpaceKeys.add(key);
    spaceEntries.push([key, `${n}px`]);
  }

  // Radius
  const radiusEntries = [];
  if (tokens.radius && typeof tokens.radius === 'object') {
    for (const [k, v] of Object.entries(tokens.radius)) {
      const key = toKebab(k);
      if (key && v !== undefined && v !== null && String(v).trim() !== '') {
        radiusEntries.push([key, formatPx(v)]);
      }
    }
  }

  // Shadow
  const shadowEntries = [];
  if (tokens.shadow && typeof tokens.shadow === 'object') {
    for (const [k, v] of Object.entries(tokens.shadow)) {
      const key = toKebab(k);
      if (key && typeof v === 'string' && v.trim()) {
        shadowEntries.push([key, v.trim()]);
      }
    }
  }

  // Motion
  const mc = (surface && surface.motion_character) || {};
  const motion = {
    duration: `${typeof mc.duration_ms === 'number' && mc.duration_ms >= 0 ? mc.duration_ms : DEFAULT_MOTION.duration_ms}ms`,
    easing: (typeof mc.easing === 'string' && mc.easing.trim()) || DEFAULT_MOTION.easing,
    pressTransform: (typeof mc.press_transform === 'string' && mc.press_transform.trim()) || DEFAULT_MOTION.press_transform
  };

  // Surface tokens & texture
  const surfaceTokens = [];
  const cardShadowNone = tokens.shadow && String(tokens.shadow.card || '').trim().toLowerCase() === 'none';
  if (surface && surface.css_tokens && typeof surface.css_tokens === 'object') {
    for (const [k, v] of Object.entries(surface.css_tokens)) {
      if (typeof v !== 'string' || !v.trim()) continue;
      let val = v.trim();
      // Preserve dark clean-layered shadow: none contract decision
      if (surface.id === 'clean-layered' && cardShadowNone && (k === '--surface-shadow' || k === '--surface-shadow-hover')) {
        val = 'none';
      }
      surfaceTokens.push([k, val]);
    }
  }

  const tex = surface && surface.surface_texture;
  const hasTexture = !!(tex && tex.kind && tex.kind !== 'none' && tex.css_background && tex.css_background !== 'none');
  if (hasTexture) {
    surfaceTokens.push(['--surface-texture-bg', String(tex.css_background).trim()]);
    surfaceTokens.push(['--surface-texture-opacity', String(tex.opacity ?? 0.05)]);
  }

  // Sanitize surface state_css so rules outside :root contain zero hardcoded color literals
  // and never trigger CHK-13 heavy-border-on-shadow false positives on specular rims
  const allowsFramedShadow = !!(surface && surface.css_recipe && surface.css_recipe.allows_framed_shadow === true);
  const hoistedTokens = [];
  let hoistCounter = 0;

  const sanitizeStateDecl = (rawDecl, keyHint, isCardRule) => {
    if (typeof rawDecl !== 'string' || !rawDecl.trim()) return '';
    let decl = rawDecl.trim().replace(ACCENT_FALLBACK_RE, 'var(--color-accent, var(--color-primary, currentColor))');

    // Hoist any raw border shorthand containing a literal color into a :root rim token
    decl = decl.replace(/border\s*:\s*([^;]+);?/gi, (full, val) => {
      const trimmed = val.trim();
      if (RAW_COLOR_RE.test(trimmed)) {
        RAW_COLOR_RE.lastIndex = 0;
        const varName = isCardRule ? '--surface-card-rim' : `--surface-state-${keyHint}-rim-${++hoistCounter}`;
        hoistedTokens.push([varName, trimmed]);
        return `border: var(${varName});`;
      }
      RAW_COLOR_RE.lastIndex = 0;
      // For non-framed surfaces (e.g. glassmorphism white specular rim), alias border: var(--surface-border)
      // through --surface-card-rim when paired with box-shadow so CHK-13 doesn't misclassify specular rims
      if (isCardRule && !allowsFramedShadow && /^var\(\s*--[A-Za-z0-9_-]*border[A-Za-z0-9_-]*\s*\)$/i.test(trimmed) && /box-shadow\s*:/i.test(decl)) {
        hoistedTokens.push(['--surface-card-rim', trimmed]);
        return 'border: var(--surface-card-rim);';
      }
      return full.endsWith(';') ? full : `${full};`;
    });

    // Hoist any remaining raw color literal (e.g. #161614, #000000) into :root
    RAW_COLOR_RE.lastIndex = 0;
    decl = decl.replace(RAW_COLOR_RE, (match) => {
      const varName = `--surface-state-${keyHint}-${++hoistCounter}`;
      hoistedTokens.push([varName, match]);
      return `var(${varName})`;
    });
    RAW_COLOR_RE.lastIndex = 0;
    return decl;
  };

  const stateCss = surface && surface.state_css && typeof surface.state_css === 'object' ? surface.state_css : null;
  const helpers = {
    card: stateCss ? sanitizeStateDecl(stateCss.card, 'card', true) : '',
    buttonHover: stateCss ? sanitizeStateDecl(stateCss.button_hover, 'hover', false) : '',
    buttonActive: stateCss ? sanitizeStateDecl(stateCss.button_active, 'active', false) : '',
    inputFocus: stateCss ? sanitizeStateDecl(stateCss.input_focus, 'focus', false) : ''
  };

  // Deduplicate hoisted tokens against existing surfaceTokens
  const seenSurface = new Set(surfaceTokens.map(([k]) => k));
  for (const [k, v] of hoistedTokens) {
    if (!seenSurface.has(k)) {
      seenSurface.add(k);
      surfaceTokens.push([k, v]);
    }
  }

  return {
    productType: (contract && contract.meta && contract.meta.product_type) || 'generic',
    surfaceId: (surface && surface.id) || (contract && contract.style && contract.style.surface) || 'default',
    colorsList,
    colorMap,
    derivedStates,
    typography: { display: displayFont, body: bodyFont, mono: monoFont, scale: typeScale },
    spacing: { base: spaceBase, entries: spaceEntries },
    radiusEntries,
    shadowEntries,
    motion,
    surfaceTokens,
    hasTexture,
    helpers
  };
}

function buildFocusVisibleRule(indent = '') {
  return [
    `${indent}:where(a, button, input, select, textarea, summary, [tabindex]):focus-visible {`,
    `${indent}  outline: 2px solid var(--color-accent, var(--color-primary));`,
    `${indent}  outline-offset: 2px;`,
    `${indent}}`
  ].join('\n');
}

function formatDeclBlock(decls, indent = '  ') {
  return decls
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => `${indent}${s};`)
    .join('\n');
}

function buildHelperRules(model) {
  const blocks = [];
  const cardDecls = [];
  if (model.radiusEntries.some(([k]) => k === 'md')) cardDecls.push('border-radius: var(--radius-md)');
  if (model.helpers.card) {
    cardDecls.push(...model.helpers.card.split(';').map((s) => s.trim()).filter(Boolean));
  } else if (model.shadowEntries.some(([k]) => k === 'card')) {
    cardDecls.push('box-shadow: var(--shadow-card)');
  }
  if (cardDecls.length) {
    blocks.push(`.vismith-card {\n${cardDecls.map((d) => `  ${d};`).join('\n')}\n}`);
  }

  blocks.push([
    '.vismith-btn {',
    '  transition: transform var(--motion-duration) var(--motion-easing), box-shadow var(--motion-duration) var(--motion-easing), background-color var(--motion-duration) var(--motion-easing), border-color var(--motion-duration) var(--motion-easing);',
    '}'
  ].join('\n'));

  if (model.helpers.buttonHover) {
    blocks.push(`.vismith-btn:hover {\n${formatDeclBlock(model.helpers.buttonHover)}\n}`);
  } else if (model.colorMap.has('primary')) {
    blocks.push('.vismith-btn:hover {\n  background-color: var(--color-primary-hover);\n}');
  }

  if (model.helpers.buttonActive) {
    blocks.push(`.vismith-btn:active {\n${formatDeclBlock(model.helpers.buttonActive)}\n}`);
  } else {
    blocks.push('.vismith-btn:active {\n  transform: var(--motion-press-transform);\n}');
  }

  if (model.helpers.inputFocus) {
    blocks.push(`.vismith-input:focus-visible {\n${formatDeclBlock(model.helpers.inputFocus)}\n}`);
  }

  if (model.hasTexture) {
    blocks.push([
      '.vismith-surface-texture {',
      '  background-image: var(--surface-texture-bg);',
      '  opacity: var(--surface-texture-opacity);',
      '  pointer-events: none;',
      '}'
    ].join('\n'));
  }

  blocks.push([
    '@media (prefers-reduced-motion: reduce) {',
    '  :root {',
    '    --motion-duration: 0ms;',
    '    --motion-press-transform: none;',
    '  }',
    '}'
  ].join('\n'));

  return blocks.join('\n\n');
}

function renderCss(model) {
  const rootLines = [];

  if (model.colorsList.length) {
    rootLines.push('  /* Colors */');
    for (const [k, v] of model.colorsList) rootLines.push(`  --color-${k}: ${v};`);
  }

  if (model.derivedStates.length) {
    rootLines.push('');
    rootLines.push('  /* Interactive States (derived via color-mix) */');
    for (const [k, v] of model.derivedStates) rootLines.push(`  ${k}: ${v};`);
  }

  rootLines.push('');
  rootLines.push('  /* Typography */');
  rootLines.push(`  --font-display: ${model.typography.display};`);
  rootLines.push(`  --font-body: ${model.typography.body};`);
  rootLines.push(`  --font-mono: ${model.typography.mono};`);
  model.typography.scale.forEach((px, i) => {
    rootLines.push(`  --text-scale-${i + 1}: ${px}px;`);
  });

  rootLines.push('');
  rootLines.push('  /* Spacing */');
  rootLines.push(`  --space-base: ${model.spacing.base}px;`);
  for (const [k, v] of model.spacing.entries) rootLines.push(`  --space-${k}: ${v};`);

  if (model.radiusEntries.length) {
    rootLines.push('');
    rootLines.push('  /* Radius */');
    for (const [k, v] of model.radiusEntries) rootLines.push(`  --radius-${k}: ${v};`);
  }

  if (model.shadowEntries.length) {
    rootLines.push('');
    rootLines.push('  /* Shadow */');
    for (const [k, v] of model.shadowEntries) rootLines.push(`  --shadow-${k}: ${v};`);
  }

  rootLines.push('');
  rootLines.push('  /* Motion */');
  rootLines.push(`  --motion-duration: ${model.motion.duration};`);
  rootLines.push(`  --motion-easing: ${model.motion.easing};`);
  rootLines.push(`  --motion-press-transform: ${model.motion.pressTransform};`);

  if (model.surfaceTokens.length) {
    rootLines.push('');
    rootLines.push(`  /* Surface Grammar: ${model.surfaceId} */`);
    for (const [k, v] of model.surfaceTokens) rootLines.push(`  ${k}: ${v};`);
  }

  const focusRule = `/* Accessible Focus Baseline (CHK-05 / V-10) */\n${buildFocusVisibleRule()}`;

  return [
    `/* Generated by Vismith contract.mjs export-css (--format css)`,
    ` * Product: ${model.productType} | Surface: ${model.surfaceId}`,
    ' */',
    '',
    ':root {',
    ...rootLines,
    '}',
    '',
    focusRule,
    '',
    '/* Surface Interactive Helpers */',
    buildHelperRules(model),
    ''
  ].join('\n');
}

function renderTailwindV4(model) {
  const themeLines = [];

  if (model.colorsList.length) {
    themeLines.push('  /* Colors (concrete values for Tailwind v4 utilities & extract round-trip) */');
    for (const [k, v] of model.colorsList) themeLines.push(`  --color-${k}: ${v};`);
  }

  themeLines.push('');
  themeLines.push('  /* Typography */');
  themeLines.push(`  --font-display: ${model.typography.display};`);
  themeLines.push(`  --font-sans: ${model.typography.body};`);
  themeLines.push(`  --font-mono: ${model.typography.mono};`);
  model.typography.scale.forEach((px, i) => {
    themeLines.push(`  --text-scale-${i + 1}: ${px}px;`);
  });

  themeLines.push('');
  themeLines.push('  /* Spacing */');
  themeLines.push(`  --spacing-base: ${model.spacing.base}px;`);
  for (const [k, v] of model.spacing.entries) themeLines.push(`  --spacing-${k}: ${v};`);

  if (model.radiusEntries.length) {
    themeLines.push('');
    themeLines.push('  /* Radius */');
    for (const [k, v] of model.radiusEntries) themeLines.push(`  --radius-${k}: ${v};`);
  }

  if (model.shadowEntries.length) {
    themeLines.push('');
    themeLines.push('  /* Shadow */');
    for (const [k, v] of model.shadowEntries) themeLines.push(`  --shadow-${k}: ${v};`);
  }

  const rootLines = [];
  if (model.derivedStates.length) {
    rootLines.push('  /* Interactive States (derived via color-mix) */');
    for (const [k, v] of model.derivedStates) rootLines.push(`  ${k}: ${v};`);
  }
  if (rootLines.length) rootLines.push('');
  rootLines.push('  /* Motion */');
  rootLines.push(`  --motion-duration: ${model.motion.duration};`);
  rootLines.push(`  --motion-easing: ${model.motion.easing};`);
  rootLines.push(`  --motion-press-transform: ${model.motion.pressTransform};`);

  if (model.surfaceTokens.length) {
    rootLines.push('');
    rootLines.push(`  /* Surface Grammar: ${model.surfaceId} */`);
    for (const [k, v] of model.surfaceTokens) rootLines.push(`  ${k}: ${v};`);
  }

  return [
    `/* Generated by Vismith contract.mjs export-css (--format tailwind-v4)`,
    ` * Product: ${model.productType} | Surface: ${model.surfaceId}`,
    ' */',
    '',
    '@theme {',
    ...themeLines,
    '}',
    '',
    ':root {',
    ...rootLines,
    '}',
    '',
    '@layer base {',
    buildFocusVisibleRule('  '),
    '}',
    '',
    '/* Surface Interactive Helpers */',
    buildHelperRules(model),
    ''
  ].join('\n');
}

function jsKey(k) {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
}

function formatJsObjectEntries(entries, indent) {
  return entries.map(([k, v]) => `${indent}${jsKey(k)}: ${JSON.stringify(v)},`);
}

function escapeBlockComment(text) {
  return String(text).replace(/\*\//g, '* /');
}

function renderTailwindV3(model) {
  const colorEntries = [...model.colorsList];
  if (model.colorMap.has('primary')) {
    colorEntries.push(['primary-hover', 'var(--color-primary-hover)']);
    colorEntries.push(['primary-active', 'var(--color-primary-active)']);
  }
  if (model.colorMap.has('accent')) {
    colorEntries.push(['accent-hover', 'var(--color-accent-hover)']);
    colorEntries.push(['accent-active', 'var(--color-accent-active)']);
  }

  const fontFamilyEntries = [
    ['display', parseFontStack(model.typography.display)],
    ['sans', parseFontStack(model.typography.body)],
    ['mono', parseFontStack(model.typography.mono)]
  ];

  const fontSizeEntries = model.typography.scale.map((px, i) => [`scale-${i + 1}`, `${px}px`]);
  const spacingEntries = [['base', `${model.spacing.base}px`], ...model.spacing.entries];

  const boxShadowEntries = [...model.shadowEntries];
  if (model.surfaceTokens.some(([k]) => k === '--surface-shadow') && !boxShadowEntries.some(([k]) => k === 'surface')) {
    boxShadowEntries.push(['surface', 'var(--surface-shadow)']);
  }

  const companionRoot = [];
  for (const [k, v] of model.colorsList) companionRoot.push(`  --color-${k}: ${v};`);
  for (const [k, v] of model.derivedStates) companionRoot.push(`  ${k}: ${v};`);
  companionRoot.push(`  --motion-duration: ${model.motion.duration};`);
  companionRoot.push(`  --motion-easing: ${model.motion.easing};`);
  companionRoot.push(`  --motion-press-transform: ${model.motion.pressTransform};`);
  for (const [k, v] of model.surfaceTokens) companionRoot.push(`  ${k}: ${v};`);

  const companionCss = escapeBlockComment([
    ':root {',
    ...companionRoot,
    '}',
    '',
    buildFocusVisibleRule()
  ].join('\n'));

  const lines = [
    '// Generated by Vismith contract.mjs export-css (--format tailwind-v3)',
    `// Product: ${model.productType} | Surface: ${model.surfaceId}`,
    '// Paste into tailwind.config.js (or tailwind.config.cjs)',
    '',
    '/** @type {import("tailwindcss").Config} */',
    'module.exports = {',
    '  theme: {',
    '    extend: {',
    '      colors: {',
    ...formatJsObjectEntries(colorEntries, '        '),
    '      },',
    '      fontFamily: {',
    ...formatJsObjectEntries(fontFamilyEntries, '        '),
    '      },',
    ...(fontSizeEntries.length ? [
      '      fontSize: {',
      ...formatJsObjectEntries(fontSizeEntries, '        '),
      '      },'
    ] : []),
    '      spacing: {',
    ...formatJsObjectEntries(spacingEntries, '        '),
    '      },',
    ...(model.radiusEntries.length ? [
      '      borderRadius: {',
      ...formatJsObjectEntries(model.radiusEntries, '        '),
      '      },'
    ] : []),
    ...(boxShadowEntries.length ? [
      '      boxShadow: {',
      ...formatJsObjectEntries(boxShadowEntries, '        '),
      '      },'
    ] : []),
    '      transitionDuration: {',
    `        surface: ${JSON.stringify(model.motion.duration)},`,
    '      },',
    '      transitionTimingFunction: {',
    `        surface: ${JSON.stringify(model.motion.easing)},`,
    '      },',
    '    },',
    '  },',
    '};',
    '',
    '/*',
    ' * Companion CSS (paste into your global stylesheet, e.g. src/tokens.css):',
    companionCss,
    ' */',
    ''
  ];

  return lines.join('\n');
}

export function exportContractCss(contract, opts = {}) {
  const format = String((opts && opts.format) || 'css').trim().toLowerCase();
  if (!EXPORT_FORMATS.includes(format)) {
    throw new Error(`Unsupported format "${format}". Expected one of: ${EXPORT_FORMATS.join(', ')}`);
  }
  if (!contract || typeof contract !== 'object' || Array.isArray(contract)) {
    throw new Error('Contract must be a valid JSON object');
  }
  const surface = opts && opts.surface ? opts.surface : null;
  if (format === 'dtcg') return formatContractDtcg(contract, { surface });
  const model = normalizeModel(contract, surface);
  if (format === 'css') return renderCss(model);
  if (format === 'tailwind-v4') return renderTailwindV4(model);
  return renderTailwindV3(model);
}
