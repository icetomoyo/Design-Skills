# Vismith

[English](./README.en.md) | **简体中文**

面向 Coding Agent 的前端 UI 设计技能：让 agent 在真实代码库里做设计时**有据可依、有错可查、有记忆可续**。
适用于 Claude Code、Codex、KodaX 等兼容 Agent Skills 规范的宿主。

```bash
npx skills add icetomoyo/Design-Skills --agent claude-code -y
```

### 效果对比：无设计技能 vs 启用 Vismith（v0.3，同极性浅色 & 深色双组实测）

为避免「浅色比深色」带来的主观偏差，以下两组对照均在**同一模型、同一句话提示词、指定相同明暗主题、隔离屏蔽其他本地已安装技能**的独立会话中生成，并由 `capture.mjs` 以固定参数（`deviceScaleFactor=1`、`1280×800`）统一渲染。

#### 1. 浅色 vs 浅色｜云成本与账单分析平台官网首页

> 提示词原文：「给一个面向工程团队的云成本与账单分析平台做一个浅色主题的官网首页（单文件 index.html，不依赖外部 CDN，打开就能交互）。」

| 无设计技能（Baseline · 浅色） | 启用 Vismith v0.3（浅色） |
|---|---|
| <img src="docs/images/ab-light-baseline-1280.png" alt="无设计技能生成的浅色云成本官网（1280×800）：居中模板、标题半截蓝字、macOS 假浏览器壳、10 个对比度报错" width="100%"> | <img src="docs/images/ab-light-vismith-1280.png" alt="启用 Vismith v0.3 生成的浅色云账单归因官网（1280×800）：微染冷蓝账纸、5:7 非对称布局、首屏完整交互式云账单归因对账单" width="100%"> |
| 经典居中模板（胶囊眉题 + 标题半截变色 + 带 `→` 亮蓝按钮 + 三连绿勾 + 被截断一半的 macOS 三圆点假壳）；**渲染实测 10 个 WCAG 对比度 error**、2 处 `CHK-09` 标题跳级、155 处硬编码色、缺 `prefers-reduced-motion` | 抽中「微染冷蓝工程对账本」：5:7 非对称首屏 + 完整交互式「实时云账单归因对账单」（含预算水位线、资源明细展开与 Commit 溯源入口）；**渲染 `V-01~V-05` 0 error / 0 warning**，`checks.mjs`（含 `CHK-13`）0 error |

#### 2. 深色 vs 深色｜API 网关与调用监控概览仪表盘

> 提示词原文：「给一个团队用的 API 网关与调用监控系统做一个深色主题的概览仪表盘页面（单文件 index.html，不依赖外部 CDN，打开就能交互）。」

| 无设计技能（Baseline · 深色） | 启用 Vismith v0.3（深色） |
|---|---|
| <img src="docs/images/ab-dark-baseline-1280.png" alt="无设计技能生成的深色 API 网关监控台（1280×800）：深蓝底青色霓虹、彩虹多色徽章、卡片嵌套卡片、10 个对比度报错" width="100%"> | <img src="docs/images/ab-dark-vismith-1280.png" alt="启用 Vismith v0.3 生成的深色 API 网关监控台（1280×800）：四阶石墨明度表面、极淡 8% 边线、高对比白底主钮、无框竖线指标带与三段耗时轨" width="100%"> |
| 深蓝底配青/绿霓虹光晕与彩虹多色徽章、右下角卡片嵌套卡片；静态命中 `CHK-05` 缺焦点 error 与 `CHK-13` 粗彩左边框、143 处硬编码色；**渲染实测 10 个 WCAG 对比度 error** | 抽中「石墨精密暗场中枢」：四阶石墨明度分层（无暗底投影）+ 8% 极淡边线 + 高对比白底主钮 + 无框竖线 KPI 带 + 首屏可联动「请求生命周期 P95 三段耗时轨」；**渲染 `V-01~V-05` 0 error / 0 warning**，`checks.mjs`（含 `CHK-13`）0 error |

<details>
<summary>展开看 390×844 移动端对照（深色仪表盘，逐屏视觉打磨环效果）</summary>

| 无设计技能（390×844） | 启用 Vismith v0.3（390×844） |
|---|---|
| <img src="docs/images/ab-dark-baseline-390.png" alt="无设计技能在 390×844 移动端卡片挤成窄两列、状态徽章与文字挤压折行" width="280"> | <img src="docs/images/ab-dark-vismith-390.png" alt="Vismith v0.3 在 390×844 移动端单列清爽排布、零挤压、零溢出" width="280"> |
| 窄屏仍强塞两列小卡，`低于 SLA`、`5xx 0.10%` 徽章与 `错误预算剩余` 严重挤压断行 | `capture.mjs` 390px 实测 + 两轮看图打磨：单列清晰分层，顶栏与指标带零重叠、零横向溢出 |

</details>

*诚实说明（ADR-9）：以上为同极性单题、单模型、两两独立会话的对照展示，用于直观说明技能在视觉工艺、方向克制与渲染门禁上的差异，非统计显著性结论；多臂盲评数据见下方「证据」节。*

### 表面材质语法（Surface Grammars）：12 套正交质感按需切换

除了常规的极简分层，当项目需要**立体触觉、液态通透、趣味游戏化、硬件仪器或纸媒复古感**时，Vismith 内置了与 30 套色板正交解耦的 **12 套表面材质语法**（`contract.mjs surfaces` / `init --surface <id>`）：日常企业与 SaaS 后台默认稳守 `clean-layered`，用户点名或创意探索时按需拉取单套 `css_recipe` 与 `a11y_guardrails`（零 prompt 膨胀）。

以下为**完全同一个交互页面（[「声景专注台」](eval/style-lab/index.html)）**仅切换表面材质语法时的真实 `1280×800` 渲染效果（100% 离线零外链，全部 12 套经 `capture.mjs` `V-01~V-11` 实测 **0 error / 0 warning**）：

| `clean-layered`（默认极简分层） | `neumorphism`（新拟态 Soft UI 2.0） | `glassmorphism`（液态毛玻璃） |
|---|---|---|
| <img src="docs/images/surfaces/clean-layered.png" alt="clean-layered 现代极简分层：浅石白画布、1px 低语边、极细刻度表盘与深松绿单信号" width="100%"> | <img src="docs/images/surfaces/neumorphism.png" alt="neumorphism 新拟态 Soft UI 2.0：同色哑光雾灰、雕刻凹槽表盘与穹顶浮雕旋钮" width="100%"> | <img src="docs/images/surfaces/glassmorphism.png" alt="glassmorphism 液态毛玻璃：多光斑柔光底、单层磨砂玻璃面板与 1px 顶部镜面亮边" width="100%"> |
| **`neobrutalism`（新粗野主义）** | **`tactile-hardware`（精密工业硬件）** | **`crt-synth`（磷光示波器机架）** |
| <img src="docs/images/surfaces/neobrutalism.png" alt="neobrutalism 新粗野主义：2.5px 实黑硬描边、零模糊硬投影、24 段机械仪表与贴纸徽章" width="100%"> | <img src="docs/images/surfaces/tactile-hardware.png" alt="tactile-hardware 精密工业硬件：阳极氧化铝肌理、Braun 60 刻度表圈、OLED 玻璃反光与滚花推子" width="100%"> | <img src="docs/images/surfaces/crt-synth.png" alt="crt-synth 磷光示波器机架：暗色模拟机箱、示波器刻度网格、<=5% 扫描线与发光光束端头" width="100%"> |

<details>
<summary>展开查看其余 6 套表面材质语法（Claymorphism / Paper Cut / Candy Arcade / Risograph / Retro OS / E-Ink）</summary>

| `claymorphism`（黏土 3D 软胶） | `paper-cut`（立体卡纸纸艺） | `candy-arcade`（糖果 3D 按键） |
|---|---|---|
| <img src="docs/images/surfaces/claymorphism.png" alt="claymorphism 黏土拟态：28px 饱满软胶表盘、清晰柔靛微边与双层内阴影" width="100%"> | <img src="docs/images/surfaces/paper-cut.png" alt="paper-cut 立体卡纸纸艺：棉纸纤维肌理、三层同心裁切卡纸环与厚纸边实影" width="100%"> | <img src="docs/images/surfaces/candy-arcade.png" alt="candy-arcade 糖果 3D 按键：顶部糖衣高光、5px 实体厚底按键与高对比能量表盘" width="100%"> |
| **`risograph-bauhaus`（孔版包豪斯）** | **`retro-os`（复古桌面窗口）** | **`e-ink-paper`（电子墨水手账）** |
| <img src="docs/images/surfaces/risograph-bauhaus.png" alt="risograph-bauhaus 孔版印刷包豪斯：网点底纸、multiply 错位叠印色圆与四角裁切线" width="100%"> | <img src="docs/images/surfaces/retro-os.png" alt="retro-os 复古桌面系统：经典 90s 深蓝条纹标题栏、最小化/关闭斜面钮、文件夹标签页与凹槽 LCD 表盘" width="100%"> | <img src="docs/images/surfaces/e-ink-paper.png" alt="e-ink-paper 电子墨水手账：珍珠灰哑光纸屏、正统书籍衬线排印、零阴影与 Bayer 抖动点阵表盘" width="100%"> |

</details>

## 它解决什么问题

Agent 生成界面时往往靠“感觉”：每次重新设计一遍，对比度这类硬指标靠肉眼，上次定下的决策下次就忘。Vismith 把设计变成项目里**可读、可查、可延续**的文件：

- **Design Contract、正交三轴体系（30 色板 × 12 表面语法 × 12 字体配对）、`export-css` / `export-tokens` 与 `DESIGN.md` 互通**：`.vismith/contract.json` 是机器可读的项目设计契约（tokens、invariants、约束与固定优先级）。内置 **30 套** OKLCH/WCAG/APCA 预校准色板（**18 浅 + 12 深**）、**12 套 v2 结构化表面材质语法**（`surfaces.json`：含极性护栏、`css_tokens`、`state_css`、动效物理、零外链内联 SVG/CSS 纹理与微细节；高密度后台 `admin-console` / `data-intensive` 带材质软护栏与排序降权，默认稳守 `clean-layered`）与 **12 套零 CDN 离线中英字体配对**（`typography.json`：含 `mono` 等宽与跨平台中文字栈），全部按需 CLI 检索零 prompt 膨胀；`contract.mjs export-css` 可一键编译为 `css` / `tailwind-v4` / `tailwind-v3` 主题代码，`contract.mjs export-tokens`（及 `export-css --format dtcg` 别名）导出标准 **W3C DTCG JSON** 设计令牌对接 Figma / Style Dictionary；`extract` / `export-md` 原生支持与社区 **`DESIGN.md`（兼容 `VoltAgent/awesome-design-md` / Google Stitch 9 节格式）**、Tailwind v3/v4 `@theme` 双向无损互通。
- **方向抽签**：从零生成时先列 5–6 个候选方向，由脚本抽签指派（`plain` 默认跳过模型前两名，支持 `--tone light|dark`、`--register safer|bolder`、`--product-type` 高密度后台材质软提示及候选 `surface` × `palette` 极性交叉校验与记录）；靠结构骨架、材质族、表面语法、字体气质与不重复的预校准色板拉差异；示意卡内嵌主行动按钮与 WCAG 对比度预览，回复序号即可改向。
- **静态 + 渲染 + 视觉巡检三层保障**：`checks.mjs` **15 条**源码规则（含表面感知且豁免引用块/代码槽的 `CHK-13`、`CHK-14`、**`CHK-15` 静态悬停/聚焦布局抖动提醒**、`:root`/`@theme` 变量定义免误报、`--format sarif` 与死豁免提醒）+ `capture.mjs` 零依赖本地浏览器渲染门禁（**`V-01~V-12`** + `--emulate-dark`：覆盖 HTML/SVG `fill` 与多色标渐变最坏对比度、多层阴影 `V-07`、内联 SVG 纹理穿透、`V-04` 跳过隐藏容器坏图零误报、APCA 暗底可读性、首屏腰斩、`V-10` 真实 CDP `Tab` 键盘焦点环、`V-11` 移动端触控/折行体检与 **`V-12` 桌面端 CDP 真实悬停布局抖动实测**）+ **`references/visual-check.md` 强制六维看图巡检闭环**（`0 error ≠ ship`，无浏览器/无看图能力自动降级并声明）。
- **按需检索与视觉工艺底线**：**52 条**带适用范围元数据的设计知识（**21 条原创**——含「视觉工艺底线与表面阶梯（含浏览器原生表面主题化与事实文案纪律）」、表面材质语法、视觉门禁与 6 套现代产品视觉语法原型，**31 条改编**自 unslop / ui-ux-pro-max / hallmark / impeccable——覆盖中日韩 CJK 排版、阿拉伯语/希伯来语 RTL 与表单错误处理 11 项 UX 规范），按产品类别检索；匹配不足时返回“弃答”，不把泛化建议塞进上下文。
- **项目设计记忆**：决策日志、例外、抽签历史和带文件指纹的审查报告都在 `.vismith/`，可随项目纳入版本控制，跨会话不丢。

## 与同类技能的区别

| | Vismith | ui-ux-pro-max | impeccable |
|---|---|---|---|
| 设计决策落盘 | `contract.json`，JSON Schema 校验，含 invariants 与固定优先级 | `MASTER.md` 设计系统文档 | `PRODUCT.md` + `DESIGN.md` + `design.json` |
| 对你的代码做确定性检查 | 内置 15 条静态规则（支持 SARIF，含悬停抖动）+ 12 条零依赖渲染门禁（含真键盘 Tab 焦点、真悬停位移 & 暗色模拟）+ 六维看图巡检 | 无；脚本只做知识检索、设计系统生成和知识库自检 | `detect` 检测引擎 |
| 项目设计记忆 | 决策日志 / 例外 / 审查报告 | `MASTER.md` 持续更新 | `DESIGN.md` 持续更新 |
| 运行时 | Node ≥ 18；缺失时降级为指导模式 | Python 3 | Node（`npx`） |
| 许可 | KAI-FCL 1.1：源码公开，非开源 | MIT | Apache-2.0 |

依据：两个项目的源码调研（2026-11，上游提交 `d643997` / `2b86d9c`），报告见 [docs/research/](docs/research/)。

## 安装

```bash
# Claude Code（已实测）
npx skills add icetomoyo/Design-Skills --agent claude-code -y

# KodaX：装进全局技能目录，下一次请求即生效（已实测）
npx skills add icetomoyo/Design-Skills --agent universal -y -g
```

`--agent` 还支持 codex、cursor、opencode、windsurf 等目标，非交互时带 `-y`。也可以直接把 `vismith/` 目录复制到宿主的 skills 目录。

检查脚本需要 Node ≥ 18，没有 npm 依赖。没有 Node 时，技能会先问你是否安装；不装则降级为纯指导模式——仍能做设计决策，但不跑检查，并在交付时明确说明。

## 怎么用

装好后直接对 agent 说需求，不用敲命令：

```text
给 SaaS 后台做一个仪表盘页面，要有设计感
把这个后台的表单页重新设计一下，风格要统一
检查一下这个页面的可访问性
```

agent 每次都走同一条流程：判定模式与产品类别 → 读取或建立设计契约 → 按类别检索知识 → 执行 → 跑确定性检查 → 把决策写回 `.vismith/`。回复开头会有一行路由结论：

```text
[vismith] mode=generate category=saas-dashboard intent=operate
```

项目里会多出一个 `.vismith/` 目录：

```text
.vismith/
├── contract.json      # 设计契约
├── decisions.log.md   # 设计决策日志
├── exceptions.md      # 待确认的例外
└── reviews/           # 审查报告
```

<details>
<summary>进阶：直接调用脚本</summary>

```bash
node <技能目录>/scripts/search.mjs "表格 密度" --product-type data-intensive
node <技能目录>/scripts/contract.mjs palettes --product-type saas-dashboard --limit 10 --dir <项目目录>
node <技能目录>/scripts/contract.mjs surfaces --product-type admin-console [--all] --dir <项目目录>
node <技能目录>/scripts/contract.mjs type-pairings --surface tactile-hardware
node <技能目录>/scripts/contract.mjs init --dir <项目目录> [--product-type <类别>] --palette <色板ID> [--surface <表面语法ID>] [--typography <字体配对ID>]
node <技能目录>/scripts/contract.mjs export-css .vismith/contract.json --format css --out src/tokens.css
node <技能目录>/scripts/contract.mjs export-tokens .vismith/contract.json --format dtcg --out tokens.json
node <技能目录>/scripts/contract.mjs extract --dir <项目目录> [--design-md DESIGN.md] --out .vismith/contract.draft.json
node <技能目录>/scripts/contract.mjs export-md .vismith/contract.json --out DESIGN.md
node <技能目录>/scripts/contract.mjs map .vismith/contract.json --page src/Dashboard.tsx
node <技能目录>/scripts/checks.mjs src/ --contract .vismith/contract.json [--format sarif]
node <技能目录>/scripts/capture.mjs index.html --viewports 1280x800,390x844 --slices [--emulate-dark]
```

</details>

## 它检查什么

| 规则 | 抓什么 |
|---|---|
| CHK-01 | 文字对比度不达标（WCAG），含色档类与所在表面的交叉验证 |
| CHK-02 | 硬编码颜色、脱离 token 的色类 |
| CHK-03 | 不在 4px 间距基线上的取值 |
| CHK-04 | 字号脱离刻度、残留 `text-*` 类 |
| CHK-05 | 交互元素没有可见的焦点样式 |
| CHK-06 | 语义问题：`div onclick`、缺 alt 的图片、空标签 |
| CHK-07 | 固定宽度导致的溢出 |
| CHK-08 | 缺少 `prefers-reduced-motion` 适配 |
| CHK-09 | 标题层级跳跃（支持 `.html` 与 `.jsx`/`.tsx`/`.vue`/`.svelte`/`.astro`） |
| CHK-10 | `<html>` 缺 `lang` |
| CHK-11 | 命中“已花掉的默认长相”（暖米色纸 + 衬线大标题 + 赭红强调），或契约仍是模板默认值 |
| CHK-12 | 同文件脚本按 `id` 查找但标记中仅存在同名 `class` 的 DOM 引用错配 |
| CHK-13 | 视觉工艺反模式（粗彩左边框——豁免引用块 `blockquote` / 代码槽 / 方角引用线、装饰编号戏服 `KPI-01`、实色边框叠加厚重阴影） |
| CHK-14 | 配色克制门禁（画布底色高彩度 `OKLCH C > 0.020`、深底青色赛博霓虹、蓝紫 AI 渐变、4 组以上高彩度非语义色相混战） |
| CHK-15 | 静态悬停/聚焦布局抖动提醒（`:hover`/`:focus` 中无预留改变 `border-width`/`padding`/`margin`/`font-weight`/`width`/`height` 等占位属性，自动豁免预留透明边框与纯视觉属性变化） |
| V-01 ~ V-12 | 渲染态门禁（`capture.mjs`，零依赖探测本机 Chrome/Edge，支持 `--emulate-dark`）：HTML/SVG `fill` 与多色标渐变最坏对比度（穿透内联 SVG 纹理）/ 溢出与隐形越界 / 运行报错 / 裂图与字体样式 404（`V-04` 自动跳过闭合 `<dialog>`/`[hidden]`/`<template>` 与隐藏祖先内图片）/ 首屏空白或 `opacity:0` / 高彩度面积占比 / WCAG 1.4.11 非文本、多层阴影与 SVG 图形线条 / APCA 暗面与小字感知可读性 / 首屏腰斩与文字遮挡 / `V-10` 真实 CDP `Tab` 键盘焦点环 / `V-11` 移动端 `< 44×44` 触控热区与主标题折行溢出 / **`V-12` 桌面端 CDP 真实悬停布局抖动实测（目标尺寸或邻近元素位移 ≥ 1px，豁免纯 `transform`）** |

每条发现都标置信度：`certain` 是确定性错误，`heuristic` 是待确认的提示，先核实再改。豁免分两级（Floor / Reflex）：确定性错误不可豁免；其余要写明理由并留下证据才能降级，失效豁免会被 `unused-ignore` 自动提醒清理。

## 证据

两轮四臂对照评测：同一模型、同一任务书，盲评加仲裁。四臂分别是 A 不用技能、B ui-ux-pro-max、C impeccable、D Vismith。

| 评测 | 任务 | A | B | C | D（Vismith） |
|---|---|---|---|---|---|
| [E4](eval/results/E4-2026-11-22.md) | 完备任务书 × 4 个场景 | 19.75 | 20.50 | 20.88 | **21.75** |
| [E5](eval/results/E5-2026-11-23.md) | 一句话提示 × 2 题 × 2 个随机种子 | 18.50 | 20.13 | **23.75** | 22.88 |

E4 的确定性检查（错误 / 警告）：A 1/7、B 1/10、C 1/9、**D 0/0**——Vismith 是唯一全零的一臂（当时为 10 条规则，CHK-11/12 与 V-01~V-05 为其后新增）。

<img src="docs/images/v03-markov-chain.png" alt="Vismith v0.3 重跑 E5 同题生成的马尔可夫链讲解页：温润浅石白画布、纯白三段式观测台、深松绿单信号状态转移图与稳态分布标尺" width="49%">&nbsp;<img src="docs/images/v03-circle-of-fifths.png" alt="Vismith v0.3 重跑 E5 同题生成的五度圈讲解页：经 builds.json 自动避重后的柔暗石板四阶和声工作台、清晰双环十二调五度轮、纯矢量高音谱表音阶与可发声顺阶和弦" width="49%">

*以最新版 Vismith v0.3 重跑 E5 逐字原题（「做一个网页，讲马尔可夫链。」「做一个网页，讲五度圈。」），零配色提示词输入，连续构建并经 26 套预校准色板 + `.vismith/builds.json` 跨构建防撞脸（首作抽中 `warm-studio` 浅石白松绿，次作自动避重抽中 `dimmed-slate` 柔暗石板靛蓝）、`capture.mjs`（`V-01~V-09`）与 `visual-check.md` 六维看图打磨（1280×800 首屏，五度圈 `V-01~V-09` 全量 0 error / 0 warning，暗面刻度与图内标签清晰可辨）。*

怎么读这些数字：

- 每臂只有 4–8 个产出，且只测了一个模型，只能当方向性证据。
- 评测由项目作者组织，评分由独立会话的评审 agent 在去标识的输入上完成，不是第三方评测。
- E5 里 impeccable 更高。Vismith 两轮都在前两名之内，且 E4 确定性检查全零。
- 方向抽签和 CHK-11 是新增机制，对照验证尚未完成；它们能否让产出摆脱“米色纸 + 衬线 + 赭红”这套默认长相，还在验证中。

## 现状与路线

**已完成（v0.5）**：六种任务模式 × 六类产品路由；**正交三轴设计契约体系与高密度后台软护栏**（30 套 OKLCH/WCAG/APCA 预校准色板 × 12 套 v2 结构化表面材质语法 `surfaces.json` × 12 套零 CDN 离线字体配对 `typography.json`，含极性防呆、`init --product-type` / `surfaces --all` / `direction` 高密度后台材质软提示与降权、`export-css` 一键编译 `css`/`tailwind-v4`/`tailwind-v3`、**`export-tokens`（及 `--format dtcg`）导出标准 W3C DTCG JSON** 与 `DESIGN.md` `invariants` 无损往返）；**52 条作用域知识检索**（新增中日韩 CJK 排版、希伯来语 RTL、表单错误处理 11 项 UX 规范与浏览器原生表面/事实文案底线）；**15 条表面感知静态检查**（`CHK-01~CHK-15`，含 `CHK-13` 引用块豁免、**`CHK-15` 静态悬停抖动提醒**、`:root`/`@theme` 免误报、SARIF 与死豁免提醒）+ 分级豁免；**12 条零依赖浏览器渲染门禁（`capture.mjs` `V-01~V-12` + `--emulate-dark`，含 `V-04` 隐藏容器零误报、`V-10` 真实键盘焦点、`V-11` 移动端人因与 `V-12` 桌面端 CDP 真实悬停抖动实测）** + `visual-check.md` 六维看图巡检闭环；`eval/style-lab/index.html` 12 风格精修基线；方向抽签与项目设计记忆；130 个自动化测试与 62 文件字节预算门禁全绿。

**之后（v0.6）**：跨页面的设计一致性校验、多页面契约演进与带方向抽签/视觉闭环的 E6 完整四臂盲评。

已知局限：

- 渲染检查与截图需要本机装有 Chrome / Edge / Chromium；无浏览器或无多模态宿主时会自动降级并声明，仅保证静态层。
- 技能文档、知识条目和检查提示是中文。英文查询靠同义词表支持，只做过冒烟测试；评测用的都是中文提示。
- E4/E5 评测规模小，且方向抽签、CHK-11/12 与 `capture.mjs` 尚未补跑完整四臂盲评（待 E6）。

## 开发

```bash
npm test          # 130 个测试：单元 + CLI 集成 + 正交三轴 + export-css/DTCG + 后台软护栏 + DESIGN.md 往返 + CHK-15/V-12 悬停抖动 + V-01~V-12 渲染门禁
npm run budget    # 校验面向模型文件的体积预算（62 files）
```

仓库布局：技能在 `vismith/`，测试在 `tests/`，文档在 `docs/`，评测在 `eval/`。

- 产品需求：[docs/PRD.md](docs/PRD.md)
- 技术设计：[docs/HLD.md](docs/HLD.md)
- 版本功能清单与 v0.5.0 Spec：[docs/FEATURE_LIST.md](docs/FEATURE_LIST.md) · [docs/features/v0.5.0.md](docs/features/v0.5.0.md)
- 上游调研（ui-ux-pro-max、impeccable、unslop、hallmark）：[docs/research/](docs/research/)
- 评测方案、评分标准与全部结果：[eval/](eval/README.md)

## 许可与致谢

源码公开，但不是开源软件。本仓库采用 [KodaX-AI Fair Core License (KAI-FCL) 1.1](LICENSE)：个人学习、非商业使用免费，商业或组织内使用需要 KodaX-AI 书面授权；此前随 Apache-2.0 文本分发的副本仍按 Apache-2.0 使用。

知识库包含来自以下项目的改写内容，这些条目仍按各自的原许可（逐条登记见 [vismith/assets/knowledge/SOURCES.md](vismith/assets/knowledge/SOURCES.md)，许可原文见 [NOTICE](NOTICE)）：

- [unslop](https://github.com/heydamir/unslop)（Damir Sokolovsky，CC BY 4.0）——症状清单、数值体系、CJK / RTL 规则
- [ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)（Next Level Builder，MIT）——UX 与表单错误准则、图表、性能和技术栈惯例
- [hallmark](https://github.com/Nutlope/hallmark)（Hallmark contributors，MIT）——证据纪律、job 解剖、门禁分级等
- [impeccable](https://github.com/pbakaus/impeccable)（Paul Bakaus，Apache-2.0）的机制研究（报告见 docs/research/；其文本未复制）
