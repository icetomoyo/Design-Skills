# Voice Contract & Memory — 文风契约与跨会话记忆

项目级文风目录（建议纳入版本控制）：
```text
.wordsmith/
├── contract.json      # 语言、语域、作者口吻、术语保护表、自定义词库、阈值
├── decisions.log.md   # 文风与改写原则取舍记录
└── reviews/           # 审查模式落盘报告（YYYY-MM-DD-<slug>.md）
```

## 1. 建立文风契约
```bash
node scripts/contract.mjs registers
node scripts/contract.mjs init --dir <项目> --lang bilingual --register tech-doc
node scripts/contract.mjs validate .wordsmith/contract.json
```

## 2. 样本文风提炼（Voice-Match）
当用户提供 1–3 段自己写过的文本时，先默默分析并可记入 `contract.json` 的 `voice.sampleNotes`：
- 句长分布（偏短促干脆还是娓娓道来）
- 人称与距离感（「我」「我们」还是客观无主语）
- 词汇温度（口语化、克制书面、还是夹带少量行业术语）
- 标点与分段习惯（喜用短段、括号插话，还是完整论述段）

样例特征优先级高于所有通用 AI 味规则；样例中的具体故事绝不混入当前稿件。

## 3. 术语保护表（`protect.glossary`）
把品牌名、产品术语、固定译名写入 `protect.glossary`；`verify-diff.mjs` 会自动校验改写后这些术语的精确出现次数未发生意外删改。
