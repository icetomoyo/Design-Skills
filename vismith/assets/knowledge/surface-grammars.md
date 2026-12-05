---
id: surface-grammars
title: 表面材质语法与极性选型（Surface Grammars）
category: style-direction
product_types: [saas-dashboard, admin-console, marketing-site, consumer-app, creative, data-intensive]
tech_stacks: [html, react, vue, tailwind, css]
kind: principle
source: original
scope_note: 12 套正交表面材质（surfaces.json）的极性约束、适用场景与 CLI 检索用法；日常默认 clean-layered
---

色板（`palettes.json`）决定明暗与色相，表面材质语法（`surfaces.json`，12 套）决定物理质感、边框与投影策略。两者正交组合，通过 `contract.mjs surfaces` / `contract.mjs surface <id>` 按需检索，并可在 `direction.mjs` 候选中声明 `surface` 字段与 `contract.mjs init --surface <id>` 写入契约。

### 1. 12 套表面材质与极性约束（supported_tones）
- **双极性（light + dark）**：`clean-layered`（日常默认微阴影/暗底明度阶梯）、`tactile-hardware`（工业精密硬件与旋钮面板）、`glassmorphism`（毛玻璃/玻璃拟态，init 自动清理 `do_not` 冲突项）
- **纯浅色（light）**：`neumorphism`（新拟态柔光浮雕，画布忌纯白 `#FFFFFF`）、`neobrutalism`（新粗野硬框偏移投影）、`claymorphism`（黏土态蓬松圆润）、`paper-cut`（纸雕层叠裁切）、`candy-arcade`（糖果街机立体按键）、`risograph-bauhaus`（孔版印刷包豪斯叠印）、`retro-os`（复古桌面 90s 窗口斜角框）、`e-ink-paper`（墨水屏纸感高对比印刷）
- **纯暗色（dark）**：`crt-synth`（CRT 示波器荧光屏网格）

### 2. 极性护栏与检查联动
- `contract.mjs init --palette <p> --surface <s>` 默认拦截跨极性组合（退出码 2 并给出 `recommended_palettes`；确需强配用 `--force`）。
- `direction.mjs` 校验候选 `surface` / `palette` 合法性与 `paper_tone` 极性兼容，记录至 `.vismith/builds.json` 供 `contract.mjs surfaces --dir <project>` 标出近期已用材质。
- `checks.mjs` 动态读取 `surfaces.json`：对硬框/复古材质放行合法硬投影与高彩画布，同时守住文本可读性与焦点底线。
