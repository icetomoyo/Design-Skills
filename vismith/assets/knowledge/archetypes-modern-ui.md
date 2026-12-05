---
id: archetypes-modern-ui
title: 现代高审美视觉语法原型（Modern UI Archetypes）
category: style-direction
product_types: [saas-dashboard, admin-console, marketing-site, consumer-app, creative, data-intensive]
tech_stacks: [html, react, vue, tailwind, css]
kind: principle
source: original
scope_note: 从零生成或重设计时的现代视觉数值标杆与明暗梯队分工；具体色值从 contract.mjs palettes（30 套）选取
---

顶级现代产品的精致感来自**准确的明度梯队、匹配的边线与字重、以及克制的信号面积**。先按场景落对大类，再用 `contract.mjs palettes` 选定具体预校准色板：

1. **纯白通栏 / 瑞士极简浅场**（`flagship-platinum` / `swiss-mono` / `crisp-coral` / `electric-indigo`）
   - 画布 `#FFFFFF` 或 `#FAFAFA`，靠通栏明度交替、影代边（`0 0 0 1px rgba(0,0,0,0.08)`）或摄影本身分层，不硬套灰底白卡；高饱和品牌色严控 `<5%` 面积。

2. **温润微染纸面与出版印刷**（`warm-studio` / `fintech-cool` / `archival-ink` / `literary-parchment` / `broadsheet-press`）
   - 低彩度纸面（`OKLCH C <= 0.016`，绝不发脏色），配等宽数字或 1–2px 印刷栏线；`broadsheet-press` 可用 0–4px 锐角零阴影做强编辑感。

3. **柔暗全天候工作台（Dimmed Dark，`#16181C`–`#1B1F26`）**（`dimmed-slate` / `industrial-console`）
   - **密集表格、多态交互图谱、长时阅读与运维台首选暗色**：底面抬离黑位压区，上下同时留出深色井区与亮色浮层，消除纯黑眩光。

4. **精密深暗控制台与仪器（Precision Dark，`#090A0C`–`#12110F`）**（`graphite-console` / `obsidian-instrument` / `emerald-studio` / `warm-charcoal` / `deep-forest-teal`）
   - 四阶无彩/微染明度阶梯（无投影），边线 `12%–14%` 雾白，次级文字保住 APCA `|Lc| >= 60`（`#AAB4C2`+），图表/仪器主线条 `>= 1.25px`。

5. **纯黑 OLED 剧场（True-Black OLED，`#000000`–`#050505`）**（`high-contrast-noir` / `void-editorial` / `velocity-volt` / `cobalt-noir`）
   - **仅适配旗舰发布、摄影/硬件展示、极简宣言等强视觉场景**，默认避开长文与多态微字图谱；使用时必须配套：**表面跃迁 `ΔL* >= +5`（`#050505→#141416→#202024`）、实感边线 `16%–19%`、SVG 结构线 `>= 1.25px` 且 `>= 22%` 白、`<= 13px` 小字字重 `500–600`**。

6. **高密工程骨架与强氛围首屏**
   - 后台工作台：220–240px 轻侧栏 + 52px 单行顶栏 + 无框竖线指标带 + 36px 淡线表；官网展示：非对称首屏配真实可交互微界面/数据演示，禁用三列等宽图标卡与紫蓝渐变光晕。
