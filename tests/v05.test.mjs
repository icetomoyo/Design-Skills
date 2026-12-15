// Vismith v0.5.0 integration tests. Run: node --test --test-timeout=60000 tests/v05.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findBrowser } from '../vismith/scripts/capture.mjs';
import {
  EXPORT_FORMATS,
  exportContractCss,
  exportContractDtcg,
  formatContractDtcg
} from '../vismith/scripts/lib/css-export.mjs';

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

  // uu-forms-efficiency.md scope_note 双向互指 uu-forms-errors 且远小于 3072 B
  const effPath = path.join(KNOWLEDGE, 'uu-forms-efficiency.md');
  const effStat = await fs.stat(effPath);
  const eff = await fs.readFile(effPath, 'utf8');
  assert.ok(effStat.size > 0 && effStat.size <= 3072, `uu-forms-efficiency.md 超出 3072 B：${effStat.size}`);
  assert.match(eff, /^scope_note:.*uu-forms-errors/m, 'uu-forms-efficiency.md scope_note 应回指 uu-forms-errors');

  // 根目录 NOTICE 补齐 v0.5.0 上游机制参考与基准 commit
  const notice = await fs.readFile(path.join(ROOT, 'NOTICE'), 'utf8');
  for (const kw of ['fb9c4bb', '896748a', '8b1c526', 'hover-layout-shift', 'side-tab', '<dialog>', '<template>']) {
    assert.ok(notice.includes(kw), `NOTICE 缺少 v0.5.0 上游机制参考关键字：${kw}`);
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

// ---------------- v0.5 #5：渲染层 CDP 真实 Hover 布局抖动探针（V-12） ----------------

test('v0.5 #5: Seam 3 — capture.mjs V-12 捕获 border/padding/font-weight 真实悬停布局抖动，支持 --strict 与 rules.json 豁免', async (t) => {
  // --help 应包含 V-12 说明
  const helpRes = runScript('capture.mjs', ['--help']);
  assert.equal(helpRes.code, 0, helpRes.stderr);
  assert.match(helpRes.stdout, /V-12\s+hover-layout-shift/, 'capture.mjs --help 应列出 V-12 hover-layout-shift');

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v05-v12-pos-'));
  t.after(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  const shiftHtml = path.join(dir, 'hover-shift.html');
  await fs.writeFile(shiftHtml, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
    body { margin: 0; padding: 32px; background: #FFFFFF; color: #0F172A; font: 16px/1.5 system-ui, sans-serif; }
    .row { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
    .btn {
      padding: 8px 16px; background: #0F172A; color: #FFFFFF; border: none; border-radius: 6px;
      cursor: pointer; font-size: 14px; font-weight: 400;
    }
    .btn:focus-visible, .nav-item:focus-visible { outline: 2px solid #1D4ED8; outline-offset: 2px; }
    .shift-border:hover { border: 3px solid #1D4ED8; }
    .shift-padding:hover { padding: 12px 24px; }
    .nav-item {
      display: inline-block; padding: 6px 10px; color: #1D4ED8; text-decoration: none;
      font-size: 15px; font-weight: 400;
    }
    .shift-weight:hover { font-weight: 700; }
  </style></head><body>
    <h1>V-12 Hover 布局抖动正例测试</h1>
    <div class="row">
      <button class="btn shift-border" type="button">悬停加粗边框</button>
      <button class="btn sib-after-border" type="button">邻近按钮 A</button>
    </div>
    <div class="row">
      <button class="btn shift-padding" type="button">悬停增大内边距</button>
      <button class="btn sib-after-padding" type="button">邻近按钮 B</button>
    </div>
    <nav class="row" aria-label="主导航">
      <a class="nav-item shift-weight" href="#overview">Documentation Overview</a>
      <a class="nav-item sib-after-weight" href="#pricing">Pricing</a>
    </nav>
  </body></html>`, 'utf8');

  // 无浏览器降级契约
  const deg = runScript('capture.mjs', [shiftHtml, '--browser', 'none', '--json', '--strict']);
  assert.equal(deg.code, 0, deg.stderr);
  assert.equal(JSON.parse(deg.stdout).status, 'degraded');

  const browser = await findBrowser();
  if (!browser) { t.skip('未安装本地 Chrome/Edge，跳过 Seam 3 渲染断言'); return; }

  // 1. 桌面视口非 strict：退出码 0，稳定检出 border / padding / font-weight 三类悬停抖动
  const res = runScript('capture.mjs', [shiftHtml, '--no-shots', '--viewports', '1280x800', '--wait', '100', '--json']);
  assert.equal(res.code, 0, res.stderr);
  const data = JSON.parse(res.stdout);
  const v12 = data.findings.filter((f) => f.id === 'V-12');
  const summary = v12.map((f) => `${f.severity}/${f.confidence}/${f.tier}:${f.rule}:${f.evidence.selector}:${f.evidence.detail}`).join(' | ');

  assert.ok(v12.length >= 3, `应至少检出 3 条 V-12 悬停布局抖动，实际：${summary}`);
  for (const f of v12) {
    assert.equal(f.rule, 'hover-layout-shift');
    assert.equal(f.severity, 'warning');
    assert.equal(f.confidence, 'certain');
    assert.equal(f.tier, 'reflex');
    assert.equal(f.evidence.viewport, '1280x800');
    assert.ok(f.evidence.selector.length > 0, `应包含触发选择器：${JSON.stringify(f)}`);
    assert.match(f.evidence.detail, /\d+(?:\.\d+)?px/, `应包含位移像素数值：${f.evidence.detail}`);
  }
  assert.ok(v12.some((f) => /shift-border/.test(f.evidence.selector)), `应检出 border-width 悬停抖动：${summary}`);
  assert.ok(v12.some((f) => /shift-padding/.test(f.evidence.selector)), `应检出 padding 悬停抖动：${summary}`);
  assert.ok(v12.some((f) => /shift-weight/.test(f.evidence.selector)), `应检出 font-weight 悬停抖动：${summary}`);

  // 2. --strict 模式：V-12 确定性 warning 触发退出码 1
  const strictRes = runScript('capture.mjs', [shiftHtml, '--no-shots', '--viewports', '1280x800', '--wait', '100', '--json', '--strict']);
  assert.equal(strictRes.code, 1, `存在未豁免 V-12 时 --strict 应返回退出码 1：${strictRes.stdout}`);

  // 3. rules.json 豁免：有效理由降为 info 且 --strict 放行退出码 0
  const rulesPath = path.join(dir, 'rules.json');
  await fs.writeFile(rulesPath, JSON.stringify({
    'V-12': {
      files: ['**/hover-shift.html'],
      reason: '该演示页交互控件位于独立隔离区，已人工复核并允许悬停尺寸变化',
      evidence: 'v05-hover-review'
    }
  }, null, 2), 'utf8');

  const ignRes = runScript('capture.mjs', [shiftHtml, '--no-shots', '--viewports', '1280x800', '--wait', '100', '--config', rulesPath, '--json', '--strict']);
  assert.equal(ignRes.code, 0, `V-12 经 rules.json 豁免后 --strict 应返回退出码 0：${ignRes.stdout}\n${ignRes.stderr}`);
  const ignV12 = JSON.parse(ignRes.stdout).findings.filter((f) => f.id === 'V-12');
  assert.ok(ignV12.length >= 3, '豁免后应保留 info 留痕记录');
  assert.ok(
    ignV12.every((f) => f.severity === 'info' && /已豁免/.test(f.evidence.detail)),
    `rules.json 应将 V-12 降为 info 并附理由：${JSON.stringify(ignV12)}`
  );

  // 4. 移动端窄屏（< 640px）跳过 V-12
  const mobRes = runScript('capture.mjs', [shiftHtml, '--no-shots', '--viewports', '390x844', '--wait', '100', '--json']);
  assert.equal(mobRes.code, 0, mobRes.stderr);
  const mobV12 = JSON.parse(mobRes.stdout).findings.filter((f) => f.id === 'V-12');
  assert.equal(mobV12.length, 0, `移动端 390x844 应跳过 V-12，实际：${JSON.stringify(mobV12)}`);
});

test('v0.5 #5: Seam 3 — capture.mjs V-12 零误报（安全视觉样式、transform 位移/缩放、预留透明边框与隐藏元素）', async (t) => {
  const browser = await findBrowser();
  if (!browser) { t.skip('未安装本地 Chrome/Edge，跳过 Seam 3 渲染断言'); return; }

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v05-v12-neg-'));
  t.after(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  const safeHtml = path.join(dir, 'hover-safe.html');
  await fs.writeFile(safeHtml, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
    body { margin: 0; padding: 32px; background: #FFFFFF; color: #0F172A; font: 16px/1.5 system-ui, sans-serif; }
    .row { display: flex; align-items: center; gap: 14px; margin-bottom: 16px; }
    .btn {
      padding: 10px 18px; background: #0F172A; color: #FFFFFF; border: 2px solid transparent;
      border-radius: 8px; cursor: pointer; font-size: 14px; font-weight: 500;
    }
    .btn:focus-visible { outline: 2px solid #1D4ED8; outline-offset: 2px; }
    .safe-bg:hover { background: #1E40AF; color: #F8FAFC; }
    .safe-shadow:hover { box-shadow: 0 6px 16px rgba(15, 23, 42, 0.25); outline: 2px solid #1D4ED8; outline-offset: 2px; }
    .safe-transform:hover { transform: translateY(-2px); }
    .safe-scale:hover { transform: scale(1.05); }
    .safe-border:hover { border-color: #1D4ED8; }
    .hidden-shift:hover { border: 4px solid #DC2626; padding: 20px; }
  </style></head><body>
    <h1>V-12 Hover 安全样式零误报测试</h1>
    <div class="row">
      <button class="btn safe-bg" type="button">改背景与文字色</button>
      <button class="btn safe-shadow" type="button">改阴影与轮廓</button>
      <button class="btn safe-transform" type="button">transform 上移</button>
      <button class="btn safe-scale" type="button">transform 缩放</button>
      <button class="btn safe-border" type="button">预留透明边框变色</button>
    </div>
    <div style="display:none"><button class="btn hidden-shift" type="button">display none 隐藏按钮</button></div>
    <div hidden><button class="btn hidden-shift" type="button">hidden 属性隐藏按钮</button></div>
    <dialog><button class="btn hidden-shift" type="button">闭合 dialog 内隐藏按钮</button></dialog>
  </body></html>`, 'utf8');

  const res = runScript('capture.mjs', [safeHtml, '--no-shots', '--viewports', '1280x800', '--wait', '100', '--json', '--strict']);
  assert.equal(res.code, 0, `安全悬停页面 --strict 应退出码 0：${res.stdout}\n${res.stderr}`);
  const data = JSON.parse(res.stdout);
  const v12 = data.findings.filter((f) => f.id === 'V-12');
  assert.equal(v12.length, 0, `安全悬停样式与隐藏按钮不应误报 V-12：${JSON.stringify(v12)}`);
  const v10 = data.findings.filter((f) => f.id === 'V-10');
  assert.equal(v10.length, 0, `V-12 悬停探针不应干扰后续 V-10 焦点探针：${JSON.stringify(v10)}`);
});

test('v0.5 #5: Seam 3 — capture.mjs V-12 对 SVG <a href> / [role="button"] 悬停永不产生 NaN，能检出兄弟位移且安全悬停零误报', async (t) => {
  const browser = await findBrowser();
  if (!browser) { t.skip('未安装本地 Chrome/Edge，跳过 Seam 3 渲染断言'); return; }

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v05-v12-svg-'));
  t.after(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  // 1. 反例：SVG [role="button"]（悬停同时改 transform 与 margin-right，测试 offsetWidth=undefined 不会算出 NaN 吞掉 sibShift）
  //    以及 <svg><a href>（悬停触发父 SVG 外边距变化推动兄弟元素）
  const svgShiftHtml = path.join(dir, 'svg-hover-shift.html');
  await fs.writeFile(svgShiftHtml, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
    body { margin: 0; padding: 32px; background: #FFFFFF; color: #0F172A; font: 16px/1.5 system-ui, sans-serif; }
    .row { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
    .btn {
      padding: 8px 16px; background: #0F172A; color: #FFFFFF; border: none; border-radius: 6px;
      cursor: pointer; font-size: 14px;
    }
    .btn:focus-visible, .svg-btn:focus-visible, .svg-link:focus-visible { outline: 2px solid #1D4ED8; outline-offset: 2px; }
    .svg-btn { display: block; cursor: pointer; }
    .svg-btn:hover { transform: translateY(-1px); margin-right: 16px; }
    .svg-link-host { display: block; }
    .svg-link-host:has(.svg-link:hover) { margin-right: 16px; }
    .svg-link { cursor: pointer; }
  </style></head><body>
    <h1>V-12 SVG 悬停位移回归测试</h1>
    <div class="row">
      <svg class="svg-btn" role="button" tabindex="0" aria-label="SVG 图标按钮" width="44" height="44" viewBox="0 0 44 44">
        <rect x="2" y="2" width="40" height="40" rx="8" fill="#0F172A"></rect>
      </svg>
      <button class="btn sib-after-svg-btn" type="button">SVG 按钮右侧兄弟</button>
    </div>
    <div class="row">
      <svg class="svg-link-host" width="44" height="44" viewBox="0 0 44 44">
        <a class="svg-link" href="#svg-doc" aria-label="SVG 链接">
          <rect x="2" y="2" width="40" height="40" rx="8" fill="#1D4ED8"></rect>
        </a>
      </svg>
      <button class="btn sib-after-svg-link" type="button">SVG 链接右侧兄弟</button>
    </div>
  </body></html>`, 'utf8');

  const shiftRes = runScript('capture.mjs', [svgShiftHtml, '--no-shots', '--viewports', '1280x800', '--wait', '100', '--json']);
  assert.equal(shiftRes.code, 0, shiftRes.stderr);
  const shiftData = JSON.parse(shiftRes.stdout);
  const shiftV12 = shiftData.findings.filter((f) => f.id === 'V-12');
  const summary = shiftV12.map((f) => `${f.evidence.selector}:${f.evidence.detail}`).join(' | ');

  assert.ok(shiftV12.length >= 2, `应检出 SVG [role="button"] 与 SVG <a href> 的 V-12 兄弟位移，实际：${summary}`);
  for (const f of shiftV12) {
    assert.equal(f.rule, 'hover-layout-shift');
    assert.equal(f.severity, 'warning');
    assert.equal(f.confidence, 'certain');
    assert.doesNotMatch(f.evidence.detail, /NaN/i, `V-12 detail 不得出现 NaN：${f.evidence.detail}`);
    assert.match(f.evidence.detail, /\d+(?:\.\d+)?px/, `应包含有效像素位移：${f.evidence.detail}`);
  }
  assert.ok(shiftV12.some((f) => /svg-btn/.test(f.evidence.selector)), `应检出 SVG [role="button"] 悬停兄弟位移：${summary}`);
  assert.ok(shiftV12.some((f) => /svg-link/.test(f.evidence.selector)), `应检出 SVG <a href> 悬停兄弟位移：${summary}`);

  // 2. 正例：安全 SVG 悬停（纯 transform/fill/opacity）零 V-12 误报且无 NaN
  const svgSafeHtml = path.join(dir, 'svg-hover-safe.html');
  await fs.writeFile(svgSafeHtml, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
    body { margin: 0; padding: 32px; background: #FFFFFF; color: #0F172A; font: 16px/1.5 system-ui, sans-serif; }
    .row { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
    .btn {
      padding: 8px 16px; background: #0F172A; color: #FFFFFF; border: none; border-radius: 6px;
      cursor: pointer; font-size: 14px;
    }
    .btn:focus-visible, .svg-safe-btn:focus-visible, .svg-safe-link:focus-visible { outline: 2px solid #1D4ED8; outline-offset: 2px; }
    .svg-safe-btn { display: block; cursor: pointer; }
    .svg-safe-btn:hover { transform: scale(1.06); opacity: 0.85; }
    .svg-safe-link { cursor: pointer; }
    .svg-safe-link:hover rect { fill: #1E40AF; }
  </style></head><body>
    <h1>V-12 SVG 安全悬停测试</h1>
    <div class="row">
      <svg class="svg-safe-btn" role="button" tabindex="0" aria-label="安全 SVG 按钮" width="44" height="44" viewBox="0 0 44 44">
        <rect x="2" y="2" width="40" height="40" rx="8" fill="#0F172A"></rect>
      </svg>
      <button class="btn" type="button">右侧兄弟 A</button>
    </div>
    <div class="row">
      <svg width="44" height="44" viewBox="0 0 44 44">
        <a class="svg-safe-link" href="#safe-svg" aria-label="安全 SVG 链接">
          <rect x="2" y="2" width="40" height="40" rx="8" fill="#1D4ED8"></rect>
        </a>
      </svg>
      <button class="btn" type="button">右侧兄弟 B</button>
    </div>
  </body></html>`, 'utf8');

  const safeRes = runScript('capture.mjs', [svgSafeHtml, '--no-shots', '--viewports', '1280x800', '--wait', '100', '--json', '--strict']);
  assert.equal(safeRes.code, 0, `安全 SVG 悬停页面 --strict 应退出码 0：${safeRes.stdout}\n${safeRes.stderr}`);
  const safeData = JSON.parse(safeRes.stdout);
  const safeV12 = safeData.findings.filter((f) => f.id === 'V-12');
  assert.equal(safeV12.length, 0, `安全 SVG 悬停不应误报 V-12：${JSON.stringify(safeV12)}`);
});

// ---------------- v0.5 #6：W3C DTCG 设计令牌导出 ----------------

test('v0.5 #6: Seam 2 — exportContractDtcg / formatContractDtcg 完整映射颜色/字体/尺寸/阴影与表面材质', async () => {
  const surfacesRaw = JSON.parse(await fs.readFile(path.join(SKILL, 'assets', 'surfaces.json'), 'utf8'));
  const tactileSurface = surfacesRaw.surfaces.find((s) => s.id === 'tactile-hardware');
  assert.ok(tactileSurface, 'surfaces.json 应包含 tactile-hardware');

  const contract = {
    version: 1,
    meta: { product_type: 'data-intensive', audience: 'engineers', scenarios: [] },
    style: { direction: 'precision dark hardware', surface: 'tactile-hardware', do_not: [] },
    tokens: {
      colors: {
        primary: '#F59E0B',
        accent: '#38BDF8',
        surface: '#1C1F1D',
        surface_page: '#121413',
        text_on_primary: '#111111',
        success: '#22C55E',
        warning: '#EAB308',
        danger: '#EF4444',
        neutrals: ['#F8FAFC', '#CBD5E1', '#94A3B8'],
        chart_series: ['#F59E0B', '#38BDF8'],
        status: { ok: '#15803D', warn: '#B45309' }
      },
      typography: {
        display: '"Space Grotesk", "PingFang SC", sans-serif',
        body: 'Inter, "Microsoft YaHei", sans-serif',
        mono: '"Cascadia Mono", Consolas, monospace',
        scale: [12, 14, 16, 20, 28]
      },
      spacing: { base: 4, scale: [4, 8, 12, 16, 24] },
      radius: { sm: 4, md: 6, lg: 10 },
      shadow: { card: '0 8px 20px rgba(24,24,20,0.14)' }
    },
    a11y: { min_contrast_normal_text: 4.5, focus_visible: 'required', keyboard: 'required' },
    precedence: ['invariants', 'a11y_hard', 'project_constraints', 'tokens', 'style_preferences'],
    provenance: { note: 'init with palette obsidian-instrument + surface tactile-hardware' }
  };

  assert.ok(EXPORT_FORMATS.includes('dtcg'), 'EXPORT_FORMATS 应包含 dtcg');

  const doc = exportContractDtcg(contract, { surface: tactileSurface });

  // 顶层元数据
  assert.equal(doc.$schema, 'https://design-tokens.org/schema.json');
  assert.equal(typeof doc.$description, 'string');
  assert.ok(doc.$description.includes('data-intensive'), `$description 应包含产品类别：${doc.$description}`);
  assert.ok(doc.$description.includes('tactile-hardware'), `$description 应包含表面材质：${doc.$description}`);
  assert.ok(doc.$description.includes('obsidian-instrument'), `$description 应包含色板信息：${doc.$description}`);

  // color 分组：每项具备 $type: "color" 与有效 $value
  assert.ok(doc.color && typeof doc.color === 'object');
  const colorKeys = Object.keys(doc.color);
  assert.ok(colorKeys.length >= 13, `color 应映射全部颜色令牌，实际：${colorKeys.join(', ')}`);
  for (const [k, tok] of Object.entries(doc.color)) {
    assert.equal(tok.$type, 'color', `color.${k}.$type 应为 color`);
    assert.ok(typeof tok.$value === 'string' && tok.$value.trim().length > 0, `color.${k}.$value 应为非空字符串`);
  }
  assert.equal(doc.color.primary.$value, '#F59E0B');
  assert.equal(doc.color['surface-page'].$value, '#121413');
  assert.equal(doc.color['text-on-primary'].$value, '#111111');
  assert.equal(doc.color['neutral-1'].$value, '#F8FAFC');
  assert.equal(doc.color['chart-1'].$value, '#F59E0B');
  assert.equal(doc.color['status-ok'].$value, '#15803D');
  assert.equal(doc.color['status-warn'].$value, '#B45309');

  // typography 分组：fontFamily & fontSize
  assert.ok(doc.typography && doc.typography.fontFamily && doc.typography.fontSize);
  assert.equal(doc.typography.fontFamily.display.$type, 'fontFamily');
  assert.equal(doc.typography.fontFamily.display.$value, contract.tokens.typography.display);
  assert.equal(doc.typography.fontFamily.body.$type, 'fontFamily');
  assert.equal(doc.typography.fontFamily.body.$value, contract.tokens.typography.body);
  assert.equal(doc.typography.fontFamily.mono.$type, 'fontFamily');
  assert.equal(doc.typography.fontFamily.mono.$value, contract.tokens.typography.mono);

  const fontSizes = Object.entries(doc.typography.fontSize);
  assert.equal(fontSizes.length, 5);
  for (const [k, tok] of fontSizes) {
    assert.equal(tok.$type, 'dimension', `typography.fontSize.${k}.$type 应为 dimension`);
    assert.match(tok.$value, /^\d+(?:\.\d+)?px$/, `typography.fontSize.${k}.$value 应带 px 单位`);
  }
  assert.equal(doc.typography.fontSize['scale-1'].$value, '12px');
  assert.equal(doc.typography.fontSize['scale-5'].$value, '28px');

  // dimension 分组：spacing & radius
  assert.ok(doc.dimension && doc.dimension.spacing && doc.dimension.radius);
  assert.equal(doc.dimension.spacing.base.$type, 'dimension');
  assert.equal(doc.dimension.spacing.base.$value, '4px');
  assert.equal(doc.dimension.spacing['1'].$value, '4px');
  assert.equal(doc.dimension.spacing['4'].$value, '16px');
  assert.equal(doc.dimension.spacing['6'].$value, '24px');
  for (const [k, tok] of Object.entries(doc.dimension.spacing)) {
    assert.equal(tok.$type, 'dimension', `dimension.spacing.${k}.$type 应为 dimension`);
    assert.match(tok.$value, /^\d+(?:\.\d+)?px$/);
  }

  assert.equal(doc.dimension.radius.sm.$type, 'dimension');
  assert.equal(doc.dimension.radius.sm.$value, '4px');
  assert.equal(doc.dimension.radius.md.$value, '6px');
  assert.equal(doc.dimension.radius.lg.$value, '10px');
  for (const [k, tok] of Object.entries(doc.dimension.radius)) {
    assert.equal(tok.$type, 'dimension', `dimension.radius.${k}.$type 应为 dimension`);
    assert.match(tok.$value, /^\d+(?:\.\d+)?px$/);
  }

  // shadow 分组：映射 tokens.shadow 与 surface.css_tokens 阴影项
  assert.ok(doc.shadow && typeof doc.shadow === 'object');
  assert.equal(doc.shadow.card.$type, 'shadow');
  assert.equal(doc.shadow.card.$value, '0 8px 20px rgba(24,24,20,0.14)');
  assert.ok(doc.shadow['surface-shadow'], '应映射 surface.css_tokens 中的 --surface-shadow');
  assert.equal(doc.shadow['surface-shadow'].$type, 'shadow');
  assert.ok(doc.shadow['surface-oled-well'], '应映射 tactile-hardware 的内凹屏阴影 --surface-oled-well');
  for (const [k, tok] of Object.entries(doc.shadow)) {
    assert.equal(tok.$type, 'shadow', `shadow.${k}.$type 应为 shadow`);
    assert.ok(typeof tok.$value === 'string' && tok.$value.trim().length > 0, `shadow.${k}.$value 应非空`);
  }

  // formatContractDtcg 与 exportContractCss(format='dtcg') 等价且为合法 JSON
  const formatted = formatContractDtcg(contract, { surface: tactileSurface });
  assert.deepEqual(JSON.parse(formatted), doc);
  const viaCssExport = exportContractCss(contract, { format: 'dtcg', surface: tactileSurface });
  assert.equal(viaCssExport, formatted);
});

test('v0.5 #6: Seam 2 — exportContractDtcg 边界输入鲁棒性（缺 mono、缺 surface、零圆角、深色 shadow: none、非法入参）', async () => {
  const surfacesRaw = JSON.parse(await fs.readFile(path.join(SKILL, 'assets', 'surfaces.json'), 'utf8'));
  const cleanSurface = surfacesRaw.surfaces.find((s) => s.id === 'clean-layered');

  // 1. 缺 mono、display 为空、缺 surface、含 0px 圆角与嵌套对象 neutrals
  const minimalContract = {
    version: 1,
    meta: { product_type: 'saas-dashboard' },
    style: { direction: '' },
    tokens: {
      colors: {
        primary: '#2563EB',
        surface: '#FFFFFF',
        neutrals: { 900: '#0F172A', 500: '#64748B' }
      },
      typography: {
        display: '',
        body: 'Inter, system-ui, sans-serif',
        scale: [14, 16]
      },
      spacing: { base: 4, scale: [4, 8] },
      radius: { sm: 0, md: 4 },
      shadow: 'none'
    }
  };

  const minDoc = exportContractDtcg(minimalContract);
  assert.equal(minDoc.$schema, 'https://design-tokens.org/schema.json');
  assert.equal(minDoc.color['neutrals-900'].$value, '#0F172A');
  assert.equal(minDoc.typography.fontFamily.display.$value, 'Inter, system-ui, sans-serif');
  assert.equal(minDoc.typography.fontFamily.body.$value, 'Inter, system-ui, sans-serif');
  assert.equal(minDoc.typography.fontFamily.mono, undefined, '缺 mono 时应省略 typography.fontFamily.mono');
  assert.equal(minDoc.dimension.radius.sm.$value, '0px');
  assert.equal(minDoc.shadow.default.$type, 'shadow');
  assert.equal(minDoc.shadow.default.$value, 'none');
  assert.doesNotThrow(() => JSON.parse(formatContractDtcg(minimalContract)));

  // 2. 深色 clean-layered + shadow.card = "none" 保留零阴影决策
  const darkCleanContract = {
    version: 1,
    meta: { product_type: 'admin-console' },
    style: { direction: 'dark console', surface: 'clean-layered' },
    tokens: {
      colors: { surface_page: '#0B0F19', surface: '#111827', primary: '#3B82F6' },
      typography: { body: 'Inter, sans-serif', scale: [14, 16] },
      spacing: { base: 4, scale: [4, 8] },
      radius: { sm: 6, md: 8 },
      shadow: { card: 'none' }
    }
  };
  const darkDoc = exportContractDtcg(darkCleanContract, { surface: cleanSurface });
  assert.ok(darkDoc.$description.includes('dark'), `暗底应标注 dark 模式：${darkDoc.$description}`);
  assert.equal(darkDoc.shadow.card.$value, 'none');
  assert.equal(darkDoc.shadow['surface-shadow'].$value, 'none');
  assert.equal(darkDoc.shadow['surface-shadow-hover'].$value, 'none');

  // 3. 空 tokens 不崩溃
  const bareDoc = exportContractDtcg({ version: 1 });
  assert.equal(bareDoc.$schema, 'https://design-tokens.org/schema.json');
  assert.doesNotThrow(() => JSON.parse(formatContractDtcg({ version: 1 })));

  // 4. 非对象入参抛出异常
  assert.throws(() => exportContractDtcg(null), /object/i);
  assert.throws(() => exportContractDtcg([]), /object/i);
});

test('v0.5 #6: Seam 1 — contract.mjs export-tokens 主命令与 export-css --format dtcg 兼容别名输出等价 DTCG JSON 并支持 --out', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v05-dtcg-cli-'));
  t.after(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  // 1. 无参 USAGE 文本应包含 export-tokens 与 dtcg
  const helpRes = runScript('contract.mjs', []);
  assert.equal(helpRes.code, 0, helpRes.stderr);
  assert.match(helpRes.stdout, /export-tokens\s+<contract\.json>/, 'USAGE 应列出 export-tokens 命令');
  assert.match(helpRes.stdout, /export-css[\s\S]*dtcg/, 'USAGE 应列出 export-css 支持 dtcg');

  // 初始化一份含色板 + 表面材质 + 字体配对的契约
  const initRes = runScript('contract.mjs', [
    'init', '--dir', dir,
    '--palette', 'fintech-cool',
    '--surface', 'clean-layered',
    '--typography', 'swiss-precision'
  ]);
  assert.equal(initRes.code, 0, initRes.stderr);
  const cPath = path.join(dir, '.vismith', 'contract.json');

  // 2. export-tokens 默认输出合法 DTCG JSON（exit 0）
  const tokStdout = runScript('contract.mjs', ['export-tokens', cPath]);
  assert.equal(tokStdout.code, 0, tokStdout.stderr);
  const parsed = JSON.parse(tokStdout.stdout);
  assert.equal(parsed.$schema, 'https://design-tokens.org/schema.json');
  assert.ok(parsed.$description.includes('clean-layered'));
  assert.equal(parsed.color.primary.$type, 'color');
  assert.equal(parsed.typography.fontFamily.body.$type, 'fontFamily');
  assert.equal(parsed.typography.fontFamily.mono.$type, 'fontFamily');
  assert.equal(parsed.dimension.spacing.base.$type, 'dimension');
  assert.equal(parsed.dimension.radius.md.$type, 'dimension');
  assert.equal(parsed.shadow.card.$type, 'shadow');
  assert.equal(parsed.shadow['surface-shadow'].$type, 'shadow');

  // 3. export-tokens --format dtcg --out <tokens.json> 自动建目录并写盘
  const outPath = path.join(dir, 'dist', 'tokens', 'design-tokens.json');
  const tokFileRes = runScript('contract.mjs', ['export-tokens', cPath, '--format', 'dtcg', '--out', outPath]);
  assert.equal(tokFileRes.code, 0, tokFileRes.stderr);
  assert.ok(tokFileRes.stdout.includes('design-tokens.json'), '--out 应输出写盘确认');
  const diskTokens = await fs.readFile(outPath, 'utf8');
  assert.equal(diskTokens, tokStdout.stdout, 'export-tokens --out 写盘内容须与 stdout 一致');

  // 4. export-css --format dtcg 作为兼容别名输出与 export-tokens 完全等价（stdout 与 --out）
  const aliasStdout = runScript('contract.mjs', ['export-css', cPath, '--format', 'dtcg']);
  assert.equal(aliasStdout.code, 0, aliasStdout.stderr);
  assert.equal(aliasStdout.stdout, tokStdout.stdout, 'export-css --format dtcg 须与 export-tokens 输出等价');

  const aliasOutPath = path.join(dir, 'dist', 'alias', 'tokens.json');
  const aliasFileRes = runScript('contract.mjs', ['export-css', cPath, '--format', 'dtcg', '--out', aliasOutPath]);
  assert.equal(aliasFileRes.code, 0, aliasFileRes.stderr);
  assert.equal(await fs.readFile(aliasOutPath, 'utf8'), tokStdout.stdout);
});

test('v0.5 #6: Seam 1 — contract.mjs export-tokens 与 export-css --format dtcg 错误输入均返回退出码 2', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v05-dtcg-err-'));
  t.after(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  const validContract = path.join(dir, 'contract.json');
  await fs.copyFile(path.join(SKILL, 'assets', 'templates', 'contract.template.json'), validContract);

  const brokenJson = path.join(dir, 'broken.json');
  await fs.writeFile(brokenJson, '{ bad json', 'utf8');

  const arrayJson = path.join(dir, 'array.json');
  await fs.writeFile(arrayJson, '[]', 'utf8');

  const missingJson = path.join(dir, 'does-not-exist.json');

  const errorCases = [
    ['缺少契约参数', ['export-tokens']],
    ['首参为 flag 缺少路径', ['export-tokens', '--format', 'dtcg']],
    ['契约文件不存在 (export-tokens)', ['export-tokens', missingJson]],
    ['契约文件不存在 (export-css dtcg)', ['export-css', missingJson, '--format', 'dtcg']],
    ['不支持的格式 yaml (export-tokens)', ['export-tokens', validContract, '--format', 'yaml']],
    ['不支持的格式 css (export-tokens)', ['export-tokens', validContract, '--format', 'css']],
    ['--format 缺少格式值 (export-tokens)', ['export-tokens', validContract, '--format']],
    ['不支持的格式 yaml (export-css)', ['export-css', validContract, '--format', 'yaml']],
    ['非法 JSON (export-tokens)', ['export-tokens', brokenJson]],
    ['非法 JSON (export-css dtcg)', ['export-css', brokenJson, '--format', 'dtcg']],
    ['非对象 JSON 数组 (export-tokens)', ['export-tokens', arrayJson]]
  ];

  for (const [label, args] of errorCases) {
    const res = runScript('contract.mjs', args);
    assert.equal(res.code, 2, `${label} 应返回退出码 2，实际 ${res.code}（stdout=${res.stdout} stderr=${res.stderr}）`);
    assert.ok(res.stderr.trim().length > 0, `${label} 应向 stderr 输出明确错误信息`);
  }
});

// ---------------- v0.5 #7：高密度后台材质软护栏（init / surfaces / direction） ----------------

test('v0.5 #7: Seam 1 — contract.mjs init --product-type 写入 meta.product_type、高密度后台配模糊/非推荐材质仅 stderr 软警告（exit 0），非法类别 exit 2，极性冲突仍硬拦', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v05-init-pt-'));
  t.after(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  // 0. 无参 USAGE 文本应包含 init --product-type
  const helpRes = runScript('contract.mjs', []);
  assert.equal(helpRes.code, 0, helpRes.stderr);
  assert.match(helpRes.stdout, /init[^\n]*--product-type/, 'USAGE 中 init 行应列出 --product-type');

  // 1. 合法 --product-type admin-console + 适配表面 clean-layered：写盘、通过 validate、无材质软警告
  const dClean = path.join(dir, 'admin-clean');
  await fs.mkdir(dClean, { recursive: true });
  const rClean = runScript('contract.mjs', [
    'init', '--dir', dClean,
    '--product-type', 'admin-console',
    '--palette', 'swiss-mono',
    '--surface', 'clean-layered'
  ]);
  assert.equal(rClean.code, 0, rClean.stderr);
  assert.equal(rClean.stderr.trim(), '', `适配材质不应输出软警告，实际 stderr=${rClean.stderr}`);
  const cleanContractPath = path.join(dClean, '.vismith', 'contract.json');
  const cleanContract = JSON.parse(await fs.readFile(cleanContractPath, 'utf8'));
  assert.equal(cleanContract.meta.product_type, 'admin-console');
  assert.equal(cleanContract.style.surface, 'clean-layered');
  assert.equal(runScript('contract.mjs', ['validate', cleanContractPath]).code, 0);

  // 2. 高密度后台（admin-console / data-intensive）配 glassmorphism：exit 0 正常写盘，stderr 清晰软警告 + 推荐 clean-layered
  for (const pt of ['admin-console', 'data-intensive']) {
    const dGlass = path.join(dir, `${pt}-glass`);
    await fs.mkdir(dGlass, { recursive: true });
    const rGlass = runScript('contract.mjs', [
      'init', '--dir', dGlass,
      '--product-type', pt,
      '--palette', 'fintech-cool',
      '--surface', 'glassmorphism'
    ]);
    assert.equal(rGlass.code, 0, `${pt} + glassmorphism 应软警告放行（exit 0），实际 ${rGlass.code} stderr=${rGlass.stderr}`);
    assert.match(rGlass.stderr, new RegExp(pt), `stderr 应点出产品类别 ${pt}：${rGlass.stderr}`);
    assert.match(rGlass.stderr, /glassmorphism/, `stderr 应点出材质 glassmorphism：${rGlass.stderr}`);
    assert.match(rGlass.stderr, /模糊|backdrop-filter|blur/i, `stderr 应说明模糊/高密度不适原因：${rGlass.stderr}`);
    assert.match(rGlass.stderr, /clean-layered/, `stderr 应推荐替代材质 clean-layered：${rGlass.stderr}`);

    const cPath = path.join(dGlass, '.vismith', 'contract.json');
    const cObj = JSON.parse(await fs.readFile(cPath, 'utf8'));
    assert.equal(cObj.meta.product_type, pt);
    assert.equal(cObj.style.surface, 'glassmorphism');
    assert.equal(runScript('contract.mjs', ['validate', cPath]).code, 0);
  }

  // 3. 高密度后台配非模糊但非推荐材质（admin-console + neumorphism + light palette）：exit 0 且 stderr 软警告
  const dNeu = path.join(dir, 'admin-neu');
  await fs.mkdir(dNeu, { recursive: true });
  const rNeu = runScript('contract.mjs', [
    'init', '--dir', dNeu,
    '--product-type', 'admin-console',
    '--palette', 'fintech-cool',
    '--surface', 'neumorphism'
  ]);
  assert.equal(rNeu.code, 0, `admin-console + neumorphism 应软警告放行（exit 0），stderr=${rNeu.stderr}`);
  assert.match(rNeu.stderr, /neumorphism/);
  assert.match(rNeu.stderr, /clean-layered/);

  // 4. 非高密度类别（marketing-site）配 glassmorphism：推荐适配，无软警告
  const dMkt = path.join(dir, 'mkt-glass');
  await fs.mkdir(dMkt, { recursive: true });
  const rMkt = runScript('contract.mjs', [
    'init', '--dir', dMkt,
    '--product-type', 'marketing-site',
    '--palette', 'flagship-platinum',
    '--surface', 'glassmorphism'
  ]);
  assert.equal(rMkt.code, 0, rMkt.stderr);
  assert.equal(rMkt.stderr.trim(), '', `marketing-site + glassmorphism 不应触发高密度软警告：${rMkt.stderr}`);

  // 5. 非法 --product-type 与缺值 --product-type：stderr 报错、exit 2 且不写盘
  for (const [label, extraArgs] of [
    ['非法类别 unknown-foo', ['--product-type', 'unknown-foo']],
    ['缺值 --product-type', ['--product-type']]
  ]) {
    const dBad = path.join(dir, label.replace(/\s+/g, '-'));
    await fs.mkdir(dBad, { recursive: true });
    const rBad = runScript('contract.mjs', ['init', '--dir', dBad, ...extraArgs]);
    assert.equal(rBad.code, 2, `${label} 应返回 exit 2，实际 ${rBad.code} stderr=${rBad.stderr}`);
    assert.match(rBad.stderr, /product-type|product_type|产品类别/i, `${label} stderr 应说明合法类别：${rBad.stderr}`);
    await assert.rejects(() => fs.access(path.join(dBad, '.vismith', 'contract.json')), `${label} 不得创建 contract.json`);
  }

  // 6. 极性冲突硬拦不被破坏：admin-console + dark palette + light-only surface 未传 --force 仍 exit 2 且不写盘；--force 放行并输出双警告
  const dClash = path.join(dir, 'admin-polarity-clash');
  await fs.mkdir(dClash, { recursive: true });
  const rClash = runScript('contract.mjs', [
    'init', '--dir', dClash,
    '--product-type', 'admin-console',
    '--palette', 'graphite-console',
    '--surface', 'neumorphism'
  ]);
  assert.equal(rClash.code, 2, `极性冲突仍应 exit 2，实际 ${rClash.code}`);
  await assert.rejects(() => fs.access(path.join(dClash, '.vismith', 'contract.json')));

  const rClashForce = runScript('contract.mjs', [
    'init', '--dir', dClash,
    '--product-type', 'admin-console',
    '--palette', 'graphite-console',
    '--surface', 'neumorphism',
    '--force'
  ]);
  assert.equal(rClashForce.code, 0, rClashForce.stderr);
  assert.match(rClashForce.stderr, /极性冲突/);
  assert.match(rClashForce.stderr, /clean-layered/);
});

test('v0.5 #7: Seam 1 — contract.mjs surfaces --product-type [--all] 高密度类别优先适配材质并清晰降权/标注不推荐材质', () => {
  // 0. USAGE 应包含 surfaces --all
  const helpRes = runScript('contract.mjs', []);
  assert.equal(helpRes.code, 0, helpRes.stderr);
  assert.match(helpRes.stdout, /surfaces[^\n]*--all/, 'USAGE 中 surfaces 行应列出 --all');

  // 1. admin-console 默认视图：clean-layered 排首位，不推荐材质（含 glassmorphism）不混入默认推荐
  const adminJsonRes = runScript('contract.mjs', ['surfaces', '--product-type', 'admin-console', '--json']);
  assert.equal(adminJsonRes.code, 0, adminJsonRes.stderr);
  const adminList = JSON.parse(adminJsonRes.stdout);
  assert.ok(adminList.length >= 1, 'admin-console 至少返回 1 套适配材质');
  assert.equal(adminList[0].id, 'clean-layered', 'admin-console 首位应为 clean-layered');
  assert.equal(adminList[0].product_type_fit, 'recommended');
  assert.equal(adminList[0].demoted, false);
  assert.ok(!adminList.some((s) => s.id === 'glassmorphism'), 'admin-console 默认视图不应推荐 glassmorphism');

  // 2. data-intensive 默认视图：clean-layered 排首位，涵盖适配材质，不含 glassmorphism
  const dataJsonRes = runScript('contract.mjs', ['surfaces', '--product-type', 'data-intensive', '--json']);
  assert.equal(dataJsonRes.code, 0, dataJsonRes.stderr);
  const dataList = JSON.parse(dataJsonRes.stdout);
  assert.equal(dataList[0].id, 'clean-layered', 'data-intensive 首位应为 clean-layered');
  const dataIds = dataList.map((s) => s.id);
  assert.ok(dataIds.includes('tactile-hardware') && dataIds.includes('crt-synth'));
  assert.ok(!dataIds.includes('glassmorphism'));

  // 3. admin-console --all（JSON + 文本）：返回全部 12 套，clean-layered 居首，不适配材质降权，glassmorphism 排末位并标注模糊/不推荐
  const adminAllJsonRes = runScript('contract.mjs', ['surfaces', '--product-type', 'admin-console', '--all', '--json']);
  assert.equal(adminAllJsonRes.code, 0, adminAllJsonRes.stderr);
  const adminAll = JSON.parse(adminAllJsonRes.stdout);
  assert.equal(adminAll.length, 12, '--all 应返回全部 12 套材质');
  assert.equal(adminAll[0].id, 'clean-layered');
  assert.equal(adminAll[0].demoted, false);
  assert.equal(adminAll[0].guardrail_note, null);

  const glassItem = adminAll[adminAll.length - 1];
  assert.equal(glassItem.id, 'glassmorphism', '含模糊且不适配的 glassmorphism 应降权至末位');
  assert.equal(glassItem.demoted, true);
  assert.equal(glassItem.product_type_fit, 'discouraged');
  assert.equal(glassItem.has_backdrop_blur, true);
  assert.match(String(glassItem.guardrail_note), /clean-layered/);
  assert.match(String(glassItem.guardrail_note), /模糊|backdrop-filter|blur/i);

  const adminAllTextRes = runScript('contract.mjs', ['surfaces', '--product-type', 'admin-console', '--all']);
  assert.equal(adminAllTextRes.code, 0, adminAllTextRes.stderr);
  const itemLines = adminAllTextRes.stdout.split('\n').filter((l) => l.startsWith('- '));
  assert.equal(itemLines.length, 12);
  assert.ok(itemLines[0].includes('clean-layered'), `文本模式首位应为 clean-layered：${itemLines[0]}`);
  assert.ok(itemLines[itemLines.length - 1].includes('glassmorphism'), `文本模式末位应为 glassmorphism：${itemLines[itemLines.length - 1]}`);
  assert.match(itemLines[itemLines.length - 1], /不推荐.*降权|不推荐.*模糊/, `文本模式应清晰标注不推荐/降权：${itemLines[itemLines.length - 1]}`);

  // 4. data-intensive --all：前 3 位为适配材质（clean-layered 首位），glassmorphism 降权至末位
  const dataAllRes = runScript('contract.mjs', ['surfaces', '--product-type', 'data-intensive', '--all', '--json']);
  assert.equal(dataAllRes.code, 0, dataAllRes.stderr);
  const dataAll = JSON.parse(dataAllRes.stdout);
  assert.equal(dataAll.length, 12);
  assert.deepEqual(dataAll.slice(0, 3).map((s) => s.id), ['clean-layered', 'tactile-hardware', 'crt-synth']);
  assert.ok(dataAll.slice(0, 3).every((s) => s.demoted === false && s.product_type_fit === 'recommended'));
  assert.equal(dataAll[dataAll.length - 1].id, 'glassmorphism');
  assert.equal(dataAll[dataAll.length - 1].demoted, true);

  // 5. 非高密度类别 marketing-site --all：glassmorphism 保持推荐不被高密度降权
  const mktAllRes = runScript('contract.mjs', ['surfaces', '--product-type', 'marketing-site', '--all', '--json']);
  assert.equal(mktAllRes.code, 0, mktAllRes.stderr);
  const mktAll = JSON.parse(mktAllRes.stdout);
  const mktGlass = mktAll.find((s) => s.id === 'glassmorphism');
  assert.equal(mktGlass.product_type_fit, 'recommended');
  assert.equal(mktGlass.demoted, false);
  assert.equal(mktGlass.guardrail_note, null);

  // 6. 非法或空 --product-type 返回退出码 2
  for (const args of [
    ['surfaces', '--product-type', 'unknown-foo'],
    ['surfaces', '--product-type']
  ]) {
    const bad = runScript('contract.mjs', args);
    assert.equal(bad.code, 2, `${args.join(' ')} 应返回 exit 2，实际 ${bad.code}`);
    assert.match(bad.stderr, /product-type|product_type|产品类别/i);
  }

  // 7. 无 --product-type 保持原有 12 套输出结构零回归
  const plainRes = runScript('contract.mjs', ['surfaces', '--json']);
  assert.equal(plainRes.code, 0, plainRes.stderr);
  const plainList = JSON.parse(plainRes.stdout);
  assert.equal(plainList.length, 12);
  assert.equal(plainList[0].demoted, undefined);
});

test('v0.5 #7: Seam 1 — direction.mjs roll [--product-type] 支持显式传参、读取项目契约自动判定、非法值 exit 2 与高密度后台材质软提示不阻断', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v05-dir-pt-'));
  t.after(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  // 0. --help 应包含 --product-type 用法
  const helpRes = runScript('direction.mjs', ['--help']);
  assert.equal(helpRes.code, 0, helpRes.stderr);
  assert.match(helpRes.stdout, /roll[^\n]*--product-type/, 'direction.mjs --help 中 roll 行应列出 --product-type');

  const baseFixture = JSON.parse(
    (await fs.readFile(path.join(ROOT, 'tests', 'fixtures', 'direction-candidates.json'), 'utf8')).replace(/^\uFEFF/, '')
  );

  // 构造含 glassmorphism 的候选集（#3 为 glassmorphism，#1 为 clean-layered）
  const glassCandidates = structuredClone(baseFixture);
  glassCandidates.candidates[0].surface = 'clean-layered';
  glassCandidates.candidates[2].surface = 'glassmorphism';
  const glassFile = path.join(dir, 'glass-candidates.json');
  await fs.writeFile(glassFile, JSON.stringify(glassCandidates, null, 2), 'utf8');

  // 构造仅含 clean-layered 的候选集
  const cleanCandidates = structuredClone(baseFixture);
  cleanCandidates.candidates[0].surface = 'clean-layered';
  cleanCandidates.candidates[2].surface = 'clean-layered';
  const cleanFile = path.join(dir, 'clean-candidates.json');
  await fs.writeFile(cleanFile, JSON.stringify(cleanCandidates, null, 2), 'utf8');

  // 1. 显式 --product-type admin-console + 候选含 glassmorphism：exit 0 正常抽签并输出温和材质护栏提示与 clean-layered 替代建议
  const dExplicit = path.join(dir, 'explicit-admin');
  await fs.mkdir(dExplicit, { recursive: true });
  const rExplicit = runScript('direction.mjs', [
    'roll', '--file', glassFile, '--dir', dExplicit, '--key', 'v05-admin-1', '--product-type', 'admin-console'
  ]);
  assert.equal(rExplicit.code, 0, `admin-console + glassmorphism 应正常完成抽签（exit 0），实际 ${rExplicit.code} stderr=${rExplicit.stderr}`);
  assert.match(rExplicit.stdout, /被指派：#\d+/, '应正常输出被指派方向');
  assert.match(rExplicit.stdout, /admin-console/, `输出应包含产品类别 admin-console：${rExplicit.stdout}`);
  assert.match(rExplicit.stdout, /glassmorphism/, `输出应点出不适配材质 glassmorphism：${rExplicit.stdout}`);
  assert.match(rExplicit.stdout, /模糊|backdrop-filter|blur/i, `输出应说明模糊/高密度不适原因：${rExplicit.stdout}`);
  assert.match(rExplicit.stdout, /clean-layered/, `输出应推荐 clean-layered：${rExplicit.stdout}`);
  await fs.access(path.join(dExplicit, '.vismith', 'builds.json'));
  await fs.access(path.join(dExplicit, '.vismith', 'direction-cards.html'));

  // 2. 未显式传 --product-type，自动从 --dir 项目 .vismith/contract.json 读取 meta.product_type = data-intensive
  const dAuto = path.join(dir, 'auto-data-intensive');
  await fs.mkdir(dAuto, { recursive: true });
  const initRes = runScript('contract.mjs', ['init', '--dir', dAuto, '--product-type', 'data-intensive']);
  assert.equal(initRes.code, 0, initRes.stderr);

  const rAuto = runScript('direction.mjs', ['roll', '--file', glassFile, '--dir', dAuto, '--key', 'v05-auto-1']);
  assert.equal(rAuto.code, 0, `自动读取契约 data-intensive 后应正常完成抽签（exit 0），stderr=${rAuto.stderr}`);
  assert.match(rAuto.stdout, /data-intensive/, `应自动识别契约类别 data-intensive：${rAuto.stdout}`);
  assert.match(rAuto.stdout, /glassmorphism/, `应点出候选中的 glassmorphism：${rAuto.stdout}`);
  assert.match(rAuto.stdout, /clean-layered/, `应推荐替代材质 clean-layered：${rAuto.stdout}`);

  // 3. 显式 --product-type marketing-site 覆盖契约中的 data-intensive：无高密度材质软提示
  const rOverride = runScript('direction.mjs', [
    'roll', '--file', glassFile, '--dir', dAuto, '--key', 'v05-override-1', '--product-type', 'marketing-site'
  ]);
  assert.equal(rOverride.code, 0, rOverride.stderr);
  assert.doesNotMatch(rOverride.stdout, /材质软提示|高密度/, `marketing-site 不应输出高密度材质软提示：${rOverride.stdout}`);

  // 4. 高密度后台仅配 clean-layered：无材质软提示
  const dClean = path.join(dir, 'admin-clean-only');
  await fs.mkdir(dClean, { recursive: true });
  const rClean = runScript('direction.mjs', [
    'roll', '--file', cleanFile, '--dir', dClean, '--key', 'v05-clean-1', '--product-type', 'admin-console'
  ]);
  assert.equal(rClean.code, 0, rClean.stderr);
  assert.doesNotMatch(rClean.stdout, /材质软提示|高密度/, `适配材质不应输出高密度材质软提示：${rClean.stdout}`);

  // 5. 非法 --product-type 返回非零退出码（2）且不写 builds.json
  const dBad = path.join(dir, 'bad-pt');
  await fs.mkdir(dBad, { recursive: true });
  const rBad = runScript('direction.mjs', [
    'roll', '--file', glassFile, '--dir', dBad, '--key', 'v05-bad-1', '--product-type', 'unknown-foo'
  ]);
  assert.equal(rBad.code, 2, `非法 --product-type 应返回退出码 2，实际 ${rBad.code}`);
  assert.match(rBad.stderr, /--product-type|product_type|产品类别/i);
  await assert.rejects(() => fs.access(path.join(dBad, '.vismith', 'builds.json')));
});
