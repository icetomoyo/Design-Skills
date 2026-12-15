// Vismith - Design Contract tool (M2, HLD 3.2). Zero-dep.
// Commands: init --dir D | validate F | extract --dir D [--out F] | show F [--section S]
import path from 'node:path';
import fs from 'node:fs/promises';
import { walkFiles, readText } from './lib/fsutil.mjs';
import { SKILL_ROOT, runMain } from './lib/cli.mjs';
import { extractTailwindTheme, extractCssTheme } from './lib/twtheme.mjs';
import { parseDesignMd, exportDesignMd, formatInvariant } from './lib/designmd.mjs';
import { exportContractCss, formatContractDtcg, EXPORT_FORMATS, TOKEN_EXPORT_FORMATS } from './lib/css-export.mjs';
import {
  getValidProductTypes,
  normalizeProductType,
  isValidProductType,
  isDenseProductType,
  evaluateSurfaceForProductType,
  rankSurfacesForProductType
} from './lib/surface-guard.mjs';

const SCHEMA_PATH = path.join(SKILL_ROOT, 'assets', 'contract.schema.json');
const TEMPLATE_PATH = path.join(SKILL_ROOT, 'assets', 'templates', 'contract.template.json');
const PALETTES_PATH = path.join(SKILL_ROOT, 'assets', 'palettes.json');
const SURFACES_PATH = path.join(SKILL_ROOT, 'assets', 'surfaces.json');
const TYPOGRAPHY_PATH = path.join(SKILL_ROOT, 'assets', 'typography.json');
const CANON_PRECEDENCE = ['invariants', 'a11y_hard', 'project_constraints', 'tokens', 'style_preferences'];

function usage() {
  return [
    'Usage:',
    '  node scripts/contract.mjs init --dir <project> [--product-type <type>] [--palette <id>] [--surface <id>] [--typography <id>] [--force]',
    '  node scripts/contract.mjs validate <contract.json> [--dir <project>]',
    '  node scripts/contract.mjs extract --dir <project> [--design-md <DESIGN.md>] [--out draft.json]',
    '  node scripts/contract.mjs export-md <contract.json> [--out DESIGN.md]',
    '  node scripts/contract.mjs export-tokens <contract.json> [--format dtcg] [--out <tokens.json>]',
    '  node scripts/contract.mjs export-css <contract.json> [--format css|tailwind-v4|tailwind-v3|dtcg] [--out <path>]',
    '  node scripts/contract.mjs show <contract.json> [--section tokens|meta|a11y|invariants]',
    '  node scripts/contract.mjs map <contract.json> [--page <path>]',
    '  node scripts/contract.mjs palettes [--tone light|dark] [--posture restrained|committed] [--intent <intent>] [--product-type <type>] [--query <kw>] [--limit <N>] [--dir <project>] [--json]',
    '  node scripts/contract.mjs palette <id>',
    '  node scripts/contract.mjs surfaces [--mood clean|tactile|spatial|playful|editorial|immersive] [--product-type <type>] [--all] [--query <kw>] [--dir <project>] [--json]',
    '  node scripts/contract.mjs surface <id> [--json]',
    '  node scripts/contract.mjs type-pairings [--product-type <type>] [--surface <id>] [--query <kw>] [--json]',
    '  node scripts/contract.mjs type-pairing <id> [--json]'
  ].join('\n');
}

async function loadPalettes() {
  const raw = JSON.parse(await fs.readFile(PALETTES_PATH, 'utf8'));
  return Array.isArray(raw.palettes) ? raw.palettes : [];
}

async function loadSurfaces() {
  const raw = JSON.parse(await fs.readFile(SURFACES_PATH, 'utf8'));
  return Array.isArray(raw.surfaces) ? raw.surfaces : [];
}

async function loadTypography() {
  const raw = JSON.parse(await fs.readFile(TYPOGRAPHY_PATH, 'utf8'));
  return Array.isArray(raw.pairings) ? raw.pairings : [];
}

async function recentBuildIds(dir, field) {
  if (!dir) return new Set();
  try {
    const raw = JSON.parse(await fs.readFile(path.join(dir, '.vismith', 'builds.json'), 'utf8'));
    const list = Array.isArray(raw.builds) ? raw.builds.slice(-3) : [];
    const used = new Set();
    for (const b of list) {
      const hasPicked = b.picked !== null && b.picked !== undefined;
      const idx = hasPicked ? b.picked : b.assigned_index;
      const c = Array.isArray(b.candidates) ? b.candidates[(idx || 0) - 1] : null;
      const val = (c && c[field]) || (hasPicked ? b['picked_' + field] : b['assigned_' + field]);
      if (val) used.add(val);
    }
    return used;
  } catch { return new Set(); }
}

// ---- mini JSON Schema validator (type/enum/required/properties/items/minItems) ----
function miniValidate(schema, data, at, errors) {
  at = at || '$';
  if (schema.type) {
    const t = Array.isArray(data) ? 'array' : typeof data;
    const okMap = { object: 'object', array: 'array', string: 'string', number: 'number', boolean: 'boolean' };
    const expect = schema.type;
    const actual = okMap[t] || t;
    const pass = expect === actual || (expect === 'number' && actual === 'number');
    if (!pass) { errors.push(at + ': expected ' + expect + ', got ' + actual); return; }
  }
  if (schema.enum && !schema.enum.includes(data)) errors.push(at + ': ' + JSON.stringify(data) + ' not in [' + schema.enum.join(', ') + ']');
  if (schema.type === 'object' || schema.properties) {
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      for (const r of schema.required || []) if (!(r in data)) errors.push(at + ': missing required "' + r + '"');
      for (const k of Object.keys(schema.properties || {})) if (k in data) miniValidate(schema.properties[k], data[k], at + '.' + k, errors);
      if (schema.additionalProperties === false) {
        const allowed = new Set(Object.keys(schema.properties || {}));
        for (const k of Object.keys(data)) if (!allowed.has(k)) errors.push(at + ': unknown key "' + k + '"');
      }
    }
  }
  if (schema.type === 'array' && Array.isArray(data)) {
    if (schema.minItems && data.length < schema.minItems) errors.push(at + ': needs >= ' + schema.minItems + ' items');
    if (schema.items) data.forEach((it, i) => miniValidate(schema.items, it, at + '[' + i + ']', errors));
  }
}

async function cmdValidate(file, projectDir) {
  const [schemaRaw, dataRaw] = await Promise.all([fs.readFile(SCHEMA_PATH, 'utf8'), fs.readFile(file, 'utf8')]);
  let data;
  try { data = JSON.parse(dataRaw); } catch (e) { console.error('JSON 解析失败: ' + e.message); process.exit(1); }
  const schema = JSON.parse(schemaRaw);
  const errors = [];
  miniValidate(schema, data, 'contract', errors);
  const prec = data && data.precedence;
  if (JSON.stringify(prec) !== JSON.stringify(CANON_PRECEDENCE)) {
    errors.push('contract.precedence 必须恰好等于 [' + CANON_PRECEDENCE.join(', ') + ']');
  }
  if (errors.length) {
    console.error('contract 无效（' + errors.length + ' 处）：');
    for (const e of errors) console.error('  - ' + e);
    process.exit(1);
  }
  // v0.4：模板把 style.direction / typography.display 留空作占位（方向由抽签步骤写回）；validate 照常通过，只给非致命提示
  const empty = [['style.direction', data.style && data.style.direction], ['tokens.typography.display', data.tokens && data.tokens.typography && data.tokens.typography.display]]
    .filter(([, v]) => v === undefined || (typeof v === 'string' && !v.trim())).map(([k]) => k);
  if (empty.length) console.error('提示：' + empty.join('、') + ' 仍为空（模板占位）——方向定下后写回，否则 checks.mjs CHK-11 会报 template-default-direction；对比度/字阶检查不受影响');
  // 过期漂移检查（可选 --dir）：检查 constraints.pages 登记的路径是否仍在项目中
  if (projectDir && data.constraints && data.constraints.pages && typeof data.constraints.pages === 'object') {
    const stale = [];
    for (const p of Object.keys(data.constraints.pages)) {
      if (/[*?]/.test(p) || p.startsWith('/')) continue; // 路由或通配符不按文件路径检查
      try { await fs.access(path.resolve(projectDir, p)); } catch { stale.push(p); }
    }
    if (stale.length) console.error('漂移警告（stale pages）：constraints.pages 中以下路径不存在于 ' + projectDir + '：' + stale.join(', '));
  }
  console.log('contract 有效：' + file);
  return 0;
}

async function cmdInit(dir, force, paletteId, surfaceId, typographyId, productTypeRaw) {
  let appliedProductType = null;
  let appliedPalette = null;
  let appliedSurface = null;
  let appliedTypography = null;
  let allSurfaces = [];
  if (productTypeRaw !== undefined) {
    const pt = normalizeProductType(productTypeRaw);
    if (!isValidProductType(pt)) {
      console.error('非法产品类别 --product-type ' + JSON.stringify(productTypeRaw) + '（合法值：' + getValidProductTypes().join(' | ') + '）');
      process.exit(2);
    }
    appliedProductType = pt;
  }
  if (paletteId) {
    const palettes = await loadPalettes();
    const p = palettes.find((x) => x.id === paletteId);
    if (!p) { console.error('未找到色板 id: ' + paletteId + '（运行 contract.mjs palettes 查看可用色板）'); process.exit(2); }
    appliedPalette = p;
  }
  if (surfaceId) {
    allSurfaces = await loadSurfaces();
    const s = allSurfaces.find((x) => x.id === surfaceId);
    if (!s) { console.error('未找到表面语法 id: ' + surfaceId + '（运行 contract.mjs surfaces 查看可用表面材质）'); process.exit(2); }
    appliedSurface = s;
  }
  if (typographyId) {
    const pairings = await loadTypography();
    const t = pairings.find((x) => x.id === typographyId);
    if (!t) { console.error('未找到字体配对 id: ' + typographyId + '（运行 contract.mjs type-pairings 查看可用字体配对）'); process.exit(2); }
    appliedTypography = t;
  }
  if (appliedPalette && appliedSurface) {
    const supported = Array.isArray(appliedSurface.supported_tones) && appliedSurface.supported_tones.length
      ? appliedSurface.supported_tones
      : ['light', 'dark'];
    if (!supported.includes(appliedPalette.tone)) {
      const rec = Array.isArray(appliedSurface.recommended_palettes) && appliedSurface.recommended_palettes.length
        ? appliedSurface.recommended_palettes.join(', ')
        : '(none)';
      const msg = `极性冲突：表面材质 ${appliedSurface.id} 仅支持 [${supported.join(', ')}]，与色板 ${appliedPalette.id}（tone=${appliedPalette.tone}）不兼容；推荐搭配色板：[${rec}]`;
      if (!force) {
        console.error(msg + '（如确需强制组合请加 --force）');
        process.exit(2);
      }
      console.error('警告：' + msg + '（已通过 --force 强制放行）');
    }
  }
  const vdir = path.join(dir, '.vismith');
  const target = path.join(vdir, 'contract.json');
  try { await fs.access(target); if (!force) { console.error('已存在 ' + target + '（用 --force 覆盖）'); process.exit(1); } } catch {}
  await fs.mkdir(vdir, { recursive: true });
  const tpl = JSON.parse(await fs.readFile(TEMPLATE_PATH, 'utf8'));
  const stamp = new Date().toISOString().slice(0, 10);
  if (tpl.provenance) { tpl.provenance.created = stamp; tpl.provenance.updated = stamp; }
  if (appliedProductType) {
    tpl.meta = Object.assign({}, tpl.meta, { product_type: appliedProductType });
  }
  if (appliedPalette) {
    tpl.tokens.colors = Object.assign({}, tpl.tokens.colors, appliedPalette.tokens);
    tpl.tokens.radius = Object.assign({}, tpl.tokens.radius, appliedPalette.radius);
    tpl.tokens.shadow = Object.assign({}, tpl.tokens.shadow, { card: appliedPalette.shadow });
  }
  if (appliedSurface) {
    tpl.style = Object.assign({}, tpl.style, { surface: appliedSurface.id });
    if (appliedSurface.id === 'glassmorphism' && Array.isArray(tpl.style.do_not)) {
      tpl.style.do_not = tpl.style.do_not.filter((item) => !/玻璃拟态|毛玻璃|glassmorph/i.test(String(item)));
    }
    if (appliedSurface.css_recipe && appliedSurface.css_recipe.radius) {
      tpl.tokens.radius = Object.assign({}, tpl.tokens.radius, appliedSurface.css_recipe.radius);
    }
    const preserveDarkCleanShadow = appliedSurface.id === 'clean-layered' && appliedPalette && appliedPalette.tone === 'dark';
    if (!preserveDarkCleanShadow && appliedSurface.css_recipe && appliedSurface.css_recipe.shadow !== undefined) {
      tpl.tokens.shadow = Object.assign({}, tpl.tokens.shadow, { card: appliedSurface.css_recipe.shadow });
    }
    if (Array.isArray(appliedSurface.a11y_guardrails) && appliedSurface.a11y_guardrails.length) {
      tpl.constraints = tpl.constraints || { project: [], pages: {} };
      tpl.constraints.project = [...new Set([...(tpl.constraints.project || []), ...appliedSurface.a11y_guardrails])];
    }
  }
  if (appliedTypography) {
    tpl.tokens.typography = Object.assign({}, tpl.tokens.typography, {
      display: appliedTypography.display,
      body: appliedTypography.body,
      mono: appliedTypography.mono,
      scale: [...appliedTypography.scale]
    });
  }
  const noteParts = [];
  if (appliedProductType) noteParts.push('product-type ' + appliedProductType);
  if (appliedPalette) noteParts.push('palette ' + appliedPalette.id + ' (' + appliedPalette.name + ')');
  if (appliedSurface) noteParts.push('surface ' + appliedSurface.id + ' (' + appliedSurface.name + ')');
  if (appliedTypography) noteParts.push('typography ' + appliedTypography.id + ' (' + appliedTypography.name + ')');
  if (noteParts.length) tpl.provenance.note = 'init with ' + noteParts.join(' + ');
  if (appliedSurface) {
    const effectivePt = appliedProductType || (tpl.meta && tpl.meta.product_type) || '';
    const guard = evaluateSurfaceForProductType(appliedSurface, effectivePt, allSurfaces);
    if (guard.warning) console.error(guard.warning);
  }
  await fs.writeFile(target, JSON.stringify(tpl, null, 2) + '\n', 'utf8');
  await fs.writeFile(path.join(vdir, 'decisions.log.md'), '# 设计决策记录\n\n| 日期 | 决策 | 理由 | 替代方案 |\n|---|---|---|---|\n| ' + stamp + ' | 初始化 contract' + (noteParts.length ? '（' + noteParts.join(' / ') + '）' : '') + ' | Vismith init | 从零建立 |\n', 'utf8');
  await fs.writeFile(path.join(vdir, 'exceptions.md'), '# 例外与豁免\n\n<!-- 记录偏离 contract 的已批准例外：日期 / 范围 / 原因 / 复审期 -->\n', 'utf8');
  await fs.writeFile(path.join(vdir, 'rules.json'), '{}\n', 'utf8');
  console.log('已创建 ' + target + (noteParts.length ? '（已注入 ' + noteParts.join(' + ') + '）' : '（模板草案：可用 --palette <id> / --surface <id> / --typography <id> 直接注入）') + '。');
  return 0;
}

async function cmdPalettes(opts) {
  let list = await loadPalettes();
  const used = await recentBuildIds(opts.dir || '.', 'palette');
  if (opts.tone) list = list.filter((p) => p.tone === opts.tone.toLowerCase());
  if (opts.posture) list = list.filter((p) => p.posture === opts.posture.toLowerCase());
  if (opts.intent) list = list.filter((p) => Array.isArray(p.intents) && p.intents.includes(opts.intent.toLowerCase()));
  if (opts.productType) list = list.filter((p) => Array.isArray(p.recommended_for) && p.recommended_for.includes(opts.productType.toLowerCase()));
  if (opts.query) {
    const q = opts.query.toLowerCase();
    list = list.filter((p) => [p.id, p.name, p.cluster, p.vibe, ...(p.best_for || [])].join(' ').toLowerCase().includes(q));
  }
  const total = list.length;
  const limit = opts.limit ? Math.max(1, parseInt(opts.limit, 10) || 12) : 0;
  if (limit && list.length > limit) list = list.slice(0, limit);
  const enriched = list.map((p) => ({
    id: p.id, name: p.name, tone: p.tone, dark_tier: p.dark_tier || null, posture: p.posture || 'restrained',
    hue: p.hue, accent_band: p.accent_band, cluster: p.cluster || '',
    recently_used: used.has(p.id), surface_page: p.tokens.surface_page, surface: p.tokens.surface,
    primary: p.tokens.primary, accent: p.tokens.accent, vibe: p.vibe,
    best_for: p.best_for || [], avoid_for: p.avoid_for || [], craft_notes: p.craft_notes || ''
  }));
  if (opts.json) { console.log(JSON.stringify(enriched, null, 2)); return 0; }
  console.log(`Vismith 预校准材质色板（显示 ${enriched.length}/${total} 套；OKLCH C<=0.016，WCAG>=4.5:1，暗底经 APCA 校验）：`);
  for (const p of enriched) {
    const tag = p.dark_tier ? `${p.tone}/${p.dark_tier}` : p.tone;
    const pos = p.posture === 'committed' ? '·强' : '';
    const mark = p.recently_used ? ' [近期已用]' : '';
    console.log(`- ${p.id.padEnd(19)} [${tag}${pos}] ${p.name}${mark} | ${p.surface_page}→${p.surface} 主${p.primary} 信号${p.accent} | ${p.cluster}`);
  }
  console.log('提示：按需加 --product-type / --tone / --query / --limit 过滤省上下文；选定后跑 contract.mjs palette <id> 看完整 craft_notes。');
  return 0;
}

async function cmdPalette(id) {
  const palettes = await loadPalettes();
  const p = palettes.find((x) => x.id === id);
  if (!p) { console.error('未找到色板: ' + id); process.exit(2); }
  console.log(JSON.stringify(p, null, 2));
  return 0;
}

async function cmdSurfaces(opts) {
  let pt = '';
  if (opts.productType !== undefined) {
    pt = normalizeProductType(opts.productType);
    if (!isValidProductType(pt)) {
      console.error('非法产品类别 --product-type ' + JSON.stringify(opts.productType) + '（合法值：' + getValidProductTypes().join(' | ') + '）');
      process.exit(2);
    }
  }
  const allSurfaces = await loadSurfaces();
  let list = allSurfaces.slice();
  const used = await recentBuildIds(opts.dir || '.', 'surface');
  if (opts.mood) list = list.filter((s) => s.mood === opts.mood.toLowerCase());
  if (opts.query) {
    const q = opts.query.toLowerCase();
    list = list.filter((s) => [s.id, s.name, s.mood, s.summary, ...(s.best_for || [])].join(' ').toLowerCase().includes(q));
  }

  let enriched;
  let rankedMeta = null;
  if (pt) {
    let ranked = rankSurfacesForProductType(list, pt, allSurfaces);
    if (!opts.all) {
      ranked = ranked.filter((r) => r.evaluation.recommended && !(r.evaluation.dense && r.evaluation.hasBlur));
    }
    rankedMeta = ranked;
    enriched = ranked.map(({ surface: s, evaluation }) => ({
      ...s,
      recently_used: used.has(s.id),
      product_type_fit: evaluation.fit,
      demoted: evaluation.demoted,
      has_backdrop_blur: evaluation.hasBlur,
      guardrail_note: evaluation.warning || null
    }));
  } else {
    enriched = list.map((s) => ({ ...s, recently_used: used.has(s.id) }));
  }

  if (opts.json) { console.log(JSON.stringify(enriched, null, 2)); return 0; }
  const denseNote = pt && isDenseProductType(pt)
    ? (opts.all
      ? `（高密度类别 ${pt}：适配材质置顶，含模糊/不适配材质已降权并标注）`
      : `（高密度类别 ${pt}：仅列适配材质，含模糊/高噪声材质已过滤；加 --all 查看全量降权排序）`)
    : '（日常默认 clean-layered，其余按需启用并自带 a11y 护栏）';
  console.log(`Vismith 表面材质语法（共 ${enriched.length} 套；${denseNote.replace(/^（|）$/g, '')}）：`);
  for (let i = 0; i < enriched.length; i++) {
    const s = enriched[i];
    const def = s.default_eligible ? '·默认' : '';
    const tones = Array.isArray(s.supported_tones) && s.supported_tones.length ? '/' + s.supported_tones.join('+') : '';
    const mark = s.recently_used ? ' [近期已用]' : '';
    let fitTag = '';
    if (rankedMeta) {
      const ev = rankedMeta[i].evaluation;
      if (ev.dense && ev.demoted) {
        fitTag = ev.hasBlur ? ' [不推荐·含模糊/高密度降权]' : ' [不推荐·高密度降权]';
      } else if (ev.demoted) {
        fitTag = ' [不推荐]';
      }
    }
    console.log(`- ${s.id.padEnd(18)} [${s.mood}${tones}${def}] ${s.name}${mark}${fitTag} | ${s.summary}`);
  }
  console.log('提示：运行 contract.mjs surface <id> 查看完整 css_recipe、a11y_guardrails 与推荐搭配色板。');
  return 0;
}

function formatSurfaceText(s) {
  const lines = [];
  const tones = Array.isArray(s.supported_tones) && s.supported_tones.length ? s.supported_tones.join(', ') : 'light, dark';
  lines.push(`# Surface Grammar: ${s.id} — ${s.name}`);
  lines.push(`Mood: ${s.mood} | Polarity: [${tones}] | Default: ${s.default_eligible ? 'yes' : 'no'}`);
  lines.push(`Summary: ${s.summary}`);
  if (Array.isArray(s.recommended_for) && s.recommended_for.length) lines.push(`Recommended for: ${s.recommended_for.join(', ')}`);
  if (Array.isArray(s.recommended_palettes) && s.recommended_palettes.length) lines.push(`Recommended palettes: ${s.recommended_palettes.join(', ')}`);
  if (Array.isArray(s.best_for) && s.best_for.length) lines.push(`Best for: ${s.best_for.join(' / ')}`);
  if (Array.isArray(s.avoid_for) && s.avoid_for.length) lines.push(`Avoid for: ${s.avoid_for.join(' / ')}`);

  if (s.css_recipe) {
    const r = s.css_recipe.radius || {};
    lines.push('');
    lines.push('## CSS Recipe');
    lines.push(`  radius: sm=${r.sm ?? '-'}px, md=${r.md ?? '-'}px, lg=${r.lg ?? '-'}px | allows_framed_shadow=${Boolean(s.css_recipe.allows_framed_shadow)}`);
    lines.push(`  shadow: ${s.css_recipe.shadow}`);
    if (s.css_recipe.card_surface) lines.push(`  card_surface: ${s.css_recipe.card_surface}`);
    if (s.css_recipe.interactive_state) lines.push(`  interactive_state: ${s.css_recipe.interactive_state}`);
  }

  if (s.css_tokens && Object.keys(s.css_tokens).length) {
    lines.push('');
    lines.push('## CSS Tokens');
    for (const [k, v] of Object.entries(s.css_tokens)) lines.push(`  ${k}: ${v};`);
  }

  if (s.state_css) {
    lines.push('');
    lines.push('## State CSS');
    for (const key of ['card', 'button_hover', 'button_active', 'input_focus']) {
      if (s.state_css[key]) lines.push(`  ${key}: ${s.state_css[key]}`);
    }
  }

  if (s.motion_character) {
    const m = s.motion_character;
    lines.push('');
    lines.push('## Motion Character');
    lines.push(`  duration: ${m.duration_ms}ms | easing: ${m.easing} | press_transform: ${m.press_transform}`);
    lines.push(`  feel: ${m.feel}`);
  }

  if (s.surface_texture) {
    const t = s.surface_texture;
    lines.push('');
    lines.push('## Surface Texture');
    lines.push(`  kind: ${t.kind} | opacity: ${t.opacity}`);
    lines.push(`  css_background: ${t.css_background}`);
  }

  if (s.typography_voice) {
    const tv = s.typography_voice;
    lines.push('');
    lines.push('## Typography Voice');
    lines.push(`  suggested_pairing: ${tv.suggested_pairing} | numeric_style: ${tv.numeric_style}`);
    lines.push(`  character: ${tv.character}`);
  }

  if (s.control_physics) {
    const cp = s.control_physics;
    lines.push('');
    lines.push('## Control Physics');
    lines.push(`  dial_or_hero: ${cp.dial_or_hero}`);
    lines.push(`  slider_or_track: ${cp.slider_or_track}`);
    lines.push(`  toggle_or_button: ${cp.toggle_or_button}`);
  }

  if (Array.isArray(s.micro_details) && s.micro_details.length) {
    lines.push('');
    lines.push('## Micro Details');
    for (const item of s.micro_details) lines.push(`  - ${item}`);
  }

  if (Array.isArray(s.a11y_guardrails) && s.a11y_guardrails.length) {
    lines.push('');
    lines.push('## A11y Guardrails');
    for (const g of s.a11y_guardrails) lines.push(`  - ${g}`);
  }

  return lines.join('\n');
}

async function cmdSurface(id, asJson) {
  const surfaces = await loadSurfaces();
  const s = surfaces.find((x) => x.id === id);
  if (!s) { console.error('未找到表面材质语法: ' + id); process.exit(2); }
  console.log(asJson ? JSON.stringify(s, null, 2) : formatSurfaceText(s));
  return 0;
}

async function cmdTypePairings(opts) {
  let list = await loadTypography();
  if (opts.productType) {
    const pt = opts.productType.toLowerCase();
    list = list.filter((t) => Array.isArray(t.recommended_for) && t.recommended_for.includes(pt));
  }
  if (opts.surface) {
    const sf = opts.surface.toLowerCase();
    list = list.filter((t) => Array.isArray(t.recommended_surfaces) && t.recommended_surfaces.includes(sf));
  }
  if (opts.query) {
    const q = opts.query.toLowerCase();
    list = list.filter((t) => [
      t.id, t.name, t.mood, t.display, t.body, t.mono, t.cjk_fallback, t.notes,
      ...(t.recommended_for || []), ...(t.recommended_surfaces || [])
    ].join(' ').toLowerCase().includes(q));
  }
  if (opts.json) { console.log(JSON.stringify(list, null, 2)); return 0; }
  console.log(`Vismith 离线字体配对（共 ${list.length} 套；全部零 CDN 含中文字栈与 mono）：`);
  for (const t of list) {
    const surfs = Array.isArray(t.recommended_surfaces) ? t.recommended_surfaces.join(',') : '';
    console.log(`- ${t.id.padEnd(19)} [${t.mood}] ${t.name} | surfaces: ${surfs}`);
  }
  console.log('提示：运行 contract.mjs type-pairing <id> 查看完整 display / body / mono / cjk_fallback 与 scale；init --typography <id> 一键注入。');
  return 0;
}

function formatTypePairingText(t) {
  const lines = [];
  lines.push(`# Typography Pairing: ${t.id} — ${t.name}`);
  lines.push(`Mood: ${t.mood}`);
  if (Array.isArray(t.recommended_for) && t.recommended_for.length) lines.push(`Recommended for: ${t.recommended_for.join(', ')}`);
  if (Array.isArray(t.recommended_surfaces) && t.recommended_surfaces.length) lines.push(`Recommended surfaces: ${t.recommended_surfaces.join(', ')}`);
  lines.push('');
  lines.push('## Font Stacks (Offline Safe)');
  lines.push(`  display:      ${t.display}`);
  lines.push(`  body:         ${t.body}`);
  lines.push(`  mono:         ${t.mono}`);
  lines.push(`  cjk_fallback: ${t.cjk_fallback}`);
  lines.push(`  scale:        ${Array.isArray(t.scale) ? t.scale.join(', ') + ' px' : '-'}`);
  if (t.notes) {
    lines.push('');
    lines.push('## Notes');
    lines.push(`  ${t.notes}`);
  }
  return lines.join('\n');
}

async function cmdTypePairing(id, asJson) {
  const pairings = await loadTypography();
  const t = pairings.find((x) => x.id === id);
  if (!t) { console.error('未找到字体配对: ' + id + '（运行 contract.mjs type-pairings 查看可用字体配对）'); process.exit(2); }
  console.log(asJson ? JSON.stringify(t, null, 2) : formatTypePairingText(t));
  return 0;
}

// ---- heuristic extractors（extractTailwindTheme 已抽至 lib/twtheme.mjs 共享）----
function extractCssVars(uiFiles) {
  const vars = { colors: {}, fonts: {}, radius: {}, spacing: {} };
  const varRe = /--([A-Za-z0-9-]+)\s*:\s*([^;]+);/g;
  for (const f of uiFiles) {
    if (!/\.(css|scss)$/i.test(f.rel)) continue;
    let m;
    while ((m = varRe.exec(f.text)) !== null) {
      const name = m[1], val = m[2].trim();
      if (/color|primary|success|danger|warning|gray|slate|neutral|red|green|blue|yellow/i.test(name) && /^#|rgba?\(|hsla?\(/i.test(val)) vars.colors[name] = val;
      else if (/font/i.test(name)) vars.fonts[name] = val;
      else if (/radius/i.test(name)) vars.radius[name] = val;
      else if (/space|gap|padding|margin/i.test(name) && /^\d/.test(val)) vars.spacing[name] = val;
    }
  }
  return vars;
}

async function cmdExtract(dir, outFile, designMdPath) {
  const files = await walkFiles(dir, { exts: ['.js', '.ts', '.cjs', '.mjs', '.css', '.scss'], maxFiles: 800 });
  const tw = files.filter((f) => /^tailwind\.config\.(js|ts|cjs|mjs)$/i.test(path.basename(f.rel)));
  const read = [];
  for (const f of files.slice(0, 400)) read.push({ rel: f.rel, text: await readText(f.path) });
  const draft = {
    version: 1,
    meta: { product_type: 'saas-dashboard', audience: '', scenarios: [] },
    brand: { personality: [], references: [] },
    style: { direction: '', do_not: [] },
    tokens: { colors: {}, typography: { body: '', display: '', scale: [] }, spacing: { base: 4, scale: [] }, radius: {}, shadow: {} },
    components: {},
    layout: { breakpoints: {}, density: '' },
    a11y: { min_contrast_normal_text: 4.5, focus_visible: 'required', keyboard: 'required' },
    invariants: [],
    constraints: { project: [], pages: {} },
    precedence: ['invariants', 'a11y_hard', 'project_constraints', 'tokens', 'style_preferences'],
    provenance: { created: new Date().toISOString().slice(0, 10), updated: new Date().toISOString().slice(0, 10), decisions: '.vismith/decisions.log.md', note: 'draft by vismith extract; review before saving' }
  };
  const notes = [];
  // 0. 探测项目内 DESIGN.md（兼容 VoltAgent/awesome-design-md 与 Google Stitch 规范）
  let dmdFile = designMdPath ? path.resolve(designMdPath) : null;
  if (!dmdFile) {
    for (const cand of ['DESIGN.md', 'design.md', path.join('docs', 'DESIGN.md')]) {
      const full = path.join(dir, cand);
      try { await fs.access(full); dmdFile = full; break; } catch {}
    }
  }
  if (dmdFile) {
    const mdText = await readText(dmdFile);
    const parsed = parseDesignMd(mdText);
    if (parsed.product_type) draft.meta.product_type = parsed.product_type;
    if (parsed.audience) draft.meta.audience = parsed.audience;
    if (parsed.title) draft.brand.references.push(parsed.title);
    if (parsed.direction) draft.style.direction = parsed.direction;
    if (parsed.surface) draft.style.surface = parsed.surface;
    if (parsed.do_not.length) draft.style.do_not = parsed.do_not;
    if (parsed.invariants.length) draft.invariants = parsed.invariants;
    if (Object.keys(parsed.colors).length) draft.tokens.colors = Object.assign({}, draft.tokens.colors, parsed.colors);
    if (parsed.typography.body) draft.tokens.typography.body = parsed.typography.body;
    if (parsed.typography.display) draft.tokens.typography.display = parsed.typography.display;
    if (parsed.typography.scale.length) draft.tokens.typography.scale = parsed.typography.scale;
    if (parsed.spacing && parsed.spacing.base) draft.tokens.spacing.base = parsed.spacing.base;
    if (parsed.spacing && Array.isArray(parsed.spacing.scale) && parsed.spacing.scale.length) draft.tokens.spacing.scale = parsed.spacing.scale;
    if (Object.keys(parsed.radius).length) draft.tokens.radius = parsed.radius;
    if (Object.keys(parsed.shadow).length) draft.tokens.shadow = parsed.shadow;
    draft.provenance.note = 'extracted from DESIGN.md (' + path.basename(dmdFile) + ')';
    notes.push('已解析 DESIGN.md（' + path.relative(dir, dmdFile) + '）：颜色 ' + Object.keys(parsed.colors).length + ' 项，Do/Don\'t ' + (parsed.invariants.length + parsed.do_not.length) + ' 条');
  }
  if (tw.length) {
    const text = await readText(tw[0].path);
    const theme = extractTailwindTheme(text);
      if (Object.keys(theme.colors).length) { draft.tokens.colors = Object.assign({}, theme.colors, draft.tokens.colors); notes.push('colors 来自 ' + tw[0].rel); }
      const bodyKey = Object.keys(theme.fontFamily).find((k2) => /^(sans|body|base|default)$/i.test(k2)) || Object.keys(theme.fontFamily)[0];
      if (!draft.tokens.typography.body && Object.keys(theme.fontFamily).length) { const first = (k) => String(theme.fontFamily[k]).replace(/[[\]']/g, '').split(',')[0].trim(); draft.tokens.typography.body = first(bodyKey); notes.push('typography 来自 ' + tw[0].rel); }
    const toPx = (v) => { const m2 = /^([\d.]+)(rem|px|em)?$/.exec(String(v).trim()); if (!m2) return NaN; const n2 = parseFloat(m2[1]); return (m2[2] === 'rem' || m2[2] === 'em') ? Math.round(n2 * 16 * 10) / 10 : n2; };
    if (Object.keys(theme.fontSize).length) { const sizes = Object.values(theme.fontSize).map(toPx).filter((n2) => !isNaN(n2) && n2 > 0).sort((a, b) => a - b); if (sizes.length) draft.tokens.typography.scale = [...new Set(sizes)]; }
    if (Object.keys(theme.borderRadius).length) { draft.tokens.radius = Object.fromEntries(Object.entries(theme.borderRadius).map(([k, v]) => [k, toPx(v)]).filter((pair) => !isNaN(pair[1]))); }
    if (Object.keys(theme.spacing).length) {
      // v0.2 默认刻度判定（E1 发现 #1）：数字键 n 的 Tailwind 默认值 = n*0.25rem = 4n px
      const vals = [], defaulted = [], drifted = [];
      for (const [k, v] of Object.entries(theme.spacing)) {
        const px = toPx(v);
        if (isNaN(px) || px <= 0 || px > 128) continue;
        const kn = parseFloat(k);
        if (/^\d+(\.\d+)?$/.test(String(k).trim())) {
          if (Math.abs(px - 4 * kn) < 0.01) { defaulted.push(k + '=' + px + 'px'); continue; }
          drifted.push(k + '=' + v + '→' + px + 'px（默认键 ' + k + ' 应为 ' + 4 * kn + 'px）');
        }
        vals.push(px);
      }
      if (defaulted.length) notes.push('spacing：' + defaulted.length + ' 项与 Tailwind 默认刻度等值（键 n = n×0.25rem），视为未自定义剔除：' + defaulted.slice(0, 5).join(', '));
      if (drifted.length) notes.push('spacing 语义漂移警告：' + drifted.slice(0, 5).join('；') + ' —— 数字键重定义默认刻度会改变 p-n 含义，建议语义键或标准 rem 公式（见 references/contract.md）');
      if (vals.length) draft.tokens.spacing.scale = [...new Set(vals)].sort((a, b) => a - b);
    }
  } else {
    // Tailwind v4 CSS-first @theme 探测
    const themeCss = read.filter((f) => /\.(css|scss)$/i.test(f.rel) && /@theme\b/i.test(f.text));
    if (themeCss.length) {
      const merged = { colors: {}, fontFamily: {}, fontSize: {}, borderRadius: {}, spacing: {} };
      for (const f of themeCss) {
        const t = extractCssTheme(f.text);
        Object.assign(merged.colors, t.colors);
        Object.assign(merged.fontFamily, t.fontFamily);
        Object.assign(merged.fontSize, t.fontSize);
        Object.assign(merged.borderRadius, t.borderRadius);
        Object.assign(merged.spacing, t.spacing);
      }
      const toPx = (v) => { const m2 = /^([\d.]+)(rem|px|em)?$/.exec(String(v).trim()); if (!m2) return NaN; const n2 = parseFloat(m2[1]); return (m2[2] === 'rem' || m2[2] === 'em') ? Math.round(n2 * 16 * 10) / 10 : n2; };
      if (Object.keys(merged.colors).length) {
        const concrete = Object.fromEntries(Object.entries(merged.colors).filter(([, v]) => typeof v === 'string' && !/^var\(/i.test(v.trim())));
        if (Object.keys(concrete).length) {
          draft.tokens.colors = Object.assign({}, concrete, draft.tokens.colors);
          notes.push('colors 来自 Tailwind v4 @theme（' + themeCss[0].rel + '）');
        }
      }
      const cleanFont = (v) => (v && !/^var\(/i.test(String(v).trim())) ? v : '';
      if (!draft.tokens.typography.body && cleanFont(merged.fontFamily.sans || merged.fontFamily.body)) draft.tokens.typography.body = cleanFont(merged.fontFamily.sans || merged.fontFamily.body);
      if (!draft.tokens.typography.display && cleanFont(merged.fontFamily.display || merged.fontFamily.heading)) draft.tokens.typography.display = cleanFont(merged.fontFamily.display || merged.fontFamily.heading);
      if (Object.keys(merged.fontSize).length) {
        const sizes = Object.values(merged.fontSize).map(toPx).filter((n2) => !isNaN(n2) && n2 > 0).sort((a, b) => a - b);
        if (sizes.length) draft.tokens.typography.scale = [...new Set(sizes)];
      }
      if (Object.keys(merged.borderRadius).length) {
        draft.tokens.radius = Object.fromEntries(Object.entries(merged.borderRadius).map(([k, v]) => [k, toPx(v)]).filter((pair) => !isNaN(pair[1])));
      }
    } else {
      notes.push('未找到 tailwind.config.* 或 Tailwind v4 @theme');
    }
  }
  const cssVars = extractCssVars(read);
  if (Object.keys(cssVars.colors).length) { draft.tokens.colors = Object.assign({}, cssVars.colors, draft.tokens.colors); notes.push('CSS 变量颜色 ' + Object.keys(cssVars.colors).length + ' 个'); }
  if (notes.length) draft.notes = notes; // 随草稿持久化，转正前人工审阅
  const out = JSON.stringify(draft, null, 2) + '\n';
  if (outFile) { await fs.writeFile(outFile, out, 'utf8'); console.log('草稿已写入 ' + outFile + '；' + notes.join('；')); }
  else { console.log(out); if (notes.length) console.error('// notes: ' + notes.join('； ')); }
  return 0;
}

async function cmdExportMd(file, outFile) {
  const data = JSON.parse(await fs.readFile(file, 'utf8'));
  const md = exportDesignMd(data);
  if (outFile) {
    await fs.writeFile(outFile, md, 'utf8');
    console.log('已导出 DESIGN.md：' + outFile);
  } else {
    console.log(md);
  }
  return 0;
}

async function loadContractForExport(file) {
  let raw;
  try {
    raw = await fs.readFile(file, 'utf8');
  } catch (e) {
    console.error('无法读取契约文件 ' + file + '：' + e.message);
    process.exit(2);
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch (e) {
    console.error('契约 JSON 解析失败 ' + file + '：' + e.message);
    process.exit(2);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    console.error('契约文件必须为 JSON 对象：' + file);
    process.exit(2);
  }
  let surface = null;
  if (data.style && data.style.surface) {
    const surfaces = await loadSurfaces();
    surface = surfaces.find((s) => s.id === data.style.surface) || null;
  }
  return { data, surface };
}

async function cmdExportTokens(file, format, outFile) {
  const fmt = format === undefined ? 'dtcg' : String(format).trim().toLowerCase();
  if (!TOKEN_EXPORT_FORMATS.includes(fmt)) {
    console.error('不支持的令牌导出格式 "' + fmt + '"（可选 --format：' + TOKEN_EXPORT_FORMATS.join(' | ') + '）');
    process.exit(2);
  }
  const { data, surface } = await loadContractForExport(file);
  const output = formatContractDtcg(data, { surface });
  if (outFile) {
    await fs.mkdir(path.dirname(path.resolve(outFile)), { recursive: true });
    await fs.writeFile(outFile, output, 'utf8');
    console.log('已导出设计令牌（' + fmt + '）：' + outFile);
  } else {
    process.stdout.write(output);
  }
  return 0;
}

async function cmdExportCss(file, format, outFile) {
  const fmt = format === undefined ? 'css' : String(format).trim().toLowerCase();
  if (!EXPORT_FORMATS.includes(fmt)) {
    console.error('不支持的导出格式 "' + fmt + '"（可选 --format：' + EXPORT_FORMATS.join(' | ') + '）');
    process.exit(2);
  }
  const { data, surface } = await loadContractForExport(file);
  const output = exportContractCss(data, { format: fmt, surface });
  if (outFile) {
    await fs.mkdir(path.dirname(path.resolve(outFile)), { recursive: true });
    await fs.writeFile(outFile, output, 'utf8');
    console.log('已导出样式（' + fmt + '）：' + outFile);
  } else {
    process.stdout.write(output);
  }
  return 0;
}

async function cmdShow(file, section) {
  const data = JSON.parse(await fs.readFile(file, 'utf8'));
  if (section && data[section] !== undefined) console.log('[' + section + ']\n' + JSON.stringify(data[section], null, 2));
  else console.log(JSON.stringify(data, null, 2));
  return 0;
}

async function cmdMap(file, page) {
  const data = JSON.parse(await fs.readFile(file, 'utf8'));
  const lines = [];
  const meta = data.meta || {};
  lines.push(`# Contract Map (${file})`);
  lines.push(`Product: ${meta.product_type || '-'} | Audience: ${meta.audience || '-'}`);
  if (data.style && data.style.direction) lines.push(`Direction: ${String(data.style.direction).replace(/\s+/g, ' ').slice(0, 220)}`);
  if (data.style && data.style.surface) lines.push(`Surface Grammar: ${data.style.surface}`);
  if (Array.isArray(data.invariants) && data.invariants.length) lines.push(`Invariants: ${data.invariants.slice(0, 6).map(formatInvariant).join(' ; ')}`);
  const c = (data.tokens && data.tokens.colors) || {};
  const roleKeys = ['surface', 'surface_page', 'background', 'primary', 'accent', 'text_on_primary', 'success', 'warning', 'danger', 'neutrals'];
  const picked = roleKeys.filter((k) => c[k] !== undefined).map((k) => `${k}=${Array.isArray(c[k]) ? c[k].slice(0, 4).join('/') : c[k]}`);
  if (picked.length) lines.push(`Colors: ${picked.join(', ').slice(0, 260)}`);
  const ty = (data.tokens && data.tokens.typography) || {};
  lines.push(`Type: display=${ty.display || '(empty)'} | body=${ty.body || '-'}${ty.mono ? ` | mono=${ty.mono}` : ''} | scale=${Array.isArray(ty.scale) ? ty.scale.join(',') : '-'}`);
  const sp = (data.tokens && data.tokens.spacing) || {};
  lines.push(`Spacing: base=${sp.base || 4}px scale=${Array.isArray(sp.scale) ? sp.scale.join(',') : '-'}`);
  const a = data.a11y || {};
  lines.push(`A11y: contrast>=${a.min_contrast_normal_text || 4.5} focus=${a.focus_visible || 'required'} keyboard=${a.keyboard || 'required'}`);
  if (data.constraints && Array.isArray(data.constraints.project) && data.constraints.project.length) {
    lines.push(`Project Constraints: ${data.constraints.project.slice(0, 5).join(' ; ')}`);
  }
  if (page && data.constraints && data.constraints.pages) {
    const norm = page.replace(/\\/g, '/');
    const hits = Object.entries(data.constraints.pages).filter(([k]) => norm.includes(k.replace(/\\/g, '/')) || k.replace(/\\/g, '/').includes(norm));
    if (hits.length) lines.push(`Page Constraints (${page}): ${hits.map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join('; ') : v}`).join(' | ')}`);
  }
  lines.push(`Precedence: ${(data.precedence || CANON_PRECEDENCE).join(' > ')}`);
  let out = lines.join('\n');
  if (Buffer.byteLength(out, 'utf8') > 2000) out = out.slice(0, 1950) + '\n…(truncated)';
  console.log(out);
  return 0;
}

async function main() {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  const get = (flag) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : undefined; };
  const getFlagVal = (flag) => {
    const i = argv.indexOf(flag);
    if (i < 0) return undefined;
    const v = argv[i + 1];
    return v && !v.startsWith('--') ? v : '';
  };
  if (cmd === 'validate' && argv[1]) return cmdValidate(argv[1], get('--dir'));
  if (cmd === 'init') return cmdInit(get('--dir') || '.', argv.includes('--force'), get('--palette'), get('--surface'), get('--typography'), getFlagVal('--product-type'));
  if (cmd === 'extract') return cmdExtract(get('--dir') || '.', get('--out'), get('--design-md'));
  if (cmd === 'export-md' && argv[1]) return cmdExportMd(argv[1], get('--out'));
  if (cmd === 'export-tokens') {
    if (!argv[1] || argv[1].startsWith('--')) {
      console.error('缺少契约文件路径：node scripts/contract.mjs export-tokens <contract.json> [--format dtcg] [--out <tokens.json>]');
      return 2;
    }
    const fmtFlagIdx = argv.indexOf('--format');
    const fmtVal = fmtFlagIdx >= 0 ? (argv[fmtFlagIdx + 1] && !argv[fmtFlagIdx + 1].startsWith('--') ? argv[fmtFlagIdx + 1] : '') : undefined;
    return cmdExportTokens(argv[1], fmtVal, get('--out'));
  }
  if (cmd === 'export-css') {
    if (!argv[1] || argv[1].startsWith('--')) {
      console.error('缺少契约文件路径：node scripts/contract.mjs export-css <contract.json> [--format css|tailwind-v4|tailwind-v3|dtcg] [--out <path>]');
      return 2;
    }
    const fmtFlagIdx = argv.indexOf('--format');
    const fmtVal = fmtFlagIdx >= 0 ? (argv[fmtFlagIdx + 1] && !argv[fmtFlagIdx + 1].startsWith('--') ? argv[fmtFlagIdx + 1] : '') : undefined;
    return cmdExportCss(argv[1], fmtVal, get('--out'));
  }
  if (cmd === 'show' && argv[1]) return cmdShow(argv[1], get('--section'));
  if (cmd === 'map' && argv[1]) return cmdMap(argv[1], get('--page'));
  if (cmd === 'palettes') return cmdPalettes({ tone: get('--tone'), posture: get('--posture'), intent: get('--intent'), productType: get('--product-type'), query: get('--query'), limit: get('--limit'), dir: get('--dir'), json: argv.includes('--json') });
  if (cmd === 'palette' && argv[1]) return cmdPalette(argv[1]);
  if (cmd === 'surfaces') return cmdSurfaces({ mood: get('--mood'), productType: getFlagVal('--product-type'), all: argv.includes('--all'), query: get('--query'), dir: get('--dir'), json: argv.includes('--json') });
  if (cmd === 'surface' && argv[1]) return cmdSurface(argv[1], argv.includes('--json'));
  if (cmd === 'type-pairings') return cmdTypePairings({ productType: get('--product-type'), surface: get('--surface'), query: get('--query'), json: argv.includes('--json') });
  if (cmd === 'type-pairing' && argv[1]) return cmdTypePairing(argv[1], argv.includes('--json'));
  console.log(usage());
  return cmd ? 2 : 0;
}

runMain(main, 'vismith-contract');
