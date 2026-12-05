import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { parseDesignMd, exportDesignMd } from '../vismith/scripts/lib/designmd.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const SCRIPTS = path.join(ROOT, 'vismith', 'scripts');

function runScript(script, args, opts = {}) {
  try {
    const out = execFileSync(process.execPath, [path.join(SCRIPTS, script), ...args], {
      cwd: opts.cwd || ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']
    });
    return { code: 0, stdout: out, stderr: '' };
  } catch (e) {
    return { code: e.status ?? 1, stdout: String(e.stdout || ''), stderr: String(e.stderr || '') };
  }
}

test('v0.4 #1: exportDesignMd 与 contract.mjs map 正确格式化对象型 invariants 且兼容旧字符串（无 [object Object]）', async () => {
  const contract = {
    version: 1,
    meta: { product_type: 'saas-dashboard', audience: '工程团队', scenarios: [] },
    style: { direction: '冷石建筑感工作台', surface: 'clean-layered', do_not: ['大面积渐变'] },
    tokens: {
      colors: {
        surface_page: '#F5F6F8',
        surface: '#FFFFFF',
        primary: '#1D4ED8',
        text_on_primary: '#FFFFFF',
        neutrals: ['#111827', '#4B5563']
      },
      typography: { display: 'Newsreader', body: 'Inter', scale: [12, 14, 16, 24] },
      spacing: { base: 4, scale: [4, 8, 16] },
      radius: { sm: 4, md: 8, lg: 12 },
      shadow: { card: '0 1px 2px rgba(17,24,39,0.06)' }
    },
    a11y: { min_contrast_normal_text: 4.5, focus_visible: 'required', keyboard: 'required' },
    invariants: [
      { id: 'INV-001', type: 'functional', description: '顶部全局搜索必须保留且可键盘访问' },
      { id: 'INV-002', type: 'visual', description: '主色面积不超过首屏 5%' }
    ],
    precedence: ['invariants', 'a11y_hard', 'project_constraints', 'tokens', 'style_preferences']
  };

  // Seam 2: exportDesignMd
  const md = exportDesignMd(contract);
  assert.ok(!md.includes('[object Object]'), 'exportDesignMd 不得出现 [object Object]');
  assert.ok(md.includes('[INV-001|functional] 顶部全局搜索必须保留且可键盘访问'), '应格式化对象型 invariant 为 [id|type] description');
  assert.ok(md.includes('[INV-002|visual] 主色面积不超过首屏 5%'));

  // Backward-compatible with legacy string invariants
  const legacyContract = structuredClone(contract);
  legacyContract.invariants = ['Keep primary CTA unique per viewport'];
  const legacyMd = exportDesignMd(legacyContract);
  assert.ok(!legacyMd.includes('[object Object]'));
  assert.ok(legacyMd.includes('- Keep primary CTA unique per viewport'));

  // Seam 1: contract.mjs map
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-map-'));
  try {
    const cPath = path.join(dir, 'contract.json');
    await fs.writeFile(cPath, JSON.stringify(contract, null, 2), 'utf8');
    const mapped = runScript('contract.mjs', ['map', cPath]);
    assert.equal(mapped.code, 0, mapped.stderr);
    assert.ok(!mapped.stdout.includes('[object Object]'), 'contract.mjs map 不得出现 [object Object]');
    assert.ok(mapped.stdout.includes('[INV-001|functional] 顶部全局搜索必须保留且可键盘访问'));

    const legacyPath = path.join(dir, 'legacy.json');
    await fs.writeFile(legacyPath, JSON.stringify(legacyContract, null, 2), 'utf8');
    const legacyMapped = runScript('contract.mjs', ['map', legacyPath]);
    assert.equal(legacyMapped.code, 0, legacyMapped.stderr);
    assert.ok(legacyMapped.stdout.includes('Keep primary CTA unique per viewport'));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #1: export-md → extract → validate 无损往返（surface / scale / radius / status / invariants / product_type）', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-rt-'));
  try {
    const original = {
      version: 1,
      meta: { product_type: 'data-intensive', audience: '量化研究与运维工程师', scenarios: ['指标监控'] },
      brand: { personality: ['克制', '精确'], references: ['TelemetryDesk'] },
      style: {
        direction: '高密度硬框工作台，浅暖石膏纸面配清晰 2px 实体边框',
        surface: 'neobrutalism',
        do_not: ['大面积渐变', '模糊毛玻璃遮罩']
      },
      tokens: {
        colors: {
          surface_page: '#F5F3EE',
          surface: '#FFFFFF',
          surface_raised: '#EFECE5',
          primary: '#1D4ED8',
          text_on_primary: '#FFFFFF',
          accent: '#B45309',
          text_on_accent: '#FFFFFF',
          border: '#18181B',
          success: '#15803D',
          warning: '#A16207',
          danger: '#B91C1C',
          neutrals: ['#111827', '#374151', '#4B5563']
        },
        typography: {
          display: 'Newsreader',
          body: 'Inter',
          scale: [12, 14, 16, 20, 28, 40]
        },
        spacing: { base: 4, scale: [4, 8, 12, 16, 24, 32] },
        radius: { sm: 4, md: 10, lg: 18 },
        shadow: { card: '3px 3px 0 #18181B' }
      },
      components: {},
      layout: { breakpoints: { sm: 640, md: 768 }, density: 'compact' },
      a11y: { min_contrast_normal_text: 4.5, focus_visible: 'required', keyboard: 'required' },
      invariants: [
        { id: 'INV-001', type: 'functional', description: '顶部全局搜索栏始终保持单行且可键盘聚焦' },
        { id: 'INV-002', type: 'behavior', description: 'Never hide primary action buttons inside hover-only menus' },
        { id: 'INV-003', type: 'visual', description: '状态告警色仅用于数值与徽章，禁止大面积铺底' }
      ],
      constraints: { project: [], pages: {} },
      precedence: ['invariants', 'a11y_hard', 'project_constraints', 'tokens', 'style_preferences'],
      provenance: { created: '2026-12-05', updated: '2026-12-05', decisions: '.vismith/decisions.log.md', note: 'round-trip test' }
    };

    const srcContractPath = path.join(dir, 'source-contract.json');
    await fs.writeFile(srcContractPath, JSON.stringify(original, null, 2), 'utf8');

    const mdPath = path.join(dir, 'DESIGN.md');
    const exp = runScript('contract.mjs', ['export-md', srcContractPath, '--out', mdPath]);
    assert.equal(exp.code, 0, exp.stderr);

    const mdText = await fs.readFile(mdPath, 'utf8');
    assert.ok(!mdText.includes('[object Object]'));
    assert.match(mdText, /Surface:\s*neobrutalism/);

    const extractedPath = path.join(dir, 'extracted.json');
    const ext = runScript('contract.mjs', ['extract', '--dir', dir, '--design-md', mdPath, '--out', extractedPath]);
    assert.equal(ext.code, 0, ext.stderr);

    // Extracted JSON must pass contract.mjs validate directly
    const val = runScript('contract.mjs', ['validate', extractedPath]);
    assert.equal(val.code, 0, 'extract 产物必须直接通过 validate：' + val.stderr);

    const extracted = JSON.parse(await fs.readFile(extractedPath, 'utf8'));
    assert.equal(extracted.meta.product_type, 'data-intensive');
    assert.equal(extracted.meta.audience, '量化研究与运维工程师');
    assert.equal(extracted.style.surface, 'neobrutalism');
    assert.deepEqual(extracted.tokens.typography.scale, [12, 14, 16, 20, 28, 40]);
    assert.equal(extracted.tokens.typography.display, 'Newsreader');
    assert.equal(extracted.tokens.typography.body, 'Inter');
    assert.deepEqual(extracted.tokens.radius, { sm: 4, md: 10, lg: 18 });
    assert.equal(extracted.tokens.shadow.card, '3px 3px 0 #18181B');
    assert.equal(extracted.tokens.colors.surface_page, '#F5F3EE');
    assert.equal(extracted.tokens.colors.surface, '#FFFFFF');
    assert.equal(extracted.tokens.colors.surface_raised, '#EFECE5');
    assert.equal(extracted.tokens.colors.primary, '#1D4ED8');
    assert.equal(extracted.tokens.colors.accent, '#B45309');
    assert.equal(extracted.tokens.colors.border, '#18181B');
    assert.equal(extracted.tokens.colors.success, '#15803D');
    assert.equal(extracted.tokens.colors.warning, '#A16207');
    assert.equal(extracted.tokens.colors.danger, '#B91C1C');
    assert.deepEqual(extracted.invariants, original.invariants);
    assert.deepEqual(extracted.style.do_not, original.style.do_not);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #1: parseDesignMd 兼容真实社区语料变体（单数 Color / Surface & Borders / Surface & Overlay / 粗体内冒号字体 / 含字母 r 颜色行）', async () => {
  const communityMd = `# OpenStudio Design System

> Category: Developer Tools & CLI

## 1. Visual Theme & Atmosphere
Editorial warmth meets precision engineering with restrained paper tones.

## 2. Color
### Surface & Borders
- **Page Background** — warm cream (\`#FAF7F2\`): Root canvas.
- **Card Surface** — crisp ivory (\`#FFFFFF\`): Primary cards and panels.
- **Elevated Surface** — soft paper (\`#F3EFE6\`): Popovers and hover surface.
- **Subtle Border** — warm gray border (\`rgba(17, 24, 39, 0.14)\`): Hairline structural divider.
- **Outline Ring** (\`#D6D3CD\`): Secondary outline.
### Primary & Accent
- **Primary Brand** — dark coral \`#C2410C\`: Primary CTA buttons.
- **Accent Highlight** — deep cerulean \`#0369A1\`: Interactive selection.
### Text & Ink
- **Primary Ink** — dark charcoal (\`#111827\`): Headings and key numbers.
- **Secondary Ink** — muted slate gray (\`#4B5563\`): Body labels and metadata.
### Semantic Status
- **Success:** \`#15803D\` — Completed state.
- **Warning:** \`#B45309\` — Pending alert.
- **Error Red:** \`#DC2626\` — Destructive errors.

## 3. Typography Rules
- **Display Font:** "Instrument Serif", Georgia, serif
- **Primary Font:** Inter, -apple-system, sans-serif

## 4. Component Stylings
- Button radius: 6px, Card radius: 12px, Dialog radius: 20px, shadow: \`0 2px 6px rgba(17,24,39,0.08)\`

## 7. Do's and Don'ts
### Do
- Maintain clear 1px hairline separation between panels
- Preserve high contrast for primary actions
### Don't
- Don't mix neon glows with warm paper surfaces
`;

  // Seam 2: parseDesignMd direct check
  const parsed = parseDesignMd(communityMd);
  assert.equal(parsed.product_type, 'data-intensive');
  assert.equal(parsed.colors.surface_page, '#FAF7F2', 'Surface & Borders 里的 Page Background 不得误归类为 border');
  assert.equal(parsed.colors.surface, '#FFFFFF');
  assert.equal(parsed.colors.surface_raised, '#F3EFE6');
  assert.equal(parsed.colors.border, 'rgba(17, 24, 39, 0.14)', '含字母 r 的 border 颜色行应准确解析');
  assert.equal(parsed.colors.primary, '#C2410C', '含字母 r（dark coral）的主色行不得被截断');
  assert.equal(parsed.colors.accent, '#0369A1');
  assert.ok(parsed.colors.neutrals.includes('#111827'), '含字母 r（dark charcoal）的文字色应解析');
  assert.ok(parsed.colors.neutrals.includes('#4B5563'));
  assert.equal(parsed.colors.success, '#15803D');
  assert.equal(parsed.colors.warning, '#B45309');
  assert.equal(parsed.colors.danger, '#DC2626');
  assert.equal(parsed.typography.display, 'Instrument Serif', '粗体内冒号 + 引号字体行应准确解析');
  assert.equal(parsed.typography.body, 'Inter', '粗体内冒号无反引号字体行应准确解析');
  assert.deepEqual(parsed.radius, { sm: 6, md: 12, lg: 20 });
  assert.deepEqual(parsed.invariants, [
    { id: 'INV-01', type: 'visual', description: 'Maintain clear 1px hairline separation between panels' },
    { id: 'INV-02', type: 'visual', description: 'Preserve high contrast for primary actions' }
  ]);

  // Surface & Overlay dark variant (overlay scrim must not hijack surface_page, border/divider still bucketed to border)
  const overlayMd = `# Nocturne App

## 2. Color
### Surface & Overlay
- **Modal Overlay** (\`#000000\`): Full-screen backdrop scrim.
- **App Canvas** — deep charcoal (\`#09090B\`): Primary dark backdrop.
- **Panel Surface** — dark graphite (\`#141416\`): Cards and containers.
- **Divider Line** — muted border (\`#27272A\`): Panel separators.
### Text
- **Primary Text** (\`#F4F4F5\`): Primary copy.
### Brand
- **Primary** — bright violet (\`#7C3AED\`): CTA button.

## 3. Typography
**Primary Font:** Plus Jakarta Sans (weights 400, 600)
`;
  const darkParsed = parseDesignMd(overlayMd);
  assert.equal(darkParsed.product_type, 'saas-dashboard', '缺失 Category 时应回退合法 product_type');
  assert.equal(darkParsed.colors.surface_page, '#09090B', 'Modal Overlay 不得抢占 surface_page');
  assert.equal(darkParsed.colors.surface, '#141416');
  assert.equal(darkParsed.colors.border, '#27272A');
  assert.equal(darkParsed.colors.primary, '#7C3AED');
  assert.equal(darkParsed.typography.body, 'Plus Jakarta Sans');
  assert.equal(darkParsed.typography.display, 'Plus Jakarta Sans');

  // Seam 1: CLI extract -> validate on community DESIGN.md
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-corpus-'));
  try {
    const mdPath = path.join(dir, 'DESIGN.md');
    await fs.writeFile(mdPath, communityMd, 'utf8');
    const draftPath = path.join(dir, 'draft.json');
    const ext = runScript('contract.mjs', ['extract', '--dir', dir, '--out', draftPath]);
    assert.equal(ext.code, 0, ext.stderr);
    const val = runScript('contract.mjs', ['validate', draftPath]);
    assert.equal(val.code, 0, '社区 DESIGN.md 的 extract 产物应直接通过 validate：' + val.stderr);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
