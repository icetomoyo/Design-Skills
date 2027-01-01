// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Diagsmith - 14 static & geometric checks (DG-01 ~ DG-14) with pixel-level fix guidance. Zero dependencies.
import path from 'node:path';
import fs from 'node:fs/promises';
import { runMain } from './lib/cli.mjs';
import { parseColor, contrastRatio, fmtRatio, toOklch } from './lib/colors.mjs';
import { parseDiagramDocument } from './lib/svg-parse.mjs';

const EPS = 0.5;
const NODE_MIN_W = 60;
const NODE_MIN_H = 40;
const MASK_MIN_W = 20;
const MASK_MAX_W = 260;
const MASK_MIN_H = 8;
const MASK_MAX_H = 22;

function usage() {
  return [
    'Diagsmith 静态与几何检查引擎（DG-01 ~ DG-14，零依赖 Node ESM）。',
    '',
    '用法：',
    '  node scripts/checks.mjs <file.html|file.svg> [options]',
    '',
    '选项：',
    '  --contract <path>          加载 .diagsmith/contract.json 核验焦点色与预算',
    '  --detail balanced|faithful 复杂度模式（默认 balanced：<=9 节点；faithful：<=24 节点）',
    '  --json                     输出结构化 JSON',
    '  --format sarif             输出 SARIF 2.1.0',
    '  --strict                   存在 error 时退出码 1',
    '  --help                     显示帮助'
  ].join('\n');
}

function overlapRect(a, b) {
  return {
    w: Math.min(a.right, b.right) - Math.max(a.x, b.x),
    h: Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y)
  };
}

function containedIn(inner, outer) {
  return inner.x >= outer.x - EPS && inner.y >= outer.y - EPS &&
         inner.right <= outer.right + EPS && inner.bottom <= outer.bottom + EPS;
}

function rectLabel(r) {
  return r.name ? `'${r.name}'` : `矩形(${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.w)}x${Math.round(r.h)})`;
}

// Segment vs axis-aligned rect interior intersection (Liang-Barsky)
function segIntersectsRectInterior(seg, r, inset = 1.5) {
  const minX = r.x + inset, maxX = r.right - inset;
  const minY = r.y + inset, maxY = r.bottom - inset;
  if (minX >= maxX || minY >= maxY) return false;
  let t0 = 0, t1 = 1;
  const dx = seg.x2 - seg.x1, dy = seg.y2 - seg.y1;
  const checks = [[-dx, seg.x1 - minX], [dx, maxX - seg.x1], [-dy, seg.y1 - minY], [dy, maxY - seg.y1]];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return false;
    } else {
      const t = q / p;
      if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
      else { if (t < t0) return false; if (t < t1) t1 = t; }
    }
  }
  return t1 - t0 > 1e-3;
}

function pointNearRectBorder(px, py, r, tol = 5) {
  const onLeft = Math.abs(px - r.x) <= tol && py >= r.y - tol && py <= r.bottom + tol;
  const onRight = Math.abs(px - r.right) <= tol && py >= r.y - tol && py <= r.bottom + tol;
  const onTop = Math.abs(py - r.y) <= tol && px >= r.x - tol && px <= r.right + tol;
  const onBottom = Math.abs(py - r.bottom) <= tol && px >= r.x - tol && px <= r.right + tol;
  if (onLeft) return { edge: 'left', coord: py, edgeLen: r.h, distCorner: Math.min(Math.abs(py - r.y), Math.abs(r.bottom - py)) };
  if (onRight) return { edge: 'right', coord: py, edgeLen: r.h, distCorner: Math.min(Math.abs(py - r.y), Math.abs(r.bottom - py)) };
  if (onTop) return { edge: 'top', coord: px, edgeLen: r.w, distCorner: Math.min(Math.abs(px - r.x), Math.abs(r.right - px)) };
  if (onBottom) return { edge: 'bottom', coord: px, edgeLen: r.w, distCorner: Math.min(Math.abs(px - r.x), Math.abs(r.right - px)) };
  return null;
}

function pointInsideRect(px, py, r, tol = 4) {
  return px >= r.x - tol && px <= r.right + tol && py >= r.y - tol && py <= r.bottom + tol;
}

// Check if two axis-aligned segments overlap/stack along > 4px within 1px
function segmentsStack(a, b) {
  const aH = Math.abs(a.y1 - a.y2) <= EPS, bH = Math.abs(b.y1 - b.y2) <= EPS;
  if (aH && bH && Math.abs(a.y1 - b.y1) <= 1.0) {
    const lo = Math.max(Math.min(a.x1, a.x2), Math.min(b.x1, b.x2));
    const hi = Math.min(Math.max(a.x1, a.x2), Math.max(b.x1, b.x2));
    if (hi - lo > 4.0) return hi - lo;
  }
  const aV = Math.abs(a.x1 - a.x2) <= EPS, bV = Math.abs(b.x1 - b.x2) <= EPS;
  if (aV && bV && Math.abs(a.x1 - b.x1) <= 1.0) {
    const lo = Math.max(Math.min(a.y1, a.y2), Math.min(b.y1, b.y2));
    const hi = Math.min(Math.max(a.y1, a.y2), Math.max(b.y1, b.y2));
    if (hi - lo > 4.0) return hi - lo;
  }
  return 0;
}

function sameColor(c1, c2) {
  const a = parseColor(c1), b = parseColor(c2);
  if (!a || !b) return false;
  return Math.abs(a.r - b.r) <= 4 && Math.abs(a.g - b.g) <= 4 && Math.abs(a.b - b.b) <= 4;
}

export function checkDiagramSource(src, filePath, opts = {}) {
  const findings = [];
  const add = (rule, severity, confidence, line, message, fix = '') => {
    findings.push({ rule, severity, confidence, file: filePath, line: line || 1, message, fix });
  };

  const doc = parseDiagramDocument(src);
  const contract = opts.contract || null;
  const detail = opts.detail || 'balanced';
  const maxNodes = detail === 'faithful' ? 24 : (contract?.layout?.maxNodes || 9);
  const maxArrows = detail === 'faithful' ? 36 : (contract?.layout?.maxArrows || 12);
  const maxFocal = contract?.layout?.maxFocal || 2;

  // DG-14: document integrity
  if (src.includes('\ufffd')) {
    add('DG-14', 'error', 'certain', 1, '检测到乱码替换字符 U+FFFD，文件可能编码损坏或截断', '按 UTF-8 重新生成文件');
  }
  for (const [tag, count] of Object.entries(doc.unpaired)) {
    if (count !== 0) {
      add('DG-14', 'error', 'certain', 1, `<${tag}> 开始与结束标签数量不匹配（差值 ${count}）`, `补齐或修正未闭合的 <${tag}>`);
    }
  }
  for (const [id, count] of doc.ids.entries()) {
    if (count > 1) add('DG-14', 'error', 'certain', 1, `存在重复 id="${id}"（出现 ${count} 次）`, '为每个元素和每张图使用唯一前缀 ID');
  }
  if (/<html\b/i.test(src) && !/overflow-x\s*:\s*auto/i.test(src)) {
    add('DG-14', 'warning', 'heuristic', 1, 'HTML 外层容器缺少 overflow-x: auto 窄屏横向滚动保护', '给 SVG 容器加上 overflow-x: auto 并设置 svg min-width');
  }

  // DG-02: single-file safety
  for (const u of doc.unsafe) add('DG-02', 'error', 'certain', u.line, u.reason, '移除脚本或外部嵌套标签，保持静态自包含');
  for (const r of doc.remoteRefs) add('DG-02', 'error', 'certain', r.line, `外链资源 <${r.tag} ${r.attr}="${r.value}"> 违反离线自包含原则`, '改为内联矢量或系统离线字体栈');
  for (const st of doc.styles) {
    if (/@import\b/i.test(st) || /url\(\s*['"]?(?:https?:)?\/\//i.test(st)) {
      add('DG-02', 'error', 'certain', 1, 'CSS 含远程 @import 或外部 url() 引用', '移除远程字体/图片请求，使用离线字体栈');
    }
  }

  if (!doc.svgs.length) {
    add('DG-01', 'error', 'certain', 1, '未找到任何 <svg> 图表元素', '在文档中嵌入带 viewBox 的 <svg>');
    return { findings, summary: summarize(findings) };
  }

  // DG-10: editorial anti-slop (CSS & SVG)
  const allCss = doc.styles.join('\n');
  if (/box-shadow\s*:\s*(?!none\b)/i.test(allCss) || /drop-shadow\(/i.test(allCss)) {
    add('DG-10', 'error', 'certain', 1, '检测到 box-shadow / drop-shadow 阴影，违反无阴影编辑级原则', '移除阴影，改用 1px 细线边框分层');
  }
  if (/jetbrains\s*mono/i.test(src)) {
    add('DG-10', 'warning', 'certain', 1, '检测到 JetBrains Mono 字体', '改用系统无衬线字体写节点名、标准系统等宽写技术副标签');
  }

  for (const svg of doc.svgs) {
    // DG-01: accessible SVG contract
    if (svg.attrs['aria-hidden'] !== 'true') {
      if (svg.attrs.role !== 'img') {
        add('DG-01', 'error', 'certain', svg.line, '<svg> 缺少 role="img"', '在 <svg> 上添加 role="img"');
      }
      if (!svg.attrs['aria-labelledby']) {
        add('DG-01', 'error', 'certain', svg.line, '<svg> 缺少 aria-labelledby', '添加 aria-labelledby="<slug>-title <slug>-desc"');
      }
      if (svg.firstChildTag !== 'title') {
        add('DG-01', 'error', 'certain', svg.line, `<svg> 第一个子元素应为 <title>（当前为 <${svg.firstChildTag || '空'}>）`, '将 <title> 移到 <defs> 与图形之前');
      }
      if (!svg.title || !svg.title.text) {
        add('DG-01', 'error', 'certain', svg.line, '<svg> 缺少非空 <title>', '填写简洁图表标题（<=60 字）');
      } else {
        if (svg.title.text.length > 60) add('DG-01', 'warning', 'heuristic', svg.title.line, `<title> 长度 ${svg.title.text.length} 超过 60 字符`, '精简标题文本');
        if (!svg.title.id || svg.title.id === 'title') add('DG-01', 'error', 'certain', svg.title.line, '<title> 的 id 必须带图名前缀（如 arch-title）', '避免使用裸 id="title"');
      }
      if (!svg.desc || !svg.desc.text) {
        add('DG-01', 'error', 'certain', svg.line, '<svg> 缺少非空 <desc>', '用一句话概括图表表达的核心信息');
      } else if (!svg.desc.id || svg.desc.id === 'desc') {
        add('DG-01', 'error', 'certain', svg.desc.line, '<desc> 的 id 必须带图名前缀（如 arch-desc）', '避免使用裸 id="desc"');
      }
    }

    for (const f of svg.filters) {
      add('DG-10', 'error', 'certain', f.line, `检测到 SVG 阴影/模糊滤镜 <${f.tag}>`, '删除滤镜，保持 1px 细线平面清晰度');
    }

    // DG-03: viewBox bounds
    if (!svg.viewBox) {
      add('DG-03', 'error', 'certain', svg.line, '<svg> 缺少有效 viewBox', '添加 viewBox="0 0 W H"');
    } else {
      const vb = svg.viewBox;
      const tol = 2;
      for (const p of svg.primitives) {
        if (p.minX < vb.x - tol || p.minY < vb.y - tol || p.maxX > vb.x + vb.w + tol || p.maxY > vb.y + vb.h + tol) {
          add('DG-03', 'error', 'certain', p.line,
            `<${p.tag}> 绘制区域 [${Math.round(p.minX)},${Math.round(p.minY)} .. ${Math.round(p.maxX)},${Math.round(p.maxY)}] 超出 viewBox (${vb.x},${vb.y} ${vb.w}x${vb.h})`,
            '扩大 viewBox 或内缩元素坐标至画布安全区内');
        }
      }
    }

    // Partition rects: stroked nodes vs zones vs label masks
    const bgRect = svg.rects.find((r) => r.isBackground);
    const paperColor = bgRect?.fill || doc.cssVars['--ds-paper2'] || contract?.palette?.paper2 || '#ffffff';
    const paperRgb = parseColor(paperColor);
    const isDarkPaper = paperRgb ? (0.2126 * paperRgb.r + 0.7152 * paperRgb.g + 0.0722 * paperRgb.b) < 90 : false;

    const strokedBoxes = svg.rects.filter((r) => !r.isBackground && r.w >= NODE_MIN_W && r.h >= NODE_MIN_H && r.stroke && r.stroke !== 'none');
    const leafNodes = strokedBoxes.filter((r) => !strokedBoxes.some((o) => o !== r && containedIn(o, r)));
    const labelMasks = svg.rects.filter((r) =>
      !r.isBackground && r.w >= MASK_MIN_W && r.w <= MASK_MAX_W && r.h >= MASK_MIN_H && r.h <= MASK_MAX_H &&
      (!r.stroke || r.stroke === 'none') && r.fill && sameColor(r.fill, paperColor)
    );

    // DG-10: dark-bg cyan/purple neon check
    if (isDarkPaper) {
      for (const r of strokedBoxes) {
        const o = toOklch(r.stroke);
        if (o && o.C > 0.17 && ((o.H >= 175 && o.H <= 215) || (o.H >= 285 && o.H <= 325))) {
          add('DG-10', 'warning', 'heuristic', r.line, `${rectLabel(r)} 在暗底使用高彩度青/紫霓虹描边 (${r.stroke})`, '改用柔和克制的预校准暗场色板');
        }
      }
    }

    // DG-04: node overlap (partial overlap between stroked boxes; strict containment is allowed)
    for (let i = 0; i < strokedBoxes.length; i++) {
      for (let j = i + 1; j < strokedBoxes.length; j++) {
        const a = strokedBoxes[i], b = strokedBoxes[j];
        if (containedIn(a, b) || containedIn(b, a)) continue;
        const ov = overlapRect(a, b);
        if (ov.w > EPS && ov.h > EPS) {
          const dxMove = Math.ceil((ov.w + 16) / 4) * 4;
          const dyMove = Math.ceil((ov.h + 16) / 4) * 4;
          const hint = ov.w <= ov.h
            ? `将 ${rectLabel(b)} 向右移动 ${dxMove}px（至 x=${Math.round(b.x + dxMove)}）`
            : `将 ${rectLabel(b)} 向下移动 ${dyMove}px（至 y=${Math.round(b.y + dyMove)}）`;
          add('DG-04', 'error', 'certain', b.line,
            `${rectLabel(a)} (L${a.line}) 与 ${rectLabel(b)} (L${b.line}) 重叠 ${Math.round(ov.w)}x${Math.round(ov.h)}px`,
            hint + '，并同步平移其内部文字与连线端点');
        }
      }
    }

    // DG-08: label mask clipped by a node declared AFTER it
    for (const mask of labelMasks) {
      const insideEarlier = strokedBoxes.some((n) => n.offset < mask.offset && containedIn(mask, n));
      if (insideEarlier) continue;
      for (const node of strokedBoxes) {
        if (node.offset <= mask.offset) continue;
        if (containedIn(mask, node)) continue;
        const ov = overlapRect(mask, node);
        if (ov.w > EPS && ov.h > EPS) {
          add('DG-08', 'error', 'certain', mask.line,
            `标签遮罩 ${rectLabel(mask)} (L${mask.line}) 被后绘制的节点 ${rectLabel(node)} (L${node.line}) 裁切重叠 ${Math.round(ov.w)}x${Math.round(ov.h)}px`,
            '将连线标签沿线段外移，使遮罩边界距该节点至少留出 8px 间隙');
        }
      }
    }

    // DG-08: sequence lifelines occluded by an opaque fragment box painted AFTER them
    for (const ll of svg.lifelines || []) {
      for (const box of strokedBoxes) {
        if (box.offset <= ll.offset) continue;
        if (!box.fill || box.fill === 'none' || box.fill === 'transparent') continue;
        if (ll.x > box.x + 8 && ll.x < box.right - 8 && box.y > ll.y1 + 4 && box.bottom < ll.y2 - 4) {
          add('DG-08', 'error', 'certain', box.line,
            `时序图不透明片段框 ${rectLabel(box)} (L${box.line}) 画在生命线 (L${ll.line}) 之后，遮断了生命线`,
            '将 ALT/OPT/LOOP 片段框移到虚线生命线之前绘制（或改用 fill="none"），保持生命线全程贯通');
          break;
        }
      }
    }

    // DG-05, DG-06, DG-07: connector geometry
    const edgePorts = new Map(); // key = `${nodeIdx}:${edge}` -> [{coord, line, edgeLen, node}]
    for (let ci = 0; ci < svg.connectors.length; ci++) {
      const conn = svg.connectors[ci];
      if (conn.unparseable) {
        add('DG-05', 'error', 'certain', conn.line, '连线 <path d="..."> 无法解析', '检查路径命令语法并改用标准 M/L/H/V/Q 指令');
        continue;
      }
      if (!conn.segments.length) continue;
      const isSpoke = /\bspoke\b/.test(conn.cls);

      // DG-05: orthogonal only
      if (!isSpoke) {
        for (const seg of conn.segments) {
          if (seg.kind !== 'line') continue;
          const dx = Math.abs(seg.x2 - seg.x1), dy = Math.abs(seg.y2 - seg.y1);
          if (dx > EPS && dy > EPS) {
            add('DG-05', 'error', 'certain', conn.line,
              `连线存在斜线段 (${Math.round(seg.x1)},${Math.round(seg.y1)}) -> (${Math.round(seg.x2)},${Math.round(seg.y2)})`,
              '改为正交水平/垂直折线并在拐角使用 r=8 二次贝塞尔圆角');
            break;
          }
        }
      }

      const first = conn.segments[0];
      const last = conn.segments[conn.segments.length - 1];
      const startPt = [first.x1, first.y1];
      const endPt = [last.x2, last.y2];

      // Identify endpoint boxes (or zones holding endpoints)
      const endpointBoxes = new Set();
      for (let bi = 0; bi < strokedBoxes.length; bi++) {
        const box = strokedBoxes[bi];
        if (pointInsideRect(startPt[0], startPt[1], box, 6) || pointInsideRect(endPt[0], endPt[1], box, 6)) {
          endpointBoxes.add(bi);
        }
      }

      // DG-06: transit behind non-endpoint leaf node
      for (let bi = 0; bi < strokedBoxes.length; bi++) {
        if (endpointBoxes.has(bi)) continue;
        const box = strokedBoxes[bi];
        // Skip outer zones that contain an endpoint node
        const isOuterZone = strokedBoxes.some((inner, idx) => idx !== bi && containedIn(inner, box));
        if (isOuterZone) continue;
        if (conn.segments.some((s) => segIntersectsRectInterior(s, box, 2))) {
          add('DG-06', 'error', 'certain', conn.line,
            `连线 (L${conn.line}) 穿透非端点节点 ${rectLabel(box)} (L${box.line})`,
            `绕行 ${rectLabel(box)} 上方或下方外走廊（留出 >= 16px 净空）`);
          break;
        }
      }

      // DG-07: border riding, corner attachment, shared edge port spacing
      for (const [ptIdx, pt] of [startPt, endPt].entries()) {
        for (let bi = 0; bi < strokedBoxes.length; bi++) {
          const box = strokedBoxes[bi];
          if (strokedBoxes.some((inner, idx) => idx !== bi && containedIn(inner, box))) continue;
          const port = pointNearRectBorder(pt[0], pt[1], box, 4);
          if (port) {
            if (port.distCorner < 8 - EPS && port.edgeLen >= 32) {
              add('DG-07', 'error', 'certain', conn.line,
                `连线${ptIdx === 0 ? '起点' : '终点'}附着在 ${rectLabel(box)} 的 ${port.edge} 边距拐角仅 ${port.distCorner.toFixed(1)}px（需 >= 8px）`,
                '将端口向边中段移动至少 8px，避开圆角区域');
            }
            const key = `${bi}:${port.edge}`;
            if (!edgePorts.has(key)) edgePorts.set(key, []);
            edgePorts.get(key).push({ coord: port.coord, line: conn.line, edgeLen: port.edgeLen, box });
          }
        }
      }

      // DG-07: riding along a box border (>4px)
      for (const seg of conn.segments) {
        if (seg.kind !== 'line') continue;
        for (const box of strokedBoxes) {
          if (strokedBoxes.some((inner) => inner !== box && containedIn(inner, box))) continue;
          const isH = Math.abs(seg.y1 - seg.y2) <= EPS;
          const isV = Math.abs(seg.x1 - seg.x2) <= EPS;
          if (isH && (Math.abs(seg.y1 - box.y) <= 1 || Math.abs(seg.y1 - box.bottom) <= 1)) {
            const run = Math.min(Math.max(seg.x1, seg.x2), box.right) - Math.max(Math.min(seg.x1, seg.x2), box.x);
            if (run > 4) {
              add('DG-07', 'error', 'certain', conn.line, `连线紧贴 ${rectLabel(box)} 水平边框行走 ${Math.round(run)}px`, '将连线垂直偏移出边框至少 12px');
            }
          }
          if (isV && (Math.abs(seg.x1 - box.x) <= 1 || Math.abs(seg.x1 - box.right) <= 1)) {
            const run = Math.min(Math.max(seg.y1, seg.y2), box.bottom) - Math.max(Math.min(seg.y1, seg.y2), box.y);
            if (run > 4) {
              add('DG-07', 'error', 'certain', conn.line, `连线紧贴 ${rectLabel(box)} 垂直边框行走 ${Math.round(run)}px`, '将连线水平偏移出边框至少 12px');
            }
          }
        }
      }
    }

    // DG-07: port crowding on same box edge
    for (const [, ports] of edgePorts.entries()) {
      ports.sort((a, b) => a.coord - b.coord);
      for (let i = 1; i < ports.length; i++) {
        const minGap = ports[i].edgeLen < 48 ? 8 : 12;
        const gap = ports[i].coord - ports[i - 1].coord;
        if (gap < minGap - EPS) {
          add('DG-07', 'error', 'certain', ports[i].line,
            `${rectLabel(ports[i].box)} 同边两处连线端口间距仅 ${gap.toFixed(1)}px（需 >= ${minGap}px）`,
            '按 L * k / (N + 1) 重新均匀分布该边上的端口坐标');
        }
      }
    }

    // DG-07: overlapping/stacked parallel connector trunks
    for (let i = 0; i < svg.connectors.length; i++) {
      for (let j = i + 1; j < svg.connectors.length; j++) {
        let reported = false;
        for (const sa of svg.connectors[i].segments) {
          for (const sb of svg.connectors[j].segments) {
            const run = segmentsStack(sa, sb);
            if (run > 4) {
              add('DG-07', 'error', 'certain', svg.connectors[j].line,
                `连线 (L${svg.connectors[i].line}) 与连线 (L${svg.connectors[j].line}) 重合堆叠 ${Math.round(run)}px`,
                '将其中一条平行偏移 >= 12px');
              reported = true;
              break;
            }
          }
          if (reported) break;
        }
      }
    }

    // DG-09 & DG-13 & DG-10 (vertical writing-mode): text fit & WCAG contrast
    for (const t of svg.texts) {
      if (!t.text) continue;
      if (/vertical|tb/i.test(t.writingMode)) {
        add('DG-10', 'error', 'certain', t.line, `文字 '${t.text}' 使用了竖排 writing-mode`, '改为水平横排文字并置于连线旁或遮罩框内');
      }

      // Find innermost owning rect declared before text
      let owner = null;
      for (const r of svg.rects) {
        if (r.isBackground) continue;
        if (r.offset > t.offset) break;
        if (t.x >= r.x && t.x <= r.right && t.y >= r.y && t.y <= r.bottom) {
          if (!owner || (r.w * r.h <= owner.w * owner.h)) owner = r;
        }
      }

      // DG-09: CJK-aware text width budget inside box
      if (owner && owner.w >= NODE_MIN_W) {
        const innerBudget = owner.w - 16;
        const tol = t.fontSize * 0.4;
        if (t.estW > innerBudget + tol) {
          const suggestW = Math.ceil((t.estW + 32) / 4) * 4;
          add('DG-09', 'error', 'certain', t.line,
            `文字 '${t.text}' 估算宽度 ${Math.round(t.estW)}px 超出 ${rectLabel(owner)} 内宽 ${Math.round(innerBudget)}px`,
            `将 ${rectLabel(owner)} 宽度增至 >= ${suggestW}px，或把文字拆为两行/缩短标签`);
        }
      }

      // DG-13: WCAG AA contrast for SVG <text>
      const fg = parseColor(t.fill);
      const bgHex = (owner && owner.fill && owner.fill !== 'none') ? owner.fill : paperColor;
      const bg = parseColor(bgHex);
      if (fg && bg) {
        const isBold = parseInt(t.fontWeight, 10) >= 600 || /bold/i.test(t.fontWeight);
        const minReq = (t.fontSize >= 18 || (t.fontSize >= 14 && isBold)) ? 3.0 : 4.5;
        const ratio = contrastRatio(fg, bg);
        if (ratio < minReq) {
          add('DG-13', 'error', 'certain', t.line,
            `文字 '${t.text}' 对比度 ${fmtRatio(ratio)} 低于 WCAG AA 要求 ${minReq}:1（前景 ${t.fill} / 背景 ${bgHex}）`,
            '使用契约中的 ink / muted / accent 预校准文字色');
        }
      }
    }

    // DG-11: focal color count & complexity budget
    const accentHex = contract?.palette?.accent || doc.cssVars['--ds-accent'] || null;
    if (accentHex) {
      const focalBoxes = leafNodes.filter((n) => sameColor(n.stroke, accentHex));
      if (focalBoxes.length > maxFocal) {
        add('DG-11', 'warning', 'heuristic', focalBoxes[maxFocal].line,
          `强调色 ${accentHex} 用在了 ${focalBoxes.length} 个节点上（上限 ${maxFocal} 个），稀释了视觉焦点`,
          '仅保留 1-2 个最核心焦点节点使用 accent，其余退回 ink/paper2');
      }
    }
    if (leafNodes.length > maxNodes) {
      add('DG-11', 'warning', 'heuristic', svg.line,
        `叶节点数量 ${leafNodes.length} 超出 ${detail} 模式预算上限 ${maxNodes}`,
        '执行删除/合并测试，或拆分为总览图 + 子系统细化图（导入场景可传 --detail faithful）');
    }
    if (svg.connectors.length > maxArrows) {
      add('DG-11', 'warning', 'heuristic', svg.line,
        `连线数量 ${svg.connectors.length} 超出预算上限 ${maxArrows}`,
        '删去布局已自明的多余箭头或合并并行关系');
    }

    // DG-12: 4px structural grid alignment (heuristic)
    const grid = contract?.layout?.grid || 4;
    let offGridCount = 0;
    let firstOffLine = null;
    for (const b of strokedBoxes) {
      const vals = [b.x, b.y, b.w, b.h];
      if (vals.some((v) => Math.abs(v % grid) > 0.01 && Math.abs(grid - Math.abs(v % grid)) > 0.01)) {
        offGridCount++;
        if (!firstOffLine) firstOffLine = b.line;
      }
    }
    if (offGridCount > 0) {
      add('DG-12', 'warning', 'heuristic', firstOffLine,
        `${offGridCount} 个节点坐标或尺寸未对齐 ${grid}px 结构网格`,
        `将节点 x/y/width/height 取整为 ${grid} 的倍数`);
    }
  }

  return { findings, summary: summarize(findings) };
}

function summarize(findings) {
  let errors = 0, warnings = 0, certain = 0, heuristic = 0;
  for (const f of findings) {
    if (f.severity === 'error') errors++; else warnings++;
    if (f.confidence === 'certain') certain++; else heuristic++;
  }
  return { total: findings.length, errors, warnings, certain, heuristic };
}

function toSarif(filePath, findings) {
  return {
    version: '2.1.0',
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    runs: [{
      tool: { driver: { name: 'diagsmith', version: '1.0.0' } },
      results: findings.map((f) => ({
        ruleId: f.rule,
        level: f.severity === 'error' ? 'error' : 'warning',
        message: { text: f.fix ? `${f.message}。建议：${f.fix}` : f.message },
        properties: { confidence: f.confidence },
        locations: [{ physicalLocation: { artifactLocation: { uri: path.basename(filePath) }, region: { startLine: f.line } } }]
      }))
    }]
  };
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('--help') || args.includes('-h')) {
    console.log(usage());
    return 0;
  }
  const target = args.find((a) => !a.startsWith('--'));
  if (!target) throw new Error('请指定待检查的 .html 或 .svg 文件');

  const getOpt = (name, fb = null) => {
    const i = args.indexOf(name);
    return i !== -1 && i + 1 < args.length ? args[i + 1] : fb;
  };
  const contractPath = getOpt('--contract');
  const detail = getOpt('--detail', 'balanced');
  const asJson = args.includes('--json');
  const format = getOpt('--format');
  const strict = args.includes('--strict');

  const contract = contractPath ? JSON.parse(await fs.readFile(contractPath, 'utf8')) : null;
  const src = await fs.readFile(target, 'utf8');
  const res = checkDiagramSource(src, target, { contract, detail });

  if (format === 'sarif') {
    console.log(JSON.stringify(toSarif(target, res.findings), null, 2));
  } else if (asJson) {
    console.log(JSON.stringify({ file: target, ...res }, null, 2));
  } else {
    console.log(`diagsmith checks: ${target} -> ${res.summary.errors} error, ${res.summary.warnings} warning`);
    for (const f of res.findings) {
      console.log(`  [${f.severity.toUpperCase()}/${f.confidence}] ${f.rule} L${f.line}: ${f.message}`);
      if (f.fix) console.log(`    -> ${f.fix}`);
    }
  }
  return (strict && res.summary.errors > 0) ? 1 : 0;
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirect) runMain(main, 'diagsmith-checks');
