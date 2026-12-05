# hallmark 深读：设计方向怎么产生、怎么防趋同、怎么大胆而不俗、视觉评审怎么闭环（对照 Vismith）

> 上游：`C:\Works\PubProj\hallmark` @ **`04977e1`**（完整 `04977e15f3dfd6ee4b74c887dac3eb52665d6c92`，2026-11-11 "ci: run every test file in one step"），工作区干净。
> 所有行号基于该提交。路径缩写：`H/` = `skills/hallmark/`，`H/eval/` = `eval/`（上游根下），`V/` = 本仓库 `vismith/`。
> 标记：**【源码】** 仓库文件/脚本/测试原文；**【实测】** 本次在本机运行只读命令得到的结果；**【推断】** 我的判断，源码没有明说。
> 方法：先读源码、自带 references、命令 prompt、测试、eval 脚本；最后读 `docs/research/hallmark-report.md` 查漏（见 §8）。

## TL;DR

1. hallmark 的默认路径**不让模型"想方向"**：主题由脚本从 50 个"材料"里发 3 张（关键词打分、排除最近 3 次主题与上一次三轴、三候选两两不同轴），结构由 `draw` 按访客 job 表随机发牌并排除最近 3 次；模型只做"看三张图，选一张，说为什么"。
2. 真正的"放下第一联想、画三个方向再选"只存在于 **opt-in 的 custom 路径**（`direction.md:19-20`），并用 **gate 65 点名封杀"奶白纸 + 高对比衬线 + 陶土色"**——正是 Vismith 三次复现的那套；Vismith 知识库里没有这条规则，`checks.mjs` 也没有对应检查。
3. "大胆"是被**声明并带数值**的 posture（restrained / committed / full-palette / drenched；accent <5%，渲染层 >8% 即 FAIL），目录 50 个主题里 32 个不是 restrained；"平庸的克制"被当作**独立的失败类**（77 薄区块 / 79 空带 / 81 空图，"Full is the floor"）。
4. 评审是**两次无上下文评审**（hero / finish）：首词裁决、最多 5/8 条、只定位不修、修复后自评 resolved、轮次预算 1+1；渲染层把词量、折叠线、accent 占比变成可计算阈值。
5. Vismith 漏掉的是：三候选 + 淘汰理由、gate 65、写码前的六轴自评、posture 数值、进协议的镜像测试、可对照的结构化构建日志（`memory.md:15` 明确不加载）、新上下文评审协议；而且路由表给 creative 的检索词"方向 signature"**实测命中的是 rtl-basics 等无关条目**，方向知识根本到不了模型眼前。

---

## Q1 概念/方向的产生：在哪一步、什么触发、什么格式、有没有多候选/淘汰第一联想/从素材推世界

### 1.1 位置与触发

- 【源码】流程共 8 步（0–7）：Pre-flight → Ask once → Shape → Direction → Load → Picks → Build → Sweep（`H/SKILL.md:41-48`）。"方向"不是一步，而是被拆到 **1（问）→ 2（成形）→ 3（定向）→ 5（复述）** 四步里，由用户提示词触发；每次构建必走。
- 【源码】Step 1 "Ask once"：对五个词的提示词也只问一条消息（`H/SKILL.md:62`），其中对气质的要求是**取极端**，并且不许给默认词：
  > *4. **Tone**: pick an extreme (editorial, brutalist, soft, utilitarian, luxury, playful, technical, austere); "clean and modern" is not a tone. Plus the vibe in 4 to 8 words and an anchor colour if you have one.*（`H/SKILL.md:64`）
- 【源码】用户跳过或无人可问（headless/批处理）时不追问：推断出来、在回复顶部一行说明推断、写进 stamp；**事实永不推断**（`H/SKILL.md:66`）。genre 静默判定（`H/SKILL.md:68`），且"Once a theme is dealt, its genre wins"。
- 【源码】Step 2 "Material first"：先用一行列素材清单——*real*（提示词与项目给出的每个具体物）/ *pictures*（页面展示什么、每张从哪来）/ *absent*（不会有的一切证明），"The shape follows it"（`H/SKILL.md:74`）。再点名访客 job 并读 `anatomy.md`（`H/SKILL.md:76`）。

### 1.2 输出格式

- 【源码】方向的唯一复述是 **Picks block**（Markdown，`H/SKILL.md:112-125`）：Shape / Theme / Chrome / Hero / Signature / Sections / Material / Sweep 八行，是"The run's only recital of its decisions, and the user's redirect window"（`:112`）。custom 路径把 Shape、Theme 两行换成 **Idea**（一句话）与 **Look**（ground, ink, accent and faces, each with where it came from）（`H/direction.md:51`）。
- 【源码】机器可读的是 CSS 首行的 **stamp**（`H/SKILL.md:138`），字段由 `theme.mjs scaffold` 打出骨架（`H/scripts/theme.mjs:556-562`）。

### 1.3 多候选：有，但只在"材料"和"结构"上，不在"想法"上

**(a) 主题发牌：3 个候选，脚本生成，带去重与淘汰规则**

- 【源码】默认路径"Everything else deals a theme"，命令 `theme.mjs deal --genre <g> --prompt "<the prompt>"`：
  > *It deals three themes that fit the prompt and clear the log. Look at the three pictures, pick the one whose material can carry the prompt (motion, photographs, code), say which and why, and load only `references/themes/<slug>.md`. Re-deal only when asked (`--reroll 1`).*（`H/SKILL.md:98`）
- 【源码】`deal()` 的评分与排除（`H/scripts/theme.mjs:221-268`）：
  - 关键词命中按文档频率加权：`fit += d <= 2 ? 3 : d <= 4 ? 2 : 1`（`:243`，稀有词分高）；genre 一致 +2，否则 −1（`:244`）。
  - `blocked`：最近 3 条日志用过的主题名，或上一次构建的三轴 `paper/display/accent` 与之相同（`:229-231, 245`）；`sibling`：最近 3 条里出现过同三轴则 −1（`:246-247`）。
  - `pickFrom()`（`:129-146`）：先取最高分；第二个候选要求**纸面明暗带不同且三轴不同**、分差不超过 2；第三个要求与已选的每个三轴都不同。
  - 随机种子 = `提示词前 4 词 + sha1 前缀` · `项目盐` · `日期`（`:234-236`）；项目盐写在 `.hallmark/salt`，让"两个项目同一天对同一提示词拿到不同的手牌"，同一项目同一天拿回同一手牌，reroll 才前进（`:148-153`）。`--reroll N` 会把前 N 手全部排除（`:251-257`；测试 `H/scripts/reroll-exhaustion.test.mjs:31-41` 断言下一手与上一手无重复）。
- 【实测】`references/themes/index.json` 共 **50** 个主题（md 与 jpg 各 50）。
- 【推断】这是"淘汰第一联想"的**替代式**做法：不是让模型列出并否决自己的第一反应，而是把"材料"这个最容易被第一联想占据的决策从模型手里拿走，模型只剩在三张已去重的牌里做选择并给理由。

**(b) 结构发牌 `draw`：形状 / hero 姿态 / 导航 / 页脚 / 首区块 / 两个本次不用的构图 / hero 领衔物**

- 【源码】`H/SKILL.md:80`：
  > *... it deals a shape, the hero posture, the nav, the footer, the first section, where the action sits, two compositions to leave out and what the hero leads with. Take it unless the material refuses a pick, and name any swap in the Picks block: one prompt in one theme, built twice, makes two pages.*
- 【源码】`draw()`（`H/scripts/theme.mjs:182-219`）：候选表 `DRAW` 按素材类型（photo/product/words）与 10 个 job 分表（`:158-181`）；`near()` 把**最近 1–3 条日志**里出现过的形状、hero、导航、页脚排除（`:193-203`），上一次构建的首区块也排除（`:207-208`），并排除**该主题自带样张里已用过的形状与 hero**（`pictured` 字段，`:189-191, 195`）。种子每次随机，`--seed` 可复现（`:185`）。
- 【源码】没有 Node 时退化为手选：从 `index.json` 里挑并 stamp `deal: manual`（`H/SKILL.md:98`）。

**(c) 镜像测试（单次构建内唯一不依赖日志的反第一联想检查）**

- 【源码】`H/SKILL.md:80`：
  > ***Mirror test:** would a neighbouring prompt in the same category get this exact combination? If yes, change one decision and say which.*
- 【源码】`macrostructures.md:3`：21 个形状是"a vocabulary, not a menu ... reaching in here first and building whatever comes back is how twenty-one shapes collapse into the same three"；手选时"the last three shapes are excluded ... pick the one most distant from the logged shapes, and check the mirror test"（`:75-76`）。

**(d) "放下第一稿、画三个方向、选设计总监会力争的那个"——只在 custom 路径**

- 【源码】custom 是 opt-in："Silence never takes this route"（`H/SKILL.md:91`；`H/direction.md:3`：只在用户说 custom / "bespoke" / "no theme" / "a world of its own" / "derive it" 时进入；有 `design.md`、真实品牌、组件 scope、`--fast` 时不进入）。
- 【源码】`H/direction.md:18-22`：
  > *1. **Learn the subject.** What only this client has ...*
  > *2. **Set aside the page you would make anyway.** Picture the page this prompt gets without trying, and its obvious twist; neither ships. Yours is usually a split hero with the head on the left and a picture on the right, three numbered steps, rows of label and value between hairlines, a closing band with a form, a dark footer under a huge wordmark, small grey labels, and a pale ground with one careful accent. Two of those in one plan means the plan is the template: start again from the idea.*
  > *3. **Go wide, then choose.** Sketch three directions as far apart as you can make them, two lines each: the idea, how the page is built, how it looks. Build the one a design lead would fight for, never the safest; borrow from the other two only what makes it stronger.*
  > *4. **Let the idea run the page.** ... an idea that stops at the hero is a template with a good hero.*
- 【源码】custom 的自检工具：`theme.mjs check --axes "<paper>/<display>/<accent>" | --face | --hue`，对目录主题与日志查重，输出 `near:` / `collision:` / `recent:` 并要求"look at references/themes/<slug>.jpg beside your plan and move an axis only if the two would read alike"（`H/scripts/theme.mjs:275-308`；`H/direction.md:49-50`）。
- 【推断】这正是父任务描述里 Vismith 缺失的那一步；hallmark 自己把它放在**例外路径**上——因为默认路径已由发牌把第一联想挤走，只有自由发挥时才需要用文字去对抗它。

**(e) 像素级双候选（可选，需 `TOGETHER_API_KEY`）**

- 【源码】`H/comp.md:24`："Two comps, three when the direction genuinely forks. One is not a choice and four is a shopping trip."；`:34`："**Vary the comps on one axis only.**"；提示词"built from the Picks block and the stamp's idea or theme line, not from the prompt. A prompt that reads like the prompt produces the category default in pixels"（`:30`）；用户不选则不往下建（`:42`）；复刻自检三问 Mass / Interval / Entry（`:54-59`），因为"A model reliably believes its recreation succeeded when it did not"（`:50`）。

### 1.4 "世界"从哪里来

- 【源码】不是一段自由散文，而是四个**各自有来源的槽**：世界质感 ← 主题材料（发牌，"A theme is a material, not a plan" `H/SKILL.md:100`）+ 素材清单 + 图片优先级（用户图 > 真实产品截图 > 构建的产品 > 图库 > 生成图 > 纯排版，`H/imagery.md:7-14`）；性格 ← genre（静默判定）+ 用户给的极端气质词 + 主题 Voice；结构 ← job 解剖（`H/anatomy.md:3` "Drawn from the homepages of about fifty real independent sites"）；签名 ← "the prompt's strongest real thing shown at its best"（`H/SKILL.md:82`），且必须在第一屏。
- 【源码】提示词没给某区块的内容时，建**样本**而非事实："A sample shows the shape of the real thing; it never states a fact a visitor could take as true"（`H/anatomy.md:5`）。
- 【源码】"Idea" 这一句只在 custom 上出现（`H/SKILL.md:561` 的 stamp 骨架：`theme: custom · idea: "<one sentence>" · vibe: "<4 to 8 words>"`）。

**小结**：hallmark 把"方向"拆成可外部供给的部件，**没有**一个让模型"从零想一个世界"的默认步骤；有外部输入时先问（取极端），无外部输入时由随机数替它选，用户只在 Picks block 处有一次改向窗口。

---

## Q2 防趋同与防套路：禁用清单、套路库、自检测试、触发/判定/失败动作

### 2.1 禁用清单（三层）

- **Floor 16 条**，不可豁免（`H/SKILL.md:16-35`），含：紫→蓝渐变、卡中卡、emoji 当图标、手画浏览器窗（`:30`）；眉题与字距大写/小型大写标签（`:28`）；中点串、粘箭头、装饰状态点（`:29`）；编造指标/证言/logo 墙（`:27`）。
- **gates 表**：单一真源 `H/references/gates.md`（39KB，每条一行 Gate|Tier|Class|The tell|The fix；`:3`），sloplint 的派生表由 refcheck 校验与之一致。分级（`:9-12`）：Floor（"no admired page breaks it on purpose" 或 house rule：54/58/63/67）/ Reflex（模型惯性，可留痕豁免）/ Finish（工艺细节，只作答不阻塞）/ Ledger（重复的记账，32）。
- **"Spent"清单（custom 专用）**（`H/direction.md:26-32`）：
  > *cream, off-white or beige paper with a high-contrast serif and a clay accent (65); near-black with one neon accent; a pale ground with one timid accent; purple into blue (2a); a hue picked for the category, such as blue for software or green for health*
- **字体两层清单**（`H/fonts.md:13, 15`）：Banned as a default（Inter, Roboto, Open Sans, Poppins, Lato, ... 作 display）与 **Saturated**（"fine faces, but the first answer, so they want an argument in the Picks block"：Playfair Display, Cormorant Garamond, DM Serif Display, Fraunces, Instrument Serif, Space Grotesk, Bebas Neue ... 作 display）。
- **按症状的"模型惯性"清单**（`H/flow.md:121`）与各 genre 的 "Refused here"（如 `H/genres/editorial.md:18`）。

### 2.2 套路库

- 21 个 macrostructures + 六轴 fingerprint（标题位置 / 正文构图 / 分隔语言 / 按钮语气 / 图片处理 / 显现模式，`H/macrostructures.md:82-96`）；SaaS "section deck"（`H/macrostructures.md:33-63`，"Every deal deviates twice" `:59`）；job 解剖里点名的默认套路"text beside a picture, a figure row, three steps, an email band"（`H/anatomy.md:3`）；页面收尾的五种真实顺序与"邮件订阅只是五分之一"（`H/anatomy.md:69-71`）。

### 2.3 自检测试：触发、判定、失败动作

| 机制 | 触发 | 判定 | 失败后动作 | 引用 |
|---|---|---|---|---|
| sloplint 静态层（M） | 每次构建必跑（Floor 16） | 规则表派生 | FAIL 不可交付 | `H/SKILL.md:35` |
| 渲染层（R） | `--render` / `--url` | accent 占比：>5% WARN、>8% FAIL（atmospheric 20/30），**仅在 posture=restrained 时检查**；单屏词数 >95 FAIL（约 80 为预算）；1280×800 折叠线；160px 空带 | 同上 | `H/scripts/sloplint-render.mjs:630, 677-685, 806, 524-532, 968` |
| 评审类（J） | Step 7 读 `gates.md` §5 | gate 8/32：读 `.hallmark/log.json` 最新在前，"The page's shape must differ from the last three"；六轴共享不得超过三轴 | 换构图或顺序，在 stamp 写 delta | `H/gates.md:91, 171, 187`；`H/macrostructures.md:96` |
| 写码前六轴自评 | sweep 之前 | P/H/E/S/R/V 各 1–5，**任一 <3 先返工** | 写明最弱轴与已采取的修法 | `H/gates.md:34-47` |
| 发牌排除 | 每次 deal / draw | 最近 3 条日志 + 主题样张 | 自动换牌；换牌理由写进 Picks | `H/scripts/theme.mjs:193-203, 229-247` |
| 镜像测试 | Step 2 | 同类相邻需求会得到同一组合吗 | 换一个决定并说明 | `H/SKILL.md:80` |
| 豁免机器复核 | stamp 里写 `waive` | 三字段；理由 <24 字符、模板话、与页面无共词、与另一条豁免逐字相同 → REJECTED；guard 由脚本重推导 | 修或满足 guard | `H/scripts/sloplint.mjs:961-981, 883-888` |
| house style 提示 | 单次构建豁免的不同 gate >3 | NOTE："that is a house style, not a set of exceptions" | 锁进 design.md | `H/scripts/sloplint.mjs:874, 983-988` |

- 【源码】退出条件："**Nothing ships with an open `FAIL` or an open `REFLEX`.**"（`H/gates.md:243`）；WARN 要么确认修复、要么留痕驳回（`H/gates.md:30`）；最后一行汇总"A fabricated pass is itself slop"（`H/SKILL.md:148`）。
- 【源码】日志字段：`shape, theme, axes, hero, nav, footer, imagery, photos, entry, fingerprint, sections, signature, waived, prompt`（`H/SKILL.md:140`）；`addLog` 只保留 20 条、缺字段时提示"which Rotation reads, so log them"（`H/scripts/theme.mjs:93, 96, 101`）。

### 2.4 单次从零构建时，哪些真的生效

- 【源码】新项目、空日志：`deal` 仍发 3 张（盐是新建的，日期进种子，所以第一手牌是"确定但不可预测"的）；`draw` 仍发牌（没有可排除的，只排除主题样张）；镜像测试、六轴自评、gate 65 仍生效。
- 【推断】V 轴（"differs from the log on three of six structural axes"）在空日志时**无从诚实打分**，hallmark 没有说明此时的处理；单次构建的防趋同实际上靠"发牌 + 镜像测试 + 65"三者，而不是 V 轴。
- 【源码】fast mode 放宽的是 Finish 与 Reflex 的豁免理由长度，"Not relaxed: the Floor, the stamp, `tokens.css`, the log, contrast"（`H/flow.md:93`）。

### 2.5 没有被机器化的部分（重要）

- 【实测】在 `H/scripts/` 全目录 grep `critique|weakest|hero-review|finish-review|fingerprint`：只命中 fixtures 与 `theme.mjs:571`（打印骨架）。即：六轴自评行、评审结果行、fingerprint 相似度都**不由 sloplint 校验**，靠模型自律；机器硬保证的只有发牌排除、静态 gate 与渲染阈值。
- 【实测】`H/gates.md:28` 写"the same gate waived on three consecutive builds is a house style"，但 sloplint 不读 `.hallmark/log.json`（grep `log.json|\.waived` 在 `sloplint.mjs` 无命中）；已实现的是单次构建的 `WAIVER_MAX = 3`（不同 gate 数）。

### 2.6 上游自己的对照实验（eval）

- 【源码】`H/eval/gen-cli.mjs:16-20, 50`：有 **"bare" 无技能对照组**——"same binary, same auth, plain brief prompt, NO skill copied"，并用 `stampPresent` 当泄漏探测器（`:144-160`）；两臂的提示词见 `:194-196`。
- 【源码】`H/eval/briefs.json`：b9 "same theme twice"（"two people asking for the same theme must not get the same page" `:74-82`）；b10–b20 "With and without Hallmark"（`:83-181`）；b21–b27 模糊 brief（"Make a site for my dog walking business." `:182-245`）；b33–b35 custom 路径（`:246-271`）。
- 【源码】验收项含 "Rotation compliance across an arm's stamps ... must show structural variety"（`H/eval/README.md:95`）；2026-07-23 的实测结论只覆盖开放模型与臂内轮换（"no macrostructure repeated more than twice within any arm's six briefs" `:104`），**没有**"有无技能"对照的数字。
- 【源码】参考文件读取预算 `REF_BUDGET = 12`，防的是"defensive pre-loading of the reference tree"（`H/eval/gen-cli.mjs:114-123`）——量的是**读多**，不是读少。

---

## Q3 大胆而不俗："大胆"如何定义与操作，"克制的平庸"是否被处理，强度参数与数值

### 3.1 "大胆"= 声明出来的 posture + 尺度，而不是形容词

- 【源码】四档 posture，**写码前在 stamp 里声明**（`H/craft.md:26`）：
  > ***Restrained*** (above). **Committed:** one colour carries 30 to 60% of the surface through `--color-field` or the paper family; the accent stays a signal. **Full palette:** three or four named roles (field, signal, seal, ink), each with a job and a footprint. **Drenched:** the surface is the colour; ink and rules derive from it.
  Restrained 下 accent 是信号不是填充："under 5% of any viewport"（`H/craft.md:25`）。
- 【源码】posture 是主题头信息法的字段（`H/references/themes/README.md:29`），`theme.mjs validate` 校验取值（`H/scripts/theme.mjs:597`）；sloplint 对 gate 23 的 guard 要求 stamp 里出现 posture（`H/scripts/sloplint.mjs:861`）；渲染层只在 restrained 下测 accent 占比（`H/scripts/sloplint-render.mjs:630`）。
- 【实测】目录 50 个主题的 posture 分布：restrained 18 / **committed 21** / **full-palette 8** / **drenched 3**——64% 的材料不是克制型。display 字类：grotesk-sans 15、display-condensed 8、roman-serif 6、high-contrast-serif 4、其余 7 类合计 7。
- 【源码】genre 层再放开一批：atmospheric 允许两个 20–30% 画布的固定 radial bloom、居中 hero、背景模糊导航（`H/genres/atmospheric.md:14`）；playful 允许 hover 抬升、硬投影、"a declared Full-palette or Drenched posture lifts chroma to 0.24"（`H/genres/playful.md:7, 14`）；editorial 允许花饰、首字下沉、双线（`H/genres/editorial.md:14`）。
- 【源码】"大胆"的另一面是尺度与"满"：display 84px@1440、单词可到 7rem、海报级 `clamp(4rem, 10vw, 9rem)`（`H/craft.md:12`）；区块要有 mass（视觉 ≥360px、三项横排、三行以上的表、或 statement）（`H/layout.md:41`）；"One idea per screen, set big"（`H/SKILL.md:134`）；权重"picked as extremes: 300 beside 800, or 400 beside 700"（`H/craft.md:9`）。
- 【源码】态度性定义："Be ambitious in the idea and exact in the execution"（`H/direction.md:9`）；"Clean is exact, not empty"（`:12`）；"Centre-biased is a default, not a choice"（`H/craft.md:33`）；"Minimalism with conviction, not the absence of choice"（`H/genres/modern-minimal.md:3`）。

### 3.2 "不俗"= 点名的生成感

- 【源码】gate 65（Reflex，M/J）：
  > *The named look on a custom or unthemed build: cream paper (L 90 or over, hue 55 to 105), a high-contrast serif display and a terracotta or clay accent (hue 15 to 55). A catalog theme carrying it is dealt only on its keywords. Guard: the prompt pins it | move one axis: the accent first, the paper second, the display last*（`H/gates.md:64`）
  判语："the most recognised generated look, and the one a warm, bookish or family prompt pulls a model toward hardest"（`H/gates.md:215`）。
- 【源码】实现（`H/scripts/sloplint.mjs:2498-2508`）：纸 `L >= 0.9 && C >= 0.006 && H 55–105`；accent `C >= 0.08 && H 15–55`；display 命中硬编码的高对比衬线表（bodoni, didot, playfair, fraunces, instrument serif, cormorant, dm serif, newsreader, prata, ...）；stamp 里是目录主题（`theme: X (deal|by request`）则不触发。
- 【源码】gate 1 禁 Inter/Roboto/Open Sans/Poppins/Lato/system-ui/Arial/Helvetica/Segoe UI 作 display（`H/scripts/sloplint.mjs:1105-1111`）；gate 74 禁框架默认调色板（`H/gates.md:65`）；gate 38iii 点名"the accented word ... after the eyebrow, the most common machine-made head"（`H/gates.md:199`）；标题"two clipped fragments in a row is the one every model reaches for"（`H/direction.md:40`）。

### 3.3 "克制的平庸"有没有被当作问题

有，而且是一组**与"杂乱"相反的失败类**：

- 【源码】gate 77 薄区块、79 空带（160px 以上空白）、81 空图、46b 裸数字（`H/gates.md:107, 109, 111, 125`）；判语："The failure these catch is the opposite of clutter: a page of small things on a wide canvas ... The fix is mass, never more words and never a smaller gap"（`H/gates.md:227`）。
- 【源码】"Full is the floor ... Less to look at is not cleaner, only thinner; a section that is a head and a paragraph is unfinished"（`H/direction.md:13`）；Spent 清单把"a pale ground with one timid accent"列为拒收（`:28`）。
- 【源码】六轴自评里 R 的 5 分定义是"lost something you liked"，3 分是"keeps one decoration too many"（`H/gates.md:44`）；"straight 5s name what was cut to earn them"（`:47`）——好的克制以**砍掉了什么**计，不以**剩了多少**计。
- 【源码】评审层：finish review 先逐屏找"a screen with nothing big enough to be its reason ... outranks every detail finding"（`H/review-finish.md:9`）；hero review"Delete the picture in your head: if the screen still says the same thing, the picture is too weak or too small"（`H/review-hero.md:12`）。
- 【推断】没有"颜色太少"的 gate：胆小的 accent 不会被脚本抓到；hallmark 对"平庸的克制"的防御主要在尺度/体量规则和评审提问，而不是色彩阈值。

---

## Q4 视觉评审闭环：截图 / 评审 / 定位 / 修复、输入输出、判定标准、轮次上限

### 4.1 流程

- 【源码】两次评审，**都在无继承上下文的新线程里跑**（`H/gates.md:239`）："The thread that built the page is its weakest reviewer."；**hero review** 在 Step 6 只写完导航与 hero、尚未写任何下方区块时（`H/SKILL.md:133`）；**finish review** 在 Step 7（`H/SKILL.md:146`）。
- 【源码】启动方式：让评审者读 prompt 文件，建造者**不读**评审 prompt（"start the reviewer with *Read `review-hero.md` and follow it*"，`H/gates.md:239`；`H/SKILL.md:146` "you never open `review-*.md`"），前台运行，因为构建等它的首词。
- 【源码】截图由渲染层写，**不手开浏览器**："The render tier writes the screenshots; never drive a browser by hand"（`H/SKILL.md:144`）。hero：1280×800、1440×900、1920×1080 与 375×812 首屏四张（`H/scripts/sloplint-render.mjs:264`）；finish：三宽度折叠线 + 1440 与 375 整页（`H/review-finish.md:3`）。真实产品截图另有 `capture.mjs`（1440×900 / 390×844，`H/scripts/capture.mjs:12-16`）。

### 4.2 输入与输出

| | hero review | finish review |
|---|---|---|
| 输入 | 四张 `hero-*` 截图、stamp 前两行、Picks 的 Material 与 Signature 行、主题样张（`H/review-hero.md:3`） | 渲染层截图、页面源码、stamp 的主题或 idea 行、主题文件与样张、hero 评审的发现及处理、`gates.md` §4（`H/review-finish.md:3`） |
| 首词 | `ship` 或 `fix`（`:5`） | `recapture` / `rebuild` / `fix` / `ship`（`:5`） |
| 条数 | 至多 5 条，最差在前（`:7`） | 至多 8 条，按代价排序（`:7`） |
| 阅读上限 | "stop reading by the tenth turn and write"（`:3`） | 同（`:3`） |
| 立场 | "You did not build it and will not be told why anything is the way it is"；"Do not fix anything"（`:3, :20`） | 同（`:3, :19`） |

### 4.3 判定标准

- hero 六问：标题是否只有此产品能说、≤7 词；是否居中或"stop early over a band of nothing"；视觉是否 ≥60% 屏高；是否读作模板（居中堆、pill、渐变团、空彩盒、手绘、成排记号、并排两个实心按钮）；签名是否在屏上；字体在此尺度是否承载主题；与主题样张比是否同样完成（`H/review-hero.md:9-14`）。
- custom 时改问："whether this screen is one you would expect a model to make for this prompt. If it is, say what gives it away"（`H/review-hero.md:16`）。
- finish：先逐屏看 1440 整页，再查文案换名测试，再回答"does the stamp's idea or theme describe the page in front of you? Name the largest gap"（`H/review-finish.md:9-11`）；custom 时评审者**先自己写两行**（页面讲什么、访客会记住什么），再出三类发现：**Seen before**（读作模板/目录主题/眼熟的站）、**Clean**（无功能的东西在页上、或整屏没有值得看的东西）、**Carried**（想法只活在 hero）（`:13`）。"Not findings: a direction you would not have chosen"（`:7`）。结尾一句"what must not be diluted while fixing"（`:19`）。
- app screen 另有一套问题（`H/review-finish.md:17`）；redesign / polish 另有 before 截图问题（`:15`）。

### 4.4 定位、修复、自评、记录

- 【源码】评审只定位（"where it is, what you would do"），建造者修复后**重拍同样的截图**（hero 用 `--stage hero`），并对每条自评 `resolved` / `partial` / `unresolved` 附理由；只有首词是 `rebuild` 或发现点名 Floor gate 时才把重拍送回**一轮**评分，"scoring is not a second review"；`recapture` 不消耗那一轮；结果写进 stamp：`hero-review: fix · 4 findings · 4 resolved`、`finish-review: subagent · 5 findings · 4 resolved 1 unresolved · gap: none`（`H/gates.md:241`）。
- 【源码】没有子代理时："read the prompt, re-read the artifact cold, run the prompt against yourself, and record `in-thread`"（`H/gates.md:241`）；Codex CLI / OpenCode 上始终 in-thread 并声明（`H/flow.md:111`）。样例 stamp 见 `H/scripts/fixtures/exemplars/editorial.html:16-17`。
- 【实测】评审结果行不被 sloplint 校验（§2.5）。

### 4.5 轮次上限

- 【源码】"Verification is budgeted: one batched inspection, one fix batch, at most one confirming round; each review adds one fix batch and its recapture"（`H/SKILL.md:150`）→ 每次评审 = 1 次评审 + 最多 1 轮评分；comp 审批"Two rounds is the ceiling"（`H/comp.md:44`）；polish 的 finish review 最多 5 条（`H/review-finish.md:15`）。
- 【源码】eval 的修复环是另一种上限：最多 N 轮，把失败发现连同原稿发回同一模型"Fix these mechanical failures, re-emit the complete file"，无 FAIL 即提前退出（`H/eval/run-matrix.py:13-22`）；实测 GLM 的 FAIL 一轮全清（`H/eval/README.md:101`）。

### 4.6 外部评分

- 【源码】`H/eval/judge.py:49-69`：对截图按六轴（philosophy/hierarchy/execution/specificity/restraint/variety）打 1–5、对 gate 6/9/42/43/81 给 pass/fail、总分 1–10——与写码前自评同一套轴，只是换成外部看图。

---

## Q5 风格/主题/材料的选择：候选集、选法、如何不总选同一个

- **候选集**：【实测】50 个主题，每个 = 头信息 + 正文 3,000–8,000 字节 + 一张 1440×900 双屏样张（`H/references/themes/README.md:37, 39`）。头信息字段：name / slug / genre / paper（明暗带 + L + 色相）/ display（字类 + 字面）/ accent（带 + 色相）/ posture / keywords（10–25 个）/ material（一行）/ photo（照片处理）/ pictured（样张用掉的形状与 hero）（`H/references/themes/README.md:11-33`）。
- **选法**：见 §1.3(a)。距离度量是三轴 `paper.band/display.class/accent.band`（`H/scripts/theme.mjs:116`）；关键词匹配先去停用词（build/make/create/page/site/... `:118`）再做词干（`:120`）；deal 输出每张牌的 `fits:` 命中词、三轴、material、样张位置，以及 `avoid:` 最近三次（`:262-266`）。
- **怎么避免总选同一个**：四重——①最近 3 个主题名屏蔽；②上一次的三轴屏蔽；③最近 3 条里的同轴兄弟 −1；④`pickFrom` 保证一手三张两两不同轴（`H/scripts/theme.mjs:129-146, 229-250`）；再加项目盐与日期进种子（`:148-153, 235`）、`--reroll` 排除前几手（`:251-257`）。测试覆盖"next hand 与 first hand 无重复"（`H/scripts/reroll-exhaustion.test.mjs:31-41`）。
- **主题只能给材料**："A theme is a material, nothing else ... never says what the page contains, in what order, in what shape"（`H/references/themes/README.md:5`）；不得携带组件、签名物件、区块序列、强制导航/页脚/hero、成文文案、参考站列表等（`:52-54`）；`validate` 逐条拒绝 `signature:` 行、眉题、小型大写、大写标签、裸时长、构建提示里的具名色（`H/scripts/theme.mjs:584-641`）。
- **知识以代码形式落地**：scaffold 把主题 token 块**原样**拷进 `tokens.css`，把 Floor 已定的规则写成 `base.css`，把照片处理写成 CSS（`H/scripts/theme.mjs:525, 543-548`；`H/references/themes/README.md:42, 50`）——这部分不靠模型记忆。
- **样张的用途与边界**："A build reads the picture for palette balance, type voice and surfaces, never for layout"（`H/references/themes/README.md:37`）；评审时"the theme's picture is the bar for finish and never a model"（`H/review-finish.md:7`）；draw 避开样张已用的构图（§1.3(b)）。
- **用户指定**："The user named a theme → build it"（`H/SKILL.md:90`）；custom 用 `check` 对目录查重（§1.3(d)）。
- **目录自身的校准**："The field's calibration of the AI look ... cream paper with a high-contrast serif and a terracotta accent (65) ... A theme that wants one of these declares it as its material in the header and the file, with the Reflex it waives named once, or it does not have it"（`H/references/themes/README.md:56-58`）。
- 【推断】没有的：跨项目记忆、按"哪个主题产出过好页面"加权的质量反馈；deal 的 fit 纯词法，不理解语义。

---

## Q6 知识如何被"用进"设计：强制引用、输出格式约束、校验

1. **精确的加载清单**（防读多也防漏读）：Step 4 "Exactly these, for a page build"（`H/SKILL.md:104`）；"loading more is the largest avoidable cost"（`:108`）；eval 用 `REF_BUDGET = 12` 量读取次数（`H/eval/gen-cli.mjs:114-123`）。
2. **读什么、取什么**：对主题文件"take its palette balance, type voice, surfaces and its Range ..., never its layout"（`H/SKILL.md:104`）；`patterns.md` "Take their shape, never their copy"（`:132`）。
3. **输出格式约束（复述即使用）**：Picks block 必须复述形状来源（draw 种子）、主题（发牌第几张、为何清牌）、导航/页脚形态、hero 姿态、签名、区块序列、素材清单（`H/SKILL.md:114-125`）；custom 的 Look 行要求每个要素写"where it came from"（`H/direction.md:51`）。
4. **机器消费的字段**：stamp 里的 `posture:`（gate 23 guard）、`hero:`（gate 44 guard）、`nav:`/`footer:`（gate 42）、`shape: app screen`（切 scope）、`copy: verbatim`、`redesign:` 深度、`waive`/`answered`/`dismissed`（`H/gates.md:32`；`H/scripts/sloplint.mjs:861, 871`）；日志缺字段会被告警（`H/scripts/theme.mjs:101`）。
5. **同源校验**：规则只在 `gates.md` 写一次，sloplint 派生，refcheck 核对一致（`H/gates.md:3`）；四个金样页面必须 lint 全清（`H/scripts/refcheck.mjs:275-284`）；主题必须过 `validate`；SKILL.md ≤19,000 字节（实测 18,239）以便压缩后重挂仍装得下 Step 7（`H/scripts/refcheck.mjs:263`）。
6. **文案测试**：换名测试与"三问一行"（`H/craft.md:63-64`）；"Read only the headings and the hero: if they tell the story, the rest is the right length"（`:67`）。
7. **开区块方式也对日志轮换**："Use one opening, or two alternating, rotated against the log"（`H/craft.md:90`）。
- 【推断】诚实地说，hallmark **不追踪**每份 reference 是否被读过；它靠"同一真源派生的输出检查"兜底（没读 craft.md 也会被 gate 67 抓），以及靠 scaffold 把一部分知识直接写成代码。

---

## Q7 对照 Vismith：被遗漏/被低估的机制与可落地改进

### 7.1 逐项对照

| 机制 | hallmark | Vismith 现状 | 差距 |
|---|---|---|---|
| 方向产生 | 默认路径发牌（3 主题 + 结构）；custom 才"放下第一稿 + 三方向"（`H/SKILL.md:80, 98`；`H/direction.md:19-20`） | 【源码】`V/references/generate.md:6-12`：检索后"用五行框架固化方向再写码"，只有一个方向；`V/references/contract.md:13` 在建契约时"给 2-3 个方向选项 + 默认推荐"，但契约建成后不再触发，且带默认推荐 | 单候选、带默认锚点、无淘汰理由 |
| 性格/气质输入 | 要用户取极端，"clean and modern"不是气质（`H/SKILL.md:64`） | `V/references/contract.md:11-14` 三问里没有气质一问；`Character：性格 3 词（来自 brand.personality 或类别默认）`（`V/references/generate.md:8`） | 默认回退到类别默认 |
| 方向检索 | 精确加载清单 | 【实测】`node V/scripts/search.mjs "方向 signature" --product-type creative` → rtl-basics(2)、focus-and-keyboard(1)、tokens-starting-values(1)；`"方向 营销 hero" --product-type marketing-site` → playbook-marketing-site、hm-screen-budget、slop-signs-copy-hero、hm-job-anatomy、tokens-starting-values。`hm-signature-variety`、`hm-theme-material` 均未出现（只有我自拟的"风格 主题 材料 趋同"才命中） | 方向知识到不了模型眼前 |
| 第一联想 | 镜像测试进协议（`H/SKILL.md:80`）；custom 的 Spent 清单 | 镜像测试只在知识条目里（`V/assets/knowledge/hm-signature-variety.md:17`、`hm-job-anatomy.md:21`），`generate.md` 未引用 | 有知识无触发 |
| 点名的生成感 | gate 65 + 数值 + 字体表（`H/gates.md:64`；`H/scripts/sloplint.mjs:2498-2508`） | 知识库 grep `named look|奶白|米白|陶土|朱砂|65` 无命中；`V/scripts/checks.mjs:331-333` 仅 CHK-01–10，无字体/配色组合类检查 | 无规则、无检查 |
| 反向推力 | — | 【源码】`V/assets/knowledge/tokens-starting-values.md:19`"暖->琥珀/珊瑚"；`slop-signs-visual.md:22`"标题 weight 800-900 -> 400-500 靠字号分层"、`:20`"每屏 accent 用 1-2 次"；`V/assets/templates/contract.template.json:35-36` display 默认 `Inter, system-ui`（hallmark gate 1 禁用，`H/scripts/sloplint.mjs:1106`） | 【推断】这几条合起来恰是 gate 65 的配方：浅暖纸面 + 细字重大标题 + 珊瑚点缀 + 少量 accent |
| 强度参数 | posture 四档 + 渲染阈值 5/8（`H/craft.md:25-26`；`H/scripts/sloplint-render.mjs:677-678`） | 只有"accent 只占屏百分之几""克制优先于俏皮"（`V/assets/knowledge/copy-tone.md:19`；`playbook-creative.md:16`"排版可以激进"无数值） | 无档位、无数值 |
| 平庸的克制 | 77/79/81 + "Full is the floor"（`H/gates.md:227`；`H/direction.md:13`） | `V/assets/knowledge/hm-screen-budget.md:20` 只有"区块的满靠尺度…"一句；`critique.md:18-27` 语义层无"每屏有无大到成为理由的东西" | 未被当作失败类 |
| 写码前自评 | 六轴、<3 先返工（`H/gates.md:34-47`） | `V/references/generate.md:33-36` 自检只有 checks.mjs + 功能清单 | 无 |
| 评审闭环 | 两次新上下文评审、首词、条数上限、自评、1+1 轮（`H/gates.md:239-243`） | `V/references/critique.md:29-30` 视觉层"v0.3 占位"；语义层逐项标置信度但无裁决词、无轮次上限、无"见过没有"之问 | 协议缺位 |
| 连续构建防趋同 | 日志 13 字段 + deal/draw 排除 + 盐（`H/SKILL.md:140`；`H/scripts/theme.mjs:129-153`） | `V/assets/knowledge/hm-signature-variety.md:21`"保留构建日志…对照日志判断重复"，但 `V/references/memory.md:15`"会话开始只读 contract.json + exceptions.md…不加载…decisions 全文"，`decisions.log.md` 是自由表格（`:18-19`），无形状/指纹字段 | 知识要求对照一个不存在结构的日志 |
| 豁免与 house style | 三字段 + 机器复核 guard；>3 个不同 gate 豁免即提示（`H/scripts/sloplint.mjs:961-988`） | `V/references/critique.md:13-16` floor/reflex 分级已有；`rules.json` 的 reason ≥12 有效字符，无 guard 复核、无次数提示 | 已有骨架，缺机器复核 |
| 对照实验 | bare 对照臂、同题两次、模糊 brief、六轴外部评分（`H/eval/gen-cli.mjs:16-20`；`H/eval/briefs.json:74-245`） | 本次对照实验由父任务临时完成 | 未进 eval 常规项 |

### 7.2 改进项（每项：文件 / 改成什么 / 解决什么 / 依据）

预算提示：【源码】`V/assets/budget.json`：`references/*.md` ≤6,144 B（`generate.md` 现 3,168 B，余约 2.9 KB）；`assets/knowledge/*.md` ≤3,072 B。

**I1（P0）`V/references/generate.md` §1 改为"先放下第一稿，再出三候选"**
- 改成：①一行写下"这个 brief 不假思索会得到的页面"（版式 + 气质 + 配色），声明不出线；②检索（见 I3）；③写三个候选，各两行（想法 / 怎么建 / 长什么样），三者在"纸面明暗 × 标题字类 × 强调色带"上两两不同，至少一个不是该类别默认气质；④选一个并写淘汰理由，"最安全"不得作为理由；⑤镜像测试：同类相邻需求会得到同一组合吗？会 → 换一个决定并写明；⑥五行框架只写给选中的那个。回复第一段给三候选 + 淘汰理由 + 五行方向；三候选全文进 `decisions.log.md`。
- 解决：固化第一联想（本实验的主因）。
- 依据：【源码】`H/direction.md:19-20`、`H/SKILL.md:80, 98`（"say which and why"）、`H/comp.md:24`（"One is not a choice"）；三轴取自 `H/scripts/theme.mjs:116, 138-142`。【推断】real codebase 场景下三候选应是"气质 + 版式骨架 + 配色轴"，不是三套设计系统。

**I2（P0）新增 `V/assets/knowledge/hm-named-look.md` + `V/scripts/checks.mjs` 新规则 CHK-11（heuristic）**
- 知识条目（≤3,072 B）：定义与数值（浅暖纸 L≥90、色相 55–105；accent 色相 15–55；高对比衬线 display）、修复顺序（先换 accent，再换纸面，最后换标题字）、字体"饱和"清单（Playfair / Cormorant / Fraunces / Instrument Serif / Newsreader / Prata…）、"同色系换皮不算换方向"。来源 gate 65 / `H/direction.md:28` / `H/fonts.md:15`。
- 检查：读 `contract.tokens.colors.surface`（或 neutrals 最浅档）与 `colors.primary`、`typography.display`，三条件同时成立 → `warning/heuristic`："疑似生成感配色（奶白纸 + 高对比衬线 + 陶土色），动一个轴：先 accent，再纸面，后标题字"。RGB→色相为近似，故只做 heuristic（符合 `V/SKILL.md:38` 的置信度纪律）。同时核对三条反向推力并加反注：`V/assets/knowledge/tokens-starting-values.md:19`、`slop-signs-visual.md:20, 22`。【推断】中文产品可把宋体类（Songti / Noto Serif SC / Source Han Serif）加进 display 名单。
- 解决：三次复现的"纸 + 墨 + 朱砂 + 衬线大标题"没有任何规则与检查拦它。

**I3（P0）修检索链路**
- `V/references/routing.md:35, 37`：marketing-site 与 creative 的 generate 检索词改为能命中方向知识的词（实测"风格 主题 材料 趋同"命中 hm-theme-material、hm-signature-variety、uu-style-matching），或在 `generate.md` §1 加一次 `--category style-direction` 检索。
- `V/scripts/search.mjs:111`：`metaLower` 加入 `id`（`hm-signature-variety` 含 signature，当前 id 不参与打分，`:126-132` 只看 title/meta/body）。【推断】一行改动。
- 解决：路由表承诺的"方向知识"实际不可达。

**I4（P0）`V/references/generate.md` §5 之前加"写码前六轴自评"**
- 改成：跑 checks 之前，对计划中的页面按 P 哲学 / H 层次 / E 执行 / S 专属性 / R 克制 / V 差异各打 1–5；任一 <3 先返工再写；`decisions.log.md` 追加"方向自评：P_ H_ E_ S_ R_ V_ · 最弱：_ · 处理：_"；S 的 5 分是"只可能属于这个产品"，R 的 5 分是"砍掉了一个你喜欢的东西"；不编造弱点；全 5 要写砍了什么。
- 解决：自检只剩确定性检查，没有任何"这是不是模板"的自我提问。
- 依据：【源码】`H/gates.md:34-47`。注：hallmark 也不机器校验此行（§2.5），不要宣称它是硬门禁。

**I5（P0）`V/references/critique.md` §3 从"占位"改为"协议先行、截图可选"的评审闭环**
- 改成：评审者只拿截图（或改动文件）、brief、五行方向，不拿建造者的解释；首词 `recapture|rebuild|fix|ship`；至多 5 条按代价排序，每条"问题 | 位置 | 会怎么做"；必问两句："这一屏/这一段像不像模型会为这个 brief 做的东西？哪里露馅？""每屏有没有大到能成为理由的东西？"；结尾一句"修复时不得稀释什么"；建造者修复后对每条自评 resolved/partial/unresolved；轮次 = 1 次评审 + 最多 1 轮确认；结果写 `reviews/`。无新上下文能力时照做并标 `in-thread`。
- 解决：视觉层没有裁决标准、没有上限、"见过没有"无人问。
- 依据：【源码】`H/gates.md:239-243`、`H/review-finish.md:5-13, 19`、`H/review-hero.md:16`、`H/SKILL.md:150`。

**I6（P1）结构化构建日志供防趋同对照**
- `V/references/memory.md`：新增 `.vismith/builds.json`（只追加，保留 20 条；字段：date、route、page、shape、hero、nav、footer、sections[]、fingerprint 六轴、paper/display/accent、posture、prompt）；把"不加载 decisions 全文"的例外写明：generate 开始时读最近 3 条 builds。
- `V/references/generate.md` §1：对照最近 3 条，六轴共享 >3 或形状相同 → 换构图或顺序并记录。
- 解决：`hm-signature-variety.md:21` 要求对照日志，而现在没有可对照的日志。
- 依据：【源码】`H/scripts/theme.mjs:81-101`、`H/macrostructures.md:82-96`、`H/gates.md:187`。

**I7（P1）把"平庸的克制"写成失败类**
- `V/assets/knowledge/hm-screen-budget.md` 追加：薄区块（只有标题 + 一段）、空带（hero 内容与折叠线之间 >160px 空白）、空彩盒、整屏没有主角、"浅底 + 一个胆小 accent"——修法是加体量（放大视觉/标题、合并区块），不是加字也不是缩间距。`V/references/critique.md` §2 加一条逐屏检查。
- 依据：【源码】`H/gates.md:107, 109, 111, 227`、`H/direction.md:13, 28`、`H/layout.md:41`、`H/review-finish.md:9`。

**I8（P1）契约里加强度档位与三轴**
- `V/assets/contract.schema.json`、`V/assets/templates/contract.template.json`、`V/references/contract.md` §2 第 3 步：`style.posture`（restrained|committed|full-palette|drenched）与 `style.axes`（paper 明暗 / display 字类 / accent 带）；`generate.md` §2 要求声明 posture 并写进 decisions；数值作知识：restrained 下 accent <5%，committed 30–60% 走 surface/field token。
- 依据：【源码】`H/craft.md:25-26`、`H/scripts/sloplint-render.mjs:677-678`。【推断】没有渲染层前只能声明不能测量，应如实标注。

**I9（P1）`V/references/contract.md:13` 的"2-3 个方向选项 + 默认推荐"**
- 改成：给三个相距最远的方向、不给默认推荐；气质必须取极端，"干净现代"不算；外加 4–8 个词的氛围与锚点色；用户说"你定"→ 推断、一行说明、记 decisions。
- 依据：【源码】`H/SKILL.md:64, 66`。

**I10（P1）eval 增补**：无技能对照臂（同模型同提示词）、"同一 brief 两次于全新项目"、模糊 brief 组、六轴看图评分、"技能是否真被加载"的痕迹检测、臂内轮换合规。依据：【源码】`H/eval/gen-cli.mjs:16-20, 144-160`、`H/eval/briefs.json:74-245`、`H/eval/judge.py:49-69`、`H/eval/README.md:95`。

**I11（P2）字体默认**：`V/assets/templates/contract.template.json:35-36` 的 display 默认是 Inter（hallmark 列为禁用默认，`H/fonts.md:13`）；`V/assets/knowledge/uu-style-matching.md:19` 把 creative 映射到"Neubrutalism/Brutalism"——【推断】类别到风格的固定映射本身会形成新的趋同，应改为"候选之一"。

---

## 8. 与 `docs/research/hallmark-report.md` 的核对

- **主题数**：报告写"52 主题(md+jpg)"（`docs/research/hallmark-report.md:12`）；【实测】`04977e1` 下为 50（`index.json` 与 themes 目录各 50）。上游 `H/eval/briefs.json:62` 的"23 catalog themes"是过时注释。倾向：50。
- **"六轴结构差异校验"**（报告 `:32`）：源码里六轴比较是 **J 类人工判断**（`H/gates.md:171, 187`），sloplint 不计算；机器硬保证的只有 deal/draw 的排除逻辑。报告措辞高估了自动化程度。
- **house style**（报告 `:26`"同一 gate 连续 3 次豁免提示 house style"）：已实现的是单次构建内豁免的不同 gate 数 >3（`H/scripts/sloplint.mjs:874, 983-988`）；跨构建"同一 gate 连续三次"（`H/gates.md:28`）未见实现。报告把两条合并了。Vismith 的 `hm-gate-tiering.md:19` 写的是跨构建版，落地需自读日志。
- **豁免理由阈值**：源码是两道——<24 字符直接拒（`H/scripts/sloplint.mjs:972`），去掉填充词与模板话后 <12 字符视为模板话（`:883-888`）。报告只写了后者。
- **报告遗漏且与本问题直接相关的机制**：gate 65、`direction.md` 的"放下第一稿 / 三方向"、写码前六轴自评、Step 1"取极端"、posture 四档、`comp.md`"两张只变一轴"、评审 prompt 的 custom 追问（Seen before / Clean / Carried）、eval 的 bare 对照臂与 b9/模糊 brief。这些恰是改编时被丢掉的部分。
- 未核对的：报告称"sloplint 内嵌 105 条派生表"，本次未数。

## 9. 未证实（无 primary source）

- hallmark 是否真的降低了"跨提示词趋同"以及降幅：`H/eval/runs` 被 gitignore 且本地不存在（`H/eval/.gitignore`），README 的 2026-07-23 结论不含"有无技能"对照数字。
- 六轴自评与评审自评的有效性：均为自报，sloplint 不校验（§2.5）。
- "放下第一稿""取极端"被模型遵守的程度：无测试、无 eval 项。
- genre 静默判定与关键词 deal 的准确率：无测试数据；只有 `theme.test.mjs` 测 validate，`reroll-exhaustion.test.mjs` 测发牌终止与不重复。
- "同一 gate 连续三次豁免"的跨构建实现：未找到。
- Vismith 侧：`slop-signs-visual.md:9` 的 scope_note 称"v0.2 起进入 checks 规则"，`V/scripts/checks.mjs` 中未见对应规则（grep `gradient|uppercase|eyebrow|glow|Inter|serif` 无命中，仅 CHK-08 动效正则含 `animate-pulse`，`:292`）。

## 10. 未解问题（需要人判断）

- **真实代码库里能接受多少随机性**：发牌适用于 greenfield；已有品牌/设计系统的项目里，`V/SKILL.md:35`"已确认的设计决策不重新发明"与多样性目标冲突，需要定一条"何时允许重定向"的规则。
- **无人可问时谁当"设计总监"**：三候选"选总监会力争的那个、绝不选最安全的"是品味判断，headless 下需要一个可写下来的选择规则（例如以 S 专属性最高者胜）。
- **是否为 Vismith 引入一个小的 `direction.mjs`**（三候选三轴去重 + 读 `builds.json` 屏蔽最近 3 次 + 盐/日期种子，仿 `H/scripts/theme.mjs:129-153`）：收益是单次从零构建也有位移；成本是多一个脚本与一份候选表。需决定候选表放知识库还是脚本。
- **预算取舍**：I1 + I4 + I5 全进 `generate.md`/`critique.md` 是否超 6,144 B；若超，哪些移到知识条目（代价是可被 abstain 掉）。
- **中文语境下的"named look"**：宋体大标题 + 米白 + 朱砂是否应与英文的 gate 65 同列（I2 的名单需要人定）。
- **评审的新上下文**在 KodaX 里是否总能拿到子代理；拿不到时 in-thread 的可信度如何标注。
