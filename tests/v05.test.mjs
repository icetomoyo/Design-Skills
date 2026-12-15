// Vismith v0.5.0 integration tests. Run: node --test --test-timeout=60000 tests/v05.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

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
