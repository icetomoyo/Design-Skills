# Review & Diff Verification — 量化审查与事实保真门禁

## 1. 双语确定性检查（`checks.mjs`，WS-01 ~ WS-12）

检查器在扫描前先用 `prose-mask.mjs` 屏蔽代码块、行内代码、YAML frontmatter、URL 与直接引语，避免误报。

| 规则 | 抓什么 | 置信度 |
|---|---|---|
| `WS-01` | 聊天机器人残渣（中/英寒暄、结尾邀约、开场包装） | `certain` |
| `WS-02` | 中文假转折与宏观大帽/段末升华套语 | `certain` |
| `WS-03` | 中文 AI/互联网空词簇（单段或全文高密度） | `certain` / `heuristic` |
| `WS-04` | 中文欧化三重「的」字长定语与堆叠限定语 | `heuristic` |
| `WS-05` | 英文 Not-X-but-Y、staged openers、one-line closers 与 stacked hedges | `certain` |
| `WS-06` | 英文 Stock AI 词簇（按密度判定，孤例不误杀） | `certain` / `heuristic` |
| `WS-07` | 英文浅层 `, highlighting/underscoring/reflecting...` 附庸从句 | `heuristic` |
| `WS-08` | 列表机械 `**加粗标签：**` 复读堆砌（连续 ≥ 3 条） | `heuristic` |
| `WS-09` | 技术/正式文档标题装饰 Emoji 轰炸（≥ 2 个标题） | `heuristic` |
| `WS-10` | 破折号（`——` / `—`）滥用（超每 500 字阈值） | `heuristic` |
| `WS-11` | 连续 ≥ 3 句机械重复开头或句长过于整齐呆板 | `heuristic` |
| `WS-12` | 命中 `.wordsmith/contract.json` 自定义禁用词（`protect.banWords`） | `certain` |

综合输出 `aiScore`（0–100，越低越自然；默认 `tech-doc <= 20`，`editorial <= 25`）。

## 2. 改写前后事实保真门禁（`verify-diff.mjs`，WD-01 ~ WD-05）

每次改写文件后必跑：
```bash
node scripts/verify-diff.mjs <before.md> <after.md> [--contract .wordsmith/contract.json] --strict
```
- `WD-01` **直接引语零损**：原文中所有 `"..."` / `“...”` / `「...」` 引语在改写稿中逐字存在。
- `WD-02` **数字/日期/百分比零损**：提取非代码正文中全部关键数字、百分比、版本号与日期，核对未被悄悄改写或丢弃。
- `WD-03` **代码块零损**：所有围栏代码块（```` ``` ````）逐字符保持一致。
- `WD-04` **链接 URL 零损**：Markdown `[text](url)` 与裸链接目标 URL 完整保留。
- `WD-05` **保护术语零损**：`.wordsmith/contract.json` `protect.glossary` 中原文出现的术语未丢失。
