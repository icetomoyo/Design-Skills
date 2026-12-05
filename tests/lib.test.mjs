// Vismith unit tests: frontmatter parser + color math. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFrontmatter, validateEntryMeta, FrontmatterError } from '../vismith/scripts/lib/frontmatter.mjs';
import { parseColor, contrastRatio, fmtRatio, toOklch, srgbToOklch, parseOklch, oklchToSrgb, fmtOklch } from '../vismith/scripts/lib/colors.mjs';

function near(actual, expected, tol, msg) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tol, msg + '：期望 ' + expected + ' ± ' + tol + '，实际 ' + actual);
}

test('frontmatter: 解析合法扁平条目（数组/引号/注释）', () => {
  const text = '---\nid: demo\ntitle: "演示 条目"\ncategory: a11y\nproduct_types: [saas-dashboard, admin-console]  # 注释\nkind: principle\nsource: original\nscope_note: 全部\ntech_stacks: []\n---\n\n正文内容';
  const { data, body } = parseFrontmatter(text, 'demo.md');
  assert.equal(data.id, 'demo');
  assert.equal(data.title, '演示 条目');
  assert.deepEqual(data.product_types, ['saas-dashboard', 'admin-console']);
  assert.deepEqual(data.tech_stacks, []);
  assert.ok(body.trimStart().startsWith('正文内容'), 'body 应在闭合符后保留原文，实际: ' + JSON.stringify(body.slice(0, 20)));
});

test('frontmatter: 值中无空格 # 不被当注释剥离；有空格 # 才是注释', () => {
  const { data } = parseFrontmatter('---\nsource: upstream:hallmark#04977e1 (MIT)\nnote: val  # real comment\n---\nx', 'h.md');
  assert.equal(data.source, 'upstream:hallmark#04977e1 (MIT)');
  assert.equal(data.note, 'val');
});

test('frontmatter: 拒绝嵌套映射', () => {
  assert.throws(() => parseFrontmatter('---\na: { x: 1 }\n---\nb', 'n.md'), FrontmatterError);
});

test('frontmatter: 拒绝缺失闭合符与空值', () => {
  assert.throws(() => parseFrontmatter('---\na: 1\n', 'n.md'), FrontmatterError);
  assert.throws(() => parseFrontmatter('---\na:\n---\n', 'n.md'), FrontmatterError);
});

test('frontmatter: validateEntryMeta 校验必填与 kind 枚举', () => {
  const base = { id: 'x', title: 't', category: 'c', product_types: ['p'], tech_stacks: ['h'], kind: 'principle', source: 'original', scope_note: 's' };
  validateEntryMeta(base, 'ok.md');
  assert.throws(() => validateEntryMeta({ ...base, kind: 'wish' }, 'bad.md'), FrontmatterError);
  assert.throws(() => validateEntryMeta({ ...base, id: undefined }, 'bad2.md'), FrontmatterError);
});

test('colors: 解析 hex/rgb/hsl', () => {
  assert.deepEqual(parseColor('#000000'), { r: 0, g: 0, b: 0 });
  assert.deepEqual(parseColor('#FFF'), { r: 255, g: 255, b: 255 });
  const rgb = parseColor('rgb(100, 116, 139)');
  assert.equal(Math.round(rgb.r), 100);
  const hsl = parseColor('hsl(215, 25%, 27%)');
  assert.ok(hsl && hsl.r > 40 && hsl.r < 60);
  assert.equal(parseColor('not-a-color'), null);
});

test('colors: WCAG 比值已知值', () => {
  const black = parseColor('#000000'), white = parseColor('#FFFFFF');
  const ratio = contrastRatio(black, white);
  assert.ok(ratio > 20.9 && ratio < 21.1, '黑白应约 21:1，实际 ' + ratio);
  const slate = parseColor('#64748B'), surface = parseColor('#F8FAFC');
  const r2 = contrastRatio(slate, surface);
  assert.ok(r2 > 4.4 && r2 < 4.7, '#64748B on #F8FAFC 实算约 4.55:1（通过 4.5），实际 ' + r2);
  const weak = parseColor('#94A3B8');
  const r3 = contrastRatio(weak, surface);
  assert.ok(r3 > 2.3 && r3 < 2.6, '#94A3B8 on #F8FAFC 实算约 2.45:1（应判失败），实际 ' + r3);
  assert.equal(fmtRatio(r2), r2.toFixed(2) + ':1');
});

test('colors: sRGB→OKLCH 已知色值（CSS Color 4 / OKLab 参考值）', () => {
  const red = toOklch('#FF0000');
  near(red.L, 0.627955, 0.002, '红 L'); near(red.C, 0.257683, 0.002, '红 C'); near(red.H, 29.234, 0.5, '红 H');
  const blue = toOklch('#0000FF');
  near(blue.L, 0.452014, 0.002, '蓝 L'); near(blue.C, 0.313214, 0.002, '蓝 C'); near(blue.H, 264.052, 0.5, '蓝 H');
  near(toOklch('#00FF00').H, 142.495, 0.5, '绿 H');
  const white = toOklch('#FFFFFF');
  near(white.L, 1, 0.0005, '白 L'); assert.ok(white.C < 0.0001, '白 C≈0，实际 ' + white.C);
  near(toOklch('#000000').L, 0, 0.0005, '黑 L');
  assert.equal(toOklch('not-a-color'), null);
  assert.equal(srgbToOklch(null), null);
});

test('colors: 命名长相校准色（纸面/朱砂/beige/品牌红/冷灰白）与写法无关性', () => {
  const paper = toOklch('#F7F4EE');
  near(paper.L, 0.968, 0.003, '纸面 L'); near(paper.C, 0.009, 0.003, '纸面 C'); near(paper.H, 85, 1, '纸面 H');
  const vermilion = toOklch('#B8352A');
  assert.ok(vermilion.C >= 0.15 && vermilion.H >= 25 && vermilion.H <= 35, '朱砂应落 C≥0.08、H 20–55：' + fmtOklch(vermilion));
  near(toOklch('#F5F5DC').H, 107, 1, 'CSS beige 色相（上界 105 会漏掉）');
  near(toOklch('#DC2626').H, 27, 1, '品牌正红色相（与朱砂不可分，靠豁免出口）');
  assert.ok(toOklch('#F8FAFC').C < 0.006 && toOklch('#FFFFFF').C < 0.006, '冷灰白/纯白不应进纸面带');
  near(toOklch('rgb(247, 244, 238)').H, paper.H, 0.01, 'rgb() 与 hex 同色同色相');
  near(toOklch('hsl(40, 56%, 95%)').L, paper.L, 0.02, 'hsl() 近似同色');
  near(srgbToOklch(parseColor('#F7F4EE')).H, paper.H, 1e-9, 'parseColor→srgbToOklch 与 toOklch 一致');
});

test('colors: oklch() 字面量解析与往返', () => {
  const lit = parseOklch('oklch(0.628 0.2577 29.23)');
  near(lit.L, 0.628, 1e-9, 'L'); near(lit.C, 0.2577, 1e-9, 'C'); near(lit.H, 29.23, 1e-9, 'H');
  const pct = parseOklch('OKLCH(97% 0.01 85deg)');
  near(pct.L, 0.97, 1e-9, '百分比 L'); near(pct.H, 85, 1e-9, 'deg 色相');
  assert.equal(parseOklch('oklch(0.5 0.1 120 / 0.5)').L, 0.5, 'alpha 分量忽略');
  near(parseOklch('oklch(0.5 0.1 -30)').H, 330, 1e-9, '负色相归一');
  assert.equal(parseOklch('oklch(none 0.1 30)'), null);
  assert.equal(parseOklch('oklch(abc)'), null);
  const red = parseColor('oklch(0.627955 0.257683 29.2338)');
  near(red.r, 255, 1, 'oklch 红 → r'); assert.ok(red.g < 2 && red.b < 2, 'oklch 红 → g/b≈0');
  const rt = srgbToOklch(oklchToSrgb({ L: 0.7, C: 0.15, H: 250 }));
  near(rt.L, 0.7, 0.001, '往返 L'); near(rt.C, 0.15, 0.001, '往返 C'); near(rt.H, 250, 0.1, '往返 H');
  assert.deepEqual(toOklch('oklch(0.95 0.03 100)'), { L: 0.95, C: 0.03, H: 100 }, '字面量直接取值，不经 sRGB 往返');
  assert.equal(fmtOklch(toOklch('#FFFFFF')), 'L1.000 C0.000 H–');
  assert.equal(fmtOklch(null), '—');
});
