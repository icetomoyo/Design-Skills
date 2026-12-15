# Design Contract 协议（M2）

契约是本 skill 的核心：机器可读、git 可追踪、部分可自动验证。文件：项目根 .vismith/contract.json（JSON，字段见 assets/contract.schema.json 与模板 assets/templates/contract.template.json）。

## 1. 加载（每次任务开始）
- 存在：加载 contract.json + exceptions.md（未决例外）；meta.product_type 直接作为路由类别输入
- 不存在且 mode=generate：引导创建（见 §2）
- 不存在且 mode=refine/redesign：先 extract 草稿（见 §3），用户确认后落盘

## 2. 引导创建（generate）
最少问三次，能从 brief/代码推断的不问：
1. 产品类别 + 受众/场景（可推断则复述请确认）
2. 风格方向：brief 未钉死时不给默认推荐，告知用户方向将由 generate.md §1 方向抽签决定；契约 style.direction 初始留空，抽签固化后写回五行。brief 已钉死则照抄 brief 原话作 direction
3. tokens 决策：起步数值只作数值（tokens-starting-values 知识），标题字与主色留空、方向定了再填，声明"可整体替换"
然后 `node scripts/contract.mjs init --dir <项目> [--product-type <类别>] [--palette <色板id>] [--surface <表面语法id>] [--typography <字体配对id>] [--force]`（日常默认 `clean-layered`），编辑生成的契约（`invariants` 必须逐条按 brief 写，不能留示例），`validate` 通过后继续。

### 2.1 正交三轴检索与极性/后台护栏（Color × Surface × Typography）
- **色板（Color）**：`contract.mjs palettes [--tone light|dark] [--dir <项目>]` / `palette <id>`（30 套校准色板；传 `--dir` 标出近期已用）。
- **表面材质（Surface v2）**：`contract.mjs surfaces [--mood ...] [--product-type ...] [--all] [--dir <项目>]`（12 套表面语法；传 `--dir` 读 `.vismith/builds.json` 标出近期已用材质；传 `--product-type` 默认优先推荐适配材质，配 `--all` 时展示全部并将高密度不适配/含模糊材质降权标注）。用 `contract.mjs surface <id> [--json]` 拉取完整 v2 工艺配方：`supported_tones`、`css_tokens`、`state_css`（`:hover`/`:active`/焦点）、`motion_character`、`surface_texture`（零依赖内联 SVG/CSS 微纹理）、`typography_voice`、`control_physics`、`micro_details` 与 `a11y_guardrails`。
- **字体配对（Typography）**：`contract.mjs type-pairings [--product-type ...] [--surface <id>] [--query ...]` / `type-pairing <id> [--json]`（12 套零 CDN 离线配对，均含 Windows/macOS/Linux 本地拉丁 + 中文字栈回退及 `mono` 等宽栈）。`init --typography <id>` 自动注入 `tokens.typography.{display, body, mono, scale}` 并写入决策日志。
- **极性护栏与高密度后台软护栏**：`init` 同时指定 `--palette` 与 `--surface` 时校验 `surface.supported_tones` 包含 `palette.tone`；跨极性组合默认以退出码 `2` 拦截并打印推荐色板，确需强配时加 `--force`。`init --product-type <类别>` 写入 `meta.product_type`（非法类别退出码 `2`）；当类别为高密度后台（`admin-console` / `data-intensive`）却选用 `glassmorphism` 等非推荐/模糊材质时，仅向 `stderr` 输出软警告并推荐替代（如 `clean-layered`），**退出码仍为 `0` 不阻断**（`defaults, not bans`；`direction.mjs roll [--product-type]` 同步给温和提示）。另：`clean-layered` 配暗色色板保留 `shadow: "none"`；`glassmorphism` 自动移除 `style.do_not` 冲突项。

## 3. 提取草稿（refine/redesign 或导入 DESIGN.md）
`node scripts/contract.mjs extract --dir <项目> [--design-md <DESIGN.md>] --out .vismith/contract.draft.json`
- 提取是启发式的：自动优先解析项目中的 `DESIGN.md`（兼容 `VoltAgent/awesome-design-md` / Google Stitch 9 节格式与常见社区变体，如单数 `## 2. Color`、`### Surface & Borders` 边界归类、粗体内冒号字体行），并结合 `tailwind.config.*`、Tailwind v4 `@theme` 与 CSS `:root` 变量。
- **无损双向往返**：`export-md` 与 `map` 将对象型 `invariants`（`{id, type, description}`）序列化为 `[id|type] description`，并保留 `style.surface`、`typography.scale`、`radius`（`sm`/`md`/`lg`）与 `status` 色；`extract` 完整还原对象型 `invariants` 与上述字段并回退合法 `meta.product_type`，产出可直接通过 `validate`。
- 向用户展示草稿摘要并确认三件事：①颜色是否品牌色 ②间距基线 ③必须保留的 invariants（这是 refine 的红线来源）。
- 确认后转正为 `contract.json`，记 `decisions.log.md`；需与其他工具/团队共享时跑 `node scripts/contract.mjs export-md .vismith/contract.json --out DESIGN.md` 反向导出。
- 提取不到 tokens（如样式散落）：引导式问答复用 §2 第 3 步。

## 4. 变更纪律
- 一切契约变更（新增 token 档位、修改 invariants、批准例外）必须 append decisions.log.md 一行：日期 | 决策 | 理由 | 替代方案
- 例外（不进契约的一次性偏离）记录到 exceptions.md：日期 | 范围 | 原因 | 复审期
- validate 失败的契约不得使用；修复后再继续

## 5. 优先级（固定，不可配置）
invariants > a11y 硬规则 > 项目约束 > tokens > 风格偏好
冲突时高优先级胜出；胜负关系本身也是一条 decision。

## 6. Tailwind 刻度纪律（v0.2，E1 发现）
- **勿用数字键重定义默认刻度**：`spacing: { 4: '4px' }` 会把 p-4 从 16px 改成 4px（默认键 n = n×0.25rem）。自定义间距用语义键（tight/comfy/roomy）或保持标准 rem 公式。
- extract 会对等值默认刻度项自动剔除并留 note；对语义漂移的数字键给警告 note——转正契约时应消除漂移（改语义键或改回标准值），不要原样收录。
- 字号同理：代码中 `text-lg` 等类（=18px）必须能在 typography.scale 中对上；否则先在契约登记 18 或改用阶内档位（checks CHK-04 已扫类名）。
- 颜色类同纪律：契约存在时直接用 Tailwind 原生调色板类（bg-emerald-600 等）视为 off-token（CHK-02 off-token-color-class），应映射语义 token 或在契约显式登记。

## 7. 编译主题样式与设计令牌（export-css / export-tokens）
- `node scripts/contract.mjs export-css .vismith/contract.json [--format css|tailwind-v4|tailwind-v3|dtcg] [--out tokens.css|theme.css]`
- `node scripts/contract.mjs export-tokens .vismith/contract.json [--format dtcg] [--out tokens.json]`
- 默认输出到 `stdout`，传 `--out <path>` 落盘；支持四种目标格式：
  - `css`（默认）：标准 `:root` 颜色/字体（含 `--font-mono`）/字号/间距/圆角/阴影/动效变量、`color-mix()` 自动推导的 `--color-primary-hover`/`-active` 与 `--color-accent-hover`/`-active`、当前 `style.surface` 对应的 v2 `css_tokens`/`state_css` 及 `:focus-visible` 兜底规则。
  - `tailwind-v4`：`@theme { ... }` 实体 token（可与 `checks.mjs` 类名检查无缝闭环）+ `:root` 推导态与材质变量 + `@layer base`。
  - `tailwind-v3`：可直接合入 `tailwind.config.{js,cjs,mjs}` 的 `theme.extend` 片段 + 配套 `:root`/`:focus-visible` CSS 注释块。
  - `dtcg`（`export-tokens` 主命令，亦可用 `export-css --format dtcg` 兼容别名）：标准 W3C DTCG JSON（含 `$schema`、`$description` 及 `color`/`typography`/`dimension`/`shadow` 分层 `$type`/`$value`，可直接对接 Figma Tokens Studio / Style Dictionary）。
- **推荐落盘文件名（零 `CHK-02` 误报）**：`checks.mjs` 将 `tokens.*`、`theme.*`、`vars.*`、`*.variables.*`、`tailwind.config.*` 视为 token 定义文件豁免硬编码色值扫描。落盘优先命名为 `tokens.css`（原生 CSS）或 `theme.css`（Tailwind v4），消费页统一引用生成的变量或语义类，即可同时通过 `CHK-02` 与 `CHK-05` 零误报验收。
