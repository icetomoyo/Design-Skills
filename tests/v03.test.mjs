import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { extractCssTheme, flattenCssThemeColors } from '../vismith/scripts/lib/twtheme.mjs';
import { findBrowser } from '../vismith/scripts/capture.mjs';
import { assignedIndex, renderCards, validateCandidates } from '../vismith/scripts/direction.mjs';
import { parseColor, contrastRatio, toOklch } from '../vismith/scripts/lib/colors.mjs';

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

test('v0.3: twtheme 解析 Tailwind v4 @theme 块（colors / fontFamily / fontSize / radius）', () => {
  const css = `@import "tailwindcss";\n@theme {\n  --color-ink-400: #94A3B8;\n  --color-brand: #0F766E;\n  --font-display: "Instrument Serif", Georgia, serif;\n  --font-sans: "IBM Plex Sans", sans-serif;\n  --text-base: 1rem;\n  --radius-card: 12px;\n}`;
  const t = extractCssTheme(css);
  assert.equal(t.colors['ink-400'], '#94A3B8');
  assert.equal(t.colors.brand, '#0F766E');
  assert.match(t.fontFamily.display, /Instrument Serif/);
  assert.equal(t.fontSize.base, '1rem');
  assert.equal(t.borderRadius.card, '12px');
  assert.equal(flattenCssThemeColors(css)['ink-400'], '#94A3B8');
});

test('v0.3: contract extract 支持 Tailwind v4 @theme、validate --dir 检出过期页面路径、map 输出紧凑视图', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v03-contract-'));
  try {
    await fs.writeFile(path.join(dir, 'app.css'), '@theme {\n  --color-primary: #0F766E;\n  --color-ink-400: #94A3B8;\n  --font-display: "Newsreader", serif;\n  --font-sans: "Inter", sans-serif;\n}\n', 'utf8');
    const draftPath = path.join(dir, 'draft.json');
    const ext = runScript('contract.mjs', ['extract', '--dir', dir, '--out', draftPath]);
    assert.equal(ext.code, 0, ext.stderr);
    const draft = JSON.parse(await fs.readFile(draftPath, 'utf8'));
    assert.equal(draft.tokens.colors.primary, '#0F766E');
    assert.match(draft.tokens.typography.display, /Newsreader/);

    // validate --dir 检测 constraints.pages 过期路径
    const tpl = JSON.parse(await fs.readFile(path.join(ROOT, 'vismith', 'assets', 'templates', 'contract.template.json'), 'utf8'));
    tpl.constraints.pages = { 'src/missing-page.tsx': ['保留顶部过滤条'] };
    const cPath = path.join(dir, 'contract.json');
    await fs.writeFile(cPath, JSON.stringify(tpl, null, 2), 'utf8');
    const val = runScript('contract.mjs', ['validate', cPath, '--dir', dir]);
    assert.equal(val.code, 0);

    // map 输出紧凑摘要且 <= 2000B
    const mapped = runScript('contract.mjs', ['map', cPath, '--page', 'src/missing-page.tsx']);
    assert.equal(mapped.code, 0);
    assert.ok(Buffer.byteLength(mapped.stdout, 'utf8') <= 2000);
    assert.match(mapped.stdout, /Contract Map/);
    assert.match(mapped.stdout, /保留顶部过滤条/);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.3: checks 支持 Tailwind v4 @theme CHK-01、JSX CHK-09、DOM 引用错配 CHK-12、unused-ignore 与 SARIF 输出', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v03-checks-'));
  try {
    const tpl = JSON.parse(await fs.readFile(path.join(ROOT, 'vismith', 'assets', 'templates', 'contract.template.json'), 'utf8'));
    tpl.style.direction = '深岩板工作台';
    tpl.tokens.colors.surface = '#FFFFFF';
    tpl.tokens.colors.primary = '#0F766E';
    tpl.tokens.typography.display = 'IBM Plex Sans, sans-serif';
    const cPath = path.join(dir, 'contract.json');
    await fs.writeFile(cPath, JSON.stringify(tpl, null, 2), 'utf8');

    await fs.writeFile(path.join(dir, 'theme.css'), '@theme {\n  --color-ink-400: #94A3B8;\n}\n', 'utf8');
    await fs.writeFile(path.join(dir, 'Card.jsx'), 'export default function Card(){ return <section><h2 className="text-ink-400">Title</h2><h4>Jump</h4></section>; }\n', 'utf8');
    await fs.writeFile(path.join(dir, 'demo.html'), '<!doctype html><html lang="zh-CN"><body><h1>Hi</h1><div class="quiz-score">0</div><script>const el = document.getElementById("quiz-score");</script></body></html>\n', 'utf8');
    const rulesPath = path.join(dir, 'rules.json');
    await fs.writeFile(rulesPath, JSON.stringify({ 'CHK-07': { files: ['**/none.css'], reason: '这条规则已经不再命中任何文件用于测试清理提醒' } }), 'utf8');

    const res = runScript('checks.mjs', [dir, '--contract', cPath, '--config', rulesPath, '--json']);
    assert.equal(res.code, 0, res.stderr);
    const data = JSON.parse(res.stdout);
    assert.ok(data.findings.some((f) => f.id === 'CHK-01' && f.rule === 'contrast-class'), 'Tailwind v4 @theme 色档应被 CHK-01 交叉验证捕获');
    assert.ok(data.findings.some((f) => f.id === 'CHK-09' && /Card\.jsx/.test(f.evidence.file) && /h2 → h4/.test(f.evidence.detail)), 'JSX 标题跳跃应被 CHK-09 捕获');
    assert.ok(!data.findings.some((f) => f.id === 'CHK-09' && /Card\.jsx/.test(f.evidence.file) && /首个标题/.test(f.evidence.detail)), 'JSX 子组件以 h2 起头不应误报');
    assert.ok(data.findings.some((f) => f.id === 'CHK-12' && f.rule === 'dom-ref-mismatch'), 'class/id 错配应被 CHK-12 捕获');
    assert.ok(data.findings.some((f) => f.id === 'CHK-07' && f.rule === 'unused-ignore'), '未命中的 rules.json 条目应报 unused-ignore');

    const sarifRes = runScript('checks.mjs', [dir, '--contract', cPath, '--format', 'sarif']);
    assert.equal(sarifRes.code, 0, sarifRes.stderr);
    const sarif = JSON.parse(sarifRes.stdout);
    assert.equal(sarif.version, '2.1.0');
    assert.ok(Array.isArray(sarif.runs[0].results) && sarif.runs[0].results.length > 0);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.3: direction --register safer/bolder 与示意卡对比度预览', async () => {
  const saferHits = new Set();
  const bolderHits = new Set();
  for (let i = 0; i < 80; i++) {
    saferHits.add(assignedIndex('seed-' + i, 5, 'safer'));
    bolderHits.add(assignedIndex('seed-' + i, 5, 'bolder'));
  }
  assert.ok(saferHits.has(1) && saferHits.has(2), 'safer 应允许模型前两名参选');
  assert.ok([...bolderHits].every((n) => n >= 4 && n <= 5), 'bolder 应限制在 [4, n]');

  const sample = JSON.parse(await fs.readFile(path.join(ROOT, 'tests', 'fixtures', 'direction-candidates.json'), 'utf8'));
  const html = renderCards(sample, 3, 'deadbeef', '2026-12-05T00:00:00Z');
  assert.match(html, /主行动 CTA/);
  assert.match(html, /正文 \d+\.\d:1/);
  assert.ok(!/<script\b/i.test(html), '示意卡保持零脚本');
});

test('v0.3: capture.mjs 无浏览器优雅降级（exit 0 + V-00）', () => {
  const res = runScript('capture.mjs', [path.join(ROOT, 'tests', 'fixtures', 'checks', 'bad.html'), '--browser', 'none', '--json']);
  assert.equal(res.code, 0, res.stderr);
  const data = JSON.parse(res.stdout);
  assert.equal(data.status, 'degraded');
  assert.equal(data.findings[0].id, 'V-00');
});

test('v0.3: capture.mjs 真实浏览器渲染门禁 V-01~V-05 与 --slices 逐屏截图', async (t) => {
  const browser = await findBrowser();
  if (!browser) { t.skip('未安装本地 Chrome/Edge，跳过真实渲染用例'); return; }
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v03-cap-'));
  try {
    // 1. 正常页面：0 error + 产出双视口图 + slices
    const goodHtml = path.join(dir, 'good.html');
    await fs.writeFile(goodHtml, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#F8FAFC;color:#0F172A;font:16px/1.6 system-ui,sans-serif}section{min-height:900px;padding:32px;box-sizing:border-box}</style></head><body><main><section><h1>清晰的标题</h1><p>正文对比度充足，无横向溢出，无运行报错。</p></section><section><h2>第二屏</h2><p>用于验证逐屏切片截图。</p></section></main></body></html>`, 'utf8');
    const outDir = path.join(dir, 'shots');
    const goodRes = runScript('capture.mjs', [goodHtml, '--out', outDir, '--viewports', '1280x800,390x844', '--slices', '--max-slices', '2', '--wait', '100', '--json']);
    assert.equal(goodRes.code, 0, goodRes.stderr);
    const goodData = JSON.parse(goodRes.stdout);
    assert.equal(goodData.status, 'ok');
    assert.equal(goodData.summary.error, 0, JSON.stringify(goodData.findings));
    assert.ok(goodData.shots.length >= 2, '应输出逐屏截图');
    for (const s of goodData.shots) {
      const st = await fs.stat(s.path);
      assert.ok(st.size > 500, '截图文件非空');
    }

    // 2. 缺陷页面：触发 V-01 低对比 / V-02 横向溢出 / V-03 运行时报错 / V-04 裂图 / V-05 opacity:0 陷阱
    const badHtml = path.join(dir, 'bad.html');
    await fs.writeFile(badHtml, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#FFFFFF;font:16px sans-serif}.low{color:#CBD5E1;background:#FFFFFF}.wide{width:700px;height:20px;background:#0F172A}.reveal{opacity:0;min-height:80px}</style></head><body><p class="low">低对比文字</p><div class="wide"></div><img src="missing-file.png" alt="broken"><section class="reveal">被隐藏1</section><section class="reveal">被隐藏2</section><section class="reveal">被隐藏3</section><script>throw new Error("boom-render");</script></body></html>`, 'utf8');
    const badRes = runScript('capture.mjs', [badHtml, '--no-shots', '--viewports', '390x844', '--wait', '100', '--json', '--strict']);
    assert.equal(badRes.code, 1, '--strict 遇渲染 error 应返回 1');
    const badData = JSON.parse(badRes.stdout);
    const ids = new Set(badData.findings.map((f) => f.id));
    for (const need of ['V-01', 'V-02', 'V-03', 'V-04', 'V-05']) {
      assert.ok(ids.has(need), `应检出 ${need}，实际检出：${[...ids].join(',')}`);
    }
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.3: CHK-13 捕获粗彩左边框、编号戏服与重边框叠阴影，且 search 召回工艺底线与现代原型', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v03-chk13-'));
  try {
    const html = path.join(dir, 'costume.html');
    await fs.writeFile(html, `<!doctype html><html lang="zh-CN"><head><style>.card{border:1px solid #cbd5e1;box-shadow:0 4px 12px rgba(0,0,0,.15);border-left:4px solid #16a34a;}</style></head><body><h1>Dash</h1><div class="card"><span>KPI-01</span></div></body></html>`, 'utf8');
    const res = runScript('checks.mjs', [html, '--json']);
    assert.equal(res.code, 0, res.stderr);
    const data = JSON.parse(res.stdout);
    const rules = new Set(data.findings.filter((f) => f.id === 'CHK-13').map((f) => f.rule));
    assert.ok(rules.has('side-stripe-border'), '应检出 side-stripe-border');
    assert.ok(rules.has('serial-marker-costume'), '应检出 serial-marker-costume');
    assert.ok(rules.has('heavy-border-on-shadow'), '应检出 heavy-border-on-shadow');

    const s1 = runScript('search.mjs', ['dashboard 工艺 原型', '--product-type', 'saas-dashboard', '--json']);
    assert.equal(s1.code, 0, s1.stderr);
    const hits = JSON.parse(s1.stdout).results.map((r) => r.id);
    assert.ok(hits.includes('craft-floor-visual') || hits.includes('archetypes-modern-ui'), '应召回工艺底线或现代原型，实际：' + hits.join(','));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.3+: palettes.json 全部 30 套色板（18浅+12深）数学合规 + 元数据 + --posture/--query/--limit + direction 不惩罚克制中性画布', async () => {
  const data = JSON.parse(await fs.readFile(path.join(ROOT, 'vismith', 'assets', 'palettes.json'), 'utf8'));
  assert.equal(data.palettes.length, 30);
  const apcaY = ({ r, g, b }) => {
    const y = 0.2126729 * (r / 255) ** 2.4 + 0.7151522 * (g / 255) ** 2.4 + 0.0721750 * (b / 255) ** 2.4;
    return y > 0.022 ? y : y + (0.022 - y) ** 1.414;
  };
  const apcaAbs = (fg, bg) => {
    const yt = apcaY(fg), yb = apcaY(bg);
    if (Math.abs(yb - yt) < 0.0005) return 0;
    if (yb > yt) { const s = (yb ** 0.56 - yt ** 0.57) * 1.14; return s < 0.1 ? 0 : Math.abs((s - 0.027) * 100); }
    const s = (yb ** 0.65 - yt ** 0.62) * 1.14; return s > -0.1 ? 0 : Math.abs((s + 0.027) * 100);
  };
  for (const p of data.palettes) {
    assert.ok(p.cluster && Array.isArray(p.best_for) && p.best_for.length > 0 && Array.isArray(p.avoid_for) && p.craft_notes, `${p.id} 缺元数据`);
    const t = p.tokens;
    assert.ok(toOklch(t.surface_page).C <= 0.0165, `${p.id} surface_page 彩度超限`);
    assert.ok(toOklch(t.surface).C <= 0.0165, `${p.id} surface 彩度超限`);
    for (const bgKey of ['surface_page', 'surface', 'surface_raised']) {
      const bg = parseColor(t[bgKey]);
      for (const fg of t.neutrals) assert.ok(contrastRatio(parseColor(fg), bg) >= 4.5, `${p.id} ${fg} on ${bgKey} < 4.5`);
    }
    if (p.tone === 'dark') {
      assert.ok(['dimmed', 'precision', 'oled'].includes(p.dark_tier), `${p.id} 缺 dark_tier`);
      for (let i = 0; i <= 2; i++) {
        assert.ok(apcaAbs(parseColor(t.neutrals[i]), parseColor(t.surface)) >= 58, `${p.id} neutrals[${i}] 暗底 APCA < 58`);
      }
    }
    assert.ok(contrastRatio(parseColor(t.text_on_primary), parseColor(t.primary)) >= 4.5, `${p.id} primary contrast`);
    assert.ok(contrastRatio(parseColor(t.text_on_accent), parseColor(t.accent)) >= 4.5, `${p.id} accent contrast`);
    assert.ok(contrastRatio(parseColor(t.accent), parseColor(t.surface)) >= 4.5, `${p.id} accent on surface contrast`);
  }

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-pal-'));
  try {
    const listDark = runScript('contract.mjs', ['palettes', '--tone', 'dark', '--json']);
    assert.equal(listDark.code, 0, listDark.stderr);
    assert.equal(JSON.parse(listDark.stdout).length, 12);

    const listLight = runScript('contract.mjs', ['palettes', '--tone', 'light', '--json']);
    assert.equal(listLight.code, 0, listLight.stderr);
    assert.equal(JSON.parse(listLight.stdout).length, 18);

    const listQuery = runScript('contract.mjs', ['palettes', '--query', 'oled', '--limit', '2', '--json']);
    assert.equal(listQuery.code, 0, listQuery.stderr);
    assert.ok(JSON.parse(listQuery.stdout).length <= 2);

    const listCommitted = runScript('contract.mjs', ['palettes', '--posture', 'committed', '--json']);
    assert.equal(listCommitted.code, 0, listCommitted.stderr);
    assert.ok(JSON.parse(listCommitted.stdout).some((x) => x.id === 'void-editorial'), 'committed 过滤应含 void-editorial');

    const initRes = runScript('contract.mjs', ['init', '--dir', dir, '--palette', 'dimmed-slate']);
    assert.equal(initRes.code, 0, initRes.stderr);
    const valRes = runScript('contract.mjs', ['validate', path.join(dir, '.vismith', 'contract.json')]);
    assert.equal(valRes.code, 0, valRes.stderr);

    // direction 允许全部 5 个候选都是 neutral + restrained，且 --tone light 生效
    const sample = JSON.parse(await fs.readFile(path.join(ROOT, 'tests', 'fixtures', 'direction-candidates.json'), 'utf8'));
    sample.candidates.forEach((c, i) => {
      c.paper_tone = 'light';
      c.paper_hue = 'neutral';
      c.commitment = 'restrained';
      c.palette = ['swiss-mono', 'flagship-platinum', 'warm-studio', 'archival-ink', 'gallery-stone'][i];
    });
    assert.deepEqual(validateCandidates(sample, { tone: 'light' }), []);
    sample.candidates[1].palette = sample.candidates[0].palette;
    assert.ok(validateCandidates(sample, { tone: 'light' }).some((e) => /palette 重复/.test(e)));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.3+: CHK-14 拦截高彩画布/暗底亮青/紫蓝渐变/多色撞戏，且 V-06 捕获首屏高彩度面积过大', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-chk14-'));
  try {
    const badCss = path.join(dir, 'garish.html');
    await fs.writeFile(badCss, `<!doctype html><html lang="zh-CN"><head><style>:root{--bg:#0B2833;--accent:#38BDF8;--c1:#7C3AED;--c2:#FBBF24;--c3:#10B981;--c4:#EC4899;}body{margin:0;background:var(--bg);color:#F2F8FA}.hero{background:linear-gradient(90deg,#7c3aed,#3b82f6);height:260px}.keys{background:#FBBF24;height:220px}</style></head><body><div class="hero"><h1>Hi</h1></div><div class="keys">Keys</div></body></html>`, 'utf8');
    const res = runScript('checks.mjs', [badCss, '--json']);
    assert.equal(res.code, 0, res.stderr);
    const rules = new Set(JSON.parse(res.stdout).findings.filter((f) => f.id === 'CHK-14').map((f) => f.rule));
    assert.ok(rules.has('canvas-over-tinted'), '应捕获高彩度画布 #0B2833');
    assert.ok(rules.has('cyan-on-dark'), '应捕获暗底亮青 #38BDF8');
    assert.ok(rules.has('purple-blue-gradient'), '应捕获紫蓝渐变');
    assert.ok(rules.has('multi-hue-clash'), '应捕获多高饱和色相撞车');

    const browser = await findBrowser();
    if (browser) {
      const cap = runScript('capture.mjs', [badCss, '--no-shots', '--viewports', '1280x800', '--wait', '100', '--json']);
      assert.equal(cap.code, 0, cap.stderr);
      const cdata = JSON.parse(cap.stdout);
      assert.ok(cdata.findings.some((f) => f.id === 'V-06' && f.rule === 'accent-footprint'), 'V-06 应捕获首屏高彩度面积过大');
    }
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.3+: capture.mjs V-01(SVG fill) / V-07(非文本线条与控件，放行卡片细边) / V-08(APCA 暗底发灰) / V-09(首屏腰斩)', async (t) => {
  const browser = await findBrowser();
  if (!browser) { t.skip('未安装本机 Chrome/Edge'); return; }
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v0709-'));
  try {
    const html = path.join(dir, 'dark-blindspots.html');
    await fs.writeFile(html, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
      body{margin:0;background:#050505;color:#FAFAFA;font:400 14px/1.5 system-ui,sans-serif}
      .card{border:1px solid rgba(255,255,255,0.08);background:#141416;padding:16px;margin:16px}
      .dim-note{color:#8A8A94;font-size:12px;font-weight:400}
      .ghost-in{background:#141416;border:1px solid rgba(255,255,255,0.06);color:#FAFAFA;height:32px;width:180px}
      h2.cut{position:absolute;top:786px;left:16px;margin:0;font-size:28px;line-height:1.3}
    </style></head><body>
      <main class="card">
        <h1>暗面盲区测试</h1>
        <p class="dim-note">暗底 12px 灰字（WCAG 通过但 APCA 发灰）</p>
        <input class="ghost-in" aria-label="幽灵输入框" value="test">
        <svg id="dial" width="220" height="120" viewBox="0 0 220 120">
          <rect x="0" y="0" width="220" height="120" fill="#141416"/>
          <line class="grid-rule" x1="0" y1="60" x2="220" y2="60" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>
          <circle cx="110" cy="60" r="46" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>
          <text x="110" y="64" text-anchor="middle" font-size="13" fill="#32323A">SVG暗字</text>
        </svg>
      </main>
      <h2 class="cut">被首屏底边腰斩的二级标题</h2>
    </body></html>`, 'utf8');
    const res = runScript('capture.mjs', [html, '--no-shots', '--viewports', '1280x800', '--wait', '120', '--json']);
    assert.equal(res.code, 0, res.stderr);
    const data = JSON.parse(res.stdout);
    const ids = data.findings.map((f) => `${f.id}:${f.rule}:${f.evidence.selector || ''}`);
    assert.ok(data.findings.some((f) => f.id === 'V-01' && /SVG/.test(f.evidence.detail)), 'V-01 应按 SVG fill 捕获暗字：' + ids.join(' | '));
    assert.ok(data.findings.some((f) => f.id === 'V-07' && f.severity === 'error' && /ghost-in/.test(f.evidence.selector)), 'V-07 应捕获隐形输入框：' + ids.join(' | '));
    assert.ok(data.findings.some((f) => f.id === 'V-07' && f.severity === 'warning' && /circle/.test(f.evidence.selector)), 'V-07 应捕获暗底过淡 SVG 圆环：' + ids.join(' | '));
    assert.ok(!data.findings.some((f) => f.id === 'V-07' && /grid-rule|\.card/.test(f.evidence.selector)), 'V-07 不得误报卡片 8% 低语边与 grid-rule 网格线');
    assert.ok(data.findings.some((f) => f.id === 'V-08' && /dim-note/.test(f.evidence.selector)), 'V-08 应按 APCA 捕获暗底发灰 12px 字：' + ids.join(' | '));
    assert.ok(data.findings.some((f) => f.id === 'V-09' && /cut/.test(f.evidence.selector)), 'V-09 应捕获首屏底边腰斩标题：' + ids.join(' | '));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.3+: contract.mjs extract 支持 DESIGN.md（awesome-design-md 9 节格式）并可 export-md 往返导出', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-dmd-'));
  try {
    const sampleMd = `# Design System Inspired by DemoLab

> Category: Productivity & SaaS

## 1. Visual Theme & Atmosphere
Quiet architectural workbench built on cool stone surfaces and crisp 1px hairlines.

## 2. Color Palette & Roles
### Surface & Background
- **Canvas** (\`#F5F6F8\`): Main page backdrop.
- **Panel** (\`#FFFFFF\`): Elevated cards and work panels.
- **Raised** (\`#FFFFFF\`): Popovers.
### Primary & Accent
- **Brand Cobalt** (\`#1D4ED8\`): Primary action CTA.
### Neutrals & Text
- **Primary Ink** (\`#111827\`): Headings and main text.
- **Muted Ink** (\`#4B5563\`): Secondary labels.
### Border & Divider
- **Hairline** (\`rgba(17,24,39,0.10)\`): Card border.
### Status Colors
- **Success Green** (\`#166534\`): Completed state.
- **Error Crimson** (\`#B91C1C\`): Destructive state.

## 3. Typography Rules
- **Headline**: \`Newsreader\`, with fallback: Georgia
- **Body / UI**: \`Inter\`, with fallback: system-ui
| Role | Font | Size | Weight |
|---|---|---|---|
| Display | Newsreader | 48px | 600 |
| Body | Inter | 16px | 400 |
| Caption | Inter | 13px | 500 |

## 4. Component Stylings
- Button radius: 8px, Card radius: 12px, shadow: \`0 1px 2px rgba(17,24,39,0.06)\`

## 7. Do's and Don'ts
### Do
- Keep primary cobalt strictly under 5% of viewport area
### Don't
- Don't use purple-blue gradients on neutral surfaces
`;
    await fs.writeFile(path.join(dir, 'DESIGN.md'), sampleMd, 'utf8');
    const draftPath = path.join(dir, 'draft.json');
    const ex = runScript('contract.mjs', ['extract', '--dir', dir, '--out', draftPath]);
    assert.equal(ex.code, 0, ex.stderr);
    const draft = JSON.parse(await fs.readFile(draftPath, 'utf8'));
    assert.equal(draft.tokens.colors.surface_page, '#F5F6F8');
    assert.equal(draft.tokens.colors.surface, '#FFFFFF');
    assert.equal(draft.tokens.colors.primary, '#1D4ED8');
    assert.equal(draft.tokens.colors.text_on_primary, '#FFFFFF');
    assert.ok(draft.tokens.colors.neutrals.includes('#111827'));
    assert.equal(draft.tokens.typography.display, 'Newsreader');
    assert.equal(draft.tokens.typography.body, 'Inter');
    assert.deepEqual(draft.tokens.typography.scale, [13, 16, 48]);
    assert.ok(draft.invariants.some((x) => typeof x === 'object' && x.id && x.type && /5%/.test(x.description)));
    assert.ok(draft.style.do_not.some((x) => /purple-blue/i.test(x)));

    const outMd = path.join(dir, 'EXPORTED.md');
    const exp = runScript('contract.mjs', ['export-md', draftPath, '--out', outMd]);
    assert.equal(exp.code, 0, exp.stderr);
    const mdOut = await fs.readFile(outMd, 'utf8');
    assert.ok(mdOut.includes('#1D4ED8') && mdOut.includes('Newsreader') && mdOut.includes("## 5. Do's and Don'ts"));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('v0.3+: surfaces.json 全部 12 套表面材质语法合规 + contract init --surface + CHK-13 硬框立体语法不误报', async () => {
  const sData = JSON.parse(await fs.readFile(path.join(ROOT, 'vismith', 'assets', 'surfaces.json'), 'utf8'));
  const pData = JSON.parse(await fs.readFile(path.join(ROOT, 'vismith', 'assets', 'palettes.json'), 'utf8'));
  const pIds = new Set(pData.palettes.map((p) => p.id));
  assert.equal(sData.surfaces.length, 12);
  assert.equal(sData.surfaces.filter((s) => s.default_eligible).length, 1);
  for (const s of sData.surfaces) {
    assert.ok(s.id && s.name && s.mood && s.summary && s.css_recipe && Array.isArray(s.a11y_guardrails) && s.a11y_guardrails.length > 0, `${s.id} 缺核心字段`);
    assert.ok(Array.isArray(s.recommended_palettes) && s.recommended_palettes.length > 0, `${s.id} 缺推荐色板`);
    for (const pid of s.recommended_palettes) assert.ok(pIds.has(pid), `${s.id} 引用了不存在的色板 ${pid}`);
  }

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-surf-'));
  try {
    const listTactile = runScript('contract.mjs', ['surfaces', '--mood', 'tactile', '--json']);
    assert.equal(listTactile.code, 0, listTactile.stderr);
    assert.equal(JSON.parse(listTactile.stdout).length, 4);

    const initRes = runScript('contract.mjs', ['init', '--dir', dir, '--palette', 'marigold-studio', '--surface', 'neobrutalism']);
    assert.equal(initRes.code, 0, initRes.stderr);
    const cPath = path.join(dir, '.vismith', 'contract.json');
    const valRes = runScript('contract.mjs', ['validate', cPath]);
    assert.equal(valRes.code, 0, valRes.stderr);
    const cJson = JSON.parse(await fs.readFile(cPath, 'utf8'));
    assert.equal(cJson.style.surface, 'neobrutalism');
    assert.ok(cJson.constraints.project.length >= 2, 'init --surface 应自动注入 a11y_guardrails');

    const mapRes = runScript('contract.mjs', ['map', cPath]);
    assert.equal(mapRes.code, 0, mapRes.stderr);
    assert.ok(mapRes.stdout.includes('Surface Grammar: neobrutalism'));

    // CHK-13：显式声明 neobrutalism 时不误报 heavy-border-on-shadow，但仍抓 side-stripe-border
    const demoHtml = path.join(dir, 'neo.html');
    await fs.writeFile(demoHtml, `<!doctype html><html lang="zh-CN"><head><style>.card{border:2px solid #111111;box-shadow:0 4px 8px rgba(0,0,0,0.2);}</style></head><body><h1>Neo</h1><div class="card">OK</div></body></html>`, 'utf8');
    const chkNeo = runScript('checks.mjs', [demoHtml, '--contract', cPath, '--json']);
    assert.equal(chkNeo.code, 0, chkNeo.stderr);
    const neoRules = JSON.parse(chkNeo.stdout).findings.filter((f) => f.id === 'CHK-13').map((f) => f.rule);
    assert.ok(!neoRules.includes('heavy-border-on-shadow'), 'neobrutalism 表面语法不应误报 heavy-border-on-shadow');

    // 默认 clean-layered 契约下仍应抓 heavy-border-on-shadow
    runScript('contract.mjs', ['init', '--dir', dir, '--palette', 'swiss-mono', '--surface', 'clean-layered', '--force']);
    const chkClean = runScript('checks.mjs', [demoHtml, '--contract', cPath, '--json']);
    assert.equal(chkClean.code, 0, chkClean.stderr);
    const cleanRules = JSON.parse(chkClean.stdout).findings.filter((f) => f.id === 'CHK-13').map((f) => f.rule);
    assert.ok(cleanRules.includes('heavy-border-on-shadow'), 'clean-layered 仍应捕获 heavy-border-on-shadow');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
