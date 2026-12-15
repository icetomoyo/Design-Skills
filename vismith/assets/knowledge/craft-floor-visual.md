---
id: craft-floor-visual
title: 视觉工艺底线与表面阶梯（Craft Floor & Surface Ladder）
category: anti-slop
product_types: [saas-dashboard, admin-console, marketing-site, consumer-app, creative, data-intensive]
tech_stacks: [html, react, vue, tailwind, css]
kind: principle
source: original (principles synthesized from hallmark craft.md/gates.md MIT + impeccable craft-floor.md/mode-operate.md Apache-2.0)
scope_note: 全部界面生成与精修的默认视觉下限；用户明确 brief 指定除外
---

工程校验全绿不等于好看。在对比度与语义达标之上，守住现代界面工艺底线：

### 1. 表面阶梯（Surface Ladder，按层只升一级）
层次：**留白 → 1px 极淡分割线 → 微色差井区（无边框）→ 单层容器**。
- **边线是低语**：浅底 `rgba(0,0,0,0.08)`（行分割 `0.05`），深底 `rgba(255,255,255,0.08)`（内部 `0.05`）；避免满屏实色粗灰框（如 `#cbd5e1`）。
- **阴影与边框二选一**：浅底用极细影代边（`0 0 0 1px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.03)`）或 1px 淡边，不叠厚影；深底靠**明度阶梯**（画布 → 侧栏 → 面板 → 浮起），不用暗底投影。
- **禁止卡片套卡片（box-in-box）**：不在白卡内再套带边框小卡；同级指标用 1px 淡线分栏，而非孤立盒卡。

### 2. 必拒的廉价视觉反模式
- **彩色粗左边框（side-stripe）**：禁在卡片/状态块左侧加 3–4px 粗彩竖条；状态用 `6px` 色点 + 文字或低饱和微染标签。
- **编号与全大写戏服**：禁常规区块贴 `KPI-01`、`01/02/03` 编号或标题上方全大写宽字距眉题（eyebrow）。
- **等宽字体戏服**：`monospace` 仅用于代码、路径、数值与时间戳，不用于导航、标签与按钮。
- **满屏 700 粗体与彩色壁纸**：标题用 `weight 500–600` + `-0.02em`，数字配 `tabular-nums`；**主画布彩度 OKLCH `C <= 0.015`**（禁淡紫/浓青壁纸），禁暗底亮青（cyan-on-dark）、紫蓝渐变与多高饱和色铺屏——95% 归中性色，主信号色 `<5–10%`（优先 `contract.mjs palettes`）。

### 3. 原生表面、事实文案与 Operate 分轨
- **浏览器原生表面主题化**：`::selection`、`caret-color`、滚动条（scrollbar）、焦点环、`text-underline-offset` 与表格/指标 `tabular-nums` 随契约色板定制，不裸露浏览器默认蓝/灰。
- **事实性文案纪律**：精修或改版时不擅自改写既有真实业务文案，也不编造价格、客户或指标主张；修改事实内容前先征询用户。
- **Operate / Read 分轨**：先做出一流产品壳（清晰侧栏或单行顶栏、对齐网格、标准控件），视觉方向只贡献**色板气质、表面阶梯、密度与 1 个签名组件**，不用物理道具戏服替代结构。
- **图表质感**：1.5–2px 折线 + 淡面积渐变（`0.12 → 0`）+ `6%` 水平参考线，去冗余图例框。
