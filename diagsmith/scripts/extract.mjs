// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Diagsmith - Mermaid & draw.io topology extractor (outputs canonical redraw digest). Zero dependencies.
import path from 'node:path';
import fs from 'node:fs/promises';
import zlib from 'node:zlib';
import { runMain } from './lib/cli.mjs';
import { decodeEntities, parseAttrs } from './lib/svg-parse.mjs';

function usage() {
  return [
    'Diagsmith 拓扑抽取器（Mermaid / draw.io / Excalidraw / PlantUML -> 统一重绘摘要 Digest，零依赖）。',
    '',
    '用法：',
    '  node scripts/extract.mjs <file.mmd|doc.md|arch.drawio|scene.excalidraw|seq.puml> [--json]'
  ].join('\n');
}

function finalizeDigest(sourceFormat, diagramTypeHint, nodesMap, edges, groups, extra = {}) {
  const nodes = [...nodesMap.values()];
  const deg = new Map();
  for (const e of edges) {
    deg.set(e.from, (deg.get(e.from) || 0) + 1);
    deg.set(e.to, (deg.get(e.to) || 0) + 1);
  }
  const hubs = nodes
    .map((n) => ({ id: n.id, label: n.label, degree: deg.get(n.id) || 0 }))
    .filter((h) => h.degree >= 3)
    .sort((a, b) => b.degree - a.degree);

  const budgetFlags = [];
  if (nodes.length > 24) budgetFlags.push(`节点数 ${nodes.length} 超过 faithful 上限 24，建议拆分为总览图 + 子图`);
  else if (nodes.length > 9) budgetFlags.push(`节点数 ${nodes.length} 超过 balanced 默认上限 9，需按四旋钮裁减或启用 --detail faithful`);
  if (edges.length > 12) budgetFlags.push(`连线数 ${edges.length} 超过 balanced 默认上限 12`);

  return {
    sourceFormat,
    diagramTypeHint,
    stats: { nodeCount: nodes.length, edgeCount: edges.length, groupCount: groups.length },
    nodes,
    edges,
    groups,
    hubs,
    budgetFlags,
    ...extra
  };
}

function parseMermaidNodeToken(tok) {
  const clean = tok.trim();
  const m = /^([A-Za-z0-9_.-]+)\s*(?:\[\(([^)]+)\)\]|\[\[([^\]]+)\]\]|\(\[([^\]]+)\]\)|\[([^\]]+)\]|\(([^)]+)\)|\{([^}]+)\})?/.exec(clean);
  if (!m) return null;
  const id = m[1];
  const rawLabel = m[2] || m[3] || m[4] || m[5] || m[6] || m[7] || id;
  const label = rawLabel.replace(/^["']|["']$/g, '').trim();
  const shape = m[2] ? 'database' : m[7] ? 'decision' : m[6] ? 'rounded' : 'box';
  return { id, label, shape };
}

export function extractMermaidBlock(code) {
  const lines = code.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('%%'));
  if (!lines.length) throw new Error('Mermaid 内容为空');
  const head = lines[0];
  const nodes = new Map();
  const edges = [];
  const groups = [];

  const ensureNode = (id, label, shape = 'box', group = null) => {
    if (!nodes.has(id)) nodes.set(id, { id, label: label || id, shape, group });
    else if (label && nodes.get(id).label === id) nodes.get(id).label = label;
  };

  if (/^sequenceDiagram\b/i.test(head)) {
    for (const line of lines.slice(1)) {
      const pm = /^(?:participant|actor)\s+(\S+)(?:\s+as\s+(.+))?$/i.exec(line);
      if (pm) { ensureNode(pm[1], pm[2] ? pm[2].trim() : pm[1], 'participant'); continue; }
      const em = /^([^-<]+?)\s*(-->>|->>|-->|->)\s*([^:]+?)\s*:\s*(.*)$/.exec(line);
      if (em) {
        const from = em[1].trim(), to = em[3].trim();
        ensureNode(from, from, 'participant');
        ensureNode(to, to, 'participant');
        edges.push({ from, to, label: em[4].trim(), dashed: em[2].startsWith('--') });
      }
    }
    return finalizeDigest('mermaid', 'sequence', nodes, edges, groups);
  }

  if (/^stateDiagram/i.test(head)) {
    for (const line of lines.slice(1)) {
      const sm = /^(\[\*\]|[A-Za-z0-9_.-]+)\s*-->\s*(\[\*\]|[A-Za-z0-9_.-]+)(?:\s*:\s*(.+))?$/.exec(line);
      if (sm) {
        ensureNode(sm[1], sm[1] === '[*]' ? 'Start/End' : sm[1], sm[1] === '[*]' ? 'terminal' : 'state');
        ensureNode(sm[2], sm[2] === '[*]' ? 'Start/End' : sm[2], sm[2] === '[*]' ? 'terminal' : 'state');
        edges.push({ from: sm[1], to: sm[2], label: (sm[3] || '').trim(), dashed: false });
      }
    }
    return finalizeDigest('mermaid', 'state-machine', nodes, edges, groups);
  }

  if (/^erDiagram\b/i.test(head)) {
    for (const line of lines.slice(1)) {
      const rm = /^([A-Za-z0-9_-]+)\s+([|}{o]+--[|}{o]+)\s+([A-Za-z0-9_-]+)\s*:\s*(.+)$/.exec(line);
      if (rm) {
        ensureNode(rm[1], rm[1], 'entity');
        ensureNode(rm[3], rm[3], 'entity');
        edges.push({ from: rm[1], to: rm[3], label: `${rm[2]} ${rm[4].replace(/^"|"$/g, '')}`, dashed: false });
      }
    }
    return finalizeDigest('mermaid', 'er-schema', nodes, edges, groups);
  }

  if (/^quadrantChart\b/i.test(head)) {
    const axes = {};
    for (const line of lines.slice(1)) {
      const xm = /^x-axis\s+(.+)$/i.exec(line);
      if (xm) { axes.x = xm[1].trim(); continue; }
      const ym = /^y-axis\s+(.+)$/i.exec(line);
      if (ym) { axes.y = ym[1].trim(); continue; }
      const pt = /^(.+?):\s*\[\s*([\d.]+)\s*,\s*([\d.]+)\s*\]$/.exec(line);
      if (pt) nodes.set(pt[1].trim(), { id: pt[1].trim(), label: pt[1].trim(), x: parseFloat(pt[2]), y: parseFloat(pt[3]), shape: 'point' });
    }
    return finalizeDigest('mermaid', 'quadrant', nodes, edges, groups, { axes });
  }

  if (/^sankey(-beta)?\b/i.test(head)) {
    for (const line of lines.slice(1)) {
      const parts = line.split(',').map((s) => s.trim());
      if (parts.length >= 3 && Number.isFinite(parseFloat(parts[2]))) {
        ensureNode(parts[0], parts[0], 'flow');
        ensureNode(parts[1], parts[1], 'flow');
        edges.push({ from: parts[0], to: parts[1], label: parts[2], valueText: parts[2], dashed: false });
      }
    }
    return finalizeDigest('mermaid', 'sankey', nodes, edges, groups);
  }

  if (/^gitGraph\b/i.test(head)) {
    let curBranch = 'main', idx = 0, prevId = null;
    const branchHeads = new Map();
    for (const line of lines.slice(1)) {
      const bm = /^(?:branch|checkout)\s+([A-Za-z0-9_./-]+)/i.exec(line);
      if (bm) { curBranch = bm[1]; prevId = branchHeads.get(curBranch) || prevId; continue; }
      if (/^commit\b/i.test(line)) {
        idx++;
        const idm = /id:\s*"([^"]+)"/.exec(line);
        const tagm = /tag:\s*"([^"]+)"/.exec(line);
        const cid = idm ? idm[1] : `c${idx}`;
        const label = tagm ? `${cid} [${tagm[1]}]` : cid;
        ensureNode(cid, label, /HIGHLIGHT/i.test(line) ? 'focal' : 'commit', curBranch);
        if (prevId) edges.push({ from: prevId, to: cid, label: curBranch, dashed: false });
        prevId = cid; branchHeads.set(curBranch, cid);
      } else if (/^merge\s+([A-Za-z0-9_./-]+)/i.test(line)) {
        idx++;
        const srcBranch = /^merge\s+([A-Za-z0-9_./-]+)/i.exec(line)[1];
        const cid = `merge_${idx}`;
        ensureNode(cid, `merge ${srcBranch}`, 'commit', curBranch);
        if (prevId) edges.push({ from: prevId, to: cid, label: curBranch, dashed: false });
        if (branchHeads.get(srcBranch)) edges.push({ from: branchHeads.get(srcBranch), to: cid, label: srcBranch, dashed: true });
        prevId = cid; branchHeads.set(curBranch, cid);
      }
    }
    return finalizeDigest('mermaid', 'git-graph', nodes, edges, groups);
  }

  // Default: flowchart / graph
  const dirMatch = /^(?:flowchart|graph)\s+(TD|TB|LR|RL|BT)/i.exec(head);
  const direction = dirMatch ? dirMatch[1].toUpperCase() : 'LR';
  const groupStack = [];
  for (const line of lines.slice(1)) {
    const sg = /^subgraph\s+(.+)$/i.exec(line);
    if (sg) {
      const gName = sg[1].replace(/^["']|["']$/g, '').trim();
      const g = { id: `g${groups.length + 1}`, label: gName, members: [] };
      groups.push(g);
      groupStack.push(g);
      continue;
    }
    if (/^end$/i.test(line)) { groupStack.pop(); continue; }
    if (/^(?:classDef|class|style|linkStyle|click)\b/i.test(line)) continue;

    // Match edge: A -->|label| B  or  A -- label --> B  or  A -.-> B
    const em = /^(.+?)\s*(-\.->|-->|===>|---|-\.-|--\s+[^-]+\s+-->)\s*(?:\|([^|]+)\|)?\s*(.+)$/.exec(line);
    if (em) {
      const left = parseMermaidNodeToken(em[1]);
      const right = parseMermaidNodeToken(em[4]);
      if (left && right) {
        const curGroup = groupStack.length ? groupStack[groupStack.length - 1] : null;
        ensureNode(left.id, left.label, left.shape, curGroup ? curGroup.id : null);
        ensureNode(right.id, right.label, right.shape, curGroup ? curGroup.id : null);
        if (curGroup) {
          if (!curGroup.members.includes(left.id)) curGroup.members.push(left.id);
          if (!curGroup.members.includes(right.id)) curGroup.members.push(right.id);
        }
        let label = (em[3] || '').trim();
        const midLabel = /^--\s+([^-]+)\s+-->/.exec(em[2]);
        if (!label && midLabel) label = midLabel[1].trim();
        edges.push({ from: left.id, to: right.id, label, dashed: em[2].includes('.') });
        continue;
      }
    }
    const solo = parseMermaidNodeToken(line);
    if (solo) {
      const curGroup = groupStack.length ? groupStack[groupStack.length - 1] : null;
      ensureNode(solo.id, solo.label, solo.shape, curGroup ? curGroup.id : null);
      if (curGroup && !curGroup.members.includes(solo.id)) curGroup.members.push(solo.id);
    }
  }
  const hint = groups.length > 0 ? 'architecture' : 'flowchart';
  return finalizeDigest('mermaid', hint, nodes, edges, groups, { direction });
}

export function extractDrawioXml(xmlRaw) {
  let xml = xmlRaw.replace(/^\uFEFF/, '');
  // If <diagram> contains compressed base64 payload (standard draw.io deflateRaw)
  const diagMatch = /<diagram\b[^>]*>([\s\S]*?)<\/diagram>/i.exec(xml);
  if (diagMatch && !/<mxGraphModel\b/i.test(diagMatch[1])) {
    const payload = diagMatch[1].trim();
    if (payload && /^[A-Za-z0-9+/=\s]+$/.test(payload)) {
      const inflated = zlib.inflateRawSync(Buffer.from(payload, 'base64')).toString('utf8');
      xml = decodeURIComponent(inflated);
    }
  }

  const nodes = new Map();
  const edges = [];
  const groups = [];
  const cellRe = /<mxCell\b((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>/gi;
  let m;
  const rawCells = [];
  while ((m = cellRe.exec(xml)) !== null) {
    rawCells.push(parseAttrs(m[1]));
  }

  const parentCounts = new Map();
  for (const c of rawCells) {
    if (c.parent && c.parent !== '0' && c.parent !== '1') {
      parentCounts.set(c.parent, (parentCounts.get(c.parent) || 0) + 1);
    }
  }

  for (const c of rawCells) {
    if (!c.id || c.id === '0' || c.id === '1') continue;
    const label = decodeEntities(String(c.value || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
    if (c.edge === '1') {
      if (c.source && c.target) {
        edges.push({
          from: c.source, to: c.target, label,
          dashed: /dashed=1/i.test(c.style || '')
        });
      }
    } else if (c.vertex === '1') {
      const isGroup = parentCounts.has(c.id) || /swimlane|group|container=1/i.test(c.style || '');
      if (isGroup) {
        groups.push({ id: c.id, label: label || c.id, members: [] });
      } else {
        const shape = /cylinder|database/i.test(c.style || '') ? 'database'
          : /rhombus/i.test(c.style || '') ? 'decision' : 'box';
        nodes.set(c.id, { id: c.id, label: label || c.id, shape, group: (c.parent && c.parent !== '1') ? c.parent : null });
      }
    }
  }

  for (const n of nodes.values()) {
    if (n.group) {
      const g = groups.find((x) => x.id === n.group);
      if (g) g.members.push(n.id);
    }
  }
  return finalizeDigest('drawio', groups.length ? 'architecture' : 'flowchart', nodes, edges, groups);
}

export function extractExcalidrawJson(jsonRaw) {
  const scene = typeof jsonRaw === 'string' ? JSON.parse(jsonRaw.replace(/^\uFEFF/, '')) : jsonRaw;
  const elements = (scene.elements || []).filter((e) => !e.isDeleted);
  const textByContainer = new Map();
  for (const el of elements) {
    if (el.type === 'text' && el.containerId) {
      textByContainer.set(el.containerId, String(el.text || '').replace(/\s+/g, ' ').trim());
    }
  }
  const nodes = new Map();
  const edges = [];
  const groups = [];
  for (const el of elements) {
    if (el.type === 'frame') {
      groups.push({ id: el.id, label: el.name || el.id, members: [] });
    } else if (['rectangle', 'ellipse', 'diamond'].includes(el.type)) {
      const shape = el.type === 'diamond' ? 'decision' : el.type === 'ellipse' ? 'rounded' : 'box';
      const label = textByContainer.get(el.id) || el.id;
      nodes.set(el.id, { id: el.id, label, shape, group: el.frameId || null });
    } else if (el.type === 'arrow' || el.type === 'line') {
      const from = el.startBinding?.elementId;
      const to = el.endBinding?.elementId;
      if (from && to) {
        edges.push({ from, to, label: textByContainer.get(el.id) || '', dashed: el.strokeStyle === 'dashed' || el.strokeStyle === 'dotted' });
      }
    }
  }
  for (const n of nodes.values()) {
    if (n.group) { const g = groups.find((x) => x.id === n.group); if (g) g.members.push(n.id); }
  }
  return finalizeDigest('excalidraw', groups.length ? 'architecture' : 'flowchart', nodes, edges, groups);
}

export function extractPlantUml(raw) {
  const lines = raw.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("'") && !l.startsWith('@'));
  const nodes = new Map();
  const edges = [];
  const groups = [];
  const ensure = (id, label, shape) => { if (!nodes.has(id)) nodes.set(id, { id, label: label || id, shape, group: null }); };
  let isClass = false;
  for (const line of lines) {
    const cm = /^(?:class|interface|abstract\s+class|enum)\s+([A-Za-z0-9_.$]+)/i.exec(line);
    if (cm) { isClass = true; ensure(cm[1], cm[1], 'class'); continue; }
    const pm = /^(?:participant|actor|database|boundary|control|entity|queue)\s+(?:"([^"]+)"\s+as\s+)?([A-Za-z0-9_.-]+)(?:\s+as\s+"([^"]+)")?/i.exec(line);
    if (pm) { ensure(pm[2], pm[1] || pm[3] || pm[2], 'participant'); continue; }
    const sm = /^([A-Za-z0-9_.-]+)\s*(-->>|->>|-->|->|<--|\.\.>|\.\|>|--\|>|\*--|o--)\s*([A-Za-z0-9_.-]+)(?:\s*:\s*(.*))?$/.exec(line);
    if (sm) {
      ensure(sm[1], sm[1], isClass ? 'class' : 'participant');
      ensure(sm[3], sm[3], isClass ? 'class' : 'participant');
      edges.push({ from: sm[1], to: sm[3], label: (sm[4] || '').trim(), dashed: sm[2].includes('--') || sm[2].includes('..') });
    }
  }
  return finalizeDigest('plantuml', isClass ? 'er-schema' : 'sequence', nodes, edges, groups);
}

export function extractFromSource(content, filePath = '') {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.excalidraw' || (ext === '.json' && /"type"\s*:\s*"excalidraw"/.test(content))) {
    return [extractExcalidrawJson(content)];
  }
  if (['.puml', '.plantuml', '.pu'].includes(ext) || /@startuml\b/i.test(content)) {
    return [extractPlantUml(content)];
  }
  if (ext === '.drawio' || ext === '.xml' || /<mxfile\b|<mxGraphModel\b/i.test(content)) {
    return [extractDrawioXml(content)];
  }
  if (ext === '.md' || /```(?:mermaid|plantuml|puml)\b/i.test(content)) {
    const blocks = [];
    const re = /```(mermaid|plantuml|puml)\s*\r?\n([\s\S]*?)```/gi;
    let m;
    while ((m = re.exec(content)) !== null) {
      blocks.push(m[1].toLowerCase() === 'mermaid' ? extractMermaidBlock(m[2]) : extractPlantUml(m[2]));
    }
    if (!blocks.length) throw new Error('Markdown 中未找到 ```mermaid 或 ```plantuml 代码块');
    return blocks;
  }
  return [extractMermaidBlock(content)];
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('--help') || args.includes('-h')) {
    console.log(usage());
    return 0;
  }
  const target = args.find((a) => !a.startsWith('--'));
  if (!target) throw new Error('请指定输入文件');
  const asJson = args.includes('--json');
  const raw = await fs.readFile(target, 'utf8');
  const digests = extractFromSource(raw, target);
  if (asJson) {
    console.log(JSON.stringify(digests.length === 1 ? digests[0] : digests, null, 2));
  } else {
    digests.forEach((d, idx) => {
      console.log(`[#${idx + 1}] source=${d.sourceFormat} hint=${d.diagramTypeHint} nodes=${d.stats.nodeCount} edges=${d.stats.edgeCount} groups=${d.stats.groupCount}`);
      if (d.hubs.length) console.log('  枢纽节点：' + d.hubs.map((h) => `${h.label}(deg=${h.degree})`).join(', '));
      for (const fl of d.budgetFlags) console.log('  [预算预警] ' + fl);
    });
  }
  return 0;
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirect) runMain(main, 'diagsmith-extract');
