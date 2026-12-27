---
name: cutsmith
description: 真实素材寻源与 FFmpeg 视频剪辑自检技能（零生图/生视频 API）。维护机器可读 Video Contract（.cutsmith/contract.json），支持免费多源素材检索（Archive.org / NASA / Wikimedia 免 Key，Pexels / Pixabay 免费 Key）与本地素材 ffprobe 建档，按 Montage / Clip-Cut / B-Roll Polish / Review 模式编排 EDL 时间轴、静音精剪、混音闪避与字幕烧录，执行 12 条剪辑前 EDL 静态门禁（VC-01~VC-12）与 8 条渲染后 FFmpeg 实测门禁（VR-01~VR-08，含黑帧/冻帧/响度/Contact Sheet 巡检）。适用于素材混剪、长视频拆条、口播录屏精剪配 B-Roll 与成片体检；不调用任何 AI 生图或生视频 API。
---

# Cutsmith — Real-Footage Sourcing, Editing & Self-Verifying Video Skill

## 何时使用
- 根据主题搜索免 Key / 免费开源视频素材（或盘点用户本地素材），剪辑混剪/纪实短片
- 将本地长视频（播客、访谈、录屏、会议）精准拆条、切除长静音气口并重构横竖屏画幅
- 为已有口播或产品录屏精剪节奏、搜配免费 B-Roll 镜头、混入 BGM（人声闪避）与字幕
- 对任意已有视频成片或 EDL 剪辑工程做确定性技术体检与 Contact Sheet 视觉巡检

## 何时不用
- 需要调用 AI 图像/视频生成 API 生成虚构画面（本技能严守「纯真实素材 + 剪辑 + 可选矢量信息图卡」路线）
- 仅画单张静态架构/流程图 → 用 `diagsmith`（其导出的 PNG 可无缝切入本技能时间轴）

## 主流程（先过第 0 步，再按五步顺序）

0. **Runtime**：检查 `node -v`（≥ 18）与 `ffmpeg -version` / `ffprobe -version`。Node ≥ 18 但无 FFmpeg 时，仍可完整执行契约建立、在线素材检索、EDL 编排、`checks.mjs (VC-01~VC-12)` 与 `edit.mjs --dry-run` 命令规划，同时向用户提示安装 FFmpeg（`winget install Gyan.FFmpeg` / `brew install ffmpeg`）并在交付中声明未执行渲染与实测。完成判据：已明确当前能力边界（全量模式 / 无 FFmpeg 规划模式）。
1. **Route & Inspect**：判定模式（`montage` / `clip-cut` / `broll-polish` / `review`）× 平台画幅预设 × 剪辑节拍基调（见 `references/routing.md`）。若用户提供了本地素材，**先跑 `node scripts/probe.mjs <目录或文件> --json`** 实测分辨率、帧率、时长与音轨，绝不凭文件名臆测内容。输出路由行 `[cutsmith] mode=<m> profile=<p> rhythm=<r>`。完成判据：模式、平台预设与本地素材实测清单已落定。
2. **Contract**：读取 `.cutsmith/contract.json`；不存在则运行 `node scripts/contract.mjs init --dir <项目> --profile <id> --rhythm <r>` 锁定画幅、帧率、响度目标（默认 `-14 LUFS`）、字幕字数上限与克制转场白名单（≤ 4 种）。完成判据：契约通过 `contract.mjs validate`。
3. **Source & Plan（审批门禁）**：
   - 寻源：按 `references/sourcing.md` 盘点本地素材，或运行 `node scripts/search.mjs "<英文/多语关键词>" --sources archive,nasa,wikimedia,pexels,pixabay --out <目录> [--download]` 拉取真实免费素材并记录完整版权溯源（`provenance.json`）；
   - 编排：按 `references/editing.md` 撰写 `edl.json`（含每个镜头 `inSec/outSec` 最佳子片段、景别、剪辑理由、音乐与字幕），**在正式渲染前把分镜表 + 素材来源清单提交用户确认**。
   完成判据：`edl.json` 与 `provenance.json` 已落盘且获用户批准（无人值守时声明假设后继续）。
4. **Pre-Check → Render → Post-Verify**：
   - 剪辑前静态门禁：`node scripts/checks.mjs edl.json --contract .cutsmith/contract.json --strict`（`VC-01~VC-12`），修到 0 error 才准渲染；
   - 渲染合成：`node scripts/edit.mjs edl.json --contract .cutsmith/contract.json --out renders/final.mp4 [--dry-run]`；
   - 渲染后实测门禁：`node scripts/verify.mjs renders/final.mp4 --edl edl.json --contract .cutsmith/contract.json --sheet <临时目录>/sheet.png --strict`（`VR-01~VR-08`），并打开 Contact Sheet 按 `references/review.md` 逐格看图巡检（`0 error ≠ ship`）。
   完成判据：EDL 门禁与成片实测均通过，无黑帧/冻帧/音画断层。
5. **Remember**：按 `references/memory.md` 将关键剪辑取舍、素材换源与审查报告写入 `.cutsmith/`。完成判据：记忆与版权溯源归档完毕。

## 脚本速查（均在 `cutsmith/` 目录内，零依赖 Node ESM）
- `node scripts/contract.mjs profiles [--json]` / `rhythms [--json]` / `init --dir <项目> --profile bilibili-16x9 --rhythm documentary` / `validate .cutsmith/contract.json`
- `node scripts/probe.mjs <file-or-dir> [--sheet <out.png>] [--json]`
- `node scripts/analyze.mjs scene-detect|silence-detect|beat-detect|ref-brief <media> [--json]`
- `node scripts/search.mjs "<query>" [--sources archive,nasa,wikimedia,pexels,pixabay] [--limit 6] [--out <dir>] [--download --thumbs] [--json]`
- `node scripts/checkpoint.mjs save|approve|status --dir <项目> [--stage brief|source|edl|render|verify]`
- `node scripts/checks.mjs <edl.json> [--contract .cutsmith/contract.json] [--json|--format sarif] [--strict]`
- `node scripts/edit.mjs <edl.json> --out <final.mp4> [--contract .cutsmith/contract.json] [--dry-run]` / `edit.mjs --silence-cut <in.mp4> --out <tight.mp4>`
- `node scripts/verify.mjs <final.mp4> [--edl <edl.json>] [--contract .cutsmith/contract.json] [--sheet <tmp.png>] [--json] [--strict]`

## 铁律
1. **零生图/生视频 API**：所有视频镜头仅来自用户本地素材、免 Key 公共档案、免费图库或 `diagsmith` 导出的矢量信息卡。
2. **先探后剪**：任何本地文件未跑 `probe.mjs` 前禁止写入 EDL；`outSec` 严禁超出真实素材时长（杜绝尾帧冻结）。
3. **反幻灯片与克制转场**：相邻镜头避免同源且同景别；整片转场词表 ≤ 4 种（默认硬切 `cut` + 少量 `dissolve`/`fade_black`），拒绝花哨百叶窗与故障特效。
4. **版权溯源必落盘**：每个外部下载素材必须带 `source`、`url`、`license` 写入 `provenance.json`。
5. **降级诚实**：无 FFmpeg 时不伪造渲染成功，明确交付已校验的 `edl.json`、`provenance.json` 与 `--dry-run` 可执行 FFmpeg 脚本并给出安装指引。

详细协议：`references/routing.md`、`contract.md`、`sourcing.md`、`editing.md`、`review.md`、`memory.md`。
