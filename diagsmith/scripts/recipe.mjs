// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Diagsmith - on-demand 32-type geometry recipes, 32 vector icons, and deterministic iso/polar coordinate helpers. Zero deps.
import path from 'node:path';
import fs from 'node:fs/promises';
import { SKILL_ROOT, runMain } from './lib/cli.mjs';

function usage() {
  return [
    'Diagsmith 按需图型配方、矢量图标与等轴测/极坐标数学助手（零常驻 prompt 负载）。',
    '',
    '用法：',
    '  node scripts/recipe.mjs list [--family systems|behavior|spatial|time|analytical] [--json]',
    '  node scripts/recipe.mjs show <type-id> [--json]',
    '  node scripts/recipe.mjs icons [--query <词>] [--name <icon-id>] [--json]',
    '  node scripts/recipe.mjs iso --layers <N> [--cx 360 --cy 380 --w 180 --d 140 --thick 16 --gap 74]',
    '  node scripts/recipe.mjs polar --sides <N> [--cx 320 --cy 220 --r 140]'
  ].join('\n');
}

function getOpt(args, name, fb = null) {
  const i = args.indexOf(name);
  return i !== -1 && i + 1 < args.length ? args[i + 1] : fb;
}

// 2:1 dimetric axonometric projection: px = cx + (u - v)*cos30, py = cy + (u + v)*sin30 - z
export function projectIsoSlab({ cx = 360, cy = 380, w = 180, d = 140, thick = 16, z = 0 }) {
  const pt = (u, v, zz) => [
    Math.round((cx + (u - v) * 0.866) * 10) / 10,
    Math.round((cy + (u + v) * 0.433 - zz) * 10) / 10
  ];
  const hw = w / 2, hd = d / 2;
  const t0 = pt(-hw, -hd, z + thick), t1 = pt(hw, -hd, z + thick), t2 = pt(hw, hd, z + thick), t3 = pt(-hw, hd, z + thick);
  const b1 = pt(hw, -hd, z), b2 = pt(hw, hd, z), b3 = pt(-hw, hd, z);
  const fmt = (arr) => arr.map((p) => p.join(',')).join(' ');
  return {
    z,
    topPolygon: fmt([t0, t1, t2, t3]),
    rightPolygon: fmt([t1, t2, b2, b1]),
    leftPolygon: fmt([t3, t2, b2, b3]),
    calloutAnchor: t1,
    center: pt(0, 0, z + thick)
  };
}

export function projectPolarRing({ cx = 320, cy = 220, r = 140, sides = 6 }) {
  const pts = [];
  for (let i = 0; i < sides; i++) {
    const rad = (-Math.PI / 2) + (i * 2 * Math.PI) / sides;
    pts.push({
      index: i,
      angleDeg: Math.round((rad * 180) / Math.PI),
      x: Math.round((cx + r * Math.cos(rad)) * 10) / 10,
      y: Math.round((cy + r * Math.sin(rad)) * 10) / 10
    });
  }
  return { cx, cy, r, sides, polygon: pts.map((p) => `${p.x},${p.y}`).join(' '), vertices: pts };
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const asJson = args.includes('--json');
  if (!cmd || cmd === '--help' || cmd === '-h') { console.log(usage()); return 0; }

  const recipes = JSON.parse(await fs.readFile(path.join(SKILL_ROOT, 'assets', 'recipes.json'), 'utf8')).types;
  const icons = JSON.parse(await fs.readFile(path.join(SKILL_ROOT, 'assets', 'icons.json'), 'utf8')).icons;

  if (cmd === 'list') {
    const fam = getOpt(args, '--family');
    const list = fam ? recipes.filter((r) => r.family === fam) : recipes;
    if (asJson) console.log(JSON.stringify(list, null, 2));
    else for (const r of list) console.log(`${r.id.padEnd(22)} [${r.family.padEnd(10)}] ${r.name} — ${r.useWhen}`);
    return 0;
  }

  if (cmd === 'show') {
    const id = args[1];
    const hit = recipes.find((r) => r.id === id);
    if (!hit) throw new Error(`未找到图型配方：${id}（可用 list 查看全部 32 种）`);
    if (asJson) console.log(JSON.stringify(hit, null, 2));
    else {
      console.log(`# ${hit.id} — ${hit.name} (${hit.family})`);
      console.log(`适用：${hit.useWhen}`);
      console.log(`几何：${hit.geometry}`);
      console.log(`预算：maxNodes=${hit.budget.maxNodes}, maxEdges=${hit.budget.maxEdges}`);
      console.log(`片段：${hit.snippet}`);
    }
    return 0;
  }

  if (cmd === 'icons') {
    const name = getOpt(args, '--name');
    const q = (getOpt(args, '--query', '') || '').toLowerCase();
    if (name) {
      if (!icons[name]) throw new Error(`未知图标：${name}`);
      const svg = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
      console.log(asJson ? JSON.stringify({ name, svg }, null, 2) : svg);
      return 0;
    }
    const keys = Object.keys(icons).filter((k) => !q || k.includes(q));
    console.log(asJson ? JSON.stringify(keys, null, 2) : `可用图标 (${keys.length}): ${keys.join(', ')}`);
    return 0;
  }

  if (cmd === 'iso') {
    const layers = Math.max(1, Math.min(8, parseInt(getOpt(args, '--layers', '4'), 10) || 4));
    const cx = parseFloat(getOpt(args, '--cx', '360')), cy = parseFloat(getOpt(args, '--cy', '380'));
    const w = parseFloat(getOpt(args, '--w', '180')), d = parseFloat(getOpt(args, '--d', '140'));
    const thick = parseFloat(getOpt(args, '--thick', '16')), gap = parseFloat(getOpt(args, '--gap', '74'));
    const slabs = [];
    for (let i = 0; i < layers; i++) slabs.push(projectIsoSlab({ cx, cy, w, d, thick, z: i * gap }));
    console.log(JSON.stringify(slabs, null, 2));
    return 0;
  }

  if (cmd === 'polar') {
    const sides = Math.max(3, Math.min(12, parseInt(getOpt(args, '--sides', '6'), 10) || 6));
    const cx = parseFloat(getOpt(args, '--cx', '320')), cy = parseFloat(getOpt(args, '--cy', '220')), r = parseFloat(getOpt(args, '--r', '140'));
    console.log(JSON.stringify(projectPolarRing({ cx, cy, r, sides }), null, 2));
    return 0;
  }

  throw new Error(`未知子命令：${cmd}`);
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirect) runMain(main, 'diagsmith-recipe');
