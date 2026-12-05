import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { parseDesignMd, exportDesignMd } from '../vismith/scripts/lib/designmd.mjs';
import { findBrowser } from '../vismith/scripts/capture.mjs';
import { validateCandidates, renderCards } from '../vismith/scripts/direction.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const SCRIPTS = path.join(ROOT, 'vismith', 'scripts');

function runScript(script, args, opts = {}) {
  const res = spawnSync(process.execPath, [path.join(SCRIPTS, script), ...args], {
    cwd: opts.cwd || ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']
  });
  return { code: res.status ?? 1, stdout: String(res.stdout || ''), stderr: String(res.stderr || '') };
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

test('v0.4 #2: surfaces.json 12 套材质均声明 supported_tones 且 recommended_palettes 100% 合法同极性', () => {
  const sRes = runScript('contract.mjs', ['surfaces', '--json']);
  assert.equal(sRes.code, 0, sRes.stderr);
  const surfaces = JSON.parse(sRes.stdout);
  assert.equal(surfaces.length, 12);

  const pRes = runScript('contract.mjs', ['palettes', '--json']);
  assert.equal(pRes.code, 0, pRes.stderr);
  const palettes = JSON.parse(pRes.stdout);
  const paletteById = new Map(palettes.map((p) => [p.id, p]));

  const expectedLightOnly = ['neumorphism', 'paper-cut', 'e-ink-paper', 'risograph-bauhaus', 'claymorphism', 'candy-arcade', 'retro-os', 'neobrutalism'];
  const expectedDarkOnly = ['crt-synth'];
  const expectedDual = ['clean-layered', 'glassmorphism', 'tactile-hardware'];

  for (const s of surfaces) {
    assert.ok(Array.isArray(s.supported_tones) && s.supported_tones.length > 0, `${s.id} 缺少非空 supported_tones`);
    assert.equal(new Set(s.supported_tones).size, s.supported_tones.length, `${s.id} supported_tones 不得重复`);
    for (const tone of s.supported_tones) {
      assert.ok(tone === 'light' || tone === 'dark', `${s.id} supported_tones 含非法极性 ${tone}`);
    }
    if (expectedLightOnly.includes(s.id)) assert.deepEqual(s.supported_tones, ['light'], `${s.id} 应为纯浅色材质`);
    if (expectedDarkOnly.includes(s.id)) assert.deepEqual(s.supported_tones, ['dark'], `${s.id} 应为纯暗色材质`);
    if (expectedDual.includes(s.id)) {
      assert.ok(s.supported_tones.includes('light') && s.supported_tones.includes('dark'), `${s.id} 应同时支持 light 与 dark`);
    }

    assert.ok(Array.isArray(s.recommended_palettes) && s.recommended_palettes.length > 0, `${s.id} 缺少 recommended_palettes`);
    for (const pid of s.recommended_palettes) {
      const p = paletteById.get(pid);
      assert.ok(p, `${s.id} 推荐了不存在的色板 ${pid}`);
      assert.ok(
        s.supported_tones.includes(p.tone),
        `${s.id}（supported_tones=${s.supported_tones.join('/')}）推荐了极性不匹配的色板 ${pid}（tone=${p.tone}）`
      );
    }
  }

  // neumorphism 依赖左上白高光，推荐色板画布不应为纯白 #FFFFFF
  const neu = surfaces.find((s) => s.id === 'neumorphism');
  for (const pid of neu.recommended_palettes) {
    const p = paletteById.get(pid);
    assert.notEqual(String(p.surface_page).toUpperCase(), '#FFFFFF', `neumorphism 推荐色板 ${pid} 的 surface_page 不应为纯白 #FFFFFF`);
  }
});

test('v0.4 #2: contract.schema.json 校验 style.surface 枚举（合法 12 值与省略通过，非法值失败）', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-schema-'));
  try {
    const tpl = JSON.parse(await fs.readFile(path.join(ROOT, 'vismith', 'assets', 'templates', 'contract.template.json'), 'utf8'));
    tpl.style.direction = '精密工业工作台';
    tpl.tokens.typography.display = 'Inter';

    // 省略 style.surface 仍合法
    const omitPath = path.join(dir, 'omit.json');
    await fs.writeFile(omitPath, JSON.stringify(tpl, null, 2), 'utf8');
    assert.equal(runScript('contract.mjs', ['validate', omitPath]).code, 0);

    // 合法 surface 枚举通过
    const okContract = structuredClone(tpl);
    okContract.style.surface = 'crt-synth';
    const okPath = path.join(dir, 'ok.json');
    await fs.writeFile(okPath, JSON.stringify(okContract, null, 2), 'utf8');
    assert.equal(runScript('contract.mjs', ['validate', okPath]).code, 0);

    // 非法 surface 字符串被枚举拦截
    const badContract = structuredClone(tpl);
    badContract.style.surface = 'cyber-neon-99';
    const badPath = path.join(dir, 'bad.json');
    await fs.writeFile(badPath, JSON.stringify(badContract, null, 2), 'utf8');
    const badRes = runScript('contract.mjs', ['validate', badPath]);
    assert.equal(badRes.code, 1, '非法 style.surface 应被 validate 拦截');
    assert.match(badRes.stderr, /style\.surface/, '错误信息应指向 contract.style.surface');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #2: contract.mjs init 极性护栏默认退出码 2 且不写文件，--force 打印告警并放行', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-polarity-'));
  try {
    // 1. 暗色色板 + 浅色专属材质（未传 --force）：退出 2，stderr 含推荐色板，不创建 contract.json
    const d1 = path.join(dir, 'dark-on-neu');
    await fs.mkdir(d1, { recursive: true });
    const r1 = runScript('contract.mjs', ['init', '--dir', d1, '--palette', 'graphite-console', '--surface', 'neumorphism']);
    assert.equal(r1.code, 2, `期望退出码 2，实际 ${r1.code}，stderr=${r1.stderr}`);
    assert.match(r1.stderr, /neumorphism/, 'stderr 应说明冲突的材质');
    assert.match(r1.stderr, /graphite-console/, 'stderr 应说明冲突的色板');
    assert.match(r1.stderr, /fintech-cool/, 'stderr 应给出 recommended_palettes 建议');
    await assert.rejects(() => fs.access(path.join(d1, '.vismith', 'contract.json')), '极性冲突时不得创建 contract.json');

    // 2. 浅色色板 + 暗色专属材质（未传 --force）：退出 2，stderr 含推荐暗色板
    const d2 = path.join(dir, 'light-on-crt');
    await fs.mkdir(d2, { recursive: true });
    const r2 = runScript('contract.mjs', ['init', '--dir', d2, '--palette', 'swiss-mono', '--surface', 'crt-synth']);
    assert.equal(r2.code, 2, `期望退出码 2，实际 ${r2.code}，stderr=${r2.stderr}`);
    assert.match(r2.stderr, /emerald-studio/, 'stderr 应给出 crt-synth 推荐暗色板');
    await assert.rejects(() => fs.access(path.join(d2, '.vismith', 'contract.json')), '极性冲突时不得创建 contract.json');

    // 3. 已有 contract.json 时，不兼容组合（未传 --force）退出 2 且不得覆盖原文件
    const d3 = path.join(dir, 'no-overwrite');
    await fs.mkdir(d3, { recursive: true });
    const seed = runScript('contract.mjs', ['init', '--dir', d3, '--palette', 'swiss-mono', '--surface', 'clean-layered']);
    assert.equal(seed.code, 0, seed.stderr);
    const cPath3 = path.join(d3, '.vismith', 'contract.json');
    const before = await fs.readFile(cPath3, 'utf8');
    const r3 = runScript('contract.mjs', ['init', '--dir', d3, '--palette', 'graphite-console', '--surface', 'paper-cut']);
    assert.equal(r3.code, 2, '已有文件时极性冲突也应返回退出码 2');
    assert.equal(await fs.readFile(cPath3, 'utf8'), before, '极性冲突不得覆盖既有 contract.json');

    // 4. 传 --force：打印告警至 stderr 并成功写入契约（exit 0）
    const d4 = path.join(dir, 'force-allow');
    await fs.mkdir(d4, { recursive: true });
    const r4 = runScript('contract.mjs', ['init', '--dir', d4, '--palette', 'graphite-console', '--surface', 'neumorphism', '--force']);
    assert.equal(r4.code, 0, r4.stderr);
    assert.match(r4.stderr, /警告|warning|极性/i, '--force 放行跨极性组合时应在 stderr 打印告警');
    const cPath4 = path.join(d4, '.vismith', 'contract.json');
    const c4 = JSON.parse(await fs.readFile(cPath4, 'utf8'));
    assert.equal(c4.style.surface, 'neumorphism');
    assert.equal(c4.tokens.colors.surface_page, '#090A0C');
    assert.equal(runScript('contract.mjs', ['validate', cPath4]).code, 0);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #2: init 暗色 clean-layered 保留暗底阴影策略，glassmorphism 自动清理 style.do_not 冲突项', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-init-rules-'));
  try {
    // 1. dark palette (shadow: "none") + clean-layered -> 保留 shadow.card === "none"
    const d1 = path.join(dir, 'dark-clean');
    await fs.mkdir(d1, { recursive: true });
    const r1 = runScript('contract.mjs', ['init', '--dir', d1, '--palette', 'graphite-console', '--surface', 'clean-layered']);
    assert.equal(r1.code, 0, r1.stderr);
    const c1 = JSON.parse(await fs.readFile(path.join(d1, '.vismith', 'contract.json'), 'utf8'));
    assert.equal(c1.style.surface, 'clean-layered');
    assert.equal(c1.tokens.shadow.card, 'none', '暗色色板配 clean-layered 必须保留 shadow: "none"');
    assert.equal(runScript('contract.mjs', ['validate', path.join(d1, '.vismith', 'contract.json')]).code, 0);

    // 2. OLED dark palette (inset highlight shadow) + clean-layered -> 保留色板自带暗底阴影
    const d2 = path.join(dir, 'oled-clean');
    await fs.mkdir(d2, { recursive: true });
    const r2 = runScript('contract.mjs', ['init', '--dir', d2, '--palette', 'void-editorial', '--surface', 'clean-layered']);
    assert.equal(r2.code, 0, r2.stderr);
    const c2 = JSON.parse(await fs.readFile(path.join(d2, '.vismith', 'contract.json'), 'utf8'));
    assert.equal(c2.tokens.shadow.card, '0 1px 0 0 rgba(214,235,253,0.09) inset');

    // 3. light palette + clean-layered -> 仍使用浅底阴影
    const d3 = path.join(dir, 'light-clean');
    await fs.mkdir(d3, { recursive: true });
    const r3 = runScript('contract.mjs', ['init', '--dir', d3, '--palette', 'swiss-mono', '--surface', 'clean-layered']);
    assert.equal(r3.code, 0, r3.stderr);
    const c3 = JSON.parse(await fs.readFile(path.join(d3, '.vismith', 'contract.json'), 'utf8'));
    assert.notEqual(c3.tokens.shadow.card, 'none');

    // 4. glassmorphism（浅色/暗色均合法）-> 自动移除 style.do_not 中的玻璃拟态冲突项，保留其他项
    const d4 = path.join(dir, 'glass-light');
    await fs.mkdir(d4, { recursive: true });
    const r4 = runScript('contract.mjs', ['init', '--dir', d4, '--palette', 'flagship-platinum', '--surface', 'glassmorphism']);
    assert.equal(r4.code, 0, r4.stderr);
    const c4 = JSON.parse(await fs.readFile(path.join(d4, '.vismith', 'contract.json'), 'utf8'));
    assert.equal(c4.style.surface, 'glassmorphism');
    assert.ok(!c4.style.do_not.some((x) => /玻璃拟态|毛玻璃|glassmorph/i.test(x)), 'glassmorphism 初始化应移除 do_not 中矛盾的玻璃拟态禁令');
    assert.ok(c4.style.do_not.includes('大面积渐变'), '非冲突的 do_not 条目应保留');
    assert.equal(runScript('contract.mjs', ['validate', path.join(d4, '.vismith', 'contract.json')]).code, 0);

    const d5 = path.join(dir, 'glass-dark');
    await fs.mkdir(d5, { recursive: true });
    const r5 = runScript('contract.mjs', ['init', '--dir', d5, '--palette', 'dimmed-slate', '--surface', 'glassmorphism']);
    assert.equal(r5.code, 0, r5.stderr);
    const c5 = JSON.parse(await fs.readFile(path.join(d5, '.vismith', 'contract.json'), 'utf8'));
    assert.ok(!c5.style.do_not.some((x) => /玻璃拟态|毛玻璃|glassmorph/i.test(x)));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #3: capture.mjs V-07 多层 box-shadow 全层扫描与 outlined-button 阴影边界识别', async (t) => {
  // 无浏览器降级保障（exit 0 + V-00）
  const deg = runScript('capture.mjs', [path.join(ROOT, 'tests', 'fixtures', 'checks', 'bad.html'), '--browser', 'none', '--json']);
  assert.equal(deg.code, 0, deg.stderr);
  assert.equal(JSON.parse(deg.stdout).status, 'degraded');

  const browser = await findBrowser();
  if (!browser) { t.skip('未安装本地 Chrome/Edge，跳过 Seam 3 渲染断言'); return; }

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-v07-'));
  try {
    const html = path.join(dir, 'v07-shadows.html');
    await fs.writeFile(html, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
      body { margin: 0; padding: 24px; background: #E4E9F2; color: #0F172A; font: 16px/1.5 system-ui, sans-serif; display: flex; flex-direction: column; gap: 16px; align-items: flex-start; }
      .neu-input {
        width: 240px; height: 38px; padding: 0 12px; border: none; border-radius: 12px;
        background: #E4E9F2; color: #0F172A;
        box-shadow: -8px -8px 18px rgba(255, 255, 255, 0.92), 8px 8px 18px rgba(71, 85, 105, 0.85);
      }
      .neu-input-mid {
        width: 240px; height: 38px; padding: 0 12px; border: none; border-radius: 12px;
        background: #E4E9F2; color: #0F172A;
        box-shadow: -8px -8px 18px rgba(255, 255, 255, 0.92), 8px 8px 18px rgba(163, 177, 198, 0.62);
      }
      .neu-btn {
        padding: 10px 18px; border-radius: 12px; background: #E4E9F2; color: #0F172A;
        border: 1px solid rgba(255, 255, 255, 0.52);
        box-shadow: -6px -6px 14px rgba(255, 255, 255, 0.92), 6px 6px 14px rgba(120, 136, 162, 0.72);
      }
      .ring-btn-ok {
        padding: 10px 18px; border-radius: 8px; background: transparent; color: #0F172A;
        border: none;
        box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.42);
      }
      .ring-btn-dim {
        padding: 10px 18px; border-radius: 8px; background: transparent; color: #0F172A;
        border: none;
        box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.08);
      }
      .ghost-btn {
        padding: 10px 18px; border-radius: 8px; background: transparent; color: #0F172A;
        border: none; box-shadow: none;
      }
    </style></head><body>
      <h1>多层阴影与描边按钮 V-07 光学回归</h1>
      <input class="neu-input" aria-label="强暗影新拟态输入框" value="清晰轮廓">
      <input class="neu-input-mid" aria-label="标准新拟态输入框" value="中等轮廓">
      <button class="neu-btn" type="button">浮雕按钮</button>
      <button class="ring-btn-ok" type="button">清晰影环按钮</button>
      <button class="ring-btn-dim" type="button">过淡影环按钮</button>
      <button class="ghost-btn" type="button">纯文字幽灵按钮</button>
    </body></html>`, 'utf8');

    const res = runScript('capture.mjs', [html, '--no-shots', '--viewports', '1280x800', '--wait', '120', '--json']);
    assert.equal(res.code, 0, res.stderr);
    const data = JSON.parse(res.stdout);
    const v07 = data.findings.filter((f) => f.id === 'V-07');
    const summary = v07.map((f) => `${f.severity}:${f.evidence.selector}:${f.evidence.detail}`).join(' | ');

    // 1. 多层阴影第二层深色阴影 >= 3.0:1 -> neu-input 既无 V-07 error 也无 V-07 warning
    assert.ok(!v07.some((f) => /neu-input(?!-mid)/.test(f.evidence.selector)), '强暗影多层 box-shadow 输入框不应触发 V-07：' + summary);

    // 2. 标准新拟态双层阴影（白高光 1.20 + 冷灰暗影 ~1.41）-> 不得因首层白高光误报 V-07 error（<1.35），应按暗影层报 warning（<3.0）
    assert.ok(!v07.some((f) => f.severity === 'error' && /neu-input-mid/.test(f.evidence.selector)), '双层新拟态输入框不得被首层白高光误判为 V-07 error：' + summary);
    assert.ok(v07.some((f) => f.severity === 'warning' && /neu-input-mid/.test(f.evidence.selector)), '双层新拟态输入框（暗影 ~1.41 < 3.0）应报 V-07 warning：' + summary);

    // 3. 浮雕按钮虽含 1px 浅白微高光边，但多层阴影深层 >= 1.45 -> 不应误报 outlined-button
    assert.ok(!v07.some((f) => /neu-btn/.test(f.evidence.selector)), '带有效深色阴影轮廓的新拟态按钮不应误报 V-07：' + summary);

    // 4. border: none + 清晰 0 0 0 1px 影环按钮 -> 不应误报
    assert.ok(!v07.some((f) => /ring-btn-ok/.test(f.evidence.selector)), '清晰 0 0 0 1px 影环按钮不应触发 V-07：' + summary);

    // 5. border: none + 过淡 0 0 0 1px 影环按钮（~1.16 < 1.45）-> 应被 outlined-button 捕获为 warning
    assert.ok(v07.some((f) => f.severity === 'warning' && /ring-btn-dim/.test(f.evidence.selector) && /outlined-button/.test(f.evidence.detail)), '过淡 0 0 0 1px 影环按钮应被 V-07 outlined-button 捕获：' + summary);

    // 6. 无边无影的纯幽灵按钮 -> 不应误报
    assert.ok(!v07.some((f) => /ghost-btn/.test(f.evidence.selector)), '无边无影幽灵按钮不应触发 V-07：' + summary);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #3: capture.mjs V-01 多色标渐变（linear / radial / conic）按最坏色标 MIN 判定对比度', async (t) => {
  const browser = await findBrowser();
  if (!browser) { t.skip('未安装本地 Chrome/Edge，跳过 Seam 3 渲染断言'); return; }

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-v01-'));
  try {
    const html = path.join(dir, 'v01-gradients.html');
    await fs.writeFile(html, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
      body { margin: 0; padding: 20px; background: #0F172A; font: 16px/1.5 system-ui, sans-serif; display: grid; gap: 12px; }
      .box { padding: 14px 18px; border-radius: 8px; }
      .grad-linear-bad { background: linear-gradient(90deg, #0F172A 0%, #1E293B 50%, #F8FAFC 100%); color: #FFFFFF; }
      .grad-radial-bad { background: radial-gradient(circle, #E2E8F0 0%, #0F172A 100%); color: #FFFFFF; }
      .grad-conic-bad { background: conic-gradient(from 0deg, #0F172A, #1E3A8A, #F1F5F9, #0F172A); color: #FFFFFF; }
      .grad-all-good { background: linear-gradient(135deg, #0F172A 0%, #1E293B 50%, #1D4ED8 100%); color: #FFFFFF; }
      .grad-wrap { background: linear-gradient(90deg, #0F172A, #1E293B); padding: 14px; border-radius: 8px; }
      .glass-on-grad { background: rgba(255, 255, 255, 0.88); color: #0F172A; padding: 10px 14px; border-radius: 6px; }
    </style></head><body>
      <div class="box grad-linear-bad">线性渐变含浅色标白字发糊</div>
      <div class="box grad-radial-bad">径向渐变含浅色标白字发糊</div>
      <div class="box grad-conic-bad">圆锥渐变含浅色标白字发糊</div>
      <div class="box grad-all-good">全深色标高对比白字</div>
      <div class="grad-wrap"><div class="glass-on-grad">深色渐变上的浅色毛玻璃深字</div></div>
    </body></html>`, 'utf8');

    const res = runScript('capture.mjs', [html, '--no-shots', '--viewports', '1280x800', '--wait', '120', '--json']);
    assert.equal(res.code, 0, res.stderr);
    const data = JSON.parse(res.stdout);
    const v01 = data.findings.filter((f) => f.id === 'V-01' && f.severity === 'error');
    const summary = v01.map((f) => `${f.evidence.selector}:${f.evidence.detail}`).join(' | ');

    assert.ok(v01.some((f) => /grad-linear-bad/.test(f.evidence.selector)), 'V-01 应捕获线性渐变中最坏浅色标：' + summary);
    assert.ok(v01.some((f) => /grad-radial-bad/.test(f.evidence.selector)), 'V-01 应捕获径向渐变中最坏浅色标：' + summary);
    assert.ok(v01.some((f) => /grad-conic-bad/.test(f.evidence.selector)), 'V-01 应捕获圆锥渐变中最坏浅色标：' + summary);
    assert.ok(!v01.some((f) => /grad-all-good/.test(f.evidence.selector)), '全深色标渐变（MIN >= 6.7:1）不应误报 V-01：' + summary);
    assert.ok(!v01.some((f) => /glass-on-grad/.test(f.evidence.selector)), '深色渐变上的浅色半透明卡片配深字不应误报 V-01：' + summary);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #3 回归: capture.mjs V-01 穿透内联 data:image/svg+xml 微纹理底图捕获低对比文字，且仍跳过真实栅格图底', async (t) => {
  const browser = await findBrowser();
  if (!browser) { t.skip('未安装本地 Chrome/Edge，跳过 Seam 3 渲染断言'); return; }

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-svgtex-'));
  try {
    const html = path.join(dir, 'svg-texture-v01.html');
    const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const svgTex = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12'%3E%3Ccircle cx='3' cy='3' r='1' fill='rgba(15,23,42,0.06)'/%3E%3C/svg%3E")`;
    await fs.writeFile(html, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
      body { margin: 0; padding: 24px; background: #FFFFFF; color: #0F172A; font: 16px/1.5 system-ui, sans-serif; display: grid; gap: 16px; }
      .svg-tex-low {
        padding: 16px; border-radius: 8px;
        background-color: #FFFFFF;
        background-image: ${svgTex};
        color: #CBD5E1;
      }
      .svg-tex-good {
        padding: 16px; border-radius: 8px;
        background-color: #FFFFFF;
        background-image: ${svgTex};
        color: #0F172A;
      }
      .svg-tex-grad-low {
        padding: 16px; border-radius: 8px;
        background-image: ${svgTex}, linear-gradient(90deg, #0F172A 0%, #F8FAFC 100%);
        color: #FFFFFF;
      }
      .raster-bg-card {
        padding: 16px; border-radius: 8px;
        background-color: #FFFFFF;
        background-image: url("${tinyPng}");
        color: #CBD5E1;
      }
    </style></head><body>
      <h1>内联 SVG 微纹理 V-01 穿透回归</h1>
      <div class="svg-tex-low">白底叠加内联 SVG 纹理上的极浅灰文字应被 V-01 捕获</div>
      <div class="svg-tex-good">白底叠加内联 SVG 纹理上的高对比深墨文字不应误报</div>
      <div class="svg-tex-grad-low">SVG 纹理叠渐变浅端白字应被 V-01 捕获</div>
      <div class="raster-bg-card">真实栅格 PNG 底图应按未知底色跳过</div>
    </body></html>`, 'utf8');

    const res = runScript('capture.mjs', [html, '--no-shots', '--viewports', '1280x800', '--wait', '120', '--json']);
    assert.equal(res.code, 0, res.stderr);
    const data = JSON.parse(res.stdout);
    const v01 = data.findings.filter((f) => f.id === 'V-01' && f.severity === 'error');
    const summary = v01.map((f) => `${f.evidence.selector}:${f.evidence.detail}`).join(' | ');

    assert.ok(
      v01.some((f) => /svg-tex-low/.test(f.evidence.selector)),
      '内联 data:image/svg+xml 微纹理上的低对比文字必须被 V-01 捕获：' + summary
    );
    assert.ok(
      v01.some((f) => /svg-tex-grad-low/.test(f.evidence.selector)),
      '内联 SVG 纹理叠加多色标渐变中的低对比文字必须被 V-01 捕获：' + summary
    );
    assert.ok(
      !v01.some((f) => /svg-tex-good/.test(f.evidence.selector)),
      '内联 SVG 纹理上的高对比文字不应误报 V-01：' + summary
    );
    assert.ok(
      !v01.some((f) => /raster-bg-card/.test(f.evidence.selector)),
      '真实栅格 PNG 背景图仍应按未知底图跳过，不应误报 V-01：' + summary
    );
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #3: surfaces.json a11y_guardrails V-07 阈值口径与 capture.mjs 实测阈值一致（无矛盾数字）', () => {
  const sRes = runScript('contract.mjs', ['surfaces', '--json']);
  assert.equal(sRes.code, 0, sRes.stderr);
  const surfaces = JSON.parse(sRes.stdout);

  const clean = surfaces.find((s) => s.id === 'clean-layered');
  const cleanGuard = clean.a11y_guardrails.join(' ');
  assert.match(cleanGuard, /1\.45:1/, 'clean-layered 应写明描边按钮 V-07 >= 1.45:1');
  assert.match(cleanGuard, /1\.35:1/, 'clean-layered 应写明表单控件 V-07 底线 >= 1.35:1');
  assert.match(cleanGuard, /3\.0:1/, 'clean-layered 应写明表单控件 V-07 目标 >= 3.0:1');

  const clay = surfaces.find((s) => s.id === 'claymorphism');
  const clayGuard = clay.a11y_guardrails.join(' ');
  assert.ok(!/1\.8:1/.test(clayGuard), 'claymorphism 不应残留与 V-07 阈值矛盾的 1.8:1');
  assert.match(clayGuard, /1\.45:1/, 'claymorphism 应与 V-07 描边按钮 1.45:1 对齐');
  assert.match(clayGuard, /1\.35:1/, 'claymorphism 应与 V-07 表单底线 1.35:1 对齐');
  assert.match(clayGuard, /3\.0:1/, 'claymorphism 应与 V-07 表单目标 3.0:1 对齐');

  // 所有提及 V-07 的 guardrail 仅允许引用实际 V-07 阈值集合（1.35 / 1.45 / 3.0）
  const allowedV07 = new Set(['1.35', '1.45', '3.0', '3']);
  for (const s of surfaces) {
    for (const line of s.a11y_guardrails) {
      if (!/V-07/i.test(line)) continue;
      const ratios = [...line.matchAll(/(\d+(?:\.\d+)?)\s*:\s*1/g)].map((m) => m[1]);
      assert.ok(ratios.length > 0, `${s.id} 提及 V-07 但未标明对比度阈值`);
      for (const r of ratios) {
        assert.ok(allowedV07.has(r), `${s.id} 的 V-07 护栏包含与 capture.mjs 不一致的阈值 ${r}:1 — "${line}"`);
      }
    }
  }
});

test('v0.4 #4: CHK-13 动态读取 surfaces.json、限定 styleBlocks 不误扫 <script>、并捕获 1.5px/2.5px/3px、var(--border) 与 0 5px 0 硬投影', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-chk13-'));
  try {
    // 1. HTML 中仅 <script> 含类似 CSS 规则串时不得误报 heavy-border-on-shadow
    const scriptOnlyHtml = path.join(dir, 'script-only.html');
    await fs.writeFile(scriptOnlyHtml, `<!doctype html><html lang="zh-CN"><head><style>
      .card { border: 1px solid rgba(0,0,0,0.08); box-shadow: 0 1px 2px rgba(0,0,0,0.04); }
    </style></head><body><h1>Demo</h1><script>
      const demoSnippet = ".card { border: 2px solid #111111; box-shadow: 0 6px 14px rgba(0,0,0,0.25); }";
      console.log(demoSnippet);
    </script></body></html>`, 'utf8');
    const cleanDir = path.join(dir, 'c-clean');
    await fs.mkdir(cleanDir, { recursive: true });
    assert.equal(runScript('contract.mjs', ['init', '--dir', cleanDir, '--palette', 'swiss-mono', '--surface', 'clean-layered']).code, 0);
    const cleanContract = path.join(cleanDir, '.vismith', 'contract.json');

    const rScript = runScript('checks.mjs', [scriptOnlyHtml, '--contract', cleanContract, '--rules', 'CHK-13', '--json']);
    assert.equal(rScript.code, 0, rScript.stderr);
    const scriptRules = JSON.parse(rScript.stdout).findings.filter((f) => f.id === 'CHK-13').map((f) => f.rule);
    assert.ok(!scriptRules.includes('heavy-border-on-shadow'), '<script> 内文本不得误报 heavy-border-on-shadow：' + JSON.stringify(scriptRules));

    // 2. clean-layered（allows_framed_shadow=false）下应捕获 1.5px / 2.5px / 3px、var(--border) 与 0 5px 0 硬偏移阴影
    const cases = [
      ['1.5px + blur shadow', '.card { border: 1.5px solid #334155; box-shadow: 0 4px 12px rgba(0,0,0,0.15); }'],
      ['2.5px + hard offset 0 5px 0', '.card { border: 2.5px solid #111111; box-shadow: 0 5px 0 #111111; }'],
      ['3px + diagonal hard offset', '.card { border: 3px solid #0F172A; box-shadow: 5px 5px 0 #0F172A; }'],
      ['var(--border) unresolved + 0 5px 0', '.card { border: 1px solid var(--border); box-shadow: 0 5px 0 #D8E2EC; }'],
      ['var(--border-strong) solid hex + blur shadow', ':root { --border-strong: #CBD5E1; } .card { border: 1px solid var(--border-strong); box-shadow: 0 4px 12px rgba(0,0,0,0.15); }']
    ];
    for (let i = 0; i < cases.length; i++) {
      const [label, css] = cases[i];
      const f = path.join(dir, `hit-${i}.css`);
      await fs.writeFile(f, css, 'utf8');
      const res = runScript('checks.mjs', [f, '--contract', cleanContract, '--rules', 'CHK-13', '--json']);
      assert.equal(res.code, 0, res.stderr);
      const rules = JSON.parse(res.stdout).findings.filter((x) => x.id === 'CHK-13').map((x) => x.rule);
      assert.ok(rules.includes('heavy-border-on-shadow'), `clean-layered 下应捕获 "${label}"，实际：${JSON.stringify(rules)}`);
    }

    // 3. 1px whisper rgba 边或 0 0 0 1px 影代边不得误报
    const safeCss = path.join(dir, 'safe.css');
    await fs.writeFile(safeCss, `
      :root { --border: rgba(0, 0, 0, 0.08); }
      .whisper { border: 1px solid var(--border); box-shadow: 0 4px 12px rgba(0,0,0,0.06); }
      .ring { border: 1px solid #CBD5E1; box-shadow: 0 0 0 1px rgba(0,0,0,0.08); }
    `, 'utf8');
    const rSafe = runScript('checks.mjs', [safeCss, '--contract', cleanContract, '--rules', 'CHK-13', '--json']);
    assert.equal(rSafe.code, 0, rSafe.stderr);
    const safeRules = JSON.parse(rSafe.stdout).findings.filter((x) => x.id === 'CHK-13').map((x) => x.rule);
    assert.ok(!safeRules.includes('heavy-border-on-shadow'), '1px 低语 rgba 边与 0 0 0 1px 影代边不应误报：' + JSON.stringify(safeRules));

    // 4. 动态对齐 surfaces.json 中全部 12 套材质的 allows_framed_shadow 标志
    const surfaces = JSON.parse(runScript('contract.mjs', ['surfaces', '--json']).stdout);
    const framedCss = path.join(dir, 'framed.css');
    await fs.writeFile(framedCss, '.card { border: 2.5px solid #111111; box-shadow: 0 5px 0 #111111; }', 'utf8');
    const tpl = JSON.parse(await fs.readFile(cleanContract, 'utf8'));
    for (const s of surfaces) {
      const c = structuredClone(tpl);
      c.style.surface = s.id;
      const cFile = path.join(dir, `contract-${s.id}.json`);
      await fs.writeFile(cFile, JSON.stringify(c, null, 2), 'utf8');
      const res = runScript('checks.mjs', [framedCss, '--contract', cFile, '--rules', 'CHK-13', '--json']);
      assert.equal(res.code, 0, res.stderr);
      const hasHit = JSON.parse(res.stdout).findings.some((x) => x.id === 'CHK-13' && x.rule === 'heavy-border-on-shadow');
      if (s.css_recipe && s.css_recipe.allows_framed_shadow) {
        assert.equal(hasHit, false, `${s.id}（allows_framed_shadow=true）不应报 heavy-border-on-shadow`);
      } else {
        assert.equal(hasHit, true, `${s.id}（allows_framed_shadow=false）应报 heavy-border-on-shadow`);
      }
    }
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #4: CHK-14 感知 contract.style.surface 并排除 --chart-*（playful-mint 零自触发，clean-layered 与 14b/14c 不放宽）', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-chk14-'));
  try {
    // 1. playful-mint + clean-layered 声明 --chart-1..4 不得触发 multi-hue-clash
    const pmDir = path.join(dir, 'pm-clean');
    await fs.mkdir(pmDir, { recursive: true });
    assert.equal(runScript('contract.mjs', ['init', '--dir', pmDir, '--palette', 'playful-mint', '--surface', 'clean-layered']).code, 0);
    const pmContract = path.join(pmDir, '.vismith', 'contract.json');
    const chartCss = path.join(dir, 'chart.css');
    await fs.writeFile(chartCss, `:root {
      --chart-1: #1F7A00;
      --chart-2: #0062CC;
      --chart-3: #C44108;
      --chart-4: #5E1D63;
      --color-chart-5: #0F766E;
    }
    body { background: #F7F7F7; color: #222222; }`, 'utf8');
    const rChart = runScript('checks.mjs', [chartCss, '--contract', pmContract, '--rules', 'CHK-14', '--json']);
    assert.equal(rChart.code, 0, rChart.stderr);
    const chartRules = JSON.parse(rChart.stdout).findings.filter((f) => f.id === 'CHK-14').map((f) => f.rule);
    assert.deepEqual(chartRules, [], 'playful-mint 的 --chart-* 变量不得自触发 CHK-14：' + JSON.stringify(chartRules));

    // 2. 非 --chart-* 多高饱和撞色 + 高彩画布在 clean-layered 下仍必须触发 14a 与 14d
    const boldContractObj = JSON.parse(await fs.readFile(pmContract, 'utf8'));
    boldContractObj.tokens.colors.surface_page = '#008080'; // 高彩度画布（如 90s 桌面青）
    const cleanBoldContract = path.join(dir, 'clean-bold.json');
    await fs.writeFile(cleanBoldContract, JSON.stringify(boldContractObj, null, 2), 'utf8');
    const vividCss = path.join(dir, 'vivid.css');
    await fs.writeFile(vividCss, `:root {
      --tile-a: #1F7A00;
      --tile-b: #0062CC;
      --tile-c: #C44108;
      --tile-d: #7C3AED;
    }`, 'utf8');
    const rCleanBold = runScript('checks.mjs', [vividCss, '--contract', cleanBoldContract, '--rules', 'CHK-14', '--json']);
    assert.equal(rCleanBold.code, 0, rCleanBold.stderr);
    const cleanBoldRules = new Set(JSON.parse(rCleanBold.stdout).findings.filter((f) => f.id === 'CHK-14').map((f) => f.rule));
    assert.ok(cleanBoldRules.has('canvas-over-tinted'), 'clean-layered 下高彩画布仍应触发 CHK-14a');
    assert.ok(cleanBoldRules.has('multi-hue-clash'), 'clean-layered 下非 chart 多高饱和变量仍应触发 CHK-14d');

    // 3. 显式声明硬框/复古/高对比表面语法时放行 14a 与 14d
    for (const surfaceId of ['retro-os', 'neobrutalism', 'candy-arcade', 'risograph-bauhaus', 'crt-synth', 'tactile-hardware']) {
      const sc = structuredClone(boldContractObj);
      sc.style.surface = surfaceId;
      const scPath = path.join(dir, `chk14-${surfaceId}.json`);
      await fs.writeFile(scPath, JSON.stringify(sc, null, 2), 'utf8');
      const rSurf = runScript('checks.mjs', [vividCss, '--contract', scPath, '--rules', 'CHK-14', '--json']);
      assert.equal(rSurf.code, 0, rSurf.stderr);
      const sRules = new Set(JSON.parse(rSurf.stdout).findings.filter((f) => f.id === 'CHK-14').map((f) => f.rule));
      assert.ok(!sRules.has('canvas-over-tinted'), `${surfaceId} 不应误报 CHK-14a canvas-over-tinted`);
      assert.ok(!sRules.has('multi-hue-clash'), `${surfaceId} 不应误报 CHK-14d multi-hue-clash`);
    }

    // 4. 14b（暗底亮青）与 14c（紫蓝渐变）在硬框/暗色材质下仍不可放宽
    const crtContract = structuredClone(boldContractObj);
    crtContract.style.surface = 'crt-synth';
    crtContract.tokens.colors.surface_page = '#0B0E0D';
    crtContract.tokens.colors.accent = '#38BDF8';
    const crtPath = path.join(dir, 'crt-bad.json');
    await fs.writeFile(crtPath, JSON.stringify(crtContract, null, 2), 'utf8');
    const gradCss = path.join(dir, 'grad.css');
    await fs.writeFile(gradCss, '.hero { background: linear-gradient(90deg, #7c3aed, #3b82f6); }', 'utf8');
    const rCrt = runScript('checks.mjs', [gradCss, '--contract', crtPath, '--rules', 'CHK-14', '--json']);
    assert.equal(rCrt.code, 0, rCrt.stderr);
    const crtRules = new Set(JSON.parse(rCrt.stdout).findings.filter((f) => f.id === 'CHK-14').map((f) => f.rule));
    assert.ok(crtRules.has('cyan-on-dark'), 'crt-synth 下暗底亮青仍必须触发 CHK-14b');
    assert.ok(crtRules.has('purple-blue-gradient'), '紫蓝渐变仍必须触发 CHK-14c');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #4: CHK-01 增补 text_on_accent × accent 与 neutrals × surface_page / surface_raised 对比度检查', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-chk01-'));
  try {
    const css = path.join(dir, 'base.css');
    await fs.writeFile(css, '.box { padding: 16px; }', 'utf8');
    const baseContract = {
      version: 1,
      meta: { product_type: 'saas-dashboard', audience: '工程团队', scenarios: [] },
      style: { direction: '冷石建筑工作台', surface: 'clean-layered', do_not: [] },
      tokens: {
        colors: {
          surface: '#FFFFFF',
          surface_page: '#FAFAFA',
          surface_raised: '#FFFFFF',
          primary: '#1D4ED8',
          text_on_primary: '#FFFFFF',
          accent: '#0062CC',
          text_on_accent: '#FFFFFF',
          neutrals: ['#171717', '#525252']
        },
        typography: { display: 'Inter', body: 'Inter', scale: [14, 16] },
        spacing: { base: 4, scale: [4, 8, 16] }
      },
      a11y: { min_contrast_normal_text: 4.5, focus_visible: 'required', keyboard: 'required' },
      precedence: ['invariants', 'a11y_hard', 'project_constraints', 'tokens', 'style_preferences']
    };

    const runChk01 = async (name, mutate) => {
      const c = structuredClone(baseContract);
      mutate(c);
      const p = path.join(dir, name);
      await fs.writeFile(p, JSON.stringify(c, null, 2), 'utf8');
      const r = runScript('checks.mjs', [css, '--contract', p, '--rules', 'CHK-01', '--json']);
      assert.equal(r.code, 0, r.stderr);
      return JSON.parse(r.stdout).findings.filter((f) => f.id === 'CHK-01');
    };

    // 1. 全部合规 -> 0 error
    const okFindings = await runChk01('ok.json', () => {});
    assert.equal(okFindings.filter((f) => f.severity === 'error').length, 0, JSON.stringify(okFindings));

    // 2. text_on_accent 对 accent 低对比 -> floor error
    const badAccent = await runChk01('bad-accent.json', (c) => {
      c.tokens.colors.accent = '#FACC15';
      c.tokens.colors.text_on_accent = '#FFFFFF';
    });
    const accentErr = badAccent.find((f) => f.severity === 'error' && f.confidence === 'certain' && /text_on_accent/.test(f.evidence.detail));
    assert.ok(accentErr, '应捕获 text_on_accent 对 accent 低对比：' + JSON.stringify(badAccent));

    // 3. neutrals 对 surface 通过，但对 surface_page 失败 -> floor error
    const badPage = await runChk01('bad-page.json', (c) => {
      c.tokens.colors.surface_page = '#9CA3AF';
    });
    const pageErr = badPage.find((f) => f.severity === 'error' && f.confidence === 'certain' && /surface_page/.test(f.evidence.detail));
    assert.ok(pageErr, '应捕获 neutrals 对 surface_page 低对比：' + JSON.stringify(badPage));

    // 4. neutrals 对 surface/surface_page 通过，但对 surface_raised 失败 -> floor error
    const badRaised = await runChk01('bad-raised.json', (c) => {
      c.tokens.colors.surface_raised = '#A1A1AA';
    });
    const raisedErr = badRaised.find((f) => f.severity === 'error' && f.confidence === 'certain' && /surface_raised/.test(f.evidence.detail));
    assert.ok(raisedErr, '应捕获 neutrals 对 surface_raised 低对比：' + JSON.stringify(badRaised));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #5: Seam 2 — direction.mjs validateCandidates 校验 surface/palette 合法性与极性，renderCards 展示 surface', async () => {
  const base = JSON.parse((await fs.readFile(path.join(ROOT, 'tests', 'fixtures', 'direction-candidates.json'), 'utf8')).replace(/^\uFEFF/, ''));

  // 1. 合法的 surface 与 palette（含 light / dark / saturated）全部通过
  const ok = structuredClone(base);
  ok.candidates[0].surface = 'paper-cut';        // light -> supported_tones: ['light']
  ok.candidates[0].palette = 'warm-studio';      // light
  ok.candidates[1].surface = 'neumorphism';      // light -> supported_tones: ['light']
  ok.candidates[1].palette = 'fintech-cool';     // light
  ok.candidates[2].surface = 'tactile-hardware'; // dark -> supported_tones: ['light', 'dark']
  ok.candidates[2].palette = 'graphite-console'; // dark
  ok.candidates[3].surface = 'crt-synth';        // dark -> supported_tones: ['dark']
  ok.candidates[3].palette = 'emerald-studio';   // dark
  ok.candidates[4].surface = 'risograph-bauhaus'; // saturated -> 放行
  assert.deepEqual(validateCandidates(ok), [], '合法 surface × palette × paper_tone 应全部通过');

  // saturated + 单独 palette（dark 或 light）放行
  const okSatPal = structuredClone(ok);
  delete okSatPal.candidates[4].surface;
  okSatPal.candidates[4].palette = 'void-editorial';
  assert.deepEqual(validateCandidates(okSatPal), [], 'paper_tone=saturated 搭配合法 palette 应放行');

  // 2. 不存在的 surface 被拦截
  const badSurf = structuredClone(base);
  badSurf.candidates[0].surface = 'frosted-lava-99';
  const badSurfErrs = validateCandidates(badSurf);
  assert.ok(badSurfErrs.some((e) => /surface/.test(e) && /frosted-lava-99/.test(e)), '未知 surface 应报错：' + JSON.stringify(badSurfErrs));

  // 3. 跨极性 surface × paper_tone 被拦截（dark + neumorphism；light + crt-synth）
  const clashDarkNeu = structuredClone(base);
  clashDarkNeu.candidates[2].surface = 'neumorphism'; // #3 is paper_tone: dark
  const darkNeuErrs = validateCandidates(clashDarkNeu);
  assert.ok(darkNeuErrs.some((e) => /neumorphism/.test(e) && /dark/.test(e)), 'dark + neumorphism 应报极性不兼容：' + JSON.stringify(darkNeuErrs));

  const clashLightCrt = structuredClone(base);
  clashLightCrt.candidates[0].surface = 'crt-synth'; // #1 is paper_tone: light
  const lightCrtErrs = validateCandidates(clashLightCrt);
  assert.ok(lightCrtErrs.some((e) => /crt-synth/.test(e) && /light/.test(e)), 'light + crt-synth 应报极性不兼容：' + JSON.stringify(lightCrtErrs));

  // 4. 不存在的 palette 被拦截
  const badPal = structuredClone(base);
  badPal.candidates[1].palette = 'nonexistent-palette-42';
  const badPalErrs = validateCandidates(badPal);
  assert.ok(badPalErrs.some((e) => /palette/.test(e) && /nonexistent-palette-42/.test(e)), '未知 palette 应报错：' + JSON.stringify(badPalErrs));

  // 5. 跨极性 palette × paper_tone 被拦截（light + graphite-console；dark + swiss-mono）
  const clashLightDarkPal = structuredClone(base);
  clashLightDarkPal.candidates[0].palette = 'graphite-console'; // #1 light, palette dark
  const ldpErrs = validateCandidates(clashLightDarkPal);
  assert.ok(ldpErrs.some((e) => /graphite-console/.test(e) && /light/.test(e)), 'light + 暗色色板应报错：' + JSON.stringify(ldpErrs));

  const clashDarkLightPal = structuredClone(base);
  clashDarkLightPal.candidates[3].palette = 'swiss-mono'; // #4 dark, palette light
  const dlpErrs = validateCandidates(clashDarkLightPal);
  assert.ok(dlpErrs.some((e) => /swiss-mono/.test(e) && /dark/.test(e)), 'dark + 浅色色板应报错：' + JSON.stringify(dlpErrs));

  // 5b. paper_tone=saturated 同时指定互斥的 surface 与 palette 时仍拦截
  const clashSatPair = structuredClone(base);
  clashSatPair.candidates[4].surface = 'neumorphism';      // light-only
  clashSatPair.candidates[4].palette = 'graphite-console'; // dark
  const satPairErrs = validateCandidates(clashSatPair);
  assert.ok(satPairErrs.some((e) => /neumorphism/.test(e) && /graphite-console/.test(e)), 'saturated 下 surface × palette 跨极性应报错：' + JSON.stringify(satPairErrs));

  // 6. renderCards 在主卡（hero）与网格卡中展示 surface，且零脚本/零外链
  const html = renderCards(ok, 4, 'surf-key-1', '2026-12-05T10:00:00Z');
  assert.ok(html.includes('crt-synth'), '被抽中的 hero 卡片应展示 surface');
  assert.ok(html.includes('paper-cut') && html.includes('neumorphism') && html.includes('tactile-hardware'), '其余网格卡片应展示 surface');
  assert.ok(!/<script\b/i.test(html) && !/https?:\/\//i.test(html), '示意卡保持零脚本零外链');
});

test('v0.4 #5: Seam 1 — direction.mjs roll/pick/recent 透传持久化 surface，contract.mjs surfaces --dir 标出近期已用材质', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-dir-surf-'));
  try {
    const base = JSON.parse((await fs.readFile(path.join(ROOT, 'tests', 'fixtures', 'direction-candidates.json'), 'utf8')).replace(/^\uFEFF/, ''));
    base.candidates[0].surface = 'paper-cut';
    base.candidates[0].palette = 'warm-studio';
    base.candidates[1].surface = 'neumorphism';
    base.candidates[1].palette = 'fintech-cool';
    base.candidates[2].surface = 'tactile-hardware';
    base.candidates[2].palette = 'graphite-console';
    base.candidates[3].surface = 'crt-synth';
    base.candidates[3].palette = 'emerald-studio';
    base.candidates[4].surface = 'risograph-bauhaus';

    const candFile = path.join(dir, 'candidates.json');
    await fs.writeFile(candFile, JSON.stringify(base, null, 2), 'utf8');

    // 1. 非法组合 CLI 退出码 2
    const invalid = structuredClone(base);
    invalid.candidates[2].surface = 'neumorphism';
    const badFile = path.join(dir, 'bad.json');
    await fs.writeFile(badFile, JSON.stringify(invalid, null, 2), 'utf8');
    const badRoll = runScript('direction.mjs', ['roll', '--file', badFile, '--dir', dir, '--key', 'k-bad']);
    assert.equal(badRoll.code, 2, '跨极性 surface 应令 roll 退出码 2');
    assert.match(badRoll.stderr, /neumorphism/);

    // 2. 合法 roll 持久化 surface 到 builds.json 并在 stdout / cards / recent 展示
    const roll = runScript('direction.mjs', ['roll', '--file', candFile, '--dir', dir, '--key', 'surf-roll-1']);
    assert.equal(roll.code, 0, roll.stderr);
    const assignedIdx = parseInt(/被指派：#(\d+)/.exec(roll.stdout)[1], 10);
    const assignedSurf = base.candidates[assignedIdx - 1].surface;
    assert.ok(roll.stdout.includes(assignedSurf), 'roll stdout 应展示被指派材质：' + roll.stdout);

    const builds = JSON.parse(await fs.readFile(path.join(dir, '.vismith', 'builds.json'), 'utf8'));
    assert.equal(builds.builds.length, 1);
    const rec = builds.builds[0];
    assert.equal(rec.candidates[0].surface, 'paper-cut');
    assert.equal(rec.candidates[0].palette, 'warm-studio');
    assert.equal(rec.candidates[assignedIdx - 1].surface, assignedSurf);
    assert.equal(rec.assigned_surface, assignedSurf);

    const cardsHtml = await fs.readFile(path.join(dir, '.vismith', 'direction-cards.html'), 'utf8');
    assert.ok(cardsHtml.includes(assignedSurf), 'direction-cards.html 应包含材质名');

    const recent = runScript('direction.mjs', ['recent', '--dir', dir, '--limit', '1']);
    assert.equal(recent.code, 0, recent.stderr);
    assert.ok(recent.stdout.includes(assignedSurf), 'recent stdout 应展示材质：' + recent.stdout);

    // 3. contract.mjs surfaces --dir 标出近期已用材质（文本 + JSON）
    const surfText = runScript('contract.mjs', ['surfaces', '--dir', dir]);
    assert.equal(surfText.code, 0, surfText.stderr);
    const assignedLine = surfText.stdout.split('\n').find((l) => l.includes(assignedSurf));
    assert.ok(assignedLine && assignedLine.includes('[近期已用]'), `surfaces 文本输出应对 ${assignedSurf} 标出 [近期已用]：${assignedLine}`);

    const surfJson = runScript('contract.mjs', ['surfaces', '--dir', dir, '--json']);
    assert.equal(surfJson.code, 0, surfJson.stderr);
    const surfList = JSON.parse(surfJson.stdout);
    assert.equal(surfList.find((s) => s.id === assignedSurf).recently_used, true);
    assert.equal(surfList.find((s) => s.id === 'clean-layered').recently_used, false);

    // 4. pick 改向到 #2（neumorphism）后，surfaces --dir 跟随切换为 neumorphism
    const pick = runScript('direction.mjs', ['pick', '--file', candFile, '--index', '2', '--dir', dir]);
    assert.equal(pick.code, 0, pick.stderr);
    const buildsAfterPick = JSON.parse(await fs.readFile(path.join(dir, '.vismith', 'builds.json'), 'utf8'));
    assert.equal(buildsAfterPick.builds[0].picked_surface, 'neumorphism');

    const surfAfterPick = JSON.parse(runScript('contract.mjs', ['surfaces', '--dir', dir, '--json']).stdout);
    assert.equal(surfAfterPick.find((s) => s.id === 'neumorphism').recently_used, true, 'pick 改向后 surfaces --dir 应标记改向后的材质');
    assert.equal(surfAfterPick.find((s) => s.id === assignedSurf).recently_used, false, '原抽中材质在被 pick 覆盖后不再标记为近期已用');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #5: Seam 1 — search.mjs 中英文新能力关键词稳定召回（无弃权）且旧基线不回退', () => {
  const surfaceQueries = ['neumorphism', '新拟态', '毛玻璃', 'glassmorphism', '新粗野', 'neobrutalism', '复古桌面', 'retro-os', 'surfaces', 'tactile-hardware', 'claymorphism', 'e-ink', 'crt'];
  for (const q of surfaceQueries) {
    const r = runScript('search.mjs', [q, '--json']);
    assert.equal(r.code, 0, `${q}: ${r.stderr}`);
    const out = JSON.parse(r.stdout);
    assert.equal(out.abstain, false, `查询 "${q}" 不应弃权，输出：${r.stdout}`);
    assert.equal(out.results[0].id, 'surface-grammars', `查询 "${q}" 应首选 surface-grammars，实际：${JSON.stringify(out.results.slice(0, 2))}`);
  }

  for (const q of ['视觉检查', 'APCA']) {
    const r = runScript('search.mjs', [q, '--json']);
    assert.equal(r.code, 0, `${q}: ${r.stderr}`);
    const out = JSON.parse(r.stdout);
    assert.equal(out.abstain, false, `查询 "${q}" 不应弃权，输出：${r.stdout}`);
    assert.equal(out.results[0].id, 'visual-check-gate', `查询 "${q}" 应首选 visual-check-gate，实际：${JSON.stringify(out.results.slice(0, 2))}`);
  }

  const dmd = runScript('search.mjs', ['DESIGN.md', '--json']);
  assert.equal(dmd.code, 0, dmd.stderr);
  const dmdOut = JSON.parse(dmd.stdout);
  assert.equal(dmdOut.abstain, false, `查询 "DESIGN.md" 不应弃权：${dmd.stdout}`);
  assert.equal(dmdOut.results[0].id, 'contract-usage', `查询 "DESIGN.md" 应首选 contract-usage，实际：${JSON.stringify(dmdOut.results.slice(0, 2))}`);

  // 既有高频查询不回退
  const contrast = JSON.parse(runScript('search.mjs', ['对比度', '--json']).stdout);
  assert.equal(contrast.abstain, false);
  assert.equal(contrast.results[0].id, 'contrast-principle');
});

test('v0.4 #5: Seam 1 — archetypes-modern-ui.md 计数校正为 30 套并包含 cobalt-noir，且 budget.mjs 全绿', async () => {
  const archPath = path.join(ROOT, 'vismith', 'assets', 'knowledge', 'archetypes-modern-ui.md');
  const text = await fs.readFile(archPath, 'utf8');
  assert.ok(!text.includes('26 套'), 'archetypes-modern-ui.md 不应残留过时的 "26 套"');
  assert.ok(text.includes('30 套'), 'archetypes-modern-ui.md 应更新为 "30 套"');
  assert.ok(text.includes('cobalt-noir'), 'archetypes-modern-ui.md 应补齐 cobalt-noir');

  const budgetRes = runScript('budget.mjs', []);
  assert.equal(budgetRes.code, 0, budgetRes.stdout + budgetRes.stderr);
  assert.ok(budgetRes.stdout.includes('全部在预算内'), budgetRes.stdout);
});
