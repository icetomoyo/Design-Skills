import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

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
