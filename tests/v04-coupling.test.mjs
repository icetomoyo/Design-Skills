import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { parseDesignMd, exportDesignMd } from '../vismith/scripts/lib/designmd.mjs';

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
