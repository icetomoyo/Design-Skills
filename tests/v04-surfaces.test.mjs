import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { findBrowser } from '../vismith/scripts/capture.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const SCRIPTS = path.join(ROOT, 'vismith', 'scripts');

const EXPECTED_SURFACES = [
  'clean-layered',
  'neumorphism',
  'tactile-hardware',
  'glassmorphism',
  'neobrutalism',
  'claymorphism',
  'paper-cut',
  'candy-arcade',
  'risograph-bauhaus',
  'retro-os',
  'e-ink-paper',
  'crt-synth'
];

const ALLOWED_TEXTURE_KINDS = new Set([
  'none',
  'noise',
  'halftone',
  'bayer',
  'scanline',
  'graticule',
  'grain'
]);

const EXTERNAL_URL_RE = /https?:\/\/|url\(\s*(?!['"]?(?:data:image\/svg\+xml|#|%23))/i;
const SVG_XMLNS_RE = /xmlns=(?:'|"|%27|%22)?http:\/\/www\.w3\.org\/2000\/svg(?:'|"|%27|%22)?/gi;
const CSS_DECL_RE = /^[a-z-]+\s*:\s*[^;{}]+(?:;\s*[a-z-]+\s*:\s*[^;{}]+)*;?\s*$/i;

function hasExternalUrl(str) {
  return EXTERNAL_URL_RE.test(String(str || '').replace(SVG_XMLNS_RE, ''));
}

function runScript(script, args, opts = {}) {
  const res = spawnSync(process.execPath, [path.join(SCRIPTS, script), ...args], {
    cwd: opts.cwd || ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  });
  return { code: res.status ?? 1, stdout: String(res.stdout || ''), stderr: String(res.stderr || '') };
}

test('v0.4 #6: surfaces.json 升级至 version 2 且 contract.mjs surfaces --json 返回全部 12 套完整 v1+v2 工艺字段', async () => {
  const rawSurfaces = JSON.parse(await fs.readFile(path.join(ROOT, 'vismith', 'assets', 'surfaces.json'), 'utf8'));
  const rawPalettes = JSON.parse(await fs.readFile(path.join(ROOT, 'vismith', 'assets', 'palettes.json'), 'utf8'));
  const paletteById = new Map(rawPalettes.palettes.map((p) => [p.id, p]));

  assert.equal(rawSurfaces.version, 2, 'surfaces.json 顶层 version 必须升级为 2');

  const cliRes = runScript('contract.mjs', ['surfaces', '--json']);
  assert.equal(cliRes.code, 0, cliRes.stderr);
  const list = JSON.parse(cliRes.stdout);
  assert.equal(list.length, 12, 'surfaces --json 必须返回 12 套表面材质');

  const ids = list.map((s) => s.id);
  for (const expectedId of EXPECTED_SURFACES) {
    assert.ok(ids.includes(expectedId), `缺少表面材质 ${expectedId}`);
  }
  assert.equal(list.filter((s) => s.default_eligible).length, 1, '仅 clean-layered 为 default_eligible');
  assert.equal(list.find((s) => s.id === 'clean-layered').default_eligible, true);

  for (const s of list) {
    // 1. v1 向后兼容字段全部保留
    assert.ok(s.name && s.mood && s.summary, `${s.id}: 缺少 v1 基础元数据`);
    assert.ok(Array.isArray(s.supported_tones) && s.supported_tones.length >= 1, `${s.id}: 缺少 supported_tones`);
    for (const tone of s.supported_tones) {
      assert.ok(tone === 'light' || tone === 'dark', `${s.id}: 非法 tone "${tone}"`);
    }
    assert.ok(s.css_recipe && typeof s.css_recipe === 'object', `${s.id}: 缺少 css_recipe`);
    assert.equal(typeof s.css_recipe.allows_framed_shadow, 'boolean', `${s.id}: 缺少 css_recipe.allows_framed_shadow`);
    assert.ok(s.css_recipe.radius && typeof s.css_recipe.radius.sm === 'number' && typeof s.css_recipe.radius.md === 'number' && typeof s.css_recipe.radius.lg === 'number', `${s.id}: css_recipe.radius 不完整`);
    assert.equal(typeof s.css_recipe.shadow, 'string', `${s.id}: css_recipe.shadow 须为字符串`);
    assert.ok(Array.isArray(s.a11y_guardrails) && s.a11y_guardrails.length >= 2, `${s.id}: a11y_guardrails 至少 2 条`);
    assert.ok(Array.isArray(s.recommended_palettes) && s.recommended_palettes.length >= 1, `${s.id}: 缺少 recommended_palettes`);
    for (const pid of s.recommended_palettes) {
      const pal = paletteById.get(pid);
      assert.ok(pal, `${s.id}: recommended_palettes 引用了不存在的色板 ${pid}`);
      assert.ok(s.supported_tones.includes(pal.tone), `${s.id}: 推荐色板 ${pid}(tone=${pal.tone}) 与 supported_tones ${JSON.stringify(s.supported_tones)} 冲突`);
    }

    // 2. motion_character
    assert.ok(s.motion_character && typeof s.motion_character === 'object', `${s.id}: 缺少 motion_character`);
    assert.ok(Number.isFinite(s.motion_character.duration_ms) && s.motion_character.duration_ms >= 0, `${s.id}: motion_character.duration_ms 须为非负数字`);
    assert.ok(typeof s.motion_character.easing === 'string' && s.motion_character.easing.trim().length > 0, `${s.id}: 缺少 motion_character.easing`);
    assert.ok(typeof s.motion_character.press_transform === 'string' && s.motion_character.press_transform.trim().length > 0, `${s.id}: 缺少 motion_character.press_transform`);
    assert.ok(typeof s.motion_character.feel === 'string' && s.motion_character.feel.trim().length > 0, `${s.id}: 缺少 motion_character.feel`);

    // 3. css_tokens
    assert.ok(s.css_tokens && typeof s.css_tokens === 'object' && !Array.isArray(s.css_tokens), `${s.id}: 缺少 css_tokens`);
    const tokenEntries = Object.entries(s.css_tokens);
    assert.ok(tokenEntries.length >= 3, `${s.id}: css_tokens 至少包含 3 个 --surface-* 变量`);
    for (const [k, v] of tokenEntries) {
      assert.match(k, /^--surface-[a-z0-9-]+$/, `${s.id}: 非法 CSS 变量名 ${k}`);
      assert.ok(typeof v === 'string' && v.trim().length > 0, `${s.id}: ${k} 值不能为空`);
      assert.ok(!v.trim().endsWith(';'), `${s.id}: ${k} 值不应带尾分号`);
      assert.ok(!hasExternalUrl(v), `${s.id}: ${k} 禁止包含外链 URL`);
    }

    // 4. state_css
    assert.ok(s.state_css && typeof s.state_css === 'object', `${s.id}: 缺少 state_css`);
    for (const stateKey of ['card', 'button_hover', 'button_active', 'input_focus']) {
      const decl = s.state_css[stateKey];
      assert.ok(typeof decl === 'string' && decl.trim().length > 0, `${s.id}: 缺少 state_css.${stateKey}`);
      assert.ok(!/[{}]/.test(decl), `${s.id}: state_css.${stateKey} 应为纯声明片段，不含花括号`);
      assert.match(decl.trim(), CSS_DECL_RE, `${s.id}: state_css.${stateKey} 不是合法 CSS 声明：${decl}`);
      assert.ok(!hasExternalUrl(decl), `${s.id}: state_css.${stateKey} 禁止包含外链 URL`);
      const refs = decl.match(/--surface-[a-z0-9-]+/g) || [];
      for (const ref of refs) {
        assert.ok(Object.prototype.hasOwnProperty.call(s.css_tokens, ref), `${s.id}: state_css.${stateKey} 引用了未定义的变量 ${ref}`);
      }
    }

    // 5. surface_texture
    assert.ok(s.surface_texture && typeof s.surface_texture === 'object', `${s.id}: 缺少 surface_texture`);
    assert.ok(ALLOWED_TEXTURE_KINDS.has(s.surface_texture.kind), `${s.id}: 非法 surface_texture.kind "${s.surface_texture.kind}"`);
    assert.ok(typeof s.surface_texture.css_background === 'string' && s.surface_texture.css_background.trim().length > 0, `${s.id}: 缺少 surface_texture.css_background`);
    assert.ok(!hasExternalUrl(s.surface_texture.css_background), `${s.id}: surface_texture.css_background 必须 100% 离线，禁止外链 URL`);
    assert.ok(typeof s.surface_texture.opacity === 'number' && s.surface_texture.opacity >= 0 && s.surface_texture.opacity <= 1, `${s.id}: surface_texture.opacity 须在 [0, 1]`);
    if (s.surface_texture.kind === 'none') {
      assert.equal(s.surface_texture.css_background, 'none', `${s.id}: kind=none 时 css_background 应为 "none"`);
      assert.equal(s.surface_texture.opacity, 0, `${s.id}: kind=none 时 opacity 应为 0`);
    } else {
      assert.notEqual(s.surface_texture.css_background, 'none', `${s.id}: kind=${s.surface_texture.kind} 时须提供纯 CSS 或内联 SVG 背景`);
      assert.ok(s.surface_texture.opacity > 0, `${s.id}: kind=${s.surface_texture.kind} 时 opacity 须 > 0`);
    }

    // 6. typography_voice
    assert.ok(s.typography_voice && typeof s.typography_voice === 'object', `${s.id}: 缺少 typography_voice`);
    assert.ok(typeof s.typography_voice.character === 'string' && s.typography_voice.character.trim().length > 0, `${s.id}: 缺少 typography_voice.character`);
    assert.ok(typeof s.typography_voice.numeric_style === 'string' && s.typography_voice.numeric_style.trim().length > 0, `${s.id}: 缺少 typography_voice.numeric_style`);
    assert.match(s.typography_voice.suggested_pairing, /^[a-z0-9]+(?:-[a-z0-9]+)+$/, `${s.id}: typography_voice.suggested_pairing 须为语义 kebab-case ID`);

    // 7. control_physics
    assert.ok(s.control_physics && typeof s.control_physics === 'object', `${s.id}: 缺少 control_physics`);
    for (const cKey of ['dial_or_hero', 'slider_or_track', 'toggle_or_button']) {
      assert.ok(typeof s.control_physics[cKey] === 'string' && s.control_physics[cKey].trim().length > 0, `${s.id}: 缺少 control_physics.${cKey}`);
    }

    // 8. micro_details (2-4 signature items)
    assert.ok(Array.isArray(s.micro_details) && s.micro_details.length >= 2 && s.micro_details.length <= 4, `${s.id}: micro_details 须为 2-4 条标志性细节`);
    for (const item of s.micro_details) {
      assert.ok(typeof item === 'string' && item.trim().length > 0, `${s.id}: micro_details 不能含空项`);
    }
  }

  // 专项材质工艺约束检查（离线微纹理与扫描线透明度红线）
  const byId = new Map(list.map((s) => [s.id, s]));
  assert.notEqual(byId.get('paper-cut').surface_texture.kind, 'none', 'paper-cut 应携带离线纸纤维微纹理');
  assert.notEqual(byId.get('risograph-bauhaus').surface_texture.kind, 'none', 'risograph-bauhaus 应携带网点/印刷肌理');
  assert.notEqual(byId.get('e-ink-paper').surface_texture.kind, 'none', 'e-ink-paper 应携带 Bayer/点阵肌理');
  assert.notEqual(byId.get('crt-synth').surface_texture.kind, 'none', 'crt-synth 应携带示波器网格或扫描线肌理');
  assert.ok(byId.get('crt-synth').surface_texture.opacity <= 0.05, 'crt-synth 扫描线/网格透明度必须 <= 0.05');
});

test('v0.4 #6: contract.mjs surface <id> --json 返回完整 v2 对象，未知 id 退出码 2', () => {
  for (const id of EXPECTED_SURFACES) {
    const res = runScript('contract.mjs', ['surface', id, '--json']);
    assert.equal(res.code, 0, `${id} --json 失败: ${res.stderr}`);
    const obj = JSON.parse(res.stdout);
    assert.equal(obj.id, id);
    assert.ok(obj.motion_character && obj.css_tokens && obj.state_css && obj.surface_texture && obj.typography_voice && obj.control_physics && obj.micro_details, `${id} --json 缺少 v2 字段`);
  }

  const badText = runScript('contract.mjs', ['surface', 'nonexistent-surface-v2']);
  assert.equal(badText.code, 2, '未知 surface 文本模式应退出码 2');
  assert.match(badText.stderr, /未找到/);

  const badJson = runScript('contract.mjs', ['surface', 'nonexistent-surface-v2', '--json']);
  assert.equal(badJson.code, 2, '未知 surface --json 模式应退出码 2');
});

test('v0.4 #6: contract.mjs surface <id> 文本模式分节完整展示全部 v2 工艺配方', () => {
  for (const id of ['tactile-hardware', 'neumorphism', 'crt-synth', 'clean-layered']) {
    const jsonRes = runScript('contract.mjs', ['surface', id, '--json']);
    assert.equal(jsonRes.code, 0, jsonRes.stderr);
    const data = JSON.parse(jsonRes.stdout);

    const textRes = runScript('contract.mjs', ['surface', id]);
    assert.equal(textRes.code, 0, textRes.stderr);
    const out = textRes.stdout.trim();

    assert.ok(!out.startsWith('{'), `${id} 默认文本模式不应输出原始 JSON`);
    assert.ok(out.includes(data.id) && out.includes(data.name), `${id} 文本模式应展示 id 与名称`);
    assert.ok(out.includes(data.supported_tones.join(', ')) || data.supported_tones.every((t) => out.includes(t)), `${id} 文本模式应展示极性 supported_tones`);

    // 必须包含各个核心工艺分段的数据
    for (const tokenKey of Object.keys(data.css_tokens)) {
      assert.ok(out.includes(tokenKey), `${id} 文本模式应展示 CSS 变量 ${tokenKey}`);
    }
    for (const stateKey of ['card', 'button_hover', 'button_active', 'input_focus']) {
      assert.ok(out.includes(stateKey) && out.includes(data.state_css[stateKey]), `${id} 文本模式应展示 state_css.${stateKey}`);
    }
    assert.ok(out.includes(`${data.motion_character.duration_ms}ms`), `${id} 文本模式应展示动效时长`);
    assert.ok(out.includes(data.motion_character.easing), `${id} 文本模式应展示 easing`);
    assert.ok(out.includes(data.motion_character.press_transform), `${id} 文本模式应展示 press_transform`);
    assert.ok(out.includes(data.surface_texture.kind), `${id} 文本模式应展示纹理类型 surface_texture.kind`);
    assert.ok(out.includes(data.typography_voice.suggested_pairing), `${id} 文本模式应展示建议字体配对 suggested_pairing`);
    assert.ok(out.includes(data.typography_voice.numeric_style), `${id} 文本模式应展示数字排印风格`);
    assert.ok(out.includes(data.control_physics.dial_or_hero), `${id} 文本模式应展示 control_physics.dial_or_hero`);
    assert.ok(out.includes(data.control_physics.slider_or_track), `${id} 文本模式应展示 control_physics.slider_or_track`);
    assert.ok(out.includes(data.control_physics.toggle_or_button), `${id} 文本模式应展示 control_physics.toggle_or_button`);
    for (const detail of data.micro_details) {
      assert.ok(out.includes(detail), `${id} 文本模式应展示微细节 "${detail}"`);
    }
    for (const guard of data.a11y_guardrails) {
      assert.ok(out.includes(guard), `${id} 文本模式应展示无障碍护栏 "${guard}"`);
    }
  }
});

test('v0.4 #6: v2 surfaces.json 保持与 contract.mjs init --surface 与 validate 100% 兼容', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vismith-v04-surf-init-'));
  try {
    const initRes = runScript('contract.mjs', ['init', '--dir', dir, '--palette', 'obsidian-instrument', '--surface', 'tactile-hardware']);
    assert.equal(initRes.code, 0, initRes.stderr);
    const cPath = path.join(dir, '.vismith', 'contract.json');
    const valRes = runScript('contract.mjs', ['validate', cPath]);
    assert.equal(valRes.code, 0, valRes.stderr);
    const contract = JSON.parse(await fs.readFile(cPath, 'utf8'));
    assert.equal(contract.style.surface, 'tactile-hardware');
    assert.ok(contract.constraints.project.length >= 2);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

function runScriptAsync(script, args, opts = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(SCRIPTS, script), ...args], {
      cwd: opts.cwd || ROOT,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (c) => { stdout += c.toString('utf8'); });
    child.stderr.on('data', (c) => { stderr += c.toString('utf8'); });
    child.on('close', (code) => resolve({ code: code ?? 1, stdout, stderr }));
    child.on('error', (err) => resolve({ code: 1, stdout, stderr: String(err) }));
  });
}

function startLabServer(htmlPath) {
  return new Promise((resolve, reject) => {
    const absFile = path.resolve(htmlPath);
    const srv = http.createServer(async (req, res) => {
      try {
        const u = new URL(req.url, 'http://127.0.0.1');
        if (u.pathname === '/' || u.pathname === '/index.html') {
          const data = await fs.readFile(absFile);
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(data);
        } else {
          res.writeHead(404);
          res.end('Not Found');
        }
      } catch {
        res.writeHead(500);
        res.end('Error');
      }
    });
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      resolve({
        port: srv.address().port,
        close: () => new Promise((r) => srv.close(() => r()))
      });
    });
  });
}

test('v0.4 #7: eval/style-lab/index.html 存在、100% 离线零外链、支持全部 12 套表面 ID 且 README 画廊 12 张 PNG 齐全', async () => {
  const labPath = path.join(ROOT, 'eval', 'style-lab', 'index.html');
  const html = await fs.readFile(labPath, 'utf8');

  // 不应进入 vismith/ 发布包
  await assert.rejects(() => fs.access(path.join(ROOT, 'vismith', 'style-lab')), 'style-lab 不得放进 vismith/ 发布包');

  // 100% 离线零外链（允许标准 SVG xmlns 命名空间）
  assert.ok(!hasExternalUrl(html), 'eval/style-lab/index.html 必须 100% 离线，禁止外链字体/图片/CDN');
  assert.match(html, /data-style="clean-layered"/, '默认表面必须为 clean-layered');

  for (const id of EXPECTED_SURFACES) {
    assert.ok(html.includes(id), `eval/style-lab/index.html 应支持表面 ID "${id}"`);
    const imgPath = path.join(ROOT, 'docs', 'images', 'surfaces', `${id}.png`);
    const stat = await fs.stat(imgPath);
    assert.ok(stat.isFile() && stat.size > 10000, `docs/images/surfaces/${id}.png 必须存在且为有效截图`);
  }
});

test('v0.4 #7: Seam 3 — capture.mjs 对 eval/style-lab/index.html 全部 12 套 ?style=<id> 渲染实测 0 error', async (t) => {
  const labPath = path.join(ROOT, 'eval', 'style-lab', 'index.html');
  await fs.access(labPath);

  // 无浏览器降级保障（exit 0 + degraded）
  const deg = runScript('capture.mjs', [labPath, '--browser', 'none', '--json']);
  assert.equal(deg.code, 0, deg.stderr);
  assert.equal(JSON.parse(deg.stdout).status, 'degraded');

  const browser = await findBrowser();
  if (!browser) { t.skip('未安装本地 Chrome/Edge，跳过 Seam 3 渲染断言'); return; }

  const srv = await startLabServer(labPath);
  try {
    // 分批并发（每批 3 个）兼顾真实 CLI 隔离与合理测试耗时
    const batchSize = 3;
    for (let i = 0; i < EXPECTED_SURFACES.length; i += batchSize) {
      const batch = EXPECTED_SURFACES.slice(i, i + batchSize);
      const results = await Promise.all(batch.map(async (id) => {
        const url = `http://127.0.0.1:${srv.port}/index.html?style=${encodeURIComponent(id)}&clean=1`;
        const res = await runScriptAsync('capture.mjs', [url, '--no-shots', '--viewports', '1280x800', '--wait', '120', '--json']);
        return { id, res };
      }));
      for (const { id, res } of results) {
        assert.equal(res.code, 0, `capture.mjs [${id}] 退出码非 0: ${res.stderr}`);
        const data = JSON.parse(res.stdout);
        assert.equal(data.status, 'ok', `[${id}] capture 状态应为 ok`);
        const errs = (data.findings || []).filter((f) => f.severity === 'error');
        assert.equal(
          data.summary.error,
          0,
          `[${id}] 存在 ${data.summary.error} 个渲染 error: ${errs.map((e) => `${e.id}:${e.evidence.detail}`).join(' | ')}`
        );
      }
    }
  } finally {
    await srv.close();
  }
});
