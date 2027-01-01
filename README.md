<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/suite-hero-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/images/suite-hero-light.png">
  <img alt="Design-Skills：面向 Coding Agent 的四技能创作与设计套件（Vismith、Diagsmith、Cutsmith、Wordsmith）" src="docs/images/suite-hero-light.png" width="100%">
</picture>

<br>

**简体中文** · [English](./README.en.md)
&nbsp;&nbsp;|&nbsp;&nbsp;
[Vismith](#1-vismith--前端-ui-设计与三层视觉门禁) · [Diagsmith](#2-diagsmith--编辑级图表设计与几何渲染审查) · [Cutsmith](#3-cutsmith--零生图-api-素材寻源与-ffmpeg-剪辑) · [Wordsmith](#4-wordsmith--中英双语去-ai-味与事实零损校对) · [串联与安装](#四技能串联与安装)

</div>

<br>

**Design-Skills** 是一套面向 Coding Agent 的**契约驱动、可确定性自检、零 npm 依赖（Node ≥ 18）**创作与设计技能套件。每个技能把经验规范写成项目里可读可查的契约文件、静态门禁与实测脚本，适用于 Claude Code、Codex、Cursor、KodaX 等兼容 Agent Skills 规范的宿主。

```bash
# 安装全部四套技能（vismith / diagsmith / cutsmith / wordsmith）
npx skills add icetomoyo/Design-Skills --agent claude-code -y

# 全局安装至 Universal Agent Skills 目录（KodaX / Antigravity / 多宿主通用）
npx skills add icetomoyo/Design-Skills --agent universal -y -g
```

*上方封面图会根据 GitHub 浅色 / 深色主题自动切换，由本仓库 [Diagsmith](diagsmith/SKILL.md) 导出并通过 `DG-01~14` 与 Chrome CDP `DV-01~08`（0 error / 0 warning；源文件：[浅色](docs/images/suite-hero-light.html) / [深色](docs/images/suite-hero-dark.html)）。*

---

## 四技能选型总览

四个目录均可单独复制到宿主运行，全部共用同一条工程闭环：**机器契约 → 静态确定性检查（支持 SARIF）→ 渲染 / 实测 / 差分门禁 → 跨会话记忆**。

| 技能 | 做什么 | 确定性门禁与实测闭环 | 入口与依赖 |
|---|---|---|---|
| **Vismith** | 真实前端代码库的页面生成、精修、重设计与可访问性审查 | `.vismith/contract.json`（30 色板 × 12 材质 × 12 字体）<br>静态 `CHK-01~15` + Chrome CDP `V-01~12` + 六维审图 | [vismith/SKILL.md](vismith/SKILL.md)<br>可选 Chrome / Edge |
| **Diagsmith** | 32 类编辑级 HTML+SVG 图表绘制、四大格式重绘与独立体检 | `.diagsmith/contract.json`（**可继承 `.vismith`**）<br>几何 `DG-01~14` + Chrome CDP `getBBox()` `DV-01~08` + PNG/SVG/PDF | [diagsmith/SKILL.md](diagsmith/SKILL.md)<br>可选 Chrome / Edge |
| **Cutsmith** | **零生图 API** 的免费实拍寻源、长视频拆条、口播精剪与体检 | `.cutsmith/contract.json`（硬锁 `allowGenerativeApi: false`）<br>EDL `VC-01~12` + FFmpeg `VR-01~08` + 3×3 Contact Sheet | [cutsmith/SKILL.md](cutsmith/SKILL.md)<br>可选本机 FFmpeg |
| **Wordsmith** | 中 / 英 / 双语文档与字幕去 AI 味、个人口吻对齐与事实保真 | `.wordsmith/contract.json`（5 语域 + 术语表）<br>双语 `WS-01~15`（`aiScore`）+ 差分 `WD-01~05` 零损校验 | [wordsmith/SKILL.md](wordsmith/SKILL.md)<br>纯 Node ≥ 18 |

<details>
<summary>展开查看四技能共享架构图（suite-architecture.png）</summary>

<p align="center">
  <img src="docs/images/suite-architecture.png" alt="Design-Skills 四技能共享架构：契约、静态门禁、实测门禁与跨会话记忆" width="100%">
</p>

</details>

---

## 1. Vismith — 前端 UI 设计与三层视觉门禁

Agent 写前端界面常有三个老毛病：每次重新发明配色、对比度靠肉眼猜、上次定下的风格下次就忘。Vismith 把视觉规范落盘为 `.vismith/contract.json`，再用静态扫描、本机 Chrome CDP 实测与六维看图把错误挡在交付前。

### 实测对照：无设计技能 vs 启用 Vismith（同极性浅色与深色）

为排除浅色与深色的主观偏差，以下两组对照均在同一模型、同一句提示词、锁定相同明暗极性并屏蔽其他本地技能的独立会话中生成，统一以 `1280×800` 渲染。

| 场景与提示词 | 无设计技能（Baseline） | 启用 Vismith v0.3 |
|---|---|---|
| **浅色官网**<br>云成本与账单分析平台首页（单文件离线可交互） | <img src="docs/images/ab-light-baseline-1280.png" alt="无设计技能浅色首页：居中模板、半截蓝字、假浏览器壳、10 个对比度报错" width="100%"><br>居中套模板 + 假 macOS 壳；**10 个渲染对比度 error**、2 处标题跳级、155 处硬编码色 | <img src="docs/images/ab-light-vismith-1280.png" alt="Vismith 浅色云账单归因官网：5:7 非对称布局、首屏完整交互式云账单对账单" width="100%"><br>微染冷蓝账纸 + 5:7 非对称首屏 + 交互式账单归因对账单；**`V-01~V-05` 0 error / 0 warning** |
| **深色后台**<br>API 网关与调用监控概览仪表盘（单文件离线可交互） | <img src="docs/images/ab-dark-baseline-1280.png" alt="无设计技能深色仪表盘：深蓝底青色霓虹、彩虹徽章、卡片套卡片、10 个对比度报错" width="100%"><br>深蓝青色霓虹 + 卡片套卡片；缺焦点环、143 处硬编码色、**10 个渲染对比度 error** | <img src="docs/images/ab-dark-vismith-1280.png" alt="Vismith 深色 API 网关控制台：四阶石墨明度表面、极淡边线、三段耗时轨" width="100%"><br>四阶石墨明度分层 + 无框竖线指标带 + 联动三段耗时轨；**`V-01~V-05` 0 error / 0 warning** |

### 12 套正交表面材质语法（Surface Grammars）

同一套交互页面（[「声景专注台」](eval/style-lab/index.html)）仅切换表面材质语法时的 `1280×800` 渲染实拍（100% 离线零外链，全部 12 套 `capture.mjs` `V-01~V-11` **0 error / 0 warning**）：

| `clean-layered`（极简分层） | `neumorphism`（新拟态 Soft UI 2.0） | `glassmorphism`（液态毛玻璃） |
|---|---|---|
| <img src="docs/images/surfaces/clean-layered.png" alt="clean-layered 现代极简分层" width="100%"> | <img src="docs/images/surfaces/neumorphism.png" alt="neumorphism 新拟态 Soft UI 2.0" width="100%"> | <img src="docs/images/surfaces/glassmorphism.png" alt="glassmorphism 液态毛玻璃" width="100%"> |
| **`neobrutalism`（新粗野主义）** | **`tactile-hardware`（精密工业硬件）** | **`crt-synth`（磷光示波器机架）** |
| <img src="docs/images/surfaces/neobrutalism.png" alt="neobrutalism 新粗野主义" width="100%"> | <img src="docs/images/surfaces/tactile-hardware.png" alt="tactile-hardware 精密工业硬件" width="100%"> | <img src="docs/images/surfaces/crt-synth.png" alt="crt-synth 磷光示波器机架" width="100%"> |

<details>
<summary>展开查看其余 6 套表面材质、390×844 移动端对照、E4/E5 盲评数据与 CLI 速查</summary>

| `claymorphism` | `paper-cut` | `candy-arcade` |
|---|---|---|
| <img src="docs/images/surfaces/claymorphism.png" alt="claymorphism" width="100%"> | <img src="docs/images/surfaces/paper-cut.png" alt="paper-cut" width="100%"> | <img src="docs/images/surfaces/candy-arcade.png" alt="candy-arcade" width="100%"> |
| **`risograph-bauhaus`** | **`retro-os`** | **`e-ink-paper`** |
| <img src="docs/images/surfaces/risograph-bauhaus.png" alt="risograph-bauhaus" width="100%"> | <img src="docs/images/surfaces/retro-os.png" alt="retro-os" width="100%"> | <img src="docs/images/surfaces/e-ink-paper.png" alt="e-ink-paper" width="100%"> |

移动端 `390×844` 对照与 E4/E5 盲评（A 无技能 / B ui-ux-pro-max / C impeccable / D Vismith）：

| 无设计技能（390×844） | 启用 Vismith v0.3（390×844） |
|---|---|
| <img src="docs/images/ab-dark-baseline-390.png" alt="无设计技能移动端挤成两列、徽章折行" width="280"> | <img src="docs/images/ab-dark-vismith-390.png" alt="Vismith 移动端单列清爽排布、零溢出" width="280"> |

| 评测 | 任务 | A | B | C | D（Vismith） |
|---|---|---|---|---|---|
| [E4](eval/results/E4-2026-11-22.md) | 完备任务书 × 4 场景 | 19.75 | 20.50 | 20.88 | **21.75**（确定性检查唯一 0/0） |
| [E5](eval/results/E5-2026-11-23.md) | 一句话提示 × 2 题 × 2 种子 | 18.50 | 20.13 | **23.75** | 22.88 |

<img src="docs/images/v03-markov-chain.png" alt="Vismith 重跑 E5 马尔可夫链讲解页" width="49%">&nbsp;<img src="docs/images/v03-circle-of-fifths.png" alt="Vismith 重跑 E5 五度圈讲解页" width="49%">

静态规则（`CHK-01~15`）覆盖对比度与表面交叉校验、硬编码色、4px 间距基线、字号刻度、焦点环、HTML 语义、固定宽溢出、减弱动效、标题跳级、`<html lang>`、防撞脸与悬停布局抖动；渲染门禁（`V-01~12`）实测 HTML/SVG 渐变对比度、APCA 暗底可读性、真 CDP `Tab` 焦点、移动端热区与真悬停位移。

```bash
node vismith/scripts/contract.mjs init --dir <项目> --palette warm-studio --surface clean-layered
node vismith/scripts/contract.mjs export-css .vismith/contract.json --format tailwind-v4 --out theme.css
node vismith/scripts/contract.mjs export-tokens .vismith/contract.json --format dtcg --out tokens.json
node vismith/scripts/checks.mjs src/ --contract .vismith/contract.json --format sarif
node vismith/scripts/capture.mjs index.html --viewports 1280x800,390x844 --slices
```

</details>

```text
# 直接这样说即可触发 Vismith
给这个 SaaS 后台做一个深色概览仪表盘，走精密工业风格并过渲染检查
检查 src/Dashboard.tsx 的对比度、焦点环与悬停布局抖动
把当前项目的 .vismith/contract.json 导出成 Tailwind v4 主题和 W3C DTCG JSON
```

---

## 2. Diagsmith — 编辑级图表设计与几何渲染审查

常见 AI 架构图总爱犯同一批毛病：白底绿框千篇一律、斜线穿框、中文标题撑破边框、文字盖住生命线。Diagsmith 把编辑级图表品味做成 **32 种差异化几何配方 + 12 套浅/深色板（带防撞脸抽签）+ 14 条静态几何规则 + 8 条真实 `getBBox()` DOM 门禁**。

### 6 种几何形态 × 6 套独立色板实测画廊（全量 `DG 0 / DV 0`）

不局限在方框加箭头——下面 6 张样图全部由 `diagsmith` 按需加载几何配方与坐标算子（`recipe.mjs iso / polar`）绘制，并经 `checks.mjs` 与 Chrome CDP `render.mjs` 实测零报错导出：

| `exploded-axonometric`（暗场 2:1 等轴测 · `graphite-studio`） | `sankey`（暖纸贝塞尔流量 · `editorial-stone`） |
|---|---|
| <img src="docs/images/diagsmith-gallery-exploded.png" alt="Diagsmith 暗场 2:1 等轴测五层爆炸架构图" width="100%"> | <img src="docs/images/diagsmith-gallery-sankey.png" alt="Diagsmith 暖纸三次贝塞尔桑基流向图" width="100%"> |
| **`loop-flywheel`（深蓝环形飞轮 · `midnight-slate`）** | **`quadrant`（暖档二维四象限 · `warm-archive`）** |
| <img src="docs/images/diagsmith-gallery-flywheel.png" alt="Diagsmith 深蓝环形正反馈飞轮图" width="100%"> | <img src="docs/images/diagsmith-gallery-quadrant.png" alt="Diagsmith 暖档二维四象限散点矩阵" width="100%"> |
| **`radar`（六维极坐标雷达 · `crisp-slate`）** | **`waterfall`（瑞式网格正负瀑布 · `swiss-grid`）** |
| <img src="docs/images/diagsmith-gallery-radar.png" alt="Diagsmith 六维极坐标雷达剖面图" width="100%"> | <img src="docs/images/diagsmith-gallery-waterfall.png" alt="Diagsmith 瑞式网格 P95 耗时正负瀑布图" width="100%"> |

### 常见缺陷对照与 UML 时序图示例

<p align="center">
  <img src="docs/images/diagsmith-ab-compare.png" alt="Diagsmith 同题对照：左侧展示中文撑框、斜线穿框、节点重叠与霓虹投影缺陷，右侧为 Diagsmith 正交网格精绘与 0 error 门禁" width="100%">
</p>

<details>
<summary>展开查看 OAuth 401 令牌刷新时序图（贯通生命线 + 激活条 + ALT 分支，DG/DV 0 error）</summary>

<p align="center">
  <img src="docs/images/diagsmith-sample-oauth.png" alt="Diagsmith 生成的 OAuth Bearer 调用与 401 自动刷新时序图（贯通生命线与 ALT 分支）" width="100%">
</p>

</details>

| 能力模块 | 具体覆盖 |
|---|---|
| **五模式与四大导入器** | `generate` / `refine`（最小 diff）/ `redraw`（支持 **Mermaid 含 gitGraph、draw.io 含压缩 XML、Excalidraw、PlantUML** 拓扑抽取与保真账本）/ **`review`（独立体检任意 SVG/HTML）**/ `contract` |
| **品牌互通与防撞脸** | `contract.mjs inherit --vismith .vismith/contract.json` 一键继承前端品牌色并校准 WCAG AA；`contract.mjs roll` 记录历史色板避免连画撞脸；内置 12 套浅/深色板与 7 套尺寸阶梯 |
| **32 图型 + 32 图标** | `recipe.mjs` 按需调取系统拓扑 10 + 行为流程 7 + 空间等轴测/环形 5 + 时间排期 3 + 桑基/雷达/热力/瀑布/鱼骨/哑铃 7 类几何配方、**32 枚 1px 矢量图标**与 `iso`/`polar` 数学坐标算子 |
| **双层门禁与多格式导出** | 静态 `DG-01~14` 拦截斜线穿框、端口贴角、**时序生命线被遮挡**、CJK `1.0em` 字宽撑框与投影 Slop；渲染 `DV-01~08` 用 Chrome CDP 实测真实 `getBBox()` 并导出 **`--export-png`（2x）、独立 `--export-svg` 与 `--export-pdf`** |

<details>
<summary>展开查看 Diagsmith CLI 速查</summary>

```bash
node diagsmith/scripts/recipe.mjs list [--family spatial|analytical]  # 32 图型 + icons + iso/polar 坐标算子
node diagsmith/scripts/contract.mjs roll --tone dark --dir <项目> --record
node diagsmith/scripts/contract.mjs inherit --vismith .vismith/contract.json --dir <项目>
node diagsmith/scripts/extract.mjs scene.excalidraw --json            # 支持 Mermaid / draw.io / Excalidraw / PlantUML
node diagsmith/scripts/checks.mjs diagram.html --contract .diagsmith/contract.json --strict
node diagsmith/scripts/render.mjs diagram.html --export-png out.png --export-svg out.svg --export-pdf out.pdf --strict
```

</details>

```text
# 直接这样说即可触发 Diagsmith
画一张暗色 2:1 等轴测爆炸图，拆解我们的五层 AI Agent 架构并导出 2x PNG
把 whiteboard.excalidraw 或 docs/arch.mmd 重绘成 16:9 幻灯片架构图，给我保真账本
审查一下 docs/flow.svg 有没有中文撑框、生命线遮挡或连线穿框问题，先别改原文件
```

---

## 3. Cutsmith — 零生图 API 素材寻源与 FFmpeg 剪辑

不接任何付费 AI 生图或生视频网关，也不装重型 Python 虚拟环境。Cutsmith 专注做好两件事：找真实免费视频素材（与盘点本地实拍/录屏），以及用本机 FFmpeg 完成可复现、可实测的非线性剪辑合成。

### 剪辑台全景：免费素材寻源 → 多轨波形闪避 → 双层门禁

<p align="center">
  <img src="docs/images/cutsmith-pipeline-qa.png" alt="Cutsmith 深色非线性剪辑台：5 大真实免费素材源、多轨时间轴含人声波形与 BGM 闪避包络、VC-01~12 与 VR-01~08 门禁" width="100%">
</p>

### 真实 FFmpeg 9.1 成片巡检输出：3×3 Contact Sheet（`VR-08`）

下图由本仓库用 `cutsmith/scripts/edit.mjs`（叠加 `Diagsmith` 矢量信息卡、动态视频轨与响度归一化）经本机 **FFmpeg 9.1** 渲染，并由 `cutsmith/scripts/verify.mjs` 自动输出 3×3 巡检拼图（信息卡按 `decrease+pad` 居中留白零裁切，网格 8px 深色分隔，0 error）：

<p align="center">
  <img src="docs/images/cutsmith-contact-sheet.png" alt="Cutsmith 真实 FFmpeg 9.1 渲染生成的 3x3 关键帧 Contact Sheet 巡检拼图" width="100%">
</p>

| 能力模块 | 具体覆盖 |
|---|---|
| **零生图契约护栏** | `.cutsmith/contract.json` 硬锁 `allowGenerativeApi: false`（`VC-12` 校验），内置 8 套平台画幅（16:9、9:16、3:4、1:1、21:9、4K）、5 套情绪节拍表、`-14 LUFS` 响度目标与 ≤ 4 种转场白名单 |
| **5 大免费源与参考拆解** | 免 Key 检索下载 **Archive.org / NASA / Wikimedia Commons**，免费 Key 接入 **Pexels / Pixabay**，加 `--thumbs` 自动抽帧挑片并生成 `provenance.json`；`analyze.mjs` 支持参考片节奏拆解（`ref-brief`）、镜头切分、静音定位与音乐踩点 |
| **4 种剪辑模式与审批断点** | `montage`（主题混剪）/ `clip-cut`（长视频与录屏拆条）/ `broll-polish`（口播一键 `--silence-cut` 切气口配 B-Roll）/ `review`（独立体检）；`checkpoint.mjs` 落盘断点续剪与人工审批门禁 |
| **专业合成与双层门禁** | 剪辑前 `VC-01~12` 拦截裁剪越界、同源同景连撞、机械幻灯片感与字幕重叠；`edit.mjs` 支持真实 **`xfade` 转场、跨源调色（`warm-film`/`cool-doc`/`bw-archive`）、`afftdn` 人声降噪、`sidechaincompress` 闪避**与 `loudnorm`；渲染后 `VR-01~08` 实测黑帧/冻帧/静音/响度并出 Contact Sheet |

<details>
<summary>展开查看 Cutsmith CLI 速查（含本机 FFmpeg 安装方式）</summary>

```bash
# 如未安装 FFmpeg：Windows 执行 winget install Gyan.FFmpeg | macOS 执行 brew install ffmpeg
node cutsmith/scripts/contract.mjs init --dir <项目> --profile bilibili-16x9 --rhythm documentary
node cutsmith/scripts/search.mjs "rain city street night" --sources archive,nasa,wikimedia --out assets/raw --download --thumbs
node cutsmith/scripts/probe.mjs assets/raw --json
node cutsmith/scripts/checks.mjs edl.json --contract .cutsmith/contract.json --strict
node cutsmith/scripts/edit.mjs edl.json --contract .cutsmith/contract.json --out renders/final.mp4 [--dry-run]
node cutsmith/scripts/verify.mjs renders/final.mp4 --edl edl.json --contract .cutsmith/contract.json --sheet tmp/sheet.png --strict
```

</details>

```text
# 直接这样说即可触发 Cutsmith
帮我找免费无版权雨夜城市实拍素材，按 16:9 纪实节奏剪一条 45 秒混剪短片，最后附上版权来源表
把这段 30 分钟本地播客录屏先探测一遍，拆出 3 条 9:16 竖屏高光短视频并烧录字幕
用 cutsmith 体检一下 renders/final.mp4 有没有黑帧、冻帧、长静音和响度超标，出 Contact Sheet
```

---

## 4. Wordsmith — 中英双语去 AI 味与事实零损校对

英文去 AI 味规则硬搬到中文常会水土不服，而纯靠提示词改写又最怕模型顺手改错数字、动坏原话或改乱代码块。Wordsmith 把中文 16 类与英文 26 类高频 AI 腔规则做成确定性扫描器，并在改写后强制过一遍原话、数字与代码块的程序零损校验。

### 编辑校样实测：红笔删去 AI 腔 + `WD-01~05` 事实零损回执

<p align="center">
  <img src="docs/images/wordsmith-bilingual-diff.png" alt="Wordsmith 中英双语暖纸编辑校样对照：红笔划除 WS-01~07 AI 腔使 aiScore 从 88 降至 0，底部展示 WD-01~05 零损校验回执" width="100%">
</p>

| 门禁 | 规则编号 | 抓什么 / 守什么 |
|---|---|---|
| **双语正文扫描**（`checks.mjs`，先用 `prose-mask.mjs` 屏蔽代码/URL/引语） | `WS-01` | 中/英文聊天机器人残渣（“好问题！”、“希望这对您有帮助”、“Great question!”） |
| | `WS-02 ~ WS-04` | 中文假转折、时代大帽、段末升华、中文 AI 空词簇（`赋能`/`抓手`/`底层逻辑`/`范式转移`/`无缝衔接` 等，按密度判定）、三重「的」字欧化长定语与堆叠限定词 |
| | `WS-05 ~ WS-07` | 英文 Not-X-but-Y、staged openers、one-line closers、stock AI 词簇（`delve`/`tapestry`/`pivotal`/`robust` 等）、浅层 `, underscoring/highlighting...` 附庸从句 |
| | `WS-08 ~ WS-15` | 连续加粗标签列表模板、标题装饰 Emoji、破折号过载、同开头排比、自定义禁用词、**标题首句复读（`WS-13`）**、**文档元叙述（`WS-14`）**、**中文句内夹半角标点（`WS-15`）**；支持 `--compare` 输出降噪差值，全量规则均配 **Keep 保留边界** 防改干瘪 |
| **改写保真门禁**（`verify-diff.mjs`） | `WD-01 ~ WD-05` | 改写前后程序校验：**直接引语（`"..."`/`“...”`/`「...」`）逐字零损**、**数字/日期/百分比/版本零损**、**围栏代码块逐字符零损**、**链接 URL 零损**、**契约保护术语（`glossary`）零损** |

<details>
<summary>展开查看 Wordsmith CLI 速查</summary>

```bash
node wordsmith/scripts/contract.mjs registers
node wordsmith/scripts/contract.mjs init --dir <项目> --lang bilingual --register tech-doc
node wordsmith/scripts/checks.mjs draft.md --contract .wordsmith/contract.json --strict
node wordsmith/scripts/checks.mjs edited.md --compare draft.md --strict
node wordsmith/scripts/verify-diff.mjs draft.md edited.md --contract .wordsmith/contract.json --strict
```

</details>

```text
# 直接这样说即可触发 Wordsmith
帮我把这篇中英混排的技术博客去一下 AI 味，保留所有引用原话和基准测试数字，改完跑 verify-diff
只审查 docs/release-notes.md 的 AI 味热点和 aiScore，先不要改文件
这是我之前写的三段旧文，按我的口吻帮我改写下面这段产品发布稿
```

---

## 四技能串联与安装

### 从零交付一次技术发布的四步接力

1. 用 **Vismith** 生成产品落地页或控制台，沉淀 `.vismith/contract.json`（过 `CHK-01~15` 与 `V-01~12`）。
2. 在 **Diagsmith** 中执行 `contract.mjs inherit --vismith .vismith/contract.json`，直接继承产品色板绘制架构图与时序图，经 `DG-01~14` 与 `DV-01~08` 后导出 2x PNG。
3. 把上一步导出的矢量信息卡与免费实拍素材、本地产品录屏一起送进 **Cutsmith**，过 `VC-01~12` 与 FFmpeg `VR-01~08` 后输出发布短片和版权来源表。
4. 用 **Wordsmith** 校对 README、发布日志与视频字幕，通过 `verify-diff.mjs` 确认数字、原话与命令代码块零改动。

### 安装方式与自动化验证

```bash
# 方式 1：通过 skills CLI 一键安装全部四套技能
npx skills add icetomoyo/Design-Skills --agent claude-code -y
npx skills add icetomoyo/Design-Skills --agent universal -y -g

# 方式 2：直接复制任意单个或多个目录至 ~/.agents/skills/ 或 ~/.claude/skills/
# vismith/   diagsmith/   cutsmith/   wordsmith/

# 本地运行全量测试与字节预算门禁
npm test          # 155 个自动化测试（含真实 Chrome CDP 与 FFmpeg 9.1 端到端校验）
npm run budget    # 校验全部 4 套技能 89 个面向模型文件的字节预算
```

相关文档：[docs/PRD.md](docs/PRD.md) · [docs/HLD.md](docs/HLD.md) · [docs/FEATURE_LIST.md](docs/FEATURE_LIST.md) · [上游 Clean-Room 调研](docs/research/) · [Vismith 盲评记录](eval/README.md)

### 许可与致谢

本仓库采用 **[Mozilla Public License 2.0（`MPL-2.0`）](LICENSE)** 开源协议 —— 文件级弱传染协议：对本仓库现有源码文件的修改若向外分发，须继续按 `MPL-2.0` 开源；商业产品或闭源项目可合法集成与分发本套件，仅需保留 [`LICENSE`](LICENSE) 与 [`NOTICE`](NOTICE) 署名（同时支持 **KodaX-AI** 商业双授权，贡献须知见 [`CONTRIBUTING.md`](CONTRIBUTING.md)）。此前随 Apache-2.0 或 KAI-FCL 1.1 文本分发的副本仍按各自随附协议执行。

- `vismith` 知识库中改写条目按各自原许可登记于 [vismith/assets/knowledge/SOURCES.md](vismith/assets/knowledge/SOURCES.md)（原文见 [NOTICE](NOTICE)）：[unslop](https://github.com/heydamir/unslop)（CC BY 4.0）、[ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)（MIT）、[hallmark](https://github.com/Nutlope/hallmark)（MIT）。
- 机制研究致谢（仅学习架构与思路，均为 Clean-Room 独立重写，未复制任何上游代码或文案，详见 [docs/research/](docs/research/)）：[impeccable](https://github.com/pbakaus/impeccable)（Apache-2.0）、[diagram-design](https://github.com/cathrynlavery/diagram-design)（MIT）、[OpenMontage](https://github.com/OpenMontageInc/OpenMontage)（GNU AGPLv3）、[humanizer](https://github.com/blader/humanizer)（MIT）。
