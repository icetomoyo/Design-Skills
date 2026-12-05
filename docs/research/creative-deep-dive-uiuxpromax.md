# ui-ux-pro-max 创造性机制深潜：方向如何产生、如何防趋同、如何评审闭环

> 调研对象：`C:\Works\PubProj\ui-ux-pro-max-skill` @ **d643997**（`git rev-parse --short HEAD`，2026-11-14，"fix(cli): match dry-run sub-skill copies to installs (#571)"）。
> 技能本体路径前缀省略为 `.claude/skills/ui-ux-pro-max/`（下文写作 `SKILL.md`、`scripts/...`、`data/...`、`references/...`）；`stack/...` 指仓库根下的独立演示项目。
> 标注约定：【源码】= 文件/行号可核对；【实测】= 在 d643997 上只读运行脚本得到（`python -B`，未 `--persist`，未写任何文件）；【推断】= 我的分析，无直接源码。
> 纪律：只读 primary sources；旧报告 `docs/research/uiuxpromax-report.md` 仅在 Q7 末做查漏对照。

## TL;DR

1. 技能本体里"方向"不是模型联想，而是一张**查表**：产品类别 → `ui-reasoning.csv` 的 `Style_Priority[0]`，且查表结果**压过 BM25 检索**（`scripts/design_system.py:441-447`）；192 个类别只落到 25 个首选风格，前 4 个覆盖 55%，未命中类别的 brief 一律回退到 Minimalism + 同一套蓝橙 token【实测】。
2. `--variance` 1-10 "大胆度"实际是**三档开关**（1-3 Minimalism / 4-7 类别默认 / 8-10 Brutalism），只换风格标签，色板与字体不变【实测】；MASTER.md 里还硬编码了与风格无关的组件 CSS（8px 圆角、200ms ease），与 Brutalism 条目自相矛盾。
3. 上游自己点名了 "cream + serif + terracotta" 是头号 AI-slop 默认——这正是 Vismith 复现的"纸+墨+朱砂+衬线"——但这句话在 `stack/CLAUDE.md:23-25`，属于演示项目，且把"独特性"外包给不在仓库里的 Anthropic `frontend-design` 插件；技能本体没有任何防"体面默认"的步骤。
4. 视觉评审闭环完整存在于 `stack/`（7 阶段、证据优先、Verdict 三态、Blockers/High 门禁、无轮次上限），但 7 个阶段**没有"是否独特"这一项**；Vismith 的 `critique.md` 视觉层仍是占位，语义层把审美判断结构性降级为"建议"。
5. Vismith 并非没有防趋同知识（`hm-signature-variety.md`），但它的六轴全是结构轴、明说"不是换色换图"，对本次趋同的**材料层**（纸/墨/朱砂/衬线）完全失明，且没有接进 generate/critique 流程。

---

## Q1 概念/方向的产生：在哪一步、由什么触发、什么格式、有无强制多候选

**结论：在 Step 2（`--design-system`）一步产生；触发是模型判定"新项目/页面需要全局视觉方向"；输出是一个聚合的设计系统字典（pattern / style / colors / typography / effects / anti-patterns）；没有强制多候选，没有淘汰第一联想，没有从真实素材推导。**

- 触发条件与入口【源码】：`SKILL.md:51-53` "Query Contract: Choose the smallest search mode that fits the request: 1. **New project/page or system-wide visual direction** → use `--design-system`"；`SKILL.md:75` "### Step 2: Generate Design System (REQUIRED for new pages/projects)"。
- 查询串由模型拼：`"<product_type> <industry> <keywords>"`（`SKILL.md:80`），其中 "Style keywords" 来自**用户请求的提取**（`SKILL.md:72` "**Style keywords**: playful, vibrant, minimal, dark mode, content-first, immersive, etc."）。用户没给风格词时，技能**不让模型问用户风格偏好**——唯一要求提问的是技术栈（`SKILL.md:73` "If nothing is detectable and stack guidance matters, ask the user. **Never assume a stack**"）。即：风格的"问不问用户"上游选了"不问，交给查表"。
- 产生算法（`scripts/design_system.py:474-629` `generate()`）【源码】：
  1. `search(query, "product", 1)` 取产品类别，取不到则 `category = "General"`（:486-491）。
  2. `_apply_reasoning(category, query)`：按 `UI_Category` **精确匹配** `ui-reasoning.csv` 行（:382-388），取出 `Style_Priority`，并把 `Decision_Rules` 中被查询词触发的 `style:*` 动作插到最前（:410-416, :419-420）。
  3. `_multi_domain_search` 跨 product/style/color/landing/typography 五域检索（:344-380，上限 product 1 / style 3 / color 5 / landing 2 / typography 2，:40-46）。
  4. `_select_best_match(style_results, style_priority)`（:433-468）：**"Canonical reasoning has authority over lexical candidates. Returning the resolved row directly prevents a platform variant in BM25 top-3 from displacing the explicit family recommendation."**（:441-443）——按优先级列表逐个解析，第一个能解析且非 deprecated 的风格**直接返回，BM25 的 top-3 被忽略**。
  5. 色板：优先取 `Product Type == category` 的那一行，否则 top-1（:220-243）；字体：BM25 top-1（:520）；落地页模式：按 reasoning 的 pattern 名匹配（:521-525）。
- 查表压过检索的实证【实测】：`"beauty spa wellness service"` 的 BM25 style top-3 = `[nature-distilled, organic-biophilic, neumorphism]`，但最终 `style='soft-ui-evolution'`（因为 `ui-reasoning.csv` 该类别 `Style_Priority = Soft UI Evolution + Neumorphism`）；`"SaaS dashboard"` BM25 top-3 = `[data-dense-dashboard, bento-box-grid, dimensional-layering]`，最终 `style='glassmorphism'`（`Style_Priority = Glassmorphism + Flat Design`）。
- 格式：ASCII 盒（默认）/ markdown / `--json`（`SKILL.md:196`）；持久化为 `design-system/<slug>/MASTER.md`（`SKILL.md:90-106`）。MASTER.md 含：颜色表、字体、间距表、阴影表、**组件 CSS**、风格、页面模式、动效、反模式、交付清单（`design_system.py:1101-1403`）。
- 无匹配类别时的默认【源码】：`_apply_reasoning` 找不到规则时返回 `{"pattern": "Hero + Features + CTA", "style_priority": ["Minimalism", "Flat Design"], "color_mood": "Professional", "typography_mood": "Clean", "key_effects": "Subtle hover transitions", "is_default": True}`（:394-408）；输出字典的兜底 id 是 `minimalism-and-swiss-style`、名 `Minimalism`（:557-558, :1314）。
- **没有**"强制多个候选 / 淘汰第一联想 / 从真实素材推导"的机制【源码】：`generate()` 只返回一个 `style`、一个 `colors`、一个 `typography`；`_generate_intelligent_overrides`（:1515-1618）是按风格关键词猜页面布局（"data/dense/dashboard/grid" → 12 栏栅格，"minimal/simple/clean/single" → 800px 单栏，:1559-1569），不读项目真实内容。唯一的"多候选"是 BM25 的 top-3（随后被压掉）和 `--domain style -n` 的多条结果（`SKILL.md:139`，表格行 `SKILL.md:145` "More style options"）。"Can't decide on style/color → Re-run `--design-system` with different keywords"（`SKILL.md:207`）——把差异化的责任推回给模型换词。
- `stack/` 层有"先承诺再构建"的叙事，但也不是多候选【源码】：`stack/.claude/commands/design-plan.md:21-26` "apply the **frontend-design** lens: state purpose / tone / constraints / differentiation, pick ONE tone, choose a single signature element, and reject any choice that reads like a generic AI default. Output a compact token block (4–6 named colors, 2–3 type roles, spacing scale, one signature element) and a one-paragraph rationale."——是"四问 + 选一 + 一段理由"，没有"列出 N 个再淘汰"。

> 对照：三个来源里唯一写了"给 2-3 个方向选项"的，反而是 Vismith 的 `vismith/references/contract.md:13`（见 Q7）。

---

## Q2 防趋同与防套路：禁用清单、套路库、自检测试

**结论：技能本体有"禁用清单"（反模式文本）但无判定、无失败动作；没有"套路库"；自检测试全部是数据一致性/对比度/分类稳定性，没有一项检查输出多样性。弃权机制本意是防编造，副作用是让冷门 brief 全部落到同一个默认。**

### 2.1 禁用清单（都是建议文本，无执行）

| 清单 | 来源 | 输出到哪 | 触发 | 判定 | 失败动作 |
|---|---|---|---|---|---|
| 类别反模式 | `ui-reasoning.csv` 列 `Anti_Patterns`（如 SaaS: "Excessive animation + Dark mode by default"）【实测】 | `design_system.py:922-927`（"### Avoid (Anti-patterns)"）、`:1366-1372`（MASTER "Anti-Patterns (Do NOT Use)"） | 总是输出；dark 模式下过滤掉"avoid dark mode"子句（:246-254） | 无 | 无 |
| 固定禁用项 | `design_system.py:1374-1381` "Additional Forbidden Patterns"：emoji 图标、缺 cursor:pointer、**"Layout-shifting hovers — Avoid scale transforms"**、低对比、**"Instant state changes — Always use transitions (150-300ms)"**、不可见焦点 | MASTER.md | 总是 | 无 | 无 |
| 风格级禁用面 | `data/styles.csv` 列 `Do Not Use For`（表头第 9 列；如 No=1 Minimalism: "Creative portfolios, entertainment, playful brands, artistic experiments"；No=4 Brutalism: "Corporate environments, conservative industries, critical accessibility, customer-facing professional"）【实测】 | **不输出**：`core.py:31` 的 `output_cols` 没有这一列；`scripts/*.py` 中 grep "Do Not Use For" 零命中 | — | — | — |
| 优先级表反模式 | `SKILL.md:20-31` 表头 "Anti-Patterns (Avoid)"，如第 4 行 "Mixing flat & skeuomorphic randomly, Emoji as icons" | 仅 SKILL.md 文本 | — | — | — |
| 体面默认清单 | `stack/CLAUDE.md:23-25` "**Avoid the three AI-slop defaults (cream + serif + terracotta; near-black + acid accent; hairline broadsheet)** unless the brief explicitly asks." | 不在技能本体；依赖外部 `frontend-design` 插件 | 模型自觉 | 无 | 无 |

### 2.2 套路库

- 没有以"套路/陈词"为单位的库。最接近的是 `styles.csv` 的 `Era/Origin`（如 "1950s Swiss"、"2020s Digital Well-being"）与 `AI Prompt Keywords`（每条 ≤ 40 词的现成提示句，`validate_data.py:319-322`）——这是"风格素材库"，不是"要避开的默认库"。
- 命名的默认只有 `stack/CLAUDE.md:23-25` 那三组。

### 2.3 自检测试（`scripts/tests/`，16 个文件）

- `test_design_system_mode.py:144-191`：dark/light 一致性（issue #428 复现）；`:157-175` 生成色板七对前景/背景 ≥ 4.5:1；`:223-229` MASTER.md 按钮文字对比度。
- `test_style_taxonomy.py:30-37`：**把分布钉死** `{"active": 51, "supplemental": 29, "deprecated": 9}`；`:64-70` deprecated 不出现在通用结果；`:120-137` 禁止 "WCAG compliant" 等保证性措辞。
- `test_relevance_evaluator.py` + `fixtures/relevance-*.json`：检索 nDCG/precision 回归。
- `validate_data.py`：数据契约 lint——`Style_Priority` 引用必须解析且非 deprecated（:282-294）、products/colors/reasoning **必须恰好 192 行**（:343-344）、`Decision_Rules` 语法（:359-372）。
- **没有任何测试检查"两个不同 brief 是否得到不同输出"或"输出是否命中某个默认"**【源码：grep screenshot|critique|clich|overused|slop|banned 在 `.py`/`.md` 中仅命中 `SKILL.md:25` 的 "randomly" 与 `design_system.py` 的 Forbidden Patterns】。

### 2.4 弃权机制的副作用

- 阈值【源码】：`core.py:212-222` `_DOMAIN_SCORE_FLOORS = {style 4.3, landing 4.0, product 6.0, icons 5.8, react 3.3}`，`min_margin 0.0`，`min_coverage` 仅 landing 0.5；弃权条件 :461-464。
- 处理【源码】：`SKILL.md:170-175` "Do not fabricate output... Retry once... fall back to the priority table above and say explicitly to the user that this recommendation came from the built-in defaults... Never present a 0-result search as if it returned data."；`search.py:80-85` 同义文本；零结果给最接近词（`core.py:500-518`，相似度 ≥ 0.72）。
- 副作用【实测】：`"independent bookstore website"`（score 0.00 / coverage 0.00）、`"mountain biking trail app"`（3.82 < 6.0）、`"zzz qwerty unknown thing"` 三者 product 检索均弃权 → `category='General'` → `reasoning_default=True` → **同一个系统**：`minimalism-and-swiss-style` / `#F8FAFC` / `#2563EB` / `#EA580C` / `Outfit + Work Sans` / `Hero + Features + CTA`。`"funeral home services"` 则误命中 `Home Services (Plumber/Electrician)`（score 8.27），带上 `emergency-contact`、`certifications-display` 两条约束。
- 这与父任务在 Vismith 上观察到的现象**同构**：不同题目 → 同一"体面默认"。只是上游的默认是蓝橙 SaaS 极简而非纸墨朱砂。

---

## Q3 大胆而不俗："大胆"如何定义、平庸是否被当问题、强度参数与数值

**结论：技能本体把"大胆"定义为 `--variance` 8-10 偏向 Brutalism / Bento Grids；数值上是 1-10 但只有三档；"克制的平庸"在技能本体里不被当作问题，只在 `stack/` 里被点名；dial 只换标签，色板字体不动，所以"大胆"是名义上的。**

- 定义与数值【源码】：`SKILL.md:121-125` 表：`--variance` Low (1-3) "Centered / minimal (biases toward Minimalism-style categories)" / Mid (4-7) "Balanced / modern" / High (8-10) "Bold / asymmetric (biases toward Brutalism, Bento Grids)"；`--motion` Subtle / Standard / "Complex choreography (pin, Flip, SplitText)"；`--density` 三套间距表（1-3: md 24px…3xl 96px；4-7: 16–64px；8-10: 8–32px）。`:129` "Leaving a dial unset keeps that part of the output exactly as it was before"。
- 实现【源码】：`design_system.py:71-87` `DIAL_TIERS`；variance 的 style_keywords 为 `[Minimalism, Exaggerated Minimalism, centered, symmetric, grid-based]` / `[modern, structured, balanced]` / `[Brutalism, Bento Grids, asymmetric, experimental]`；`:499-501` `effective_style_priority = variance_info["style_keywords"] + style_priority`，再走 `_select_best_match` 的"第一个可解析者胜"。来源注明 `:68` "Inspired by taste-skill's DESIGN_VARIANCE / MOTION_INTENSITY / VISUAL_DENSITY knobs"。
- 三档开关实证【实测，query="beauty spa wellness service"】：variance 1/2/3 → `minimalism-and-swiss-style`；4/7 → `soft-ui-evolution`；8/10 → `brutalism`。`"SaaS dashboard"`、`"funeral home services"`、`"zzz qwerty unknown thing"` 在 1 与 10 下同样分别得到 Minimalism / Brutalism。即 **10 档 = 3 种结果**，且 "Bento Grids" 在高档列表里永远轮不到（`brutalism` 先解析成功；`bento-grids` 本身是 deprecated，`Replacement ID = bento-box-grid`，不走 `Parent Style ID` 路径，`_resolve_style` :332-342 返回空）。
- 只换标签【实测】：spa + variance=10 → `style='brutalism'` 但 `bg=#FDF2F8 primary=#EC4899 accent=#8B5CF6 fonts=Lora/Raleway`——粉彩底 + 衬线标题的 "Brutalism"。原因：色板按类别从 `colors.csv` 取（:518-519, :220-243），字体按 `typography_mood + query` 的 BM25 top-1（:374-377, :520），与 style 无耦合；风格行自带的 `Primary Colors` / `Design System Variables` 不进设计系统输出（见 Q6）。
- 与风格行自相矛盾【源码】：`styles.csv` No=4 Brutalism 的 `Effects & Animation` = "No smooth transitions (instant), sharp corners (0px), bold typography (700+)..."，`Implementation Checklist` = "☐ No border-radius (0px), ☐ No transitions (instant)..."；而 MASTER.md 硬编码 `.btn-primary { border-radius: 8px; transition: all 200ms ease; padding: 12px 24px }`（:1220-1228）、`.card { border-radius: 12px; box-shadow: var(--shadow-md) }`（:1253-1260）、`.modal { background: white; border-radius: 16px; backdrop-filter: blur(4px) }`（:1293-1305），并禁止 "Instant state changes"（:1380）。同一份文件里风格说"瞬时、直角"，组件说"200ms、圆角"。所有风格的 MASTER.md 共享这套骨架——这是**内置的趋同源**：无论选到哪个风格，按钮/卡片/输入框/弹层长一样。
- "克制的平庸"是否被当问题：技能本体——否（`references/quick-reference.md:77-92` §4 Style Selection 全是 "Match style to product type / consistency / effects-match-style"，`SKILL.md:207` 对"选不定"的建议是换词重跑）。`stack/`——是，且说得很直白：`stack/CLAUDE.md:22` "**Do not sample the safe center of the training distribution.**"；`:25-26` "Spend boldness in **one** signature element; keep the rest quiet."（大胆预算 = 一个元素）；`stack/docs/STACK.md:7` 失败模式表第一行 "Generic, templated look ('AI slop') → Force an aesthetic commitment → `frontend-design`"。
- 大胆在表里的位置很小【实测】：192 类别中首选 Brutalism 的只有 2 个（Creative Agency、Marketing Agency），Neubrutalism 0 个；且 Brutalism 的 `Do Not Use For` 把 "customer-facing professional" 排除掉——目录本身就在把"大胆"限制在少数行业。

---

## Q4 视觉评审闭环：流程、输入输出、判定标准、轮次上限

**结论：闭环只在 `stack/`，技能本体没有截图/评审环节（`SKILL.md:215-217` 只让读 `pro-rules.md` 的交付清单）。`stack/` 的闭环是"浏览器观测 → 分级发现 → 修 Blocker/High → 重截图"，无轮次上限，证据优先，但评审维度不含"独特性"。**

### 4.1 技能本体（无闭环）

- `SKILL.md:215-217` "Before Delivering App UI: Read `references/pro-rules.md` and run through its canonical Pre-Delivery Checklist."
- `references/pro-rules.md:64` "## Pre-Delivery Checklist (canonical — the only one)"；Process 项（:68-74）：只跑相关检索、复审 quick-reference §1–§3、375px 与横屏测试、reduced-motion、dark 对比、触控目标；Visual Quality（:76-81）：图标、品牌资产、按压不移位、token 一致。**全是正确性/工艺项，没有"看起来是否像默认"项。**
- 设计系统输出里还内嵌三份大同小异的清单（`design_system.py:799-810`、`:929-937`、`:1387-1400`），与 "the only one" 冲突（见"来源冲突"）。

### 4.2 `stack/` 的闭环（同一 commit）

- 流程【源码】：`stack/CLAUDE.md:9-42` 五步 plan → commit → build → **SEE IT**（:32-36 "You are not done when the code compiles. Open the page in a real browser, screenshot it, read the console, exercise interactive states... Fix what you see"）→ **REVIEW**（:38-42 "Fix Blocker/High findings before finishing"）。
- 评审者定义【源码】：`stack/.claude/agents/design-review.md:12-15` "You do not guess from the code; you **open the page in a real browser and observe it**. Every finding is backed by something you saw (a screenshot, a console message, a measured value), never by assumption."
- 输入（:23-27）：URL（首选）或文件路径；都没有则问 dev-server URL，或退到 `node scripts/design-audit.mjs` 做纯启发式。
- 7 阶段（:29-64）：Phase 0 在 1440×900 打开并截基线、记 console；1 交互流（hover/active/disabled 三态、危险操作、loading/empty/error）；2 响应式 **375/768/1024/1440/1920** 五档各截图，查横向滚动/裁切/ tap < 44px；3 Visual polish（间距节奏、对齐、字阶、radii/shadows/borders 的 token 纪律、图片质量、色彩和谐，"decoration that serves nothing"）；4 WCAG 2.1 AA（Tab 走查、焦点顺序、单 h1、对比 4.5:1 / 3:1、reduced-motion）；5 鲁棒性（超长字符串、空数据、慢网络、非法输入）；6 console/网络健康。
- 输出格式（:66-88）：`Verdict: Ship / Ship with fixes / Needs work · Viewports checked`，然后 Blockers / High / Medium / Nitpicks（前缀 "Nit:"）/ **What's working**（"Call out genuinely good decisions so they're preserved"）；每条 = `[What you observed] → [why it fails] → [the fix] · evidence: <screenshot/console>`。
- 判定与门禁（:90-96, `stack/docs/WORKFLOW.md:83`）："Start every problem with the observation, then the principle, then the fix"；"Distinguish 'broken' from 'I'd prefer.' **Only Blockers/High should gate merging.**"；"If you could not open the page, say so plainly and report only the heuristic-script results — **never invent findings**"；"Blockers/High gate merging; Medium/Nit don't."
- 轮次上限：**没有**；规则是 "Re-screenshot after every fix. The loop is cheap; regressions are not."（`WORKFLOW.md:84`）、"Never report UI work 'done' without step 4"（:80）。
- 无浏览器时的脚本层【源码】：`stack/scripts/design-audit.mjs:25-32` 六档视口（360/390/768/1024/1440/1920）；`:51-134` 八项页内启发式（横向溢出、未设尺寸图片/alt、tap target、focus-visible 采样、accessible name、标题结构、viewport meta/lang、近似对比度）；先自动滚全页触发 lazy/reveal 再截全页（:136-153）；按 check+message 去重并标注出现的视口（:191-199）；`process.exit(high > 0 ? 2 : 0)`（:229）供 CI 门禁（`.github/workflows/design-review.yml`，README:61-62 提及，内容未读）。
- **盲点**：`design-audit.mjs:15-16` 声称子代理"also judges taste, interaction flows, and edge cases"，但 7 阶段里没有任何一阶段问"这是不是训练分布的中心/上次那个默认"。品味被放在 Step 2 的一次性承诺里（`CLAUDE.md:21-26`），评审阶段不再复核。

---

## Q5 风格/主题/材料的选择：候选集、选法、怎么避免同一个答案

**结论：候选集大（89 风格行 / 74 字体对 / 192 色板 / 34 落地模式），但有效选择面小：风格由 25 个首选风格承接 192 类别，色板 192 行只有 33 种背景、50 种主色；算法刻意确定性，不试图"每次不同"。**

- 候选集【源码/实测】：
  - `styles.csv` 89 行、30 列；`Status` active 51 / supplemental 29 / deprecated 9（`test_style_taxonomy.py:35-37` 钉死）；`Type` General 48 / Mobile 17 / BI-Analytics 10 / Landing Page 8 / Platform-System 5 / Platform-Material 1。BM25 检索只索引 active（`core.py:862-875` `row_filter = Status == "active"`，`cache_variant="active-only"`）；supplemental 只能经身份精确匹配或 `Style_Priority` 到达（`_select_best_match` 只排除 deprecated，:446）——实测 192 类别的首选风格中 185 个 active、7 个 supplemental（如 Swiss Modernism 2.0）。
  - `typography.csv` 74 对（表头：Font Pairing Name | Category | Heading Font | Body Font | Mood/Style Keywords | Best For | …）；第 1 行 "Classic Elegant | Serif + Sans | Playfair Display | Inter | elegant, luxury… | Luxury brands, fashion, spa, beauty, editorial, magazines"。
  - `colors.csv` 192 行；实测仅 **33 种 Background、50 种 Primary**；`#2563EB` 为 17 个类别的主色，`#F8FAFC` 为 32 个类别的背景。
  - `landing.csv` 34 模式；`motion.csv` 17 条（Subtle 6 / Standard 7 / Complex 4）。
- 选法：见 Q1 的 5 步。确定性是明确设计目标【源码】：`core.py:634-635` "Domains checked in this fixed order when scores tie, so results are deterministic"；`reasoning_contract.py:102` "Return deterministic mutations and an audit trail; never execute data."（`:7-43` 36 个关键词条件如 `if_luxury: ("luxury","premium","high-end")`，`:45-47` 动作只允许 `constraint:` / `style:` / `pattern:` / `mode:dark|light`，`:101-123` 对 query 做 casefold 子串匹配）。
- 集中度【实测，`ui-reasoning.csv` 192 行 `Style_Priority` 首位】：Minimalism & Swiss Style **40**、Vibrant & Block-based 26、Flat Design 21、Dark Mode (OLED) 19、Claymorphism 13、Accessible & Ethical 12、Soft UI Evolution 8、Swiss Modernism 2.0 7、Glassmorphism 6、Organic Biophilic 6、…、Brutalism 2；共 25 种。前 4 种 = 106/192。
- "怎么避免每次选到同一个答案"：**没有这个目标**。同一 query 永远同一输出；变化只来自 (a) 模型拼的查询词、(b) 查询词触发的 `Decision_Rules`（如 E-commerce 行 `{"if_luxury":["style:liquid-glass"],"if_conversion_focused":["constraint:add-urgency-colors"]}`）、(c) dials。
- 值得注意的一条：Vismith 收敛出的"纸+墨+衬线"在上游目录里**就是一条风格**——`styles.csv` No=56 `e-ink-paper`："Primary Colors: Off-White #FDFBF7, Paper White #F5F5F5, Ink Black #1A1A1A"；"Best For: Reading apps, digital newspapers, minimal journals, distraction-free writing, slow-living brands"；"Do Not Use For: Gaming, video platforms, **high-energy marketing**, dark mode dependent apps"；"CSS/Technical Keywords: … font-family: serif for reading …"；"Design System Variables: --paper-bg: #FDFBF7, --ink-color: #1A1A1A, … --font-reading: Georgia"。但它不在任何类别的首选位（仅作为 "Sustainable Energy / Climate Tech" 的第二位），`--design-system` 永远选不到它；其 `Do Not Use For` 也从不输出（Q2）。

---

## Q6 知识如何被"用进"设计：强制引用、输出约束、校验

**结论：上游靠"强制聚合 + 来源审计字段 + 持久化 + 诚实回退"把知识带进输出，但没有校验"写出来的代码是否符合所选风格"；风格行里最有操作性的三列（Implementation Checklist / Design System Variables / Do Not Use For）不进设计系统输出。**

- 查询契约【源码】：`SKILL.md:57` "Build each query around **one dominant intent**, using **2–5 meaningful terms**… Verify the returned domain/category, top result identity, and fit… **Retry once**… If that retry fails, state that no verified match was found and label any general guidance as a fallback. **Do not persist unverified output.**"
- 输出约束【源码】：`search.py:48` `TRUNCATE_AT = 300`，`:95-96` 长字段截断；`core.py:92-96` `UNTRUNCATED_COLS`（代码示例、Implementation Checklist、Design System Variables、GSAP Snippet 等不截断）。
- 来源审计【源码】：设计系统字典带 `decision_rules` / `activated_rules` / `constraints` / `reasoning_default` / `source_identities{product, reasoning, style, color, typography, landing}` / `source_derivations{color_mode}` / `severity`（`design_system.py:603-617`）；`--json` 含原始字典（`SKILL.md:196`）。`reasoning_default=True` 即"这是内置默认不是数据库命中"，与 `SKILL.md:174` "say explicitly to the user that this recommendation came from the built-in defaults" 配套。
- 持久化【源码】：`SKILL.md:90-106` MASTER.md + pages/ 覆盖；已存在默认跳过，`--force` 须显式授权；`design_system.py:1056-1074` 用硬链接原子发布，已存在返回 `skipped_exists` 并提示先读旧文件。页面覆盖文件按风格关键词推断布局（:1559-1569）。
- 交付前复审【源码】：`pro-rules.md:70` "- [ ] Reviewed `quick-reference.md` §1–§3 (CRITICAL + HIGH) as a final pass"。
- 没做到的【源码】：
  - 风格输出只取 id/name/type/effects/keywords/best_for/performance/accessibility/light/dark（`design_system.py:556-567`），**不含** `Implementation Checklist`、`Design System Variables`、`AI Prompt Keywords`、`Do Not Use For`——这些只有模型另跑 `--domain style` 才看得到（`core.py:31`）。
  - MASTER.md 组件 CSS 与所选风格无耦合（Q3），等于把"知识"在最后一公里换成了统一骨架。
  - `ui-reasoning.csv` 的 `Reasoning` 列仅 31/192 非空、`Confidence` 列 161/192 为空【实测】；`Confidence` 只被 `validate_data.py:378-384` 校验取值范围，不参与任何选择逻辑——`SKILL.md:3` "exact reasoning profiles" 名过其实。
  - 唯一的运行期"校验"是生成色板的对比度（`design_system.py:153-161` `_contrast_ratio`，:273-279 按钮文字色回退）；对用户代码没有任何确定性检查器（这在 `stack/design-audit.mjs` 里补上了近似版）。

---

## Q7 对照 Vismith：被遗漏/被低估的机制与可落地改进

### 7.1 Vismith 现状（与本题相关的源码事实）

- 方向产生【源码】：`vismith/references/generate.md:5-12` §1 "方向先行"：检索类别 playbook 后"用五行框架固化方向再写码"（Product / Character "性格 3 词（来自 brand.personality 或类别默认）" / World "内容与数据的质感" / Moments / "Signature：1 个可记忆的签名元素（不超过一个）"），"把五行方向作为回复的第一段给用户过目（默认继续，重大分歧再返工）"（:12）。**一个方向、默认继续。**
- 契约里的候选步【源码】：`vismith/references/contract.md:11-14` §2 "最少问三次，能从 brief/代码推断的不问… 2. 风格方向（给 2-3 个方向选项 + 默认推荐，附检索到的风格知识 scope）"——**存在**，但 (a) 只在无契约且 generate 时触发，(b) "能推断的不问"让它可被跳过，(c) generate.md §1 随后只固化一个方向，没有"选项之间必须在材料上不同"的约束。
- 契约槽位【源码，`vismith/assets/templates/contract.template.json`】：`meta.product_type/audience/scenarios`、`brand.personality: []`、`brand.references: []`、**`style.direction`（单个字符串）**、`style.do_not: []`、`precedence` 末位 `style_preferences`（`contract.md:30`）。没有"被否决的候选"、没有材料字段（表面/色族/字声/边框语言）、没有指纹。
- 防趋同知识【源码】：`vismith/assets/knowledge/hm-signature-variety.md:12` "连续构建则要防趋同：同一模型反复生成必然收敛到同一副骨架，差异化要靠机制不靠自觉"；:17 镜像测试；:18 "结构差异对照指纹（形状、hero 姿态、导航、页脚、首区块、构图取舍六轴）：与最近三次构建重叠超过三轴即重排"；:19 模板解剖判不合格；**:20 "差异从结构轴上做，不是换色换图"**；:21 "记忆服务多样性：保留构建日志（形状/风格/六轴指纹），对照日志判断重复"。scope：`product_types: [marketing-site, creative, consumer-app]`（:5）。
- 材料推导知识【源码】：`hm-theme-material.md:12` "一套风格只声明页面'由什么构成'——纸面、墨色、字体、规则线…"；**:16 "材料从内容世界推导：新闻纸=黑白照片+衬线标题；双色油印=两色分离；暖调工作室=自然照片。不从'留白多=高级'这类版式语汇推导"**；:20 "校验：把主题材料套到相邻品类…"。
- 风格选型知识【源码】：`uu-style-matching.md:12` "风格是约束集不是皮肤：先取产品类型的安全默认，再按 brand.personality 有意识地推移"；:14-19 六行映射（SaaS / 数据密集 / 金融 / 电商 / 政务医疗 / 创意机构），**没有 marketing-site 或 editorial/content 行**，尽管 scope 含 marketing-site（:5）；:22 "主风格 1 个 + 点缀风格 1 个"。
- 反套路知识【源码】：`slop-signs-visual.md:14-28` 15 条症状全是"丑 AI 风"（紫蓝渐变、glow、玻璃卡、字重 800-900、全大写…），修复方向是"单一中性表面"(:14)、"每屏 accent 用 1-2 次"(:20)、"标题 weight 800-900 → 400-500"(:22)——**每条修复都通向同一个安静的编辑式极简**；:9 声称 "v0.2 起进入 checks 规则"，但 `vismith/scripts/checks.mjs:331-333` 只有 CHK-01…CHK-10（对比度/间距/off-token/硬编码色/字阶/焦点/alt/固定宽/reduced-motion/标题序/lang），**没有反模板规则**。
- 审查协议【源码】：`vismith/references/critique.md:18-27` 语义层五项（层次/密度/一致性/状态/文案）+ 弹层；**:27 "低置信度纯审美判断必须写'建议'而非'问题'"**；:29-30 "## 3. 视觉层（v0.3，当前占位）需要浏览器截图与 DOM 关联的能力尚未提供（ADR-4）"；§4 报告无 Verdict、无门禁。
- 记忆【源码】：`vismith/references/memory.md:15` "会话开始只读 contract.json + exceptions.md（未决部分）。不加载 reviews/ 历史与 decisions 全文"；:18-19 decisions.log 行格式 `日期 | 决策 | 依据 | 备选`——**没有六轴指纹的落盘格式**；且 `.vismith/` 是项目本地的（`SKILL.md:6`），跨项目无记忆。
- 词汇分布【实测，Select-String 覆盖 SKILL.md / references/*.md / assets/knowledge/*.md】："克制/安静/quiet" 12 处 7 文件；**"大胆/bold" 0 处**；"趋同|指纹|第一联想" 4 处、仅 `hm-signature-variety.md` 一文件；"serif|衬线" 1 处、"纸|paper" 2 处，均在 `hm-theme-material.md`。知识类别计数：style-direction 2、anti-slop 6、product-playbook 6、ux-pattern 11。
- 类别 playbook【源码】：`playbook-marketing-site.md:14` "非对称布局或大产品视图，避免全部居中堆叠"、:16 信任要素"做成安静而具体的形态"、:17 "反模板化：检索 slop-signs 知识做终检；换名测试"、:18 "首屏字体不超过两族"；`playbook-creative.md:14` "quiet chrome"、:16 "排版可以激进，层级不能乱"——唯一的"激进"只给排版。

### 7.2 诊断（【推断】，基于 7.1 的源码事实与父任务实验）

Vismith 的趋同是三层叠加：① generate.md §1 把"一个五行方向"固化且默认继续，contract.md:13 的 2-3 选项在实践中被 §1 覆盖；② 知识库唯一的防趋同机制只看结构轴并明示"不是换色换图"，所以对材料层收敛失明；③ 反套路清单针对"丑"，其修复方向与"克制的平庸"同向；词汇上"克制/安静"12 处、"大胆"0 处；`hm-theme-material.md:16` 的第一个材料示例恰是"新闻纸=黑白照片+衬线标题"，为"纸+衬线"提供了知识库内的合法性（因果为推断，无法从源码证明）。上游对这三层的回答分别是：① 查表（有效但自身收敛，192→25，冷门 brief 全落默认）；② 没有（只有 `stack/` 里一句命名默认清单）；③ dial（名义上三档，实际只换标签）。**上游没有现成答案可直接搬，但有三个可改造的零件：命名默认清单、"选一前先拒绝 + 理由"、评审 Verdict/门禁/What's working。**

### 7.3 被遗漏的机制（Vismith 中不存在；上游位置）

| # | 机制 | 上游位置 | 对 Vismith 的意义 |
|---|---|---|---|
| M1 | 命名"体面默认"清单："Do not sample the safe center of the training distribution" + "Avoid the three AI-slop defaults (cream + serif + terracotta; near-black + acid accent; hairline broadsheet) unless the brief explicitly asks" | `stack/CLAUDE.md:22-25`；`stack/docs/STACK.md:7, :26-28` | 与父任务复现的"纸+墨+朱砂+衬线"逐字对应；Vismith 现有清单只反"丑" |
| M2 | 选定前先拒绝 + 一段理由："reject any choice that reads like a generic AI default… and a one-paragraph rationale" | `stack/.claude/commands/design-plan.md:21-26` | Vismith generate.md:12 只"过目"，不要求否决与理由 |
| M3 | 审查 Verdict 三态 + 门禁："Only Blockers/High should gate merging"；"Blockers/High gate merging; Medium/Nit don't" | `stack/.claude/agents/design-review.md:72, :93`；`stack/docs/WORKFLOW.md:83` | Vismith critique.md §4 无结论分级与门禁 |
| M4 | "What's working"（保留好决定） | `design-review.md:86-87` | 与 memory.md 的决策留痕互补，防止修一处丢一处 |
| M5 | 观测证据纪律："no finding without something you observed"；"never invent findings" | `design-review.md:14-15, :94-96` | critique.md:26 允许"视觉观察"作证据但未禁止无观测发现 |
| M6 | 来源审计与默认回退声明：`source_identities` / `reasoning_default` / `activated_rules`；"say explicitly… came from the built-in defaults" | `design_system.py:603-617`；`SKILL.md:174` | Vismith decisions.log 不记"方向由哪些条目/默认喂出来" |
| M7 | 风格条目的实施三件套：`Implementation Checklist` / `Design System Variables` / `Do Not Use For` | `styles.csv` 表头第 9/21/22 列（如 No=4、No=56） | Vismith uu-style-matching.md:21 只带性能/RTL/明暗三属性，无实施清单，禁用面仅 :20 两条 |

### 7.4 被低估的机制（Vismith 已有，但没接线或方向错）

| # | 机制 | 现状问题 | 证据 |
|---|---|---|---|
| U1 | contract.md:13 "给 2-3 个方向选项 + 默认推荐" | 被 generate.md §1 单方向覆盖；"能推断的不问"可跳过；选项间无"材料不同"约束 | `contract.md:11-14` vs `generate.md:6-12` |
| U2 | hm-signature-variety.md 六轴指纹 | 轴全是结构、明示"不是换色换图"；memory.md 无指纹格式且不加载历史；generate.md/critique.md 均未引用；scope 排除 saas-dashboard/admin-console/data-intensive | `hm-signature-variety.md:5, :18, :20-21`；`memory.md:3, :15, :18-19` |
| U3 | hm-theme-material.md:16 "材料从内容世界推导" | 只是一行要点，示例本身播种"纸+衬线"；generate.md:9 的 "World" 讲的是数据质感不是材料 | `hm-theme-material.md:16`；`generate.md:9` |
| U4 | uu-style-matching.md:12 "有意识地推移" | 无"往哪推、推多远"的程序；marketing-site 无映射行；"安全默认先"措辞 | `uu-style-matching.md:12, :14-19` |
| U5 | slop-signs-visual.md:9 "v0.2 起进入 checks 规则" | checks.mjs 无此规则；15 条修复同向"安静" | `checks.mjs:331-333`；`slop-signs-visual.md:14-28` |

### 7.5 可落地改进项（文件 → 改成什么 → 预期）

> 每项末尾标注依据：【上游】= 源码里有对应机制；【推断】= 设计为本笔记提出。均不与 `SKILL.md:36` "defaults, not bans" 冲突：所有清单都是可被用户 brief 推翻的默认，推翻时按铁律记 decisions.log。

**P1. generate.md §1 — 把"固化一个方向"改为"三候选 → 否决 → 选定 + 理由"。**
改 `vismith/references/generate.md:6-12`：五行框架前插入必做步骤：(a) 写下**第一联想**（一句话）并明示"它不得作为候选 1，除非 brief 的真实素材要求它"；(b) 给 3 个候选方向，**三者必须在材料三元组上互不相同**（表面/色族 · accent 策略 · 标题字体声部），结构轴不作差异依据；(c) 逐条对照 P2 的命名默认清单，命中者否决并写明；(d) 选 1 个，附一段"为什么是它"的理由，理由必须引用 brief 里的真实素材（产品实物、数据形态、用户场景）；(e) 被否决的候选写进 decisions.log（复用 contract.md:25 的"替代方案"列）。回复第一段展示候选与否决，而非只展示结果。
预期：直接打断"第一联想即方向"的固化；与 contract.md:13 对齐。
依据：【上游】`design-plan.md:21-26`（拒绝默认 + 理由）、`CLAUDE.md:22-26`（四问 + 一处大胆）；"三候选须材料不同"为【推断】。

**P2. 新增知识条目 `vismith/assets/knowledge/default-directions-to-reject.md`（category: anti-slop，scope 全类别）。**
内容：命名"体面默认"三组——"米白纸面 + 墨色文字 + 单一暖色 accent（朱砂/赭）+ 衬线大标题"（= cream + serif + terracotta）、"近黑底 + 酸性色 accent"、"hairline 报刊版式"（= hairline broadsheet）；每组给"何时允许"（brief 明示、品牌资产确实如此、内容世界确实是纸媒）与"命中后的动作"（回到 brief 的真实素材重新推导材料，见 `hm-theme-material.md:16`）。同时在 `slop-signs-visual.md` 顶部加一行说明：本清单反"丑"，`default-directions-to-reject` 反"平庸"，两者独立。并修正 `slop-signs-visual.md:9` 的虚假声明（见 P6）。
预期：让"体面的默认风"进入可命名的检查面。
依据：【上游】`stack/CLAUDE.md:23-25` 原文三组默认；"材料三元组"表述为【推断】。

**P3. 扩展 `hm-signature-variety.md` 的指纹轴 + 接线到 memory.md。**
改 `hm-signature-variety.md:18` 六轴 → 加四个材料轴（背景色族 / accent 策略 / 标题字体声部 / 边框与圆角语言），:20 改为"结构轴与材料轴各至少换一个；只换色不算差异，但只换结构也不算"；scope 扩到全部六类别（去掉 :5 的 product_types 限制或补齐）。改 `memory.md:18-19` 的 decisions.log 行格式，追加"方向指纹"字段（六+四轴各一词），并新增 `.vismith/reviews/` 下或 decisions.log 内的"最近构建指纹"约定，使 :21 "对照日志判断重复"有落点。改 `generate.md` §1 与 `critique.md` §2 引用该条目（现在两处都未引用）。
预期：同项目多页/多版本的材料层收敛可被检出。**局限**：`.vismith/` 是项目本地（`memory.md:3` "一切状态在目标项目的 .vismith/ 内"；`SKILL.md:22` "检查项目根 .vismith/contract.json"），跨项目收敛只能靠 P1/P2。
依据：轴扩展与接线为【推断】；指纹思想【源码】`hm-signature-variety.md:17-21`（本就来自 hallmark）。

**P4. `uu-style-matching.md` — 补 marketing-site/content 行，并扩大候选面。**
改 `uu-style-matching.md:14-19`：新增 "营销官网 / 编辑内容站" 一行，给出 ≥ 3 个在材料上不同的候选（可从上游 `styles.csv` 改写：Editorial Grid / Magazine、Swiss Modernism 2.0、Vibrant & Block-based、Organic Biophilic、E-Ink / Paper、Anti-Polish / Raw），每个附 "适合 / 禁用于"（E-Ink / Paper 的禁用面含 "high-energy marketing"）；:12 "先取产品类型的安全默认" 改为 "先取 2-3 个类别候选，再按 brand.personality 推移，推移维度写明"。遵守 `SKILL.md:40`/SOURCES.md 的来源标注（上游 data/*.csv 为 MIT，旧报告 §2 已核）。
预期：marketing-site 不再无锚点落到第一联想。
依据：【上游】`styles.csv` `Best For` / `Do Not Use For` 列（注意上游运行时不输出 Do Not Use For，见 Q2——移植时需自带）。

**P5. `critique.md` §2 — 增加"方向差异度"必查项，并给它"问题"级别。**
改 `vismith/references/critique.md:18-27`：新增一条 "方向差异度：当前方向的材料三元组是否命中 P2 命名默认且 brief 未要求；与最近构建指纹重叠轴数"。:27 的降级规则加一句例外："命中命名默认属规则判断，置信度按高计，报'问题'不报'建议'"。证据写法沿用 :26（方向段落 + 指纹 + 条目 id）。§4 报告增加 `Verdict: 可交付 / 修复后交付 / 需返工` 与门禁句"error+certain 与'问题'级发现未清不交付；'建议'级不阻断"，并加 "What's working" 小节。
预期：评审闭环能抓到收敛；给审查一个可门禁的结论。
依据：【上游】`design-review.md:72, :86-87, :93`；`WORKFLOW.md:83`。"命中默认=高置信"为【推断】。

**P6. 修正 `slop-signs-visual.md:9` 的声明，或实现 CHK-11。**
二选一：(a) 把 :9 改为"尚未进入 checks 规则，review 时人工对照"；(b) 在 `checks.mjs:331-333` 注册 CHK-11 `named-default-direction`：当契约 `tokens.typography.display/body` 含衬线族（Playfair / Lora / Georgia / Cormorant / EB Garamond / Noto Serif 等）且 `tokens.colors.surface` 为暖米白（hue 20-50°、低饱和、L>90）且 accent 为暖中饱和红橙（hue 10-25°）时，输出 `warning + heuristic`，fix_hint 指向 P2 条目。只看契约 token，不扫行级，避免误报。
预期：把"纸+墨+朱砂+衬线"变成可静态提示的组合；保持与铁律 4（heuristic 先确认）一致。
依据：现状为【源码】不符；检测设计为【推断】。

**P7. 方向来源审计。**
改 `generate.md:38-39` 收尾与 `memory.md:18-19` 行格式：decisions.log 每条方向决策追加 "来源条目 id 列表" 与 "是否默认回退"（检索 abstain 时必须标 `default-fallback`，并在回复中声明，类似 `SKILL.md:25` 的 abstain 纪律延伸到方向层）。可在 `contract.template.json` 的 `style` 下加 `sources: []` 与 `fallback: false`。
预期：能回答"这个方向是选出来的还是落出来的"。
依据：【上游】`design_system.py:603-617`、`SKILL.md:174`。

**P8.（可选）小规模"方向表"替代自由联想。**
在 `assets/knowledge/` 增一张 (类别 × 意图轴) → 3 个材料不同的方向的表，让模型从表里选并写否决理由；**每格至少 3 个方向**，避免复刻上游 192→25 的单答案问题。
预期：选择而非默认，同时不引入"每类一个标准答案"。
依据：机制【上游】`design_system.py:441-447`；缺陷【实测】集中度。

### 7.6 与旧报告（`docs/research/uiuxpromax-report.md`）的查漏对照

旧报告总体准确，以下四处需修正或补充：

1. §7 "有可调审美倾向而非单一强制…dials 把倾向变成显式参数"——**不足**：dial 只有三个离散结果，且只换风格标签、色板字体不变、MASTER.md 组件 CSS 不随风格变（`design_system.py:71-76, :499-501, :1215-1306`；实测见 Q3）。
2. §7 "③ 无确定性检查器（无对比度计算…）"——**不准确**：生成色板有 WCAG 对比度计算（`design_system.py:153-161`，测试 `test_design_system_mode.py:157-175, :223-229` 强制 ≥ 4.5:1），`stack/scripts/design-audit.mjs:113-131` 有页内近似对比度。准确表述：技能本体对**用户代码**无 CSS 静态检查器。
3. §8 "值得继承 4. Do Not Use For / Best For / rtl_level 的 scope 列设计"——**需补注**：`Do Not Use For` 在 `styles.csv` 表头存在，但不在 `core.py:31` 的 `output_cols`，`scripts/*.py` 零引用，运行时从不输出；作为"设计样板"可学，作为"现成能力"不存在。
4. §6 提到 stack/ 有 "官方 frontend-design（taste）+ playwright MCP + design-review 子代理"，但**漏掉了与本题最相关的一句**：`stack/CLAUDE.md:23-25` 点名的三组 AI-slop 默认，以及 `STACK.md:33` "`ui-ux-pro-max` decides *what's correct*; `frontend-design` decides *what's distinctive*"——上游自己承认技能本体不管独特性。
5. 旧报告未提及：查表压过 BM25（`design_system.py:441-447`）、192→25 的首选集中、MASTER.md 硬编码组件 CSS、`Reasoning`/`Confidence` 大面积为空、冷门 brief 全落同一默认、7 阶段评审无独特性维度。

---

## 来源冲突（并列 + 倾向）

| 冲突 | A | B | 倾向 |
|---|---|---|---|
| 交付清单"唯一" | `references/pro-rules.md:64` "canonical — the only one" | `design_system.py:799-810 / :929-937 / :1387-1400` 另有三份，条目不同 | 以源码行为为准：模型拿到 MASTER.md 时看到的是 design_system.py 那份；pro-rules.md 的声明过时 |
| 评审是否判"品味" | `stack/scripts/design-audit.mjs:15-16` 称子代理 "also judges taste" | `design-review.md:29-64` 七阶段无品味/独特性阶段 | 以阶段清单为准：不判 |
| "exact reasoning profiles" | `SKILL.md:3` | `ui-reasoning.csv` `Reasoning` 仅 31/192 非空、`Confidence` 161/192 空【实测】 | 描述过度；`Style_Priority`/`Decision_Rules` 倒是 192/192 齐 |
| 视口档数 | `stack/README.md:80` "7 viewport tiers"；`STACK.md:55` "6 viewport tiers" | `design-audit.mjs:25-32` 六档；`design-review.md:43-44` 五档 | 脚本六、代理五；README 误 |
| Micro SaaS 首选风格 | `products.csv` Primary Style "Flat Design + Vibrant & Block-based" | `ui-reasoning.csv` Style_Priority "Motion-Driven + Vibrant & Block-based" | 代码只用 ui-reasoning（`design_system.py:382-412`），products.csv 仅用于取类别名 |
| 风格数 | `SKILL.md:3` "80 searchable styles (51 active)" | `styles.csv` 89 行；BM25 可搜 = 51 active；supplemental 可经身份匹配/优先级到达 | 两者都对，"80" 来源于描述文案，"可搜"指 active |
| Brutalism 实施要求 | `styles.csv` No=4："No smooth transitions (instant), sharp corners (0px)" | `design_system.py:1220-1228` 按钮 `border-radius: 8px; transition: all 200ms ease`；`:1380` 禁止 instant state changes | 同一输出内自相矛盾；dial=10 的 "Brutalism" 名不副实 |
| 旧报告 vs 源码 | 见 7.6 四点 | — | 以源码为准 |

---

## 未证实（无 primary source）

- "Vismith 趋同由 generate.md §1 + 克制词汇 + `hm-theme-material.md:16` 示例共同导致"——父任务实验结果未在本次复跑；示例与"纸+衬线"的因果是推断。
- Anthropic `frontend-design` 的实际内容：不在仓库，仅有 `stack/docs/STACK.md:24-28` 与 `CLAUDE.md:21-26` 的转述（"~50 lines of markdown"）；是否含更多机制未知，不可复制其文本。
- `stack/.github/workflows/design-review.yml` 内容未读，仅凭 `README.md:61-62` 推断它在 PR 上跑 `design-audit.mjs`。
- `stack/examples/juniper-audit/report.md` 未读；不确定该示例是脚本产物还是子代理产物（目录名暗示脚本）。
- 上游 dial 是否有用户研究/评测支撑：仓库内未见。

## 未解问题（需人判断）

1. **政策**：P2 的"命名默认清单"是否与铁律 2 "defaults, not bans"（`SKILL.md:36`）相容？本笔记建议把它定义为"可被 brief 推翻、推翻须记 decision 的默认"，需人拍板。
2. **跨项目记忆**：Vismith 记忆是项目本地且有"只读写本地文件"边界（`SKILL.md:40`）；是否要引入用户级"最近方向日志"以对抗跨项目收敛？隐私/范围权衡需人决定。
3. **静态检测误报**：P6 的衬线+米白+暖 accent 组合对酒庄、出版社等是正当方向，是否接受 warning 级提示由人确认（与铁律 4 一致）？
4. **浏览器评审**：上游把"看见结果"称为 "The single biggest lever"（`STACK.md:44`）；Vismith 的 ADR-4 推迟了视觉层——是否在 Vismith 范围内引入截图评审，还是继续外置给宿主，需架构决定。
5. **"大胆"的定义**：Vismith 词汇中"大胆"为 0，上游的"大胆 = Brutalism"不可取；是否采纳 P1 的"一处材料维度推到底"作为 Vismith 的大胆定义，需人判断。
