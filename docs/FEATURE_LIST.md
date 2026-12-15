# Vismith Feature List

Last Updated: 2026-12-15 20:40

## Version Info

- **Current Release**: `v0.5.0`
- **Planned Version**: `v0.6.0`

## Version Summary

| Version | Status | Progress | Features |
|---|---|---|---|
| `v0.4.0` | Completed | 3 / 3 | `001`, `002`, `003` |
| `v0.5.0` | Completed | 2 / 2 | `004`, `005` |

## Feature Index

| ID | Title | Category | Priority | Status | Planned | Released | Design |
|---|---|---|---|---|---|---|---|
| `001` | 内核耦合修复与检查/检索防线加固 | Refactor | Critical | Completed | `v0.4.0` | `v0.4.0` | [v0.4.0.md#feature_001](features/v0.4.0.md#feature_001-内核耦合修复与检查检索防线加固) |
| `002` | 表面材质工艺库 v2 与 12 风格画廊精修 | Enhancement | High | Completed | `v0.4.0` | `v0.4.0` | [v0.4.0.md#feature_002](features/v0.4.0.md#feature_002-表面材质工艺库-v2-与-12-风格画廊精修) |
| `003` | 正交三轴补齐与验证闭环增强 | New | High | Completed | `v0.4.0` | `v0.4.0` | [v0.4.0.md#feature_003](features/v0.4.0.md#feature_003-正交三轴补齐与验证闭环增强) |
| `004` | 上游知识库与工艺底线补强 | Enhancement | High | Completed | `v0.5.0` | `v0.5.0` | [v0.5.0.md#feature_004](features/v0.5.0.md#feature_004-上游知识库与工艺底线补强) |
| `005` | 检测防线加固、Hover 抖动校验与 DTCG/后台护栏 | Enhancement | High | Completed | `v0.5.0` | `v0.5.0` | [v0.5.0.md#feature_005](features/v0.5.0.md#feature_005-检测防线加固hover-抖动校验与-dtcg后台护栏) |

## Feature Details

### 001: 内核耦合修复与检查/检索防线加固

- **Category**: Refactor
- **Priority**: Critical
- **Status**: Completed
- **Planned**: `v0.4.0`
- **Released**: `v0.4.0`
- **Description**: 修复 v0.3.0 + 12 表面语法引入后的跨模块耦合断层与检验漏洞（P0-1~P0-5、P1-1~P1-4）：`DESIGN.md` `invariants` 往返与社区多变体解析、`surfaces × palettes × contract init` 极性护栏与阴影/`do_not` 联动、`capture.mjs` `V-07`/`V-01` 多层阴影与多色标渐变算法修复、`checks.mjs` `CHK-13/14/01` 表面语法感知、`direction.mjs` 材质轴透传、`search.mjs` 中英文新能力召回与文档字节预算治理。
- **Design**: [docs/features/v0.4.0.md#feature_001](features/v0.4.0.md#feature_001-内核耦合修复与检查检索防线加固)

### 002: 表面材质工艺库 v2 与 12 风格画廊精修

- **Category**: Enhancement
- **Priority**: High
- **Status**: Completed
- **Planned**: `v0.4.0`
- **Released**: `v0.4.0`
- **Description**: 将 `vismith/assets/surfaces.json` 升级至 v2 结构化工艺 schema（极性、动效物理、CSS token、悬停/按压态 CSS、程序化微纹理、字体声线与微细节），把 12 风格演示页正式纳入仓库 `eval/style-lab/index.html` 并按美术总监诊断逐套精修至 9.5/10 视觉水准，在 0-error 门禁下重拍 12 张 `docs/images/surfaces/*.png` 并更新中英文 README。
- **Design**: [docs/features/v0.4.0.md#feature_002](features/v0.4.0.md#feature_002-表面材质工艺库-v2-与-12-风格画廊精修)

### 003: 正交三轴补齐与验证闭环增强

- **Category**: New
- **Priority**: High
- **Status**: Completed
- **Planned**: `v0.4.0`
- **Released**: `v0.4.0`
- **Description**: 补齐 **Color × Surface × Typography** 正交三轴（新增 `assets/typography.json` 与 `contract.mjs type-pairings`/`init --typography` 及 `mono` token），提供 `contract.mjs export-css` 一键编译 `css`/`tailwind-v4`/`tailwind-v3` 主题样式，并在 `capture.mjs` 一次性落地 `V-10`（真实 CDP `Tab` 键盘焦点可见性与对比度）、`V-11`（移动端触控目标与标题折行）及 `--emulate-dark`（暗色模式模拟）。
- **Design**: [docs/features/v0.4.0.md#feature_003](features/v0.4.0.md#feature_003-正交三轴补齐与验证闭环增强)

### 004: 上游知识库与工艺底线补强

- **Category**: Enhancement
- **Priority**: High
- **Status**: Completed
- **Planned**: `v0.5.0`
- **Released**: `v0.5.0`
- **Description**: 吸收上游 `unslop`、`ui-ux-pro-max-skill` 与 `impeccable` 的高信噪比知识演进：新增中日韩排版规范 `cjk-typography.md` 与表单错误处理 11 项 `uu-forms-errors.md`，在 `rtl-basics.md` 补齐希伯来语专章，并在 `3072 B` 预算内精修 `craft-floor-visual.md`（浏览器原生表面主题化与事实性文案红线），同步 `synonyms.json`、`SOURCES.md` 与 `NOTICE`。
- **Design**: [docs/features/v0.5.0.md#feature_004](features/v0.5.0.md#feature_004-上游知识库与工艺底线补强)

### 005: 检测防线加固、Hover 抖动校验与 DTCG/后台护栏

- **Category**: Enhancement
- **Priority**: High
- **Status**: Completed
- **Planned**: `v0.5.0`
- **Released**: `v0.5.0`
- **Description**: 修复 `capture.mjs` `V-04` 隐藏容器/闭合 `<dialog>` 内坏图误报与 `checks.mjs` `CHK-13` `blockquote`/代码槽误报；新增双轨 `hover-layout-shift` 检测（静态 `CHK-15` + CDP 渲染 `V-12`）；新增 W3C DTCG 令牌导出（`contract.mjs export-tokens` 主命令 + `export-css --format dtcg` 兼容别名）；落地 `admin-console`/`data-intensive` 高密度后台材质软护栏与降权，并完成 `v0.5.0` 文档收口与全量验证。
- **Design**: [docs/features/v0.5.0.md#feature_005](features/v0.5.0.md#feature_005-检测防线加固hover-抖动校验与-dtcg后台护栏)

## Summary

- **Total**: 5 | **In Progress**: 0 | **Planned**: 0 | **Completed**: 5
- **By Priority**: Critical: 1, High: 4, Medium: 0, Low: 0
- **Released (`v0.4.0`)**: 3 features (3 completed)
- **Released (`v0.5.0`)**: 2 features (2 completed)
