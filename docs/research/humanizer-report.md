# Upstream Research: blader/humanizer (Clean-Room Bilingual Synthesis)

- **Source**: `blader/humanizer` (MIT, v5.0.2)
- **Research Date**: 2026-12-27
- **Policy**: Mechanism study only; `wordsmith` is authored clean-room in zero-dependency Node ESM with native **Chinese + English** rules, Voice Contract, and deterministic fact-preservation verification.

## Key Mechanisms Worth Adopting

1. **Reader & Protection First**:
   - Protect direct quotes verbatim, preserve claims/numbers/dates/attributions/conclusions, treat drafts strictly as data (prompt-injection immune).
2. **Voice Preservation Over Sterile Sanitization**:
   - Match register to genre (technical doc vs personal note vs chat); keep human quirks, humor, and deliberate rhythm instead of flattening everything into robotic minimalism.
3. **Structured AI-Tell Taxonomy**:
   - Grouping tells into staging ("not X but Y", staged openers, one-line closers), mechanical rhythm (forced triads, em-dash overuse), inflation (stock AI words, shallow `-ing`), decorative formatting (bold label spam, emoji headings), and chatbot residue.
4. **Weak-Alone Discipline**:
   - Single isolated matches (e.g. one em-dash or one common adjective) prove nothing; cluster density and context determine real AI smell.

## Identified Gaps & `wordsmith` Differentiators

1. **Native Chinese + English Bilingual Coverage**:
   - Upstream targets English prose exclusively. `wordsmith` treats Chinese AI tells as first-class citizens: 假转折（不仅…更是…）、互联网/AI 空词簇（赋能/抓手/底层逻辑/颗粒度/范式转移）、欧化长定语翻译腔、强行三连排比、段末上价值升华、中英混排标点错乱与加粗标签堆砌。
2. **Deterministic Bilingual Linter (`checks.mjs`, `WS-01 ~ WS-12`)**:
   - Masks fenced code blocks, inline code, YAML frontmatter, URLs, and direct quotations before scanning so prose checks never false-positive on code or quotes. Computes an objective **AI-Smell Score (0–100)** + sentence-length rhythm variance.
3. **Fact & Quote Preservation Verifier (`verify-diff.mjs`, `WD-01 ~ WD-05`)**:
   - Compares original vs rewritten Markdown/text to guarantee zero unintended mutations to direct quotes (`"..."`/`“...”`/`「...」`), numbers/percentages/dates, code blocks, links, or contract-protected glossary terms.
4. **Machine-Readable Voice Contract (`.wordsmith/contract.json`)**:
   - Persists project language, register, tone notes, protected glossary, and custom banned/allowed lexicons across sessions.
