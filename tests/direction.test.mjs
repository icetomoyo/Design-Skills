// Vismith 方向抽签测试（direction.mjs）。Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { assignedIndex, computeU, validateCandidates, renderCards, fontFamilyFor } from '../vismith/scripts/direction.mjs';

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SCRIPT = path.join(REPO, 'vismith', 'scripts', 'direction.mjs');
const FIXTURE = path.join(REPO, 'tests', 'fixtures', 'direction-candidates.json');

function run(args, cwd) {
  return new Promise((resolve) => {
    execFile(process.execPath, [SCRIPT, ...args], { cwd: cwd || REPO }, (err, stdout, stderr) => {
      resolve({ code: err ? err.code : 0, stdout: String(stdout), stderr: String(stderr) });
    });
  });
}

async function tmp() { return fs.mkdtemp(path.join(os.tmpdir(), 'vismith-direction-')); }

async function loadFixture() { return JSON.parse((await fs.readFile(FIXTURE, 'utf8')).replace(/^\uFEFF/, '')); }

async function writeCandidates(dir, data, name) {
  const file = path.join(dir, name || 'candidates.json');
  await fs.writeFile(file, JSON.stringify(data, null, 2), 'utf8');
  return file;
}

async function readBuilds(dir) {
  return JSON.parse(await fs.readFile(path.join(dir, '.vismith', 'builds.json'), 'utf8'));
}

const assignedOf = (stdout) => parseInt(/被指派：#(\d+)/.exec(stdout)[1], 10);

// ---------------------------------------------------------------- 抽签数学
test('roll: n=5 与 n=6 时 200 个随机 key 的被指派序号都落在 [3, n]；n=7 被拒', () => {
  // 上限 6：paper_tone 只有三个取值、每个取值最多 2 次，7 个候选必然违反轴约束
  assert.throws(() => assignedIndex('any-key', 7), /候选数必须是 5-6/);
  for (const n of [5, 6]) {
    const keys = Array.from({ length: 200 }, (_, i) => crypto.createHash('sha256').update('seed-' + i).digest('hex').slice(0, 16));
    const seen = new Set();
    for (const key of keys) {
      const idx = assignedIndex(key, n);
      assert.ok(Number.isInteger(idx), '序号应为整数，收到 ' + idx);
      assert.ok(idx >= 3, '被指派序号必须 >= 3（前两个永不被默认选用），实际 ' + idx + ' key=' + key);
      assert.ok(idx <= n, '被指派序号必须 <= n=' + n + '，实际 ' + idx + ' key=' + key);
      seen.add(idx);
    }
    for (let i = 3; i <= n; i++) assert.ok(seen.has(i), 'n=' + n + ' 时 #' + i + ' 一次都没被抽到，分布可疑：' + [...seen].join(','));
  }
});

test('roll: u 取自 SHA-256(key) 前 4 字节，同 key 同 u', () => {
  const digest = crypto.createHash('sha256').update('abc', 'utf8').digest();
  assert.equal(computeU('abc'), digest.readUInt32BE(0) / 4294967295);
  assert.equal(computeU('abc'), computeU('abc'));
  assert.notEqual(computeU('abc'), computeU('abd'));
  assert.ok(computeU('abc') >= 0 && computeU('abc') < 1);
});

test('roll: 6 个候选也能抽，序号落在 [3, 6]', async () => {
  const data = await loadFixture();
  data.candidates.push({
    title: '陶杯釉面', family: '陶瓷', idea: '拉坯杯的釉色分区：釉裂纹理对应豆种产地',
    paper: '#D9E4E0 釉青', display_font: '"Zilla Slab", Georgia, serif', accent: '#0F766E 釉绿',
    skeleton: '釉色分区色带 + 杯型选择器 + 底部窑口说明',
    paper_tone: 'saturated', paper_hue: 'green', display_class: 'high-contrast-serif', accent_band: 'blue', commitment: 'committed'
  });
  assert.deepEqual(validateCandidates(data), []);
  const dir = await tmp();
  const file = await writeCandidates(dir, data);
  const r = await run(['roll', '--file', file, '--dir', dir, '--key', 'six-001']);
  assert.equal(r.code, 0, r.stderr);
  const idx = assignedOf(r.stdout);
  assert.ok(idx >= 3 && idx <= 6, '实际 ' + idx);
});

test('roll: 同 key 结果相同（输出与记录都一致）', async () => {
  const dir = await tmp();
  const file = await writeCandidates(dir, await loadFixture());
  const a = await run(['roll', '--file', file, '--dir', dir, '--key', 'same-key-42']);
  const b = await run(['roll', '--file', file, '--dir', dir, '--key', 'same-key-42']);
  assert.equal(a.code, 0, a.stderr);
  assert.equal(b.code, 0, b.stderr);
  assert.equal(assignedOf(a.stdout), assignedOf(b.stdout));
  assert.equal(/被指派：#\d+ (.+)/.exec(a.stdout)[1], /被指派：#\d+ (.+)/.exec(b.stdout)[1]);
  const store = await readBuilds(dir);
  assert.equal(store.builds.length, 2, 'roll 应追加记录');
  assert.equal(store.builds[0].key, 'same-key-42');
  assert.equal(store.builds[1].key, 'same-key-42');
  assert.equal(store.builds[0].assigned_index, store.builds[1].assigned_index);
  assert.equal(store.builds[0].picked, null);
  assert.deepEqual(Object.keys(store.builds[0].candidates[0]).sort(), ['accent_band', 'commitment', 'display_class', 'family', 'paper_hue', 'paper_tone', 'title']);
});

test('roll: 输出含复现命令、示意图绝对路径与下一步提示', async () => {
  const dir = await tmp();
  const file = await writeCandidates(dir, await loadFixture());
  const r = await run(['roll', '--file', file, '--dir', dir, '--key', 'out-001']);
  assert.equal(r.code, 0, r.stderr);
  for (const needle of ['被指派：#', '模型首选：#1', 'key：out-001', '--key out-001', '下一步：', '材料族 纸', '投入 restrained']) {
    assert.ok(r.stdout.includes(needle), 'stdout 缺：' + needle + '\n' + r.stdout);
  }
  assert.ok(r.stdout.includes(path.join(dir, '.vismith', 'direction-cards.html')), '示意图路径应为绝对路径');
  assert.ok(r.stdout.includes('用户回复序号即改向并用 pick 记录'), '下一步提示应说明改向方式');
});

// ---------------------------------------------------------------- 校验
test('校验：六条规则各一个反例，退出码 2 且中文说明可读', async () => {
  const base = await loadFixture();
  const cases = [];
  const mutate = async (label, fn, expect) => {
    const data = structuredClone(base);
    fn(data);
    cases.push({ label, data, expect });
  };

  await mutate('少于 5 个候选', (d) => { d.candidates = d.candidates.slice(0, 4); }, /候选数量[^\n]*实际 4 个/);
  await mutate('缺字段', (d) => { delete d.candidates[1].paper; }, /候选 #2[^\n]*paper/);
  await mutate('同族超过 2', (d) => { d.candidates[1].family = d.candidates[0].family; d.candidates[2].family = d.candidates[0].family; }, /材料族「纸」出现 3 次/);
  await mutate('某非中性色相超过 2', (d) => { for (const i of [0, 1, 2]) d.candidates[i].paper_hue = 'blue'; }, /paper_hue「blue」出现 \d+ 次/);
  await mutate('skeleton 重复', (d) => { d.candidates[1].skeleton = d.candidates[0].skeleton; }, /skeleton 重复/);
  await mutate('未指定 --tone 时明暗全同', (d) => { for (const c of d.candidates) c.paper_tone = 'light'; }, /paper_tone 全部为「light」/);
  await mutate('自造标签取值', (d) => { d.candidates[0].paper_tone = 'warm'; }, /paper_tone 取值 "warm" 不在允许范围/);

  for (const c of cases) {
    const dir = await tmp();
    const file = await writeCandidates(dir, c.data);
    const r = await run(['roll', '--file', file, '--dir', dir, '--key', 'v-001']);
    assert.equal(r.code, 2, c.label + '：应退出码 2，实际 ' + r.code);
    assert.match(r.stderr, c.expect, c.label + '：stderr 应说明具体规则，实际：' + r.stderr);
    assert.ok(/[\u4e00-\u9fff]/.test(r.stderr), c.label + '：说明应为中文');
    await assert.rejects(fs.access(path.join(dir, '.vismith', 'builds.json')), c.label + '：校验失败不应抽签写记录');
  }
});

test('校验：缺 --file、坏 JSON、未知命令都是退出码 2', async () => {
  const dir = await tmp();
  const noFile = await run(['roll', '--dir', dir]);
  assert.equal(noFile.code, 2);
  assert.ok(noFile.stderr.includes('--file'));
  const bad = path.join(dir, 'bad.json');
  await fs.writeFile(bad, '{ oops', 'utf8');
  const badJson = await run(['roll', '--file', bad, '--dir', dir]);
  assert.equal(badJson.code, 2);
  assert.ok(badJson.stderr.includes('不是合法 JSON'), badJson.stderr);
  const unknown = await run(['nope']);
  assert.equal(unknown.code, 2);
  assert.ok(unknown.stderr.includes('未知命令'));
});

// ---------------------------------------------------------------- pick
test('pick: 写入记录；非法序号报错', async () => {
  const dir = await tmp();
  const file = await writeCandidates(dir, await loadFixture());
  const roll = await run(['roll', '--file', file, '--dir', dir, '--key', 'pick-001']);
  assert.equal(roll.code, 0, roll.stderr);

  const ok = await run(['pick', '--file', file, '--index', '2', '--dir', dir]);
  assert.equal(ok.code, 0, ok.stderr);
  assert.ok(ok.stdout.includes('已记录改向：#2'), ok.stdout);
  const store = await readBuilds(dir);
  assert.equal(store.builds.length, 1, 'pick 不应新增记录');
  assert.equal(store.builds[0].picked, 2);

  const again = await run(['pick', '--file', file, '--index', '3', '--dir', dir]);
  assert.equal(again.code, 0, again.stderr);
  assert.ok(again.stdout.includes('覆盖此前改向 #2'), again.stdout);
  assert.equal((await readBuilds(dir)).builds[0].picked, 3);

  for (const bad of ['0', '-1', '9', 'abc', '']) {
    const r = await run(['pick', '--file', file, '--index', bad, '--dir', dir]);
    assert.equal(r.code, 2, '--index ' + JSON.stringify(bad) + ' 应退出码 2，实际 ' + r.code + ' / ' + r.stdout);
    assert.ok(r.stderr.includes('--index'), '--index ' + JSON.stringify(bad) + '：' + r.stderr);
  }
  assert.equal((await readBuilds(dir)).builds[0].picked, 3, '非法 pick 不应改动记录');

  const empty = await tmp();
  const noRecord = await run(['pick', '--file', file, '--index', '1', '--dir', empty]);
  assert.equal(noRecord.code, 2);
  assert.ok(noRecord.stderr.includes('还没有抽签'), noRecord.stderr);
});

// ---------------------------------------------------------------- recent
test('recent: 输出最近记录；无记录时有提示', async () => {
  const empty = await tmp();
  const none = await run(['recent', '--dir', empty]);
  assert.equal(none.code, 0, none.stderr);
  assert.ok(none.stdout.includes('还没有抽签记录'), none.stdout);

  const dir = await tmp();
  const file = await writeCandidates(dir, await loadFixture());
  await run(['roll', '--file', file, '--dir', dir, '--key', 'r-001']);
  await run(['roll', '--file', file, '--dir', dir, '--key', 'r-002']);
  const two = await run(['recent', '--dir', dir, '--limit', '2']);
  assert.equal(two.code, 0, two.stderr);
  const lines = two.stdout.trim().split('\n');
  assert.equal(lines.length, 3, '应 1 行表头 + 2 条记录：' + two.stdout);
  assert.ok(lines[0].includes('最近 2 条'));
  assert.ok(lines[1].includes('r-002') && lines[2].includes('r-001'), '应新到旧：' + two.stdout);
  for (const needle of ['为独立咖啡馆主理人做的会员复购小程序', '抽中 #', '未改向', '材料族', '纸面 ', '标题字 ', '强调色带 ', '投入 ']) {
    assert.ok(two.stdout.includes(needle), 'recent 缺：' + needle + '\n' + two.stdout);
  }

  await run(['pick', '--file', file, '--index', '5', '--dir', dir]);
  const after = await run(['recent', '--dir', dir, '--limit', '1']);
  assert.ok(after.stdout.includes('已改向 → #5'), after.stdout);
  assert.equal(after.stdout.trim().split('\n').length, 2, '--limit 1 应只留 1 条：' + after.stdout);

  const badLimit = await run(['recent', '--dir', dir, '--limit', '0']);
  assert.equal(badLimit.code, 2);
  assert.ok(badLimit.stderr.includes('--limit'));
});

// ---------------------------------------------------------------- 示意图
test('示意图：单文件生成、含全部候选、零外部资源、深浅文字自动切换', async () => {
  const dir = await tmp();
  const data = await loadFixture();
  const file = await writeCandidates(dir, data);
  const r = await run(['roll', '--file', file, '--dir', dir, '--key', 'html-001']);
  assert.equal(r.code, 0, r.stderr);
  const htmlPath = path.join(dir, '.vismith', 'direction-cards.html');
  const html = await fs.readFile(htmlPath, 'utf8');

  for (const c of data.candidates) {
    assert.ok(html.includes(c.title), '示意图缺候选：' + c.title);
    assert.ok(html.includes(c.skeleton), '示意图缺骨架：' + c.title);
  }
  for (const needle of ['抽中', '模型首选', '想换请回复序号', '第一联想，仅记录', data.first_idea, ...data.rut]) {
    assert.ok(html.includes(needle), '示意图缺：' + needle);
  }
  assert.ok(!/<script/i.test(html), '示意图不应含 script');
  assert.ok(!/<link/i.test(html), '示意图不应外链样式');
  assert.ok(!/https?:\/\//i.test(html), '示意图不应有远程资源');
  assert.ok(!/url\(/i.test(html), '示意图不应有 url()');
  assert.ok(html.includes('#F6F1E7'), '纸面色应成为卡片底色');
  assert.ok(html.includes('background:#0E1116'), '非法/关键字色应退回中性色之外仍可解析 #hex');
  // 深色纸面用浅字、浅色纸面用深字
  assert.ok(/background:#0E1116;color:#FAFAF7/.test(html), '深底应切浅字');
  assert.ok(/background:#F6F1E7;color:#141414/.test(html), '浅底应用深字');
});

test('示意图：标题中的 <script> 被转义，display_font 不能注入 CSS', async () => {
  const dir = await tmp();
  const data = await loadFixture();
  data.candidates[0].title = '<script>alert(1)</script>';
  data.candidates[0].display_font = 'serif; } body { display:none } url(https://evil.example/x.css)';
  const file = await writeCandidates(dir, data);
  const r = await run(['roll', '--file', file, '--dir', dir, '--key', 'xss-001']);
  assert.equal(r.code, 0, r.stderr);
  const html = await fs.readFile(path.join(dir, '.vismith', 'direction-cards.html'), 'utf8');
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), '标题应被 HTML 转义：' + html.slice(0, 400));
  assert.ok(!/<script/i.test(html), '不应出现未转义的 <script');
  assert.ok(!/url\(/i.test(html) && !/evil\.example/i.test(html), 'display_font 不应带出外链');
  assert.ok(!/\{ display:none/.test(html), 'display_font 不应注入 CSS 声明');
});

test('示意图：被指派卡通栏置顶、其余候选按原顺序在下一行；摘要条时间戳不带毫秒', async () => {
  const dir = await tmp();
  const data = await loadFixture();
  const file = await writeCandidates(dir, data);
  const r = await run(['roll', '--file', file, '--dir', dir, '--key', 'layout-001']);
  assert.equal(r.code, 0, r.stderr);
  const idx = assignedOf(r.stdout);
  const html = await fs.readFile(path.join(dir, '.vismith', 'direction-cards.html'), 'utf8');
  const heroPos = html.indexOf('class="card hero hit"');
  const gridPos = html.indexOf('class="grid"');
  assert.ok(heroPos > 0, '应有通栏的被指派卡');
  assert.ok(gridPos > heroPos, '被指派卡应排在候选网格之前');
  assert.ok(html.slice(heroPos, gridPos).includes(data.candidates[idx - 1].title), '被指派卡应显示被指派标题');
  const below = html.slice(gridPos);
  data.candidates.forEach((c, i) => {
    if (i + 1 === idx) assert.ok(!below.includes(c.title), '被指派卡不应在下方网格重复：' + c.title);
    else assert.ok(below.includes(c.title), '其余候选应在下方网格：' + c.title);
  });
  const order = data.candidates.filter((_, i) => i + 1 !== idx).map((c) => below.indexOf(c.title));
  assert.deepEqual(order, [...order].sort((a, b) => a - b), '其余候选应按原顺序排列：' + order.join(','));
  const stamp = /（key [^，]*，([^）]*)）/.exec(html);
  assert.ok(stamp, '摘要条应含 key 与时间戳');
  assert.match(stamp[1], /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/, '摘要条时间戳应形如 2026-11-29T14:18:10Z，实际：' + stamp[1]);
});

test('字体回退：按 display_class 在自带栈后追加本地中文字族与字形处理（零外部资源）', () => {
  // 纯函数：回退族插在栈尾 generic 之前；已有的族不重复；ui-monospace 不被当成 generic；sans/condensed 保留原栈
  assert.equal(fontFamilyFor('"Noto Serif SC", "Songti SC", serif', 'text-serif'), '"Noto Serif SC", "Songti SC", "SimSun", "STSong", "Noto Serif CJK SC", serif');
  assert.equal(fontFamilyFor('"Kaiti SC", cursive', 'handwritten'), '"Kaiti SC", "KaiTi", "STKaiti", cursive');
  assert.equal(fontFamilyFor('serif', 'high-contrast-serif'), '"Songti SC", "SimSun", "STSong", "Noto Serif CJK SC", serif');
  assert.equal(fontFamilyFor('"JetBrains Mono", ui-monospace', 'mono'), '"JetBrains Mono", ui-monospace, "Sarasa Mono SC", "Noto Sans Mono CJK SC", "FangSong", "NSimSun", monospace');
  assert.equal(fontFamilyFor('"PingFang SC", sans-serif', 'sans'), '"PingFang SC", sans-serif');
  assert.equal(fontFamilyFor('"Oswald", sans-serif', 'condensed'), '"Oswald", sans-serif');

  // 渲染：字重 / 横向压缩随 display_class 落到 style；style 内的双引号已转义
  const mk = (display_class, display_font) => ({
    title: 'T-' + display_class, family: 'f', idea: 'i', paper: '#FFFFFF', display_font, accent: '#000000',
    skeleton: 's', paper_tone: 'light', paper_hue: 'neutral', display_class, accent_band: 'none', commitment: 'committed'
  });
  const html = renderCards({ brief: 'b', first_idea: 'x', rut: ['r'], candidates: [
    mk('text-serif', 'Georgia, serif'),
    mk('high-contrast-serif', 'Didot, serif'),
    mk('sans', '"PingFang SC", sans-serif'),
    mk('condensed', 'Oswald, sans-serif'),
    mk('mono', '"JetBrains Mono", monospace'),
    mk('black-display', '"Archivo Black", sans-serif'),
    mk('handwritten', 'Caveat, cursive')
  ] }, 3, 'k', '2026-11-29T14:18:10.123Z');
  assert.match(html, /font-family:Georgia, &quot;Songti SC&quot;, &quot;SimSun&quot;, &quot;STSong&quot;, &quot;Noto Serif CJK SC&quot;, serif"/, 'text-serif 只补回退、不加字重');
  assert.match(html, /font-family:Didot, &quot;Songti SC&quot;, &quot;SimSun&quot;, &quot;STSong&quot;, &quot;Noto Serif CJK SC&quot;, serif;font-weight:700"/);
  assert.match(html, /font-family:&quot;PingFang SC&quot;, sans-serif"/, 'sans 保留原栈');
  assert.match(html, /font-family:Oswald, sans-serif;font-weight:700;transform:scaleX\(0\.8\);transform-origin:left"/);
  assert.match(html, /font-family:&quot;JetBrains Mono&quot;, &quot;Sarasa Mono SC&quot;, &quot;Noto Sans Mono CJK SC&quot;, &quot;FangSong&quot;, &quot;NSimSun&quot;, monospace"/);
  assert.match(html, /font-family:&quot;Archivo Black&quot;, sans-serif;font-weight:900"/);
  assert.match(html, /font-family:Caveat, &quot;Kaiti SC&quot;, &quot;KaiTi&quot;, &quot;STKaiti&quot;, cursive"/);
  assert.ok(html.includes('2026-11-29T14:18:10Z') && !html.includes('.123Z'), '摘要条时间戳应去掉毫秒');
});

// ---------------------------------------------------------------- 记录健壮性
test('记录：损坏时明确报错且不覆盖原文件', async () => {
  const dir = await tmp();
  const file = await writeCandidates(dir, await loadFixture());
  await fs.mkdir(path.join(dir, '.vismith'), { recursive: true });
  const record = path.join(dir, '.vismith', 'builds.json');

  await fs.writeFile(record, '{ not json', 'utf8');
  const broken = await run(['roll', '--file', file, '--dir', dir, '--key', 'c-001']);
  assert.equal(broken.code, 2);
  assert.ok(broken.stderr.includes('记录文件损坏'), broken.stderr);
  assert.equal(await fs.readFile(record, 'utf8'), '{ not json', '损坏文件不应被覆盖');
  await assert.rejects(fs.access(path.join(dir, '.vismith', 'direction-cards.html')), '记录写不进去时不应留下示意图');

  await fs.writeFile(record, '{"version":1,"builds":{}}', 'utf8');
  const wrongShape = await run(['recent', '--dir', dir]);
  assert.equal(wrongShape.code, 2);
  assert.ok(wrongShape.stderr.includes('格式不对'), wrongShape.stderr);

  await fs.writeFile(record, '{"version":99,"builds":[]}', 'utf8');
  const wrongVersion = await run(['recent', '--dir', dir]);
  assert.equal(wrongVersion.code, 2);
  assert.ok(wrongVersion.stderr.includes('版本不支持'), wrongVersion.stderr);
});

// ---------------------------------------------------------------- help
test('--help：中文列出候选 JSON 格式、标签取值与校验规则', async () => {
  const r = await run(['--help']);
  assert.equal(r.code, 0, r.stderr);
  for (const needle of ['candidates.json 格式', '"paper_tone"', 'high-contrast-serif', 'black-display', '校验规则', 'restrained', 'skeleton 互不相同', 'builds.json', 'direction-cards.html', '本地可用的中文字族', '不加载远程字体']) {
    assert.ok(r.stdout.includes(needle), '--help 缺：' + needle);
  }
  const noArgs = await run([]);
  assert.equal(noArgs.code, 2);
  assert.ok(noArgs.stderr.includes('roll'), '无命令时应打印用法');
});
