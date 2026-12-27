# Design-Skills

[English](./README.en.md) | **简体中文**

面向 Coding Agent 的**契约驱动、可确定性自检、零 npm 依赖（Node ≥ 18）**创作与设计技能套件。  
让 Agent 做前端 UI、画技术图表、剪真实素材视频与改中英双语文风时，全部做到**有据可依、有错可查、有记忆可续**。

适用于 Claude Code、Codex、Cursor、KodaX 等兼容 Agent Skills 规范的宿主。

```bash
# 安装全套件（含 vismith / diagsmith / cutsmith / wordsmith）
npx skills add icetomoyo/Design-Skills --agent claude-code -y

# 全局安装（KodaX / Universal Agent Skills 目录）
npx skills add icetomoyo/Design-Skills --agent universal -y -g
```

<p align="center">
  <img src="docs/images/suite-architecture.png" alt="Design-Skills 四技能架构：Vismith、Diagsmith、Cutsmith、Wordsmith 共享契约、静态门禁、实测门禁与跨会话记忆" width="100%">
</p>

*上图由本仓库 [Diagsmith](diagsmith/SKILL.md) 亲自绘制，并通过 `DG-01~14` 静态/几何检查与 Chrome CDP `DV-01~08` 渲染门禁（0 error / 0 warning）导出（源文件：[suite-architecture.html](docs/images/suite-architecture.html)）。*

---

## 套件总览：四套独立技能，同一套工程纪律

每个技能目录均可单独安装运行，零 npm 依赖，并共享同一条四步闭环：**机器可读契约 → 静态确定性门禁（支持 SARIF）→ 渲染/运行/差分实测门禁 → 跨会话项目记忆**。

| 技能 | 解决什么问题 | 机器契约 | 静态门禁 | 实测 / 视觉门禁 | 入口 |
|---|---|---|---|---|---|
| **Vismith** | 真实前端代码库 UI 生成、精修、重设计与审查 | `.vismith/contract.json`<br>（30 色板 × 12 材质 × 12 字体） | `CHK-01 ~ CHK-15`<br>对比度 / Token / 间距 / 语义 / 焦点 / 悬停抖动 | Chrome CDP `V-01 ~ V-12`<br>+ 六维看图巡检 | [vismith/SKILL.md](vismith/SKILL.md) |
| **Diagsmith** | 编辑级自包含 HTML+SVG 图表设计、重绘与审查 | `.diagsmith/contract.json`<br>（**可一键继承 `.vismith/contract.json`**） | `DG-01 ~ DG-14`<br>正交连线 / 穿框 / 遮罩 / CJK 字宽 / 对比度 | Chrome CDP `DV-01 ~ DV-08`<br>真实 `getBBox()` 撑框与碰撞 + PNG/SVG 导出 | [diagsmith/SKILL.md](diagsmith/SKILL.md) |
| **Cutsmith** | **零生图 API** 的免费真实素材寻源与 FFmpeg 视频剪辑 | `.cutsmith/contract.json`<br>（硬禁生图 API、锁定画幅/节拍/响度/转场） | `VC-01 ~ VC-12`<br>裁剪越界 / 时长 / 版权溯源 / 防幻灯片 / 字幕 | FFmpeg `VR-01 ~ VR-08`<br>黑帧 / 冻帧 / 静音 / LUFS + Contact Sheet | [cutsmith/SKILL.md](cutsmith/SKILL.md) |
| **Wordsmith** | **中文 + 英文**双语去 AI 味、文风匹配与文本体检 | `.wordsmith/contract.json`<br>（5 语域 + 术语保护表 + 自定义词库） | `WS-01 ~ WS-12`<br>屏蔽代码与引语，输出 0–100 `aiScore` | Diff `WD-01 ~ WD-05`<br>引语 / 数字 / 代码块 / URL / 术语零损 | [wordsmith/SKILL.md](wordsmith/SKILL.md) |

### 跨技能协同闭环

四套技能各自独立，但在同一项目里天然接力：
1. **品牌视觉一键同步**：先用 `Vismith` 建好项目前端契约 `.vismith/contract.json`，再用 `Diagsmith` 执行 `contract.mjs inherit` 自动继承色板、字体并完成 WCAG 对比度微调，文档架构图与产品界面视觉一致。
2. **矢量信息卡无缝进片**：`Diagsmith` 导出的高清 PNG 架构图 / 章节卡可直接作为 `kind: "image-card"` 写入 `Cutsmith` 的 `edl.json` 时间轴，无需调用任何 AI 生图 API。
3. **文案与字幕去 AI 味**：`Wordsmith` 负责打磨页面文案、文档说明与视频旁白/字幕，并用 `verify-diff.mjs` 锁死数据、日期、原话与代码块零误差。

---

## 1. Vismith — 真实前端代码库 UI 设计与自检（v0.5）

Agent 写前端时往往凭感觉发挥：每次重发明配色、对比度全靠肉眼、上次定下的规矩下回就忘。Vismith 把前端设计变成项目里**可读、可查、可延续**的工程契约与三层质量门禁。

### 同极性实测对照：无设计技能 vs 启用 Vismith（浅色 & 深色双组）

为避免「浅色比深色」的主观偏差，以下两组对照均在**同一模型、同一句话提示词、相同明暗极性、屏蔽其他本地技能**的独立会话中生成，并由 `capture.mjs` 以固定 `1280×800` 渲染。

| 场景与提示词 | 无设计技能（Baseline） | 启用 Vismith v0.3 |
|---|---|---|
| **浅色官网**<br>云成本与账单分析平台首页（单文件离线可交互） | <img src="docs/images/ab-light-baseline-1280.png" alt="无设计技能浅色首页：居中模板、半截蓝字、假浏览器壳、10 个对比度报错" width="100%"><br>居中套模板 + 假 macOS 壳；**10 个渲染对比度 error**、2 处标题跳级、155 处硬编码色 | <img src="docs/images/ab-light-vismith-1280.png" alt="Vismith 浅色云账单归因官网：5:7 非对称布局、首屏完整交互式云账单对账单" width="100%"><br>微染冷蓝账纸 + 5:7 非对称首屏 + 交互式账单归因对账单；**`V-01~V-05` 0 error / 0 warning** |
| **深色后台**<br>API 网关与调用监控概览仪表盘（单文件离线可交互） | <img src="docs/images/ab-dark-baseline-1280.png" alt="无设计技能深色仪表盘：深蓝底青色霓虹、彩虹徽章、卡片套卡片、10 个对比度报错" width="100%"><br>深蓝青色霓虹 + 卡片套卡片；缺焦点环、143 处硬编码色、**10 个渲染对比度 error** | <img src="docs/images/ab-dark-vismith-1280.png" alt="Vismith 深色 API 网关控制台：四阶石墨明度表面、极淡边线、三段耗时轨" width="100%"><br>四阶石墨明度分层 + 无框竖线指标带 + 联动三段耗时轨；**`V-01~V-05` 0 error / 0 warning** |

<details>
<summary>展开看 390×844 移动端对照与 E4/E5 四臂盲评证据</summary>

| 无设计技能（390×844） | 启用 Vismith v0.3（390×844） |
|---|---|
| <img src="docs/images/ab-dark-baseline-390.png" alt="无设计技能移动端挤成两列、徽章折行" width="280"> | <img src="docs/images/ab-dark-vismith-390.png" alt="Vismith 移动端单列清爽排布、零溢出" width="280"> |

两轮四臂盲评（A 无技能 / B ui-ux-pro-max / C impeccable / D Vismith）：

| 评测 | 任务 | A | B | C | D（Vismith） |
|---|---|---|---|---|---|
| [E4](eval/results/E4-2026-11-22.md) | 完备任务书 × 4 场景 | 19.75 | 20.50 | 20.88 | **21.75**（确定性检查唯一 0/0） |
| [E5](eval/results/E5-2026-11-23.md) | 一句话提示 × 2 题 × 2 种子 | 18.50 | 20.13 | **23.75** | 22.88 |

<img src="docs/images/v03-markov-chain.png" alt="Vismith 重跑 E5 马尔可夫链讲解页" width="49%">&nbsp;<img src="docs/images/v03-circle-of-fifths.png" alt="Vismith 重跑 E5 五度圈讲解页" width="49%">

*说明（ADR-9）：以上为小样本对照与作者组织盲评，用作方向性视觉与门禁证据而非统计显著性结论。*

</details>

### 12 套正交表面材质语法（Surface Grammars）

同一套交互页面（[「声景专注台」](eval/style-lab/index.html)）仅切换表面材质语法时的 `1280×800` 实测效果（100% 离线零外链，全部 12 套 `capture.mjs` `V-01~V-11` **0 error / 0 warning**）：

| `clean-layered`（默认极简分层） | `neumorphism`（新拟态 Soft UI 2.0） | `glassmorphism`（液态毛玻璃） |
|---|---|---|
| <img src="docs/images/surfaces/clean-layered.png" alt="clean-layered 现代极简分层" width="100%"> | <img src="docs/images/surfaces/neumorphism.png" alt="neumorphism 新拟态 Soft UI 2.0" width="100%"> | <img src="docs/images/surfaces/glassmorphism.png" alt="glassmorphism 液态毛玻璃" width="100%"> |
| **`neobrutalism`（新粗野主义）** | **`tactile-hardware`（精密工业硬件）** | **`crt-synth`（磷光示波器机架）** |
| <img src="docs/images/surfaces/neobrutalism.png" alt="neobrutalism 新粗野主义" width="100%"> | <img src="docs/images/surfaces/tactile-hardware.png" alt="tactile-hardware 精密工业硬件" width="100%"> | <img src="docs/images/surfaces/crt-synth.png" alt="crt-synth 磷光示波器机架" width="100%"> |

<details>
<summary>展开查看其余 6 套表面材质语法（Claymorphism / Paper Cut / Candy Arcade / Risograph / Retro OS / E-Ink）</summary>

| `claymorphism` | `paper-cut` | `candy-arcade` |
|---|---|---|
| <img src="docs/images/surfaces/claymorphism.png" alt="claymorphism" width="100%"> | <img src="docs/images/surfaces/paper-cut.png" alt="paper-cut" width="100%"> | <img src="docs/images/surfaces/candy-arcade.png" alt="candy-arcade" width="100%"> |
| **`risograph-bauhaus`** | **`retro-os`** | **`e-ink-paper`** |
| <img src="docs/images/surfaces/risograph-bauhaus.png" alt="risograph-bauhaus" width="100%"> | <img src="docs/images/surfaces/retro-os.png" alt="retro-os" width="100%"> | <img src="docs/images/surfaces/e-ink-paper.png" alt="e-ink-paper" width="100%"> |

</details>

<details>
<summary>展开查看 Vismith 完整检查规则（CHK-01~15 / V-01~12）与 CLI 速查</summary>

- **静态规则（`checks.mjs`）**：`CHK-01` WCAG 对比度与表面交叉校验、`CHK-02` 硬编码色、`CHK-03` 4px 间距基线、`CHK-04` 字号刻度、`CHK-05` 可见焦点环、`CHK-06` HTML 语义、`CHK-07` 固定宽溢出、`CHK-08` `prefers-reduced-motion`、`CHK-09` 标题跳级、`CHK-10` `<html lang>`、`CHK-11` 默认长相防撞、`CHK-12` DOM ID/Class 错配、`CHK-13` 视觉工艺反模式、`CHK-14` 配色克制与表面感知、`CHK-15` 静态悬停/聚焦布局抖动。
- **渲染门禁（`capture.mjs`）**：`V-01~V-12`（含多色标渐变/SVG 文本对比度、APCA 暗面可读性、首屏腰斩、`V-10` 真 CDP `Tab` 焦点、`V-11` 移动端热区与折行、`V-12` 真悬停布局位移实测）。
- **设计令牌编译**：`export-css`（`css`/`tailwind-v4`/`tailwind-v3`）、`export-tokens`（W3C DTCG JSON）与 `DESIGN.md` 无损往返。

```bash
node vismith/scripts/contract.mjs init --dir <项目> --palette warm-studio --surface clean-layered
node vismith/scripts/checks.mjs src/ --contract .vismith/contract.json --format sarif
node vismith/scripts/capture.mjs index.html --viewports 1280x800,390x844 --slices
```

</details>

---

## 2. Diagsmith — 编辑级图表设计与几何/渲染审查

借鉴编辑级图表设计哲学（去阴影、1px 细线、4px 网格、≤ 2 焦点色、目标密度 4/10、6 条硬性正交连线规则），并注入 Vismith 同款契约、独立审查模式与零依赖 Chrome CDP 实测能力。

- **五模式全生命周期**：`generate`（从零画图）/ `refine`（最小 diff 精修）/ `redraw`（Mermaid / `.drawio` 拓扑抽取重绘 + 保真账本）/ **`review`（审查任意既有 SVG/HTML/Mermaid 图表并落盘评分报告）**/ `contract`。
- **天然打通 Vismith**：项目里已有 `.vismith/contract.json` 时，一行 `contract.mjs inherit` 自动把前端色板/字体映射为图表语义角色并校准 WCAG AA 对比度；也自带 12 套预校准编辑级色板（8 浅 + 4 深）与 7 种画幅字号预设（`doc-inline` / `slide-16x9` / `social-og` / `print-a4` 等）。
- **语义模式先于视觉图型**：覆盖 8 种行为语义模式与 18 种核心高频图型（架构、架构 Delta、数据流、部署、分层、嵌套、树、ER、依赖、流程、时序、状态机、泳道、时间线、甘特、四象限、桑基、对比条形图）。
- **双层确定性门禁（专为中文架构图解决撑框痛点）**：
  - **静态与几何检查（`checks.mjs`，`DG-01 ~ DG-14`）**：精确到像素的修复坐标建议，覆盖无障碍 `<title>/<desc>`、离线安全、viewBox 越界、节点重叠、正交连线（零斜线）、连线穿框、端口贴角/拥挤/并行重合、标签遮罩绘制顺序、**CJK 中英混排字宽预算**、零阴影反 Slop、焦点色上限与 WCAG 对比度。
  - **真实浏览器 DOM 门禁（`render.mjs`，`DV-01 ~ DV-08`）**：零 Playwright，直接通过本机 Chrome/Edge CDP 调真实 `getBBox()` 抓**真实字体渲染后的文字溢出与标签碰撞**，支持 `--export-png`（默认 2x 仅裁切 `<svg>`）与 `--export-svg`（离线内联 CSS 变量，直接拖入 Figma）。

<details>
<summary>Diagsmith 常用命令速查</summary>

```bash
node diagsmith/scripts/contract.mjs inherit --vismith .vismith/contract.json --dir <项目>
node diagsmith/scripts/extract.mjs docs/arch.mmd --json              # 支持 .mmd / Markdown 代码块 / .drawio（含压缩 XML）
node diagsmith/scripts/checks.mjs diagram.html --strict              # DG-01 ~ DG-14（支持 --format sarif）
node diagsmith/scripts/render.mjs diagram.html --export-png out.png --export-svg out.svg --strict
```

</details>

---

## 3. Cutsmith — 真实素材寻源与 FFmpeg 视频剪辑（零生图 API）

彻底抛弃付费生图/生视频 API 与重型 Python 虚拟环境，专注**「真实免费素材寻源 + 本地素材剪辑 + 双层确定性视频质检」**，全部基于零依赖 Node ESM + 本机 `ffmpeg`/`ffprobe`。

- **契约硬护栏**：`.cutsmith/contract.json` 强制锁死 `allowGenerativeApi: false`，统一画幅（内置 B站 / YouTube 16:9、抖音 / Shorts 9:16、小红书 3:4、1:1、21:9、4K 等 8 套预设）、5 种剪辑情绪节拍表、响度目标（`-14 LUFS`）、字幕字数上限与克制转场白名单（≤ 4 种）。
- **5 大免费真实素材源 + 版权溯源**：零 Key 即搜即下 **Archive.org / NASA / Wikimedia Commons**，配置免费开发者 Key 即解锁 **Pexels / Pixabay**，自动登记 `provenance.json`（来源、原 URL、许可协议）；用户本地素材必须先经 `probe.mjs` 实测分辨率/帧率/时长/音轨，严禁凭文件名瞎猜。
- **4 大真实素材剪辑模式**：`montage`（主题找素材混剪）/ `clip-cut`（长视频/播客/录屏智能拆条与重构图）/ `broll-polish`（口播/录屏精剪配 B-Roll 与人声闪避）/ `review`（独立成片与 EDL 体检）。
- **剪辑前 EDL 门禁 + 渲染后 FFmpeg 实测**：
  - `checks.mjs`（`VC-01 ~ VC-12`）：在耗费编码时间前拦住裁剪越界防冻帧、缺失文件、时长偏差、相邻连撞、幻灯片机械等长、转场超标、字幕重叠/超字数、误引生图 API 与版权缺失。
  - `edit.mjs`：确定性生成 FFmpeg `filter_complex`（保比例 `scale+crop`、速度、克制转场、`diagsmith` PNG 信息卡循环入轨、人声 `sidechaincompress` 自动闪避、`loudnorm` 与 SRT 烧录），支持 `--dry-run` 预审命令。
  - `verify.mjs`（`VR-01 ~ VR-08`）：成片实测容器/画幅/时长、`blackdetect` 异常黑帧、`freezedetect` 冻帧、`silencedetect` 长静音、`ebur128` 响度/削波，并生成 3×3 关键帧 Contact Sheet 供视觉巡检。无 FFmpeg 时自动优雅降级。

<details>
<summary>Cutsmith 常用命令速查</summary>

```bash
node cutsmith/scripts/contract.mjs init --dir <项目> --profile bilibili-16x9 --rhythm documentary
node cutsmith/scripts/search.mjs "rain city night street" --sources archive,nasa,wikimedia --out assets/raw --download
node cutsmith/scripts/probe.mjs assets/raw --json
node cutsmith/scripts/checks.mjs edl.json --contract .cutsmith/contract.json --strict
node cutsmith/scripts/edit.mjs edl.json --contract .cutsmith/contract.json --out renders/final.mp4 [--dry-run]
node cutsmith/scripts/verify.mjs renders/final.mp4 --edl edl.json --contract .cutsmith/contract.json --sheet tmp/sheet.png --strict
```

</details>

---

## 4. Wordsmith — 中文 + 英文双语去 AI 味与事实零损校对

针对中文与英文两套截然不同的 AI 写作腔分别建规，让技术文档、专栏、推文和工作汇报读起来像真人写的——同时用程序证明改写过程**没有悄悄篡改任何数据、引语或代码**。

| 语言 | 典型 AI 味改前 | Wordsmith 改后 |
|---|---|---|
| **中文** | “在当今这个快速变化的时代，这套工具不仅仅是一个构建脚本，更是重塑研发体验的范式转移，深度赋能团队并显著提升效率。这正是工程纪律的真正意义。” | 这套工具把单次构建从 8 分钟压到 90 秒，省下了大量等待时间。 |
| **English** | "Additionally, this pivotal, robust solution is not just a faster exporter—it's a transformative upgrade, underscoring strong execution. That is the real win." | Exporting a 2 GB file now takes 11 minutes, down from 14. |

- **双语确定性扫描器（`checks.mjs`，`WS-01 ~ WS-12`）**：扫描前先由 `prose-mask.mjs` 精确屏蔽围栏代码块、行内代码、YAML frontmatter、URL 与中英文直接引语（`"..."` / `“...”` / `「...」`），绝不误伤代码和原话；支持按词簇密度判定（孤例不误杀），输出量化 `aiScore`（0–100）、句长方差与 SARIF。
- **改写保真硬门禁（`verify-diff.mjs`，`WD-01 ~ WD-05`）**：比对原稿与改写稿，自动核验**全部直接引语、数字/百分比/日期/版本号、代码块、链接 URL 与契约保护术语（`glossary`）100% 完好无损**。

<details>
<summary>Wordsmith 常用命令速查</summary>

```bash
node wordsmith/scripts/contract.mjs init --dir <项目> --lang bilingual --register tech-doc
node wordsmith/scripts/checks.mjs draft.md --contract .wordsmith/contract.json --strict
node wordsmith/scripts/verify-diff.mjs draft.md edited.md --contract .wordsmith/contract.json --strict
```

</details>

---

## 开发与测试

仓库布局：四套自包含技能位于根目录 `vismith/`、`diagsmith/`、`cutsmith/`、`wordsmith/`，测试在 `tests/`，产品与调研文档在 `docs/`，评测在 `eval/`。

```bash
npm test          # 全量 151 个自动化测试（vismith + diagsmith + cutsmith + wordsmith，含真实 Chrome CDP 与 FFmpeg 实测）
npm run budget    # 校验全部 4 套技能 89 个面向模型文件的字节预算
```

- 产品需求与技术设计（Vismith）：[docs/PRD.md](docs/PRD.md) · [docs/HLD.md](docs/HLD.md) · [docs/FEATURE_LIST.md](docs/FEATURE_LIST.md)
- 上游机制调研笔记：[docs/research/](docs/research/)（含 `ui-ux-pro-max`、`impeccable`、`unslop`、`hallmark`、`diagram-design`、`OpenMontage`、`humanizer`）
- 评测方案与结果：[eval/README.md](eval/README.md)

## 许可与致谢

源码公开，但不是开源软件。本仓库采用 [KodaX-AI Fair Core License (KAI-FCL) 1.1](LICENSE)：个人学习、非商业使用免费，商业或组织内使用需要 KodaX-AI 书面授权；此前随 Apache-2.0 文本分发的副本仍按 Apache-2.0 使用。

- `vismith` 知识库中改写条目按各自原许可登记于 [vismith/assets/knowledge/SOURCES.md](vismith/assets/knowledge/SOURCES.md)（原文见 [NOTICE](NOTICE)）：[unslop](https://github.com/heydamir/unslop)（CC BY 4.0）、[ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)（MIT）、[hallmark](https://github.com/Nutlope/hallmark)（MIT）。
- 机制研究致谢（仅学习架构与思路，均为 Clean-Room 独立重写，未复制任何上游代码或文案，详见 [docs/research/](docs/research/)）：[impeccable](https://github.com/pbakaus/impeccable)（Apache-2.0）、[diagram-design](https://github.com/cathrynlavery/diagram-design)（MIT）、[OpenMontage](https://github.com/OpenMontageInc/OpenMontage)（GNU AGPLv3）、[humanizer](https://github.com/blader/humanizer)（MIT）。
