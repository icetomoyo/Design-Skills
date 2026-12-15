// Vismith v0.5.0 integration tests. Run: node --test --test-timeout=60000 tests/v05.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findBrowser } from '../vismith/scripts/capture.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = path.join(ROOT, 'vismith');
const SCRIPTS = path.join(SKILL, 'scripts');
const KNOWLEDGE = path.join(SKILL, 'assets', 'knowledge');

function runScript(script, args, opts = {}) {
  const res = spawnSync(process.execPath, [path.join(SCRIPTS, script), ...args], {
    cwd: opts.cwd || ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  });
  return {
    code: res.status ?? 1,
    stdout: String(res.stdout || ''),
    stderr: String(res.stderr || '')
  };
}

// ---------------- v0.5 #1：多语言排版知识（CJK + 希伯来语 RTL） ----------------

test('v0.5 #1: search.mjs 中日韩与简繁查询稳定在 Top 3 命中 cjk-typography（不弃权）', () => {
  const queries = [
    '中文排版 斜体 字重',
    '繁体中文 引号',
    '繁體中文 排版',
    'cjk 日文 韩文'
  ];

  for (const q of queries) {
    const res = runScript('search.mjs', [q, '--top', '3', '--json']);
    assert.equal(res.code, 0, `${q}: ${res.stderr}`);
    const out = JSON.parse(res.stdout);
    assert.equal(out.abstain, false, `查询 "${q}" 不应弃权：${res.stdout}`);
    assert.equal(out.broken_entries.length, 0, `知识库不应有解析失败条目：${JSON.stringify(out.broken_entries)}`);
    const ids = out.results.map((r) => r.id);
    assert.ok(ids.includes('cjk-typography'), `查询 "${q}" Top 3 应包含 cjk-typography，实际：${ids.join(', ')}`);
  }

  // category 与 source 契约校验
  const catRes = runScript('search.mjs', ['中文排版', '--category', 'typography', '--top', '3', '--json']);
  assert.equal(catRes.code, 0, catRes.stderr);
  const catOut = JSON.parse(catRes.stdout);
  assert.equal(catOut.abstain, false, catRes.stdout);
  const hit = catOut.results.find((r) => r.id === 'cjk-typography');
  assert.ok(hit, 'category=typography 过滤下应命中 cjk-typography');
  assert.equal(hit.category, 'typography');
  assert.equal(hit.source, 'upstream:unslop#896748a (CC-BY-4.0)');
});

test('v0.5 #1: search.mjs 希伯来语查询稳定在 Top 3 命中 rtl-basics 且 source 更新至 896748a', () => {
  const queries = [
    '希伯来语 hebrew rtl',
    '希伯来语 行高 nikud',
    'hebrew 标点 字体'
  ];

  for (const q of queries) {
    const res = runScript('search.mjs', [q, '--top', '3', '--json']);
    assert.equal(res.code, 0, `${q}: ${res.stderr}`);
    const out = JSON.parse(res.stdout);
    assert.equal(out.abstain, false, `查询 "${q}" 不应弃权：${res.stdout}`);
    const ids = out.results.map((r) => r.id);
    assert.ok(ids.includes('rtl-basics'), `查询 "${q}" Top 3 应包含 rtl-basics，实际：${ids.join(', ')}`);
    const hit = out.results.find((r) => r.id === 'rtl-basics');
    assert.equal(hit.source, 'upstream:unslop#896748a (CC-BY-4.0)');
  }
});

test('v0.5 #1: budget.mjs 全量过关且新增/更新文件严格遵守字节红线', async () => {
  const res = runScript('budget.mjs', []);
  assert.equal(res.code, 0, res.stdout + res.stderr);
  assert.ok(res.stdout.includes('全部在预算内'), res.stdout);
  const m = /(\d+)\s+files checked/.exec(res.stdout);
  assert.ok(m && Number(m[1]) >= 61, `budget.mjs 应已纳入新增条目（>=61 files checked），实际：${res.stdout}`);

  const cjkStat = await fs.stat(path.join(KNOWLEDGE, 'cjk-typography.md'));
  const rtlStat = await fs.stat(path.join(KNOWLEDGE, 'rtl-basics.md'));
  const synStat = await fs.stat(path.join(SKILL, 'assets', 'synonyms.json'));
  assert.ok(cjkStat.size > 0 && cjkStat.size <= 3072, `cjk-typography.md 超出 3072 B：${cjkStat.size}`);
  assert.ok(rtlStat.size > 0 && rtlStat.size <= 3072, `rtl-basics.md 超出 3072 B：${rtlStat.size}`);
  assert.ok(synStat.size > 0 && synStat.size <= 4096, `synonyms.json 超出 4096 B：${synStat.size}`);
});

test('v0.5 #1: SOURCES.md 登记、CC BY 4.0 署名与核心多语言规则完整性', async () => {
  const sources = await fs.readFile(path.join(KNOWLEDGE, 'SOURCES.md'), 'utf8');
  const cjk = await fs.readFile(path.join(KNOWLEDGE, 'cjk-typography.md'), 'utf8');
  const rtl = await fs.readFile(path.join(KNOWLEDGE, 'rtl-basics.md'), 'utf8');

  // SOURCES.md 登记检查（cjk-typography 与 rtl-basics 均指向 unslop 896748a）
  assert.match(sources, /^\|\s*cjk-typography\s*\|\s*https:\/\/github\.com\/heydamir\/unslop\s*\|\s*896748a\s*\|\s*CC-BY-4\.0\s*\|/m, 'SOURCES.md 缺少 cjk-typography 896748a 登记行');
  assert.match(sources, /^\|\s*rtl-basics\s*\|\s*https:\/\/github\.com\/heydamir\/unslop\s*\|\s*896748a\s*\|\s*CC-BY-4\.0\s*\|/m, 'SOURCES.md 中 rtl-basics 应更新至 896748a');

  // CC BY 4.0 页脚署名与「有修改」标注
  for (const [name, content] of [['cjk-typography.md', cjk], ['rtl-basics.md', rtl]]) {
    assert.ok(content.includes('https://github.com/heydamir/unslop'), `${name} 缺少上游仓库链接`);
    assert.ok(content.includes('Damir Sokolovsky'), `${name} 缺少作者署名`);
    assert.ok(content.includes('CC BY 4.0'), `${name} 缺少 CC BY 4.0 许可声明`);
    assert.ok(content.includes('有修改'), `${name} 缺少「有修改」标注`);
  }

  // cjk-typography.md 核心规则覆盖
  for (const kw of ['zh-Hans', 'zh-Hant', 'word-break: keep-all', 'text-wrap: balance', '斜体', '、。「」', '，。“”‘’']) {
    assert.ok(cjk.includes(kw), `cjk-typography.md 缺少关键规则：${kw}`);
  }

  // rtl-basics.md 希伯来语专章核心规则覆盖
  for (const kw of ['希伯来语', 'Noto Sans Hebrew', 'Rubik', 'Frank Ruhl Libre', 'nikud', 'geresh', 'gershayim', 'ה-API']) {
    assert.ok(rtl.includes(kw), `rtl-basics.md 缺少希伯来语关键规则：${kw}`);
  }
});

// ---------------- v0.5 #2：表单错误处理 UX 与视觉工艺底线补强 ----------------

test('v0.5 #2: search.mjs 表单错误/预禁用与 modal 焦点/undo 查询稳定在 Top 3 命中 uu-forms-errors（不弃权）', () => {
  const queries = [
    '表单 错误 预禁用 submit',
    'modal 焦点 撤销 undo'
  ];

  for (const q of queries) {
    const res = runScript('search.mjs', [q, '--top', '3', '--json']);
    assert.equal(res.code, 0, `${q}: ${res.stderr}`);
    const out = JSON.parse(res.stdout);
    assert.equal(out.abstain, false, `查询 "${q}" 不应弃权：${res.stdout}`);
    assert.equal(out.broken_entries.length, 0, `知识库不应有解析失败条目：${JSON.stringify(out.broken_entries)}`);
    const ids = out.results.map((r) => r.id);
    assert.ok(ids.includes('uu-forms-errors'), `查询 "${q}" Top 3 应包含 uu-forms-errors，实际：${ids.join(', ')}`);
  }

  // category、source 与 scope_note 分工契约校验
  const catRes = runScript('search.mjs', ['表单 错误 预禁用 submit', '--category', 'ux-pattern', '--top', '3', '--json']);
  assert.equal(catRes.code, 0, catRes.stderr);
  const catOut = JSON.parse(catRes.stdout);
  assert.equal(catOut.abstain, false, catRes.stdout);
  const hit = catOut.results.find((r) => r.id === 'uu-forms-errors');
  assert.ok(hit, 'category=ux-pattern 过滤下应命中 uu-forms-errors');
  assert.equal(hit.category, 'ux-pattern');
  assert.equal(hit.source, 'upstream:ui-ux-pro-max#8b1c526 (MIT)');
  assert.ok(hit.scope_note.includes('forms-ux') && hit.scope_note.includes('uu-forms-efficiency'),
    `scope_note 应明确与 forms-ux / uu-forms-efficiency 分工，实际：${hit.scope_note}`);
});

test('v0.5 #2: search.mjs 浏览器原生表面查询稳定在 Top 3 命中 craft-floor-visual（不弃权）', () => {
  const queries = [
    'selection scrollbar 滚动条',
    '浏览器 原生表面 caret-color'
  ];

  for (const q of queries) {
    const res = runScript('search.mjs', [q, '--top', '3', '--json']);
    assert.equal(res.code, 0, `${q}: ${res.stderr}`);
    const out = JSON.parse(res.stdout);
    assert.equal(out.abstain, false, `查询 "${q}" 不应弃权：${res.stdout}`);
    assert.equal(out.broken_entries.length, 0, `知识库不应有解析失败条目：${JSON.stringify(out.broken_entries)}`);
    const ids = out.results.map((r) => r.id);
    assert.ok(ids.includes('craft-floor-visual'), `查询 "${q}" Top 3 应包含 craft-floor-visual，实际：${ids.join(', ')}`);
  }
});

test('v0.5 #2: budget.mjs 全量过关且 uu-forms-errors / craft-floor-visual / synonyms.json 严守字节红线', async () => {
  const res = runScript('budget.mjs', []);
  assert.equal(res.code, 0, res.stdout + res.stderr);
  assert.ok(res.stdout.includes('全部在预算内'), res.stdout);
  const m = /(\d+)\s+files checked/.exec(res.stdout);
  assert.ok(m && Number(m[1]) >= 62, `budget.mjs 应已纳入 uu-forms-errors（>=62 files checked），实际：${res.stdout}`);

  const feStat = await fs.stat(path.join(KNOWLEDGE, 'uu-forms-errors.md'));
  const cfStat = await fs.stat(path.join(KNOWLEDGE, 'craft-floor-visual.md'));
  const synStat = await fs.stat(path.join(SKILL, 'assets', 'synonyms.json'));
  assert.ok(feStat.size > 0 && feStat.size <= 3072, `uu-forms-errors.md 超出 3072 B：${feStat.size}`);
  assert.ok(cfStat.size > 0 && cfStat.size <= 3072, `craft-floor-visual.md 超出 3072 B：${cfStat.size}`);
  assert.ok(synStat.size > 0 && synStat.size <= 4096, `synonyms.json 超出 4096 B：${synStat.size}`);
});

test('v0.5 #2: SOURCES.md 登记与 uu-forms-errors / craft-floor-visual 核心规则完整性', async () => {
  const sources = await fs.readFile(path.join(KNOWLEDGE, 'SOURCES.md'), 'utf8');
  const fe = await fs.readFile(path.join(KNOWLEDGE, 'uu-forms-errors.md'), 'utf8');
  const cf = await fs.readFile(path.join(KNOWLEDGE, 'craft-floor-visual.md'), 'utf8');

  // SOURCES.md 登记检查
  assert.match(
    sources,
    /^\|\s*uu-forms-errors\s*\|[^\n]*ui-ux-pro-max-skill[^\n]*\|\s*(?:commit=)?8b1c526\s*\|\s*MIT\s*\|[^\n]*\|\s*2026-12-15\s*\|$/m,
    'SOURCES.md 缺少 uu-forms-errors（8b1c526 / MIT / 2026-12-15）登记行'
  );
  assert.match(
    sources,
    /^\|\s*craft-floor-visual\s*\|[^\n]*\|\s*2026-12-15\s*\|$/m,
    'SOURCES.md 中 craft-floor-visual 应更新验证日期至 2026-12-15'
  );

  // uu-forms-errors.md 覆盖 rows 131-141 全部 11 项核心规则
  for (const kw of [
    'aria-invalid',
    'onFocus',
    '保留',
    'Submit',
    'beforeunload',
    'trim',
    '粘贴',
    'toast',
    'Undo',
    'Modal',
    'Escape'
  ]) {
    assert.ok(fe.includes(kw), `uu-forms-errors.md 缺少关键规则：${kw}`);
  }

  // craft-floor-visual.md 保留原有核心条款，并补入浏览器原生表面主题化与事实性文案纪律
  for (const kw of [
    'rgba(0,0,0,0.08)',
    'rgba(255,255,255,0.08)',
    'box-in-box',
    'side-stripe',
    'monospace',
    '0.015',
    'Operate',
    '::selection',
    'caret-color',
    'text-underline-offset',
    'tabular-nums',
    '滚动条',
    '事实',
    '征询'
  ]) {
    assert.ok(cf.includes(kw), `craft-floor-visual.md 缺少关键条款：${kw}`);
  }
});

// ---------------- v0.5 #3：修复 V-04 隐藏坏图与 CHK-13 引用线误报 ----------------

test('v0.5 #3: Seam 1 — CHK-13 side-stripe-border 豁免引用块/代码槽/方角引用线，仍拦截圆角卡片与面板/提示框类', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v05-chk13-'));
  t.after(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  // 1. 正例豁免（CSS + HTML Tailwind）：均不应报 CHK-13 side-stripe-border
  const okCss = path.join(dir, 'ok-quotes.css');
  await fs.writeFile(okCss, [
    'blockquote { border-left: 4px solid #3b82f6; padding-left: 16px; }',
    '.code-gutter { border-left: 4px solid #64748b; padding-left: 8px; }',
    '.line-numbers { border-left: 3px solid #94a3b8; }',
    '.editorial-excerpt { border-left: 4px solid #475569; padding-left: 12px; }',
    '.square-note { border-radius: 0; border-left: 4px solid #0ea5e9; padding-left: 12px; }'
  ].join('\n'), 'utf8');

  const okHtml = path.join(dir, 'ok-quotes.html');
  await fs.writeFile(okHtml, [
    '<!doctype html><html lang="zh-CN"><body>',
    '<blockquote class="border-l-4 pl-4 border-blue-500">经典左侧引用线</blockquote>',
    '<div class="code-gutter border-l-4 pl-2">01</div>',
    '<div class="border-l-4 pl-4 text-slate-600">方角无圆角引用样式</div>',
    '<div class="rounded-none border-l-4 pl-4">显式零圆角引用块</div>',
    '</body></html>'
  ].join('\n'), 'utf8');

  for (const file of [okCss, okHtml]) {
    const res = runScript('checks.mjs', [file, '--rules', 'CHK-13', '--json']);
    assert.equal(res.code, 0, res.stderr);
    const hits = JSON.parse(res.stdout).findings.filter((f) => f.id === 'CHK-13' && f.rule === 'side-stripe-border');
    assert.equal(hits.length, 0, `${path.basename(file)} 不应误报 CHK-13 side-stripe-border：${JSON.stringify(hits)}`);
  }

  // 2. 反例拦截：圆角卡片 / 卡片面板提示框类 / Tailwind rounded + border-l-4 必报 CHK-13 side-stripe-border
  const badCases = [
    ['rounded-card.css', '.card { border-radius: 12px; border-left: 4px solid #22c55e; }'],
    ['rounded-box.css', '.summary-box { border-radius: 8px; border-left: 4px solid #22c55e; }'],
    ['panel.css', '.panel { border-left: 4px solid #22c55e; }'],
    ['alert.css', '.alert { border-left: 4px solid #ef4444; }'],
    ['callout.css', '.callout { border-left: 4px solid #f59e0b; }'],
    ['tw-rounded.html', '<!doctype html><html lang="zh-CN"><body><blockquote class="border-l-4 pl-4">合法引用</blockquote><div class="rounded-lg border-l-4 border-emerald-500 p-4">圆角卡片</div></body></html>'],
    ['tw-card.html', '<!doctype html><html lang="zh-CN"><body><div class="card border-l-4 border-emerald-500 p-4">卡片类</div></body></html>'],
    ['mixed-css.css', 'blockquote { border-left: 4px solid #3b82f6; }\n.card { border-radius: 12px; border-left: 4px solid #22c55e; }']
  ];

  for (const [name, content] of badCases) {
    const f = path.join(dir, name);
    await fs.writeFile(f, content, 'utf8');
    const res = runScript('checks.mjs', [f, '--rules', 'CHK-13', '--json']);
    assert.equal(res.code, 0, res.stderr);
    const hits = JSON.parse(res.stdout).findings.filter((x) => x.id === 'CHK-13' && x.rule === 'side-stripe-border');
    assert.ok(hits.length >= 1, `${name} 应触发 CHK-13 side-stripe-border：${res.stdout}`);
  }
});

test('v0.5 #3: Seam 3 — capture.mjs V-04 豁免闭合 dialog/hidden/display:none/template 内坏图，仍拦截可见坏图', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v05-v04-'));
  t.after(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  const hiddenOnlyHtml = path.join(dir, 'hidden-broken-imgs.html');
  await fs.writeFile(hiddenOnlyHtml, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
    body { margin: 0; padding: 24px; background: #F8FAFC; color: #0F172A; font: 16px/1.6 system-ui, sans-serif; }
  </style></head><body>
    <main>
      <h1>隐藏容器内图片豁免测试</h1>
      <p>可见正文内容确保首屏非空且对比度充足。</p>
      <dialog><img id="img-dialog" src="missing-dialog.png" width="40" height="40" alt="dialog"></dialog>
      <div hidden><img id="img-hidden" src="missing-hidden.png" width="40" height="40" alt="hidden"></div>
      <div style="display:none"><img id="img-none" src="missing-none.png" width="40" height="40" alt="none"></div>
      <div style="visibility:hidden"><img id="img-vis" src="missing-vis.png" width="40" height="40" alt="vis"></div>
      <template><img id="img-tpl" src="missing-tpl.png" width="40" height="40" alt="tpl"></template>
    </main>
  </body></html>`, 'utf8');

  // 无浏览器降级契约
  const deg = runScript('capture.mjs', [hiddenOnlyHtml, '--browser', 'none', '--json']);
  assert.equal(deg.code, 0, deg.stderr);
  assert.equal(JSON.parse(deg.stdout).status, 'degraded');

  const browser = await findBrowser();
  if (!browser) { t.skip('未安装本地 Chrome/Edge，跳过 Seam 3 渲染断言'); return; }

  // 1. 正例豁免：全部坏图位于闭合 dialog / [hidden] / display:none / visibility:hidden / template 中 -> 0 条 V-04
  const okRes = runScript('capture.mjs', [hiddenOnlyHtml, '--no-shots', '--viewports', '1280x800', '--wait', '100', '--json', '--strict']);
  assert.equal(okRes.code, 0, `仅隐藏坏图不应触发 --strict 失败：${okRes.stdout}\n${okRes.stderr}`);
  const okData = JSON.parse(okRes.stdout);
  const okV04 = okData.findings.filter((f) => f.id === 'V-04');
  assert.equal(okV04.length, 0, `隐藏容器内的坏图不应误报 V-04：${JSON.stringify(okV04)}`);

  // 2. 反例拦截：同页混入可见区坏图 -> 仅报可见坏图（error/certain），不报隐藏项
  const withVisibleHtml = path.join(dir, 'visible-broken-img.html');
  await fs.writeFile(withVisibleHtml, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
    body { margin: 0; padding: 24px; background: #F8FAFC; color: #0F172A; font: 16px/1.6 system-ui, sans-serif; }
  </style></head><body>
    <main>
      <h1>可见坏图拦截测试</h1>
      <p>可见正文内容确保首屏非空。</p>
      <dialog><img id="img-dialog" src="missing-dialog.png" width="40" height="40" alt="dialog"></dialog>
      <div hidden><img id="img-hidden" src="missing-hidden.png" width="40" height="40" alt="hidden"></div>
      <div style="display:none"><img id="img-none" src="missing-none.png" width="40" height="40" alt="none"></div>
      <template><img id="img-tpl" src="missing-tpl.png" width="40" height="40" alt="tpl"></template>
      <img id="img-visible" src="missing-visible.png" width="40" height="40" alt="visible broken">
    </main>
  </body></html>`, 'utf8');

  const badRes = runScript('capture.mjs', [withVisibleHtml, '--no-shots', '--viewports', '1280x800', '--wait', '100', '--json', '--strict']);
  assert.equal(badRes.code, 1, `可见坏图在 --strict 下应退出码 1：${badRes.stdout}`);
  const badData = JSON.parse(badRes.stdout);
  const badV04 = badData.findings.filter((f) => f.id === 'V-04' && f.rule === 'broken-media');
  assert.equal(badV04.length, 1, `应仅报告 1 条可见坏图 V-04，实际：${JSON.stringify(badV04)}`);
  assert.equal(badV04[0].severity, 'error');
  assert.equal(badV04[0].confidence, 'certain');
  assert.match(badV04[0].evidence.detail, /missing-visible\.png/);
  assert.equal(badV04[0].evidence.selector, 'img#img-visible');
});

// ---------------- v0.5 #4：静态层 Hover/Focus 布局抖动提醒（CHK-15） ----------------

test('v0.5 #4: Seam 1 — CHK-15 静态检出 :hover/:focus/:focus-visible 占位属性抖动（warning/heuristic）', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v05-chk15-pos-'));
  t.after(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  const positiveCases = [
    ['hover-border.css', '.btn { color: #111; }\n.btn:hover { border: 2px solid #111; }'],
    ['hover-border-1px.css', '.tag { padding: 4px 8px; }\n.tag:hover { border: 1px solid #2563eb; }'],
    ['hover-border-mismatch.css', '.btn { border: 1px solid transparent; }\n.btn:hover { border: 2px solid #2563eb; }'],
    ['hover-padding.css', '.item:hover { padding: 10px 16px; }'],
    ['focus-margin.css', '.field:focus { margin-top: 4px; }'],
    ['focus-visible-padding.css', '.tab:focus-visible { padding-left: 12px; }'],
    ['nav-font-weight.css', '.nav-link { font-weight: 400; }\n.nav-link:hover { font-weight: 700; }'],
    ['hover-border-width.css', '.pill:hover { border-width: 2px; }'],
    ['hover-width.css', '.chip:hover { width: 120px; }'],
    ['html-style.html', '<!doctype html><html lang="zh-CN"><head><style>.cta:hover { border: 2px solid #111; }</style></head><body><button class="cta">Go</button></body></html>']
  ];

  for (const [name, content] of positiveCases) {
    const filePath = path.join(dir, name);
    await fs.writeFile(filePath, content, 'utf8');
    const res = runScript('checks.mjs', [filePath, '--rules', 'CHK-15', '--json']);
    assert.equal(res.code, 0, `${name}: ${res.stderr}`);
    const out = JSON.parse(res.stdout);
    const hits = out.findings.filter((f) => f.id === 'CHK-15');
    assert.ok(hits.length >= 1, `${name} 应触发 CHK-15，实际：${res.stdout}`);
    assert.equal(hits[0].rule, 'hover-layout-shift', `${name} rule 应为 hover-layout-shift`);
    assert.equal(hits[0].severity, 'warning', `${name} severity 应为 warning`);
    assert.equal(hits[0].confidence, 'heuristic', `${name} confidence 应为 heuristic`);
    assert.equal(hits[0].tier, 'reflex', `${name} tier 应为 reflex`);
    assert.ok(hits[0].evidence.line >= 1, `${name} 应给出有效行号`);
  }
});

test('v0.5 #4: Seam 1 — CHK-15 零误报豁免（预留同宽透明边框、border-color、安全视觉状态与无边框 border:none/0）', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v05-chk15-neg-'));
  t.after(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  const safeCss = path.join(dir, 'safe-hover.css');
  await fs.writeFile(safeCss, [
    '.btn { border: 2px solid transparent; padding: 8px 16px; }',
    '.btn:hover { border: 2px solid #2563eb; }',
    '.btn-color { border: 2px solid transparent; }',
    '.btn-color:hover { border-color: #2563eb; }',
    '.btn-same-border { border: 1px solid #cbd5e1; }',
    '.btn-same-border:hover { border: 1px solid #2563eb; }',
    '.btn-bottom { border-bottom: 2px solid transparent; }',
    '.btn-bottom:hover { border-bottom: 2px solid #111; }',
    '.visual-only:hover {',
    '  color: #fff;',
    '  background: #111;',
    '  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);',
    '  outline: 2px solid #2563eb;',
    '  transform: translateY(-1px);',
    '}',
    '.ghost { color: #334155; }',
    '.ghost:hover { border: none; }',
    '.ghost-zero:focus { border-width: 0; }',
    '.fixed-btn { width: 140px; text-align: center; }',
    '.fixed-btn:hover { font-weight: 700; }'
  ].join('\n'), 'utf8');

  const scriptOnlyHtml = path.join(dir, 'script-only.html');
  await fs.writeFile(scriptOnlyHtml, [
    '<!doctype html><html lang="zh-CN"><head><style>',
    '.btn:hover { background: #111; color: #fff; }',
    '</style></head><body><script>',
    'const sample = ".btn:hover { border: 2px solid #111; padding: 12px; }";',
    '</script></body></html>'
  ].join('\n'), 'utf8');

  for (const filePath of [safeCss, scriptOnlyHtml]) {
    const res = runScript('checks.mjs', [filePath, '--rules', 'CHK-15', '--json']);
    assert.equal(res.code, 0, `${path.basename(filePath)}: ${res.stderr}`);
    const hits = JSON.parse(res.stdout).findings.filter((f) => f.id === 'CHK-15');
    assert.equal(hits.length, 0, `${path.basename(filePath)} 不应误报 CHK-15：${JSON.stringify(hits)}`);
  }
});

test('v0.5 #4: Seam 1 — CHK-15 协议集成（--rules 过滤、--format sarif 与 rules.json 豁免）', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v05-chk15-proto-'));
  t.after(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  const target = path.join(dir, 'nav.css');
  await fs.writeFile(target, [
    '.nav-link { color: #111; padding: 7px; }',
    '.nav-link:hover { border: 2px solid #111; font-weight: 700; }'
  ].join('\n'), 'utf8');

  // 1. --rules CHK-15 仅输出 CHK-15（排除 CHK-02/CHK-03 等其他规则）
  const onlyRes = runScript('checks.mjs', [target, '--rules', 'CHK-15', '--json']);
  assert.equal(onlyRes.code, 0, onlyRes.stderr);
  const onlyData = JSON.parse(onlyRes.stdout);
  assert.ok(onlyData.findings.length >= 1, '应输出 CHK-15 发现');
  assert.ok(onlyData.findings.every((f) => f.id === 'CHK-15'), `仅应包含 CHK-15，实际：${JSON.stringify(onlyData.findings)}`);

  // 2. --format sarif 正常输出 CHK-15 rule 与 result
  const sarifRes = runScript('checks.mjs', [target, '--rules', 'CHK-15', '--format', 'sarif']);
  assert.equal(sarifRes.code, 0, sarifRes.stderr);
  const sarif = JSON.parse(sarifRes.stdout);
  assert.equal(sarif.version, '2.1.0');
  const run = sarif.runs[0];
  const ruleEntry = run.tool.driver.rules.find((r) => r.id === 'CHK-15');
  assert.ok(ruleEntry, `SARIF rules 应包含 CHK-15：${JSON.stringify(run.tool.driver.rules)}`);
  assert.equal(ruleEntry.name, 'hover-layout-shift');
  const resultEntry = run.results.find((r) => r.ruleId === 'CHK-15');
  assert.ok(resultEntry, `SARIF results 应包含 CHK-15：${JSON.stringify(run.results)}`);
  assert.equal(resultEntry.level, 'warning');
  assert.equal(resultEntry.properties.confidence, 'heuristic');
  assert.equal(resultEntry.properties.rule, 'hover-layout-shift');

  // 3. rules.json 豁免：有效理由（>=12 有效字符）降为 info；短理由保持 warning
  const validRules = path.join(dir, 'rules-valid.json');
  await fs.writeFile(validRules, JSON.stringify({
    'CHK-15': {
      files: ['**/nav.css'],
      reason: '该组件外层为固定尺寸容器且经过人工确认不会导致邻近元素位移',
      evidence: '视觉验收确认单行独立卡片无兄弟位移'
    }
  }), 'utf8');
  const ignRes = runScript('checks.mjs', [target, '--rules', 'CHK-15', '--config', validRules, '--json']);
  assert.equal(ignRes.code, 0, ignRes.stderr);
  const ignHits = JSON.parse(ignRes.stdout).findings.filter((f) => f.id === 'CHK-15');
  assert.ok(ignHits.length >= 1);
  assert.equal(ignHits[0].severity, 'info', `有效 rules.json 豁免应降为 info：${JSON.stringify(ignHits[0])}`);
  assert.match(ignHits[0].evidence.detail, /已豁免/);

  const shortRules = path.join(dir, 'rules-short.json');
  await fs.writeFile(shortRules, JSON.stringify({
    'CHK-15': {
      files: ['**/nav.css'],
      reason: '不需要管'
    }
  }), 'utf8');
  const shortRes = runScript('checks.mjs', [target, '--rules', 'CHK-15', '--config', shortRules, '--json']);
  assert.equal(shortRes.code, 0, shortRes.stderr);
  const shortHits = JSON.parse(shortRes.stdout).findings.filter((f) => f.id === 'CHK-15');
  assert.ok(shortHits.length >= 1);
  assert.equal(shortHits[0].severity, 'warning', '理由不足 12 有效字符时豁免无效，应保持 warning');
  assert.match(shortHits[0].evidence.detail, /豁免无效/);
});
