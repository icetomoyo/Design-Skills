# Review & Refine — 既有图表审查与最小 diff 精修

## 1. Review 模式（独立体检，不直接改原文件）

适用对象：任意 `.html` 内嵌 SVG、独立 `.svg` 文件，或 `.mmd` / `.drawio` 源文件。

### 执行步骤
1. 若为 `.html` / `.svg`：先跑 `node scripts/checks.mjs <目标> [--contract .diagsmith/contract.json] --json`。
2. 若为 `.html` 且本机有 Chrome/Edge：再跑 `node scripts/render.mjs <目标> --preview <临时目录>/review.png --json`，并打开预览图按 `references/visual-check.md` 做六维目视巡检。
3. 若为 `.mmd` / `.drawio`：先跑 `node scripts/extract.mjs <目标> --json`，审查其拓扑复杂度（节点数、边数、孤立节点、环路、枢纽过载、是否应改用表格或拆图）。
4. 按五维打分卡汇总结论，并将报告写入 `.diagsmith/reviews/<日期>-<slug>.md`。

### 五维审查评分卡（每维 1–5 分）
- **信息克制（Signal）**：是否存在冗余节点、可合并框或超过 2 个焦点色？
- **几何整洁（Geometry）**：是否存在斜线、连线穿框、节点重叠、遮罩被遮挡或端口挤在一起？
- **排印可读（Typography & CJK）**：真实渲染下是否撑框、字号是否过小（<9px）、中英混排是否拥挤？
- **对比与无障碍（Contrast & A11y）**：WCAG AA 是否达标？是否具备 `<title>` / `<desc>` 与窄屏滚动保护？
- **契约一致（Contract）**：是否遵循 `.diagsmith/contract.json`（或 `.vismith/contract.json`）色板、零阴影与 4px 网格？

每条 `critical` 问题必须附带精确到像素或属性的可执行修复指令（如「节点 `API 网关` 宽 120px 不足以容纳中文标题，请扩宽至 144px 并将其右侧 `订单服务` 右移 24px」）。

## 2. Refine 模式（最小 diff 精修）

- 严格遵守最小改动原则：只修用户指明或门禁报出的缺陷，保留既有语义、未出错区域布局与契约 invariants。
- 移动节点时必须**同步平移其内部文字与附着连线端点**，避免制造悬空箭头或脱框文字。
- 精修后必须复跑 `checks.mjs`（0 error）与 `render.mjs`（0 error），并复查渲染图确认无新回归。
