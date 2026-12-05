# impeccable 深读：方向从哪来、怎么防趋同、怎么大胆不俗、评审怎么闭环 —— 对照 Vismith

> 仓库：`C:\Works\PubProj\impeccable`，commit `2b86d9c07`（`git rev-parse --short HEAD` 实测）。
> 引用约定：无前缀的路径都相对该仓库根，行号为该 commit 的实际行号（`crates/` 为 Rust 源，`skill/` 为 prompt 源）；`Design-Skills/…` 为本仓库路径。
> 方法：只读 primary source（源码、prompt、模板字符串、测试、数据文件）；`docs/research/impeccable-report.md` 只在最后做查漏（§7.4）。标"推断"的是我的判断，不是源码陈述。
> 注意：impeccable 的 markdown 单行极长（new-work.md 129 行 / 35,750 字节预算），行号引用粒度是"段"。

## TL;DR

1. **方向不是写出来的，是掷出来的。** 新世界/替换世界必须先跑 `impeccable concept-seed --scope direction`：模型按共鸣排好 5–7 个 grounded 候选，脚本用 `SHA-256(scope:salt:key)` 算出 assigned index，公式 `3 + floor(u·(n−2))` 使 index 恒 ≥ 3——**模型排前两位的方向永远不被指派**；不跑就写码是 "a contract violation"（`crates/context/src/concept_seed.rs:406-409, 477-484`；`skill/reference/new-work-world.md:10`）。单次从零生成同样触发，这正是 Vismith 缺的那一环。
2. **防趋同是三层叠加，而非只靠检测器**：生成前"套路槽"（类别默认页 + 其可预测反面 + brief 的字面联想，三者禁入候选；7 候选须跨 ≥3 个材料族，`new-work-world.md:7-8`）→ "Calibration" 自检点名四种饱和外观，其中第一种就是"暖米色底 + 高对比衬线 + 赤陶/信号红"，并含针对 Claude 的"measured rendition prior"（`new-work.md:58-62`）→ 生成后 62 条检测规则含 `cream-palette`/`italic-serif-display`/`hero-eyebrow-chip`（`crates/live/assets/antipatterns.json`）。
3. **大胆 = 对被指派方向的完全投入，不是加效果。** `bolder` 命令本身是保守的（"Scope is sovereign"，只放大系统已有的东西，`bolder.md:7-17`）；"克制的平庸"被点名为问题：Operate 的"灰底一个 accent 不是克制"（`mode-operate.md:7`）、quieter 的"generic quiet"（`quieter.md:33`）。唯一数值化的强度旋钮在 live 变体：每变体 0–4 个 knob（`color-amount` 0–1、`scale` 0.85–1.3）。
4. **评审闭环是"两个互不可见的子代理 + 一个零上下文的 finish reviewer"**，对照锚点是写进 surface brief 的六块 direction contract；处置词只有 recapture/rebuild/fix/ship，无人值守两轮封顶，截图无效则整轮作废（`critique.md:7-16`；`agents/impeccable-finish-reviewer.md:29-49`；`new-work.md:112-124`）。
5. **Vismith 遗漏的核心不是检测规则，而是"方向产生的机制"**：`generate.md §1` 五行方向固化第一联想、契约模板默认"低饱和主色 + Inter"、`critique.md §3` 视觉层是占位、检索结果不绑定产物。落地项见 §7.3（重写 generate §1 + 新增 `seed.mjs` + direction contract + 评审闭环）。

---

## 0. 流程骨架（读懂引用的前提）

- 入口：`SKILL.src.md:22-24`——先跑 `impeccable context`（加载 PRODUCT.md / DESIGN.md / surface brief / native 指引）；"新表面、替换视觉世界、按已批准 comp 构建"走 `new-work.md`，其中"创建或替换视觉世界"走 `new-work-world.md`；**`craft-floor.md` 在任何 UI 编辑前读，planning-only 不读**。
- 路由：`SKILL.src.md:80-81`——"Missing PRODUCT.md routes a new surface or replacement world through init, then new-work; a narrow refinement of existing code proceeds on the incumbent implementation"；"`shape` owns task discovery, then enters new-work only for visual-world and surface-concept decisions"。
- new-work 七步：①判定既有真相（`:7-17`）②问会改变工作的问题（`:19-28`）③选择发明额度（`:30-50`，三档：局部扩展 / 既有世界内整页 / 新建或替换世界）④承诺世界（`:52-62`）⑤记录决策（`:64-84`）⑥全力构建（`:86-108`）⑦检查与收尾（`:110-128`）。
- 三条总则：`SKILL.src.md:30` "The brief wins… Redirecting a clear brief toward your taste is failure."；`:31` "Refinement preserves; redesign replaces… treats the old look as evidence and anti-reference"；`:33` "Visual authority is evidence, not a filename."

---

## Q1 概念/方向的产生：在哪一步、由什么触发、什么格式、有没有强制多候选

### 1.1 位置与触发

- 方向产生于 new-work **第 3 步"Choose the right amount of invention"** 的"Create or replace the visual world"分支，细节全部在 `new-work-world.md:5-20`（`new-work.md:44-46` 把读者送到那里）。
- 触发条件按"视觉权威"判定（`new-work.md:11-15`）：**Redesign**（保留产品真相，"replace the old visual world rather than polishing it"）、**No visual authority**（"create a new world with the user"）二者都触发；**Established world / Incomplete brand / Seeded world** 不触发（继承；seeded world "never roll, re-pick, or invent a replacement on your own initiative"，`:14`）。DESIGN.md 缺失不等于 greenfield（`SKILL.src.md:33`）。
- **单次从零生成触发，局部扩展不触发**：`new-work.md:34` "A section, component, feature, or state inside an established surface inherits that surface… No concept tournament"；`:42` "Never run the script for a local extension or a precisely specified narrow request"。
- 前置纪律：`init.md:41` "Do not ask for an aesthetic direction, emotional feel, visual references, colors, typography, or style during init."；`shape.md:35` "Never ask for CSS values or canned aesthetic lanes. New-work owns visual-world and concept choices."；`new-work.md:28` "**propose no look of your own before concept-seed has run, because a direction named in a question is the one the answer confirms.**"

### 1.2 写出的格式（四步，先列表再掷骰）

| 步 | 写什么 | 引用 |
|---|---|---|
| 1 | 一句话产品的独特机制、受众真实场景、文化归属、首个表面必须证明什么；**同时写下"套路槽"（rut）** | `new-work-world.md:7` |
| 2 | 从那个文化世界列出 **七个**具体视觉系统/器物/场所/仪式，各配两行：为何共鸣、长什么样（底与主色、字体声部、一个可识别签名），按共鸣排序 | `new-work-world.md:8` |
| 3 | 把材料变成完整方向：每个方向 = 可复用视觉世界 + 具体的首表面体验 | `:9` |
| 4 | 跑 `concept-seed --scope direction`，按脚本输出指派 | `:10` |
| 5 | 呈现一个方向（世界、首屏、访客路径、签名交互、跨表面延展、诚实风险）+ 挑战者裁决 + 一张 PICK 卡 + 类别标准出口 + 重掷 | `:11, :13` |

### 1.3 强制多候选 / 淘汰第一联想 / 从真实素材推导——三者都有，且是硬机制

**(a) 强制多候选，且 dice 永不取前两名。**

- 候选数由引擎校验为 5–7：`concept_seed.rs:477-478` "`--candidate-count must be an integer from 5 to 7`"（正文要求"七个"，`:8`；引擎允许 5）。
- 掷骰是确定性的：`concept_seed.rs:406-409`
  ```rust
  fn unit(scope: &str, salt: &str, key: &str) -> f64 {
      let d = Sha256::digest(format!("{}:{}:{}", scope, salt, key).as_bytes());
      u32::from_be_bytes([d[0], d[1], d[2], d[3]]) as f64 / 4294967295.0
  }
  ```
  `:483-484`
  ```rust
  let index_salt = if reroll == 0 { "index".to_string() } else { format!("index:reroll-{}", reroll) };
  let build_index = 3 + (unit(scope, &index_salt, key) * (candidate_count as f64 - 2.0)).floor() as usize;
  ```
  n=5 → index∈{3,4,5}；n=7 → {3,…,7}。**模型按共鸣排的第 1、2 名永远不是 assigned**。seed key 每次随机生成（`crates/common/src/seed.rs:37` `new_key`），所以同一句 brief 两次运行得到不同指派。
- 脚本原文直接说明意图（`crates/context/src/seed_text.rs:4` PROMOTED_DIRECTION）："**The assignment is the roll, not a suggestion: your top-ranked direction is what every run would ship, so the script decides which grounded direction gets built.**"
- 既有世界内的整页：`--scope surface` 发三张结构牌（`concept_seed.rs:486-503`），"the dice pick which three reach the user, breaking the ranking rut while the user keeps a real choice"（`new-work.md:38-42`）。
- 不跑的后果写死：`new-work-world.md:10` "**No substitute, no skip: on a new or replacement world, writing artifact code before this script has run and its assignment is acknowledged is a contract violation, whatever the harness, the model, or the time pressure; the roll is what keeps every run from converging on the category default.**"

**(b) 淘汰第一联想——三道：套路槽、材料族、PICK 卡纪律。**

- 套路槽（`new-work-world.md:7`）："Note the page this category always ships and its predictable opposite; both are the rut, kept out of the seven-candidate list. A brief that paints its own picture, a product name, a titled artifact, a governing metaphor, adds its literal reading to the rut: **spend at most one candidate on it** and derive the rest from elsewhere in the audience's world."
- 材料族（`:8`）："**When more than three of the seven share one material family, the derivation stopped at the subject's most obvious artifact; dig until the list spans at least three families.**" 以及 "Near-duplicates count once."
- 模型自己的第一名只能以一张 PICK 卡出场，且不得领位（`:11`）："Add one card for your own top-ranked grounded candidate when it is not the assigned direction, kicker IMPECCABLE'S PICK… with an honest risk line naming its familiarity… **One pick card, never two, never a ranked list: a lineup of your candidates hands selection back to a taste function and invites the safest card.** The pick never takes the lead position."

**(c) 从真实素材推导世界。**

- `:8`："From that cultural world, list seven concrete visual systems, artifacts, places, or rituals **the audience knows by heart**… The audience's world includes its graphic and screen traditions, not only its physical objects: the notation, publications, identity programs, data graphics, and interfaces it reads daily… **Also ask what this thing would look like as a physical object and what its world looked like before the web.**"
- Operate/Read 的特殊禁令（`:8`）："never from the tools and instruments the audience operates: a terminal, a scope, or a control panel handed to a working screen comes back as a costume of that tool"；Persuade/Experience 则允许"至多一个候选"来自工具。
- 外部材料：脚本还从 catalog 发 **challengers**（见 Q5），每个带 CREATIVE SPARK / 五条 SYSTEM GRAMMAR / WEB LEVERAGE / QUALITY BAR 图（`seed_text.rs:71`），裁决规则在 `seed_text.rs:8`：先融合再评判，"weigh… on exactly two axes, audience identification and product clarity"，结论三选一 wins / competitive / declined；declined 不作废——"name the one discipline of its system the assigned direction lacks, and raise the assigned direction to match"；但"A donation transfers ambition and system discipline, never the challenger's clothes"。
- 重掷淘汰所有已展示项（`seed_text.rs:45`）："every candidate presented in earlier rounds, grounded and challenger alike, is eliminated and may not return reworded"；`new-work-world.md:13` "after two consecutive re-rolls, ask what quality is missing. **Re-roll on your own only on named factual grounds… taste is never grounds.**"

**(d) 唯一豁免：用户/brief 整体钉死方向**（`new-work-world.md:10`）："naming its world and its first-surface experience both in words you can quote… Anything less rolls: a pin that leaves a dimension open, a direction you completed from a partial brief, or a brief's picture or metaphor alone, which is step 1's rut material."

**(e) 类别标准有一个合法出口**（`new-work-world.md:13`）："every direction round offers one quiet, permanent alternative, the category standard, played straight. **It is the user's door, never yours: never recommend it, never weigh it against the roll**… When the user takes it… convention becomes the commitment: ask once for two or three products this should sit alongside, make their craft level the bar, and execute the canon at full fidelity, without irony or smuggled quirk."

---

## Q2 防趋同与防套路：禁用清单、套路库、自检测试

按"触发 → 判定 → 失败动作"整理，全部是源码里的机制：

| # | 机制 | 触发 | 判定方式 | 失败后的动作 | 引用 |
|---|---|---|---|---|---|
| 1 | 掷骰指派（恒 ≥3） | 新/替换世界，写码前 | SHA-256 确定性 | 不跑=contract violation；finish reviewer 核对 FORM 里的 `seed:` 引用，"means the roll was skipped, a material fix ahead of any craft point" | `concept_seed.rs:483-484`；`new-work-world.md:10`；`finish-reviewer.md:33` |
| 2 | 套路槽 + 材料族 ≥3 | 列七候选时 | 模型自检（无脚本） | 重列；"dig until the list spans at least three families" | `new-work-world.md:7-8` |
| 3 | **Calibration 自检**（饱和外观清单） | 第 4 步"Commit the world" | 模型自检："if someone could guess your aesthetic from the category alone, **or from category-plus-avoidance**, rework until neither answer is obvious" | rework | `new-work.md:58` |
| 4 | 宿主特定的 rendition prior（`<claude>` 块） | 同上，写码前 | "Treat that first palette as already spent… when it says cream, paper, parchment, ivory, or lamplight for a Persuade surface the brief did not pin, the rendition failed" | "rework it from the world's saturated materials first" | `new-work.md:60-62` |
| 5 | 字体反射清单（15 个脸） | 第 4 步选字 | "Naming one of these faces anyway requires a reason no other face could satisfy, and **a subject association is never that reason**: books wanting a serif, bookshops wanting hand-lettering, and tech wanting a mono are the associations the list exists to break" | 换脸 | `new-work.md:56` |
| 6 | 颜色策略先于颜色 | 第 4 步 | 四档 Restrained/Committed/Full palette/Drenched；"Dark or light is never a default: write one sentence of physical scene" | 重选 | `new-work.md:54` |
| 7 | craft-floor "Refuse" 清单 | 任何 UI 编辑前加载 | 模型对照渲染；hook 开启时检测器机械执行 | 重写元素而非软化："recognizing that means rewriting the element, not softening it" | `craft-floor.md:3, 19-50`；`SKILL.src.md:24` |
| 8 | 检测器 62 条规则 | 编辑后 hook（post-tool-use）/ Stop 深扫 / 手动 `detect --json` | 确定性 | 修机械项，其余交评审；豁免须证据，"Never add an ignore to skip a fix" | `hooks.md:5-9, 59-76`；`new-work.md:116` |
| 9 | Catalog 条目校验（套路库的入口闸） | 读取/校验 catalog 时 | 正则硬错误 | 条目被拒 → 无 local catalog → 降级 roll | `catalog.rs:21-26, 159-168` |
| 10 | Mode 配额（Operate: graphic 5 / interaction 1 / atmosphere 0） | `--mode operate` 的 roll | 常量表 | 配额为 0 的 tier 跳过 | `roll_selection.rs:86-92, 213-222` |
| 11 | Mode 规则块（costume 规则） | 每次 roll 输出内嵌 | 模型 | "take from it only what transfers as type, palette, density, and a signature move, or replace it from your list" | `mode-operate.md:9`；`concept_seed.rs:56-68` |
| 12 | Finish reviewer 的 Floor 检查 | 收尾评审 | 对照 craft-floor Refuse | "A banned element is a material fix even when it matches nothing in the comp" | `finish-reviewer.md:35` |

关键原文摘录：

- **Calibration**（`new-work.md:58`）："AI-generated interfaces cluster around a few looks regardless of subject: **warm cream ground, high-contrast serif display, and a terracotta or signal-red accent**; near-black with one neon accent and glowing edges; broadsheet-editorial hairlines, italic display serif, and small tracked mono labels; flat saturated ink with black boxes, hard offset shadows, and heavy condensed display type. All are legitimate when the brief calls for them. Where the brief leaves the aesthetic free, landing in one means the self-check failed…" 同段还堵了两个退路："A bookish, warm, or child-facing subject does not soften the calibration… **landing on cream plus serif for a book subject is the default wearing the subject's clothes**"（`skill-book-subject-not-cream-license`）；"A brief-pinned world pins the world, not its softest rendition"（`skill-pinned-world-not-default-rendition`）。
- **Claude 专属先验**（`new-work.md:61`）："Your measured rendition prior: warm, bookish, family, and child-facing subjects come out as cream grounds, serif display with italic accents, and lamplight, even when the assigned direction never asked for them. **Treat that first palette as already spent.**… The same subject renders as bookcloth, thread, jacket, and endpaper color on other models; nothing about the subject requires your default." ——这与 Vismith 实验观察到的"纸+墨+朱砂+衬线大标题"是同一现象，impeccable 的处理是：**在 prompt 层点名、要求自检、要求重做，并把它和检测器的 `cream-palette` 规则两头夹住。**
- **craft-floor 的"默认 vs 禁令"分级**（`craft-floor.md:21-27`）："These are the category's defaults, not bans: the brief's own words can earn any of them. Reaching for one when the axis is free means you were not deciding" — 但 eyebrow 是绝对禁令："**This one is a ban, not a default: no brief earns it back.**" 清单含：同尺寸图标卡网格、hero-metric 模板、分节编号、渐变文字、玻璃拟态、>1px 侧条、硬偏移阴影、装饰性 sparkline/圆环、mono 服装、系统显示字体、emoji/字形作图标、几何遮罩、"按类别选明暗"。
- **Catalog 入口闸**（`catalog.rs:24-26, 159-168`）：`WRAPPER_RE`（"live digital system / shared participatory system modeled on"）→ "is a generic wrapper around another artifact"；`IMITATION_RE`（"in the style of / styled like / copy of"）→ "contains imitation language"；`BLAND_FORM_RE`（`control room|command center|operations center|dispatch desk|…|dashboard|workflow|planner|tracker|orchestrator…`）→ "framed as a literal software or operations archetype instead of an inspiring visual world"。条目还必须是"form + 继承结构"（含逗号，40–360 字）、lineage 12–200 字、恰好三个结构标签、五条固定前缀的系统规则、spark 80–320 字、2–3 条 `avoid` 否定（`:115-158`）。
- **Operate 配额的理由**（`roll_selection.rs:86-90`）："Instrument and atmosphere worlds dealt to working screens became costumes of the tool (dashboards built as terminals and gauge clusters), while timetables, specimens, maps and tables transfer as a system."

### 2.1 没有的东西（如实说）

- 没有跨项目的"最近 N 次构建指纹"对照（Vismith `hm-signature-variety.md:18` 那种）。防重复靠随机 key + 重掷淘汰 + catalog 配额，而不是历史。唯一的跨运行信号是匿名 choice ping（card kind + catalog id，`seed_text.rs:51-55`），给维护者调 catalog 用，不回流到本次生成。
- 检测器层没有"brief wins"缓冲：`cream-palette` 等规则无条件触发，只能靠 `hooks ignore-value` 带证据豁免（`hooks.md:61-76`）。对冲在 prompt 层（`SKILL.src.md:30`；`craft-floor.md:3` "A pinned brief or the committed visual world overrides anything here except a line marked as a ban"）。
- 掷骰只在**模型自己的 7 个候选**里选；如果 7 个全是"纸墨"变体，骰子救不了——所以套路槽、材料族、Calibration 三条是掷骰的前提而非补充（这是我的推断，见 §7.3-1）。

---

## Q3 大胆而不俗：定义、"克制的平庸"、强度参数

### 3.1 定义：大胆 = 承诺，不是加料

- `SKILL.src.md:13`："design that earns the name **out-of-distribution craft**"；`:17` "Scale ambition to the surface's mode… **Persuade and Experience get full commitment: bold, distinct work with a point of view. On Operate and Read, ambition shows as precision and restraint**, and patterns the visitor already knows earn their place."
- `new-work.md:88` "**Build the assigned direction, not a safer interpretation of it.** … Commit every atom: nav, buttons, inputs, and links are rebuilt in the form's vocabulary, and a stock component inside a committed form is a lapse… **In unattended work, the safe rendition is the known risk.**"
- `craft-floor.md:52` "The floor holds the mechanics; it never picks the direction. With every check green, spend the page on the committed world, and **when torn between refined and committed, commit.**"
- `new-work.md:58`（同段）"Energy is not the enemy of trust: a brief's negative constraints (no gamification, no hype) rule out those devices, **not exuberance**."
- `new-work-world.md:18` "**Refusing a bold direction because its demonstration data does not exist yet is the timidity reflex wearing honesty's clothes.**"
- `visualize.md:17` "**Busy is louder, not bolder.**"（"Commitment is depth, not performance spread across regions"）；`mode-persuade.md:19` "Comps two and three each go further than the first, **never cleaner**"；`:13` "Both ends erase the direction: the painted poster, and the generic product page (a headline over subcopy and a button, a row of equal cards below)."
- `bolder.md:5` "**'Bolder' is an amplification request… The reflex answer, reaching for more effects, is the opposite of bold; reject it first.**"

### 3.2 "克制的平庸"被明确当作问题（源码里有）

- `mode-operate.md:7` "**A grey screen with one accent colour is the category default without the category's polish, not restraint.**"；`:11` "A direction whose world shows up only as a colour scheme has not found its move yet."
- `quieter.md:33` "**Generic quiet looks like gray text on white, one sans at a uniform weight, and a grid of identical cards; restraint still needs a point of view.**"；`:44` "Quiet without intent collapses to generic."；`:95` 验证项 "**Still distinctive**: Does it have character, or is it generic now?"；`:97` "**Restraint, not absent**: Does the POV survive the cuts?"
- `bolder.md:13` "A flat section is typically one that quietly **opts out of the system's own strongest moves**… brings the target up to the expressive level its neighbors already reach, in the system's own vocabulary rather than a new one."
- `critique.md:208` 的 provocative question："What would a confident version of this look like?"
- `delight.md:3` "Delight is not a layer of generic whimsy"；`colorize.md:27` "The strategy may be restrained or immersive; it must follow the brief and selected world **rather than a fixed percentage rule**."

### 3.3 可调的强度参数与具体数值

| 参数/数值 | 范围 | 出处 | 适用 |
|---|---|---|---|
| live 变体 knob 数 | 0–4/变体，按视觉权重分级（叶 0；小 0–1；中目标 2；大 2–3，至多 4） | `live.md:238-245` | 仅 live 模式 |
| `color-amount` | range 0–1，step 0.05，default 0.5，CSS 变量 `--p-color-amount` | `colorize.md:80-84`；`live.md:256` | live/colorize |
| `scale` | range 0.85–1.3，step 0.05，default 1，`--p-scale` | `typeset.md:90-94` | live/typeset |
| 额外参数上限 | typeset 至多 1 个配对/字重；colorize 至多 2 个 | `typeset.md:96`；`colorize.md:86` | live |
| 三变体三主轴 | 六轴（Hierarchy / Layout topology / Typographic system / Color strategy / Density / Structural decomposition） | `live.md:169` | live 默认模式 |
| 饱和度 | "Shift from fully saturated to 70-85% saturation"；"color as accent (10% rule)" | `quieter.md:51, 54` | quieter |
| 字重 | 900→600，700→500 | `quieter.md:60` | quieter |
| 动效位移 | "Shorter distances (10-20px instead of 40px)"；ease-out-quart，禁 bounce/elastic | `quieter.md:72, 75` | quieter |
| 颜色/字体数量 | "1-2 decorative or brand colors plus neutrals, not 5-7"；"One font family, 3-4 sizes maximum, 2-3 weights" | `distill.md:51-52` | distill |
| 地板数值 | 对比度 ≥4.5:1 / ≥3:1；measure 65–75ch；display max 6rem；tracking floor −0.04em | `craft-floor.md:9-12` | 全局 |
| 颜色策略档 | Restrained / Committed（"one saturated color carries 30-60% of the surface"）/ Full palette（3–4 roles）/ Drenched | `new-work.md:54` | 新世界 |
| Registers（用户转向） | plain / safer / bolder | `new-work-world.md:11`；`seed_text.rs:47-49` | 重掷轮 |

- **BOLDER register 的语义**（`seed_text.rs:49`）："the user asked for foreign forms at full commitment, so no grounded direction is presented this round and the assigned index is suspended. The hand is every dealt challenger below… the FIRST dealt challenger leads… The pick card sits out; the canon stays." SAFER（`:47`）："your remaining grounded candidates from the conventional end, at most three, as full cards with an honest risk line each, plus the canon executed against two or three named competitors. **This is the one sanctioned lineup of your own ranked candidates.**"
- `bolder` 命令与 register 的分界（`bolder.md:3`）："An open direction round owns the word first: 'bolder' said while a direction decision is on the table is the Bolder hand register steer… This command refines a surface whose world already shipped."
- **推断**：impeccable 的"强度旋钮"只存在于 live 变体（元素级）；在世界级，"大胆"不可数值化，而是通过"指派 + 承诺 + 评审对照 QUALITY BAR"来保证。Vismith 若想给"大胆"一个旋钮，应放在**方向层**（颜色策略档、材料覆盖度），而非元素层。

---

## Q4 视觉评审闭环：截图 → 评审 → 定位 → 修复

四个闭环，各有输入/输出/判定/轮次：

### 4.1 构建线程自检（new-work §7）

- 输入：`.impeccable/review/desktop.png`、`mobile.png`、用户视口 `user-<width>.png`（`new-work.md:116`）；"the round drives every interaction and reachable state (open, closed, hover, focus, error, empty, overlong content) and checks each for overlap and clipping"（`:112`）。
- 判定锚："Critique the render against the user's request **and the direction contract**"（`:112`）。
- **轮次上限**："fix material gaps, and confirm with one final round; **two rounds is the ceiling**, and fixes batch between them rather than earning per-tweak screenshots"（`:112`）；"After the second inspection round the build thread's polishing is over: no further defect hunts"（`:116`）。
- 截图有效性（`:114`）："Settle or disable entrance motion first… Capture full-page shots from the document top… Then open every file once and confirm it shows what its name claims… **A malformed capture sent onward costs the whole round; the reviewer answers it with `disposition: recapture` and nothing it reviewed binds.**"
- 检测器："run `impeccable detect --json` on the changed targets once here, fix what is mechanical, and pass the remaining findings to the reviewer"（`:116`）。

### 4.2 Finish reviewer（独立子代理）

- 隔离（`new-work.md:118`）："spawn the reviewer fresh, with no forked conversation history… a reviewer that inherits your transcript inherits your framing, your optimism, and your abstractions"；`finish-reviewer.md:19` "You have no browser… review from the provided files only"；`:8` `max-turns: 30`，`:21` "by roughly the tenth turn stop reading and write"。
- 输入包：原请求、确认过的回答、产物路径、截图路径、direction contract、hook 发现、QUALITY BAR 卡、批准 comp、build state、spec、diff 目录、craft-floor 路径（`finish-reviewer.md:25`）。
- 六项检查（`:29-35`）：0 Evidence（缺/坏截图 → 只返回 recapture 列表）→ 1 Persistence（PRODUCT.md、build-phase 状态、`hero.gate.score ≥ 0.72`、comp 批准记录）→ 2 Fidelity（先读 `report.json`，每区域 match/adaptation/missing/contradicted/added；**TYPE / MATERIAL / GROUND 三行强制**；"drift toward the rendition prior (warm cream on light grounds, blue-black slate on dark) is the direction to hunt"）→ 3 Ceiling（对照 QUALITY BAR："name the world's native devices the build left unused"）→ 4 Contract 逐块（先用 `impeccable concept-seed --check-seed` 核对 seed 引用，"A raw seed key in FORM is itself a material fix"）→ 5 Truth → 6 Floor。
- **处置词**（`:41`）："The first line of your return is `disposition: recapture`, `disposition: rebuild`, `disposition: fix`, or `disposition: ship`. These four words are the whole vocabulary… **The word is derived, never felt**: recapture when the evidence check failed, rebuild when the rebuild-directive condition fired, fix when material_fixes is non-empty, ship only when material_fixes is empty and the matrix holds no contradicted or missing row… The parent reports your disposition word verbatim and has no authority to soften it."
- 输出（`:45`）：五节 `persistence / fidelity / ceiling / material_fixes（≤8，一行一条）/ keep`；"No praise, no summary prose."
- Verdict pass（`:49`）：只给上次每条 fix 打 resolved / partial / unresolved，至多三条回归；"Unresolved or partial material findings can never recompute to ship, and a ship earned here covers the scored fixes, not the whole surface."
- 父线程动作（`new-work.md:120`）：recapture → 重截并全评；rebuild → 跳过修补直接重建并全评；fix → 一批修完、重建一次、同视口重截，再交 verdict；"**Two rounds is the budget an unattended run ends at**; an attended session's ceiling belongs to the user… stop the moment a round resolves nothing, and the reviewer's findings are the only list you work from… Do not run a second detector."
- 用户证据优先（`:124`）："their own screenshot, a named mismatch with the comp, that evidence outranks every capture you made… Patching inline and self-certifying is how a rejected page ships twice."

### 4.3 `critique` 命令（UX 评审）

- 双子代理隔离（`critique.md:7-10`）："Assessment A (design review) and Assessment B (detector/browser evidence) are both required… **MUST run as two isolated sub-agents** whenever a sub-agent/Task tool is exposed… Assessment A must finish before detector findings enter the parent synthesis context. Detector output is deterministic, but it still anchors judgment." 降级必须打横幅（`:9` "`⚠️ DEGRADED: single-context (<reason>)`. A silent degraded critique is a failed critique."）。
- **Design specificity 先行**（`:63, 165`）："Is the composition, interaction, and visual language grounded in this product, or could an unrelated product use it unchanged? **Make this judgment before seeing detector output.**"；报告 "**Start here.** Does the result feel authored for this product, or category-interchangeable?"
- 评分：Nielsen 10 项 0–4，n/a 重归一化（`:157-161`）；分带 36–40/28–35/20–27/12–19/0–11（`:339-347`）；P0–P3（`:355-360`）；认知负荷 8 项清单（`critique-rubric.md:43-56`）；5 个 persona（`:318-475`）。
- 持久化与闭环：`critique-storage write` 带 `max_score`/p0/p1 与文件指纹（`:247-252`）；trend 行（`:256-269`）；`polish` 读最新快照，文件字节变了就 exit 2（`polish.md:29-35`），清完 P0/P1 才 close（`polish.md:99-105`）。
- 问题收尾（`:15-16, 297`）："The question is the LAST thing in the response… A run that ends with neither the targeted questions nor a literal `Questions skipped: <reason>` line is an incomplete run."

### 4.4 comp-led 门（图像先行时）

- `new-work-comp.md:7`："the build runs as **a state machine on disk whose gates measure the screen against the comp instead of asking you to remember it**"；`build-phase advance` "exit 2 means the gate failed and printed why"（`:11`）；`comp-spec` 把 comp 切成区域框 + 采样调色板；`font-match --measure` 从像素读 cap height/width/weight（`:16`）；`comp-diff` 产出 side-by-side、heatmap、区域配对与 `report.json`（`new-work.md:112`）。
- 三个 comp 一个批准点（`visualize.md:11, 25-31`）："**Three is the number: one comp invites rubber-stamping**"；"This approval point has no substitute and no skip condition."

### 4.5 `audit`（技术层）

`audit.md:65-71` 第 5 维 "Implementation Integrity (CRITICAL)"：跑检测器并逐条在上下文核实；报告 "**Start here.** Pass/fail: does the implementation express a coherent product-specific system?"（`:88-89`）；五维各 0–4，总分 /20（`:75-86`）。

---

## Q5 风格/主题/材料的选择：候选集多大、怎么选、怎么不撞

- **候选集构成**（direction 轮）：模型 grounded 5–7 + catalog challengers +（opt-in）compositions 3 + 1 张 PICK + 1 张 canon。
- **challengers 怎么发**（`roll_selection.rs`）：
  - 只用 `status == approved` 的条目（`:162`）；`niche` 广度跳过（`:51-56`）；`allowedModes` 过滤（`:76-81, 184-199`）。
  - tier 三类 graphic / interaction / atmosphere（`catalog.rs:12`）；默认每 tier 2 张（`:93`），Operate 配额 5/1/0（`:91-92`）。
  - 抽签按 "ticket"：rating 1 → 1 张票，rating 2/3 → 2 张票（`:32-39`）（rating 的语义未在仓库内核实，见 §未证实）。
  - 同族优先不重复：`pick_from_families`（`:108-129`）先挑未出现过的 family，再补任意未选条目。
  - 重掷排除已展示 id（`:247-254`）；配额下"先发未见过的，再用已见过的补"（`:229-241`）。
  - 排序用 `sha256(scope:key:salt)`（`:16-30`），与 grounded index 一样可复现。
- **catalog 规模**：**不在本仓库**。本地路径为 `IMPECCABLE_CATALOG_DIR` 或 `<skill>/scripts/concept-ingredients.json`（`concept_seed.rs:522-524`，本仓库 `skill/scripts/` 下无此文件）；默认走 `https://impeccable.style/api/roll?scope&key&reroll&mode&grain&platform`（`:123-128, 144-177`），返回 `challengers / compositions / poolRevision / approvedCount / catalogCount / handId`。roll 头部打印 `"@@DATA_APPROVEDCOUNT@@/@@DATA_CATALOGCOUNT@@ human-approved"`（`seed_text.rs:69`）。仓库里只有测试夹具 `tests/fixtures/concept-catalog/concept-ingredients.json`（5 族 × 7 = 35 条）与 `concept-reviews.json`（status / reviewedBy / rating / formHash）。
- **人工批准闸**：条目 `status` 来自 reviews（approved / rejected / pending，`catalog.rs:16, 222-226`）；`validate_concept_catalog` 校验整本（`:247`）。
- **降级路径**（`seed_text.rs:35`）：无网络且无本地 catalog → 没有 challengers，"the assignment above still applies at full strength"，且必须告知用户 "this roll ran degraded"。
- **怎么选**：用户在决策页选（`serve-question --start/--wait`，`new-work-world.md:13`），或结构化提问工具兜底；"The verdict informs the user's choice, never pre-empts it"（`:11`）；无人时"proceed unattended with the assigned direction and state the assumptions"（`:13`）。
- **字体**：反射清单（Q2-5）+ 检测器 `overused-font`（Inter, Roboto, Fraunces, Geist, Plus Jakarta Sans, Space Grotesk）+ comp-led 时 `font-match` 用 Google Fonts 指纹索引按像素排名（`new-work-comp.md:16`；`skill/scripts/data/font-index.json`）。
- **颜色**：先选策略再选色（`new-work.md:54`）；`colorize.md:38` "prefer OKLCH… Choose hue from product meaning and visual direction, **never from a default category association**"。引擎内还有一份 "BRAND SEED" 调色板数据（`crates/context/src/palette_data.rs`，含 OKLCH 与 mood 文案），由哪个命令消费未核实。
- **选中的世界怎么"落地"而不是"贴皮"**：`new-work-world.md:16` "Catalog worlds are working systems, not mood references. When one survives, carry its palette and material, type and composition, topology, controls and state, and responsive rules into the product, as far as the surface's mode allows."；QUALITY BAR 图"exist as a craft bar… never as a mockup to copy"（`seed_text.rs:61`）。
- **怎么避免每次同一个答案**：随机 key（`seed.rs:37`）+ 前两名排除 + 套路槽 + 族/材料族多样性 + 重掷淘汰 + register 转向 + tier 配额 + mode 过滤。**没有**"按项目历史去重"。

---

## Q6 知识如何被"用进"设计：强制引用、格式约束、校验

| 机制 | 做法 | 引用 |
|---|---|---|
| 启动注入 | `impeccable context` 一次加载 PRODUCT.md / DESIGN.md / surface brief / native 指引并输出 directive；`CONTEXT_STALE` 只报不修 | `SKILL.src.md:22, 89, 93` |
| 分层加载 + 字节预算 | `scripts/token-budget.json`：每文件上限（SKILL.src.md 12750、new-work.md 35750、critique.md 30500、craft-floor.md 7750、bolder.md 3750）与每次用法的加载集/总上限（polish: SKILL+polish+craft-floor ≤27250；new-work ≤56000） | `scripts/token-budget.json`；`SKILL.src.md:23-24` |
| **知识随命令输出注入，而不是指望模型去读文件** | `mode_rules_block` 从 `mode-*.md` 原文抽 `## Directions` 与 `## Comps` 两节塞进 roll 输出；PRESENTATION 块把 new-work 的决策流程压成几行"printed after every roll so a truncated read of that file cannot lose it. new-work.md stays the source of truth; change the two together" | `concept_seed.rs:36-68`；`seed_text.rs:18, 79-83` |
| 抗截断冗余 | "restated for truncated readers" 重复 assigned index / dealt indices / register | `seed_text.rs:63-67` |
| **Direction contract（先写后建）** | 六块约 150 词写进 surface brief：THESIS / OWN-WORLD / STORY / FIRST VIEWPORT / FORM（含 SEED REFERENCE）/ FINISH 原句；"**If a block reads like a mood, the direction is not decided yet; the finishing review audits the render against this contract.**" 写后再读一遍核验六块齐全 | `new-work.md:66, 72-80` |
| 契约不可泄漏到产物 | 不得写进 HTML 注释/hidden DOM/data-*/bundle 等 | `new-work.md:68` |
| 评审反查知识是否被用 | reviewer 核对 FORM 的 seed 引用、逐块对照 contract、Floor 对照 craft-floor | `finish-reviewer.md:33, 35` |
| DESIGN.md 在收尾由建成世界反写 | "a rulebook written before the build gets defended against reality" | `new-work.md:70, 126` |
| 规则标记 | `<!-- rule:skill-… -->` 贯穿 SKILL.src.md / new-work*.md / craft-floor.md；结构测试以标记为锚（如 `tests/skill-reference.test.mjs:66, 116`） | 各文件 |
| 评审结果进下一环 | critique 快照 → polish 读最新并 close；trend | `critique.md:233-269`；`polish.md:29-35, 99-105` |
| 素材带出处 | 每张 raster 内嵌生成 prompt/origin，`embed-prompt --scan` 列缺 | `visualize.md:43`；`new-work.md:122` |
| 产品记录版本号 | `<!-- impeccable:product-schema 1 -->` | `init.md:102` |

---

## Q7 对照 Vismith：被遗漏/低估的机制与落地项

### 7.1 Vismith 现状（源码）

- 五步主流程 Route → Contract → Recall → Work → Verify（`Design-Skills/vismith/SKILL.md:21-27`）；访客意图轴"取自 impeccable Modes 思想，作默认值而非硬规则"（`vismith/references/routing.md:23-28`），只影响"密度与语气"。
- **方向产生**：`vismith/references/generate.md:5-12`——检索后"用五行框架固化方向再写码"，五行 = Product / Character（"性格 3 词（来自 brand.personality 或类别默认）"）/ World（"内容与数据的质感"）/ Moments / Signature（"1 个可记忆的签名元素（不超过一个）"），"把五行方向作为回复的第一段给用户过目（**默认继续**，重大分歧再返工）"。redesign 也复用同一五行（`redesign.md:15`）。
- **契约里的方向**：`vismith/references/contract.md:10-15` 仅在无契约时问三轮，第 2 轮"风格方向（**给 2-3 个方向选项 + 默认推荐**，附检索到的风格知识 scope）"；`assets/templates/contract.template.json` 的 `style.direction` 默认文案是"**简洁数据密集型；低饱和主色 + 高对比数据色**"，`do_not` 只有玻璃拟态/大面积渐变，`typography.display` 默认 **Inter**。schema 里 `style` 只有 `direction`（string）+ `do_not`（`assets/contract.schema.json`）。
- **知识库基调**：`tokens-starting-values.md:19` "accent 只占屏百分之几"；`playbook-creative.md:14-15` "一屏一亮点…quiet chrome"、"签名元素唯一"；`playbook-marketing-site.md:16` 信任要素"做成安静而具体的形态"；`hm-theme-material.md:16` "材料从内容世界推导：新闻纸=黑白照片+衬线标题；双色油印=两色分离；暖调工作室=自然照片"（主题→最显眼材料的映射）。
- **防趋同机制**：`hm-signature-variety.md:12` "差异化要靠机制不靠自觉"；`:17-18` 镜像测试、六轴指纹"与最近三次构建重叠超过三轴即重排"——只在连续构建时触发；`:21` 对照构建日志。`slop-signs-visual.md:9` 自称"v0.2 起进入 checks 规则"，但 `scripts/checks.mjs` 的 CHK-01～10 只有 contrast / spacing / hardcoded-color / type-scale / focus-visible / img-alt / fixed-width / reduced-motion / heading-order / html-lang，无一条审美套路规则。
- **评审**：`vismith/references/critique.md:29-30` "§3 视觉层（v0.3，当前占位）…只出 §1+§2 结论，并明确声明'未做像素级视觉验证'"；语义层"低置信度纯审美判断必须写'建议'而非'问题'"（`:27`）。
- **记忆**：`memory.md:18-19` decisions.log 行格式"日期 | 决策 | 理由 | 替代方案"，无方向指纹、无知识来源列；`generate.md:38-39` 收尾只"记录方向选择与新 token"。
- **检索**：`search.mjs` 有 abstain/score/scope_note（`:157-183`），但检索结果不要求出现在任何产物里。

### 7.2 被遗漏或被低估的机制（都是 impeccable 源码里有的）

1. **掷骰指派 + 前两名排除 + 写码前强制**（`concept_seed.rs:483-484`；`new-work-world.md:10`）。Vismith 把"固化第一联想"写成了协议（`generate.md:6, 12`），且默认不返工。
2. **套路槽的精确定义**：类别默认页 + 其可预测反面 + brief 自己的字面联想（`new-work-world.md:7`）。Vismith 没有对应概念；`hm-theme-material.md:16` 反而在教"主题→最显眼材料"的映射，这正是 impeccable 限制为"至多一个候选"的 rut material。
3. **七候选跨 ≥3 材料族**（`:8`）。Vismith 五行里只有一个 World 行。
4. **Calibration 自检 + 宿主先验 + 字体反射清单**（`new-work.md:56-62`）。Vismith 的反 slop 知识（`slop-signs-visual.md`）全是"丑 AI 风"症状，没有一条针对"体面的默认风"（米色/衬线/朱砂/Inter），而契约模板自己就是这种默认。
5. **"propose no look before concept-seed"** vs Vismith 的"2-3 个方向 + 默认推荐"（`contract.md:13`）——默认推荐就是锚。
6. **PICK 卡纪律与 canon 出口**（`new-work-world.md:11, 13`）：给"熟悉但有效"一个诚实位置，但不让它领位；Vismith 没有区分"我的首选"与"被指派的方向"。
7. **挑战者的融合/两轴裁决/捐赠纪律**（`seed_text.rs:8`）。Vismith 的知识检索只是"读"，没有"与自己的方向对垒"的步骤。
8. **Modes 决定发明额度与世界可达范围**（`SKILL.src.md:17`；`mode-operate.md:7-11`）。Vismith 的意图轴只调密度与语气（`routing.md:23-28`），没有"Operate 页世界只能借四样东西"这类约束，也没有"Persuade/Experience 允许更大胆"的许可。
9. **"克制仍需 POV"**（`quieter.md:33, 44`；`mode-operate.md:7`）。Vismith 知识库通篇把"安静/唯一/百分之几"当目标，没有把"generic quiet"列为缺陷。
10. **Direction contract 六块 + FINISH 行 + 评审逐块对照**（`new-work.md:66`；`finish-reviewer.md:33`）。Vismith 的五行方向不落契约、不落 brief，评审无从对照。
11. **独立评审 + 处置词 + 两轮预算 + 截图有效性**（`finish-reviewer.md:29-49`；`new-work.md:112-124`）。Vismith 视觉层是占位。
12. **知识随命令输出注入 + 抗截断重述 + 字节预算**（`concept_seed.rs:56-68`；`seed_text.rs:63-67, 79-83`；`token-budget.json`）。Vismith 的 Recall 结果不绑定任何产物，decisions.log 也不记来源——"读过就忘"的结构性原因。
13. **检测器里直接编码"体面默认"的规则**：`cream-palette`、`italic-serif-display`、`hero-eyebrow-chip`、`kicker-above-heading`、`overused-font`、`ai-color-palette`、`flat-type-hierarchy`（`antipatterns.json`）。Vismith 的 CHK 没有任何审美规则。

### 7.3 可直接落地的改进项

| # | 改哪个文件 | 改成什么 | 解决什么问题 | 依据 |
|---|---|---|---|---|
| 1 | `vismith/references/generate.md` §1 | 把"五行固化方向"改成四段：(a) **套路槽**：写下"这类页面默认长什么样、它的可预测反面、brief 字面联想到的画面"三者，禁入候选；(b) 从受众的文化世界列 **7 个**具体视觉系统/器物/场所/仪式（各一行共鸣 + 一行长相），**至少跨 3 个材料族**，类别默认与 brief 字面联想至多占 1 个；(c) 跑 `node scripts/seed.mjs direction --count 7` 得到 assigned index，**只固化被指派的那个**，模型自己的第一名只能作一张 PICK（写"熟悉风险"行）；(d) **Calibration 自检**：若"只从类别"或"类别+回避"就能猜出美学，返工；列出饱和外观（米色底+高对比衬线+赤陶/信号红；近黑+霓虹+发光；报刊细线+斜体衬线+mono 小标；平涂饱和+黑框+硬阴影+压缩粗体）与字体反射清单（Inter/Playfair/Cormorant/Lora/Fraunces/Space Grotesk/IBM Plex/DM * 等），并写一行"我作为模型的先验配色是什么，视为已用尽"。五行框架保留但降为"被指派方向的说明" | 固化第一联想；纸墨朱砂在单次生成复现 | `new-work-world.md:7-8, 10-11`；`new-work.md:56-62` |
| 2 | 新增 `vismith/scripts/seed.mjs`（零依赖 Node ESM，`node:crypto` SHA-256） | `direction --count 5..7 [--reroll n] [--register safer\|bolder]`：输出 `ASSIGNED INDEX`（`3 + floor(u·(n−2))`）、`SEED REFERENCE`、重掷轮规则（已展示候选全部淘汰）；`surface --count 7`：发 3 个结构 index（含一个 ≥3 的 lead）。--json 可被 generate.md 收尾写进 decisions.log | 把"防趋同靠机制"落到单次从零生成；不依赖网络/catalog | `concept_seed.rs:406-409, 477-503`；`seed_text.rs:45` |
| 3 | `vismith/references/contract.md` §2 第 2 问 + `assets/contract.schema.json` + `assets/templates/contract.template.json` | 删"默认推荐"；改为"被指派方向 + 至多一张 PICK + 类别标准作出口（用户选它时须给 2–3 个同类产品作 craft bar）"；契约新增 `style.direction_contract`：THESIS / OWN-WORLD / STORY / FIRST VIEWPORT / FORM（seed）/ FINISH 六块，约 150 词；模板 `style.direction` 改成占位符并注明"由 brief/世界推导，禁止类别默认"；`typography.display` 去掉 Inter | 默认推荐=锚定；契约无方向记录，评审无法对照；模板本身是克制默认风 + overused-font | `new-work.md:66`；`new-work-world.md:11, 13`；`antipatterns.json` overused-font |
| 4 | `vismith/references/routing.md` §3 | 意图轴增加"发明额度 / 世界可借范围"列：Operate/Read——世界只借 type/palette/density/一个 signature move，不借布局、导航、控件，"灰底一个 accent 不是克制"；Persuade/Experience——允许 Committed/Drenched 颜色策略与更大胆的首屏 | 意图轴只调密度，不给大胆许可也不防 costume | `mode-operate.md:7-11`；`new-work.md:54`；`SKILL.src.md:17` |
| 5 | 新增知识条目 `vismith/assets/knowledge/direction-rut-and-calibration.md`（category: style-direction）；修改 `tokens-starting-values.md:19` | 条目内容：套路槽、七候选/三材料族、饱和外观清单、字体反射清单、"克制仍需 POV"、颜色四档策略（Restrained/Committed/Full palette/Drenched）。`tokens-starting-values.md:19` 的"accent 只占屏百分之几"改为"Restrained 档的值；Persuade/Experience 可取 Committed（一个饱和色占 30–60% 表面）/Drenched" | 知识库通篇克制，反丑不反平庸 | `new-work.md:54, 58`；`quieter.md:33` |
| 6 | `vismith/assets/knowledge/hm-signature-variety.md` + `generate.md` §6 + `memory.md` 记录格式 | 镜像测试改为**生成前**执行："同一句 brief 建两次会得到同一骨架吗？"会→先换一个决定再掷；`generate.md` §6 收尾必须写入 decisions.log：seed reference、assigned index、被排除的套路槽三项、六轴指纹；memory.md 行格式增 `sources` 列（本条决策依据的知识条目 id，或 original） | 机制只在连续构建触发；方向选择无留痕、无来源，检索"读过就忘" | `hm-signature-variety.md:17-18, 21`；`new-work.md:66` |
| 7 | `vismith/references/critique.md` §3（占位 → 实做） | 有截图能力时：截图有效性规则（动效静止、全页从顶、每个文件打开一次、无效截图整轮作废）；对照 `direction_contract` 逐块判定 kept / broken；**Design specificity verdict 先于检测输出**（"换个产品名还成立吗"）；两轮上限，第二轮后不再自找缺陷；有子代理时评审用 fresh context，无则首行打 `⚠️ DEGRADED` 横幅；处置词 recapture/rebuild/fix/ship；无浏览器时维持现有"未做像素级验证"声明 | 评审闭环缺失 | `new-work.md:112-124`；`finish-reviewer.md:29-49`；`critique.md:9-10, 63` |
| 8 | `vismith/scripts/checks.mjs` 新增 CHK-11 `slop-signs`（heuristic）或先在 `critique.md` §2 加必查清单 | 可静态判的子集：cream/beige 页底 + serif display 组合、斜体衬线 display、渐变文字、glow 阴影、icon-tile-stack、eyebrow/kicker、Inter/Fraunces/Space Grotesk 作 display；每条给"若 brief 钉死则记 exceptions 带理由"的出口 | `slop-signs-visual.md` 声称进 checks 但未实现；无一条针对体面默认 | `antipatterns.json` cream-palette / italic-serif-display / hero-eyebrow-chip / overused-font；`hooks.md:61-76` 豁免纪律 |
| 9 | `vismith/SKILL.md` 铁律 2 与 `generate.md` §6 | 铁律加一句"沉默不是同意：五行方向默认继续时，回复里必须同时写出'被指派方向 / 我的 PICK / 类别标准出口'三项，让用户至少看见三个选项"；收尾验证"每个方向行至少一条来源或标注 original" | 默认继续 = 第一联想从未被看见 | `new-work-world.md:11, 13`；`new-work.md:28` |

推断（非源码陈述）：#1+#2 是最小可行机制——没有外部 catalog 时，"7 候选 + 前两名排除 + 套料槽 + 材料族"已足以把"纸墨朱砂"从默认位挪开；#3 的 direction_contract 是 #7 评审闭环的前提，二者应一起做；#8 的检测规则应排在 #1–#3 之后，否则只是把"丑 AI 风"清单加长，仍不碰"体面的默认"。

### 7.4 与既有报告（`docs/research/impeccable-report.md`）的出入

- **最大遗漏**：报告 §3/§8/§9 完全没有提 `new-work.md` / `new-work-world.md` / `concept-seed` / direction contract / 决策页 / registers。因此报告 §7 的结论"检测器层无此缓冲"、"对 tasteful default 系统性敌意，只能靠 ignore 豁免"只对了一半：**生成前**有 Calibration（`new-work.md:58`）、宿主先验（`:60-62`）、字体反射清单（`:56`）三层对冲，且有掷骰把模型从第一联想上挪开。报告 §8"值得继承"清单里没有这一条，是本次最重要的补正。
- **低估 Modes**：报告把 Modes 当"路由第二维"；源码里它还决定发明额度（`SKILL.src.md:17`）、challenger tier 配额（`roll_selection.rs:91-92`）、build path（Operate/Read 强制 code-led，`concept_seed.rs:50-52`）与世界可借内容（`mode-operate.md:7`）。
- **行数口径**：报告 §3 "critique-rubric.md 375 行、critique.md 362 行"；实测 497 行 / 363 行（commit 2b86d9c07）。因单行极长，行数不是有意义的规模指标，`token-budget.json` 的字节数才是。
- **属实项复核**：`craft-floor.md` 编辑前必读、planning 不读（`SKILL.src.md:24`）✓；62 条规则 = 31 slop + 31 quality ✓；token 预算数值 ✓（补充 new-work.md 35750、各 use 的 max）；bolder 的 "Scope is sovereign" / "The skeleton test"（`bolder.md:7, 22`）✓；命令表 24 行 ✓。

---

## 未证实（无 primary source 或本次未核）

- 真实 catalog 的规模、families/wells 分布与 "human-approved" 的评审流程：catalog 不在仓库，只有 5 族 × 7 条的测试夹具与 reviews 字段（`status/reviewedBy/rating/formHash`）。
- `rating` 1/2/3 的语义（只知票数 1/2/2，`roll_selection.rs:32-39`）。
- API 实际返回的 challengers 数量与 `IMPECCABLE_COMPOSITIONS` 在发布版中的默认值（源码默认关闭，`concept_seed.rs:519`）。
- `palette_data.rs` 的 BRAND SEED 由哪个命令消费。
- `<!-- rule:xxx -->` 标记与检测器规则的注册表映射（只确认标记存在且被结构测试锚定）；`scripts/lib/token-budget.js` 的 build 强制细节未读。
- 报告引用的 `README.md:90`（误报承认）、`DESIGN.md:525-533` 禁令：本次未读 README/DESIGN.md。
- 测试里没有找到直接断言 "assigned index ≥ 3" 的用例（只找到 `ASSIGNED INDEX: ` 存在性断言，`concept_seed.rs:970`）；公式结论来自源码推导。
- Vismith `checks.mjs` 之外是否另有 slop 检测脚本：只核了 `scripts/checks.mjs` 的 CHK-01～10。

## 未解问题（需要人判断）

1. Vismith 是否接受"方向必须由脚本掷骰"这种与模型直觉对抗的协议？若接受，无人值守时是"按指派继续"还是"停下问人"（impeccable 两者都写：有人看决策页，无人按指派并声明假设）。
2. 是否引入外部 catalog/challenger（impeccable 依赖 impeccable.style API；Vismith 的安全边界是零网络）。替代：自建 30–50 条的小 catalog（Apache-2.0 可改造复用，须履行 NOTICE），或只做 grounded roll。
3. "熟悉但有效"要不要给合法出口（canon card）：给了等于承认默认有时是对的；不给则逼模型在 7 候选里伪装多样性。
4. Operate/Read 类别（Vismith 主场的 saas-dashboard / admin-console）是否也要"更大胆"，还是只采纳"灰底一个 accent 不是克制"这一条。
5. 评审子代理隔离依赖宿主能力；Vismith 是否把"有子代理→fresh context，无→降级横幅"写成硬规则。
6. 许可：若移植 impeccable 的 prompt 文本/规则，Apache-2.0 §4 的修改声明、归属与 NOTICE（含 ios/android 的 ehmo MIT 链）如何落到 Vismith 的发布物。
