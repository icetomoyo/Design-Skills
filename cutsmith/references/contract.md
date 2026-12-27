# Contract — 视频剪辑契约规范

`.cutsmith/contract.json` 锁定全片技术规格与审美红线（schema 见 `assets/contract.schema.json`）。

## 1. 建立与校验

```bash
node scripts/contract.mjs profiles
node scripts/contract.mjs rhythms
node scripts/contract.mjs init --dir <项目目录> --profile bilibili-16x9 --rhythm documentary
node scripts/contract.mjs validate .cutsmith/contract.json
```

## 2. 核心约束项

- **画幅与帧率（`profile`）**：整片所有素材统一缩放并居中裁切（`scale + crop`，保持比例不拉伸变形）到目标分辨率与帧率（30fps 或 24fps）。
- **剪辑节拍（`rhythm`）**：从 `assets/rhythm-tables.json` 选取基调，约束镜头最短/基准/最长停留时间，防止机械等长幻灯片感。
- **音频规范（`audio`）**：成片综合响度目标 `-14 LUFS`（播客/口播 `-16 LUFS`），峰值 ≤ `-1 dBTP`；存在人声旁白时 BGM 自动闪避（默认压低 `-12 dB`）。
- **字幕规范（`subtitles`）**：横屏中文单行 ≤ 18 字（竖屏 ≤ 12 字），英文 ≤ 36 字符；阅读速度 ≤ 18 字符/秒（中文 ≤ 8 字/秒），留足底部安全区避免被平台 UI 遮挡。
- **转场白名单（`transitions`）**：最多 4 种，默认仅 `["cut", "dissolve", "fade_black", "fade_out"]`。
- **零生图硬约束（`provenance.allowGenerativeApi: false`）**：契约层面禁止调用生图/生视频模型接口。
