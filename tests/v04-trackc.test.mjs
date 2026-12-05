import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { extractCssTheme } from '../vismith/scripts/lib/twtheme.mjs';
import { findBrowser } from '../vismith/scripts/capture.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const SCRIPTS = path.join(ROOT, 'vismith', 'scripts');

const EXPECTED_PAIRINGS = [
  'swiss-precision',
  'soft-rounded-ui',
  'industrial-mono',
  'glass-modern-sans',
  'tactile-grotesk',
  'geometric-playful',
  'warm-humanist',
  'bauhaus-display',
  'retro-bitmap-sans',
  'eink-book-serif',
  'crt-terminal-mono',
  'editorial-serif'
];

const VALID_PRODUCT_TYPES = new Set([
  'saas-dashboard',
  'admin-console',
  'marketing-site',
  'consumer-app',
  'creative',
  'data-intensive'
]);

const REMOTE_URL_RE = /https?:\/\/|url\(/i;
const CJK_FALLBACK_RE = /PingFang SC|Hiragino Sans GB|Microsoft YaHei|Songti SC|STSong|SimSun|Noto Sans CJK|Noto Serif CJK/i;
const GENERIC_FAMILY_RE = /(?:sans-serif|serif|monospace)\s*$/;
const MONO_LOCAL_RE = /Cascadia Mono|SFMono-Regular|Consolas|Menlo|Monaco|Courier New|Ubuntu Mono/i;

function runScript(script, args, opts = {}) {
  const res = spawnSync(process.execPath, [path.join(SCRIPTS, script), ...args], {
    cwd: opts.cwd || ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  });
  return { code: res.status ?? 1, stdout: String(res.stdout || ''), stderr: String(res.stderr || '') };
}

test('v0.4 #8: assets/typography.json 完整收录 12 套离线字体配对并与 surfaces.json 双向一致', async () => {
  const typoPath = path.join(ROOT, 'vismith', 'assets', 'typography.json');
  const rawTypoText = await fs.readFile(typoPath, 'utf8');
  assert.ok(!REMOTE_URL_RE.test(rawTypoText), 'typography.json 必须 100% 离线，禁止远程 CDN 或 url()');

  const rawTypo = JSON.parse(rawTypoText);
  const rawSurfaces = JSON.parse(await fs.readFile(path.join(ROOT, 'vismith', 'assets', 'surfaces.json'), 'utf8'));
  const surfaceIds = new Set(rawSurfaces.surfaces.map((s) => s.id));

  assert.equal(rawTypo.version, 1, 'typography.json version 应为 1');
  assert.ok(Array.isArray(rawTypo.pairings), 'typography.json 须包含 pairings 数组');
  assert.equal(rawTypo.pairings.length, 12, 'typography.json 须收录 12 套字体配对');

  const byId = new Map();
  const coveredProductTypes = new Set();

  for (const p of rawTypo.pairings) {
    assert.ok(!byId.has(p.id), `重复的字体配对 ID: ${p.id}`);
    byId.set(p.id, p);

    assert.ok(typeof p.name === 'string' && p.name.trim().length > 0, `${p.id}: 缺少 name`);
    assert.ok(typeof p.mood === 'string' && p.mood.trim().length > 0, `${p.id}: 缺少 mood`);
    assert.ok(Array.isArray(p.recommended_for) && p.recommended_for.length >= 1, `${p.id}: 缺少 recommended_for`);
    for (const pt of p.recommended_for) {
      assert.ok(VALID_PRODUCT_TYPES.has(pt), `${p.id}: 非法 product_type "${pt}"`);
      coveredProductTypes.add(pt);
    }

    assert.ok(Array.isArray(p.recommended_surfaces) && p.recommended_surfaces.length >= 1, `${p.id}: 缺少 recommended_surfaces`);
    for (const sid of p.recommended_surfaces) {
      assert.ok(surfaceIds.has(sid), `${p.id}: recommended_surfaces 引用了不存在的表面材质 "${sid}"`);
    }

    for (const field of ['display', 'body', 'mono', 'cjk_fallback', 'notes']) {
      assert.ok(typeof p[field] === 'string' && p[field].trim().length > 0, `${p.id}: 缺少 ${field}`);
    }

    assert.match(p.display, GENERIC_FAMILY_RE, `${p.id}: display 须以通用字体族结尾`);
    assert.match(p.body, GENERIC_FAMILY_RE, `${p.id}: body 须以通用字体族结尾`);
    assert.match(p.mono, /monospace\s*$/, `${p.id}: mono 须以 monospace 结尾`);
    assert.match(p.mono, MONO_LOCAL_RE, `${p.id}: mono 须包含本地 OS 等宽回退字体`);
    assert.match(p.display, CJK_FALLBACK_RE, `${p.id}: display 须包含离线本地 CJK 回退字体`);
    assert.match(p.body, CJK_FALLBACK_RE, `${p.id}: body 须包含离线本地 CJK 回退字体`);
    assert.match(p.cjk_fallback, CJK_FALLBACK_RE, `${p.id}: cjk_fallback 须包含本地 OS CJK 字体`);

    assert.ok(Array.isArray(p.scale) && p.scale.length >= 5, `${p.id}: scale 至少 5 级字号`);
    for (let i = 0; i < p.scale.length; i++) {
      assert.ok(typeof p.scale[i] === 'number' && p.scale[i] > 0, `${p.id}: scale[${i}] 须为正数`);
      if (i > 0) assert.ok(p.scale[i] > p.scale[i - 1], `${p.id}: scale 须严格递增`);
    }
  }

  for (const expectedId of EXPECTED_PAIRINGS) {
    assert.ok(byId.has(expectedId), `缺少规范字体配对 ID: ${expectedId}`);
  }
  for (const pt of VALID_PRODUCT_TYPES) {
    assert.ok(coveredProductTypes.has(pt), `typography.json 未覆盖产品类别 ${pt}`);
  }

  // 双向一致性：surfaces.json 中全部 suggested_pairing 必存在且反指回该 surface
  for (const s of rawSurfaces.surfaces) {
    const sp = s.typography_voice && s.typography_voice.suggested_pairing;
    assert.ok(byId.has(sp), `surfaces.json[${s.id}].typography_voice.suggested_pairing "${sp}" 在 typography.json 中不存在`);
    assert.ok(
      byId.get(sp).recommended_surfaces.includes(s.id),
      `typography.json[${sp}].recommended_surfaces 应包含 ${s.id} 以保证双向对齐`
    );
  }
});

test('v0.4 #8: contract.mjs type-pairings 与 type-pairing 支持按产品类别/表面材质/关键词筛选与详情查询', () => {
  const allJson = runScript('contract.mjs', ['type-pairings', '--json']);
  assert.equal(allJson.code, 0, allJson.stderr);
  const all = JSON.parse(allJson.stdout);
  assert.equal(all.length, 12);

  const allText = runScript('contract.mjs', ['type-pairings']);
  assert.equal(allText.code, 0, allText.stderr);
  assert.ok(!allText.stdout.trim().startsWith('['), '默认文本模式不应输出原始 JSON');
  assert.ok(allText.stdout.includes('swiss-precision') && allText.stdout.includes('editorial-serif'));

  const byProduct = runScript('contract.mjs', ['type-pairings', '--product-type', 'data-intensive', '--json']);
  assert.equal(byProduct.code, 0, byProduct.stderr);
  const dataList = JSON.parse(byProduct.stdout);
  assert.ok(dataList.length >= 2, 'data-intensive 应至少匹配 2 套配对');
  assert.ok(dataList.every((p) => p.recommended_for.includes('data-intensive')));

  const bySurface = runScript('contract.mjs', ['type-pairings', '--surface', 'e-ink-paper', '--json']);
  assert.equal(bySurface.code, 0, bySurface.stderr);
  const einkList = JSON.parse(bySurface.stdout);
  assert.ok(einkList.some((p) => p.id === 'eink-book-serif'), '--surface e-ink-paper 应返回 eink-book-serif');
  assert.ok(einkList.every((p) => p.recommended_surfaces.includes('e-ink-paper')));

  const byQuery = runScript('contract.mjs', ['type-pairings', '--query', '衬线', '--json']);
  assert.equal(byQuery.code, 0, byQuery.stderr);
  const serifList = JSON.parse(byQuery.stdout);
  assert.ok(serifList.some((p) => p.id === 'editorial-serif' || p.id === 'eink-book-serif'), '--query 衬线 应命中衬线配对');

  const combined = runScript('contract.mjs', ['type-pairings', '--product-type', 'creative', '--surface', 'crt-synth', '--json']);
  assert.equal(combined.code, 0, combined.stderr);
  const crtList = JSON.parse(combined.stdout);
  assert.ok(crtList.some((p) => p.id === 'crt-terminal-mono'));
  assert.ok(crtList.every((p) => p.recommended_for.includes('creative') && p.recommended_surfaces.includes('crt-synth')));

  // type-pairing <id> 全部 12 套正常返回，未知 ID 退出码 2
  for (const id of EXPECTED_PAIRINGS) {
    const detailJson = runScript('contract.mjs', ['type-pairing', id, '--json']);
    assert.equal(detailJson.code, 0, `${id} --json 失败: ${detailJson.stderr}`);
    const obj = JSON.parse(detailJson.stdout);
    assert.equal(obj.id, id);
    assert.ok(obj.display && obj.body && obj.mono && obj.cjk_fallback && Array.isArray(obj.scale));
  }

  const detailText = runScript('contract.mjs', ['type-pairing', 'industrial-mono']);
  assert.equal(detailText.code, 0, detailText.stderr);
  assert.ok(!detailText.stdout.trim().startsWith('{'), 'type-pairing 默认文本模式不应输出原始 JSON');
  assert.ok(detailText.stdout.includes('industrial-mono'));
  assert.ok(detailText.stdout.includes('mono') || detailText.stdout.includes('Mono'));

  const badText = runScript('contract.mjs', ['type-pairing', 'unknown-font-pairing']);
  assert.equal(badText.code, 2, '未知字体配对应退出码 2');
  assert.match(badText.stderr, /未找到/);

  const badJson = runScript('contract.mjs', ['type-pairing', 'unknown-font-pairing', '--json']);
  assert.equal(badJson.code, 2, '未知字体配对 --json 应退出码 2');
});

test('v0.4 #8: contract.mjs init --palette --surface --typography 三轴正交注入并通过 validate 与 map', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-typo-init-'));
  try {
    // 1. 未知 typography id 退出码 2 且不写盘
    const badInit = runScript('contract.mjs', ['init', '--dir', dir, '--typography', 'nonexistent-pairing']);
    assert.equal(badInit.code, 2, 'init --typography 未知 id 应退出码 2');
    assert.match(badInit.stderr, /未找到/);
    await assert.rejects(() => fs.access(path.join(dir, '.vismith', 'contract.json')), '非法 typography 不应写入 contract.json');

    // 2. 正交三轴完整注入
    const pairingRes = runScript('contract.mjs', ['type-pairing', 'industrial-mono', '--json']);
    assert.equal(pairingRes.code, 0, pairingRes.stderr);
    const pairing = JSON.parse(pairingRes.stdout);

    const initRes = runScript('contract.mjs', [
      'init', '--dir', dir,
      '--palette', 'obsidian-instrument',
      '--surface', 'tactile-hardware',
      '--typography', 'industrial-mono'
    ]);
    assert.equal(initRes.code, 0, initRes.stderr);

    const cPath = path.join(dir, '.vismith', 'contract.json');
    const contract = JSON.parse(await fs.readFile(cPath, 'utf8'));
    assert.equal(contract.style.surface, 'tactile-hardware');
    assert.equal(contract.tokens.typography.display, pairing.display);
    assert.equal(contract.tokens.typography.body, pairing.body);
    assert.equal(contract.tokens.typography.mono, pairing.mono);
    assert.deepEqual(contract.tokens.typography.scale, pairing.scale);
    assert.match(contract.provenance.note, /obsidian-instrument/);
    assert.match(contract.provenance.note, /tactile-hardware/);
    assert.match(contract.provenance.note, /industrial-mono/);

    const decLog = await fs.readFile(path.join(dir, '.vismith', 'decisions.log.md'), 'utf8');
    assert.match(decLog, /industrial-mono/);

    // 3. validate 通过且 display 已填充不再提示 typography.display 为空
    const valRes = runScript('contract.mjs', ['validate', cPath]);
    assert.equal(valRes.code, 0, valRes.stderr);
    assert.ok(!valRes.stderr.includes('tokens.typography.display'), '注入 typography 后 validate 不应提示 display 为空');

    // 4. map 输出包含 mono 信息且保持 <= 2000B
    const mapRes = runScript('contract.mjs', ['map', cPath]);
    assert.equal(mapRes.code, 0, mapRes.stderr);
    assert.match(mapRes.stdout, /mono=/);
    assert.ok(Buffer.byteLength(mapRes.stdout, 'utf8') <= 2000);

    // 5. schema 向后兼容：缺 mono 仍有效；非法非字符串 mono 应校验失败
    const noMono = structuredClone(contract);
    delete noMono.tokens.typography.mono;
    const noMonoPath = path.join(dir, 'no-mono.json');
    await fs.writeFile(noMonoPath, JSON.stringify(noMono, null, 2), 'utf8');
    assert.equal(runScript('contract.mjs', ['validate', noMonoPath]).code, 0, '省略 tokens.typography.mono 须向后兼容');

    const badMono = structuredClone(contract);
    badMono.tokens.typography.mono = 42;
    const badMonoPath = path.join(dir, 'bad-mono.json');
    await fs.writeFile(badMonoPath, JSON.stringify(badMono, null, 2), 'utf8');
    const badVal = runScript('contract.mjs', ['validate', badMonoPath]);
    assert.equal(badVal.code, 1, '非字符串 tokens.typography.mono 应被 schema 拒绝');
    assert.match(badVal.stderr, /typography\.mono/);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #8: budget.mjs 全部文件在红线内（含 synonyms.json <= 4096 B）', () => {
  const res = runScript('budget.mjs', []);
  assert.equal(res.code, 0, res.stderr + res.stdout);
});

// ==================== Ticket #9: contract.mjs export-css ====================

test('v0.4 #9: contract.mjs export-css 默认输出 css 格式（stdout 与 --out），含色板/color-mix/字体/动效/材质变量且规则块零硬编码色值', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-export-css-'));
  try {
    const initRes = runScript('contract.mjs', [
      'init', '--dir', dir,
      '--palette', 'obsidian-instrument',
      '--surface', 'tactile-hardware',
      '--typography', 'industrial-mono'
    ]);
    assert.equal(initRes.code, 0, initRes.stderr);
    const cPath = path.join(dir, '.vismith', 'contract.json');

    // stdout 默认 css 格式
    const stdoutRes = runScript('contract.mjs', ['export-css', cPath]);
    assert.equal(stdoutRes.code, 0, stdoutRes.stderr);
    const css = stdoutRes.stdout;

    // --out 自动建父目录且内容与 stdout 一致
    const outPath = path.join(dir, 'src', 'styles', 'tokens.css');
    const outRes = runScript('contract.mjs', ['export-css', cPath, '--format', 'css', '--out', outPath]);
    assert.equal(outRes.code, 0, outRes.stderr);
    assert.ok(outRes.stdout.includes('tokens.css'), '--out 应输出确认信息');
    const diskCss = await fs.readFile(outPath, 'utf8');
    assert.equal(diskCss, css, 'stdout 与 --out 写盘内容须一致');

    // 核心变量覆盖
    assert.match(css, /:root\s*\{/);
    assert.match(css, /--color-primary\s*:/);
    assert.match(css, /--color-accent\s*:/);
    assert.match(css, /--color-surface\s*:/);
    assert.match(css, /--color-surface-page\s*:/);
    assert.match(css, /--color-text-on-primary\s*:/);
    assert.match(css, /--color-neutral-1\s*:/);
    assert.match(css, /--color-chart-1\s*:/);

    // color-mix 推导交互态
    assert.match(css, /--color-primary-hover\s*:\s*color-mix\(in srgb,/);
    assert.match(css, /--color-primary-active\s*:\s*color-mix\(in srgb,/);
    assert.match(css, /--color-accent-hover\s*:\s*color-mix\(in srgb,/);
    assert.match(css, /--color-accent-active\s*:\s*color-mix\(in srgb,/);

    // 字体 / 间距 / 圆角 / 阴影 / 动效 / 材质
    assert.match(css, /--font-display\s*:/);
    assert.match(css, /--font-body\s*:/);
    assert.match(css, /--font-mono\s*:/);
    assert.match(css, /--text-scale-1\s*:\s*\d+px;/);
    assert.match(css, /--space-base\s*:\s*4px;/);
    assert.match(css, /--radius-sm\s*:\s*4px;/);
    assert.match(css, /--radius-md\s*:\s*6px;/);
    assert.match(css, /--radius-lg\s*:\s*10px;/);
    assert.match(css, /--shadow-card\s*:/);
    assert.match(css, /--motion-duration\s*:\s*90ms;/);
    assert.match(css, /--motion-easing\s*:\s*cubic-bezier\(0\.25, 1, 0\.5, 1\);/);
    assert.match(css, /--motion-press-transform\s*:\s*translateY\(2px\);/);
    assert.match(css, /--surface-border\s*:/);
    assert.match(css, /--surface-key-skirt\s*:/);
    assert.match(css, /--surface-oled-well\s*:/);
    assert.match(css, /--surface-texture-bg\s*:\s*url\("data:image\/svg\+xml,/);
    assert.match(css, /--surface-texture-opacity\s*:\s*0\.04;/);
    assert.match(css, /:focus-visible/);

    // :root 之外的规则块严禁出现硬编码 #hex 色值
    const rootEnd = css.indexOf('}\n', css.indexOf(':root'));
    assert.ok(rootEnd > 0, '应存在闭合的 :root 块');
    const afterRoot = css.slice(rootEnd + 2);
    assert.doesNotMatch(afterRoot, /#[0-9a-fA-F]{3,8}\b/, ':root 之外不得出现硬编码十六进制色值');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #9: export-css 产物与消费页 app.css 经 checks.mjs --contract 复检零 CHK-02 / CHK-05 / CHK-13 误报', async () => {
  const combos = [
    { palette: 'swiss-mono', surface: 'clean-layered', typography: 'swiss-precision' },
    { palette: 'fintech-cool', surface: 'glassmorphism', typography: 'glass-modern-sans' },
    { palette: 'electric-indigo', surface: 'claymorphism', typography: 'geometric-playful' },
    { palette: 'warm-studio', surface: 'neumorphism', typography: 'soft-rounded-ui' },
    { palette: 'literary-parchment', surface: 'paper-cut', typography: 'warm-humanist' },
    { palette: 'archival-ink', surface: 'e-ink-paper', typography: 'eink-book-serif' },
    { palette: 'obsidian-instrument', surface: 'tactile-hardware', typography: 'industrial-mono' },
    { palette: 'marigold-studio', surface: 'neobrutalism', typography: 'tactile-grotesk' },
    { palette: 'playful-mint', surface: 'candy-arcade', typography: 'geometric-playful' },
    { palette: 'broadsheet-press', surface: 'risograph-bauhaus', typography: 'bauhaus-display' },
    { palette: 'archival-ink', surface: 'retro-os', typography: 'retro-bitmap-sans' },
    { palette: 'emerald-studio', surface: 'crt-synth', typography: 'crt-terminal-mono' }
  ];

  for (const combo of combos) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), `vismith-v04-chk-${combo.surface}-`));
    try {
      const initRes = runScript('contract.mjs', [
        'init', '--dir', dir,
        '--palette', combo.palette,
        '--surface', combo.surface,
        '--typography', combo.typography
      ]);
      assert.equal(initRes.code, 0, `${combo.surface} init 失败: ${initRes.stderr}`);
      const cPath = path.join(dir, '.vismith', 'contract.json');
      const tokensPath = path.join(dir, 'src', 'tokens.css');

      const expRes = runScript('contract.mjs', ['export-css', cPath, '--format', 'css', '--out', tokensPath]);
      assert.equal(expRes.code, 0, `${combo.surface} export-css 失败: ${expRes.stderr}`);

      const appCss = [
        'body {',
        '  background-color: var(--color-surface-page);',
        '  color: var(--color-neutral-1);',
        '  font-family: var(--font-body);',
        '}',
        '.panel {',
        '  background-color: var(--color-surface);',
        '  border-radius: var(--radius-md);',
        '  box-shadow: var(--surface-shadow, var(--shadow-card));',
        '  padding: var(--space-4);',
        '}',
        '.btn {',
        '  background-color: var(--color-primary);',
        '  color: var(--color-text-on-primary);',
        '  border-radius: var(--radius-sm);',
        '}',
        '.btn:hover {',
        '  background-color: var(--color-primary-hover);',
        '}',
        ''
      ].join('\n');
      await fs.writeFile(path.join(dir, 'src', 'app.css'), appCss, 'utf8');

      const chkRes = runScript('checks.mjs', [path.join(dir, 'src'), '--contract', cPath, '--json']);
      assert.equal(chkRes.code, 0, `${combo.surface} checks 失败: ${chkRes.stderr}`);
      const report = JSON.parse(chkRes.stdout);

      const chk02 = report.findings.filter((f) => f.id === 'CHK-02');
      const chk05 = report.findings.filter((f) => f.id === 'CHK-05');
      const chk13 = report.findings.filter((f) => f.id === 'CHK-13');
      assert.equal(chk02.length, 0, `${combo.surface} 不应触发 CHK-02: ${JSON.stringify(chk02)}`);
      assert.equal(chk05.length, 0, `${combo.surface} 不应触发 CHK-05: ${JSON.stringify(chk05)}`);
      assert.equal(chk13.length, 0, `${combo.surface} 不应触发 CHK-13: ${JSON.stringify(chk13)}`);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }
});

test('v0.4 #9: export-css --format tailwind-v4 输出可被 extractCssTheme 无损解析的 @theme 并通过 checks.mjs', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-tw4-'));
  try {
    const initRes = runScript('contract.mjs', [
      'init', '--dir', dir,
      '--palette', 'fintech-cool',
      '--surface', 'clean-layered',
      '--typography', 'swiss-precision'
    ]);
    assert.equal(initRes.code, 0, initRes.stderr);
    const cPath = path.join(dir, '.vismith', 'contract.json');
    const contract = JSON.parse(await fs.readFile(cPath, 'utf8'));

    const themePath = path.join(dir, 'src', 'theme.css');
    const expRes = runScript('contract.mjs', ['export-css', cPath, '--format', 'tailwind-v4', '--out', themePath]);
    assert.equal(expRes.code, 0, expRes.stderr);
    const tw4 = await fs.readFile(themePath, 'utf8');

    assert.match(tw4, /@theme\s*\{/);
    assert.match(tw4, /:root\s*\{/);
    assert.match(tw4, /@layer base\s*\{/);
    assert.match(tw4, /--color-primary-hover\s*:\s*color-mix\(in srgb,/);
    assert.match(tw4, /--motion-duration\s*:/);
    assert.match(tw4, /--surface-border\s*:/);
    assert.match(tw4, /:focus-visible/);

    // extractCssTheme 必须能解析出具体色值/字体/圆角/字阶（不含未解 var(...)）
    const parsed = extractCssTheme(tw4);
    assert.equal(parsed.colors.primary, contract.tokens.colors.primary);
    assert.equal(parsed.colors.surface, contract.tokens.colors.surface);
    assert.equal(parsed.colors['surface-page'], contract.tokens.colors.surface_page);
    for (const [k, v] of Object.entries(parsed.colors)) {
      assert.ok(!/^var\(/i.test(v), `@theme --color-${k} 必须为具体值而非 var(): ${v}`);
    }
    assert.equal(parsed.fontFamily.display, contract.tokens.typography.display);
    assert.equal(parsed.fontFamily.sans, contract.tokens.typography.body);
    assert.equal(parsed.fontFamily.mono, contract.tokens.typography.mono);
    assert.equal(parsed.borderRadius.sm, `${contract.tokens.radius.sm}px`);
    assert.equal(parsed.borderRadius.md, `${contract.tokens.radius.md}px`);
    assert.equal(parsed.borderRadius.lg, `${contract.tokens.radius.lg}px`);
    assert.ok(Object.keys(parsed.fontSize).length >= contract.tokens.typography.scale.length);

    // 搭配消费 CSS 跑 checks.mjs 零 CHK-02/05/13
    await fs.writeFile(
      path.join(dir, 'src', 'app.css'),
      '.cta { background: var(--color-primary); color: var(--color-text-on-primary); }\n.cta:hover { background: var(--color-primary-hover); }\n',
      'utf8'
    );
    const chkRes = runScript('checks.mjs', [path.join(dir, 'src'), '--contract', cPath, '--json']);
    assert.equal(chkRes.code, 0, chkRes.stderr);
    const report = JSON.parse(chkRes.stdout);
    assert.equal(report.findings.filter((f) => f.id === 'CHK-02').length, 0);
    assert.equal(report.findings.filter((f) => f.id === 'CHK-05').length, 0);
    assert.equal(report.findings.filter((f) => f.id === 'CHK-13').length, 0);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #9: export-css --format tailwind-v3 生成可执行 module.exports 配置与配套 :root 注释块', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-tw3-'));
  try {
    const initRes = runScript('contract.mjs', [
      'init', '--dir', dir,
      '--palette', 'warm-studio',
      '--surface', 'paper-cut',
      '--typography', 'warm-humanist'
    ]);
    assert.equal(initRes.code, 0, initRes.stderr);
    const cPath = path.join(dir, '.vismith', 'contract.json');
    const contract = JSON.parse(await fs.readFile(cPath, 'utf8'));

    const cfgPath = path.join(dir, 'tailwind.config.js');
    const expRes = runScript('contract.mjs', ['export-css', cPath, '--format', 'tailwind-v3', '--out', cfgPath]);
    assert.equal(expRes.code, 0, expRes.stderr);
    const code = await fs.readFile(cfgPath, 'utf8');

    // 在沙箱中执行验证 JS 语法合法且 module.exports 结构完整
    const sandbox = { module: { exports: {} }, exports: {} };
    vm.runInNewContext(code, sandbox);
    const cfg = sandbox.module.exports;
    assert.ok(cfg && cfg.theme && cfg.theme.extend, '应导出 module.exports.theme.extend');
    const ext = cfg.theme.extend;
    assert.equal(ext.colors.primary, contract.tokens.colors.primary);
    assert.equal(ext.colors.surface, contract.tokens.colors.surface);
    assert.equal(ext.colors['surface-page'], contract.tokens.colors.surface_page);
    assert.ok(Array.isArray(ext.fontFamily.display) && ext.fontFamily.display.length >= 2);
    assert.ok(Array.isArray(ext.fontFamily.sans) && ext.fontFamily.sans.length >= 2);
    assert.ok(Array.isArray(ext.fontFamily.mono) && ext.fontFamily.mono.length >= 2);
    assert.equal(ext.borderRadius.md, `${contract.tokens.radius.md}px`);
    assert.ok(typeof ext.boxShadow.card === 'string' && ext.boxShadow.card.length > 0);
    assert.equal(ext.transitionDuration.surface, '170ms');
    assert.ok(typeof ext.transitionTimingFunction.surface === 'string' && ext.transitionTimingFunction.surface.includes('cubic-bezier'));

    // 配套 :root CSS 注释块含 surface tokens、color-mix 与 :focus-visible
    const commentMatch = /\/\*[\s\S]*Companion CSS[\s\S]*?\*\//.exec(code);
    assert.ok(commentMatch, '应包含 Companion CSS 注释块');
    const companion = commentMatch[0];
    assert.match(companion, /:root\s*\{/);
    assert.match(companion, /--surface-paper-edge\s*:/);
    assert.match(companion, /color-mix\(in srgb,/);
    assert.match(companion, /:focus-visible/);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #9: export-css 兼容嵌套色值与缺 mono 的旧版契约、暗色 clean-layered 零投影，以及非法格式/坏路径退出码 2', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-legacy-'));
  try {
    // 1. 旧版契约：无 mono、无 style.surface、含嵌套 colors.status 与对象型 neutrals
    const legacy = {
      version: 1,
      meta: { product_type: 'saas-dashboard', audience: 'ops', scenarios: [] },
      style: { direction: 'clean utility', do_not: [] },
      tokens: {
        colors: {
          primary: '#1E40AF',
          surface: '#FFFFFF',
          text_on_primary: '#FFFFFF',
          neutrals: { 900: '#0F172A', 600: '#475569' },
          status: { ok: '#15803D', warn: '#B45309' }
        },
        typography: {
          display: 'Inter, sans-serif',
          body: 'Inter, system-ui, sans-serif',
          scale: [12, 14, 16, 20]
        },
        spacing: { base: 4, scale: [4, 8, 16] },
        radius: { sm: 4, md: 8 },
        shadow: { card: '0 1px 2px rgba(0,0,0,0.06)' }
      },
      a11y: { min_contrast_normal_text: 4.5, focus_visible: 'required', keyboard: 'required' },
      precedence: ['invariants', 'a11y_hard', 'project_constraints', 'tokens', 'style_preferences']
    };
    const legacyPath = path.join(dir, 'legacy.json');
    await fs.writeFile(legacyPath, JSON.stringify(legacy, null, 2), 'utf8');

    const legacyRes = runScript('contract.mjs', ['export-css', legacyPath]);
    assert.equal(legacyRes.code, 0, legacyRes.stderr);
    assert.match(legacyRes.stdout, /--color-neutrals-900\s*:\s*#0F172A;/);
    assert.match(legacyRes.stdout, /--color-status-ok\s*:\s*#15803D;/);
    assert.match(legacyRes.stdout, /--font-mono\s*:[^;]*monospace;/, '旧契约省略 mono 时应回退安全等宽字体栈');
    assert.match(legacyRes.stdout, /--motion-duration\s*:\s*\d+ms;/);
    assert.match(legacyRes.stdout, /:focus-visible/);

    // 2. 暗色 clean-layered 保留 shadow: none
    const darkDir = path.join(dir, 'dark');
    const darkInit = runScript('contract.mjs', ['init', '--dir', darkDir, '--palette', 'obsidian-instrument', '--surface', 'clean-layered']);
    assert.equal(darkInit.code, 0, darkInit.stderr);
    const darkRes = runScript('contract.mjs', ['export-css', path.join(darkDir, '.vismith', 'contract.json')]);
    assert.equal(darkRes.code, 0, darkRes.stderr);
    assert.match(darkRes.stdout, /--shadow-card\s*:\s*none;/);
    assert.match(darkRes.stdout, /--surface-shadow\s*:\s*none;/);

    // 3. 非法 --format 退出码 2
    const badFmt = runScript('contract.mjs', ['export-css', legacyPath, '--format', 'scss']);
    assert.equal(badFmt.code, 2, '非法 --format 应退出码 2');
    assert.match(badFmt.stderr, /format|格式/i);

    // 4. 不存在的契约路径退出码 2
    const missingFile = runScript('contract.mjs', ['export-css', path.join(dir, 'missing.json')]);
    assert.equal(missingFile.code, 2, '不存在的契约文件应退出码 2');

    // 5. 损坏 JSON 文件退出码 2
    const badJsonPath = path.join(dir, 'broken.json');
    await fs.writeFile(badJsonPath, '{ not valid json', 'utf8');
    const badJson = runScript('contract.mjs', ['export-css', badJsonPath]);
    assert.equal(badJson.code, 2, '无法解析的 JSON 契约应退出码 2');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #9 回归: export-css --out globals.css（css 与 tailwind-v4）零 CHK-02/05/13 误报，同文件 .card 硬编码色仍被 CHK-02 捕获', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-globals-chk02-'));
  try {
    const initRes = runScript('contract.mjs', [
      'init', '--dir', dir,
      '--palette', 'obsidian-instrument',
      '--surface', 'tactile-hardware',
      '--typography', 'industrial-mono'
    ]);
    assert.equal(initRes.code, 0, initRes.stderr);
    const cPath = path.join(dir, '.vismith', 'contract.json');

    for (const fmt of ['css', 'tailwind-v4']) {
      const sub = path.join(dir, fmt);
      const globalsPath = path.join(sub, 'globals.css');
      const expRes = runScript('contract.mjs', ['export-css', cPath, '--format', fmt, '--out', globalsPath]);
      assert.equal(expRes.code, 0, `${fmt} export-css 失败: ${expRes.stderr}`);

      // 纯 export-css 输出到非 tokens|theme|vars 文件名（globals.css）-> 0 CHK-02 / CHK-05 / CHK-13
      const cleanChk = runScript('checks.mjs', [globalsPath, '--contract', cPath, '--json']);
      assert.equal(cleanChk.code, 0, cleanChk.stderr);
      const cleanFindings = JSON.parse(cleanChk.stdout).findings;
      assert.equal(cleanFindings.filter((f) => f.id === 'CHK-02').length, 0, `${fmt} globals.css 不应误报 CHK-02: ${JSON.stringify(cleanFindings.filter((f) => f.id === 'CHK-02'))}`);
      assert.equal(cleanFindings.filter((f) => f.id === 'CHK-05').length, 0, `${fmt} globals.css 不应误报 CHK-05`);
      assert.equal(cleanFindings.filter((f) => f.id === 'CHK-13').length, 0, `${fmt} globals.css 不应误报 CHK-13`);

      // 同文件追加真实选择器硬编码色 .card { color: #123456; } -> 必须被 CHK-02 hardcoded-color 捕获
      const orig = await fs.readFile(globalsPath, 'utf8');
      const dirtyLine = orig.split('\n').length + 1;
      await fs.writeFile(globalsPath, `${orig}\n.card { color: #123456; }\n`, 'utf8');
      const dirtyChk = runScript('checks.mjs', [globalsPath, '--contract', cPath, '--json']);
      assert.equal(dirtyChk.code, 0, dirtyChk.stderr);
      const dirtyChk02 = JSON.parse(dirtyChk.stdout).findings.filter((f) => f.id === 'CHK-02' && f.rule === 'hardcoded-color');
      assert.equal(dirtyChk02.length, 1, `${fmt} globals.css 中 .card 硬编码 #123456 必须被 CHK-02 捕获: ${JSON.stringify(dirtyChk02)}`);
      assert.equal(dirtyChk02[0].evidence.line, dirtyLine, `${fmt} globals.css 命中行号应精准指向 .card 所在行`);
    }
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

// ==================== Ticket #10: capture.mjs V-10 真实键盘 Tab 焦点环实测 ====================

test('v0.4 #10: Seam 3 — capture.mjs V-10 捕获 focus-not-visible（error/certain）与 --strict 退出码 1', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-v10-novis-'));
  try {
    const html = path.join(dir, 'focus-not-visible.html');
    await fs.writeFile(html, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
      body { margin: 0; padding: 32px; background: #FFFFFF; color: #0F172A; font: 16px/1.5 system-ui, sans-serif; display: flex; flex-direction: column; gap: 16px; align-items: flex-start; }
      .no-focus-btn {
        padding: 10px 18px; border-radius: 8px; background: #1D4ED8; color: #FFFFFF;
        border: 1px solid #1E40AF; cursor: pointer;
        outline: none;
      }
      .no-focus-btn:focus, .no-focus-btn:focus-visible { outline: none; box-shadow: none; }
      .good-btn {
        padding: 10px 18px; border-radius: 8px; background: #0F172A; color: #FFFFFF;
        border: 1px solid #0F172A; cursor: pointer;
      }
      .good-btn:focus-visible { outline: 2px solid #1D4ED8; outline-offset: 2px; }
    </style></head><body>
      <h1>V-10 无焦点可见态测试</h1>
      <button class="no-focus-btn" type="button">无焦点环按钮</button>
      <button class="good-btn" type="button">清晰焦点环按钮</button>
    </body></html>`, 'utf8');

    // 无浏览器降级保障
    const deg = runScript('capture.mjs', [html, '--browser', 'none', '--json']);
    assert.equal(deg.code, 0, deg.stderr);
    assert.equal(JSON.parse(deg.stdout).status, 'degraded');

    const browser = await findBrowser();
    if (!browser) { t.skip('未安装本地 Chrome/Edge，跳过 Seam 3 渲染断言'); return; }

    const res = runScript('capture.mjs', [html, '--no-shots', '--viewports', '1280x800', '--wait', '100', '--json', '--strict']);
    assert.equal(res.code, 1, 'V-10 focus-not-visible 为 error，--strict 应退出码 1');
    const data = JSON.parse(res.stdout);
    const v10 = data.findings.filter((f) => f.id === 'V-10');
    const summary = v10.map((f) => `${f.severity}/${f.confidence}:${f.rule}:${f.evidence.selector}:${f.evidence.detail}`).join(' | ');

    assert.ok(
      v10.some((f) => f.rule === 'focus-not-visible' && f.severity === 'error' && f.confidence === 'certain' && f.tier === 'floor' && /no-focus-btn/.test(f.evidence.selector)),
      '应捕获 outline:none 且无替代样式的按钮为 V-10 focus-not-visible (error/certain)：' + summary
    );
    assert.ok(
      !v10.some((f) => /good-btn/.test(f.evidence.selector)),
      '高对比清晰焦点环按钮不应触发 V-10：' + summary
    );
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #10: Seam 3 — capture.mjs V-10 捕获 focus-ring-low-contrast（outline 与 box-shadow < 3:1，error/certain）', async (t) => {
  const browser = await findBrowser();
  if (!browser) { t.skip('未安装本地 Chrome/Edge，跳过 Seam 3 渲染断言'); return; }

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-v10-lowcr-'));
  try {
    const html = path.join(dir, 'focus-low-contrast.html');
    await fs.writeFile(html, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
      body { margin: 0; padding: 32px; background: #FFFFFF; color: #0F172A; font: 16px/1.5 system-ui, sans-serif; display: flex; flex-direction: column; gap: 16px; align-items: flex-start; }
      .low-outline-btn {
        padding: 10px 18px; border-radius: 8px; background: #0F172A; color: #FFFFFF;
        border: none; cursor: pointer;
      }
      .low-outline-btn:focus-visible { outline: 2px solid #E5E7EB; outline-offset: 2px; }
      .low-shadow-btn {
        padding: 10px 18px; border-radius: 8px; background: #0F172A; color: #FFFFFF;
        border: none; cursor: pointer;
      }
      .low-shadow-btn:focus-visible { outline: none; box-shadow: 0 0 0 3px #E5E7EB; }
    </style></head><body>
      <h1>V-10 低对比焦点环测试</h1>
      <button class="low-outline-btn" type="button">极浅轮廓焦点按钮</button>
      <button class="low-shadow-btn" type="button">极浅阴影焦点按钮</button>
    </body></html>`, 'utf8');

    const res = runScript('capture.mjs', [html, '--no-shots', '--viewports', '1280x800', '--wait', '100', '--json']);
    assert.equal(res.code, 0, res.stderr);
    const data = JSON.parse(res.stdout);
    const v10 = data.findings.filter((f) => f.id === 'V-10');
    const summary = v10.map((f) => `${f.severity}/${f.confidence}:${f.rule}:${f.evidence.selector}:${f.evidence.detail}`).join(' | ');

    assert.ok(
      v10.some((f) => f.rule === 'focus-ring-low-contrast' && f.severity === 'error' && f.confidence === 'certain' && /low-outline-btn/.test(f.evidence.selector)),
      '应捕获 #E5E7EB on #FFFFFF (~1.24:1) 低对比 outline 焦点环为 focus-ring-low-contrast：' + summary
    );
    assert.ok(
      v10.some((f) => f.rule === 'focus-ring-low-contrast' && f.severity === 'error' && f.confidence === 'certain' && /low-shadow-btn/.test(f.evidence.selector)),
      '应捕获 #E5E7EB on #FFFFFF (~1.24:1) 低对比 box-shadow 焦点环为 focus-ring-low-contrast：' + summary
    );
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #10: Seam 3 — capture.mjs V-10 捕获 overflow:hidden 裁切焦点环（focus-ring-clipped，warning/heuristic）并支持 rules.json 豁免', async (t) => {
  const browser = await findBrowser();
  if (!browser) { t.skip('未安装本地 Chrome/Edge，跳过 Seam 3 渲染断言'); return; }

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-v10-clip-'));
  try {
    const html = path.join(dir, 'focus-clipped.html');
    await fs.writeFile(html, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
      body { margin: 0; padding: 32px; background: #FFFFFF; color: #0F172A; font: 16px/1.5 system-ui, sans-serif; }
      .tight-clip { overflow: hidden; padding: 0; display: inline-block; border-radius: 6px; }
      .clipped-btn {
        display: block; padding: 10px 18px; border: none; background: #0F172A; color: #FFFFFF; cursor: pointer;
      }
      .clipped-btn:focus-visible { outline: 3px solid #1D4ED8; outline-offset: 2px; }
    </style></head><body>
      <h1>V-10 焦点环裁切测试</h1>
      <div class="tight-clip"><button class="clipped-btn" type="button">贴边被裁切按钮</button></div>
    </body></html>`, 'utf8');

    const res = runScript('capture.mjs', [html, '--no-shots', '--viewports', '1280x800', '--wait', '100', '--json']);
    assert.equal(res.code, 0, res.stderr);
    const data = JSON.parse(res.stdout);
    const v10 = data.findings.filter((f) => f.id === 'V-10');
    const summary = v10.map((f) => `${f.severity}/${f.confidence}:${f.rule}:${f.evidence.selector}:${f.evidence.detail}`).join(' | ');

    assert.ok(
      v10.some((f) => f.rule === 'focus-ring-clipped' && f.severity === 'warning' && f.confidence === 'heuristic' && f.tier === 'reflex' && /clipped-btn/.test(f.evidence.selector)),
      'overflow:hidden 紧贴容器内的外扩焦点环应报 V-10 focus-ring-clipped (warning/heuristic)：' + summary
    );
    assert.equal(v10.filter((f) => f.severity === 'error').length, 0, '高对比外扩环被裁切应仅为 warning，不应误报 error：' + summary);

    // 验证 rules.json 豁免通道：reflex 级 focus-ring-clipped 可留痕豁免降级为 info
    const rulesPath = path.join(dir, 'rules.json');
    await fs.writeFile(rulesPath, JSON.stringify({
      'V-10': {
        files: ['**/focus-clipped.html', '**/focus-not-visible.html'],
        reason: '紧凑卡片容器已人工复核并计划改用内嵌焦点环样式',
        evidence: 'design-review-v04'
      }
    }, null, 2), 'utf8');

    const suppressed = runScript('capture.mjs', [html, '--no-shots', '--viewports', '1280x800', '--wait', '100', '--config', rulesPath, '--json']);
    assert.equal(suppressed.code, 0, suppressed.stderr);
    const sData = JSON.parse(suppressed.stdout);
    const sV10 = sData.findings.filter((f) => f.id === 'V-10');
    assert.ok(sV10.length >= 1, '豁免后仍应保留 info 留痕记录');
    assert.ok(sV10.every((f) => f.severity === 'info' && /已豁免/.test(f.evidence.detail)), 'rules.json 应将 V-10 reflex warning 降级为 info 并附豁免理由：' + JSON.stringify(sV10));

    // 同时验证 floor 级 focus-not-visible 走同一 rules.json 通道但依 ADR-14 拒绝豁免
    const floorHtml = path.join(dir, 'focus-not-visible.html');
    await fs.writeFile(floorHtml, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
      body { margin: 0; padding: 32px; background: #FFFFFF; color: #0F172A; font: 16px/1.5 system-ui, sans-serif; }
      .dead-btn { padding: 10px 18px; background: #0F172A; color: #FFFFFF; border: none; outline: none; }
      .dead-btn:focus, .dead-btn:focus-visible { outline: none; box-shadow: none; }
    </style></head><body><h1>Floor</h1><button class="dead-btn" type="button">不可豁免</button></body></html>`, 'utf8');
    const floorRes = runScript('capture.mjs', [floorHtml, '--no-shots', '--viewports', '1280x800', '--wait', '100', '--config', rulesPath, '--json']);
    assert.equal(floorRes.code, 0, floorRes.stderr);
    const fV10 = JSON.parse(floorRes.stdout).findings.filter((f) => f.id === 'V-10');
    assert.ok(fV10.some((f) => f.severity === 'error' && /豁免被拒/.test(f.evidence.detail)), 'floor 级 V-10 error 应走 rules.json 通道并拒绝静默豁免');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #10: Seam 3 — capture.mjs V-10 对清晰高对比未裁切交互控件产出 0 条 V-10 发现', async (t) => {
  const browser = await findBrowser();
  if (!browser) { t.skip('未安装本地 Chrome/Edge，跳过 Seam 3 渲染断言'); return; }

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-v10-good-'));
  try {
    const html = path.join(dir, 'focus-good.html');
    await fs.writeFile(html, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
      body { margin: 0; padding: 32px; background: #FFFFFF; color: #0F172A; font: 16px/1.5 system-ui, sans-serif; display: flex; flex-direction: column; gap: 18px; align-items: flex-start; }
      .btn-outline {
        padding: 10px 18px; border-radius: 8px; background: #0F172A; color: #FFFFFF; border: none; cursor: pointer;
      }
      .btn-outline:focus-visible { outline: 2px solid #1D4ED8; outline-offset: 2px; }
      .btn-shadow {
        padding: 10px 18px; border-radius: 8px; background: #F8FAFC; color: #0F172A; border: 1px solid #334155; cursor: pointer;
      }
      .btn-shadow:focus-visible { outline: none; box-shadow: 0 0 0 3px #1D4ED8; }
      .field {
        width: 240px; height: 38px; padding: 0 12px; border-radius: 8px; background: #FFFFFF; color: #0F172A; border: 1.5px solid #475569;
      }
      .field:focus-visible { outline: 2px solid #1D4ED8; outline-offset: 2px; }
      .nav-link { color: #1D4ED8; text-decoration: underline; padding: 4px 6px; border-radius: 4px; }
      .nav-link:focus-visible { outline: 2px solid #1D4ED8; outline-offset: 2px; }
      .inset-clip { overflow: hidden; padding: 0; display: inline-block; border-radius: 6px; }
      .inset-btn { display: block; padding: 10px 18px; border: none; background: #0F172A; color: #FFFFFF; cursor: pointer; }
      .inset-btn:focus-visible { outline: 2px solid #FFFFFF; outline-offset: -4px; }
    </style></head><body>
      <h1>V-10 良好焦点环基线</h1>
      <button class="btn-outline" type="button">清晰轮廓按钮</button>
      <button class="btn-shadow" type="button">清晰影环按钮</button>
      <input class="field" aria-label="用户名" value="Alice">
      <a class="nav-link" href="#section">文档链接</a>
      <div class="inset-clip"><button class="inset-btn" type="button">容器内嵌焦点环按钮</button></div>
    </body></html>`, 'utf8');

    const res = runScript('capture.mjs', [html, '--no-shots', '--viewports', '1280x800', '--wait', '100', '--json']);
    assert.equal(res.code, 0, res.stderr);
    const data = JSON.parse(res.stdout);
    const v10 = data.findings.filter((f) => f.id === 'V-10');
    assert.equal(v10.length, 0, '良好高对比未裁切控件不应产出任何 V-10 发现：' + JSON.stringify(v10));
    assert.equal(data.summary.error, 0, '良好页面总 error 应为 0：' + JSON.stringify(data.findings));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

// ==================== Ticket #11: capture.mjs V-11 移动端触控/折行体检与 --emulate-dark ====================

test('v0.4 #11: Seam 3 — capture.mjs V-11 移动端触控目标与标题折行/溢出体检、桌面不触发与 rules.json 豁免', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-v11-'));
  try {
    const html = path.join(dir, 'mobile-ergonomics.html');
    await fs.writeFile(html, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
      * { box-sizing: border-box; }
      body { margin: 0; padding: 16px; background: #FFFFFF; color: #0F172A; font: 16px/1.5 system-ui, sans-serif; }
      .tall-heading { font-size: 28px; line-height: 1.25; margin: 0 0 12px; }
      .overflow-heading { font-size: 22px; line-height: 1.3; white-space: nowrap; overflow: hidden; margin: 0 0 12px; }
      .ok-heading { font-size: 18px; line-height: 1.3; margin: 0 0 12px; }
      .tiny-btn {
        width: 24px; height: 24px; padding: 0; border: 1px solid #0F172A; background: #0F172A; color: #FFFFFF;
        font-size: 12px; border-radius: 4px; cursor: pointer;
      }
      .ok-btn {
        min-width: 48px; min-height: 48px; padding: 12px 20px; border: 1px solid #0F172A; background: #0F172A; color: #FFFFFF;
        border-radius: 8px; cursor: pointer;
      }
      .big-label { display: inline-flex; align-items: center; gap: 8px; min-width: 48px; min-height: 48px; padding: 8px; }
      .tiny-check { width: 16px; height: 16px; margin: 0; }
      .hidden-btn { display: none; width: 12px; height: 12px; }
      .prose-link, .foot-link { color: #1D4ED8; text-decoration: underline; }
      button:focus-visible, a:focus-visible, input:focus-visible { outline: 2px solid #1D4ED8; outline-offset: 2px; }
    </style></head><body>
      <h1 class="tall-heading">这是一个刻意写得非常冗长会在三百九十像素移动端屏幕上折成超过五六行以上从而挤压首屏的主标题文案示例</h1>
      <h2 class="overflow-heading">UnbreakableLongMobileHeadingTextThatOverflowsHorizontallyPastThreeHundredNinetyPixels</h2>
      <h3 class="ok-heading">短小清晰的正常标题</h3>
      <div style="display:flex;gap:12px;align-items:center;margin:12px 0;">
        <button class="tiny-btn" type="button" aria-label="关闭">×</button>
        <button class="ok-btn" type="button">合规大按钮</button>
        <label class="big-label"><input class="tiny-check" type="checkbox"> 记住我</label>
        <button class="hidden-btn" type="button">隐藏</button>
      </div>
      <p>请阅读我们的 <a class="prose-link" href="#terms">服务条款</a> 了解更多细节。</p>
      <footer><a class="foot-link" href="#privacy">隐私政策</a></footer>
    </body></html>`, 'utf8');

    // 无浏览器降级保障（同时验证 meta.emulateDark 透传）
    const deg = runScript('capture.mjs', [html, '--browser', 'none', '--emulate-dark', '--json']);
    assert.equal(deg.code, 0, deg.stderr);
    const degData = JSON.parse(deg.stdout);
    assert.equal(degData.status, 'degraded');
    assert.equal(degData.meta && degData.meta.emulateDark, true, '降级报告 meta.emulateDark 应记录 --emulate-dark');

    const browser = await findBrowser();
    if (!browser) { t.skip('未安装本地 Chrome/Edge，跳过 Seam 3 渲染断言'); return; }

    // 1. 移动端 390x844 应捕获 small-touch-target 与 heading-wrap-overflow，且不误报合规按钮/行内链接/大label复选框/隐藏按钮
    const mobRes = runScript('capture.mjs', [html, '--no-shots', '--viewports', '390x844', '--wait', '100', '--json']);
    assert.equal(mobRes.code, 0, mobRes.stderr);
    const mobData = JSON.parse(mobRes.stdout);
    const v11 = mobData.findings.filter((f) => f.id === 'V-11');
    const summary = v11.map((f) => `${f.severity}/${f.confidence}/${f.tier}:${f.rule}:${f.evidence.selector}:${f.evidence.detail}`).join(' | ');

    assert.ok(
      v11.some((f) => f.rule === 'small-touch-target' && f.severity === 'warning' && f.confidence === 'heuristic' && f.tier === 'reflex' && /tiny-btn/.test(f.evidence.selector)),
      '24x24 按钮应触发 V-11 small-touch-target (warning/heuristic)：' + summary
    );
    assert.ok(
      !v11.some((f) => /ok-btn|prose-link|foot-link|tiny-check|hidden-btn/.test(f.evidence.selector)),
      '48x48 按钮、行内正文/页脚链接、大 label 包裹的复选框与隐藏按钮不应误报 V-11：' + summary
    );
    assert.ok(
      v11.some((f) => f.rule === 'heading-wrap-overflow' && f.severity === 'warning' && f.confidence === 'heuristic' && /overflow-heading/.test(f.evidence.selector)),
      '水平溢出标题应触发 V-11 heading-wrap-overflow (warning/heuristic)：' + summary
    );
    assert.ok(
      v11.some((f) => f.rule === 'heading-wrap-overflow' && f.severity === 'warning' && f.confidence === 'heuristic' && /tall-heading/.test(f.evidence.selector)),
      '超过 4 行的折行标题应触发 V-11 heading-wrap-overflow (warning/heuristic)：' + summary
    );
    assert.ok(
      !v11.some((f) => /ok-heading/.test(f.evidence.selector)),
      '正常短标题不应触发 V-11 heading-wrap-overflow：' + summary
    );

    // 2. 桌面 1280x800 视口严禁触发 V-11
    const deskRes = runScript('capture.mjs', [html, '--no-shots', '--viewports', '1280x800', '--wait', '100', '--json']);
    assert.equal(deskRes.code, 0, deskRes.stderr);
    const deskV11 = JSON.parse(deskRes.stdout).findings.filter((f) => f.id === 'V-11');
    assert.equal(deskV11.length, 0, '桌面 1280x800 视口不应触发 V-11：' + JSON.stringify(deskV11));

    // 3. rules.json 豁免通道：V-11 为 reflex 级，可降级为 info 并保留豁免理由
    const rulesPath = path.join(dir, 'rules.json');
    await fs.writeFile(rulesPath, JSON.stringify({
      'V-11': {
        files: ['**/mobile-ergonomics.html'],
        reason: '该移动端工具栏紧凑布局已获产品与可用性评审豁免',
        evidence: 'mobile-ux-signoff'
      }
    }, null, 2), 'utf8');

    const supRes = runScript('capture.mjs', [html, '--no-shots', '--viewports', '390x844', '--wait', '100', '--config', rulesPath, '--json']);
    assert.equal(supRes.code, 0, supRes.stderr);
    const supV11 = JSON.parse(supRes.stdout).findings.filter((f) => f.id === 'V-11');
    assert.ok(supV11.length >= 2, '豁免后应保留 info 留痕记录');
    assert.ok(
      supV11.every((f) => f.severity === 'info' && /已豁免/.test(f.evidence.detail)),
      'rules.json 应将 V-11 warning 降级为 info 并附豁免理由：' + JSON.stringify(supV11)
    );
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #11: Seam 3 — capture.mjs V-11 small-touch-target 单视口上限 8 条且按最小尺寸优先排序', async (t) => {
  const browser = await findBrowser();
  if (!browser) { t.skip('未安装本地 Chrome/Edge，跳过 Seam 3 渲染断言'); return; }

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-v11-cap-'));
  try {
    const html = path.join(dir, 'many-tiny.html');
    const btns = Array.from({ length: 12 }, (_, idx) => {
      const sz = 16 + idx * 2; // 16, 18, ..., 38
      return `<button id="b${idx + 1}" type="button" style="width:${sz}px;height:${sz}px;padding:0;border:1px solid #0F172A;background:#0F172A;color:#FFF;font-size:10px;">${idx + 1}</button>`;
    }).join('\n');
    await fs.writeFile(html, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
      body { margin: 0; padding: 16px; background: #FFFFFF; color: #0F172A; font: 16px/1.5 system-ui, sans-serif; display: flex; flex-wrap: wrap; gap: 8px; }
    </style></head><body><h1>上限测试</h1>${btns}</body></html>`, 'utf8');

    const res = runScript('capture.mjs', [html, '--no-shots', '--viewports', '390x844', '--wait', '100', '--json']);
    assert.equal(res.code, 0, res.stderr);
    const v11Touch = JSON.parse(res.stdout).findings.filter((f) => f.id === 'V-11' && f.rule === 'small-touch-target');
    assert.equal(v11Touch.length, 8, `small-touch-target 单视口应截断至最多 8 条，实际 ${v11Touch.length}`);
    assert.match(v11Touch[0].evidence.selector, /#b1\b/, '最小目标 #b1 (16x16) 应排在首位');
    assert.ok(!v11Touch.some((f) => /#b12\b/.test(f.evidence.selector)), '较大目标 #b12 (38x38) 应在 8 条截断之外');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.4 #11: Seam 3 — capture.mjs --emulate-dark 经 CDP 注入 prefers-color-scheme: dark 并被 V-01 实测捕获', async (t) => {
  const browser = await findBrowser();
  if (!browser) { t.skip('未安装本地 Chrome/Edge，跳过 Seam 3 渲染断言'); return; }

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-dark-'));
  try {
    const html = path.join(dir, 'dark-media.html');
    await fs.writeFile(html, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
      body { margin: 0; padding: 32px; background: #FFFFFF; color: #111827; font: 16px/1.6 system-ui, sans-serif; }
      .dark-bug { color: #1E293B; }
      @media (prefers-color-scheme: dark) {
        body { background: #0F172A; color: #F8FAFC; }
        .dark-bug { color: #1E293B; }
      }
    </style></head><body>
      <h1>暗色媒体查询回归测试</h1>
      <p class="dark-bug">这段文字在浅色模式高对比，在暗色模式下几乎不可见。</p>
    </body></html>`, 'utf8');

    // 1. 不带 --emulate-dark：浅色模式 0 V-01 error，meta.emulateDark === false
    const lightRes = runScript('capture.mjs', [html, '--no-shots', '--viewports', '1280x800', '--wait', '100', '--json', '--strict']);
    assert.equal(lightRes.code, 0, '浅色模式高对比页面 --strict 应退出码 0：' + lightRes.stdout);
    const lightData = JSON.parse(lightRes.stdout);
    assert.equal(lightData.meta && lightData.meta.emulateDark, false, '未传 --emulate-dark 时 meta.emulateDark 应为 false');
    assert.equal(lightData.findings.filter((f) => f.id === 'V-01').length, 0, '浅色模式不应触发 V-01：' + JSON.stringify(lightData.findings));

    // 2. 带 --emulate-dark：暗色模式生效，meta.emulateDark === true，V-01 检出 .dark-bug 低对比并使 --strict 返回 1
    const darkRes = runScript('capture.mjs', [html, '--no-shots', '--viewports', '1280x800', '--wait', '100', '--emulate-dark', '--json', '--strict']);
    assert.equal(darkRes.code, 1, '暗色模式引入低对比文字，--strict 应退出码 1');
    const darkData = JSON.parse(darkRes.stdout);
    assert.equal(darkData.meta && darkData.meta.emulateDark, true, '传入 --emulate-dark 时 meta.emulateDark 应为 true');
    const darkV01 = darkData.findings.filter((f) => f.id === 'V-01' && f.severity === 'error');
    assert.ok(
      darkV01.some((f) => /dark-bug/.test(f.evidence.selector)),
      '--emulate-dark 应触发 @media (prefers-color-scheme: dark) 并由 V-01 检出 .dark-bug：' + JSON.stringify(darkData.findings)
    );
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
