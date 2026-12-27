# Sourcing — 真实免费素材寻源与版权溯源协议

## 1. 素材优先级阶梯

按以下顺序获取真实视频素材，全程不调用任何生成式图像/视频 API：
1. **用户本地素材**：先跑 `node scripts/probe.mjs <本地目录> --json`，获取真实分辨率、时长、帧率、编码与是否有音轨。
2. **免 Key 公共档案（零配置即用）**：
   - `archive`（Internet Archive 历史影像、纪录片、Prelinger 档案，多为公版/CC）
   - `nasa`（NASA Images & Video Library 太空/科学/地球实拍，公版）
   - `wikimedia`（Wikimedia Commons 开源实拍与科普视频，CC/公版）
3. **免费开发者 Key 高清现代素材（配置环境变量即解锁）**：
   - `pexels`（设置 `PEXELS_API_KEY`，高清现代城市/自然/人物/办公实拍，Pexels License）
   - `pixabay`（设置 `PIXABAY_API_KEY`，高清实拍与动效背景，Pixabay License）
4. **配套矢量信息卡（可选联动 `diagsmith`）**：需要数据图、架构卡、章节标题卡时，用 `diagsmith` 导出与画幅匹配的 PNG 卡片，并在 EDL 中标明 `kind: "image-card"`（占比控制在 ≤ 25%，避免变成 PPT）。

## 2. 搜索技巧（提高命中率）

- **用具体名词 + 景别/光线词**：如 `"rain city street night neon reflection"` 远优于抽象词 `"loneliness"`。
- **每个分镜准备 2–3 组候选词**，优先英文检索词（公开库英文索引最全），每个镜头拉取 2–4 条候选片段便于择优。
- **跨段落复用**：已下载的同主题宽景/空镜可跨幕复用但禁止相邻重复，并在 EDL 中显式标注。

## 3. 版权溯源强制落盘

`search.mjs --download` 会自动在输出目录生成/追加 `provenance.json`，每条记录包含：`id`、`source`、`title`、`url`、`license`、`author`、`localPath`、`downloadedAt`。用户自带素材记为 `source: "local"`、`license: "user-owned"`。
