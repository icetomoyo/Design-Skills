# Review — EDL 静态门禁与成片实测巡检

## 1. 剪辑前静态门禁（`checks.mjs`，VC-01 ~ VC-12）

渲染前必须跑通 `node scripts/checks.mjs edl.json --contract .cutsmith/contract.json --strict`：
- `VC-01` **Schema 完整**：必填字段、镜头列表非空、剪辑理由非空。
- `VC-02` **裁剪越界（certain）**：`outSec <= inSec`，或 `outSec > clipDurationSec`（必导致冻帧/报错）。
- `VC-03` **素材缺失（certain）**：EDL 引用的 `src` / `audio.music` / `audio.voiceover` 文件不存在。
- `VC-04` **总时长偏差**：时间轴累计时长偏离 `targetDurationSec` 超过 ±15%（error）或 ±10%（warning）。
- `VC-05` **素材重复与连撞**：相邻镜头使用同一素材或同一 `shotSize` + 同一来源（heuristic）。
- `VC-06` **节奏单调 / 幻灯片风险**：镜头停留时长标准差过小（机械等长）或 `image-card` 时长占比 > 35%。
- `VC-07` **节拍范围越界**：单镜停留超出所选 `rhythm` 的 `minHoldSec ~ maxHoldSec`（允许 ±25% 弹性）。
- `VC-08` **转场词表超标**：使用了契约白名单以外的转场，或整片去重转场种类 > 4。
- `VC-09` **版权溯源缺失**：外部素材缺少 `provenance.source` / `url` / `license`。
- `VC-10` **字幕时间轴异常**：字幕起止倒挂、重叠、超出成片总时长。
- `VC-11` **字幕可读性**：单行超字数上限或阅读速度超过 `maxCps`。
- `VC-12` **禁止生成式源**：发现误引用 AI 生图/生视频 API 标记，直接阻断。

## 2. 渲染后 FFmpeg 实测门禁（`verify.mjs`，VR-01 ~ VR-08）

渲染后必须跑 `node scripts/verify.mjs final.mp4 --edl edl.json --contract .cutsmith/contract.json --sheet <临时目录>/sheet.png --strict`：
- `VR-01` 容器与视频流可解码完整度（`ffprobe`）
- `VR-02` 分辨率与帧率匹配契约 `profile`
- `VR-03` 实测总时长与 EDL 计划误差 ≤ 1.5s
- `VR-04` 异常黑帧检测（`blackdetect`，排除首尾 1.5s 淡入淡出）
- `VR-05` 异常冻帧检测（`freezedetect`，静止 > 2.5s 告警）
- `VR-06` 音轨与异常长静音检测（`silencedetect`，连续静音 > 4s）
- `VR-07` 综合响度与真峰值校验（`ebur128`，偏离目标 > 4 LU 或削波 > 0 dBTP）
- `VR-08` 生成 3×3 关键帧 Contact Sheet 拼图，强制 Agent 打开图片巡检：**画面无拉伸变形、无残影水印、字幕无遮挡裁切、跨镜色调连贯**（`0 error ≠ ship`）。
