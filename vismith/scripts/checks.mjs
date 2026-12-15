// Vismith - deterministic UI checks (M4, HLD 3.4). Lexical/regex level only.
// Usage: node scripts/checks.mjs <paths...> [--contract F] [--json|--format sarif] [--rules a,b] [--config F] [--strict]
import path from 'node:path';
import fs from 'node:fs/promises';
import { walkFiles, readText, isUiSource, lineOfIndex } from './lib/fsutil.mjs';
import { parseColor, contrastRatio, fmtRatio, toOklch, fmtOklch } from './lib/colors.mjs';
import { SKILL_ROOT, runMain } from './lib/cli.mjs';
import { flattenColorShades, flattenCssThemeColors } from './lib/twtheme.mjs';

function parseArgs(argv) {
  const opts = { paths: [], rules: null, json: false, format: 'text', strict: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') { opts.json = true; opts.format = 'json'; }
    else if (a === '--format') { opts.format = String(argv[++i] || 'text').toLowerCase(); if (opts.format === 'json') opts.json = true; }
    else if (a === '--strict') opts.strict = true;
    else if (a === '--contract') opts.contract = argv[++i];
    else if (a === '--config') opts.config = argv[++i];
    else if (a === '--rules') opts.rules = argv[++i].split(',').map((s) => s.trim().toUpperCase());
    else if (!a.startsWith('--')) opts.paths.push(a);
  }
  return opts;
}

function wildcardToRe(pat) {
  let out = '';
  for (let i = 0; i < pat.length; i++) {
    const c = pat[i];
    if (c === '*' && pat[i + 1] === '*') { out += '[\\s\\S]*'; i++; }
    else if (c === '*') out += '[^/\\\\]*';
    else out += c.replace(/[.+?^${}()|[\]\\]/g, '\\' + c);
  }
  return new RegExp('^' + out + '$');
}

function isTokenDefFile(rel) {
  return /tailwind\.config|(^|\/)theme\.|(^|\/)tokens\.|(^|\/)vars\.|\.variables\./i.test(rel.replace(/\\/g, '/'));
}

async function loadIgnores(cfgPath) {
  if (!cfgPath) return {};
  try { return JSON.parse(await fs.readFile(cfgPath, 'utf8')); } catch (e) { return {}; }
}

async function loadSurfaceMeta() {
  try {
    const data = JSON.parse(await fs.readFile(path.join(SKILL_ROOT, 'assets', 'surfaces.json'), 'utf8'));
    const list = Array.isArray(data.surfaces) ? data.surfaces : [];
    const framedShadow = new Set();
    for (const s of list) {
      if (s && s.id && s.css_recipe && s.css_recipe.allows_framed_shadow === true) {
        framedShadow.add(String(s.id).toLowerCase());
      }
    }
    return { framedShadow };
  } catch {
    return { framedShadow: new Set() };
  }
}

function ignored(ruleId, rel, ignores) {
  const rule = ignores[ruleId];
  if (!rule || !Array.isArray(rule.files)) return null;
  const norm = rel.replace(/\\/g, '/');
  for (const pat0 of rule.files) {
    const pat = String(pat0).replace(/\\/g, '/'); // 两侧统一正斜杠，兼容 Windows 绝对路径
    if (wildcardToRe(pat).test(norm) || norm.includes(pat)) return { reason: rule.reason || 'ignored', evidence: rule.evidence || '' };
  }
  return null;
}

async function collectFiles(paths) {
  const out = [];
  for (const p of paths) {
    let st;
    try { st = await fs.stat(p); } catch { continue; }
    if (st.isDirectory()) {
      const walked = await walkFiles(p, { skipDirs: ['node_modules', '.git', 'dist', 'build', '.vismith'] });
      for (const f of walked) if (isUiSource(f.rel)) out.push({ path: f.path, rel: path.relative(process.cwd(), f.path) });
    } else if (st.isFile() && isUiSource(p)) out.push({ path: p, rel: p });
  }
  const seen = new Set(); const uniq = [];
  for (const f of out) if (!seen.has(f.path)) { seen.add(f.path); uniq.push(f); }
  return uniq;
}

// ---------------- rules ----------------
const HEX_RE = /#[0-9a-fA-F]{3,8}\b|rgba?\([\d.,\s%]+\)|hsla?\([\d.,\s%deg]+\)/g;
const SPACING_RE = /(?:margin|padding|gap|margin-top|margin-bottom|margin-left|margin-right|padding-top|padding-bottom|padding-left|padding-right|row-gap|column-gap)[^:;{}]*:\s*[^;{}]*?(\d+(?:\.\d+)?)px/gi;
const FONTSIZE_RE = /font-size\s*:\s*(\d+(?:\.\d+)?)px/gi;
// v0.2 类名层（E1 发现 #2：Tailwind 类名逃逸 CSS 值扫描）
const TW_TEXT_SIZE = { xs: 12, sm: 14, base: 16, lg: 18, xl: 20, '2xl': 24, '3xl': 30, '4xl': 36, '5xl': 48, '6xl': 60, '7xl': 72, '8xl': 96, '9xl': 128 };
const TW_TEXT_CLASS_RE = /(?:^|[\s"'`:])text-(2xl|3xl|4xl|5xl|6xl|7xl|8xl|9xl|xs|sm|base|lg|xl)\b/g;
// 带色号的颜色类：bg-emerald-600 / text-ink-900 / from-blue-500 …（中段 opacity 等非色工具排除）
const TW_COLOR_CLASS_RE = /\b(?:bg|text|border|ring|fill|stroke|from|to|via|divide|accent|caret|decoration|outline|shadow)-([a-z][a-z0-9]*)-(\d{2,3})\b/g;
const TW_NON_COLOR_MID = new Set(['opacity', 'indent', 'align', 'leading', 'tracking', 'basis', 'origin', 'offset', 'length', 'weight']);
const TW_DEFAULT_PALETTE = new Set(['slate', 'gray', 'zinc', 'neutral', 'stone', 'red', 'orange', 'amber', 'yellow', 'lime', 'green', 'emerald', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose']);
const MARKUP_RE = /\.(html|vue|tsx|jsx|svelte|astro)$/i;
const STYLE_MARKUP_RE = /\.(css|scss|vue|tsx|jsx|html|svelte)$/i;
const WITH_JS_RE = /\.(css|scss|vue|tsx|jsx|ts|js|html|svelte|astro)$/i;

function makeFinding(id, o) {
  return { id, severity: o.severity, confidence: o.confidence || 'heuristic', rule: o.rule, evidence: { file: o.file || '-', line: o.line || 0, detail: o.detail }, fix_hint: o.fixHint || '', verify: o.verify || '' };
}

// v0.2 分级（ADR-14，hallmark Floor/Reflex 思想）：确定性 error 不可豁免；其余可留痕豁免
function tierOf(fd) {
  return fd.severity === 'error' && fd.confidence === 'certain' ? 'floor' : 'reflex';
}

function effectiveLen(s) {
  return String(s || '').replace(/[\s\p{P}\p{S}]/gu, '').length;
}

function ruleCHK01(ctx) {
  const findings = [];
  const th = 4.5;
  const c = ctx.contract && ctx.contract.tokens && ctx.contract.tokens.colors;
  if (c && (c.neutrals || c.surface || c.surface_page || c.surface_raised || (c.text_on_primary && c.primary) || (c.text_on_accent && c.accent))) {
    const surfaceBg = c.surface || c.surface_page || c.surface_raised || '#FFFFFF';
    const surface = parseColor(surfaceBg);
    const pairs = [];
    const neutrals = Array.isArray(c.neutrals) ? c.neutrals : [];
    const surfaceEntries = [];
    if (c.surface) surfaceEntries.push(['surface', c.surface]);
    else if (neutrals.length && !c.surface_page && !c.surface_raised) surfaceEntries.push(['surface', '#FFFFFF']);
    if (c.surface_page) surfaceEntries.push(['surface_page', c.surface_page]);
    if (c.surface_raised) surfaceEntries.push(['surface_raised', c.surface_raised]);
    for (const [key, bg] of surfaceEntries) {
      for (const n of neutrals) pairs.push(['neutrals:' + n + ' on ' + key + ':' + bg, n, bg]);
    }
    if (c.text_on_primary && c.primary) pairs.push(['text_on_primary:' + c.text_on_primary + ' on primary:' + c.primary, c.text_on_primary, c.primary]);
    if (c.text_on_accent && c.accent) pairs.push(['text_on_accent:' + c.text_on_accent + ' on accent:' + c.accent, c.text_on_accent, c.accent]);
    for (const [label, fg, bg] of pairs) {
      const a = parseColor(fg), b = parseColor(bg);
      if (!a || !b) continue;
      const r = contrastRatio(a, b);
      if (r < th) findings.push({ id: 'CHK-01', severity: 'error', confidence: 'certain', rule: 'contrast', evidence: { file: '.vismith/contract.json', line: 0, detail: label + ' = ' + fmtRatio(r) + ' < ' + th }, fix_hint: '调整该 token 档位使对比度 >= 4.5:1（用更深的文本中性色或更浅背景）', verify: 'node scripts/contract.mjs validate 后重跑 checks.mjs，CHK-01 无 error' });
    }
    // v0.3 类名×surface 交叉验证（支持 Tailwind v3 tailwind.config.* 与 v4 CSS @theme）
    const twFile = ctx.files.find((f) => /^tailwind\.config\.(js|ts|cjs|mjs)$/i.test(path.basename(f.rel)));
    const shades = Object.assign({}, twFile ? flattenColorShades(twFile.text) : {});
    for (const f of ctx.files) {
      if (/\.(css|scss)$/i.test(f.rel) && /@theme\b/i.test(f.text)) {
        Object.assign(shades, flattenCssThemeColors(f.text));
      }
    }
    if (surface && Object.keys(shades).length) {
      const textClassRe = /(?:^|[\s"'`:])(?:placeholder:)?text-([a-z][a-z0-9]*?)-(\d{2,3})\b/g;
      for (const f of ctx.files) {
        if (!MARKUP_RE.test(f.rel) || f === twFile) continue;
        let cm; textClassRe.lastIndex = 0;
        const bad = new Map();
        while ((cm = textClassRe.exec(f.text)) !== null) {
          const hex = shades[cm[1] + '-' + cm[2]];
          const col = hex ? parseColor(hex) : null;
          if (!col) continue;
          const r = contrastRatio(col, surface);
          if (r < 4.5) bad.set(cm[1] + '-' + cm[2], Math.min(bad.get(cm[1] + '-' + cm[2]) ?? 99, r));
          if (bad.size >= 8) break;
        }
        if (bad.size) findings.push(makeFinding('CHK-01', { severity: 'warning', confidence: 'heuristic', rule: 'contrast-class', file: f.rel, line: 0, detail: '文本色档类 ' + [...bad].map(([k, r]) => k + ' ' + fmtRatio(r)).join('；') + '（对 surface ' + surfaceBg + ' < 4.5:1；若用于深色底可留痕豁免）', fixHint: '换更深文本档入契约，或该处确为深底/非正文场景时以具体理由豁免', verify: '重跑 checks.mjs，CHK-01 contrast-class 清零或已留痕' }));
      }
    }
    if (!findings.length && pairs.length) findings.push(makeFinding('CHK-01', { severity: 'info', confidence: 'certain', rule: 'contrast', file: '.vismith/contract.json', line: 0, detail: 'contract 颜色配对共 ' + pairs.length + ' 组，全部 >= ' + th + ':1', fixHint: '', verify: '' }));
    return findings;
  }
  // no contract: line-level fg/bg pairing heuristic
  for (const f of ctx.files) {
    if (!STYLE_MARKUP_RE.test(f.rel)) continue;
    const lines = f.text.split('\n');
    let pairs = 0;
    for (let i = 0; i < lines.length && pairs < 50; i++) {
      const fg = /(?:^|[;{]\s*)color\s*:\s*(#[0-9a-fA-F]{3,8}\b|rgba?\([\d.,\s%]+\))/.exec(lines[i]);
      const bg = /background(?:-color)?\s*:\s*(#[0-9a-fA-F]{3,8}\b|rgba?\([\d.,\s%]+\))/.exec(lines[i]);
      if (fg && bg) {
        pairs++;
        const a = parseColor(fg[1]), b = parseColor(bg[1]);
        if (a && b) {
          const r = contrastRatio(a, b);
          if (r < 4.5) findings.push({ id: 'CHK-01', severity: 'warning', confidence: 'heuristic', rule: 'contrast', evidence: { file: f.rel, line: i + 1, detail: fg[1] + ' on ' + bg[1] + ' = ' + fmtRatio(r) + ' < 4.5:1（无契约，按行级配对推断）' }, fix_hint: '确认该处文本/背景组合；建立 contract 后可精确校验', verify: '提供 --contract 后重跑' });
        }
      }
    }
  }
  if (!ctx.contract) findings.push({ id: 'CHK-01', severity: 'info', confidence: 'certain', rule: 'contrast', evidence: { file: '-', line: 0, detail: '未提供 --contract，仅执行行级降级检查' }, fix_hint: '运行 contract.mjs init/extract 建立契约后精确校验', verify: '' });
  return findings;
}

// 在 :root / @theme 块内屏蔽 CSS 自定义属性（--foo: ...）声明值，避免非 tokens|theme|vars 文件名（如 globals.css）误报 CHK-02；
// 保留换行符以维持 lineOfIndex 精确行号，块内非自定义属性与普通选择器硬编码色仍正常检出。
function maskTokenBlockCustomProps(text) {
  if (!text || (!/:root\b/i.test(text) && !/@theme\b/i.test(text))) return text;
  const chars = text.split('');
  const len = text.length;
  const openRe = /(?:^|[}\s;{>])(?::root|@theme(?:\s+inline)?)\s*\{/gi;
  let m;
  while ((m = openRe.exec(text)) !== null) {
    const before = text.slice(0, m.index);
    if (before.lastIndexOf('/*') > before.lastIndexOf('*/')) continue;

    let i = m.index + m[0].length;
    let depth = 1;
    let quote = '';
    while (i < len && depth > 0) {
      const ch = text[i];
      if (quote) {
        if (ch === '\\' && i + 1 < len) { i += 2; continue; }
        if (ch === quote) quote = '';
        i++;
        continue;
      }
      if (ch === '/' && text[i + 1] === '*') {
        const end = text.indexOf('*/', i + 2);
        i = end >= 0 ? end + 2 : len;
        continue;
      }
      if (ch === '"' || ch === "'") { quote = ch; i++; continue; }
      if (ch === '{') { depth++; i++; continue; }
      if (ch === '}') { depth--; i++; continue; }

      if (depth === 1 && ch === '-' && text[i + 1] === '-') {
        const prev = i > 0 ? text[i - 1] : '';
        if (!prev || /[\s{;/]/.test(prev)) {
          const propMatch = /^--[A-Za-z0-9_-]+\s*:/.exec(text.slice(i));
          if (propMatch) {
            let j = i + propMatch[0].length;
            let pQuote = '';
            let pDepth = 0;
            while (j < len) {
              const c = text[j];
              if (pQuote) {
                if (c === '\\' && j + 1 < len) { j += 2; continue; }
                if (c === pQuote) pQuote = '';
                j++;
                continue;
              }
              if (c === '/' && text[j + 1] === '*') {
                const end = text.indexOf('*/', j + 2);
                j = end >= 0 ? end + 2 : len;
                continue;
              }
              if (c === '"' || c === "'") { pQuote = c; j++; continue; }
              if (c === '(') { pDepth++; j++; continue; }
              if (c === ')') { pDepth = Math.max(0, pDepth - 1); j++; continue; }
              if (pDepth === 0 && (c === ';' || c === '}')) break;
              j++;
            }
            for (let k = i + propMatch[0].length; k < j; k++) {
              if (chars[k] !== '\n') chars[k] = ' ';
            }
            i = j;
            continue;
          }
        }
      }
      i++;
    }
    openRe.lastIndex = i;
  }
  return chars.join('');
}

function ruleCHK02(ctx) {
  const findings = [];
  const scale = ctx.contract && ctx.contract.tokens && ctx.contract.tokens.spacing && Array.isArray(ctx.contract.tokens.spacing.scale) ? new Set(ctx.contract.tokens.spacing.scale.map(Number)) : null;
  for (const f of ctx.files) {
    if (scale && !isTokenDefFile(f.rel) && STYLE_MARKUP_RE.test(f.rel)) {
      let m0; SPACING_RE.lastIndex = 0;
      const off = [];
      while ((m0 = SPACING_RE.exec(f.text)) !== null) {
        if (!scale.has(parseFloat(m0[1]))) off.push({ v: m0[1], line: lineOfIndex(f.text, m0.index) });
        if (off.length >= 5) break;
      }
      if (off.length) findings.push({ id: 'CHK-02', severity: 'warning', confidence: 'certain', rule: 'magic-spacing', evidence: { file: f.rel, line: off[0].line, detail: off.length + ' 处间距不在 contract spacing.scale（如 ' + off.slice(0, 3).map((b) => b.v + 'px').join(', ') + '）' }, fix_hint: '使用 scale 内档位；确需新档位先入契约', verify: '重跑 checks.mjs，CHK-02 magic-spacing 清零' });
    }
    if (isTokenDefFile(f.rel)) continue;
    // v0.2：契约存在时，直接使用 Tailwind 原生调色板类 = off-token（E1: bg-emerald-600 逃逸案例）
    if (ctx.contract && MARKUP_RE.test(f.rel)) {
      let cm; TW_COLOR_CLASS_RE.lastIndex = 0;
      const raw = new Set();
      while ((cm = TW_COLOR_CLASS_RE.exec(f.text)) !== null) {
        if (!TW_NON_COLOR_MID.has(cm[1]) && TW_DEFAULT_PALETTE.has(cm[1])) raw.add(cm[1] + '-' + cm[2]);
        if (raw.size >= 8) break;
      }
      if (raw.size) findings.push(makeFinding('CHK-02', { severity: 'warning', confidence: 'heuristic', rule: 'off-token-color-class', file: f.rel, line: 0, detail: 'Tailwind 原生调色板类 ' + [...raw].slice(0, 6).join(', ') + '（契约已定义颜色体系时应走语义 token）', fixHint: '映射到 contract tokens（如 success/primary/ink 系）或在契约显式登记该色', verify: '重跑 checks.mjs，CHK-02 off-token-color-class 清零或记例外' }));
    }
    if (!WITH_JS_RE.test(f.rel)) continue;
    const scanText = maskTokenBlockCustomProps(f.text);
    let m, count = 0, firstLine = 0;
    HEX_RE.lastIndex = 0;
    while ((m = HEX_RE.exec(scanText)) !== null) {
      count++;
      if (!firstLine) firstLine = lineOfIndex(scanText, m.index);
      if (count > 200) break;
    }
    if (count > 0) findings.push({ id: 'CHK-02', severity: 'warning', confidence: 'certain', rule: 'hardcoded-color', evidence: { file: f.rel, line: firstLine, detail: count + ' 处硬编码颜色（首个位于此行）' }, fix_hint: '改用 contract tokens / 主题变量；例外记入 .vismith/exceptions.md', verify: '重跑 checks.mjs，CHK-02 计数下降或已豁免' });
  }
  return findings;
}

function ruleCHK03(ctx) {
  const base = (ctx.contract && ctx.contract.tokens && ctx.contract.tokens.spacing && ctx.contract.tokens.spacing.base) || 4;
  const findings = [];
  for (const f of ctx.files) {
    if (!STYLE_MARKUP_RE.test(f.rel)) continue;
    let m; SPACING_RE.lastIndex = 0;
    const bad = [];
    while ((m = SPACING_RE.exec(f.text)) !== null) {
      const v = parseFloat(m[1]);
      if (v % base !== 0) bad.push({ v, line: lineOfIndex(f.text, m.index) });
      if (bad.length >= 10) break;
    }
    if (bad.length) findings.push({ id: 'CHK-03', severity: 'warning', confidence: 'heuristic', rule: 'spacing-baseline', evidence: { file: f.rel, line: bad[0].line, detail: bad.length + ' 处间距非 ' + base + 'px 倍数（如 ' + bad.slice(0, 3).map((b) => b.v + 'px').join(', ') + '）' }, fix_hint: '对齐 spacing scale；确有意为之记入 exceptions', verify: '重跑 checks.mjs，CHK-03 通过' });
  }
  return findings;
}

function ruleCHK04(ctx) {
  const scale = ctx.contract && ctx.contract.tokens && ctx.contract.tokens.typography && ctx.contract.tokens.typography.scale;
  if (!Array.isArray(scale) || !scale.length) return [{ id: 'CHK-04', severity: 'info', confidence: 'certain', rule: 'type-scale', evidence: { file: '-', line: 0, detail: 'contract 未定义 typography.scale，跳过' }, fix_hint: '在 contract 中声明字号阶', verify: '' }];
  const allowed = new Set(scale.map(Number));
  const findings = [];
  for (const f of ctx.files) {
    if (isTokenDefFile(f.rel)) continue;
    if (!STYLE_MARKUP_RE.test(f.rel)) continue;
    let m; FONTSIZE_RE.lastIndex = 0;
    const bad = [];
    while ((m = FONTSIZE_RE.exec(f.text)) !== null) {
      if (!allowed.has(parseFloat(m[1]))) bad.push({ v: m[1], line: lineOfIndex(f.text, m.index) });
      if (bad.length >= 10) break;
    }
    if (bad.length) findings.push(makeFinding('CHK-04', { severity: 'warning', rule: 'type-scale', file: f.rel, line: bad[0].line, detail: bad.length + ' 处 font-size 不在 contract 阶梯（如 ' + bad.slice(0, 3).map((b) => b.v + 'px').join(', ') + '）', fixHint: '使用 scale 内字号；新档位先进契约再使用', verify: '重跑 checks.mjs，CHK-04 通过' }));
    // v0.2：Tailwind 字号类（text-lg=18px 等）对照阶梯（E1: text-lg 逃逸案例）
    if (MARKUP_RE.test(f.rel)) {
      let cm; TW_TEXT_CLASS_RE.lastIndex = 0;
      const cbad = [];
      while ((cm = TW_TEXT_CLASS_RE.exec(f.text)) !== null) {
        const px = TW_TEXT_SIZE[cm[1]];
        if (px && !allowed.has(px)) cbad.push({ v: 'text-' + cm[1] + '=' + px + 'px', line: lineOfIndex(f.text, cm.index) });
        if (cbad.length >= 10) break;
      }
      if (cbad.length) findings.push(makeFinding('CHK-04', { severity: 'warning', confidence: 'heuristic', rule: 'type-scale', file: f.rel, line: cbad[0].line, detail: 'Tailwind 字号类 ' + cbad.slice(0, 3).map((b) => b.v).join(', ') + ' 不在 contract 阶梯', fixHint: '改用阶梯内档位（如 text-base/text-xl），或先在契约 scale 登记该字号', verify: '重跑 checks.mjs，CHK-04 通过' }));
    }
  }
  return findings;
}

function ruleCHK05(ctx) {
  const interactiveRe = /<button|<a\s|@click|onClick|:hover|\.btn|role="button"/i;
  const focusRe = /:focus-visible|:focus-within|focus-visible:|focus:ring|focus-visible:ring|outline[^;]*focus/i;
  let interactive = null;
  const all = ctx.files.map((f) => f.text).join('\n');
  for (const f of ctx.files) {
    const idx = f.text.search(interactiveRe);
    if (idx >= 0) { interactive = { f, line: lineOfIndex(f.text, idx) }; break; }
  }
  if (!interactive) return [];
  if (focusRe.test(all)) return [];
  return [{ id: 'CHK-05', severity: 'error', confidence: 'heuristic', rule: 'focus-visible', evidence: { file: interactive.f.rel, line: interactive.line, detail: '存在交互元素但全部扫描文件中未见 :focus-visible / focus ring 方案' }, fix_hint: '为可聚焦元素添加可见焦点样式（tailwind: focus-visible:ring-2）', verify: '重跑 checks.mjs，CHK-05 通过' }];
}

function ruleCHK06(ctx) {
  const findings = [];
  for (const f of ctx.files) {
    if (!MARKUP_RE.test(f.rel)) continue;
    const lines = f.text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      let m = /<img(?![^>]*\balt\s*=)[^>]*>/i.exec(line);
      if (m) findings.push({ id: 'CHK-06', severity: 'error', confidence: 'certain', rule: 'img-alt', evidence: { file: f.rel, line: i + 1, detail: 'img 缺少 alt 属性' }, fix_hint: '补充 alt（装饰性图像用 alt=""）', verify: '重跑 checks.mjs' });
      if (/<div[^>]*\bonclick\b/i.test(line)) findings.push({ id: 'CHK-06', severity: 'error', confidence: 'certain', rule: 'clickable-div', evidence: { file: f.rel, line: i + 1, detail: 'div 绑定 onclick（不可聚焦/无语义）' }, fix_hint: '改用 button 或 role="button" + tabindex + 键盘事件', verify: '重跑 checks.mjs' });
      if (/<label(?![^>]*\bfor\b)[^>]*>\s*<\/label>/i.test(line)) findings.push({ id: 'CHK-06', severity: 'error', confidence: 'certain', rule: 'empty-label', evidence: { file: f.rel, line: i + 1, detail: '空 label 且无 for 关联' }, fix_hint: '补 for 指向输入 id，或包裹控件并写标签文本', verify: '重跑 checks.mjs' });
    }
  }
  return findings;
}

function ruleCHK07(ctx) {
  const findings = [];
  const widthRe = /(?:^|[^-])width\s*:\s*(\d{3,})px/gi;
  for (const f of ctx.files) {
    if (!STYLE_MARKUP_RE.test(f.rel)) continue;
    let m; widthRe.lastIndex = 0;
    while ((m = widthRe.exec(f.text)) !== null) {
      const line = f.text.slice(Math.max(0, m.index - 200), m.index + 200);
      if (!/min-width|max-width/i.test(line)) {
        findings.push({ id: 'CHK-07', severity: 'info', confidence: 'heuristic', rule: 'fixed-width', evidence: { file: f.rel, line: lineOfIndex(f.text, m.index), detail: '固定宽 ' + m[1] + 'px 且邻近无 min/max-width' }, fix_hint: '窄屏溢出风险：考虑 max-width 或响应式宽度', verify: '缩窄视口验证无横向滚动' });
      }
      if (findings.length >= 20) return findings;
    }
  }
  return findings;
}

// v0.2 新规则
function ruleCHK08(ctx) {
  const motionRe = /animate-(?:pulse|bounce|spin|ping)|transition-(?:all|colors|opacity|transform)|animation\s*:|@keyframes/i;
  const reducedRe = /motion-reduce|motion-safe|prefers-reduced-motion/i;
  const all = ctx.files.map((f) => f.text).join('\n');
  if (!motionRe.test(all) || reducedRe.test(all)) return [];
  const f = ctx.files.find((x) => motionRe.test(x.text));
  return [makeFinding('CHK-08', { severity: 'info', rule: 'reduced-motion', file: f.rel, line: 0, detail: '存在动效但未提供 prefers-reduced-motion 适配', fixHint: '动效处加 motion-reduce: 变体或媒体查询降级', verify: '重跑 checks.mjs，CHK-08 通过' })];
}

function ruleCHK09(ctx) {
  const findings = [];
  for (const f of ctx.files) {
    if (!MARKUP_RE.test(f.rel)) continue;
    const isHtmlDoc = /\.html?$/i.test(f.rel);
    let prev = 0;
    const lines = f.text.split('\n');
    const hRe = /<(h[1-6])(?:\s|>|\/)/gi;
    for (let i = 0; i < lines.length; i++) {
      hRe.lastIndex = 0;
      let m;
      while ((m = hRe.exec(lines[i])) !== null) {
        const lv = parseInt(m[1][1], 10);
        if (prev === 0 && lv !== 1 && isHtmlDoc) findings.push(makeFinding('CHK-09', { severity: 'warning', rule: 'heading-order', file: f.rel, line: i + 1, detail: '首个标题为 h' + lv + '（文档级页面应以 h1 锚定）', fixHint: '主标题用 h1；纯片段文档除外', verify: '重跑 checks.mjs，CHK-09 通过' }));
        else if (prev && lv - prev > 1) findings.push(makeFinding('CHK-09', { severity: 'warning', rule: 'heading-order', file: f.rel, line: i + 1, detail: 'h' + prev + ' → h' + lv + ' 层级跳跃', fixHint: '补齐中间层级或修正标签', verify: '重跑 checks.mjs，CHK-09 通过' }));
        prev = lv;
        if (findings.length >= 10) return findings;
      }
    }
  }
  return findings;
}

function ruleCHK10(ctx) {
  for (const f of ctx.files) {
    if (!/\.html$/i.test(f.rel)) continue;
    const idx = f.text.search(/<html/i);
    if (idx >= 0 && !/<html[^>]*\blang\s*=\s*["'][a-z]{2}(?:-[A-Za-z]{2,4})?["']/i.test(f.text)) {
      return [makeFinding('CHK-10', { severity: 'error', confidence: 'certain', rule: 'html-lang', file: f.rel, line: lineOfIndex(f.text, idx), detail: '<html> 缺少 lang 属性（屏幕阅读器发音依赖）', fixHint: '加 lang="zh-CN" / lang="en" 等', verify: '重跑 checks.mjs，CHK-10 通过' })];
    }
  }
  return [];
}

// ---------------- CHK-11 命名长相 + 模板默认方向（v0.4，P0-4）----------------
// 机制借鉴 hallmark gate 65（三轴同时成立才报；处置顺序：先强调色→再纸面→后标题字）与 impeccable 的产物校准做法；
// 实现与阈值均为自写，并在本仓库真实产物上校准（showcase 3 份 + 两组 baseline 6 份 + E5 16 份）：
//   命中"纸墨朱砂"的 8 份：纸面 H 81–95（L 0.93–0.99，C 0.009–0.021），强调色 H 27–35（C 0.136–0.211）。
// 纸面：L ≥ 0.90 且 C ≥ 0.006 且 55 ≤ H ≤ 110 —— 浅、微暖、偏黄（奶白/米白/象牙/亚麻到 CSS beige H≈107，上界 110 即为覆盖它）；
//   冷灰白 #F8FAFC（C 0.003）、近白 #FBFAF7（C 0.004）不命中；H ≥ 114 的青灰/抹茶纸（E5 C-P2a #E9EAE4）视为另一种材料。
// 强调色：C ≥ 0.08 且 20 ≤ H ≤ 55 —— 朱砂/赭红/陶土到焦赭（amber-700 H49）；玫红/砖红（H 16–18）与琥珀黄（H ≥ 58）不算。
// 已知误报方向：品牌主色本身是正红（H≈27 与朱砂不可分）→ 靠留痕豁免出口，不靠阈值。
const NAMED_LOOK = { paper: { L: 0.9, C: 0.006, H0: 55, H1: 110 }, accent: { C: 0.08, H0: 20, H1: 55 } };
// 高对比 display 衬线 + 中文宋体类；名单外的 Georgia/Times/Iowan 等靠通用族 serif 兜底规则接住
const SERIF_FAMILY_RE = /playfair|cormorant|fraunces|instrument serif|newsreader|dm serif|bodoni|moda|didot|garamond|caslon|baskerville|lora|crimson|source serif|spectral|literata|merriweather|prata|marcellus|cinzel|cardo|noto serif|source han serif|思源宋体|宋体|songti|simsun|stsong|ming|明体|mincho|myeongjo|batang/;
// 首字族是明显黑体/系统体/等宽时，serif 兜底不算衬线（如 Bahnschrift…,STSong,SimSun,serif 实际渲染为黑体）
const NOT_SERIF_FIRST_RE = /sans|system|segoe ui|pingfang|yahei|hiragino|^inter|roboto|helvetica|arial|bahnschrift|franklin|verdana|tahoma|calibri|aptos|candara|corbel|mono|consolas|menlo|cascadia|courier|symbol/;
const LEGACY_TEMPLATE_DIRECTION = '简洁数据密集型；低饱和主色 + 高对比数据色';
const TEMPLATE_PRIMARY = '#2563eb';
const LITERAL_COLOR_RE = /^(#[0-9a-f]{3,8}|rgba?\(|hsla?\(|oklch\()/i;
const PAPER_VAR_RES = [/^paper$/, /^page$/, /^bg$/, /^background$/, /^surface$/, /^canvas$/, /^(color-)?(paper|page|bg|background|surface|canvas)$/, /paper|page|surface|canvas|background/];
const PAPER_VAR_SKIP_RE = /card|panel|raised|sunken|sheet|alt|deep|muted|hover|border|line|overlay|popover|modal|_[2-9]$|-[2-9]$/;
const ACCENT_VAR_RES = [/^accent$/, /^primary$/, /^(color-)?(brand|vermilion|cinnabar|red|seal|stamp)$/, /^(color-)?accent(-color)?$/, /^(color-)?primary$/, /highlight|emphasis|theme/];
const ACCENT_VAR_SKIP_RE = /soft|text|on-|dark|light|deep|hover|_[2-9]$|-[2-9]$/;
const DISPLAY_VAR_RE = /^(font-display|display-font|display|heading-font|font-heading|heading|title-font|font-title|font-serif|serif|headline)$/;
const NAMED_LOOK_FIX = '疑似已花掉的默认长相：页面干净，却看不出有人为这个产品做过方向决定。按顺序只动一个轴即可离开：① 先换强调色——离开 C≥0.08、色相 20–55 的朱砂/赭红/陶土带（改墨青、钴蓝、深绿，或把强调降为墨色）；② 再换纸面——离开 L≥0.90、色相 55–110 的浅暖黄（改冷灰白、深底或有色纸）；③ 最后换标题字——离开衬线名单（改黑体、等宽或几何无衬线）。brief 确实要求这种材料（出版社、酒庄、真实品牌资产）则在 .vismith/rules.json 写 {"CHK-11":{"files":["**/contract.json"],"reason":"≥12 字的具体依据","evidence":"brief 原文或品牌手册位置"}} 留痕豁免——可凭理由豁免，不允许静默存在';

function familiesOf(stack) {
  return String(stack || '').split(',').map((p) => p.replace(/^["']+|["']+$/g, '').trim().toLowerCase()).filter(Boolean);
}

function firstFamilyOf(stack) { return String(stack || '').split(',')[0].replace(/^["']+|["']+$/g, '').trim(); }

function displaySerifHit(stack) {
  const parts = familiesOf(stack);
  if (!parts.length) return false;
  if (parts[0] === 'serif' || SERIF_FAMILY_RE.test(parts[0])) return true;
  return parts[parts.length - 1] === 'serif' && !parts.includes('sans-serif') && !NOT_SERIF_FIRST_RE.test(parts[0]);
}

function isNamedPaper(o) { return !!(o && o.L >= NAMED_LOOK.paper.L && o.C >= NAMED_LOOK.paper.C && o.H >= NAMED_LOOK.paper.H0 && o.H <= NAMED_LOOK.paper.H1); }
function isNamedAccent(o) { return !!(o && o.C >= NAMED_LOOK.accent.C && o.H >= NAMED_LOOK.accent.H0 && o.H <= NAMED_LOOK.accent.H1); }

// 三轴评估 → findings。P/A/F 全中 = warning（reflex，可留痕豁免）；中两条 = info（距命名长相一步）
function namedLookFindings(paper, accent, display, file) {
  const po = paper ? toOklch(paper.raw) : null, ao = accent ? toOklch(accent.raw) : null;
  const P = isNamedPaper(po), A = isNamedAccent(ao), F = displaySerifHit(display && display.raw);
  const axes = 'paper ' + (paper ? paper.key + ' ' + paper.raw + ' ' + fmtOklch(po) : '未登记') + ' · accent ' + (accent ? accent.key + ' ' + accent.raw + ' ' + fmtOklch(ao) : '未登记') + ' · display ' + (display && display.raw ? '"' + firstFamilyOf(display.raw) + '"' + (displaySerifHit(display.raw) ? '（衬线）' : '') : '未登记');
  const line = (paper && paper.line) || 0;
  if (P && A && F) return [makeFinding('CHK-11', { severity: 'warning', confidence: 'heuristic', rule: 'named-look', file, line, detail: '命中命名长相（暖米色纸 + 衬线大标题 + 赭红/朱红强调，三轴同时成立）：' + axes, fixHint: NAMED_LOOK_FIX, verify: '重跑 checks.mjs，CHK-11 named-look 清零，或已在 .vismith/rules.json 留痕豁免（降为 info）' })];
  const hits = [P && '纸面', A && '强调色', F && '标题字'].filter(Boolean);
  if (hits.length === 2) return [makeFinding('CHK-11', { severity: 'info', confidence: 'certain', rule: 'named-look', file, line, detail: '距命名长相一步（已命中 ' + hits.join('、') + ' 两轴）：' + axes + ' —— 再换掉其中一轴，避免三轴同时落回默认长相', fixHint: '处置顺序同上：先强调色，再纸面，最后标题字', verify: '' })];
  return [];
}

// CHK-11b 模板默认方向：direction 为空 / 等于旧模板文案 / 标题字与主色同时仍是模板默认
function templateDefaultDirection(contract) {
  if (!contract) return [];
  const direction = String((contract.style && contract.style.direction) || '').trim();
  const display = String((contract.tokens && contract.tokens.typography && contract.tokens.typography.display) || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const primary = String((contract.tokens && contract.tokens.colors && contract.tokens.colors.primary) || '').trim().toLowerCase();
  const displayDefault = display === '' || display === 'inter, system-ui, sans-serif';
  const tokensDefault = displayDefault && primary === TEMPLATE_PRIMARY;
  if (direction === '' || direction === LEGACY_TEMPLATE_DIRECTION) {
    const why = direction === '' ? 'style.direction 为空' : 'style.direction 仍是旧模板文案"' + LEGACY_TEMPLATE_DIRECTION + '"';
    return [makeFinding('CHK-11', { severity: 'warning', confidence: 'certain', rule: 'template-default-direction', file: '.vismith/contract.json', line: 0, detail: '契约仍是模板默认值，方向尚未真正决定：' + why + (tokensDefault ? '；typography.display 与 primary 也仍是模板默认' : ''), fixHint: '走 generate §1：先弃用第一联想，列 5–6 个候选，node scripts/direction.mjs roll 抽签后只固化被指派方向，把五行写回 style.direction，再据此定标题字与主色（不给默认推荐）', verify: '重跑 checks.mjs，CHK-11 template-default-direction 清零且 contract.mjs validate 通过' })];
  }
  if (tokensDefault) return [makeFinding('CHK-11', { severity: 'warning', confidence: 'certain', rule: 'template-default-direction', file: '.vismith/contract.json', line: 0, detail: '方向已写回，但契约的标题字与主色仍是模板默认值（typography.display 为空或 Inter，primary 为 #2563EB），方向尚未落到 tokens', fixHint: '按 style.direction 定 typography.display（纸面与墨色、标题字声部、强调色带）与 colors.primary；起步数值只作数值，不作方向', verify: '重跑 checks.mjs，CHK-11 template-default-direction 清零' })];
  return [];
}

// ---- 静态模式（无契约）：只从样式表可靠取值；取不到就 info 跳过，不制造误报 ----
function styleBlocks(files) {
  const out = [];
  for (const f of files) {
    if (/\.(css|scss|less|sass)$/i.test(f.rel)) out.push({ rel: f.rel, text: f.text, startLine: 1 });
    else if (/\.(html?|vue|svelte|astro|jsx|tsx)$/i.test(f.rel)) {
      const re = /<style[^>]*>([\s\S]*?)<\/style>/gi; let m;
      while ((m = re.exec(f.text)) !== null) { const base = m.index + m[0].length - m[1].length - 8; out.push({ rel: f.rel, text: m[1], startLine: lineOfIndex(f.text, base) }); }
    }
  }
  return out;
}

// 自定义属性必须位于声明块内：前面是 { ; 或空白，避免把 .btn--paper:hover 这类选择器当成变量
function collectCssVars(blocks) {
  const vars = new Map(); // name -> { raw, rel, line }
  for (const b of blocks) {
    // 前导符用 lookbehind 而非消耗匹配，否则同一行内第二个变量（;--red:…）会丢掉前导 ; 
    const re = /(?:^|(?<=[{\s;]))--([A-Za-z0-9_-]+)\s*:\s*([^;{}]+);/gm; let m;
    while ((m = re.exec(b.text)) !== null) {
      const raw = m[2].trim(); const prev = vars.get(m[1]);
      // 字面量优先：先遇到的 var()/gradient 等非字面量不让位给后面的真实色值
      if (!prev || (!LITERAL_COLOR_RE.test(prev.raw) && LITERAL_COLOR_RE.test(raw))) vars.set(m[1], { raw, rel: b.rel, line: b.startLine - 1 + lineOfIndex(b.text, m.index) });
    }
  }
  return vars;
}

// 沿 var(--x) 链取最终值；返回 { raw, rel, line } 或 null
function resolveCssRef(value, vars) {
  let s = String(value || '').replace(/!important/ig, '').trim();
  let prov = null;
  for (let i = 0; i < 5; i++) {
    const m = /^var\(\s*--([A-Za-z0-9_-]+)\s*(?:,[^)]*)?\)$/i.exec(s);
    if (!m) break;
    const v = vars.get(m[1]);
    if (!v) return null;
    s = v.raw; prov = v;
  }
  return s ? { raw: s, rel: prov && prov.rel, line: prov && prov.line } : null;
}

function literalColor(ref) { return ref && LITERAL_COLOR_RE.test(ref.raw) ? ref : null; }

function pickPaperStatic(blocks, vars, files) {
  for (const b of blocks) {
    const re = /(?:^|[}\s,])(?:html|body)\s*(?:,[^{]*)?\{([^}]*)\}/g; let m;
    while ((m = re.exec(b.text)) !== null) {
      const bg = /background(?:-color)?\s*:\s*([^;]+)/.exec(m[1]);
      if (!bg) continue;
      const r = literalColor(resolveCssRef(bg[1], vars));
      if (r) return { raw: r.raw, rel: r.rel || b.rel, line: r.line || 0, key: 'body{background}' };
    }
  }
  for (const f of files) {
    if (!/\.html?$/i.test(f.rel)) continue;
    const bm = /<body[^>]*\bstyle\s*=\s*["']([^"']*)["']/i.exec(f.text);
    if (bm) { const bg = /background(?:-color)?\s*:\s*([^;]+)/.exec(bm[1]); if (bg && LITERAL_COLOR_RE.test(bg[1].trim())) return { raw: bg[1].trim(), rel: f.rel, line: lineOfIndex(f.text, bm.index), key: 'body[style]' }; }
    const tb = /<body[^>]*\sbg-\[(#[0-9a-fA-F]{3,8})\]/.exec(f.text);
    if (tb) return { raw: tb[1], rel: f.rel, line: lineOfIndex(f.text, tb.index), key: 'body.bg-[]' };
  }
  for (const re of PAPER_VAR_RES) for (const [name, v] of vars) {
    const n = name.toLowerCase();
    if (re.test(n) && !PAPER_VAR_SKIP_RE.test(n)) { const r = literalColor(resolveCssRef(v.raw, vars)); if (r) return { raw: r.raw, rel: r.rel || v.rel, line: r.line || v.line, key: '--' + name }; }
  }
  return null;
}

function pickAccentStatic(blocks, vars) {
  for (const re of ACCENT_VAR_RES) for (const [name, v] of vars) {
    const n = name.toLowerCase();
    if (re.test(n) && !ACCENT_VAR_SKIP_RE.test(n)) { const r = literalColor(resolveCssRef(v.raw, vars)); if (r) return { raw: r.raw, rel: r.rel || v.rel, line: r.line || v.line, key: '--' + name }; }
  }
  return null;
}

function pickDisplayStatic(blocks, vars, files) {
  for (const b of blocks) {
    const re = /(?:^|[}\s,])h1\s*(?:,[^{]*)?\{([^}]*)\}/g; let m;
    while ((m = re.exec(b.text)) !== null) {
      const ff = /font-family\s*:\s*([^;]+)/.exec(m[1]);
      if (!ff) continue;
      const r = resolveCssRef(ff[1], vars);
      if (r) return { raw: r.raw, rel: r.rel || b.rel, line: r.line || b.startLine - 1 + lineOfIndex(b.text, m.index), key: 'h1{font-family}' };
    }
  }
  for (const f of files) {
    if (!/\.html?$/i.test(f.rel)) continue;
    const tag = /<h1([^>]*)>/i.exec(f.text);
    if (!tag || /style\s*=/i.test(tag[1])) continue;
    const cls = /class\s*=\s*["']([^"']*)["']/i.exec(tag[1]);
    if (!cls) continue;
    // 只认简单类名的字面规则（.hero-title { font-family: ... }），Tailwind 工具类不在此列
    for (const c of cls[1].split(/\s+/).filter((x) => /^[A-Za-z_][A-Za-z0-9_-]*$/.test(x))) {
      for (const b of blocks) {
        const cre = new RegExp('(?:^|[}\\s,])\\.' + c.replace(/[^A-Za-z0-9_-]/g, '') + '\\s*(?:,[^{]*)?\\{([^}]*)\}');
        const cm = cre.exec(b.text);
        if (!cm) continue;
        const ff = /font-family\s*:\s*([^;]+)/.exec(cm[1]);
        if (!ff) continue;
        const r = resolveCssRef(ff[1], vars);
        if (r) return { raw: r.raw, rel: r.rel || b.rel, line: r.line || b.startLine - 1 + lineOfIndex(b.text, cm.index), key: '.' + c + '{font-family}' };
      }
    }
  }
  for (const [name, v] of vars) {
    if (DISPLAY_VAR_RE.test(name.toLowerCase())) { const r = resolveCssRef(v.raw, vars); if (r) return { raw: r.raw, rel: r.rel || v.rel, line: r.line || v.line, key: '--' + name }; }
  }
  // h1 无自有规则时继承 body 字体
  for (const b of blocks) {
    const re = /(?:^|[}\s,])body\s*(?:,[^{]*)?\{([^}]*)\}/g; let m;
    while ((m = re.exec(b.text)) !== null) {
      const ff = /font-family\s*:\s*([^;]+)/.exec(m[1]);
      if (!ff) continue;
      const r = resolveCssRef(ff[1], vars);
      if (r) return { raw: r.raw, rel: r.rel || b.rel, line: r.line || 0, key: 'body{font-family}→h1 继承' };
    }
  }
  return null;
}

function namedLookStatic(files) {
  const blocks = styleBlocks(files);
  if (!blocks.length) return [makeFinding('CHK-11', { severity: 'info', confidence: 'certain', rule: 'named-look', file: '-', line: 0, detail: '无契约且无样式表可读，跳过命名长相判定', fixHint: '提供 --contract 或样式文件后重跑', verify: '' })];
  const vars = collectCssVars(blocks);
  const paper = pickPaperStatic(blocks, vars, files);
  const accent = pickAccentStatic(blocks, vars);
  const display = pickDisplayStatic(blocks, vars, files);
  const file = (paper && paper.rel) || blocks[0].rel;
  const missing = [!paper && '纸面', !accent && '强调色', !display && '标题字'].filter(Boolean);
  if (missing.length === 1 && !display && isNamedPaper(toOklch(paper.raw)) && isNamedAccent(toOklch(accent.raw))) {
    return [makeFinding('CHK-11', { severity: 'info', confidence: 'certain', rule: 'named-look', file, line: paper.line, detail: '纸面与强调色已命中命名长相，但标题字未能从样式表可靠识别（未见 h1 font-family 字面量或 font-display 变量），不报 warning：paper ' + paper.raw + ' ' + fmtOklch(toOklch(paper.raw)) + ' · accent ' + accent.raw + ' ' + fmtOklch(toOklch(accent.raw)), fixHint: '提供 --contract 可精确校验标题字轴', verify: '' })];
  }
  if (missing.length) return [makeFinding('CHK-11', { severity: 'info', confidence: 'certain', rule: 'named-look', file, line: 0, detail: '无契约，样式表未能可靠取到 ' + missing.join('、') + '，跳过命名长相判定（不制造误报）', fixHint: '提供 --contract 可按 tokens 精确校验', verify: '' })];
  return namedLookFindings(paper, accent, display, file);
}

function ruleCHK11(ctx) {
  const findings = templateDefaultDirection(ctx.contract);
  if (ctx.contract) {
    const c = ctx.contract.tokens && ctx.contract.tokens.colors || {};
    const ty = ctx.contract.tokens && ctx.contract.tokens.typography || {};
    const paperVal = [c.surface_page, c.page, c.background, c.bg, c.canvas, c.surface].find((v) => typeof v === 'string' && v.trim());
    const paperKey = paperVal ? ['surface_page', 'page', 'background', 'bg', 'canvas', 'surface'].find((k) => c[k] === paperVal) : null;
    const accentVal = [c.accent, c.primary].find((v) => typeof v === 'string' && v.trim());
    const accentKey = accentVal === undefined ? null : (typeof c.accent === 'string' && c.accent.trim() ? 'accent' : 'primary');
    const displayVal = typeof ty.display === 'string' && ty.display.trim() ? ty.display.trim() : '';
    const missing = [!paperVal && 'tokens.colors.surface', !accentVal && 'tokens.colors.accent/primary', !displayVal && 'tokens.typography.display'].filter(Boolean);
    // 模板默认方向已报时不再叠加"未登记"提示，避免同一件事说两遍
    if (missing.length) return findings.length ? findings : findings.concat([makeFinding('CHK-11', { severity: 'info', confidence: 'certain', rule: 'named-look', file: '.vismith/contract.json', line: 0, detail: '契约未登记 ' + missing.join('、') + '，无法判定命名长相，跳过', fixHint: '按 references/contract.md 把纸面、强调色、标题字登记进契约后再跑', verify: '' })]);
    const paper = paperVal && toOklch(paperVal) ? { raw: paperVal, key: paperKey, line: 0 } : null;
    const accent = accentVal && toOklch(accentVal) ? { raw: accentVal, key: accentKey, line: 0 } : null;
    return findings.concat(namedLookFindings(paper, accent, { raw: displayVal }, '.vismith/contract.json'));
  }
  return findings.concat(namedLookStatic(ctx.files));
}

// ---------------- CHK-12 DOM 静态引用一致性（E5 p05 教训：getElementById('x') 误写为 class="x"）----------------
function ruleCHK12(ctx) {
  const ids = new Set();
  const classes = new Set();
  for (const f of ctx.files) {
    if (!MARKUP_RE.test(f.rel)) continue;
    let m;
    const idRe = /\bid\s*=\s*["']([A-Za-z_][A-Za-z0-9_-]*)["']/g;
    while ((m = idRe.exec(f.text)) !== null) ids.add(m[1]);
    const clsRe = /\bclass(?:Name)?\s*=\s*["']([^"']+)["']/g;
    while ((m = clsRe.exec(f.text)) !== null) {
      for (const c of m[1].split(/\s+/)) if (c) classes.add(c);
    }
  }
  if (!classes.size) return [];
  const findings = [];
  const seen = new Set();
  const refRe = /(?:document\.getElementById|\$\s*)\(\s*['"]([A-Za-z_][A-Za-z0-9_-]*)['"]\s*\)/g;
  for (const f of ctx.files) {
    if (!WITH_JS_RE.test(f.rel)) continue;
    refRe.lastIndex = 0;
    let m;
    while ((m = refRe.exec(f.text)) !== null) {
      const name = m[1];
      if (!ids.has(name) && classes.has(name) && !seen.has(f.rel + ':' + name)) {
        seen.add(f.rel + ':' + name);
        findings.push(makeFinding('CHK-12', {
          severity: 'warning', confidence: 'heuristic', rule: 'dom-ref-mismatch',
          file: f.rel, line: lineOfIndex(f.text, m.index),
          detail: `脚本按 id 查找 "${name}"，但标记中未见 id="${name}"，却存在同名 class="${name}"（高概率运行时返回 null 导致脚本崩溃）`,
          fixHint: `确认目标元素应补 id="${name}"，或改用 querySelector('.${name}')`,
          verify: '修复后重跑 checks.mjs，并运行 capture.mjs 确认无运行时报错'
        }));
        if (findings.length >= 10) return findings;
      }
    }
  }
  return findings;
}

// ---------------- CHK-13 视觉工艺反模式（Craft Floor tells：粗彩左边框 / 编号戏服 / 重边框叠阴影）----------------
function colorAlpha(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 1;
  if (s === 'transparent') return 0;
  const rgba = /^rgba?\([^,]+,[^,]+,[^,]+,\s*([\d.]+%?)\s*\)$/.exec(s);
  if (rgba) return rgba[1].endsWith('%') ? parseFloat(rgba[1]) / 100 : parseFloat(rgba[1]);
  const hsla = /^hsla?\([^,]+,[^,]+,[^,]+,\s*([\d.]+%?)\s*\)$/.exec(s);
  if (hsla) return hsla[1].endsWith('%') ? parseFloat(hsla[1]) / 100 : parseFloat(hsla[1]);
  const slash = /\/\s*([\d.]+%?)\s*\)$/.exec(s);
  if (slash) return slash[1].endsWith('%') ? parseFloat(slash[1]) / 100 : parseFloat(slash[1]);
  if (s[0] === '#') {
    const h = s.slice(1);
    if (h.length === 4 && /^[0-9a-f]+$/.test(h)) return parseInt(h[3] + h[3], 16) / 255;
    if (h.length === 8 && /^[0-9a-f]+$/.test(h)) return parseInt(h.slice(6, 8), 16) / 255;
  }
  return 1;
}

function splitTopLevelCommas(s) {
  const out = [];
  let depth = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '(') depth++;
    else if (ch === ')' && depth > 0) depth--;
    else if (ch === ',' && depth === 0) { out.push(s.slice(start, i)); start = i + 1; }
  }
  out.push(s.slice(start));
  return out;
}

function isHeavyBorderColor(colorExpr, width, vars) {
  const expr = String(colorExpr || '').replace(/!important/ig, '').trim();
  if (!expr || /^(?:none|transparent)$/i.test(expr)) return false;
  if (/^var\(\s*--/i.test(expr)) {
    const resolved = resolveCssRef(expr, vars);
    if (!resolved) return true;
    if (/^(?:none|transparent)$/i.test(resolved.raw)) return false;
    const a = colorAlpha(resolved.raw);
    return width > 1 ? a >= 0.2 : a >= 0.25;
  }
  if (/^#[0-9a-f]{3,8}$/i.test(expr)) {
    const a = colorAlpha(expr);
    return width > 1 ? a >= 0.2 : a >= 0.25;
  }
  if (/^(?:rgba?|hsla?|oklch)\(/i.test(expr)) {
    const a = colorAlpha(expr);
    return width > 1 ? a >= 0.25 : a >= 0.35;
  }
  return false;
}

function hasHeavyBorder(body, vars) {
  const declRe = /(?:^|[;\s])border\s*:\s*([^;{}]+)/gi;
  let m;
  while ((m = declRe.exec(body)) !== null) {
    let val = m[1].replace(/!important/ig, '').trim();
    if (/^var\(\s*--[A-Za-z0-9_-]*border[A-Za-z0-9_-]*\s*(?:,[^)]*)?\)$/i.test(val)) {
      const resolved = resolveCssRef(val, vars);
      if (!resolved) return true;
      val = resolved.raw.trim();
    }
    const sm = /^([1-9]\d*(?:\.\d+)?)px\s+solid\s+(.+)$/i.exec(val);
    if (!sm) continue;
    const width = parseFloat(sm[1]);
    if (width >= 1 && isHeavyBorderColor(sm[2], width, vars)) return true;
  }
  return false;
}

function hasHeavyShadow(body, vars) {
  const declRe = /(?:^|[;\s])box-shadow\s*:\s*([^;{}]+)/gi;
  let m;
  while ((m = declRe.exec(body)) !== null) {
    let val = m[1].replace(/!important/ig, '').trim();
    if (/^var\(\s*--/i.test(val)) {
      const resolved = resolveCssRef(val, vars);
      if (!resolved) continue;
      val = resolved.raw.trim();
    }
    if (!val || /^none$/i.test(val)) continue;
    for (const rawLayer of splitTopLevelCommas(val)) {
      const layer = rawLayer.trim();
      if (!layer || /\binset\b/i.test(layer)) continue;
      const stripped = layer
        .replace(/(?:rgba?|hsla?|oklch|var)\([^)]*\)/gi, ' ')
        .replace(/#[0-9a-f]{3,8}\b/gi, ' ');
      const nums = [];
      for (const tok of stripped.split(/\s+/)) {
        const lm = /^(-?\d+(?:\.\d+)?)(px)?$/i.exec(tok);
        if (lm && (lm[2] || lm[1] === '0')) nums.push(parseFloat(lm[1]));
      }
      if (nums.length < 2) continue;
      const maxOffset = Math.max(Math.abs(nums[0]), Math.abs(nums[1]));
      const blur = nums.length >= 3 ? Math.abs(nums[2]) : 0;
      if ((maxOffset >= 2 && blur >= 4) || (blur <= 3 && maxOffset >= 3)) return true;
    }
  }
  return false;
}

const SIDE_STRIPE_QUOTE_SEL_RE = /(?:^|[\s>+~,:])(?:blockquote|pre|code)(?=$|[\s>+~,.#:\[])|\.(?:[a-z0-9_-]*-)?(?:blockquote|quote|pull-?quote|code-?gutter|gutter|line-?numbers?)(?:-[a-z0-9_-]*)?(?=$|[\s>+~,.#:\[])/i;
const SIDE_STRIPE_CARD_SEL_RE = /(?:\.|#)(?:[a-z0-9_-]*-)?(?:card|panel|alert|callout|banner|notice|toast|widget|tile|kpi|stat|metric)(?:-[a-z0-9_-]*)?(?=$|[\s>+~,.#:\[])/i;

function hasPositiveBorderRadius(body, vars) {
  const re = /(?:^|[;\s])border(?:-(?:top|bottom)-(?:left|right))?-radius\s*:\s*([^;{}]+)/gi;
  let m;
  let positive = false;
  while ((m = re.exec(body)) !== null) {
    let val = m[1].replace(/!important/ig, '').trim();
    if (/^var\(\s*--/i.test(val)) {
      const resolved = resolveCssRef(val, vars);
      if (resolved) val = resolved.raw.trim();
      else {
        positive = !/radius-none|radius-0\b/i.test(val);
        continue;
      }
    }
    if (!val || /^(?:none|initial|unset|inherit)$/i.test(val)) {
      positive = false;
      continue;
    }
    const nums = val.match(/-?\d*\.?\d+/g);
    positive = !!(nums && nums.some((n) => parseFloat(n) > 0));
  }
  return positive;
}

function isCssSideStripeOffender(sel, body, vars) {
  const parts = splitTopLevelCommas(sel).map((s) => s.trim()).filter(Boolean);
  if (parts.length && parts.every((p) => SIDE_STRIPE_QUOTE_SEL_RE.test(p) && !SIDE_STRIPE_CARD_SEL_RE.test(p))) {
    return false;
  }
  if (parts.some((p) => SIDE_STRIPE_CARD_SEL_RE.test(p))) return true;
  return hasPositiveBorderRadius(body, vars);
}

function hasPositiveTwRounded(scope) {
  const re = /(?:^|[\s"'`{:])rounded(?:-([a-z0-9[\].%-]+))?(?=$|[\s"'`}])/gi;
  let m;
  let positive = false;
  while ((m = re.exec(scope)) !== null) {
    const suf = (m[1] || '').toLowerCase();
    if (!suf) { positive = true; continue; }
    if (/(?:^|-)none$/.test(suf)) { positive = false; continue; }
    if (/^\[(?:0(?:px|rem|em|%)?)+\]$/.test(suf)) { positive = false; continue; }
    if (/^(?:[trblse]{1,2}-)?(?:xs|sm|md|lg|xl|2xl|3xl|full|\[[1-9][^\]]*\]|\[0?\.[0-9]*[1-9][^\]]*\])$/.test(suf)) {
      positive = true;
    }
  }
  return positive;
}

function extractEnclosingTag(text, idx) {
  const minStart = Math.max(0, idx - 600);
  let openIdx = -1;
  for (let i = idx; i >= minStart; i--) {
    const ch = text[i];
    if (ch === '>' && (i === 0 || text[i - 1] !== '=')) return null;
    if (ch === '<') { openIdx = i; break; }
  }
  if (openIdx < 0) return null;
  const tagMatch = /^<([A-Za-z][A-Za-z0-9:_-]*)\b/.exec(text.slice(openIdx, openIdx + 80));
  if (!tagMatch) return null;
  const maxEnd = Math.min(text.length, idx + 600);
  let closeIdx = maxEnd - 1;
  for (let i = idx; i < maxEnd; i++) {
    if (text[i] === '>' && (i === 0 || text[i - 1] !== '=')) { closeIdx = i; break; }
  }
  return { tag: tagMatch[1].toLowerCase(), raw: text.slice(openIdx, closeIdx + 1) };
}

function isTwSideStripeOffender(text, idx, vars) {
  const enclosing = extractEnclosingTag(text, idx);
  const tag = enclosing ? enclosing.tag : '';
  if (tag === 'blockquote' || tag === 'pre' || tag === 'code') return false;
  let scope;
  if (enclosing) {
    scope = enclosing.raw;
  } else {
    const lineStart = text.lastIndexOf('\n', idx) + 1;
    const nl = text.indexOf('\n', idx);
    scope = text.slice(lineStart, nl >= 0 ? nl : text.length);
  }
  const isCardTag = /(?:^|[-_])(?:card|panel|alert|callout|banner|toast|widget|tile)$|^(?:card|panel|alert|callout)/i.test(tag);
  const hasCardClass = /(?:^|[\s"'`{])(?:[a-z0-9_-]*-)?(?:card|panel|alert|callout|banner|toast|widget|tile|kpi|stat|metric)(?:-[a-z0-9_-]*)?(?=$|[\s"'`}])/i.test(scope);
  const hasQuoteClass = /(?:^|[\s"'`{])(?:[a-z0-9_-]*-)?(?:blockquote|quote|pull-?quote|code-?gutter|gutter|line-?numbers?)(?:-[a-z0-9_-]*)?(?=$|[\s"'`}])/i.test(scope);
  if (hasQuoteClass && !isCardTag && !hasCardClass) return false;
  if (isCardTag || hasCardClass || hasPositiveTwRounded(scope)) return true;
  const inlineStyle = /\bstyle\s*=\s*["']([^"']+)["']/i.exec(scope);
  return !!(inlineStyle && hasPositiveBorderRadius(inlineStyle[1], vars));
}

function ruleCHK13(ctx) {
  const findings = [];
  const declaredSurface = String((ctx.contract && ctx.contract.style && ctx.contract.style.surface) || '').toLowerCase();
  const allowsFramedShadow = !!(ctx.surfaces && ctx.surfaces.framedShadow && ctx.surfaces.framedShadow.has(declaredSurface));
  const vars = collectCssVars(styleBlocks(ctx.files));
  const sideStripeCssRe = /(?:^|[;\s])border-left\s*:\s*([3-8])px\s+solid\s+([^;{}]+)/i;
  const sideStripeTwRe = /\bborder-l-(?:[348]|\[[3-8]px\])\b/g;
  const serialCostumeRe = />\s*(?:KPI|STAT|METRIC|CARD|SEC)-0?[1-9]\s*</g;
  for (const f of ctx.files) {
    if (STYLE_MARKUP_RE.test(f.rel)) {
      let hitSideStripe = false;
      let hitFramed = false;
      for (const b of styleBlocks([f])) {
        const clean = b.text.replace(/\/\*[\s\S]*?\*\//g, (cm) => cm.replace(/[^\n]/g, ' '));
        const blockRe = /([^{}]+)\{([^{}]+)\}/g;
        let bm;
        while ((bm = blockRe.exec(clean)) !== null) {
          const sel = bm[1], body = bm[2];
          if (!hitSideStripe) {
            const sm = sideStripeCssRe.exec(body);
            if (sm) {
              const colorVal = sm[2].replace(/!important/ig, '').trim();
              if (colorVal && !/^(?:transparent|none)$/i.test(colorVal) && isCssSideStripeOffender(sel, body, vars)) {
                findings.push(makeFinding('CHK-13', {
                  severity: 'warning', confidence: 'heuristic', rule: 'side-stripe-border',
                  file: f.rel, line: b.startLine - 1 + lineOfIndex(clean, bm.index),
                  detail: `检测到 ${sm[1]}px 粗左边框（border-left: ${sm[1]}px solid ${sm[2].trim()}）——这是易显陈旧的卡片状态竖条反模式`,
                  fixHint: '去掉粗左边框，改用 6px 状态圆点 + 清晰文字或低饱和微染标签（见 craft-floor-visual.md）',
                  verify: '重跑 checks.mjs，CHK-13 side-stripe-border 清零或留痕豁免'
                }));
                hitSideStripe = true;
              }
            }
          }
          // 同一 CSS 规则块内同时使用实色边框与大偏移/硬偏移 box-shadow（仅扫 CSS 样式块，避免误扫 <script>）
          if (!allowsFramedShadow && !hitFramed && !/:focus/i.test(sel)) {
            if (hasHeavyBorder(body, vars) && hasHeavyShadow(body, vars)) {
              findings.push(makeFinding('CHK-13', {
                severity: 'warning', confidence: 'heuristic', rule: 'heavy-border-on-shadow',
                file: f.rel, line: b.startLine - 1 + lineOfIndex(clean, bm.index),
                detail: `规则 "${sel.trim().slice(0, 40)}" 同时叠加实色边框与明显投影（破坏表面阶梯，易显厚重）`,
                fixHint: '边框与投影二选一：浅底用极淡 rgba 边或 0 0 0 1px 影代边；深底用明度阶梯无投影',
                verify: '重跑 checks.mjs，CHK-13 清零'
              }));
              hitFramed = true;
            }
          }
          if (hitSideStripe && (allowsFramedShadow || hitFramed)) break;
        }
        if (hitSideStripe && (allowsFramedShadow || hitFramed)) break;
      }
    }
    if (MARKUP_RE.test(f.rel)) {
      sideStripeTwRe.lastIndex = 0;
      let tm;
      while ((tm = sideStripeTwRe.exec(f.text)) !== null) {
        if (!isTwSideStripeOffender(f.text, tm.index, vars)) continue;
        findings.push(makeFinding('CHK-13', {
          severity: 'warning', confidence: 'heuristic', rule: 'side-stripe-border',
          file: f.rel, line: lineOfIndex(f.text, tm.index),
          detail: `检测到 Tailwind 粗左边框类 ${tm[0]}（易显陈旧的卡片状态竖条反模式）`,
          fixHint: '改用 6px 状态圆点 + 文字或统一细边/微染底',
          verify: '重跑 checks.mjs，CHK-13 清零'
        }));
        break;
      }
      serialCostumeRe.lastIndex = 0;
      const sm = serialCostumeRe.exec(f.text);
      if (sm) {
        findings.push(makeFinding('CHK-13', {
          severity: 'warning', confidence: 'heuristic', rule: 'serial-marker-costume',
          file: f.rel, line: lineOfIndex(f.text, sm.index),
          detail: `检测到装饰性编号标签 ${sm[0].slice(1, -1).trim()}（非真实顺序的编号戏服会拉低现代产品质感）`,
          fixHint: '删除 KPI-01/STAT-01 等装饰编号，只保留指标本身语义',
          verify: '重跑 checks.mjs，CHK-13 清零'
        }));
      }
    }
    if (findings.length >= 10) return findings;
  }
  return findings;
}

// ---------------- CHK-14 色彩克制与材质纪律（OKLCH 画布彩度上限 / 暗底亮青 / 紫蓝渐变 / 多高饱和撞色）----------------
function ruleCHK14(ctx) {
  const findings = [];
  const dirText = String((ctx.contract && ctx.contract.style && ctx.contract.style.direction) || '');
  const isDrenched = /\bdrenched\b/i.test(dirText);
  const declaredSurface = String((ctx.contract && ctx.contract.style && ctx.contract.style.surface) || '').toLowerCase();
  const isExpressiveSurface = !!(ctx.surfaces && ctx.surfaces.framedShadow && ctx.surfaces.framedShadow.has(declaredSurface));
  const blocks = styleBlocks(ctx.files);
  const vars = collectCssVars(blocks);

  // 1. 取得主画布与强调色（契约优先，无契约走静态表）
  let paperRaw = null, paperFile = '.vismith/contract.json', paperLine = 0;
  let accentRaw = null;
  if (ctx.contract && ctx.contract.tokens && ctx.contract.tokens.colors) {
    const c = ctx.contract.tokens.colors;
    paperRaw = [c.surface_page, c.page, c.background, c.bg, c.canvas, c.surface].find((v) => typeof v === 'string' && v.trim()) || null;
    accentRaw = [c.accent, c.primary].find((v) => typeof v === 'string' && v.trim()) || null;
  } else if (blocks.length) {
    const p = pickPaperStatic(blocks, vars, ctx.files);
    const a = pickAccentStatic(blocks, vars);
    if (p) { paperRaw = p.raw; paperFile = p.rel; paperLine = p.line; }
    if (a) accentRaw = a.raw;
  }

  const po = paperRaw ? toOklch(paperRaw) : null;
  const ao = accentRaw ? toOklch(accentRaw) : null;

  // 14a: 主画布彩度上限（非 drenched 姿态且非显式硬框/复古表现型表面语法下，OKLCH C > 0.020 易显彩色壁纸/业余感）
  if (po && !isDrenched && !isExpressiveSurface && po.C > 0.020) {
    findings.push(makeFinding('CHK-14', {
      severity: 'warning', confidence: 'heuristic', rule: 'canvas-over-tinted',
      file: paperFile, line: paperLine,
      detail: `主画布 ${paperRaw} 彩度偏高（${fmtOklch(po)}，C=${po.C.toFixed(3)} > 0.020），易显彩色壁纸/廉价感`,
      fixHint: '运行 node scripts/contract.mjs palettes 选用低彩度微染中性画布（C <= 0.015）；若 brief 明确要求强色底则在 rules.json 留痕豁免',
      verify: '重跑 checks.mjs，CHK-14 canvas-over-tinted 清零'
    }));
  }

  // 14b: 暗底亮青（hallmark Gate 2a：深底配高饱和青/天蓝易显老旧科技模板或 Flash 课件感）
  if (po && po.L < 0.30 && ao && ao.C >= 0.11 && ao.H >= 185 && ao.H <= 235) {
    findings.push(makeFinding('CHK-14', {
      severity: 'warning', confidence: 'heuristic', rule: 'cyan-on-dark',
      file: paperFile, line: paperLine,
      detail: `深底（${paperRaw}）配高饱和亮青强调色（${accentRaw} ${fmtOklch(ao)}）命中暗底亮青反模式`,
      fixHint: '改用 contract.mjs palettes --tone dark 中的高级暗场配色（高对比纯白主钮、静谧靛、克制冷翡翠或哑光暖铜）',
      verify: '重跑 checks.mjs，CHK-14 cyan-on-dark 清零'
    }));
  }

  // 14c: 紫蓝/紫粉渐变（经典 AI slop 特征）
  const gradRe = /(?:linear|radial)-gradient\s*\(([^)]+)\)/gi;
  const purpleRe = /#(?:6366f1|7c3aed|8b5cf6|a855f7|9333ea|c084fc|6d28d9|5b21b6|7e22ce)\b/i;
  const bluePinkRe = /#(?:3b82f6|2563eb|06b6d4|38bdf8|ec4899|f43f5e|0ea5e9)\b/i;
  for (const f of ctx.files) {
    if (!STYLE_MARKUP_RE.test(f.rel)) continue;
    gradRe.lastIndex = 0;
    let gm;
    while ((gm = gradRe.exec(f.text)) !== null) {
      if (purpleRe.test(gm[1]) && bluePinkRe.test(gm[1])) {
        findings.push(makeFinding('CHK-14', {
          severity: 'warning', confidence: 'heuristic', rule: 'purple-blue-gradient',
          file: f.rel, line: lineOfIndex(f.text, gm.index),
          detail: '检测到高饱和紫蓝/紫粉渐变（典型 AI 模板特征）',
          fixHint: '改用纯色表面阶梯或单色相极淡面积洗色，避免紫蓝/紫粉装饰渐变',
          verify: '重跑 checks.mjs，CHK-14 purple-blue-gradient 清零'
        }));
        break;
      }
    }
  }

  // 14d: 多高饱和色相撞车（同一页面非语义变量中同时存在 >= 4 个不同色相桶的 C >= 0.125 高饱和色；硬框/复古表现型表面语法放行，始终排除状态色与 --chart-* 数据色）
  if (!isExpressiveSurface) {
    const SEMANTIC_SKIP = /success|ok|green|warn|amber|yellow|danger|error|fail|red|err|(?:^|[-_])chart(?:[-_\d]|$)/i;
    const buckets = new Set();
    const sampleColors = [];
    for (const [name, v] of vars) {
      if (SEMANTIC_SKIP.test(name)) continue;
      const o = toOklch(v.raw);
      if (o && o.C >= 0.125) {
        const b = Math.floor(o.H / 40);
        if (!buckets.has(b)) { buckets.add(b); sampleColors.push(`--${name}=${v.raw}`); }
      }
    }
    if (buckets.size >= 4) {
      findings.push(makeFinding('CHK-14', {
        severity: 'warning', confidence: 'heuristic', rule: 'multi-hue-clash',
        file: blocks[0] ? blocks[0].rel : paperFile, line: 0,
        detail: `样式中同时声明了 ${buckets.size} 组高饱和不同色相（${sampleColors.slice(0, 4).join(', ')}），易产生多色抢戏`,
        fixHint: '收束到 1 个主信号色 + 低饱和协调数据色阶（参考 contract.mjs palettes）',
        verify: '重跑 checks.mjs，CHK-14 multi-hue-clash 清零'
      }));
    }
  }

  return findings;
}

// ---------------- CHK-15 静态 Hover/Focus 布局抖动提醒（hover-layout-shift）----------------
const INTERACTIVE_PSEUDO_RE = /:(?:hover|focus-visible|focus)(?![a-z0-9_-])/i;
const INTERACTIVE_PSEUDO_STRIP_RE = /:(?:hover|focus-visible|focus)(?![a-z0-9_-])/gi;
const PSEUDO_EL_RE = /::?(?:before|after)(?![a-z0-9_-])/i;
const BORDER_SIDES_MAP = {
  border: ['top', 'right', 'bottom', 'left'],
  'border-width': ['top', 'right', 'bottom', 'left'],
  'border-top': ['top'],
  'border-top-width': ['top'],
  'border-right': ['right'],
  'border-right-width': ['right'],
  'border-bottom': ['bottom'],
  'border-bottom-width': ['bottom'],
  'border-left': ['left'],
  'border-left-width': ['left'],
  'border-inline': ['left', 'right'],
  'border-inline-width': ['left', 'right'],
  'border-inline-start': ['left'],
  'border-inline-start-width': ['left'],
  'border-inline-end': ['right'],
  'border-inline-end-width': ['right'],
  'border-block': ['top', 'bottom'],
  'border-block-width': ['top', 'bottom'],
  'border-block-start': ['top'],
  'border-block-start-width': ['top'],
  'border-block-end': ['bottom'],
  'border-block-end-width': ['bottom']
};
const BOX_SPACING_PROP_RE = /^(?:padding|margin)(?:-(?:top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end))?$/;
const SIZE_PROP_RE = /^(?:width|height)$/;

function normalizeCssSelector(sel) {
  return String(sel || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s*([>+~])\s*/g, ' $1 ');
}

function splitTopLevelSpaces(s) {
  const out = [];
  let depth = 0, start = -1;
  for (let i = 0; i <= s.length; i++) {
    const ch = i < s.length ? s[i] : ' ';
    if (ch === '(') { if (start < 0) start = i; depth++; }
    else if (ch === ')' && depth > 0) depth--;
    else if (/\s/.test(ch) && depth === 0) {
      if (start >= 0) { out.push(s.slice(start, i)); start = -1; }
    } else if (start < 0) start = i;
  }
  return out;
}

function parseCssDeclarations(body) {
  const decls = [];
  let depth = 0, quote = '', start = 0;
  for (let i = 0; i <= body.length; i++) {
    const ch = i < body.length ? body[i] : ';';
    if (quote) {
      if (ch === '\\') { i++; continue; }
      if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '(') { depth++; continue; }
    if (ch === ')' && depth > 0) { depth--; continue; }
    if (ch === ';' && depth === 0) {
      const seg = body.slice(start, i).trim();
      start = i + 1;
      if (!seg) continue;
      const colon = seg.indexOf(':');
      if (colon <= 0) continue;
      const prop = seg.slice(0, colon).trim().toLowerCase();
      if (!prop || prop.startsWith('--')) continue;
      const val = seg.slice(colon + 1).replace(/!important/ig, '').trim();
      if (!val) continue;
      decls.push({ prop, val });
    }
  }
  return decls;
}

function normalizeCssLength(tok) {
  const s = String(tok || '').trim().toLowerCase();
  if (!s || s === 'none' || s === 'hidden' || s === '0') return '0';
  if (/^0(?:\.0+)?(?:px|rem|em|%|ch|ex|vw|vh|vmin|vmax|pt|cm|mm|in|pc)$/.test(s)) return '0';
  const m = /^(\d+(?:\.\d+)?|\.\d+)([a-z%]+)$/.exec(s);
  if (m) {
    const n = parseFloat(m[1]);
    return n === 0 ? '0' : String(n) + m[2];
  }
  if (s === 'thin') return '1px';
  return s;
}

function parseBorderDeclWidths(prop, rawVal, vars) {
  const sides = BORDER_SIDES_MAP[prop];
  if (!sides) return null;
  let val = String(rawVal || '').replace(/!important/ig, '').trim();
  if (/^var\(\s*--/i.test(val)) {
    const resolved = resolveCssRef(val, vars);
    if (resolved) val = resolved.raw.trim();
  }
  if (!val) return null;
  const tokens = splitTopLevelSpaces(val);
  if (!tokens.length) return null;

  if (prop === 'border-width') {
    const low0 = tokens[0].toLowerCase();
    if (low0 === 'none' || low0 === 'initial' || low0 === 'unset') {
      return { top: '0', right: '0', bottom: '0', left: '0' };
    }
    if (low0 === 'inherit') return null;
    const norm = tokens.slice(0, 4).map(normalizeCssLength);
    const [t, r = t, b = t, l = r] = norm;
    return { top: t, right: r, bottom: b, left: l };
  }

  if (prop.endsWith('-width')) {
    const low0 = tokens[0].toLowerCase();
    if (low0 === 'inherit') return null;
    const w = (low0 === 'initial' || low0 === 'unset') ? '0' : normalizeCssLength(tokens[0]);
    const out = {};
    for (const s of sides) out[s] = w;
    return out;
  }

  const lowerTokens = tokens.map((t) => t.toLowerCase());
  let w = null;
  if (lowerTokens.some((t) => t === 'none' || t === 'hidden') || (lowerTokens.length === 1 && (lowerTokens[0] === '0' || lowerTokens[0] === 'initial' || lowerTokens[0] === 'unset'))) {
    w = '0';
  } else {
    const lenTok = tokens.find((t) => /^(?:(?:\d+(?:\.\d+)?|\.\d+)(?:px|rem|em|pt|cm|mm|in|pc|ch|ex|vw|vh|%)|0|thin|medium|thick)$/i.test(t));
    if (lenTok) w = normalizeCssLength(lenTok);
    else {
      const calcTok = tokens.find((t) => /^calc\(/i.test(t));
      if (calcTok) w = calcTok.toLowerCase().replace(/\s+/g, ' ');
      else if (lowerTokens.some((t) => /^(?:solid|dashed|dotted|double|groove|ridge|inset|outset)$/.test(t))) w = 'medium';
    }
  }
  if (w === null) return null;
  const out = {};
  for (const s of sides) out[s] = w;
  return out;
}

function parseFontWeight(rawVal, vars) {
  let val = String(rawVal || '').replace(/!important/ig, '').trim();
  if (/^var\(\s*--/i.test(val)) {
    const resolved = resolveCssRef(val, vars);
    if (resolved) val = resolved.raw.trim();
  }
  const low = val.toLowerCase();
  if (low === 'normal') return 400;
  if (low === 'bold' || low === 'bolder') return 700;
  if (low === 'lighter') return 300;
  if (/^\d+(?:\.\d+)?$/.test(low)) return parseFloat(low);
  return null;
}

function isFixedCenteredBase(base) {
  if (!base) return false;
  const w = base.props.get('width');
  if (!w || /^(?:auto|fit-content|max-content|min-content|initial|unset|inherit)$/.test(w)) return false;
  return base.props.get('text-align') === 'center' || base.props.get('justify-content') === 'center';
}

function isOutOfFlowPseudo(selPart, base) {
  if (!PSEUDO_EL_RE.test(selPart) || !base) return false;
  return /^(?:absolute|fixed)$/.test(base.props.get('position') || '');
}

function ruleCHK15(ctx) {
  const findings = [];
  const allBlocks = styleBlocks(ctx.files);
  if (!allBlocks.length) return findings;
  const vars = collectCssVars(allBlocks);

  for (const f of ctx.files) {
    const blocks = styleBlocks([f]);
    if (!blocks.length) continue;

    // Pass 1: 收集同文件基础选择器的边框宽度、盒模型占位属性与字重
    const parsedBlocks = [];
    const baseMap = new Map();
    for (const b of blocks) {
      const clean = b.text.replace(/\/\*[\s\S]*?\*\//g, (cm) => cm.replace(/[^\n]/g, ' '));
      const blockRe = /([^{}]+)\{([^{}]+)\}/g;
      let bm;
      while ((bm = blockRe.exec(clean)) !== null) {
        const parts = splitTopLevelCommas(bm[1]).map(normalizeCssSelector).filter(Boolean);
        const decls = parseCssDeclarations(bm[2]);
        parsedBlocks.push({ b, clean, index: bm.index, parts, decls });

        for (const p of parts) {
          if (INTERACTIVE_PSEUDO_RE.test(p) || /:active(?![a-z0-9_-])/i.test(p)) continue;
          let rec = baseMap.get(p);
          if (!rec) { rec = { borders: {}, props: new Map(), fontWeight: null }; baseMap.set(p, rec); }
          for (const { prop, val } of decls) {
            const bw = parseBorderDeclWidths(prop, val, vars);
            if (bw) Object.assign(rec.borders, bw);
            else if (prop === 'font-weight') {
              const fw = parseFontWeight(val, vars);
              if (fw !== null) rec.fontWeight = fw;
            } else if (BOX_SPACING_PROP_RE.test(prop) || SIZE_PROP_RE.test(prop) || prop === 'position' || prop === 'text-align' || prop === 'justify-content') {
              rec.props.set(prop, val.replace(/\s+/g, ' ').toLowerCase());
            }
          }
        }
      }
    }

    // Pass 2: 扫描含 :hover / :focus / :focus-visible 的规则块
    for (const blk of parsedBlocks) {
      const interactiveParts = blk.parts.filter((p) => INTERACTIVE_PSEUDO_RE.test(p));
      if (!interactiveParts.length) continue;
      const offenders = [];
      const seenProps = new Set();

      for (const { prop, val } of blk.decls) {
        if (seenProps.has(prop)) continue;
        let shifted = false;
        const bw = parseBorderDeclWidths(prop, val, vars);
        if (bw) {
          for (const part of interactiveParts) {
            const baseSel = normalizeCssSelector(part.replace(INTERACTIVE_PSEUDO_STRIP_RE, ''));
            const base = baseSel ? baseMap.get(baseSel) : null;
            if (isOutOfFlowPseudo(part, base)) continue;
            for (const [side, hoverW] of Object.entries(bw)) {
              const baseW = (base && base.borders && base.borders[side]) || '0';
              if (hoverW !== baseW) { shifted = true; break; }
            }
            if (shifted) break;
          }
        } else if (BOX_SPACING_PROP_RE.test(prop) || SIZE_PROP_RE.test(prop)) {
          const normVal = val.replace(/\s+/g, ' ').toLowerCase();
          for (const part of interactiveParts) {
            const baseSel = normalizeCssSelector(part.replace(INTERACTIVE_PSEUDO_STRIP_RE, ''));
            const base = baseSel ? baseMap.get(baseSel) : null;
            if (isOutOfFlowPseudo(part, base)) continue;
            if (!base || base.props.get(prop) !== normVal) { shifted = true; break; }
          }
        } else if (prop === 'font-weight') {
          const hw = parseFontWeight(val, vars);
          if (hw !== null && hw >= 600) {
            for (const part of interactiveParts) {
              const baseSel = normalizeCssSelector(part.replace(INTERACTIVE_PSEUDO_STRIP_RE, ''));
              const base = baseSel ? baseMap.get(baseSel) : null;
              if (isOutOfFlowPseudo(part, base) || isFixedCenteredBase(base)) continue;
              const baseW = base && base.fontWeight !== null ? base.fontWeight : 400;
              if (hw > baseW) { shifted = true; break; }
            }
          }
        }
        if (shifted) {
          seenProps.add(prop);
          offenders.push(`${prop}: ${val}`);
        }
      }

      if (offenders.length) {
        findings.push(makeFinding('CHK-15', {
          severity: 'warning',
          confidence: 'heuristic',
          rule: 'hover-layout-shift',
          file: f.rel,
          line: blk.b.startLine - 1 + lineOfIndex(blk.clean, blk.index),
          detail: `交互态规则 "${interactiveParts.join(', ').slice(0, 60)}" 修改了占位属性（${offenders.slice(0, 4).join('; ')}），可能导致悬停/聚焦时自身或邻近元素布局抖动`,
          fixHint: '改用预留同宽透明边框（border: Npx solid transparent + 悬停仅改 border-color）、box-shadow、outline、color 或 transform；确无位移可在 .vismith/rules.json 留痕豁免',
          verify: '重跑 checks.mjs，CHK-15 hover-layout-shift 清零，并配合 capture.mjs V-12 验证真实悬停无位移'
        }));
        if (findings.length >= 20) return findings;
      }
    }
  }

  return findings;
}

const RULES = [
  { id: 'CHK-01', fn: ruleCHK01 }, { id: 'CHK-02', fn: ruleCHK02 }, { id: 'CHK-03', fn: ruleCHK03 },
  { id: 'CHK-04', fn: ruleCHK04 }, { id: 'CHK-05', fn: ruleCHK05 }, { id: 'CHK-06', fn: ruleCHK06 }, { id: 'CHK-07', fn: ruleCHK07 },
  { id: 'CHK-08', fn: ruleCHK08 }, { id: 'CHK-09', fn: ruleCHK09 }, { id: 'CHK-10', fn: ruleCHK10 },
  { id: 'CHK-11', fn: ruleCHK11 }, { id: 'CHK-12', fn: ruleCHK12 }, { id: 'CHK-13', fn: ruleCHK13 },
  { id: 'CHK-14', fn: ruleCHK14 }, { id: 'CHK-15', fn: ruleCHK15 }
];

function toSarif(payload) {
  const levelMap = { error: 'error', warning: 'warning', info: 'note' };
  const ruleMap = new Map();
  for (const f of payload.findings) {
    if (!ruleMap.has(f.id)) ruleMap.set(f.id, { id: f.id, name: f.rule || f.id, shortDescription: { text: f.rule || f.id } });
  }
  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [{
      tool: { driver: { name: 'vismith-checks', version: '0.3.0', rules: [...ruleMap.values()] } },
      results: payload.findings.map((f) => ({
        ruleId: f.id,
        level: levelMap[f.severity] || 'note',
        message: { text: f.evidence.detail + (f.fix_hint ? ' | Fix: ' + f.fix_hint : '') },
        locations: f.evidence.file && f.evidence.file !== '-' ? [{
          physicalLocation: {
            artifactLocation: { uri: String(f.evidence.file).replace(/\\/g, '/') },
            region: { startLine: Math.max(1, Number(f.evidence.line) || 1) }
          }
        }] : [],
        properties: { confidence: f.confidence, tier: f.tier, rule: f.rule }
      }))
    }]
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.paths.length) { console.error('用法：node scripts/checks.mjs <paths...> [--contract F] [--json|--format sarif] [--rules a,b] [--config F] [--strict]'); process.exit(2); }
  let contract = null;
  if (opts.contract) { try { contract = JSON.parse(await fs.readFile(opts.contract, 'utf8')); } catch (e) { console.error('contract 读取失败: ' + e.message); process.exit(2); } }
  const cfgPath = opts.config || path.join(process.cwd(), '.vismith', 'rules.json');
  const ignores = await loadIgnores(cfgPath);
  const surfaces = await loadSurfaceMeta();
  const fileInfos = await collectFiles(opts.paths);
  const files = [];
  for (const f of fileInfos) files.push({ rel: f.rel, text: await readText(f.path) });
  const ctx = { files, contract, ignores, surfaces };
  const findings = [];
  const matchedIgnoreKeys = new Set();
  for (const r of RULES) {
    if (opts.rules && !opts.rules.includes(r.id)) continue;
    let out = [];
    try { out = r.fn(ctx) || []; } catch (e) { out = [{ id: r.id, severity: 'info', confidence: 'certain', rule: r.id + '-error', evidence: { file: '-', line: 0, detail: '规则执行失败：' + e.message }, fix_hint: '', verify: '' }]; }
    for (const fd of out) {
      fd.tier = tierOf(fd);
      const ign = ignored(fd.id, String(fd.evidence.file), ignores);
      if (ign) {
        matchedIgnoreKeys.add(fd.id);
        if (fd.tier === 'floor') {
          fd.evidence.detail += '（豁免被拒：该发现为 floor 级（确定性 error），不可豁免——修复它）';
        } else if (effectiveLen(ign.reason) < 12) {
          fd.evidence.detail += '（豁免无效：理由有效字符不足 12（当前 ' + effectiveLen(ign.reason) + '），须写明具体依据）';
        } else {
          fd.severity = 'info';
          fd.evidence.detail += '（已豁免：' + ign.reason + '｜证据：' + (ign.evidence || '未提供') + '）';
        }
      }
      findings.push(fd);
    }
  }
  // 失效豁免提醒（仅全量扫描时，避免 --rules 子集扫描误报）
  if (!opts.rules && ignores && typeof ignores === 'object') {
    for (const key of Object.keys(ignores)) {
      if (/^CHK-\d+$/i.test(key) && !matchedIgnoreKeys.has(key.toUpperCase())) {
        findings.push(makeFinding(key.toUpperCase(), {
          severity: 'info', confidence: 'certain', rule: 'unused-ignore',
          file: path.relative(process.cwd(), cfgPath) || '.vismith/rules.json', line: 0,
          detail: `rules.json 中的豁免条目 ${key} 本次未命中任何发现（可能已修复或路径已失效，建议清理）`,
          fixHint: '从 .vismith/rules.json 移除不再需要的豁免条目', verify: ''
        }));
      }
    }
  }
  const order = { error: 0, warning: 1, info: 2 };
  findings.sort((a, b) => order[a.severity] - order[b.severity]);
  const summary = { error: 0, warning: 0, info: 0 };
  for (const f of findings) summary[f.severity]++;
  const payload = {
    tool: 'vismith-checks', version: 1, generated_at: new Date().toISOString(),
    target: opts.paths, contract_present: !!contract, files_scanned: files.length,
    summary, findings
  };
  if (opts.format === 'sarif') console.log(JSON.stringify(toSarif(payload), null, 2));
  else if (opts.json || opts.format === 'json') console.log(JSON.stringify(payload, null, 2));
  else {
    console.log('Vismith 静态检查：' + files.length + ' 个文件' + (contract ? '（含契约）' : '（无契约，部分规则降级）'));
    console.log('error ' + summary.error + ' | warning ' + summary.warning + ' | info ' + summary.info);
    for (const f of findings) console.log('[' + f.severity + '] ' + f.id + ' ' + f.evidence.file + ':' + f.evidence.line + ' — ' + f.evidence.detail + (f.fix_hint ? ' → ' + f.fix_hint : ''));
  }
  if (opts.strict && summary.error > 0) process.exit(1);
  return 0;
}

runMain(main, 'vismith-checks');
