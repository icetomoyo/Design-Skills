---
id: visual-check-gate
title: 渲染层视觉检查与 APCA 暗底验收（Visual Check & Capture）
category: a11y
product_types: [saas-dashboard, admin-console, marketing-site, consumer-app, creative, data-intensive]
tech_stacks: [html, react, vue, tailwind, css]
kind: principle
source: original
scope_note: 静态检查通过后的无头浏览器渲染验收（capture.mjs）与 APCA 暗底防发灰规则
---

静态正则检查（`checks.mjs`）只看源码；真实渲染质量须用零依赖 CDP 视觉检查工具 `node scripts/capture.mjs <url|file.html> --json` 在双视口（`1280x800` / `390x844`）复核（可加 `--emulate-dark` 实测 `prefers-color-scheme: dark`；无本机浏览器时自动降级 exit 0 并报 `V-00`）。

### 核心渲染门禁（V-01 ~ V-11）
- **V-01 渲染文本光学比与多色标渐变**：实算 DOM 文字与 SVG `fill` 的最终渲染色，穿透内联 `data:image/svg+xml` 微纹理，遇到 `linear`/`radial`/`conic-gradient` 时取全部色标的**最坏值（MIN）**，防局部发糊。
- **V-02 ~ V-05 布局与运行时底线**：零横向溢出（`V-02`）、零控制台/未捕获异常（`V-03`）、零裂图（`V-04`）、防首屏空白或 `opacity: 0` 动效卡死（`V-05`）。
- **V-06 信号色面积**：限制首屏高饱和强调色面积，防视觉喧宾夺主。
- **V-07 非文本边界与多层阴影**：检查表单控件（底线 `>= 1.35:1`、目标 `>= 3.0:1`）与描边/浮雕按钮（`>= 1.45:1`），扫描全部 `box-shadow` 色层取最强轮廓，不误伤卡片低语细边。
- **V-08 APCA 暗底可读性**：WCAG 比值在纯黑/深灰暗底容易漏掉 12–13px 细灰字发灰；暗底正文与次要字须满足 APCA `|Lc| >= 60`（小字配合字重 `500–600`）。
- **V-09 首屏防腰斩**：拦截大标题或关键操作卡在首屏底边被截断。
- **V-10 键盘焦点环实测**：真实发送 CDP `Tab` 键逐个聚焦可交互控件，拦截无可见焦点环（`focus-not-visible`）或焦点环对比度 `< 3:1`（Floor error），并提示 `overflow: hidden` 裁切外扩焦点环（Reflex warning）。
- **V-11 移动端人因体检**：仅在窄视口（`width <= 480px`）检查交互触控目标 `< 44x44px` 与标题折行超 4 行/水平溢出（Reflex warning），桌面视口不触发。
