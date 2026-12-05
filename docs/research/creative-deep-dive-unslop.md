# unslop 深挖：方向如何产生、如何防趋同、如何大胆而不俗、评审如何闭环

> 调研对象：`C:\Works\PubProj\unslop`，commit **`620163e`**（2026-11-15，"story-path tests resolve the temp folder first …; drop the Quran example"），工作树干净。
> 引用约定：`unslop:skills/unslop/SKILL.md:44` = 该提交下的仓库相对路径与行号；`SKILL.md`、`signs.md`、`tokens.md`、`visuals.md`、`refs.md`、`rtl.md`、`effects.md` 均省略前缀 `skills/unslop/`（references 在 `skills/unslop/references/`）。`vismith:` 前缀指本仓库 `C:\Works\GitProj\skill_workspace\Design-Skills`。
> 纪律：只读 primary source（源码、自带文档、git 历史、测试）。`docs/research/unslop-report.md` 最后读，只用于查漏（见「来源冲突」）。
> 标签：**【源码】**=可在引用处逐字核对；**【推断】**=我从源码结构得出、仓库内无直接文本或实验支撑。

## TL;DR

1. unslop **有**"有品位的平庸"这个概念：`signs.md` 末节 "Template look"（4 条，明说 "not slop, but … what a cleaned up screen falls back to when nobody made a decision"）+ 终检"换名测试"（`SKILL.md:236`）。但它只是清单与模型自判，**没有任何机制**：无多候选、无跨次记忆、无脚本检测。
2. 方向在流程第 4 步、审计之后**一次写成五行并停下等用户确认**（`SKILL.md:44-62`）；来源约束是"从产品推导、不从潮流"（`:56`），"淘汰第一联想 / 强制多候选"在源码里**没有**。
3. 它的起步数值自带一条通往"暖纸 + 衬线大标题 + 琥珀/赭 accent"的默认路径（`tokens.md:26,45,60,78-79`；`SKILL.md:60` 的范例就是 "A note app lives near paper and ink"），而 Template look 唯一的"干净默认"示例是深灰 + Inter（`signs.md:115`）。所以 unslop 对你们复现的那类趋同只有**一半**防线。
4. Vismith 改编时丢掉了 Template look、Character 禁词、World→中性色/accent 绑定、Moments=丰富度预算、停等确认、换名终检；并把 Character 回退到"类别默认"（`vismith/references/generate.md:8`）；`checks.mjs` 没有任何 anti-slop 规则（CHK-01..10）。
5. 最重要改进：`generate.md §1` 改为"3 个不同材料族的 World 候选 + 显式弃用第一联想 + 换名测试"，并把"暖米色 + 高对比衬线 + 赭红"命名进知识与 critique（见 Q7 改进项 1、2、5）。

---

## 0. 对象与范围

- 仓库 29 个跟踪文件（23 文本 + 6 webp）；技能本体是单文件协议 `SKILL.md`（236 行）+ 6 份散文参考（`signs.md` 122、`tokens.md` 137、`visuals.md` 84、`effects.md` 113、`rtl.md` 72、`refs.md` 17）+ 3 个脚本（`snapshot.mjs`、`story.mjs`、`story-path.mjs`）+ 3 个测试文件。【源码】`git ls-files`
- 自我定位：把 vibecoded UI 改成 "a designed interface with its own character"，先找 slop，再 "finds a direction from the product itself"，按九个 pass 修（`SKILL.md:3`）。【源码】
- 两句话定义了它的世界观："Vibecoded UI fails in the same predictable ways… Unslopping fixes the craft and keeps the product."（`SKILL.md:15`）；"Removing slop is only half the job. A screen that is clean but could belong to any product is the next template. Every run ends with a screen that only this product could have."（`SKILL.md:17`）。【源码】
- 演进史（git）：首提交 `a0a9924`（2026-10-28）只有六个 pass + signs + tokens，**没有方向步骤**；次日 `98d8a0c`（2026-10-29）一次性加入 Direction、九 pass、"Template look"、换名测试、Character 禁词、"Do not fall back to the same look"（`git log -S` 对 "Template look"、"paper and ink"、"swapped the product name"、"clean, modern, sleek"、"same look for every product" 均只命中 `98d8a0c`）；`1d13095` 加入"有提问工具时通过工具问方向"。【源码】
  - 含义【推断】：方向与反模板是一天之内作为同一设计写下的，不是对用户反馈"趋同"的补丁；"swap one trend for another like glass, grain, noise or neon" 的禁令则从首提交就有（`a0a9924:skills/unslop/SKILL.md` "Do not" 节）。

---

## Q1 概念/方向的产生：在哪一步、由什么触发、什么格式、有没有多候选 / 淘汰第一联想 / 从真实素材推导

**位置与触发。** 方向是 "Run it" 的第 4 步，前置是第 1 步看屏（含截图或 `snapshot.mjs`）、第 2 步审计、第 3 步三档决策。【源码】`SKILL.md:35-44`。触发条件是**无条件**的：只要不是 "No slop" 档（第 3 档，`:43`）就要写；"Light slop" 档不发明新方向，"take the direction from the existing brand instead of inventing a new one"（`:42`）。

**格式与停止点。** "Write the five lines described below. Show the audit and the direction to the user and wait for their answer before editing, since changing the direction later means redoing everything… Skip the wait only when the user already said to just do it."（`SKILL.md:44`）。五行是：Product（一句话）/ Character（"Two or three concrete words"）/ World / Moments / Signature（`SKILL.md:58-62`）。写完后它是整个流程的锚：Checklist 第一项 "The direction is written and every pass follows it"（`:219`），报告必须含方向（`:47`），签名细节 "appears where it belongs and nowhere else"（`:153`）。【源码】

**来源约束 = 从真实素材推导。** 有，且是明确的指令：
- "Derive them from what the page says the product does and who it is for. Never from what is trending."（`SKILL.md:56`）
- World 的定义绑定到视觉决策："The place or material the product naturally belongs to… This world sets the tint of the neutrals, the accent and the visual."（`:60`）；Color pass 执行这一绑定："Build from one neutral ramp, tinted toward the world from the direction"（`:80`）、"If there is no real brand color, take the accent from the world"（`:85`）。
- 文案只许用页面已有事实："Headlines say what the product does for whom, in plain words, so they could not fit another product. Use the facts already on the page and do not invent new ones."（`:104`）；不可核实的声明要先问（`:111`）。
- 视觉从"证明标题的那一个瞬间"推导："Pick the one moment that proves the headline, not the whole app. A scheduling tool shows one week with a booked slot…"（`visuals.md:9`）；场景先写成一句话再生成（`visuals.md:10`）。
- 已有真品牌时保留并围绕它建方向；渐变/星光不算品牌（`SKILL.md:66`）。
- **注意**：unslop 是"改造既有屏幕"的工具（"Find the files that render it" `:35`；"Keep the sections and their order" `:127`），"真实素材"首先是**现有页面上的内容、功能、数据**。【源码】

**示例只给形状。** "The examples here only show the shape of an answer. Derive yours from the product in front of you, even when an example happens to fit."（`SKILL.md:64`）；`visuals.md:12` 同句；参考图 "Take their qualities, like composition, light, restraint and how the moment is placed, never their subject or layout"（`SKILL.md:164`、`refs.md:3`，后者还明说 "`unslop-dashboard-after` is the finished version of `examples/dashboard.html`, so when you unslop that example, find your own answer instead of rebuilding it"）。【源码】

**多候选：没有。** 全仓库没有"写出 N 个方向再选"的指令；`grep` 式核对：`SKILL.md`、`visuals.md`、`tokens.md` 中 "Pick one that fits the character, and keep it for the whole page"（`visuals.md:23`）、"Pick by the character in the direction"（`tokens.md:73`）都是单选语气。【源码】

**淘汰第一联想：没有显式机制。** 最接近的是三件事：(a) Character 禁词 "Words like clean, modern, sleek, minimal and premium are not allowed, because they describe every template"（`SKILL.md:59`）；(b) "even when an example happens to fit" 的告诫（`:64`）；(c) 事后终检换名测试（`:236`）。它们分别封堵"空洞词"、"抄范例"、"结果泛化"，**都不触及"第一个具体但俗套的联想"**（例如笔记应用→纸与墨）。【源码 + 推断】

**小结。** unslop 的方向产生 = "审计后、写码前、五行、停下等确认"；防默认靠"来源纪律（产品事实而非潮流）+ 禁空洞词 + 范例只给形状 + 事后换名测试"。没有生成期发散，没有候选比较，没有跨次去重。

---

## Q2 防趋同与防套路：禁用清单、套路库、自检测试；触发、判定、失败动作

### 2.1 禁用清单（slop 的定义）
- 定义方式是**症状→修复**的成对清单："Each line pairs the sign with its fix."（`signs.md:3`）。共 10 组 74 条 slop + 4 条 Template look：Surfaces and color 8（`signs.md:7-14`）、Type 6（`:18-23`）、Icons 5（`:27-31`）、Spacing 5（`:35-39`）、Copy 7（`:43-49`）、Components 9（`:53-61`）、Landing pages and heroes 9（`:65-73`）、Visuals 5（`:77-81`）、Motion 6（`:85-90`）、Right to left 14（`:96-109`）、Template look 4（`:115-118`）。【源码，逐条计数】
- 判定标准不是"丑"而是**"没人做决定"的痕迹**：数值任意（`mt-[13px]`，`:35`）、同列表行高不一（`:36`）、同色五个近似 tint（`:12`）、全都在强调（`:13`）、等宽等高同内容的卡片并排（`:59`）、能套任何产品的标题（`:66`）、全居中堆叠（`:69`）。【源码】
- 协议层另有 "Do not" 五条（`SKILL.md:209-215`），其中与趋同直接相关的两条："do not swap one trend for another like glass, grain, noise, neon or bento grids"（`:213`）；"Do not fall back to the same look for every product. The direction decides the palette tint, type and visual, not habit."（`:215`）。【源码】
- 词表类禁令：Character 禁词 5 个（`:59`）；hype 词 "supercharge, seamless, unlock, magic, revolutionize or game-changing, and no `AI-powered` on everything"（`:110`）；阿拉伯语 hype 词（`rtl.md:59`）；"Cairo or Tajawal on every element… are the Arabic equivalent of Inter that nobody chose"（`rtl.md:47`）。【源码】
- 视觉默认禁令："No glossy blobs, orbs, nebulas, chrome liquid, floating cubes, neon circuits, holograms, glowing brains, robots, rockets or crystal shapes"（`visuals.md:19`）；"Purple and blue glossy abstractions of any kind"（`visuals.md:38`）。【源码】

### 2.2 套路库（"体面的默认"）
- **有，且被明确区分为"不是 slop"**："## Template look — These are not slop, but they are what a cleaned up screen falls back to when nobody made a decision. Watch for them after the passes."（`signs.md:111-113`）。四条【源码】：
  1. "Pure grey #161616 page, Inter, white text and the old brand color on one button, on a product whose world is warm or bright → a ramp tinted toward the world and an accent from it"（`:115`）
  2. "A headline that would fit another product if you swapped the name → say what this product does, with its own nouns"（`:116`）
  3. "A hero visual that is an empty box or a generic picture → a product preview in code or an image from the world"（`:117`）
  4. "Every product getting the same layout, type and palette → let the direction choose"（`:118`）
- 同一概念在协议层的表述："A screen that is clean but could belong to any product is the next template"（`SKILL.md:17`）；"Everything stacked and centered is the template default"（`:130`）；"Cards of equal width side by side, each with the same kind of content, read as a template"（`:148`）。【源码】
- **覆盖范围的关键缺口**【推断，基于上述文本】：Template look #1 唯一的具体样本是"深灰 + Inter + 一个品牌色按钮"，修复方向是"向世界染色"；而"暖米色底 + 高对比衬线大标题 + 赭红/琥珀 accent"这一**同样体面的默认**既不在 Template look 里，反而被 tokens 当作合法起点（见 Q3、Q5）。换言之，unslop 的套路库对"冷调技术默认"有命名，对"暖调人文默认"没有。

### 2.3 自检测试
- **换名测试**（唯一的"反泛化"测试）："Template check. If you swapped the product name for another product's, would the screen still fit? If yes, push the direction harder in the copy, the visual and the signature detail"（`SKILL.md:236`）。【源码】
- **审计清单对照**："Run the checklist at the end of this file, render again and compare with the audit list. Anything still on the list gets fixed."（`:46`）。审计要求逐条带位置："list every sign you find, one line each with where it lives"（`:39`）。【源码】
- **图像的一次性判定**："Run once. Judge the result against the one sentence and the palette before trying again, and change the prompt rather than rerolling the same one."（`visuals.md:57`）。【源码】
- **没有**设计规则的脚本检测。三个脚本只做抓取与视频；`story.mjs:72-84` 有一段 lint，但只针对 story 文件的常见错误（swap 数、`9999px`、`100vh`、`data-slop` 数、`data-gap` 块数）。测试文件只测 CLI 参数与路径安全：`test/snapshot.test.mjs:41-104`、`test/story-path.test.mjs:25-65`、`test/story.test.mjs:35-87`。【源码】

### 2.4 触发 / 判定 / 失败动作（汇总）
| 机制 | 触发 | 判定方式 | 失败后动作 |
|---|---|---|---|
| slop 审计 | 每次运行第 2 步，无条件（`SKILL.md:39`） | 模型读代码/截图，逐条对 `signs.md`，写位置 | 进入三档决策（`:40-43`） |
| 三档决策 | 审计之后（`:40`） | "Read the audit honestly"；heavy/light/no slop 按症状数量与分布 | heavy 走全流程；light 只修审计项；no slop "suggest two or three small refinements at most… Never change a good screen just to make it different"（`:41-43`） |
| Template look | "after the passes"（`signs.md:113`） | 模型自判四条 | 无专门动作，落入换名测试与 "push the direction harder"（`SKILL.md:236`） |
| 换名测试 | Checklist 最后一项（`:236`） | 模型自答"换名还成立吗" | "push the direction harder in the copy, the visual and the signature detail" |
| Checklist | 九 pass 之后（`:46`） | 18 项逐条（`:219-236`） | "Anything still on the list gets fixed"；渲染上限 3 次（`:50`） |

**小结。** unslop 对"趋同"有两层防线——事前的来源纪律与禁词，事后的换名测试——中间没有"生成多个、淘汰、记录被淘汰者"的环节，也没有跨次运行的任何记忆。

---

## Q3 大胆而不俗：如何定义与操作"大胆"；"克制的平庸"是否被处理；有没有强度参数

**"大胆"的定义 = 丰富度的去向，不是强度。** "The difference between slop and craft is where the richness goes. Slop spreads color and effects over the chrome… Craft keeps the chrome quiet and puts the richness into one or two moments of content that people remember, like a rendered object, a beautiful chart or an image from the product's world."（`SKILL.md:19`）。"What good looks like" 五条之首："One bright element. Each screen has one polished thing that carries the color and the craft… Everything around it is quiet"（`:25`），其次 "Quiet chrome"（`:26`）、"A clear idea. You can say in one sentence what the visual shows and why it belongs to this product"（`:27`）。【源码】

**操作方式 = 预算制。**
- 允许丰富的地方：Moments（"One or two places where the screen gets rich color, material and detail, chosen from what the product shows" `:61`）；Color pass 的例外条款："The moments from the direction are the exception. Inside them color can be rich, several hues in a chart, a rendered object with real materials, an image with its own light, as long as it stays inside the world and each color means something."（`:84`）。【源码】
- 不允许丰富的地方：chrome "one accent, used rarely"（`:83`）；accent "covers a few percent of the screen"（`tokens.md:62`）；应用与仪表盘表面必须中性："A screen whose background reads as orange, brown, blue or green has gone too far. The world shows in the accent, the charts and the moments, not in the surfaces. Landing pages can tint their surfaces further toward the world."（`:81`）。【源码】
- 尺度上的"大胆"：hero 标题 56-72（`tokens.md:97`）；"The strongest landing hero is a scene"（`:129`）；"Vary the sizes… Give the grid a rhythm"（`:148`）；"Pick the chart type for the data"（`:149`）。【源码】
- "不俗"的边界：禁换潮流（`:213`）；视觉必须"shows something true"（`:158`）；参考图只取品质不取题材（`:164`）；effects "Use one only when it fits the character in the direction, on the main visual only, and never as decoration on other elements"（`effects.md:3`）。【源码】

**"克制的平庸"有没有被当作问题：有，但力度不对等。** 概念上被点名（`SKILL.md:17`、`signs.md:111-118`、`:215`），且与另一条原则存在张力："No slop… Never change a good screen just to make it different."（`:43`）。源码给出的裁决依据是 Template look 四条——"好"的定义包含"只此产品可有"。【源码】
- 力度不对等之处【推断】：loud 的替代潮流有专门禁令（glass/grain/noise/neon/bento，`:213`；`visuals.md:19`），quiet 的默认只有 4 行且 "Watch for them"（`signs.md:113`）没有配任何数值、脚本或示例图；而 `tokens.md` 的 Warm ramp 与 "Warm, friendly, human" 字体行恰恰是 quiet 默认的现成配方（见 Q5）。

**强度参数：没有。** 唯一的"档位"是三档决策（`SKILL.md:40-43`），它控制**改动范围**（heavy/light/no），不控制**表现强度**；"push the direction harder"（`:236`）没有任何量化（没有"accent 占比上限""字号上限"的对照档）。数值体系只有单一版本，没有 bold/quiet 两套 token。RTL 规则是唯一"覆盖 pass"的规则集："Where a rule here differs from the passes in the skill, this one wins"（`rtl.md:3`、`SKILL.md:39`）。【源码】

---

## Q4 视觉评审闭环：截图 / 评审 / 定位 / 修复的流程、输入输出、判定标准、轮次上限

**流程（源码顺序）。**
1. **看屏**："Find the files that render it. If you can run the app or open the file in a browser and take a screenshot, do it, so you judge what people see and not only the code."（`SKILL.md:35`）。只有链接：`snapshot.mjs <url> unslop/original.html`，并产出 `original.live.png`，"render the saved copy and compare the two before you start"；脚本会先滚动页面以捕获懒加载（`:36`；实现 `scripts/snapshot.mjs:65-76`）。只有截图：先重建为静态 HTML 当作原件（`:37`）。【源码】
2. **审计**：逐条带位置（`:39`）。
3. **方向 + 停**（`:44`）。
4. **九 pass**："Finish a pass across the whole screen before starting the next"（`:45`）。
5. **Check**：checklist + 再渲染 + 与审计清单对照（`:46`）。
6. **Report**：方向、每 pass 几行、图像 prompt（`:47`）。【源码】

**输入 / 输出。** 输入：代码文件、截图或 `live.png`、（RTL 时）`rtl.md`；输出：审计清单（sign + 位置）、五行方向、改后屏幕、报告。`snapshot.mjs` 支持给快照打 pass 标签（`<meta name="unslop-pass">`，`scripts/snapshot.mjs:6,182-187`），可用于按 pass 留对照图；但协议文本**没有要求**逐 pass 截图。【源码】

**判定标准。** 全部是散文：Checklist 18 项（`SKILL.md:219-236`，含 "Table row states read apart"、"Buttons share the control radius" 等具体项）、`signs.md` 的症状→修复对、`tokens.md` 的数值。没有 DOM 定位到发现的映射，"定位"只到"where it lives"一行。【源码】

**轮次上限。** "Keep a run quick. Render the screen to check it at most three times."（`:50`）；图像生成 "Run once"（`visuals.md:57`）；story 文件与视频检查不计入上限（`:206`）。【源码】

**与 unslop-report 的核对。** 报告对 `snapshot.mjs` 的描述（懒加载滚动、CSS/图片内联、scheme 冻结、live.png、无 Playwright 给安装命令即退出，`vismith/docs/research/unslop-report.md:47`）与源码一致：滚动 `:65-76`、内联 `:85-167`、scheme 冻结 `:170-179`、`live.png` `:192-193`、缺 Playwright `:53-54`。【源码】

**小结。** unslop 的闭环是"清单驱动的一次性闭环"：审计清单既是评审输出也是验收基线；上限靠渲染次数；没有任何自动比对（无像素 diff、无规则脚本）。

---

## Q5 风格 / 主题 / 材料的选择：候选集多大、怎么选、怎么避免每次选到同一个答案

**候选集（全部是固定的小集合）。**
| 维度 | 候选 | 出处 |
|---|---|---|
| 中性 ramp | 3：Graphite / Warm / Ink，各明暗两套 | `tokens.md:24-51` |
| accent 来源 | 3 族："Warm worlds suit amber, coral or ember orange. Cool worlds suit cobalt, teal or a clear sky blue. Natural worlds suit moss or sage." | `tokens.md:60` |
| 字体行 | 4 种 Character × 3 个界面族 + 搭档 | `tokens.md:75-80` |
| 视觉风格 | 7：Painted background art / Cinematic photo of one object / Soft stylized 3D / Product object render / Light and optics / Engraving or print / A code treatment over an image | `visuals.md:25-31` |
| moments 对象 | "These are kinds of objects, so using one that fits is fine"（rendered object、rich chart、small object from the world） | `SKILL.md:163` |
| 禁用 Character 词 | 5 | `SKILL.md:59` |

**怎么选。** 一律"按 Character 查表"："Pick by the character in the direction"（`tokens.md:73`）；"Choose type for the character in the direction, from the families in the tokens"（`SKILL.md:117`）；"Pick one that fits the character, and keep it for the whole page"（`visuals.md:23`）；ramp："For landing pages pick the ramp whose tint matches the world in the direction. Warm suits paper, wood, food, craft and anything human. Ink suits night, sky, water and anything technical."（`tokens.md:26`）。【源码】

**怎么避免同一答案：只有告诫，没有机制。** "These are starting points, not a house style, so let the direction move them"（`tokens.md:3`）；示例只给形状（`SKILL.md:64`、`visuals.md:12`）；"not habit"（`SKILL.md:215`）；换名测试（`:236`）。没有"排除上次用过的 ramp/字体行"的记录，没有随机或轮换，没有候选间的比较。【源码】

**候选集本身就是吸引导体【推断，依据下列源码】。**
- 范例 World 直接指向纸墨："A note app lives near paper and ink, a monitoring tool near instruments and night shifts, a travel app near maps and window light."（`SKILL.md:60`）。
- Warm 路线一步步落到"暖纸 + 衬线 + 赭/琥珀"：Warm light 页面底 `#f7f4ee`（`tokens.md:45`）、主文 `#1f1b16`（`:49`）；"Warm, friendly, human → Instrument Sans, DM Sans, Figtree → Instrument Serif or Newsreader for the hero headline only"（`:78`）；"Editorial, literary, crafted → … Newsreader, Instrument Serif or Fraunces for headlines"（`:79`）；accent "amber, coral or ember orange"（`:60`）。
- 作者范例与参考图的口味也偏向这一族：场景范例里 "A meditation app → a single cup of tea steaming on a windowsill at first light"、"A language learning app → a stack of handwritten flashcards on a café table in afternoon sun"（`visuals.md:15,17`）；参考图 `beacon-engraving.webp` "one blue engraving of a lighthouse… with a serif headline in the same ink"（`refs.md:9`）。
- 因此：只要模型把产品读成 "warm, human / editorial"（消费级与创意类产品最常见的读法），查表结果就是 Warm ramp + 衬线标题 + 暖 accent——与你们三次复现的"纸 + 墨 + 朱砂 + 衬线大标题"同构。这是**我的推断**，仓库内没有多次运行的产物可供直接比对（只有一张 `unslop-dashboard-after`、一张 `unslop-hero-after`，`refs.md:7-8`）。

---

## Q6 知识如何被"用进"设计：强制引用、输出格式约束、校验步骤

**没有检索，靠"必读 + 必写 + 顺序"把散文知识压进产出。**【源码】
- **必读**：每 pass 段内直接写入关键数值，并统一指向 `tokens.md`："Exact values for every pass live in references/tokens.md"（`SKILL.md:52`）；Visuals pass 前必须看 `refs.md`（`:164`）并在动手前读 `visuals.md`（`:166`）；RTL 屏先读 `rtl.md` 且其规则优先（`:39`、`rtl.md:3`）。
- **必写（输出格式约束）**：审计"one line each with where it lives"（`:39`）；五行方向先于任何编辑并停下（`:44`）；报告含方向、每 pass 变化、图像 prompt（`:47`）；场景先写成一句话（`visuals.md:10`）。
- **顺序即约束**："Spacing comes first because everything else reads differently once the rhythm is right. Copy comes before type and layout because the length of the headline decides its size and where it sits. Visuals and motion come last because they should fit a screen that already works without them."（`SKILL.md:45`）。
- **校验步骤**：Checklist 第一项绑定方向（`:219`）；其余 17 项逐条对应各 pass 的硬规则（`:220-236`）。图像生成要先给用户看 prompt/model/size 并征得同意（`visuals.md:56`），结果要对"那一句 + 调色板"判定（`:57`）。
- **没有**"引用了哪条知识"的要求，没有机器校验，没有设计规则的测试（见 Q2.3）。

**小结。** unslop 的"用进"= 把知识写成流程本身（每 pass 一段、数值内嵌、方向前置且停等、清单回扣方向），代价是依赖模型自觉；它的优势是上下文极短（单文件 + 6 份短参考），不存在"检索不到"的问题。

---

## Q7 对照 Vismith：被遗漏 / 低估的机制，与可直接落地的改进项

### 7.1 对照表
| 机制 | unslop 源码 | Vismith 现状 | 状态 |
|---|---|---|---|
| "体面的默认"清单 Template look | `signs.md:111-118`；`SKILL.md:17,215` | 两条改编条目均无此节（`vismith/assets/knowledge/slop-signs-visual.md:14-28`、`slop-signs-copy-hero.md:12-21`）；`critique.md` §2 无对应项（`vismith/references/critique.md:18-27`） | **遗漏** |
| Character 禁词（clean/modern/sleek/minimal/premium） | `SKILL.md:59` | `generate.md:8` 写"性格 3 词（来自 brand.personality 或类别默认）"，无禁词，且回退到"类别默认" | **遗漏 + 反向** |
| World = 材料/场所，决定中性色 tint、accent、视觉 | `SKILL.md:60,80,85` | `generate.md:9` 改成"内容与数据的质感（真实数据示例、图表、空态）"，与颜色/accent 的绑定消失 | **语义漂移** |
| Moments = 1-2 处丰富度预算 | `SKILL.md:19,61,84` | `generate.md:10` 改成"关键交互瞬间（首屏、保存、异常）"；"一屏一亮点"只在 `playbook-creative.md:14-15`（仅 creative 类别） | **语义漂移** |
| 方向后停等确认 | `SKILL.md:44` | `generate.md:12` "默认继续，重大分歧再返工" | **低估** |
| 换名测试作终检 | `SKILL.md:236` | 只在知识条目里（`playbook-marketing-site.md:17`、`uu-style-matching.md:19`、`slop-signs-copy-hero.md:17`），`generate.md §5` 与 `critique.md` 都没有 | **未进协议** |
| "不从潮流 / 不凭习惯 / 不换潮流" | `SKILL.md:56,213,215` | 无对应；`SKILL.md:36` "defaults, not bans：类别默认风格是起点" 与 `uu-style-matching.md:12` "先取产品类型的安全默认" 是相反取向 | **遗漏** |
| 真品牌优先，渐变不算品牌 | `SKILL.md:66`、`tokens.md:59` | `tokens-starting-values.md:19` 有"紫蓝渐变不是品牌色"，但 `generate.md` 无"已有品牌则保留"的规则 | **部分** |
| 三档决策（heavy/light/no） | `SKILL.md:40-43` | `refine.md:9-13` 已吸收（heavy/light/no-change） | **已吸收**（但判档依据见 7.2-4） |
| 审计清单带位置 + 回扣对照 | `SKILL.md:39,46` | `critique.md:26` 输出"发现｜证据｜置信度｜建议"类似；但 `generate.md §5` 只有 checks + 功能清单，无"设计审计清单" | **部分** |
| 渲染次数上限 / 截图对照 | `SKILL.md:50`、`snapshot.mjs` | `critique.md:29-30` 视觉层为 v0.3 占位；`redesign.md:12` 截图留档 | **占位** |
| 等宽等高同内容卡片 = 模板 | `SKILL.md:148`、`signs.md:59` | 无 | **遗漏** |
| 字体族按 Character 查表 | `tokens.md:71-82` | `tokens-starting-values.md` 未收字体表；`contract.template.json:35-36` 默认 body/display 都是 Inter（即 unslop 的 Template look #1，`signs.md:115`） | **未吸收（但默认种子本身是"干净默认"）** |
| anti-slop 静态规则 | 无（全散文） | `checks.mjs:331-333` 仅 CHK-01..10；`slop-signs-visual.md:9` 的 scope_note 写"v0.2 起进入 checks 规则"但未实现（`checks.mjs` 中无 gradient/emoji/hype/字重规则；`:292` 的 `motionRe` 只服务 CHK-08 reduced-motion） | **声称已做、实际未做** |
| 跨次运行去重 | 无 | `hm-signature-variety.md:17-21`（来自 hallmark）有镜像测试与六轴指纹，但 `product_types` 仅 marketing-site/creative/consumer-app，且 `generate.md §1` 未引用；`memory.md:15` 默认不加载 decisions 全文 | **低估**（机制在库里、不在流程里） |

### 7.2 可直接落地的改进项（每项：文件 / 改成什么 / 预期 / 依据）

1. **`vismith/references/generate.md` §1 —— 方向改为"三候选 + 弃用第一联想"。**
   改成：写出 **3 个 World**，要求分属不同材料族（例如"印刷品/纸墨"、"仪器/夜班"、"地图/窗光"三类不得重复出现两次以上），每条后括注它由 brief 里哪个具体名词推出；**显式写出第一联想并标注"已弃用"或"仅作对照"**；Character 禁用 clean/modern/sleek/minimal/premium 及中文等价（简洁/现代/精致/极简/高级），删除"或类别默认"；Moments 改回"1-2 处允许丰富色彩/材质/细节的位置，选自产品所展示的东西"，交互瞬间另起一行。预期：阻断"五行固化第一联想"；把"体面的默认"从默认路径上挪开。依据：禁词与 Moments/World 定义为**源码**（`SKILL.md:59-61`）；"三候选 + 弃用标注"为**推断**（unslop 无此机制），可借用 `contract.md:13` 已有的"2-3 个方向选项"格式但去掉"默认推荐"。

2. **`vismith/references/generate.md` §1 末尾与 §5 —— 加入换名测试与 Template look 对照。**
   改成：§1 末尾加"换名测试：把产品名换成同类另一产品，五行仍成立 → 重写 World 与 Signature"；§5 加"对照 `slop-template-look`（见第 3 项）逐条自检，并写明每条通过/不通过"。预期：把 unslop 唯一的反泛化测试从知识层提到协议层。依据：**源码** `SKILL.md:236`、`signs.md:113,116`。

3. **`vismith/assets/knowledge/` 新增 `slop-template-look.md`（CC BY 4.0，署名 + 标注修改，登记 SOURCES.md）。**
   内容：`signs.md:115-118` 四条 + `SKILL.md:17,213,215` 的禁令与趋势名单；并**追加一条 Vismith 自有观察**（标注 original）："暖米色底 + 高对比衬线大标题 + 赭红/琥珀 accent（纸 + 墨 + 朱砂）"为已复现三次的默认，出现即视为 Template look。`product_types` 覆盖全部六类。预期：填补"slop-signs-*"只反"丑 AI 风"不反"体面默认"的空档。依据：四条为**源码**；第五条为**推断**（来自你们的对照实验，仓库内无记录）。

4. **`vismith/references/critique.md` §2 与 `refine.md` §2 —— 把"方向特异性"纳入判定。**
   改成：critique §2 增加两项"方向一致性（每 pass 是否服从五行）"与"换名测试"；`refine.md:13` "判档依据：checks 输出 + 契约偏离度" 改为 "checks 输出 + 契约偏离度 + 方向特异性（换名测试/Template look）"。预期：避免"全部 CHK 通过的泛化页面"被判为 no-change/"已经很好"（`refine.md:12`）。依据：**推断**；源码根据是 unslop 把"clean but could belong to any product"明确定性为问题（`SKILL.md:17`），而 Vismith 的判档输入里没有任何能看见它的信号。

5. **`vismith/references/generate.md` §1 —— 跨次去重：读取最近 3 条方向记录。**
   改成：写候选前读 `decisions.log.md` 最近 3 条"方向"行，提取 ramp / accent 族 / 字体行 / Signature 四轴；当前候选与其重叠 ≥2 轴则换一个 World，并在 decisions 行的"替代方案"列写明被弃用的候选。预期：把 `hm-signature-variety.md:18,21` 的六轴指纹落成最小版本，解决"同一模型反复生成必然收敛"（该条 `:12` 原话）。依据：机制为 **hallmark 条目 + 推断**；unslop 侧的动机是 `SKILL.md:215`（"not habit"）但**无实现**。注意与 `memory.md:15` "不加载 decisions 全文"不冲突——只读最近 3 条。

6. **`vismith/assets/templates/contract.template.json` + `assets/contract.schema.json` —— 让方向可被机器读到。**
   改成：`style.direction`（当前单字符串，schema `:64-76`）扩为对象 `product/character/world/moments/signature/rejected[]`，或在 `brand.personality: []` 旁新增 `style.direction_lines`；模板默认 token（Inter + `#2563EB`，`:19-45`）加注"占位默认 = unslop Template look #1，入契约前必须替换"。预期：critique 与 checks 将来能对"方向是否被遵守"做确定性检查（如 Signature 元素是否出现且只出现一次）。依据：**推断**；Template look #1 的定义为**源码**（`signs.md:115`）。

7. **`vismith/scripts/checks.mjs` —— 新增 anti-slop 启发式规则（warning，不作 error）。**
   改成：CHK-11 渐变文字（`bg-clip-text` / `background-clip: text`）、彩色 glow（shadow 含非中性 rgb）、emoji 出现在 JSX 文本、`font-extrabold`/`font-black`/`font-weight >= 700`、大写 + `tracking-wide`、hype 词表（可复用 `slop-signs-copy-hero.md:15` 的词）；全部 `confidence: 'heuristic'`，与 `SKILL.md:36` "defaults, not bans" 及铁律 4 一致。预期：兑现 `slop-signs-visual.md:9` 的承诺，让 critique §1 能看见"丑 AI 风"。依据：症状定义为**源码**（`signs.md:8,9,18,19,27,47`）；落成脚本是**推断**，且 `unslop-report.md:38` 已提过但未实施。

8. **`vismith/assets/knowledge/slop-signs-visual.md:9` —— 修正失实的 scope_note。**
   改成：把"v0.2 起进入 checks 规则"改为"尚未脚本化，终检人工对照"（或在第 7 项落地后再改回）。预期：避免检索到该条时误以为已有确定性检查。依据：**源码**（`checks.mjs:331-333` 的规则表）。

9. **`vismith/references/generate.md` §5 —— 有浏览器时的最小视觉闭环。**
   改成：宿主可截图时，交付前对首页与首个数据区各截一张，对照 §1 的五行与 §5 的 Template look 清单逐条标"通过/未通过"；无浏览器则按铁律 5 声明未做。预期：补上 `critique.md:29-30` 占位期间 generate 阶段完全无视觉验证的空档；上限沿用 unslop 的"至多 3 次"思想（`SKILL.md:50`）。依据：**推断**；源码根据是 `SKILL.md:35,46,50`。

---

## 来源冲突与倾向

1. **症状条数。** `unslop-report.md:38` 写 "~90 条 sign→fix"；逐行计数为 74 条 slop + 4 条 Template look = 78（分组见 Q2.1）。倾向：以源码计数为准；差异不影响结论，但说明"Template look"在报告写作时未单独计入。
2. **"pass 间 checklist"。** `unslop-report.md:46` 写 "九 pass 顺序 + pass 间 checklist"；源码只有一份末尾 Checklist（`SKILL.md:217-236`），且 `:46` 明说在九 pass 之后运行。倾向：源码；报告此处不准确。
3. **吸收映射 vs 实际落地。** `unslop-report.md:38-40` 把 signs → CHK、禁词表 → critique、换名测试 → Verify 列为映射；Vismith 实际：`checks.mjs` 无 anti-slop 规则，`critique.md` 无禁词与换名项（见 7.1）。倾向：以 Vismith 当前文件为准；报告写的是计划而非状态。`unslop-report.md:39` 提到的"禁词表"在源码中确实存在（`SKILL.md:59,110`），报告本身无误，是落地时漏掉。
4. **知识条目自述。** `slop-signs-visual.md:9` 称 "v0.2 起进入 checks 规则"，与 `checks.mjs` 不符（见 7.1 末行）。倾向：源码；该 scope_note 失实。
5. **unslop 内部张力。** `SKILL.md:43` "Never change a good screen just to make it different" vs `SKILL.md:17` "clean but could belong to any product is the next template"。源码给的裁决：Template look 四条定义"什么叫其实不好"（`signs.md:113`），换名测试决定是否 "push harder"（`:236`）。倾向：两者并存——"不改"只适用于换名测试也通过的好屏幕。

---

## 未证实（无 primary source）

- **unslop 自身在多次运行下也会收敛到"暖纸 + 衬线 + 赭/琥珀"**：仓库内只有单次产物（`refs.md:7-11` 五张参考图），没有多次运行的对照；Q5 的"吸引导体"是从 tokens 结构、范例与参考图口味推出的，不是实测。
- **你们三次复现的"纸 + 墨 + 朱砂"由 Vismith 哪一行直接导致**：我没有重跑实验；7.1 把 `generate.md:8-10` 的回退与语义漂移列为"放大器"是推断。Vismith 知识库文本中没有"衬线/纸/墨"的种子（全库 grep 仅命中 `hm-theme-material.md:12,16` 的"纸面/墨色/衬线标题"描述与 `tokens-starting-values.md:16,19` 的 warm ramp / 琥珀珊瑚映射），所以种子更可能来自模型自身第一联想 + `tokens-starting-values.md` 的暖色路径，而非某条明文。
- **"三候选 + 弃用第一联想"能降低趋同**：unslop 没有此机制可对照，属于设计假设，需用你们现有的对照实验（同题三 seed）验证。
- **任何关于 unslop 用户反馈、传播效果、作者意图的说法**：仅 git 提交信息与 README 自述（`README.md:7,78`）可用，未采信外部评论。

---

## 未解问题（需要人判断）

1. **是否放弃"类别默认"作为风格的起点。** `vismith/SKILL.md:36` "defaults, not bans" 与 `uu-style-matching.md:12` "先取产品类型的安全默认"是 Vismith 的产品取向（安全、可预期）；它与防趋同在结构上对立。改到什么程度（只改 Character 的回退，还是连 tokens 默认也要求"非默认起步"）是产品决策。
2. **停等 vs 默认继续。** `generate.md:12` 的"默认继续"是延迟取舍；unslop 选择硬停（`SKILL.md:44`）。若采纳第 1 项的三候选，是否同时改为硬停，需要你们决定延迟预算。
3. **禁词的范围。** unslop 只禁 5 个英文词；中文等价（简洁/现代/精致/极简/高级）是否够、"温暖""克制""人文"这类同样高频的词是否也该禁，需要人来划线。
4. **"好"由谁定义。** unslop 把裁决交给换名测试；但"换名仍成立"对某些工具型产品（后台、表格）可能是合理结果（它们本来就该相似）。是否按类别豁免（如 admin-console/data-intensive 不做换名测试）需人判断。
5. **anti-slop 规则的严重度。** 第 7 项建议全部 warning/heuristic，与铁律 4 一致；但若希望 critique 能"报错"，需决定哪些是 error。
6. **契约 schema 变更的版本策略。** 第 6 项改 `style.direction` 类型会影响既有 `.vismith/contract.json`，需要 `version` 升级与迁移规则。
7. **署名。** 第 3 项新条目改编自 `signs.md`，须按 `SOURCES.md:8` 保留 CC BY 4.0 署名与"有修改"标注（现有四条 unslop 条目已是此格式，`SOURCES.md:15-18`）。
