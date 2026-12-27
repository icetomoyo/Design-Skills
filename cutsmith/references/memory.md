# Memory — `.cutsmith/` 跨会话剪辑记忆

```text
.cutsmith/
├── contract.json      # 视频剪辑契约（画幅/节拍/响度/字幕/转场白名单）
├── decisions.log.md   # 剪辑与选片决策日志（追加写）
├── provenance.json    # 全部下载与本地素材版权溯源总表
└── reviews/           # EDL 与成片审查报告（YYYY-MM-DD-<slug>.md）
```

## 写入规则
1. 选定画幅、节拍基调、BGM 方案或因素材不足调整结构时，在 `decisions.log.md` 追加记录（含备选与理由）。
2. 所有外部检索下载的素材统一汇总至 `provenance.json`，方便发布时列明 CC / Public Domain 署名。
3. 每次成片 `review` 或最终交付自检结果归档至 `reviews/`。
