// Vismith CLI integration tests (subprocess). Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SKILL = path.join(REPO, 'vismith');

function run(args, cwd) {
  return new Promise((resolve) => {
    execFile(process.execPath, args, { cwd: cwd || SKILL }, (err, stdout, stderr) => {
      resolve({ code: err ? err.code : 0, stdout: String(stdout), stderr: String(stderr) });
    });
  });
}

test('search: 中文查询命中知识条目', async () => {
  const r = await run(['scripts/search.mjs', '对比度', '--json']);
  assert.equal(r.code, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.abstain, false);
  assert.equal(out.results[0].id, 'contrast-principle');
});

test('search: 无关查询应弃权并给建议', async () => {
  const r = await run(['scripts/search.mjs', '量子纠缠味噌汤zzz', '--json']);
  const out = JSON.parse(r.stdout);
  assert.equal(out.abstain, true);
  assert.equal(out.results.length, 0);
});

test('search: 类别过滤生效', async () => {
  const r = await run(['scripts/search.mjs', '落地页 营销', '--product-type', 'marketing-site', '--json']);
  const out = JSON.parse(r.stdout);
  assert.equal(out.abstain, false);
  for (const hit of out.results) assert.ok(hit.product_types.includes('marketing-site'));
});

test('contract: 模板通过 validate', async () => {
  const tmp = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-')), 'c.json');
  await fs.copyFile(path.join(SKILL, 'assets', 'templates', 'contract.template.json'), tmp);
  const r = await run(['scripts/contract.mjs', 'validate', tmp]);
  assert.equal(r.code, 0, r.stderr);
});

test('contract: init 盖上当天日期（不沿用模板占位日期）', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-init-'));
  const r = await run(['scripts/contract.mjs', 'init', '--dir', dir]);
  assert.equal(r.code, 0, r.stderr);
  const j = JSON.parse(await fs.readFile(path.join(dir, '.vismith', 'contract.json'), 'utf8'));
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(j.provenance.created, today);
  assert.equal(j.provenance.updated, today);
});

test('contract: 非法样例（坏枚举 + 坏 precedence）被拒', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-'));
  const f1 = path.join(dir, 'bad1.json');
  await fs.writeFile(f1, JSON.stringify({ version: 1, meta: { product_type: 'game' }, style: { direction: 'x' }, tokens: {}, a11y: { min_contrast_normal_text: 4.5 }, precedence: [] }), 'utf8');
  const r1 = await run(['scripts/contract.mjs', 'validate', f1]);
  assert.equal(r1.code, 1);
  const f2 = path.join(dir, 'bad2.json');
  const tpl = JSON.parse(await fs.readFile(path.join(SKILL, 'assets', 'templates', 'contract.template.json'), 'utf8'));
  tpl.precedence = ['style_preferences', 'tokens', 'project_constraints', 'a11y_hard', 'invariants'];
  await fs.writeFile(f2, JSON.stringify(tpl), 'utf8');
  const r2 = await run(['scripts/contract.mjs', 'validate', f2]);
  assert.equal(r2.code, 1);
  assert.ok(r2.stderr.includes('precedence'));
});

test('contract: extract 从 tailwind + CSS 变量产出 tokens 草稿', async () => {
  const dir = path.join(REPO, 'tests', 'fixtures', 'extract');
  const out = path.join(dir, 'draft.tmp.json');
  const r = await run(['scripts/contract.mjs', 'extract', '--dir', dir, '--out', out]);
  assert.equal(r.code, 0, r.stderr);
  const draft = JSON.parse(await fs.readFile(out, 'utf8'));
  assert.equal(draft.tokens.colors.primary, '#0EA5E9');
  assert.equal(draft.tokens.colors.danger, '#EF4444');
  assert.equal(draft.tokens.colors['color-primary'], '#7C3AED');
  assert.ok(draft.tokens.typography.body.includes('Inter'));
  assert.equal(draft.precedence.length, 5);
  await fs.rm(out, { force: true });
});

test('checks: 反例 fixture 命中预期规则', async () => {
  const r = await run(['scripts/checks.mjs', path.join(REPO, 'tests', 'fixtures', 'checks', 'bad.css'), path.join(REPO, 'tests', 'fixtures', 'checks', 'bad.html'), '--json']);
  assert.equal(r.code, 0, 'checks 默认不因发现而非零退出');
  const out = JSON.parse(r.stdout);
  const ids = new Set(out.findings.map((f) => f.id));
  for (const expect of ['CHK-01', 'CHK-02', 'CHK-03', 'CHK-05', 'CHK-06', 'CHK-07']) assert.ok(ids.has(expect), '缺 ' + expect);
  assert.ok(out.summary.error >= 3);
});

test('checks: 正例 fixture 无 error/warning', async () => {
  const r = await run(['scripts/checks.mjs', path.join(REPO, 'tests', 'fixtures', 'checks', 'good.css'), '--json']);
  const out = JSON.parse(r.stdout);
  assert.equal(out.summary.error, 0, JSON.stringify(out.findings));
  assert.equal(out.summary.warning, 0, JSON.stringify(out.findings));
});

test('budget: 全部 LLM 面向文件在预算内', async () => {
  const r = await run(['scripts/budget.mjs']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.ok(r.stdout.includes('全部在预算内'));
});

// ---------------- v0.4：检索 id 词段 / 模板留空 / CHK-11 命名长相 ----------------

test('search: 英文词命中条目 id 词段（signature → hm-signature-variety）', async () => {
  const r = await run(['scripts/search.mjs', 'signature', '--json']);
  const out = JSON.parse(r.stdout);
  assert.equal(out.abstain, false, r.stdout);
  assert.equal(out.results[0].id, 'hm-signature-variety');
});

test('search: "风格 材料 趋同" 配 --product-type creative 前 5 含 hm-signature-variety 与 hm-theme-material', async () => {
  const r = await run(['scripts/search.mjs', '风格 材料 趋同', '--product-type', 'creative', '--json']);
  const out = JSON.parse(r.stdout);
  assert.equal(out.abstain, false, r.stdout);
  const ids = out.results.map((h) => h.id);
  for (const id of ['hm-signature-variety', 'hm-theme-material']) assert.ok(ids.includes(id), '前 5 应含 ' + id + '：' + ids.join(', '));
});

test('contract: 模板 direction/display 留空仍通过 validate，并提示占位', async () => {
  const tmp = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-')), 'c.json');
  await fs.copyFile(path.join(SKILL, 'assets', 'templates', 'contract.template.json'), tmp);
  const tpl = JSON.parse(await fs.readFile(tmp, 'utf8'));
  assert.equal(tpl.style.direction, '');
  assert.equal(tpl.tokens.typography.display, '');
  assert.ok(tpl.provenance.note.includes('留空'), 'provenance.note 应说明占位');
  const r = await run(['scripts/contract.mjs', 'validate', tmp]);
  assert.equal(r.code, 0, r.stderr);
  assert.ok(r.stdout.includes('contract 有效'));
  assert.ok(r.stderr.includes('style.direction') && r.stderr.includes('tokens.typography.display'), '应非致命提示占位：' + r.stderr);
  const shown = await run(['scripts/contract.mjs', 'show', tmp, '--section', 'tokens']);
  assert.equal(shown.code, 0);
  assert.ok(JSON.parse(shown.stdout.replace(/^\[tokens\]\s*/, '')).typography.display === '');
});

test('checks: 模板未改动时 CHK-11 报 template-default-direction（warning，非 error）', async () => {
  const r = await run(['scripts/checks.mjs', path.join(REPO, 'tests', 'fixtures', 'checks', 'good.css'), '--contract', path.join(SKILL, 'assets', 'templates', 'contract.template.json'), '--rules', 'CHK-11', '--json']);
  const out = JSON.parse(r.stdout);
  const hit = out.findings.find((f) => f.id === 'CHK-11' && f.rule === 'template-default-direction');
  assert.ok(hit, JSON.stringify(out.findings));
  assert.equal(hit.severity, 'warning');
  assert.equal(hit.tier, 'reflex');
  assert.ok(hit.evidence.detail.includes('style.direction 为空'));
  assert.ok(hit.fix_hint.includes('roll'), '应指向掷骰步骤');
  assert.ok(out.findings.every((f) => f.severity !== 'error'), 'CHK-11 不得产生 error：' + JSON.stringify(out.findings));
  // 旧模板文案同样视为未决策
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-'));
  const legacy = JSON.parse(await fs.readFile(path.join(SKILL, 'assets', 'templates', 'contract.template.json'), 'utf8'));
  legacy.style.direction = '简洁数据密集型；低饱和主色 + 高对比数据色';
  legacy.tokens.typography.display = 'Inter, system-ui, sans-serif';
  const c = path.join(dir, 'c.json');
  await fs.writeFile(c, JSON.stringify(legacy));
  const r2 = await run(['scripts/checks.mjs', path.join(REPO, 'tests', 'fixtures', 'checks', 'good.css'), '--contract', c, '--rules', 'CHK-11', '--json']);
  const hit2 = JSON.parse(r2.stdout).findings.find((f) => f.rule === 'template-default-direction');
  assert.ok(hit2 && hit2.evidence.detail.includes('旧模板文案'), JSON.stringify(JSON.parse(r2.stdout).findings));
});

test('checks: 命名长相正例契约命中 named-look warning（三轴），反例不命中', async () => {
  const fx = path.join(REPO, 'tests', 'fixtures', 'checks');
  const r = await run(['scripts/checks.mjs', path.join(fx, 'good.css'), '--contract', path.join(fx, 'named-look.contract.json'), '--rules', 'CHK-11', '--json']);
  const out = JSON.parse(r.stdout);
  const hit = out.findings.find((f) => f.id === 'CHK-11' && f.rule === 'named-look' && f.severity === 'warning');
  assert.ok(hit, JSON.stringify(out.findings));
  assert.equal(hit.tier, 'reflex');
  for (const s of ['#F7F4EE', '#B8352A', 'Noto Serif SC', '三轴同时成立']) assert.ok(hit.evidence.detail.includes(s), 'detail 缺 ' + s + '：' + hit.evidence.detail);
  for (const s of ['先换强调色', '再换纸面', '最后换标题字', 'rules.json', 'reason']) assert.ok(hit.fix_hint.includes(s), 'fix_hint 缺 ' + s);
  assert.ok(!out.findings.some((f) => f.rule === 'template-default-direction'), '方向已写不应报模板默认');
  assert.ok(out.findings.every((f) => f.severity !== 'error'), 'named-look 不得产生 error');
  const r2 = await run(['scripts/checks.mjs', path.join(fx, 'good.css'), '--contract', path.join(fx, 'fresh-look.contract.json'), '--rules', 'CHK-11', '--json']);
  const out2 = JSON.parse(r2.stdout);
  assert.equal(out2.findings.filter((f) => f.id === 'CHK-11').length, 0, JSON.stringify(out2.findings));
});

test('checks: 静态模式从样式表取三轴——正例命中、反例不命中、取不到给 info 跳过', async () => {
  const fx = path.join(REPO, 'tests', 'fixtures', 'checks');
  const pos = JSON.parse((await run(['scripts/checks.mjs', path.join(fx, 'named-look.css'), '--rules', 'CHK-11', '--json'])).stdout);
  const hit = pos.findings.find((f) => f.rule === 'named-look');
  assert.ok(hit && hit.severity === 'warning', JSON.stringify(pos.findings));
  assert.ok(hit.evidence.detail.includes('#F4EFE5') && hit.evidence.detail.includes('#BE3B23') && hit.evidence.detail.includes('Songti SC'), hit.evidence.detail);
  assert.ok(hit.evidence.file.endsWith('named-look.css'), hit.evidence.file);
  const neg = JSON.parse((await run(['scripts/checks.mjs', path.join(fx, 'fresh-look.css'), '--rules', 'CHK-11', '--json'])).stdout);
  assert.equal(neg.findings.filter((f) => f.id === 'CHK-11').length, 0, JSON.stringify(neg.findings));
  const skip = JSON.parse((await run(['scripts/checks.mjs', path.join(fx, 'good.css'), '--rules', 'CHK-11', '--json'])).stdout);
  const info = skip.findings.find((f) => f.id === 'CHK-11');
  assert.ok(info && info.severity === 'info' && info.evidence.detail.includes('跳过'), JSON.stringify(skip.findings));
  assert.equal(skip.summary.warning, 0);
});
