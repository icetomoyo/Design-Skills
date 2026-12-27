# Design-Skills

[English](./README.en.md) | **简体中文**

面向 Coding Agent 的**契约驱动、可确定性自检、零 npm 依赖（Node ≥ 18）**创作与设计技能套件。  
覆盖 **前端 UI（Vismith）· 编辑级图表（Diagsmith）· 真实素材视频剪辑（Cutsmith）· 中英双语文风校对（Wordsmith）** 四个高频领域，让 Agent 每次交付都做到**有据可依、有错可查、有记忆可续**。

适用于 Claude Code、Codex、Cursor、KodaX 等兼容 Agent Skills 规范的宿主。

```bash
# 安装全套件（含 vismith / diagsmith / cutsmith / wordsmith）
npx skills add icetomoyo/Design-Skills --agent claude-code -y

# 全局安装至 Universal Agent Skills 目录（KodaX / Antigravity / 多宿主通用）
npx skills add icetomoyo/Design-Skills --agent universal -y -g
```

<p align="center">
  <img src="docs/images/suite-architecture.png" alt="Design-Skills 四技能架构：Vismith、Diagsmith、Cutsmith、Wordsmith 共享契约、静态门禁、实测门禁与跨会话记忆" width="100%">
</p>

*上图由本仓库 [Diagsmith](diagsmith/SKILL.md) 绘制，并经 `DG-01~14` 静态/几何检查与 Chrome CDP `DV-01~08` 渲染门禁（0 error / 0 warning）导出（源文件：[suite-architecture.html](docs/images/suite-architecture.html)）。*

---

## 目录导航

- [四技能总览与选型指南](#四技能总览与选型指南)
- [1. Vismith — 前端 UI 设计与三层视觉门禁](#1-vismith--前端-ui-设计与三层视觉门禁)
- [2. Diagsmith — 编辑级图表设计与几何渲染审查](#2-diagsmith--编辑级图表设计与几何渲染审查)
- [3. Cutsmith — 零生图 API 素材寻源与 FFmpeg 剪辑](#3-cutsmith--零生图-api-素材寻源与-ffmpeg-剪辑)
- [4. Wordsmith — 中英双语去 AI 味与事实零损校对](#4-wordsmith--中英双语去-ai-味与事实零损校对)
- [四技能串联实战：从零交付一次技术发布](#四技能串联实战从零交付一次技术发布)
- [安装、开发与许可](#安装开发与许可)

---

## 四技能总览与选型指南

每个技能目录均可单独复制到宿主运行，零 npm 依赖，并共用同一套四步工程闭环：**机器可读契约 → 静态确定性门禁（支持 SARIF）→ 渲染/运行/差分实测门禁 → 跨会话项目记忆**。

| 技能 | 适用场景 | 机器契约 | 静态门禁 | 实测 / 视觉门禁 | 可选外部依赖 | 入口 |
|---|---|---|---|---|---|---|
| **Vismith** | 真实前端代码库页面生成、精修、重设计与可访问性审查 | `.vismith/contract.json`<br>30 色板 × 12 材质 × 12 字体 | `CHK-01 ~ CHK-15`<br>对比度 / Token / 间距 / 语义 / 焦点 / 悬停抖动 | Chrome CDP `V-01 ~ V-12`<br>+ 六维看图巡检 | 本机 Chrome / Edge（无则降级） | [vismith/SKILL.md](vismith/SKILL.md) |
| **Diagsmith** | 架构图、时序图、流程图、Mermaid/draw.io 重绘与图表审查 | `.diagsmith/contract.json`<br>**可一键继承 `.vismith/contract.json`** | `DG-01 ~ DG-14`<br>正交折线 / 穿框 / 遮罩 / CJK 字宽 / 对比度 | Chrome CDP `DV-01 ~ DV-08`<br>真实 `getBBox()` 撑框与碰撞 + PNG/SVG 导出 | 本机 Chrome / Edge（无则降级） | [diagsmith/SKILL.md](diagsmith/SKILL.md) |
| **Cutsmith** | **零生图 API** 的免费素材混剪、长视频拆条、口播配 B-Roll 与成片体检 | `.cutsmith/contract.json`<br>硬禁生图 API、锁画幅/节拍/响度/转场 | `VC-01 ~ VC-12`<br>裁剪越界 / 时长 / 版权溯源 / 防幻灯片 / 字幕 | FFmpeg `VR-01 ~ VR-08`<br>黑帧 / 冻帧 / 静音 / LUFS + 3×3 Contact Sheet | 本机 FFmpeg / FFprobe（无则 `--dry-run`） | [cutsmith/SKILL.md](cutsmith/SKILL.md) |
| **Wordsmith** | 中文 / 英文 / 双语文档、专栏、推文、汇报去 AI 味与文风体检 | `.wordsmith/contract.json`<br>5 语域 + 术语保护表 + 自定义词库 | `WS-01 ~ WS-12`<br>屏蔽代码与引语，输出 0–100 `aiScore` | Diff `WD-01 ~ WD-05`<br>原话 / 数字 / 代码块 / URL / 术语零损 | 无（纯 Node ≥ 18） | [wordsmith/SKILL.md](wordsmith/SKILL.md) |

---

## 1. Vismith — 前端 UI 设计与三层视觉门禁

Agent 写前端界面时常常凭感觉发挥：每次重新发明配色、对比度靠肉眼估算、上次定下的风格下次就忘。Vismith 把前端设计变成项目里**可读、可查、可延续**的契约文件与三层门禁（静态规则 + Chrome CDP 实测 + 六维看图闭环）。

### 实测对照：无设计技能 vs 启用 Vismith（同极性浅色 & 深色双组）

为排除「浅色 vs 深色」的主观偏差，以下两组对照均在**同一模型、同一句话提示词、指定相同明暗极性、屏蔽其他本地技能**的独立会话中生成，并以固定 `1280×800` 渲染。

| 场景与提示词 | 无设计技能（Baseline） | 启用 Vismith v0.3 |
|---|---|---|
| **浅色官网**<br>云成本与账单分析平台首页（单文件离线可交互） | <img src="docs/images/ab-light-baseline-1280.png" alt="无设计技能浅色首页：居中模板、半截蓝字、假浏览器壳、10 个对比度报错" width="100%"><br>居中套模板 + 假 macOS 壳；**10 个渲染对比度 error**、2 处标题跳级、155 处硬编码色 | <img src="docs/images/ab-light-vismith-1280.png" alt="Vismith 浅色云账单归因官网：5:7 非对称布局、首屏完整交互式云账单对账单" width="100%"><br>微染冷蓝账纸 + 5:7 非对称首屏 + 交互式账单归因对账单；**`V-01~V-05` 0 error / 0 warning** |
| **深色后台**<br>API 网关与调用监控概览仪表盘（单文件离线可交互） | <img src="docs/images/ab-dark-baseline-1280.png" alt="无设计技能深色仪表盘：深蓝底青色霓虹、彩虹徽章、卡片套卡片、10 个对比度报错" width="100%"><br>深蓝青色霓虹 + 卡片套卡片；缺焦点环、143 处硬编码色、**10 个渲染对比度 error** | <img src="docs/images/ab-dark-vismith-1280.png" alt="Vismith 深色 API 网关控制台：四阶石墨明度表面、极淡边线、三段耗时轨" width="100%"><br>四阶石墨明度分层 + 无框竖线指标带 + 联动三段耗时轨；**`V-01~V-05` 0 error / 0 warning** |

### 12 套正交表面材质语法（Surface Grammars）

同一套交互页面（[「声景专注台」](eval/style-lab/index.html)）仅切换表面材质语法时的 `1280×800` 实测效果（100% 离线零外链，全部 12 套 `capture.mjs` `V-01~V-11` **0 error / 0 warning**）：

| `clean-layered`（默认极简分层） | `neumorphism`（新拟态 Soft UI 2.0） | `glassmorphism`（液态毛玻璃） |
|---|---|---|
| <img src="docs/images/surfaces/clean-layered.png" alt="clean-layered 现代极简分层" width="100%"> | <img src="docs/images/surfaces/neumorphism.png" alt="neumorphism 新拟态 Soft UI 2.0" width="100%"> | <img src="docs/images/surfaces/glassmorphism.png" alt="glassmorphism 液态毛玻璃" width="100%"> |
| **`neobrutalism`（新粗野主义）** | **`tactile-hardware`（精密工业硬件）** | **`crt-synth`（磷光示波器机架）** |
| <img src="docs/images/surfaces/neobrutalism.png" alt="neobrutalism 新粗野主义" width="100%"> | <img src="docs/images/surfaces/tactile-hardware.png" alt="tactile-hardware 精密工业硬件" width="100%"> | <img src="docs/images/surfaces/crt-synth.png" alt="crt-synth 磷光示波器机架" width="100%"> |

<details>
<summary>展开查看其余 6 套表面材质、390×844 移动端对照与 E4/E5 四臂盲评证据</summary>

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

</details>

**直接这样说即可触发 Vismith**：
```text
给这个 SaaS 后台做一个深色概览仪表盘，走精密工业风格并过渲染检查
检查 src/Dashboard.tsx 的对比度、焦点环与悬停布局抖动
把当前项目的 .vismith/contract.json 导出成 Tailwind v4 主题和 W3C DTCG JSON
```

<details>
<summary>展开查看 Vismith 检查规则（CHK-01~15 / V-01~12）与 CLI 速查</summary>

- **静态规则（`checks.mjs`）**：`CHK-01` 对比度与表面交叉校验、`CHK-02` 硬编码色、`CHK-03` 4px 间距基线、`CHK-04` 字号刻度、`CHK-05` 可见焦点环、`CHK-06` HTML 语义、`CHK-07` 固定宽溢出、`CHK-08` 减弱动效、`CHK-09` 标题跳级、`CHK-10` `<html lang>`、`CHK-11` 默认长相防撞、`CHK-12` DOM ID/Class 错配、`CHK-13` 视觉工艺反模式、`CHK-14` 配色克制与表面感知、`CHK-15` 静态悬停/聚焦布局抖动。
- **渲染门禁（`capture.mjs`）**：`V-01~V-12` 覆盖 HTML/SVG 与多色标渐变对比度、溢出、运行报错、坏图（跳过隐藏容器）、首屏空白、高彩度面积占比、非文本/阴影边框、APCA 暗底可读性、首屏腰斩、`V-10` 真 CDP `Tab` 焦点、`V-11` 移动端热区、`V-12` 真悬停布局位移实测。

```bash
node vismith/scripts/contract.mjs init --dir <项目> --palette warm-studio --surface clean-layered
node vismith/scripts/contract.mjs export-css .vismith/contract.json --format tailwind-v4 --out theme.css
node vismith/scripts/contract.mjs export-tokens .vismith/contract.json --format dtcg --out tokens.json
node vismith/scripts/checks.mjs src/ --contract .vismith/contract.json --format sarif
node vismith/scripts/capture.mjs index.html --viewports 1280x800,390x844 --slices
```

</details>

---

## 2. Diagsmith — 编辑级图表设计与几何渲染审查

很多 AI 生成的架构图看起来像半成品：斜线穿过方框、中文标题撑破边框、霓虹暗底配彩虹配色、导出后文字挤成一团。Diagsmith 把编辑级图表品味写进了 **14 条静态几何规则 + 8 条真实浏览器 `getBBox()` DOM 门禁**，支持画图、精修、导入重绘与独立审查五种模式。

### 多形态双极性画廊（全部实测 `DG 0 error / DV 0 error`）

不局限于「白底方框箭头」——Diagsmith 内置 **32 种几何形态**、**12 套浅/深色板（含防撞脸抽签 `contract.mjs roll`）**、**32 枚 1px 矢量图标**与按需投影数学助手（`recipe.mjs iso / polar`）：

| `exploded-axonometric`（暗场 2:1 等轴测爆炸图 · `graphite-studio`） | `sankey`（暖纸贝塞尔流量桑基图 · `editorial-stone`） |
|---|---|
| <img src="docs/images/diagsmith-gallery-exploded.png" alt="Diagsmith 暗场 2:1 等轴测五层爆炸架构图" width="100%"> | <img src="docs/images/diagsmith-gallery-sankey.png" alt="Diagsmith 暖纸三次贝塞尔桑基流向图" width="100%"> |
| **`loop-flywheel`（深蓝环形正反馈飞轮 · `midnight-slate`）** | **`quadrant`（暖档二维四象限散点矩阵 · `warm-archive`）** |
| <img src="docs/images/diagsmith-gallery-flywheel.png" alt="Diagsmith 深蓝环形飞轮图" width="100%"> | <img src="docs/images/diagsmith-gallery-quadrant.png" alt="Diagsmith 暖档二维四象限散点图" width="100%"> |

### 同题对照与 UML 时序图示例

<p align="center">
  <img src="docs/images/diagsmith-ab-compare.png" alt="Diagsmith 同题对照：左侧展示中文撑框、斜线穿框、节点重叠与霓虹投影缺陷，右侧为 Diagsmith 正交网格精绘与 0 error 门禁" width="100%">
</p>

<details>
<summary>展开查看真实 OAuth 401 令牌刷新时序图（贯通生命线 + 激活条 + ALT 分支，DG/DV 0 error）</summary>

<p align="center">
  <img src="docs/images/diagsmith-sample-oauth.png" alt="Diagsmith 生成的 OAuth Bearer 调用与 401 自动刷新时序图（贯通生命线与 ALT 分支）" width="100%">
</p>

</details>

### 核心能力与检查矩阵

| 能力模块 | 具体覆盖 |
|---|---|
| **五模式路由与四大导入器** | `generate` / `refine`（最小 diff）/ `redraw`（**Mermaid 含 gitGraph + draw.io 含压缩 XML + Excalidraw + PlantUML** 四源拓扑抽取重绘 + 保真账本）/ **`review`（独立体检任意 SVG/HTML/源文件）**/ `contract` |
| **品牌互通与防撞脸** | `contract.mjs inherit --vismith .vismith/contract.json` 一键继承前端品牌色板并自动校准 WCAG AA；`contract.mjs roll` 记录近期色板避免连画撞脸；自带 12 套浅/深色板与 7 套尺寸阶梯预设 |
| **32 种差异化图型 + 按需配方** | `recipe.mjs` 按需查询 32 种图型配方（系统拓扑 10 + 行为流程 7 + 空间/环形/2:1 等轴测 5 + 时间排期 3 + 桑基/雷达/热力/瀑布/鱼骨/哑铃分析 7）+ **32 枚内联矢量图标** + 等轴测/极坐标数学计算器 + 暗场与可交互探索拓扑模板 |
| **静态与几何门禁（`DG-01 ~ DG-14`）** | 无障碍 `<title>/<desc>`、离线安全、viewBox 越界、节点重叠、正交折线、连线穿框、端口贴角/拥挤/并行重合、标签遮罩与**时序生命线遮挡拦截**、**CJK 中文 `1.0em` 字宽预算**、零阴影反 Slop、焦点色 ≤ 2、4px 网格、WCAG 对比度、SARIF 输出 |
| **真实 DOM 渲染与多格式导出（`DV-01 ~ DV-08`）** | 零 Playwright，本机 Chrome/Edge CDP 实测真实 `getBBox()` 文字撑框与碰撞、最小字号与实际对比度；支持 **`--export-png`（2x）、独立 `--export-svg` 与 `--export-pdf`** |

**直接这样说即可触发 Diagsmith**：
```text
画一张暗色 2:1 等轴测爆炸图，拆解我们的五层 AI Agent 架构并导出 2x PNG
把 whiteboard.excalidraw 或 docs/arch.mmd 重绘成 16:9 幻灯片架构图，给我保真账本
审查一下 docs/flow.svg 有没有中文撑框、生命线遮挡或连线穿框问题，先别改原文件
```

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

---

## 3. Cutsmith — 零生图 API 素材寻源与 FFmpeg 剪辑

不接任何付费 AI 生图/生视频网关，也不装重型 Python 虚拟环境。Cutsmith 专注做好两件事：**找真实免费视频素材（+ 盘点本地素材）**，以及**用本机 FFmpeg 完成可复现、可检查的剪辑合成**。

### 工作流全景：免费素材寻源 → 多轨节奏编排 → 双层门禁

<p align="center">
  <img src="docs/images/cutsmith-pipeline-qa.png" alt="Cutsmith 工作台：5 大真实免费素材源、多轨时间轴含人声闪避波形、VC-01~12 与 VR-01~08 双层门禁" width="100%">
</p>

### 真实 FFmpeg 9.1 成片巡检输出：3×3 Contact Sheet（`VR-08`）

下面是本仓库用 `cutsmith/scripts/edit.mjs`（含 `Diagsmith` 导出信息图卡 + 动态视频轨 + 音频响度归一化）经本机 **FFmpeg 9.1** 真实渲染，并由 `cutsmith/scripts/verify.mjs` 自动生成的 3×3 巡检拼图（`image-card` 自动居中留白零裁切，网格 8px 深色分隔，0 error）：

<p align="center">
  <img src="docs/images/cutsmith-contact-sheet.png" alt="Cutsmith 真实 FFmpeg 9.1 渲染生成的 3x3 关键帧 Contact Sheet 巡检拼图" width="100%">
</p>

### 核心能力与门禁矩阵

| 能力模块 | 具体覆盖 |
|---|---|
| **契约硬护栏** | `.cutsmith/contract.json` 强制锁死 `allowGenerativeApi: false`（`VC-12` 校验），内置 8 套平台画幅（B站/YouTube 16:9、抖音/Shorts 9:16、小红书 3:4、1:1、21:9、4K）、5 套剪辑情绪节拍表、`-14 LUFS` 响度目标与 ≤ 4 种克制转场白名单 |
| **5 大免费源 + 缩略图挑片 + 参考片拆解** | 免 Key 即搜即下 **Archive.org / NASA / Wikimedia Commons**，免费 Key 解锁 **Pexels / Pixabay**，加 `--thumbs` 自动抽中帧缩略图供目视选片并落盘 `provenance.json`；`analyze.mjs` 支持参考片节奏拆解（`ref-brief`）、镜头切分（`scene-detect`）、静音定位（`silence-detect`）与音乐能量踩点（`beat-detect`） |
| **4 大真实素材剪辑模式 + 断点审批** | `montage`（主题找素材混剪）/ `clip-cut`（长视频/播客/录屏智能拆条与横竖屏重构图）/ `broll-polish`（已有口播/录屏一键 `--silence-cut` 切气口配 B-Roll 与人声降噪闪避）/ `review`（独立成片与 EDL 体检）；`checkpoint.mjs` 落盘断点续剪与强制人工审批门禁 |
| **剪辑前 EDL 门禁（`VC-01 ~ VC-12`）** | 渲染前拦住裁剪出点越界（杜绝尾帧冻帧）、文件缺失、总时长偏差超 ±15%、相邻同源同景别连撞、机械等长幻灯片感、静态卡占比过高、转场越界、版权溯源缺失、字幕重叠/超字数/超语速与误引生图源 |
| **专业 FFmpeg 合成与实测（`edit.mjs` + `VR-01 ~ VR-08`）** | 支持**真实 `xfade` 叠化/黑场转场**、**跨源统一调色**（`warm-film`/`cool-doc`/`bw-archive`）、**`afftdn` 人声降噪增强**、**一键 `--silence-cut` 自动切静音气口**、信息图 `decrease+pad` 零裁切、人声 `sidechaincompress` 闪避与 `loudnorm`；渲染后实测 `blackdetect`/`freezedetect`/`silencedetect`/`ebur128` 与 3×3 Contact Sheet |

**直接这样说即可触发 Cutsmith**：
```text
帮我找免费无版权雨夜城市实拍素材，按 16:9 纪实节奏剪一条 45 秒混剪短片，最后附上版权来源表
把这段 30 分钟本地播客录屏先探测一遍，拆出 3 条 9:16 竖屏高光短视频并烧录字幕
用 cutsmith 体检一下 renders/final.mp4 有没有黑帧、冻帧、长静音和响度超标，出 Contact Sheet
```

<details>
<summary>展开查看 Cutsmith CLI 速查（含本机 FFmpeg 安装提示）</summary>

```bash
# 如未安装 FFmpeg：Windows 执行 winget install Gyan.FFmpeg | macOS 执行 brew install ffmpeg
node cutsmith/scripts/contract.mjs init --dir <项目> --profile bilibili-16x9 --rhythm documentary
node cutsmith/scripts/search.mjs "rain city street night" --sources archive,nasa,wikimedia --out assets/raw --download
node cutsmith/scripts/probe.mjs assets/raw --json
node cutsmith/scripts/checks.mjs edl.json --contract .cutsmith/contract.json --strict
node cutsmith/scripts/edit.mjs edl.json --contract .cutsmith/contract.json --out renders/final.mp4 [--dry-run]
node cutsmith/scripts/verify.mjs renders/final.mp4 --edl edl.json --contract .cutsmith/contract.json --sheet tmp/sheet.png --strict
```

</details>

---

## 4. Wordsmith — 中英双语去 AI 味与事实零损校对

英文去 AI 味规则直接搬到中文常常水土不服，而纯靠提示词改写又最怕模型“顺手改错数字、改坏原话或动到代码块”。Wordsmith 把**中文与英文两套高频 AI 写作腔规则**做成确定性扫描器，并在改写后强制跑一遍**事实保真差分门禁**。

### 直观实测：双语 AI 味定位降噪 + `WD-01~05` 原话/数字/代码零损回执

<p align="center">
  <img src="docs/images/wordsmith-bilingual-diff.png" alt="Wordsmith 中英双语去 AI 味对照：从 aiScore 88/100 降至 0/100，并展示 WD-01~05 引语、数字、代码块、URL 与术语零损回执" width="100%">
</p>

### 中英双语检测与保真门禁一览

| 门禁 | 规则编号 | 抓什么 / 守什么 |
|---|---|---|
| **双语正文扫描**（`checks.mjs`，先用 `prose-mask.mjs` 屏蔽代码/URL/引语） | `WS-01` | 中/英文聊天机器人残渣（“好问题！”、“希望这对您有帮助”、“Great question!”） |
| | `WS-02 ~ WS-04` | 中文假转折（“不仅是…更是…”）、宏观时代大帽、段末强行升华、中文 AI 空词簇（`赋能`/`抓手`/`底层逻辑`/`范式转移`/`无缝衔接` 等，按密度判定）、三重「的」字欧化长定语与堆叠限定词 |
| | `WS-05 ~ WS-07` | 英文 Not-X-but-Y、staged openers、one-line closers、stock AI 词簇（`delve`/`tapestry`/`pivotal`/`robust` 等）、浅层 `, underscoring/highlighting...` 附庸从句 |
| | `WS-08 ~ WS-15` | 连续 `**加粗标签：**` 列表模板、标题装饰 Emoji、破折号过载、连续机械同开头句、自定义禁用词、**标题首句空洞复读（`WS-13`）**、**文档元叙述（`WS-14`）**、**中文句内夹半角标点（`WS-15`）**；支持 `--compare <原稿>` 输出 `aiScore` 降噪差值，英文全量 26 条与中文 16 条模式均配 **Keep 保留例外** 防止改干瘪 |
| **改写保真门禁**（`verify-diff.mjs`） | `WD-01 ~ WD-05` | 改写前后自动校验：**直接引语（`"..."`/`“...”`/`「...」`）逐字零损**、**数字/日期/百分比/版本零损**、**围栏代码块逐字符零损**、**链接 URL 零损**、**契约保护术语（`glossary`）零损** |

**直接这样说即可触发 Wordsmith**：
```text
帮我把这篇中英混排的技术博客去一下 AI 味，保留所有引用原话和基准测试数字，改完跑 verify-diff
只审查 docs/release-notes.md 的 AI 味热点和 aiScore，先不要改文件
这是我之前写的三段旧文，按我的口吻帮我改写下面这段产品发布稿
```

<details>
<summary>展开查看 Wordsmith CLI 速查</summary>

```bash
node wordsmith/scripts/contract.mjs registers
node wordsmith/scripts/contract.mjs init --dir <项目> --lang bilingual --register tech-doc
node wordsmith/scripts/checks.mjs draft.md --contract .wordsmith/contract.json --strict
node wordsmith/scripts/verify-diff.mjs draft.md edited.md --contract .wordsmith/contract.json --strict
```

</details>

---

## 四技能串联实战：从零交付一次技术发布

假设你要发布一个新产品或写一份重磅技术 RFC，四套技能在同一项目里这样接力：

1. **定产品视觉（`Vismith`）**：生成落地页或控制台，沉淀 `.vismith/contract.json`（通过 `CHK-01~15` 与 `V-01~12` 零报错）。
2. **画同品牌架构图（`Diagsmith`）**：执行 `contract.mjs inherit --vismith .vismith/contract.json`，直接继承产品色板画系统架构图与时序图，经 `DG-01~14` + `DV-01~08` 实测零撑框后导出高清 PNG。
3. **剪一条真实素材发布短片（`Cutsmith`）**：搜集免版权实拍 B-Roll + 本地产品录屏，把上一步 `Diagsmith` 导出的架构图作为 `image-card` 切入时间轴，过 `VC-01~12` 与 FFmpeg `VR-01~08` 后交付成片与版权溯源表。
4. **打磨发布文档与字幕（`Wordsmith`）**：对 README、发布博客与视频字幕脚本跑 `checks.mjs` 去 AI 味，并用 `verify-diff.mjs` 锁死数据、原话与命令代码块零出错。

---

## 安装、开发与许可

### 安装方式

```bash
# 方式 1：通过 skills CLI 一键安装全部四套技能
npx skills add icetomoyo/Design-Skills --agent claude-code -y
npx skills add icetomoyo/Design-Skills --agent universal -y -g

# 方式 2：手动复制到宿主的 skills 目录（四目录彼此独立，可按需只拷其中任意一个）
# vismith/   diagsmith/   cutsmith/   wordsmith/  ->  ~/.agents/skills/ 或 ~/.claude/skills/
```

### 仓库布局与自动化验证

```bash
npm test          # 全量 155 个自动化测试（vismith + diagsmith + cutsmith + wordsmith，含真实 Chrome CDP 与 FFmpeg 实测）
npm run budget    # 校验全部 4 套技能 89 个面向模型文件的字节预算
```

- 产品需求与技术设计：[docs/PRD.md](docs/PRD.md) · [docs/HLD.md](docs/HLD.md) · [docs/FEATURE_LIST.md](docs/FEATURE_LIST.md)
- 上游 Clean-Room 调研笔记：[docs/research/](docs/research/)（涵盖 `ui-ux-pro-max`、`impeccable`、`unslop`、`hallmark`、`diagram-design`、`OpenMontage`、`humanizer`）
- 评测方案与结果：[eval/README.md](eval/README.md)

### 许可与致谢

源码公开，但不是开源软件。本仓库采用 [KodaX-AI Fair Core License (KAI-FCL) 1.1](LICENSE)：个人学习、非商业使用免费，商业或组织内使用需要 KodaX-AI 书面授权；此前随 Apache-2.0 文本分发的副本仍按 Apache-2.0 使用。

- `vismith` 知识库中改写条目按各自原许可登记于 [vismith/assets/knowledge/SOURCES.md](vismith/assets/knowledge/SOURCES.md)（原文见 [NOTICE](NOTICE)）：[unslop](https://github.com/heydamir/unslop)（CC BY 4.0）、[ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)（MIT）、[hallmark](https://github.com/Nutlope/hallmark)（MIT）。
- 机制研究致谢（仅学习架构与思路，均为 Clean-Room 独立重写，未复制任何上游代码或文案，详见 [docs/research/](docs/research/)）：[impeccable](https://github.com/pbakaus/impeccable)（Apache-2.0）、[diagram-design](https://github.com/cathrynlavery/diagram-design)（MIT）、[OpenMontage](https://github.com/OpenMontageInc/OpenMontage)（GNU AGPLv3）、[humanizer](https://github.com/blader/humanizer)（MIT）。
