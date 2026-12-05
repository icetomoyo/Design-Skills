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

工程校验全绿不等于好看。在对比度与语义达标之上，必须守住现代界面的视觉工艺底线：

### 1. 表面阶梯（Surface Ladder，按层次只升一级）
层次顺序：**留白 → 1px 极淡分割线 → 微色差井区（无边框）→ 单层容器**。
- **边线是低语，不是围墙**：浅底用 `rgba(0,0,0,0.08)`（内部行分割 `0.05`），深底用 `rgba(255,255,255,0.08)`（内部 `0.05`）；避免满屏实色粗灰边框（如 `#cbd5e1`）框住所有块。
- **阴影与边框二选一**：浅底容器用极细影代边（`0 0 0 1px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.03)`）或 1px 淡边，不叠厚重投影；深底靠**明度阶梯**分层（画布 → 侧栏 → 面板 → 浮起），不用暗底投影。
- **禁止卡片套卡片（box-in-box）**：不在外层白卡里再套一排带边框的小白卡；同级指标优先用横向/纵向 1px 淡线分栏，而非四张孤立盒卡。

### 2. 必拒的廉价视觉反模式
- **彩色粗左边框（side-stripe）**：禁止在卡片或状态块左侧加 3–4px 绿/黄/红粗竖条；状态用 `6px` 色点 + 清晰文字或低饱和微染标签表达。
- **编号与全大写装饰戏服**：禁止给常规指标/区块贴 `KPI-01`、`01/02/03` 编号或标题上方全大写宽字距小标签（eyebrow）。
- **等宽字体当技术戏服**：`monospace` 只用于代码、路径、精确数值与时间戳，不用于导航、普通标签与按钮。
- **满屏 700 粗体、彩色壁纸与多色撞戏**：界面标题优先用 `weight 500–600` + 微紧字距（`-0.02em`），数字配 `tabular-nums`；**主画布彩度控制在 OKLCH `C <= 0.015`**（严禁把整页刷成淡紫/浓青壁纸），严禁暗底亮青（cyan-on-dark）与紫蓝渐变，严禁三四种高饱和色同时铺满大面积控件（如亮青配明黄琴键）——95% 画面归低彩度中性色，主信号色面积 `<5–10%`（优先直接用 `contract.mjs palettes` 的预校准色板）。

### 3. Operate（工具/后台）与展示页分轨
- **Operate / Read 界面**：先做出该品类一流的现代产品壳（清晰侧栏或单行精炼顶栏、对齐网格、稳定标准控件），视觉方向只贡献**色板气质、表面阶梯、密度与 1 个融入界面的签名组件**，绝不用物理道具戏服替代产品结构。
- **图表质感**：1.5–2px 利落折线 + 极淡面积渐变（`0.12 → 0`）+ 极淡水平参考线（`6%` 透明），去掉冗余图例框与拥挤文字。
