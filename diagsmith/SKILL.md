---
name: diagsmith
description: 编辑级图表与示意图设计与自检技能。维护机器可读 Diagram Contract（.diagsmith/contract.json，可一键继承 .vismith/contract.json，支持色板防撞脸抽签），按 Generate/Refine/Redraw/Review/Contract 模式与语义模式路由绘制 32 类自包含 HTML+SVG 图表（含等轴测爆炸分层、环形飞轮、桑基、雷达、热力图、鱼骨、架构、时序等，按需加载 SVG 几何配方与 32 枚矢量图标），支持 Mermaid/draw.io/Excalidraw/PlantUML 四大导入重绘，运行 14 条静态/几何检查（DG-01~DG-14）与 8 条本地 Chrome CDP 真实 getBBox() 渲染门禁（DV-01~DV-08），并支持 PNG/SVG/PDF 导出与跨会话设计记忆。适用于技术与叙事图表的设计、重绘、精修与审查；不适用于整站前端 UI（用 vismith）或视频剪辑（用 cutsmith）。
---

# Diagsmith — Editorial, Self-Verifying Diagram Skill

## 何时使用
- 从零绘制高质感、无阴影、4px 网格的自包含 HTML+SVG 技术/分析/叙事图表
- 审查既有 SVG / HTML / Mermaid 图表的布局重叠、连线几何、中文撑框与对比度缺陷
- 从 `.mmd` / Markdown Mermaid 块 / `.drawio` 提取逻辑拓扑，按目标载体（文档/幻灯片/社媒）彻底重绘
- 对已有图表做最小 diff 精修或导出干净的 PNG / SVG

## 何时不用
- 3 列以内纯属性对比 → 直接写 Markdown 表格
- 完整前端应用/页面设计 → 交给 `vismith`
- 视频素材搜集与剪辑 → 交给 `cutsmith`

## 主流程（先过第 0 步，再按五步顺序，五种模式共用）

0. **Runtime**：运行 `node -v`，版本 ≥ 18 进入后续步骤。无可用 Node 时向用户说明并按 `references/routing.md §5` 走无 Node 指导模式，交付时逐项声明未运行的校验脚本。完成判据：已确认运行模式（标准 / 无 Node 指导）。
1. **Route**：判定 **模式**（`generate` / `refine` / `redraw` / `review` / `contract`）× **语义模式（如行为相关）** × **18 核心图型** × **尺寸预设**（默认 `doc-inline`）。规则与判定表见 `references/routing.md`。先输出一行路由结论 `[diagsmith] mode=<m> type=<t> preset=<p> [pattern=<sp>]`，在有交互用户且需求未钉死时用一句简短计划确认后再动笔。完成判据：模式、图型、预设与删除测试结论已落定。
2. **Contract**：检查项目根 `.diagsmith/contract.json`。存在 → 加载为最高优先约束；不存在 → 若项目已有 `.vismith/contract.json`，优先提议运行 `node scripts/contract.mjs inherit --vismith .vismith/contract.json --dir <项目>` 继承品牌色板与字体；否则按 `references/contract.md` 选用预校准色板或自定义令牌建立契约。完成判据：有效契约已加载，或无契约降级已声明。
3. **Work**：按模式加载对应协议执行——
   - `generate`：加载 `references/geometry.md` + 对应图型组（`references/types-structural.md` 或 `references/types-behavioral.md`），基于 `assets/templates/` 输出单文件 HTML+SVG。
   - `redraw`：先运行 `node scripts/extract.mjs <输入>` 提取拓扑，再按 `references/redraw.md` 设定四旋钮并输出保真账本（Fidelity Ledger）。
   - `review` / `refine`：按 `references/review.md` 执行审查打分或最小 diff 精修。
   完成判据：目标图表文件或审查报告已落盘，且全部节点/连线符合复杂度与几何预算。
4. **Verify**：按顺序过三层门禁——
   - 静态与几何门禁：`node scripts/checks.mjs <file.html> [--contract .diagsmith/contract.json] [--strict]`（`DG-01~DG-14`），逐条按像素提示修完所有 `error` 后重跑至 0 error；
   - 渲染态 DOM 门禁与审图：`node scripts/render.mjs <file.html> --preview <临时目录>/preview.png [--strict]`（`DV-01~DV-08`，实测真实 `getBBox()` 文字撑框与碰撞），并按 `references/visual-check.md` 打开预览图做六维看图巡检（`0 error ≠ ship`；无本机 Chrome/Edge 自动降级并声明）；
   - 如用户明确要求导出，再执行 `--export-png` / `--export-svg`（绝不擅自生成额外导出文件）。
   完成判据：静态与渲染门禁均通过（或已诚实声明降级），视觉巡检无未决缺陷。
5. **Remember**：按 `references/memory.md` 将关键取舍写入 `.diagsmith/decisions.log.md`，`review` 结论落盘至 `.diagsmith/reviews/`。完成判据：记忆文件已同步。

## 脚本速查（均在 `diagsmith/` 目录内，零依赖 Node ESM）
- `node scripts/recipe.mjs list [--family systems|behavior|spatial|time|analytical]` / `show <type>` / `icons [--query <词>]` / `iso --layers N` / `polar --sides N`
- `node scripts/contract.mjs palettes [--tone light|dark]` / `roll [--tone light|dark] [--dir <项目>] [--record]` / `presets`
- `node scripts/contract.mjs init --dir <项目> --palette <id> [--preset doc-inline] [--force]`
- `node scripts/contract.mjs inherit --vismith .vismith/contract.json --dir <项目> [--force]`
- `node scripts/contract.mjs validate .diagsmith/contract.json`
- `node scripts/extract.mjs <input.mmd|doc.md|arch.drawio|scene.excalidraw|seq.puml> [--json]`
- `node scripts/checks.mjs <file.html|file.svg> [--contract .diagsmith/contract.json] [--json|--format sarif] [--detail balanced|faithful] [--strict]`
- `node scripts/render.mjs <file.html> [--preview <tmp.png>] [--export-png <out.png>] [--export-svg <out.svg>] [--export-pdf <out.pdf>] [--scale 1|2] [--full-page] [--json] [--strict]`

## 铁律
1. **删除优先**：能合并的节点合并，布局已表达的关系去掉连线；默认目标密度 4/10（≤ 9 节点、≤ 12 条连线、≤ 2 个焦点强调元素）。
2. **编辑级纯净**：全正交折线（零斜线）、1px 细线边框、4px 结构网格、零投影阴影、离线无外链字体与图像、无障碍 `<svg role="img" aria-labelledby="...">`（`<title>` 置首）。
3. **语义先于形式**：涉及排队瓶颈、信任边界、状态生命周期、前后演进时，先查 `assets/knowledge/semantic-patterns.md` 锁定语义原语，再定布局图型。
4. **置信度纪律**：`confidence=certain` 为确定性错误，修到 0；`confidence=heuristic` 为待确认提示，结合上下文确认后再动。
5. **降级诚实**：无 Chrome/Edge 时跳过 CDP 渲染并声明「仅完成静态与几何检查，未做真实渲染与看图验证」；无 Node 时按指导模式交付并声明未运行校验脚本。

详细协议：`references/routing.md`、`contract.md`、`geometry.md`、`types-structural.md`、`types-behavioral.md`、`redraw.md`、`review.md`、`visual-check.md`、`memory.md`。
