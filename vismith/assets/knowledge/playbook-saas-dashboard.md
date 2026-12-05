---
id: playbook-saas-dashboard
title: SaaS Dashboard 现代工艺与生成要点
category: product-playbook
product_types: [saas-dashboard]
tech_stacks: [react, vue, html]
kind: principle
source: original (aligned with impeccable mode-operate.md & hallmark craft.md)
scope_note: SaaS / 开发者监控 / 业务指标概览页；不含重 CRUD 管理后台
---

首屏三问：现在怎么样（核心指标）、哪里要我看（异常/待办）、我能做什么（快捷操作）。

### 1. 先做一流产品壳，再谈方向个性
- **应用骨架**：优先采用现代双栏应用壳（`220–240px` 轻盈侧栏，用微色差或 1px 淡边区隔 + `52–56px` 单行精炼顶栏，宽屏不堆两三层工具条；窄屏 `<900px` 侧栏折叠为抽屉或单行精简顶栏）。
- **无框指标带（优于 4 张重框白卡）**：3–4 个核心指标直接平铺在同一表面，用 `1px` 极淡竖线分栏（或单一轻面板内分格），每项只放「指标名 + `tabular-nums` 主数值（24–28px，weight 600）+ 带基准的变化值（如 `+12% vs 上周期`）」，**禁止**加 `KPI-01` 编号与卡片套卡片。
- **主次内容区**：主趋势图占内容宽 2/3（1.5–2px 利落曲线 + 极淡面积渐变 + 极淡水平网格线），右侧 1/3 配紧凑的异常/健康/待办列表（状态用 `6px` 色点 + 清晰文字，**禁用**粗彩色左边框）；下方接全宽明细表（行高 36px，仅水平淡分割线，无斑马纹）。

### 2. 表面、色彩与签名克制
- **默认参考现代原型**：优先从 `archetypes-modern-ui` 的 **Precision Dark Console（精密暗场）**、**Monochrome Precision Light（瑞士浅场）** 或 **Tinted Fintech** 起步；监控/开发者观测类默认极适合精密暗场或极净浅场，避免灰底叠硬白框的旧后台观感。
- **签名元素融入工作流**：1 个产品专属签名组件（如链路分段耗时条、请求生命周期指示轨）必须与主画布共用同一套极淡边线与克制色阶，服务于点击筛选或排障，不穿物理道具戏服。
- **字重与防断词**：界面标题 `weight 500–600`，避免满屏 700 粗体；中文单位与图例加 `white-space: nowrap`，杜绝「`次/ 时`」「`成/功`」折行。
