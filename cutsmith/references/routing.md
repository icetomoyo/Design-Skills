# Routing — 4 大真实素材剪辑模式与降级协议

## 1. 模式判定表

| 模式 | 触发线索 | 核心工作流 |
|---|---|---|
| `montage` | 按主题找素材做混剪、纪实短片、氛围片、知识短片 | 定节拍表 → 多源免费素材寻源 → 挑片入 EDL → 混音/字幕/标题卡 → 渲染与自检 |
| `clip-cut` | 把长视频/播客/访谈/会议/直播拆成多条短视频 | `probe.mjs` 实测长片 → 切分自包含高光段 → 静音精剪 → 竖屏/横屏重构图 → 字幕与质检 |
| `broll-polish` | 已有口播/产品录屏，要精剪气口、加 B-Roll 和字幕 | `probe.mjs` 实测主轨 → 切除长静音 → 按语义节点搜配免费 B-Roll 切入 → 响度规范与人声闪避 |
| `review` | 检查现成视频文件或 EDL 剪辑方案的质量问题 | EDL 跑 `checks.mjs (VC-01~VC-12)`；成片跑 `verify.mjs (VR-01~VR-08)` + Contact Sheet 巡检，出报告不改原片 |

## 2. 强制审批门禁

在以下两个节点暂停并向用户确认（除非用户明确授权全自动运行）：
1. **分镜与素材方案审批**：列出选中的素材来源、版权许可、总时长估算与音乐方案（本地音乐库 / 免费素材 / 无音乐），确认后再开始批量下载或渲染。
2. **重大变更审批**：若素材缺失需要大幅缩减时长（>20%）、更换音乐方案或切换画幅比例，先汇报选项与推荐方案，禁止静默降级。

## 3. 无 FFmpeg 优雅降级协议

当 `ffmpeg` / `ffprobe` 不在 PATH 时：
- 完整支持：`contract.mjs`、`search.mjs`（纯 Node `fetch` 搜集与下载素材 + 版权溯源）、撰写 `edl.json`、`checks.mjs (VC-01~VC-12)`、`edit.mjs --dry-run`（输出完整可复现 FFmpeg 命令行）。
- 无法执行：`probe.mjs` 实测、`edit.mjs` 编码渲染、`verify.mjs` 黑帧/冻帧/响度实测与 Contact Sheet 抽帧。
- 交付时必须附上平台安装指令（Windows：`winget install Gyan.FFmpeg`；macOS：`brew install ffmpeg`；Linux：`sudo apt install ffmpeg`），并逐项声明未运行的实测门禁。
