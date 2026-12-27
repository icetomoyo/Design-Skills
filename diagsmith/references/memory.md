# Memory — `.diagsmith/` 跨会话设计记忆

项目级目录结构（建议纳入版本控制）：
```text
.diagsmith/
├── contract.json      # 图表设计契约（色板、字体、布局预算、invariants）
├── decisions.log.md   # 设计与取舍决策日志（追加写）
├── exceptions.md      # 经确认的启发式规则豁免（含理由与日期）
└── reviews/           # 审查模式落盘报告（YYYY-MM-DD-<slug>.md）
```

## 写入规则
1. **建立或继承契约**：在 `decisions.log.md` 追加一条记录，注明来源（继承 `.vismith/contract.json` 或选用哪套预校准色板）与原因。
2. **超出默认预算或偏离默认图型**：如因 `faithful` 放宽节点数，或用户指定深色/特殊色板，记录决策背景与范围。
3. **审查报告**：`review` 模式将结构化评分、静态/渲染 findings 与修复清单写入 `.diagsmith/reviews/<日期>-<slug>.md`。
4. **豁免记录**：仅 `heuristic` 级警告可在用户确认后登记到 `exceptions.md`；`certain` 级确定性错误必须修复，不记豁免。
