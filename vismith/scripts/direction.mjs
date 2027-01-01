// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Vismith - 方向抽签（direction draw）。零依赖、确定性、可复现、可审计。
// 协议：模型列 5-6 个候选方向并按自己的偏好排序，脚本随机指派一个；指派序号恒 >= 3
//（模型最偏爱的前两个永不被默认选用），用户看示意图后回复序号即可改向。
// Commands: roll --file F [--dir D] [--key K] | pick --file F --index N [--dir D] | recent [--dir D] [--limit N]
import path from 'node:path';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { SKILL_ROOT, runMain } from './lib/cli.mjs';
import {
  getValidProductTypes,
  normalizeProductType,
  isValidProductType,
  isDenseProductType,
  evaluateSurfaceForProductType
} from './lib/surface-guard.mjs';

const SURFACES_PATH = path.join(SKILL_ROOT, 'assets', 'surfaces.json');
const PALETTES_PATH = path.join(SKILL_ROOT, 'assets', 'palettes.json');
let _surfaceMap = null;
let _paletteMap = null;

function getSurfaceMap() {
  if (!_surfaceMap) {
    const raw = JSON.parse(fsSync.readFileSync(SURFACES_PATH, 'utf8'));
    _surfaceMap = new Map((Array.isArray(raw.surfaces) ? raw.surfaces : []).map((s) => [s.id, s]));
  }
  return _surfaceMap;
}

function getPaletteMap() {
  if (!_paletteMap) {
    const raw = JSON.parse(fsSync.readFileSync(PALETTES_PATH, 'utf8'));
    _paletteMap = new Map((Array.isArray(raw.palettes) ? raw.palettes : []).map((p) => [p.id, p]));
  }
  return _paletteMap;
}

const BUILD_DIR = '.vismith';
const BUILDS_FILE = 'builds.json';
const CARDS_FILE = 'direction-cards.html';
const RECORD_VERSION = 1;
const MIN_CANDIDATES = 5;
const MAX_CANDIDATES = 6; // 上限 6：paper_tone 只有三个取值且每个取值最多 2 次，7 个候选必然违反轴约束
const MAX_PER_FAMILY = 2;
const MAX_PER_AXIS_VALUE = 2;
const FIRST_ASSIGNABLE = 3;
const DEFAULT_RECENT_LIMIT = 3;

// 候选必填字段（全部非空字符串）；另支持可选字段 surface（引用 assets/surfaces.json）与 palette（引用 assets/palettes.json）
export const CANDIDATE_FIELDS = ['title', 'family', 'idea', 'paper', 'display_font', 'accent', 'skeleton', 'paper_tone', 'paper_hue', 'display_class', 'accent_band', 'commitment'];
// 受控多样性轴（display_class / accent_band 同取值 <= 2；paper_hue 仅对非 neutral 取值限 <= 2，允许全部采用高级中性画布；不再限制 restrained 数量）
const STRICT_AXIS_FIELDS = ['display_class', 'accent_band'];
// 标签取值表：写进 --help，也用于校验模型有没有自造取值
const TAG_VALUES = {
  paper_tone: ['light', 'dark', 'saturated'],
  paper_hue: ['neutral', 'yellow', 'orange', 'red', 'green', 'cyan', 'blue', 'violet', 'multi'],
  display_class: ['high-contrast-serif', 'text-serif', 'sans', 'condensed', 'mono', 'black-display', 'handwritten'],
  accent_band: ['none', 'red-orange', 'yellow', 'green', 'cyan', 'blue', 'violet', 'multi'],
  commitment: ['restrained', 'committed', 'full-palette', 'drenched']
};
// 记录里每个候选保留的字段
const RECORD_CANDIDATE_FIELDS = ['title', 'family', 'paper_tone', 'paper_hue', 'display_class', 'accent_band', 'commitment'];

const PAPER_NEUTRAL = '#F2EFE9';
const PAPER_LIGHT = '#FBFAF7';
const PAPER_DARK = '#15171A';
const TEXT_DARK = '#141414';
const TEXT_LIGHT = '#FAFAF7';
const SWATCH_FALLBACK = '#8A8578';

class DirectionError extends Error {
  constructor(message, exitCode) {
    super(message);
    this.name = 'DirectionError';
    this.exitCode = exitCode === undefined ? 2 : exitCode;
  }
}

// ---------------------------------------------------------------- help
function usage() {
  return [
    'Vismith 方向抽签：列出候选方向并按偏好排序，脚本随机指派一个（序号恒 >= 3，模型最偏爱的前两个永不被默认选用）。',
    '',
    '用法：',
    '  node scripts/direction.mjs roll --file <candidates.json> [--dir <项目目录>] [--key <复现用种子>] [--register plain|safer|bolder] [--tone light|dark] [--product-type <类别>]',
    '  node scripts/direction.mjs pick --file <candidates.json> --index <N> [--dir <项目目录>]',
    '  node scripts/direction.mjs recent [--dir <项目目录>] [--limit 3]',
    '  node scripts/direction.mjs --help',
    '',
    'candidates.json 格式：',
    '{',
    '  "brief": "一句话：产品为谁做什么",',
    '  "first_idea": "不加思考会做的那个方向（只记录，不参与抽签）",',
    '  "rut": ["这个品类永远会出的页面", "它可预测的反面", "brief 的字面联想"],',
    '  "candidates": [',
    '    {',
    '      "title": "方向标题",',
    '      "family": "材料族（自由文本，如 纸/织物/金属/屏幕/自然）",',
    '      "idea": "来自受众世界的哪个真实素材，为何能承载产品机制",',
    '      "paper": "纸面色，#hex 或 dark/light 加描述",',
    '      "display_font": "标题字 font-family 栈（栈里要带本地可用的中文字族作回退；零外部资源，不加载远程字体）",',
    '      "accent": "强调色，#hex 或色相描述",',
    '      "skeleton": "首屏骨架（自由文本）",',
    '      "paper_tone": "light | dark | saturated",',
    '      "paper_hue": "neutral | yellow | orange | red | green | cyan | blue | violet | multi",',
    '      "display_class": "high-contrast-serif | text-serif | sans | condensed | mono | black-display | handwritten",',
    '      "accent_band": "none | red-orange | yellow | green | cyan | blue | violet | multi",',
    '      "commitment": "restrained | committed | full-palette | drenched"',
    '    }',
    '  ]',
    '}',
    '',
    '标签取值：',
    ...Object.keys(TAG_VALUES).map((k) => '  ' + k + '：' + TAG_VALUES[k].join(' | ')),
    '',
    '校验规则（任一不满足即退出码 2，不抽签）：',
    '  1. candidates 数量 ' + MIN_CANDIDATES + '-' + MAX_CANDIDATES + ' 个；每个候选 ' + CANDIDATE_FIELDS.length + ' 个字段齐全且非空（可另附 surface / palette 字段分别引用 surfaces.json / palettes.json，并须与 paper_tone 极性兼容）',
    '  2. 同一 family 出现 <= ' + MAX_PER_FAMILY + ' 次',
    '  3. display_class / accent_band 同取值各 <= ' + MAX_PER_AXIS_VALUE + ' 次；paper_hue 非 neutral 色相各 <= ' + MAX_PER_AXIS_VALUE + ' 次（允许全部用 neutral 中性画布与 restrained 克制用色）',
    '  4. skeleton 互不相同；若填了 palette 字段则彼此不重复；若指定 --tone light|dark 则全部候选须匹配该明暗极性',
    '',
    '抽签：被指派序号 = ' + FIRST_ASSIGNABLE + ' + floor(u × (n - 2))，u = SHA-256(key) 前 4 字节 / 4294967295，n 为候选数。',
    '      默认 key 随机生成并打印；同 key 同结果。',
    '记录：<项目目录>/' + BUILD_DIR + '/' + BUILDS_FILE + '（roll 追加一条；pick 把 picked 写进最近一条）',
    '示意图：<项目目录>/' + BUILD_DIR + '/' + CARDS_FILE + '（单文件、零外部资源）',
    '材质软护栏：指定 --product-type（或自动读取 <项目目录>/.vismith/contract.json）为高密度后台（admin-console / data-intensive）时，含模糊/非推荐材质仅输出温和提示与替代建议，不阻断抽签。'
  ].join('\n');
}

// ---------------------------------------------------------------- args
function parseArgs(argv) {
  const opts = { cmd: null, file: null, dir: process.cwd(), key: null, index: null, limit: null, register: 'plain', tone: null, productType: null, help: false };
  const rest = argv.slice();
  while (rest.length) {
    const a = rest.shift();
    if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--file') opts.file = expectValue(rest, '--file');
    else if (a === '--dir') opts.dir = expectValue(rest, '--dir');
    else if (a === '--key') opts.key = expectValue(rest, '--key');
    else if (a === '--index') opts.index = expectValue(rest, '--index');
    else if (a === '--limit') opts.limit = expectValue(rest, '--limit');
    else if (a === '--tone') {
      const t = expectValue(rest, '--tone').toLowerCase();
      if (!['light', 'dark'].includes(t)) throw new DirectionError('--tone 仅支持 light | dark，收到：' + t);
      opts.tone = t;
    }
    else if (a === '--product-type') {
      const pt = normalizeProductType(expectValue(rest, '--product-type'));
      if (!isValidProductType(pt)) {
        throw new DirectionError('--product-type 仅支持 ' + getValidProductTypes().join(' | ') + '，收到：' + pt);
      }
      opts.productType = pt;
    }
    else if (a === '--register') {
      const r = expectValue(rest, '--register').toLowerCase();
      if (!['plain', 'safer', 'bolder'].includes(r)) throw new DirectionError('--register 仅支持 plain | safer | bolder，收到：' + r);
      opts.register = r;
    }
    else if (a.startsWith('-') && a !== '-') throw new DirectionError('未知参数：' + a + '\n' + usage());
    else if (opts.cmd === null) opts.cmd = a;
    else throw new DirectionError('多余的参数：' + a + '\n' + usage());
  }
  return opts;
}

function expectValue(rest, flag) {
  const v = rest.shift();
  if (v === undefined || (v.startsWith('-') && !/^-?\d+$/.test(v))) {
    throw new DirectionError(flag + ' 后面缺少取值\n' + usage());
  }
  return v;
}

// ---------------------------------------------------------------- validation
function isNonEmptyString(v) { return typeof v === 'string' && v.trim().length > 0; }
function normTag(v) { return String(v).trim(); }
function normKey(v) { return String(v).trim().replace(/\s+/g, ' ').toLowerCase(); } // family 计数键：忽略大小写与空白

// 返回中文错误列表；空数组 = 通过
export function validateCandidates(input, opts) {
  const toneLock = opts && opts.tone ? String(opts.tone).toLowerCase() : null;
  const errors = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return ['candidates.json 必须是一个 JSON 对象（顶层含 brief / first_idea / rut / candidates）'];
  }
  if (!isNonEmptyString(input.brief)) errors.push('顶层 brief 缺失或为空（一句话：产品为谁做什么）');
  if (!isNonEmptyString(input.first_idea)) errors.push('顶层 first_idea 缺失或为空（不加思考会做的那个方向）');
  if (!Array.isArray(input.rut) || input.rut.length === 0 || input.rut.some((x) => !isNonEmptyString(x))) {
    errors.push('顶层 rut 必须是非空字符串数组（至少一条，说明这个品类躲不开什么）');
  }
  const list = input.candidates;
  if (!Array.isArray(list)) {
    errors.push('顶层 candidates 必须是数组');
    return errors;
  }
  if (list.length < MIN_CANDIDATES || list.length > MAX_CANDIDATES) {
    errors.push('候选数量：需要 ' + MIN_CANDIDATES + '-' + MAX_CANDIDATES + ' 个，实际 ' + list.length + ' 个');
  }
  const label = (c, i) => '候选 #' + (i + 1) + (c && isNonEmptyString(c.title) ? '「' + c.title.trim() + '」' : '');
  const valid = [];
  list.forEach((c, i) => {
    if (!c || typeof c !== 'object' || Array.isArray(c)) {
      errors.push('候选 #' + (i + 1) + '：不是 JSON 对象');
      return;
    }
    const at = label(c, i);
    let ok = true;
    for (const f of CANDIDATE_FIELDS) {
      if (!isNonEmptyString(c[f])) { errors.push(at + '：字段 ' + f + ' 缺失或为空'); ok = false; }
    }
    for (const f of Object.keys(TAG_VALUES)) {
      if (!isNonEmptyString(c[f])) continue; // 缺失已在上面报过
      const v = normTag(c[f]);
      if (!TAG_VALUES[f].includes(v)) {
        errors.push(at + '：' + f + ' 取值 "' + v + '" 不在允许范围（' + TAG_VALUES[f].join(' | ') + '）');
        ok = false;
      }
    }
    const tone = isNonEmptyString(c.paper_tone) ? normTag(c.paper_tone) : null;
    let surfObj = null;
    let palObj = null;
    if (c.surface !== undefined && c.surface !== null) {
      if (!isNonEmptyString(c.surface)) {
        errors.push(at + '：surface 必须是非空字符串');
        ok = false;
      } else {
        const sid = normTag(c.surface);
        const sMap = getSurfaceMap();
        surfObj = sMap.get(sid) || null;
        if (!surfObj) {
          errors.push(at + '：surface "' + sid + '" 不存在于 assets/surfaces.json');
          ok = false;
        } else if (tone === 'light' || tone === 'dark') {
          const supported = Array.isArray(surfObj.supported_tones) && surfObj.supported_tones.length ? surfObj.supported_tones : ['light', 'dark'];
          if (!supported.includes(tone)) {
            errors.push(at + '：surface "' + sid + '" 仅支持 [' + supported.join(', ') + ']，与 paper_tone "' + tone + '" 不兼容');
            ok = false;
          }
        }
      }
    }
    if (c.palette !== undefined && c.palette !== null) {
      if (!isNonEmptyString(c.palette)) {
        errors.push(at + '：palette 必须是非空字符串');
        ok = false;
      } else {
        const pid = normTag(c.palette);
        const pMap = getPaletteMap();
        palObj = pMap.get(pid) || null;
        if (!palObj) {
          errors.push(at + '：palette "' + pid + '" 不存在于 assets/palettes.json');
          ok = false;
        } else if ((tone === 'light' || tone === 'dark') && palObj.tone !== tone) {
          errors.push(at + '：palette "' + pid + '"（tone=' + palObj.tone + '）与 paper_tone "' + tone + '" 不兼容');
          ok = false;
        }
      }
    }
    if (surfObj && palObj) {
      const supported = Array.isArray(surfObj.supported_tones) && surfObj.supported_tones.length ? surfObj.supported_tones : ['light', 'dark'];
      if (!supported.includes(palObj.tone)) {
        errors.push(at + '：surface "' + surfObj.id + '" 仅支持 [' + supported.join(', ') + ']，与 palette "' + palObj.id + '"（tone=' + palObj.tone + '）不兼容');
        ok = false;
      }
    }
    if (ok) valid.push({ c, i });
  });
  if (!valid.length) return errors;

  // 同族 <= 2
  for (const [name, hits] of groupBy(valid, (x) => normKey(x.c.family))) {
    if (hits.length > MAX_PER_FAMILY) {
      errors.push('材料族「' + name + '」出现 ' + hits.length + ' 次，超过上限 ' + MAX_PER_FAMILY + '（' + hits.map((x) => '#' + (x.i + 1)).join('、') + '）');
    }
  }
  // display_class / accent_band 同取值 <= 2
  for (const f of STRICT_AXIS_FIELDS) {
    for (const [value, hits] of groupBy(valid, (x) => normTag(x.c[f]))) {
      if (hits.length > MAX_PER_AXIS_VALUE) {
        errors.push(f + '「' + value + '」出现 ' + hits.length + ' 次，超过上限 ' + MAX_PER_AXIS_VALUE + '（' + hits.map((x) => '#' + (x.i + 1)).join('、') + '）');
      }
    }
  }
  // paper_hue：非 neutral 色相各 <= 2（neutral 豁免，不再强逼候选填彩色背景）
  for (const [value, hits] of groupBy(valid, (x) => normTag(x.c.paper_hue))) {
    if (value !== 'neutral' && hits.length > MAX_PER_AXIS_VALUE) {
      errors.push('paper_hue「' + value + '」出现 ' + hits.length + ' 次，超过上限 ' + MAX_PER_AXIS_VALUE + '（' + hits.map((x) => '#' + (x.i + 1)).join('、') + '）');
    }
  }
  // paper_tone：指定 --tone 时锁死极性；未指定时至少覆盖 2 种明暗（避免全堆同一极性，但绝不强迫使用 saturated 强彩底）
  if (toneLock) {
    const mismatch = valid.filter((x) => normTag(x.c.paper_tone) !== toneLock);
    if (mismatch.length) {
      errors.push('已指定 --tone ' + toneLock + '，但 ' + mismatch.map((x) => '#' + (x.i + 1) + '(' + x.c.paper_tone + ')').join('、') + ' 不匹配');
    }
  } else {
    const toneGroups = groupBy(valid, (x) => normTag(x.c.paper_tone));
    if (toneGroups.length < 2) {
      errors.push('paper_tone 全部为「' + toneGroups[0][0] + '」，未指定 --tone 时建议至少包含浅/深两种明暗候选');
    }
  }
  // skeleton 互不相同
  for (const [value, hits] of groupBy(valid, (x) => normKey(x.c.skeleton))) {
    if (hits.length > 1) {
      errors.push('skeleton 重复：' + hits.map((x) => '#' + (x.i + 1)).join('、') + ' 都是「' + value.slice(0, 24) + '」');
    }
  }
  // 可选 palette 字段：若填写则彼此不重复
  const withPalette = valid.filter((x) => isNonEmptyString(x.c.palette));
  for (const [value, hits] of groupBy(withPalette, (x) => normKey(x.c.palette))) {
    if (hits.length > 1) {
      errors.push('palette 重复：' + hits.map((x) => '#' + (x.i + 1)).join('、') + ' 都是「' + value + '」');
    }
  }
  return errors;
}

function groupBy(items, keyOf) {
  const map = new Map();
  for (const it of items) {
    const k = keyOf(it);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(it);
  }
  return [...map.entries()];
}

function formatErrors(errors) {
  return '候选校验失败（' + errors.length + ' 处，未抽签）：\n' + errors.map((e) => '  - ' + e).join('\n');
}

// ---------------------------------------------------------------- draw
// u ∈ [0,1)：取 SHA-256(key) 的前 4 字节（big-endian 无符号整数）
export function computeU(key) {
  const digest = crypto.createHash('sha256').update(String(key), 'utf8').digest();
  const raw = digest.readUInt32BE(0) / 4294967295;
  // 分母与 4 字节最大值相同，u 理论上可恰为 1；收回上界，保证序号恒在 [3, n]
  return Math.min(raw, 0.9999999999999999);
}

export function assignedIndex(key, n, register) {
  const count = Number(n);
  if (!Number.isInteger(count) || count < MIN_CANDIDATES || count > MAX_CANDIDATES) {
    throw new DirectionError('候选数必须是 ' + MIN_CANDIDATES + '-' + MAX_CANDIDATES + ' 的整数，收到：' + n);
  }
  const reg = register || 'plain';
  const minIdx = reg === 'safer' ? 1 : (reg === 'bolder' ? Math.min(4, count) : FIRST_ASSIGNABLE);
  return minIdx + Math.floor(computeU(key) * (count - minIdx + 1));
}

// ---------------------------------------------------------------- record
async function readBuilds(dir) {
  const file = path.join(dir, BUILD_DIR, BUILDS_FILE);
  let raw;
  try {
    raw = await fs.readFile(file, 'utf8');
  } catch (e) {
    if (e && e.code === 'ENOENT') return { file, data: { version: RECORD_VERSION, builds: [] }, exists: false };
    throw new DirectionError('读不了记录文件：' + file + '（' + (e && e.message ? e.message : e) + '）');
  }
  let data;
  try {
    data = JSON.parse(raw.replace(/^\uFEFF/, ''));
  } catch (e) {
    throw new DirectionError('记录文件损坏：' + file + '（' + (e && e.message ? e.message : e) + '）。为免静默覆盖，请手动修复或移走该文件后重试。');
  }
  if (!data || typeof data !== 'object' || !Array.isArray(data.builds)) {
    throw new DirectionError('记录文件格式不对：' + file + '（缺 builds 数组）。为免静默覆盖，未改动原文件。');
  }
  if (data.version !== RECORD_VERSION) {
    throw new DirectionError('记录文件版本不支持：' + file + '（version ' + JSON.stringify(data.version) + '，本脚本只认 ' + RECORD_VERSION + '）。未改动原文件。');
  }
  return { file, data, exists: true };
}

// 先写临时文件再 rename，避免写一半留下损坏的记录
async function writeTextAtomic(file, text) {
  const tmp = file + '.tmp';
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(tmp, text, 'utf8');
  await fs.rename(tmp, file);
}

async function writeBuilds(file, data) {
  await writeTextAtomic(file, JSON.stringify(data, null, 2) + '\n');
}

// ---------------------------------------------------------------- candidates io
async function loadCandidates(file) {
  if (!file) throw new DirectionError('缺少 --file <candidates.json>\n' + usage());
  const abs = path.resolve(file);
  let raw;
  try {
    raw = await fs.readFile(abs, 'utf8');
  } catch (e) {
    throw new DirectionError('读不到候选文件：' + abs + (e && e.code === 'ENOENT' ? '（文件不存在）' : '（' + (e && e.message ? e.message : e) + '）'));
  }
  let data;
  try {
    data = JSON.parse(raw.replace(/^\uFEFF/, ''));
  } catch (e) {
    throw new DirectionError('候选文件不是合法 JSON：' + abs + '（' + (e && e.message ? e.message : e) + '）');
  }
  return { abs, data };
}

async function loadValidCandidates(file, opts) {
  const { abs, data } = await loadCandidates(file);
  const errors = validateCandidates(data, opts);
  if (errors.length) throw new DirectionError(formatErrors(errors));
  return { abs, data };
}

// ---------------------------------------------------------------- html
function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// display_font 进 style 属性：去掉注释、url()、URL 与能跳出声明的字符，防止 CSS 注入与外链
function safeFontStack(raw) {
  return String(raw === undefined || raw === null ? '' : raw)
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/url\s*\(/gi, '(')
    .replace(/(?:https?:)?\/\/\S*/gi, ' ')
    .replace(/[;{}<>\\@]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}

const GENERIC_TAIL_RE = /(?<![\w-])(serif|sans-serif|monospace|cursive|fantasy)\s*$/i;

// 按 display_class 给标题字补本地中文字族回退与字形处理（零外部资源，不加载远程字体）。
// 候选自带的拉丁字族本机多半没装、也不含中文字形，不补的话中文会全部掉到同一个系统字体。
// 回退族插在自带栈结尾的 generic 关键字之前：拉丁字形走自带栈，中文字形落到本地中文字族而不是系统默认。
const DISPLAY_CLASS_STYLE = {
  'text-serif': { fallback: ['Songti SC', 'SimSun', 'STSong', 'Noto Serif CJK SC'], generic: 'serif' },
  'high-contrast-serif': { fallback: ['Songti SC', 'SimSun', 'STSong', 'Noto Serif CJK SC'], generic: 'serif', weight: 700 },
  handwritten: { fallback: ['Kaiti SC', 'KaiTi', 'STKaiti'], generic: 'cursive' },
  mono: { fallback: ['Sarasa Mono SC', 'Noto Sans Mono CJK SC', 'FangSong', 'NSimSun'], generic: 'monospace' },
  condensed: { weight: 700, scaleX: 0.8 }, // 中文没有压缩字体：横向缩放模拟
  'black-display': { weight: 900 },
  sans: {}
};

function familyKey(name) {
  return String(name).trim().replace(/^["']+|["']+$/g, '').trim().toLowerCase();
}

export function fontFamilyFor(rawStack, displayClass) {
  const spec = DISPLAY_CLASS_STYLE[displayClass] || {};
  const stack = safeFontStack(rawStack);
  if (!spec.fallback) return stack;
  const present = new Set(stack.split(',').map(familyKey).filter(Boolean));
  let head = stack;
  let tail = '';
  const m = GENERIC_TAIL_RE.exec(stack);
  if (m) {
    head = stack.slice(0, m.index).replace(/[\s,]+$/, '');
    tail = m[1];
  }
  const parts = head ? [head] : [];
  const add = spec.fallback.filter((f) => !present.has(f.toLowerCase()));
  if (add.length) parts.push(add.map((f) => '"' + f + '"').join(', '));
  if (tail) parts.push(tail);
  else if (spec.generic && !present.has(spec.generic)) parts.push(spec.generic);
  return parts.join(', ');
}

// 标题字示例的 style：字体栈 + 按 display_class 的字重 / 横向压缩
function demoStyle(c) {
  const spec = DISPLAY_CLASS_STYLE[c.display_class] || {};
  const decls = ['font-family:' + fontFamilyFor(c.display_font, c.display_class)];
  if (spec.weight) decls.push('font-weight:' + spec.weight);
  if (spec.scaleX) decls.push('transform:scaleX(' + spec.scaleX + ')', 'transform-origin:left');
  return decls.join(';');
}

function hexToRgb(hex) {
  let s = String(hex || '').trim().replace(/^#/, '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
  return { r: parseInt(s.slice(0, 2), 16), g: parseInt(s.slice(2, 4), 16), b: parseInt(s.slice(4, 6), 16) };
}

function toHexRgb(rgb) {
  return '#' + [rgb.r, rgb.g, rgb.b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function luminance(rgb) {
  const f = (v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(rgb.r) + 0.7152 * f(rgb.g) + 0.0722 * f(rgb.b);
}

function contrastRatio(a, b) {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// 纸面色：#hex 优先；dark/light 关键字给中性深浅；其余一律退回中性色
function paperColor(raw) {
  const s = String(raw === undefined || raw === null ? '' : raw).trim();
  const m = /#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-fA-F])/.exec(s);
  if (m) {
    const rgb = hexToRgb(m[0]);
    if (rgb) return toHexRgb(rgb);
  }
  if (/^dark\b/i.test(s)) return PAPER_DARK;
  if (/^light\b/i.test(s)) return PAPER_LIGHT;
  return PAPER_NEUTRAL;
}

function accentColor(raw) {
  const m = /#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-fA-F])/.exec(String(raw || ''));
  if (!m) return null;
  const rgb = hexToRgb(m[0]);
  return rgb ? toHexRgb(rgb) : null;
}

// 底色与深/浅文字各算一次对比度，取更高的那个
function textColorOn(bgHex) {
  const bg = hexToRgb(bgHex) || hexToRgb(PAPER_NEUTRAL);
  const dark = hexToRgb(TEXT_DARK), light = hexToRgb(TEXT_LIGHT);
  return contrastRatio(bg, dark) >= contrastRatio(bg, light) ? TEXT_DARK : TEXT_LIGHT;
}

const PAGE_CSS = `
*{box-sizing:border-box}
body{margin:0;padding:20px 24px 24px;background:#12100E;color:#F3EFE8;font:14px/1.55 system-ui,-apple-system,"Segoe UI","Noto Sans SC","Microsoft YaHei",sans-serif}
.wrap{max-width:1360px;margin:0 auto}
h1{font-size:20px;line-height:1.3;margin:0 0 4px;font-weight:650}
.first-idea{color:#B9B2A6;font-size:12.5px;margin:0 0 4px}
.first-idea s{color:#8E877C}
.rut{margin:0;padding-left:18px;color:#CFC7BA;font-size:12.5px;line-height:1.45}
.hitline{margin:10px 0 12px;padding:8px 12px;border:1px solid #3A352F;border-radius:10px;background:#1B1815;font-size:13.5px;line-height:1.5}
.card{position:relative;display:flex;flex-direction:column;gap:8px;padding:14px 16px;border-radius:12px;border:1px solid rgba(0,0,0,.28)}
.card.hit{box-shadow:0 0 0 3px #FFD166,0 0 0 7px rgba(255,209,102,.22)}
.card.hero{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:8px 28px;padding:16px 18px 15px}
.card.hero>.head{grid-column:1/-1}
.hero .badge{font-size:12px;padding:3px 11px}
.col{display:flex;flex-direction:column;gap:8px;min-width:0}
.head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.no{font-size:12px;letter-spacing:.04em;opacity:.78;min-width:0;overflow-wrap:anywhere}
.hero .no{font-size:14px;opacity:.9}
.badges{display:flex;gap:6px;flex:none}
.demo{font-size:clamp(20px,2.4vw,27px);line-height:1.22;margin:2px 0 0;font-weight:400;overflow-wrap:anywhere}
.hero .demo{font-size:clamp(24px,2.4vw,36px);line-height:1.2}
.font-note{font-size:11.5px;line-height:1.5;opacity:.75;overflow-wrap:anywhere}
.idea,.skel{font-size:13px;margin:0;opacity:.9}
.hero .idea{font-size:14px}
.swatchrow{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.swatch{width:30px;height:30px;border-radius:8px;border:1px solid rgba(0,0,0,.35);flex:none}
.acc{font-size:12px;opacity:.85;overflow-wrap:anywhere}
.mini{display:flex;align-items:center;gap:8px;padding:7px 9px;border-radius:8px;border:1px solid currentColor;border-color:color-mix(in srgb,currentColor 18%,transparent)}
.mini-cta{font-size:11px;font-weight:650;padding:3px 9px;border-radius:6px;white-space:nowrap}
.mini-meta{font-size:10.5px;opacity:.75;margin-left:auto;white-space:nowrap}
.tags{display:flex;flex-wrap:wrap;gap:5px;margin-top:auto;padding-top:6px}
.tag{font-size:10.5px;line-height:1.5;border:1px solid currentColor;border-radius:999px;padding:1px 6px;opacity:.82;white-space:nowrap}
.badge{font-size:11px;font-weight:700;padding:2px 9px;border-radius:999px;background:#FFD166;color:#201A10;white-space:nowrap}
.badge.first{background:#7C9CF5;color:#0B1220}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;margin-top:14px}
footer{margin-top:14px;font-size:13px;color:#B9B2A6}
@media (max-width:900px){.card.hero{grid-template-columns:1fr}}
`.trim();

function cardOpen(c, extraClass) {
  const bg = paperColor(c.paper);
  return '<article class="card' + extraClass + '" style="background:' + bg + ';color:' + textColorOn(bg) + '">';
}

function headHtml(c, no, assignedIndex) {
  const badges = [];
  if (no === assignedIndex) badges.push('<span class="badge">抽中</span>');
  if (no === 1) badges.push('<span class="badge first">模型首选</span>');
  return '<div class="head"><div class="no">#' + no + ' ' + escapeHtml(c.title) + ' · 材料族 ' + escapeHtml(c.family) + '</div>'
    + (badges.length ? '<div class="badges">' + badges.join('') + '</div>' : '') + '</div>';
}

const demoHtml = (c, brief) => '<h2 class="demo" style="' + escapeHtml(demoStyle(c)) + '">' + escapeHtml(brief) + '</h2>';
const ideaHtml = (c) => '<p class="idea">' + escapeHtml(c.idea) + '</p>';
const skelHtml = (c) => '<p class="skel">骨架：' + escapeHtml(c.skeleton) + '</p>';
const tagsHtml = (c) => {
  const tags = ['纸面 ' + c.paper_tone, '色相 ' + c.paper_hue, '标题字 ' + c.display_class, '强调色带 ' + c.accent_band, '投入 ' + c.commitment];
  if (isNonEmptyString(c.surface)) tags.push('材质 ' + c.surface.trim());
  if (isNonEmptyString(c.palette)) tags.push('色板 ' + c.palette.trim());
  return '<div class="tags">' + tags.map((t) => '<span class="tag">' + escapeHtml(t) + '</span>').join('') + '</div>';
};

function swatchHtml(c) {
  const bgHex = paperColor(c.paper);
  const fgHex = textColorOn(bgHex);
  const accentHex = accentColor(c.accent);
  const ctaBg = accentHex || SWATCH_FALLBACK;
  const ctaFg = textColorOn(ctaBg);
  const textCR = contrastRatio(hexToRgb(bgHex), hexToRgb(fgHex)).toFixed(1);
  const ctaCR = contrastRatio(hexToRgb(ctaBg), hexToRgb(ctaFg)).toFixed(1);
  return '<div class="swatchrow"><span class="swatch" style="background:' + ctaBg + '"></span><span class="acc">强调色 ' + escapeHtml(c.accent) + '</span></div>'
    + '<div class="mini"><span class="mini-cta" style="background:' + ctaBg + ';color:' + ctaFg + '">主行动 CTA</span><span class="mini-meta">正文 ' + textCR + ':1 · 按钮 ' + ctaCR + ':1</span></div>';
}

// 其余候选的紧凑卡片
function cardHtml(c, i, assignedIndex, brief) {
  return [
    '    ' + cardOpen(c, ''),
    '      ' + headHtml(c, i + 1, assignedIndex),
    '      ' + demoHtml(c, brief),
    '      ' + ideaHtml(c),
    '      ' + swatchHtml(c),
    '      ' + skelHtml(c),
    '      ' + tagsHtml(c),
    '    </article>'
  ].join('\n');
}

// 被指派方向：通栏置顶。标题行横跨两栏（徽章贴右侧），下方左栏放大标题字示例，右栏素材句 / 强调色 / 骨架 / 标签
function heroHtml(c, no, brief) {
  return [
    '  ' + cardOpen(c, ' hero hit'),
    '    ' + headHtml(c, no, no),
    '    <div class="col">',
    '      ' + demoHtml(c, brief),
    '      <div class="font-note">标题字 ' + escapeHtml(c.display_class) + ' · ' + escapeHtml(safeFontStack(c.display_font)) + '</div>',
    '    </div>',
    '    <div class="col">',
    '      ' + ideaHtml(c),
    '      ' + swatchHtml(c),
    '      ' + skelHtml(c),
    '      ' + tagsHtml(c),
    '    </div>',
    '  </article>'
  ].join('\n');
}

// 单文件、零外部资源：无 <script>、无 <link>、无远程字体、无 url()
export function renderCards(input, assignedIndex, key, at) {
  const list = input.candidates || [];
  const assigned = list[assignedIndex - 1] || {};
  const stamp = String(at).replace(/\.\d+Z$/, 'Z'); // 摘要条时间戳不带毫秒
  const rest = list
    .map((c, i) => (i + 1 === assignedIndex ? '' : cardHtml(c, i, assignedIndex, input.brief)))
    .filter(Boolean)
    .join('\n');
  return [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>方向抽签示意 · ' + escapeHtml(input.brief) + '</title>',
    '<style>' + PAGE_CSS + '</style>',
    '</head>',
    '<body>',
    '<div class="wrap">',
    '  <h1>' + escapeHtml(input.brief) + '</h1>',
    '  <p class="first-idea"><s>' + escapeHtml(input.first_idea) + '</s>（第一联想，仅记录）</p>',
    '  <ul class="rut">' + (input.rut || []).map((r) => '<li>' + escapeHtml(r) + '</li>').join('') + '</ul>',
    '  <p class="hitline">抽中 <strong>#' + assignedIndex + ' ' + escapeHtml(assigned.title || '') + '</strong>（key ' + escapeHtml(key) + '，' + escapeHtml(stamp) + '）· 模型首选 #1 ' + escapeHtml(list[0] ? list[0].title : '') + '（仅供用户改向）</p>',
    heroHtml(assigned, assignedIndex, input.brief),
    '  <div class="grid">',
    rest,
    '  </div>',
    '  <footer>想换请回复序号</footer>',
    '</div>',
    '</body>',
    '</html>',
    ''
  ].join('\n');
}

// ---------------------------------------------------------------- commands
function quoteArg(s) { return '"' + String(s).replace(/"/g, '\\"') + '"'; }

async function readContractProductType(dir) {
  try {
    const raw = await fs.readFile(path.join(dir, BUILD_DIR, 'contract.json'), 'utf8');
    const parsed = JSON.parse(raw.replace(/^\uFEFF/, ''));
    const pt = normalizeProductType(parsed?.meta?.product_type);
    return isValidProductType(pt) ? pt : null;
  } catch {
    return null;
  }
}

async function cmdRoll(opts) {
  const { abs, data } = await loadValidCandidates(opts.file, { tone: opts.tone });
  const n = data.candidates.length;
  const key = opts.key ? String(opts.key) : crypto.randomBytes(8).toString('hex');
  const reg = opts.register || 'plain';
  const index = assignedIndex(key, n, reg);
  const assigned = data.candidates[index - 1];
  const first = data.candidates[0];
  const at = new Date().toISOString();
  const dir = path.resolve(opts.dir);
  const cardsFile = path.join(dir, BUILD_DIR, CARDS_FILE);
  const effectiveProductType = opts.productType || (await readContractProductType(dir));

  const surfaceWarnings = [];
  if (effectiveProductType && isDenseProductType(effectiveProductType)) {
    const sMap = getSurfaceMap();
    const allSurfaces = [...sMap.values()];
    data.candidates.forEach((c, i) => {
      if (!isNonEmptyString(c.surface)) return;
      const sid = normTag(c.surface);
      const surfObj = sMap.get(sid);
      if (!surfObj) return;
      const ev = evaluateSurfaceForProductType(surfObj, effectiveProductType, allSurfaces);
      if (ev.warning) {
        surfaceWarnings.push({
          no: i + 1,
          title: c.title,
          surface: sid,
          isAssigned: i + 1 === index,
          evaluation: ev
        });
      }
    });
  }

  const store = await readBuilds(dir);
  const record = {
    at,
    brief: data.brief,
    first_idea: data.first_idea,
    rut: data.rut,
    key,
    register: reg,
    assigned_index: index,
    assigned_title: assigned.title,
    ...(isNonEmptyString(assigned.surface) ? { assigned_surface: assigned.surface.trim() } : {}),
    ...(isNonEmptyString(assigned.palette) ? { assigned_palette: assigned.palette.trim() } : {}),
    candidates: data.candidates.map((c) => {
      const out = {};
      for (const f of RECORD_CANDIDATE_FIELDS) out[f] = c[f];
      if (isNonEmptyString(c.palette)) out.palette = c.palette.trim();
      if (isNonEmptyString(c.surface)) out.surface = c.surface.trim();
      return out;
    }),
    picked: null
  };
  store.data.builds.push(record);
  await writeBuilds(store.file, store.data);
  await writeTextAtomic(cardsFile, renderCards(data, index, key, at));

  console.log('方向抽签：' + n + ' 个候选（register=' + reg + (reg === 'plain' ? '，#1 为模型最偏爱，默认不会被抽中' : '') + '）');
  console.log('');
  data.candidates.forEach((c, i) => {
    console.log((i + 1) + '. ' + c.title + (i + 1 === index ? '   ← 抽中' : ''));
    const extras = [];
    if (isNonEmptyString(c.surface)) extras.push('材质 ' + c.surface.trim());
    if (isNonEmptyString(c.palette)) extras.push('色板 ' + c.palette.trim());
    console.log('   材料族 ' + c.family + ' · 纸面 ' + c.paper_tone + '/' + c.paper_hue + ' · 标题字 ' + c.display_class + ' · 强调色带 ' + c.accent_band + ' · 投入 ' + c.commitment + (extras.length ? ' · ' + extras.join(' · ') : ''));
  });
  console.log('');
  console.log('被指派：#' + index + ' ' + assigned.title + (isNonEmptyString(assigned.surface) ? ' [材质 ' + assigned.surface.trim() + ']' : '') + (isNonEmptyString(assigned.palette) ? ' [色板 ' + assigned.palette.trim() + ']' : ''));
  console.log('模型首选：#1 ' + first.title + '（仅供用户改向）');
  if (surfaceWarnings.length) {
    const sourceNote = opts.productType ? '' : '（来自 .vismith/contract.json）';
    for (const w of surfaceWarnings) {
      const role = w.isAssigned ? '当前被指派 ' : '';
      console.log('材质软提示（高密度类别 ' + effectiveProductType + sourceNote + '，不阻断抽签）：' + role + '#' + w.no + '「' + w.title + '」指定了 ' + w.surface + '——' + w.evaluation.reason + '；建议改用 ' + w.evaluation.alternatives.join(' / ') + '。');
    }
  }
  console.log('key：' + key);
  console.log('复现：node ' + quoteArg(fileURLToPath(import.meta.url)) + ' roll --file ' + quoteArg(abs) + ' --key ' + key + ' --dir ' + quoteArg(dir) + (opts.productType ? ' --product-type ' + opts.productType : ''));
  console.log('示意图：' + cardsFile);
  console.log('记录：' + store.file);
  console.log('下一步：把被指派方向写成五行并继续；用户回复序号即改向并用 pick 记录。');
  return 0;
}

function parseIndex(raw, n) {
  const s = String(raw === undefined || raw === null ? '' : raw).trim();
  if (!/^\d+$/.test(s)) throw new DirectionError('--index 需要是 1-' + n + ' 的整数，收到：' + (s || '（空）'));
  const v = parseInt(s, 10);
  if (v < 1 || v > n) throw new DirectionError('--index 超出范围：候选共 ' + n + ' 个，收到 #' + v);
  return v;
}

async function cmdPick(opts) {
  const { data } = await loadValidCandidates(opts.file);
  const n = data.candidates.length;
  const index = parseIndex(opts.index, n);
  const dir = path.resolve(opts.dir);
  const store = await readBuilds(dir);
  if (!store.data.builds.length) {
    throw new DirectionError('记录里还没有抽签（' + store.file + '）。请先运行 roll，再用 pick 记录用户改向。');
  }
  const last = store.data.builds[store.data.builds.length - 1];
  if (Array.isArray(last.candidates) && last.candidates.length !== n) {
    console.error('[warn] 候选文件有 ' + n + ' 个方向，但最近一条抽签记录有 ' + last.candidates.length + ' 个；序号含义可能不一致。');
  }
  const prev = last.picked;
  const chosen = data.candidates[index - 1];
  last.picked = index;
  if (isNonEmptyString(chosen.surface)) last.picked_surface = chosen.surface.trim();
  else delete last.picked_surface;
  if (isNonEmptyString(chosen.palette)) last.picked_palette = chosen.palette.trim();
  else delete last.picked_palette;
  await writeBuilds(store.file, store.data);
  console.log('已记录改向：#' + index + ' ' + chosen.title + (isNonEmptyString(chosen.surface) ? ' [材质 ' + chosen.surface.trim() + ']' : '') + '（原抽中 #' + last.assigned_index + ' ' + last.assigned_title + '）');
  if (prev !== null && prev !== undefined) console.log('（覆盖此前改向 #' + prev + '）');
  console.log('记录：' + store.file);
  return 0;
}

function parseLimit(raw) {
  if (raw === null || raw === undefined || raw === '') return DEFAULT_RECENT_LIMIT;
  const s = String(raw).trim();
  if (!/^\d+$/.test(s) || parseInt(s, 10) < 1) throw new DirectionError('--limit 需要正整数，收到：' + s);
  return parseInt(s, 10);
}

async function cmdRecent(opts) {
  const limit = parseLimit(opts.limit);
  const dir = path.resolve(opts.dir);
  const store = await readBuilds(dir);
  if (!store.data.builds.length) {
    console.log('还没有抽签记录（' + store.file + '）。运行 roll 抽第一条。');
    return 0;
  }
  const list = store.data.builds.slice(-limit).reverse(); // 新 -> 旧
  console.log('最近 ' + list.length + ' 条抽签记录（新到旧，记录文件 ' + store.file + '）：');
  list.forEach((b, i) => {
    const cands = Array.isArray(b.candidates) ? b.candidates : [];
    const assigned = cands[(b.assigned_index || 0) - 1] || {};
    const assignedSurface = assigned.surface || b.assigned_surface;
    const assignedPalette = assigned.palette || b.assigned_palette;
    const pickedCand = (b.picked !== null && b.picked !== undefined) ? (cands[b.picked - 1] || {}) : null;
    const pickedSurface = pickedCand ? (pickedCand.surface || b.picked_surface) : null;
    const picked = (b.picked === null || b.picked === undefined)
      ? '未改向'
      : ('已改向 → #' + b.picked + (pickedSurface ? ' [材质 ' + pickedSurface + ']' : ''));
    const t = (v) => (v === undefined || v === null || v === '') ? '-' : v;
    console.log((i + 1) + '. ' + b.at + ' | ' + b.brief + ' | 抽中 #' + b.assigned_index + ' ' + b.assigned_title + (assignedPalette ? ' [色板 ' + assignedPalette + ']' : '') + (assignedSurface ? ' [材质 ' + assignedSurface + ']' : '') + '（材料族 ' + t(assigned.family) + '） | 纸面 ' + t(assigned.paper_tone) + '/' + t(assigned.paper_hue) + ' · 标题字 ' + t(assigned.display_class) + ' · 强调色带 ' + t(assigned.accent_band) + ' · 投入 ' + t(assigned.commitment) + ' | ' + picked + ' | key ' + b.key);
  });
  return 0;
}

async function dispatch() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) { console.log(usage()); return 0; }
  if (!opts.cmd) throw new DirectionError('缺少命令（roll | pick | recent）\n' + usage());
  if (opts.cmd === 'roll') return cmdRoll(opts);
  if (opts.cmd === 'pick') return cmdPick(opts);
  if (opts.cmd === 'recent') return cmdRecent(opts);
  throw new DirectionError('未知命令：' + opts.cmd + '\n' + usage());
}

async function main() {
  try {
    return await dispatch();
  } catch (e) {
    if (e instanceof DirectionError) { console.error(e.message); return e.exitCode; }
    throw e;
  }
}

// 可被测试 import（纯函数），只在作为入口执行时跑 CLI
const selfPath = fileURLToPath(import.meta.url);
const entry = process.argv[1] ? path.resolve(process.argv[1]) : '';
const isMain = entry && (process.platform === 'win32' ? entry.toLowerCase() === selfPath.toLowerCase() : entry === selfPath);
if (isMain) runMain(main, 'vismith-direction');
