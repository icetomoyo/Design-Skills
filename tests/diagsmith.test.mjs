import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import zlib from 'node:zlib';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { validateContractObject, buildInheritedContract } from '../diagsmith/scripts/contract.mjs';
import { checkDiagramSource } from '../diagsmith/scripts/checks.mjs';
import { extractMermaidBlock, extractDrawioXml, extractExcalidrawJson, extractPlantUml, extractFromSource } from '../diagsmith/scripts/extract.mjs';
import { extractStandaloneSvg, runRenderAudit, findBrowser } from '../diagsmith/scripts/render.mjs';
import { projectIsoSlab, projectPolarRing } from '../diagsmith/scripts/recipe.mjs';

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const DIAG_SCRIPTS = path.join(ROOT, 'diagsmith', 'scripts');

const CLEAN_DIAGRAM = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>订单请求链路</title>
<style>
  :root {
    --ds-paper: #f7f6f2; --ds-paper2: #ffffff; --ds-ink: #1f2430;
    --ds-muted: #525b6c; --ds-rule: #d5d8de; --ds-accent: #b83f1d;
    --ds-accent-tint: #fbf0ec; --ds-link: #1f5b8f;
    --ds-font-sans: "PingFang SC", "Microsoft YaHei", sans-serif;
    --ds-font-mono: Consolas, monospace;
  }
  .svg-frame { overflow-x: auto; }
  .svg-frame svg { min-width: 880px; }
</style>
</head>
<body>
<div class="svg-frame">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 880 320" role="img" aria-labelledby="order-flow-title order-flow-desc">
  <title id="order-flow-title">订单核心请求链路</title>
  <desc id="order-flow-desc">展示客户端经网关调用订单服务并写入主库的正交架构图。</desc>
  <defs>
    <marker id="order-flow-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#525b6c" />
    </marker>
  </defs>
  <rect x="0" y="0" width="880" height="320" fill="#ffffff" />
  <!-- Connectors -->
  <path d="M 200 124 H 320" fill="none" stroke="#525b6c" stroke-width="1.5" marker-end="url(#order-flow-arrow)" />
  <path d="M 480 124 H 600" fill="none" stroke="#b83f1d" stroke-width="1.5" marker-end="url(#order-flow-arrow)" />
  <!-- Arrow label masks -->
  <rect x="232" y="102" width="56" height="14" fill="#ffffff" />
  <text x="260" y="113" text-anchor="middle" font-size="10" font-family="Consolas, monospace" fill="#525b6c">HTTPS</text>
  <!-- Nodes -->
  <rect x="40" y="92" width="160" height="64" rx="6" fill="#ffffff" stroke="#1f2430" stroke-width="1" />
  <text x="120" y="120" text-anchor="middle" font-size="13" font-weight="600" fill="#1f2430">Web 客户端</text>
  <text x="120" y="140" text-anchor="middle" font-size="10" font-family="Consolas, monospace" fill="#525b6c">HTTPS / TLS 1.3</text>

  <rect x="320" y="92" width="160" height="64" rx="6" fill="#fbf0ec" stroke="#b83f1d" stroke-width="1.5" />
  <text x="400" y="120" text-anchor="middle" font-size="13" font-weight="600" fill="#1f2430">订单网关</text>
  <text x="400" y="140" text-anchor="middle" font-size="10" font-family="Consolas, monospace" fill="#b83f1d">JWT + 限流</text>

  <rect x="600" y="92" width="160" height="64" rx="6" fill="#f7f6f2" stroke="#1f2430" stroke-width="1" />
  <text x="680" y="120" text-anchor="middle" font-size="13" font-weight="600" fill="#1f2430">订单主库</text>
  <text x="680" y="140" text-anchor="middle" font-size="10" font-family="Consolas, monospace" fill="#525b6c">PostgreSQL 16</text>
</svg>
</div>
</body>
</html>`;

describe('diagsmith suite', () => {
  const tmpDirs = [];
  const makeTmp = async () => {
    const d = await fs.mkdtemp(path.join(os.tmpdir(), 'diagsmith-test-'));
    tmpDirs.push(d);
    return d;
  };

  after(async () => {
    for (const d of tmpDirs) {
      await fs.rm(d, { recursive: true, force: true });
    }
  });

  it('all 12 curated palettes pass contract WCAG validation', async () => {
    const palettes = JSON.parse(await fs.readFile(path.join(ROOT, 'diagsmith', 'assets', 'palettes.json'), 'utf8'));
    assert.equal(palettes.length, 12);
    for (const p of palettes) {
      const c = {
        version: '1.0', project: 'test',
        palette: p,
        typography: { title: 'serif', sans: 'sans-serif', mono: 'monospace', fontSource: 'system' },
        layout: { grid: 4, maxNodes: 9, maxArrows: 12, maxFocal: 2, defaultPreset: 'doc-inline' },
        invariants: ['no-shadows']
      };
      const res = validateContractObject(c);
      assert.equal(res.ok, true, `palette ${p.id} failed: ${res.errors.join(', ')}`);
    }
  });

  it('contract.mjs inherits from vismith contract and auto-calibrates low contrast', async () => {
    const vismithFake = {
      project: 'demo-app',
      palette: 'bright',
      tokens: {
        colors: { bg: '#f8f9fa', surface: '#ffffff', text: '#111827', muted: '#9ca3af', accent: '#facc15', border: '#e5e7eb' },
        typography: { heading: 'Georgia, serif', body: 'Inter, sans-serif', mono: 'Consolas, monospace' }
      }
    };
    const { contract, adjustments } = buildInheritedContract(vismithFake, 'demo-app');
    assert.ok(adjustments.length >= 2, 'low-contrast muted & yellow accent should be auto-calibrated');
    const v = validateContractObject(contract);
    assert.equal(v.ok, true, v.errors.join('; '));

    const tmp = await makeTmp();
    const visPath = path.join(tmp, 'vismith.json');
    await fs.writeFile(visPath, JSON.stringify(vismithFake), 'utf8');
    const { stdout } = await execFileAsync('node', [
      path.join(DIAG_SCRIPTS, 'contract.mjs'), 'inherit', '--vismith', visPath, '--dir', tmp, '--json'
    ]);
    const out = JSON.parse(stdout);
    assert.equal(out.contract.source.kind, 'vismith');
  });

  it('checks.mjs passes clean bilingual diagram with 0 errors and 0 warnings', () => {
    const res = checkDiagramSource(CLEAN_DIAGRAM, 'clean.html');
    assert.equal(res.summary.errors, 0, JSON.stringify(res.findings, null, 2));
    assert.equal(res.summary.warnings, 0, JSON.stringify(res.findings, null, 2));
  });

  it('checks.mjs catches geometry, CJK overflow, anti-slop, contrast, and a11y defects', () => {
    const broken = `<!DOCTYPE html><html lang="zh-CN"><head><style>.card{box-shadow:0 4px 12px rgba(0,0,0,.2)}</style></head><body>
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 220">
      <defs><filter id="sh"><feDropShadow dx="0" dy="2" stdDeviation="3"/></filter></defs>
      <rect x="0" y="0" width="400" height="220" fill="#ffffff"/>
      <!-- diagonal + transit through middle box -->
      <path d="M 100 80 L 320 120" fill="none" stroke="#525b6c" marker-end="url(#a)"/>
      <!-- label mask clipped by later node -->
      <rect x="145" y="70" width="60" height="14" fill="#ffffff"/>
      <!-- overlapping nodes + CJK overflow + low contrast -->
      <rect x="20" y="50" width="80" height="60" fill="#ffffff" stroke="#1f2430"/>
      <text x="60" y="84" text-anchor="middle" font-size="14" fill="#c8cdd6">超长中文微服务聚合编排网关节点</text>
      <rect x="160" y="50" width="90" height="60" fill="#ffffff" stroke="#1f2430"/>
      <rect x="230" y="60" width="90" height="60" fill="#ffffff" stroke="#1f2430"/>
    </svg></body></html>`;
    const res = checkDiagramSource(broken, 'broken.html');
    const rules = new Set(res.findings.map((f) => f.rule));
    for (const expected of ['DG-01', 'DG-04', 'DG-05', 'DG-08', 'DG-09', 'DG-10', 'DG-13']) {
      assert.ok(rules.has(expected), `expected ${expected} in ${[...rules].join(',')}`);
    }
  });

  it('checks.mjs catches sequence lifeline occluded by later opaque ALT fragment box (DG-08)', () => {
    const occluded = `<!DOCTYPE html><html lang="zh-CN"><body><div class="svg-frame" style="overflow-x:auto">
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400" role="img" aria-labelledby="s-t s-d">
      <title id="s-t">时序图</title><desc id="s-d">生命线被遮挡回归用例</desc>
      <rect x="0" y="0" width="600" height="400" fill="#ffffff"/>
      <line x1="140" y1="80" x2="140" y2="360" stroke="#99aabb" stroke-dasharray="4,4"/>
      <rect x="40" y="140" width="520" height="160" fill="#f4f7f9" stroke="#cfdbe2"/>
    </svg></div></body></html>`;
    const res = checkDiagramSource(occluded, 'occluded.html');
    assert.ok(res.findings.some((f) => f.rule === 'DG-08' && f.message.includes('生命线')), JSON.stringify(res.findings, null, 2));
  });

  it('checks.mjs emits valid SARIF 2.1.0 via CLI', async () => {
    const tmp = await makeTmp();
    const f = path.join(tmp, 'clean.html');
    await fs.writeFile(f, CLEAN_DIAGRAM, 'utf8');
    const { stdout } = await execFileAsync('node', [
      path.join(DIAG_SCRIPTS, 'checks.mjs'), f, '--format', 'sarif', '--strict'
    ]);
    const sarif = JSON.parse(stdout);
    assert.equal(sarif.version, '2.1.0');
    assert.equal(sarif.runs[0].results.length, 0);
  });

  it('extract.mjs extracts Mermaid flowchart/sequence/sankey and compressed draw.io', () => {
    const mmd = `flowchart LR
      subgraph Core["核心链路"]
        GW[API 网关] -->|鉴权| ORD[订单服务]
        ORD -.-> DB[(PostgreSQL)]
      end`;
    const d1 = extractMermaidBlock(mmd);
    assert.equal(d1.diagramTypeHint, 'architecture');
    assert.equal(d1.stats.nodeCount, 3);
    assert.equal(d1.stats.edgeCount, 2);
    assert.equal(d1.stats.groupCount, 1);

    const md = '# Doc\n```mermaid\nsequenceDiagram\nClient->>API: POST /pay\nAPI-->>Client: 200 OK\n```\n';
    const [d2] = extractFromSource(md, 'doc.md');
    assert.equal(d2.diagramTypeHint, 'sequence');
    assert.equal(d2.stats.edgeCount, 2);

    const innerModel = `<mxGraphModel><root>
      <mxCell id="0"/><mxCell id="1" parent="0"/>
      <mxCell id="n1" value="入口网关" vertex="1" parent="1"/>
      <mxCell id="n2" value="订单库" style="shape=cylinder" vertex="1" parent="1"/>
      <mxCell id="e1" value="写入" edge="1" source="n1" target="n2" parent="1"/>
    </root></mxGraphModel>`;
    const compressed = zlib.deflateRawSync(Buffer.from(encodeURIComponent(innerModel), 'utf8')).toString('base64');
    const drawio = `<mxfile><diagram id="p1" name="Page-1">${compressed}</diagram></mxfile>`;
    const d3 = extractDrawioXml(drawio);
    assert.equal(d3.sourceFormat, 'drawio');
    assert.equal(d3.stats.nodeCount, 2);
    assert.equal(d3.stats.edgeCount, 1);
    assert.equal(d3.nodes.find((n) => n.id === 'n2').shape, 'database');
  });

  it('render.mjs supports standalone SVG export and graceful no-browser degradation', async () => {
    const tmp = await makeTmp();
    const htmlFile = path.join(tmp, 'clean.html');
    const svgOut = path.join(tmp, 'out.svg');
    await fs.writeFile(htmlFile, CLEAN_DIAGRAM, 'utf8');

    const res = await runRenderAudit(htmlFile, { browser: 'none', exportSvg: svgOut });
    assert.equal(res.degraded, true);
    const svgTxt = await fs.readFile(svgOut, 'utf8');
    assert.ok(svgTxt.startsWith('<?xml') && svgTxt.includes('--ds-accent'));
    assert.ok(extractStandaloneSvg(CLEAN_DIAGRAM).includes('<svg'));
  });

  it('render.mjs real CDP catches real CJK text overflow (DV-01) when Chrome/Edge is available', async () => {
    const browser = await findBrowser();
    if (!browser) return; // graceful skip on headless CI without browser
    const tmp = await makeTmp();
    const cleanPath = path.join(tmp, 'clean.html');
    const previewPath = path.join(tmp, 'preview.png');
    await fs.writeFile(cleanPath, CLEAN_DIAGRAM, 'utf8');
    const okRes = await runRenderAudit(cleanPath, { preview: previewPath });
    assert.equal(okRes.degraded, false);
    assert.equal(okRes.summary.errors, 0, JSON.stringify(okRes.findings, null, 2));
    const st = await fs.stat(previewPath);
    assert.ok(st.size > 1000, 'preview PNG should be non-empty');

    const overflowHtml = CLEAN_DIAGRAM.replace('Web 客户端', '超级无敌非常长的中文前端多端统一接入客户端节点名称');
    const badPath = path.join(tmp, 'bad.html');
    await fs.writeFile(badPath, overflowHtml, 'utf8');
    const badRes = await runRenderAudit(badPath, {});
    assert.ok(badRes.findings.some((f) => f.rule === 'DV-01'), JSON.stringify(badRes.findings, null, 2));
  });

  it('v0.2: recipe.mjs (32 types + 32 icons + iso/polar), Excalidraw/PlantUML/gitGraph extractors, and contract roll', async () => {
    const { stdout: listOut } = await execFileAsync('node', [path.join(DIAG_SCRIPTS, 'recipe.mjs'), 'list', '--json']);
    assert.equal(JSON.parse(listOut).length, 32);
    const { stdout: iconOut } = await execFileAsync('node', [path.join(DIAG_SCRIPTS, 'recipe.mjs'), 'icons', '--json']);
    assert.equal(JSON.parse(iconOut).length, 32);
    const slab = projectIsoSlab({ cx: 300, cy: 400, w: 160, d: 120, thick: 12, z: 60 });
    assert.ok(slab.topPolygon.split(' ').length === 4);
    const ring = projectPolarRing({ sides: 6, r: 100 });
    assert.equal(ring.vertices.length, 6);

    const ex = extractExcalidrawJson({
      type: 'excalidraw',
      elements: [
        { id: 'r1', type: 'rectangle' }, { id: 't1', type: 'text', containerId: 'r1', text: 'API Gateway' },
        { id: 'r2', type: 'rectangle' }, { id: 't2', type: 'text', containerId: 'r2', text: 'Orders DB' },
        { id: 'a1', type: 'arrow', startBinding: { elementId: 'r1' }, endBinding: { elementId: 'r2' }, strokeStyle: 'dashed' }
      ]
    });
    assert.equal(ex.sourceFormat, 'excalidraw');
    assert.equal(ex.stats.nodeCount, 2);
    assert.equal(ex.edges[0].dashed, true);

    const puml = extractPlantUml('@startuml\nparticipant "Client" as C\nparticipant "Auth" as A\nC -> A : POST /token\nA --> C : 200 OK\n@enduml');
    assert.equal(puml.sourceFormat, 'plantuml');
    assert.equal(puml.diagramTypeHint, 'sequence');
    assert.equal(puml.stats.edgeCount, 2);

    const gg = extractMermaidBlock('gitGraph\ncommit id:"init"\nbranch feat\ncommit id:"c2" type: HIGHLIGHT\ncheckout main\nmerge feat');
    assert.equal(gg.diagramTypeHint, 'git-graph');
    assert.ok(gg.stats.nodeCount >= 3);

    const tmp = await makeTmp();
    const { stdout: roll1 } = await execFileAsync('node', [path.join(DIAG_SCRIPTS, 'contract.mjs'), 'roll', '--tone', 'dark', '--dir', tmp, '--record', '--json']);
    const firstId = JSON.parse(roll1).picked.id;
    const { stdout: roll2 } = await execFileAsync('node', [path.join(DIAG_SCRIPTS, 'contract.mjs'), 'roll', '--tone', 'dark', '--dir', tmp, '--record', '--json']);
    assert.notEqual(JSON.parse(roll2).picked.id, firstId, 'consecutive palette roll should avoid repeating recent pick');
  });

  it('diagsmith budget.mjs passes', async () => {
    const { stdout } = await execFileAsync('node', [path.join(DIAG_SCRIPTS, 'budget.mjs')]);
    assert.ok(stdout.includes('全部在预算内'), stdout);
  });
});
