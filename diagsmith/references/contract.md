# Contract — 图表设计契约与 Vismith 继承

`.diagsmith/contract.json` 是项目内所有图表的单一事实源（schema 见 `assets/contract.schema.json`）。优先级固定：`invariants > WCAG 对比度硬规则 > 布局预算 > 配色与字体 tokens`。

## 1. 建立与加载策略

1. 项目根存在 `.diagsmith/contract.json` → 直接读取并严格遵循，不重新发明配色和字体。
2. 不存在 `.diagsmith/contract.json`，但存在 `.vismith/contract.json` → 运行：
   ```bash
   node scripts/contract.mjs inherit --vismith .vismith/contract.json --dir <项目目录>
   ```
   自动映射前端色板与字体到图表语义角色（`paper / paper2 / ink / muted / rule / accent / accentTint / link`），并校验 `ink`、`muted`、`accent` 在 `paper2` 上的 WCAG AA 对比度（不足 4.5:1 时自动加深/提亮并在 stdout 声明调整）。
3. 两者都不存在 → 展示 2–3 套匹配场景的预校准色板（`node scripts/contract.mjs palettes`），由用户选定后运行：
   ```bash
   node scripts/contract.mjs init --dir <项目目录> --palette <id> --preset doc-inline
   ```
   无人值守场景可直接采用 `editorial-stone`（浅色）或 `graphite-studio`（深色），并在交付说明中标注「已采用默认契约，可随时更换」。

## 2. 语义角色约定（严禁在规范里硬写具体色值）

| 角色 | 用途 | 对比度底线 |
|---|---|---|
| `paper` | 页面外背景底纸 | — |
| `paper2` | SVG 画布与普通节点填充 | — |
| `ink` | 主标题、节点名称、强边框 | 相对 `paper2` ≥ 7:1（底线 4.5:1） |
| `muted` | 副标签、眉题、默认连线与箭头 | 相对 `paper2` ≥ 4.5:1 |
| `soft` | 次要刻度、分区辅助文字 | 相对 `paper2` ≥ 3.5:1 |
| `rule` | 1px 细线边框、网格与分隔线 | 相对 `paper2` ≥ 1.3:1（非文本边线） |
| `accent` | **全图仅限 1–2 个焦点元素**与主路径箭头 | 相对 `paper2` / `accentTint` ≥ 4.5:1 |
| `accentTint` | 焦点节点浅底填充 | 与 `accent` 保持同色相低饱和 |
| `link` | 外部调用、HTTP/RPC、跨边界连线 | 相对 `paper2` ≥ 4.5:1 |

## 3. 节点视觉层级映射

所有节点仅通过**填充、边框线型与 1px/1.5px 线宽**区分角色，保持零阴影：
- **焦点节点（≤ 2 个）**：`fill=accentTint`，`stroke=accent`，`stroke-width="1.5"`，`rx="6"`。
- **核心服务 / 步骤**：`fill=paper2`，`stroke=ink`，`stroke-width="1"`，`rx="6"`。
- **数据存储 / 状态**：`fill=paper`，`stroke=ink`，`stroke-width="1"`，`rx="6"`，左上角小方标签（`rx="2"`，`DB`/`CACHE`/`QUEUE`）。
- **外部系统 / 第三方**：`fill=paper`，`stroke=muted`，`stroke-dasharray="5,4"`，`rx="6"`。
- **安全边界 / 分区容器（Zone）**：`fill=none` 或低透明 `paper`，`stroke=rule` 或 `muted`，`stroke-dasharray="4,3"`，`rx="4"`，左上角置眉题标签。

## 4. 离线字体栈（零外部 CDN）

默认采用系统离线无外链字体栈（`fontSource: "system"`），确保单文件断网可开、渲染确定：
- `title`: `"Noto Serif SC", "Songti SC", Georgia, "Times New Roman", serif`
- `sans`: `"PingFang SC", "Microsoft YaHei", "Noto Sans SC", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`
- `mono`: `"SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace`

等宽字体仅用于技术标识（端口、协议、状态码、命令、指标、眉题），节点名称一律使用无衬线 `sans`。

## 5. 校验完成判据

运行 `node scripts/contract.mjs validate .diagsmith/contract.json` 返回退出码 0，且所有核心文字角色通过 WCAG AA 对比度校验。
