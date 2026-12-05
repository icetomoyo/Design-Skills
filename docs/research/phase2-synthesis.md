# Phase 2 综合：Vismith 设计语言趋同的根因与改进方案

> 状态：草案。待用户就 §六 的 11 项取舍拍板后进入实现。
> 依据：四份深研笔记 `docs/research/creative-deep-dive-{impeccable,hallmark,uiuxpromax,unslop}.md`（下称 N-imp / N-hm / N-ux / N-un），以及按其引用回读的 Vismith 文件。
> 引用约定：
> - `V/` = `vismith/`（本仓库，行号为当前工作区实测）
> - `I:` = impeccable @ `2b86d9c07`（`skill/SKILL.src.md`、`skill/reference/…`、`crates/…`、`agents/…`）；`H:` = hallmark @ `04977e1`（`skills/hallmark/`）；`U:` = unslop @ `620163e`（`skills/unslop/`）；`X:` = ui-ux-pro-max @ `d643997`（`.claude/skills/ui-ux-pro-max/`；`X:stack/` = 该仓库根下的 `stack/`）
> - `N-xx:行` 指对应笔记的行号。
> - 标注：**【源码】** 可在"文件:行"逐字核对。其中 Vismith 各行，以及 `H:references/gates.md:64-93`、`H:references/craft.md:23-28`、`H:references/macrostructures.md:73-98`、`H:scripts/sloplint.mjs:2470-2509`、`H:scripts/theme.mjs:125-150` 为本次亲自核对；其余上游行沿用笔记与根代理的核实结果，未重核。**【实测】** 本次只读运行脚本得到（2026-11-29，HEAD，未写任何文件）。**【推断】** 我的判断，不是文件陈述。
> - 许可边界：本文只描述机制、用自己的话重写，未成段复制上游文本（impeccable Apache-2.0、hallmark MIT、unslop CC BY 4.0）。`NOTICE:27-29` 现声明对 impeccable"只研究行为、未复制文本"，本方案的全部建议都不改变这句话（见 D7）。

## 一、TL;DR

1. **结论**：趋同不是因为知识不够，而是流程里没有任何一步改变"选哪个方向"。`V/references/generate.md:6-12` 把第一联想直接固化成一个五行方向并默认继续，而模型对这类 brief 的第一联想恰好就是"纸+墨+朱砂+衬线大标题"；静态检查只管对错（`V/scripts/checks.mjs:330-334`），所以"三张 0E/0W"与"和不用技能的基线长得一样"可以同时成立。
2. **四类根因**：机制缺失（单方向固化、契约引导带默认推荐、无命名长相规则、评审视觉层占位）；知识不可达（`V/references/routing.md:37` 的检索词实测命不中方向知识，`V/scripts/search.mjs:111` 不给条目 id 计分）；知识反向播种（契约模板 Inter + 低饱和主色、`tokens-starting-values.md:19` 的暖色路径、`slop-signs-visual.md` 越修越安静）；失效声明（`slop-signs-visual.md:9` 称已进 checks、`hm-signature-variety.md:18` 称对照最近三次构建，均无实现）。
3. **方案主干（P0，7 项）**：generate §1 重写为"显式弃用第一联想 → 5–7 个候选跨 ≥3 材料族 → 脚本掷骰只取第 3 位以后 → 对照'已花掉的默认长相'校准 → 换名/镜像测试"；新增 `direction.mjs`；新增知识条目 `spent-looks.md` 并在自检与评审点名；`checks.mjs` 增加 CHK-11 命名长相启发式（OKLCH 可计算判定）；修路由检索词与检索元数据；改模板默认与"只教克制"的条目；修正失实声明。
4. **上游取舍**：取 impeccable 的"掷骰排除前两名 + 套路槽 + 校准"、hallmark 的 gate 65 数值判定 + posture 四档 + 处置词评审、unslop 的 Template look + 换名测试；不取外部 catalog/网络、发牌主题库、渲染阈值；ui-ux-pro-max 的查表是反例（192 个类别落到 25 个首选风格，未命中的 brief 全部回退同一套蓝橙 token）。
5. **验证**：同三句提示词、同隔离条件、无技能基线不动；主判据是"材料指纹"（纸面 / 标题字声部 / 强调色 / 姿态）与配对基线四轴全同的对数 = 0；静态检查不回退；盲评质量不低于基线。分诊顺序：先查协议有没有被执行，再查候选是否同质，最后才怀疑机制。
6. **需用户拍板 11 项**，最关键三项：是否接受"方向由脚本指派"（D1）、是否保留"默认继续"（D2）、"类别默认"能否直接落地（D4）。
7. **诚实边界**【推断】：掷骰只在模型自己的候选里选，候选同质就无效；`.vismith/` 是项目本地，记忆对新目录下的单次生成无效（所以记忆列 P1）；没有渲染层之前，评审协议只能验"写了没有"，不能验"管不管用"。

## 二、根因

实验事实（根代理已核实，本文直接采用）：同模型、同提示词、同隔离条件，Vismith 与不用技能的产出三对在设计语言上趋同；"纸+墨+朱砂+衬线大标题"在两个题目上三次独立复现；静态检查 Vismith 三张 0E/0W，基线分别为 0E/2W、0E/2W、1E/3W。

一句解读【推断】：Vismith 的确定性层确实起了作用（基线的 W/E 被清掉），但它作用在"对不对"，不作用在"像不像别人"；而唯一能管"像不像别人"的三个环节——方向产生、知识到达、评审提问——分别缺失、断路、占位。

### 2.1 机制缺失

| # | 根因 | 证据 |
|---|---|---|
| M1 | 单方向固化、默认继续。没有"弃用第一联想"，没有多候选，没有选择理由 | `V/references/generate.md:6` "用五行框架固化方向再写码"；`:12` "把五行方向作为回复的第一段给用户过目（默认继续，重大分歧再返工）"；redesign 复用同一五行（`V/references/redesign.md:15`） |
| M2 | 契约引导自带默认锚，且与 generate §1 不衔接 | `V/references/contract.md:13` "风格方向（给 2-3 个方向选项 + 默认推荐…）"；`:14` "直接给一套与类别匹配的默认值"；只在无契约时触发一次（`:7, :10`），随后被 generate §1 的单方向覆盖 |
| M3 | 契约装不下方向 | `V/assets/contract.schema.json:64-79` 的 `style` 只有 `direction`（string）与 `do_not`：无被弃候选、无姿态、无指纹、无来源 |
| M4 | 没有"命名长相"规则 | `V/scripts/checks.mjs:330-334` 的 RULES 仅 CHK-01…10（对比度、间距、硬编码色、字阶、焦点、alt、固定宽、动效、标题序、lang），无任何"字体 × 配色"组合检查 |
| M5 | 意图轴只调密度与语气，不调"可以走多远" | `V/references/routing.md:23-28` |
| M6 | 评审视觉层占位，审美判断被结构性降级 | `V/references/critique.md:29-30`（"v0.3，当前占位"）；`:27` "低置信度纯审美判断必须写'建议'而非'问题'"；§4（`:32-33`）无裁决词、无轮次预算、无"像不像模型会为这个 brief 做的"之问。`V/references/refine.md:12-13` 判档只看 checks + 契约偏离度，全绿但趋同的页面会落到 no-change |
| M7 | 跨构建防趋同没有执行点 | 镜像测试与六轴指纹只写在知识条目里（`V/assets/knowledge/hm-signature-variety.md:17-18,21`、`hm-job-anatomy.md:21`）；`V/references/*.md` 全目录没有一处引用这些条目，也没有"镜像/指纹/趋同/第一联想"字样【实测 grep】 |
| M8 | 没有大胆度档位 | 全库无 posture；唯一的"激进"只给排版（`V/assets/knowledge/playbook-creative.md:16`） |

### 2.2 知识不可达

| # | 根因 | 证据 |
|---|---|---|
| R1 | 路由表的检索词命不中方向知识 | 【实测】`V/references/routing.md:37` creative 的 "方向 signature" 返回 rtl-basics(2) / focus-and-keyboard(1) / tokens-starting-values(1)；`:35` marketing-site 的 "方向 营销 hero" 返回 playbook-marketing-site(8.8) / hm-screen-budget(7.8) / slop-signs-copy-hero(6.2) / hm-job-anatomy(4.2) / tokens-starting-values(3.8)。两条都不含 hm-theme-material、hm-signature-variety、uu-style-matching |
| R2 | 检索元数据不含条目 id | `V/scripts/search.mjs:111` 的 `metaLower` 只拼 category + product_types + tech_stacks；单查 "signature" → abstain 且零结果【实测】 |
| R3 | 方向类条目被 scope 过滤 | `hm-signature-variety.md:5`、`hm-theme-material.md:5` 的 product_types 只有 [marketing-site, creative, consumer-app]；带 `--product-type saas-dashboard` 等检索时在 `search.mjs:120` 被直接滤掉 |
| R4 | 协议前提落空，结果也不落盘 | `V/references/generate.md:6` 要求"先用 search.mjs 检索该类别的 playbook 与方向知识"（见 R1）；decisions.log 行格式只有 `日期 · 决策 · 依据 · 备选`（`V/references/memory.md:19`），不记条目 id |
| R5 | 历史不加载 | `V/references/memory.md:15` "会话开始只读 contract.json + exceptions.md…不加载 reviews/ 历史与 decisions 全文" → `hm-signature-variety.md:18` "与最近三次构建重叠超过三轴即重排" 没有输入 |

### 2.3 知识反向播种

| # | 根因 | 证据 |
|---|---|---|
| S1 | 契约模板是一整套现成的默认方向 | `V/assets/templates/contract.template.json:13` "简洁数据密集型；低饱和主色 + 高对比数据色"、`:21` primary `#2563EB`、`:35-36` body 与 display 均为 Inter；`V/scripts/contract.mjs:76-82` 原样写入 `.vismith/contract.json`，validate 只要求 `style.direction` 存在（`V/assets/contract.schema.json:64-68`）→ 占位可以一路带到交付 |
| S2 | 暖色路径 + 少量 accent | `V/assets/knowledge/tokens-starting-values.md:16`（warm 暖 ramp）、`:19`（"暖->琥珀/珊瑚"；"accent 只占屏百分之几"） |
| S3 | "纸+衬线"的合法性示例 | `hm-theme-material.md:16` "新闻纸=黑白照片+衬线标题"（N-ux:160 的 grep：全库"serif/衬线"仅 1 处、"纸/paper" 2 处，均在此条目） |
| S4 | 反 slop 的修复方向同向"安静的编辑式极简" | `slop-signs-visual.md:14`（单一中性表面）、`:20`（accent 每屏 1-2 次）、`:22`（标题 800-900 → 400-500 靠字号分层）、`:18, :21`（hairline）。合起来恰是"细字重大标题 + 少量暖 accent + 单一浅面"的配方（N-hm:249、N-ux:157 的推断，本文认同） |
| S5 | 性格词回退类别默认，且无禁词 | `V/references/generate.md:8` "性格 3 词（来自 brand.personality 或类别默认）"；模板 `brand.personality` 为空数组（`contract.template.json:9`）→ 几乎总是回退 |
| S6 | 类别到风格的固定映射 | `uu-style-matching.md:12` "先取产品类型的安全默认"；`:19` creative → "Neubrutalism/Brutalism"；没有 marketing-site 行（scope 却含它，`:5`） |
| S7 | 词汇一面倒 | 【实测】"克制/安静/quiet" 9 处、7 个文件（`copy-tone.md:19`、`motion-restraint.md:3`、`playbook-consumer-app.md:14`、`playbook-creative.md:14`、`playbook-marketing-site.md:16`、`slop-signs-copy-hero.md:16,21`、`routing.md:36`）；"大胆" 0 处；"激进" 1 处且只修饰"排版"。其中动效与文案语气的克制本身没错，问题是"克制"是知识库里唯一被反复给出的目标，没有任何一处给出"可以更大胆"的许可与档位。N-ux:160 记为 12 处，口径不同，不影响结论 |

### 2.4 失效或虚假声明

| # | 根因 | 证据 |
|---|---|---|
| F1 | 知识条目自称已进检查器，实际没有 | `V/assets/knowledge/slop-signs-visual.md:9` "v0.2 起进入 checks 规则" ↔ `V/scripts/checks.mjs:330-334` 无对应规则 |
| F2 | 文档层同样把计划写成了状态 | `docs/research/phase1-synthesis.md:15`（"v0.2 吸收 unslop 症状 + impeccable 规则行为"）、`:40`（"v0.2 改造 unslop ~90 条症状"）均未实现 |
| F3 | 路由表承诺的"首选知识检索"没有兑现 | `V/references/routing.md:30-38`，见 R1 |
| F4 | "对照最近三次构建"不可执行 | `hm-signature-variety.md:18, :21` ↔ `V/references/memory.md:15, :19`：没有日志结构，也不加载 |
| F5 | 改编漂移【源码抽查】 | `hm-signature-variety.md:18` 写的六轴是"形状、hero 姿态、导航、页脚、首区块、构图取舍"；上游指纹六轴是标题位置、正文构图、分隔语言、按钮语气、图片处理、显现模式（`H:references/macrostructures.md:82-96`），规则是"与最近三条中任一条共享不超过 3/6 轴"（`:96`） |
| F6 | 评测层看不见"同一种设计语言" | `eval/rubric.md:10` 的"反模板化"只数 slop 症状 + 换名测试；E5 报告记 D 臂"真实模板脸 0"、"16 份无一雷同"（`eval/results/E5-2026-11-23.md:35,47`），与本次趋同并不矛盾——它量的是形态是否雷同、有没有丑模板，不是与基线是否同语 |

## 三、可借鉴机制对照表

"结论"一栏除注明出处外均为【推断】。"采用" = 机制原样可用；"改造后采用" = 机制保留、落点或强度改写；"不采用" = 写明理由，避免以后重提。

| 上游机制 | 出处 | 对应根因 | 结论与理由 |
|---|---|---|---|
| **方向怎么来** | | | |
| 掷骰指派：候选按共鸣排序，脚本用哈希定下标，下标恒 ≥3，模型排前两位的永不被指派；写码前必须先跑 | `I:crates/context/src/concept_seed.rs:477-484`；`I:skill/reference/new-work-world.md:10` | M1 | **改造后采用**（P0-1、P0-2）。去掉"契约违规"措辞与外部 catalog；只在"无视觉权威"的从零生成触发；加一张 PICK 卡让用户看见模型的首选。理由：把选择从品味函数手里拿走 |
| 套路槽：类别默认页 + 它可预测的反面 + brief 的字面联想，三者不进候选；字面联想至多占 1 个 | `I:skill/reference/new-work-world.md:7` | M1、S6 | **采用**。Vismith 没有"什么不许当候选"的概念 |
| 多候选跨 ≥3 材料族，近似重复只算一个 | `I:skill/reference/new-work-world.md:8` | M1 | **改造后采用**。候选 5–7 个；"材料族"由模型自标，不建固定词表 |
| 校准：点名饱和外观；"只凭类别"或"类别+回避"能猜出即重做；书卷、温暖、儿童题材不豁免；"你最先想到的那套配色视为已花掉"；字体"第一反应"名单（书→衬线、科技→等宽不算理由） | `I:skill/reference/new-work.md:56-62`；`H:references/fonts.md:13,15`；`H:references/gates.md:71` | 知识缺失、S2–S4 | **采用**（P0-3）。上游按宿主写的先验改成宿主无关的表述；字体名单不做禁令，做"需要理由" |
| PICK 卡 + 类别标准出口 + 提问时不得先抛出自己的长相 | `I:skill/reference/new-work-world.md:11,13`；`I:skill/reference/new-work.md:28` | M1、M2 | **改造后采用**（待 D2、D4）。给"熟悉但有效"一个诚实位置，又不让它领位；"问题里点名的方向就是答案会确认的方向" |
| 默认路径"发牌"：脚本从 50 个带样张的主题里发 3 张，屏蔽最近 3 次，三张两两不同轴 | `H:SKILL.md:98`；`H:scripts/theme.mjs:129-153, 221-268` | M1 | **不采用**。成本是维护带样张的主题库，且固定目录本身会收敛（见"查表收敛"）。只取"两两不同轴"的候选检验思路（`H:scripts/theme.mjs:136-143`【已核】） |
| 自定义路径"放下第一稿 → 三个相距最远的方向 → 选总监会力争的，绝不最安全"；镜像测试进协议 | `H:references/direction.md:19-20`；`H:SKILL.md:80` | M1、M7 | **改造后采用**。"放下第一稿"与镜像测试原样吸收；"三选一"改为掷骰——选择交回模型等于交回品味函数；"最安全不得作理由"保留 |
| 挑战者：外部条目与自己的方向对垒，按两轴裁决，输了也要"捐"一条纪律 | `I:crates/context/src/seed_text.rs:8` | — | **不采用**。依赖在线 catalog 或人工批准库，违反零网络边界（`V/SKILL.md:43`） |
| 意图决定发明额度与世界可借范围；工作屏只借字体声部、配色、密度、一个签名动作 | `I:skill/SKILL.src.md:17`；`I:skill/reference/mode-operate.md:7-11` | M5 | **改造后采用**（P1-2，意图轴加一列） |
| **命名长相与大胆度** | | | |
| gate 65：奶白纸（L≥90，色相 55–105）+ 高对比衬线 + 陶土/赭 accent（色相 15–55）；修法"先 accent、再纸面、后标题字" | `H:references/gates.md:64`；`H:scripts/sloplint.mjs:2498-2509` | M4 | **采用数值，改造落点**（P0-4）。上游是 FAIL 级且读 CSS 变量与 stamp；Vismith 只读契约 token，落成 warning + heuristic |
| Template look："不是 slop，而是没人做决定时干净屏幕的落点"（冷灰底 + Inter + 一个品牌色按钮等四条）+ 换名终检 | `U:references/signs.md:111-118`；`U:SKILL.md:236` | 知识缺失、M6 | **采用**（P0-3 第二组；P0-1 换名测试）。补上"冷调干净默认"这一半 |
| 三组默认 + "除非 brief 明确要求" | `X:stack/CLAUDE.md:22-25` | 知识缺失 | **只取命名**。"不取训练分布的安全中心"与 Vismith 的 defaults-not-bans 冲突，改为"未钉死时不得直接落默认"（D4） |
| 选定前先否决默认并给一段理由 | `X:stack/.claude/commands/design-plan.md:21-26` | M1 | **改造后采用**：理由必须引用 brief 里的真实素材。"一处大胆、其余安静"不取，它会把大胆降成点缀 |
| posture 四档：Restrained（accent <5% 视口）、Committed（一色占 30–60% 表面）、Full palette（3–4 个角色色）、Drenched（表面即色） | `H:references/craft.md:25-26`；`I:skill/reference/new-work.md:54` | M8、S7 | **采用**（P1-2）。数值只在 restrained 档有上游测量支撑；Vismith 无渲染层，如实标"只能声明" |
| "灰底一个 accent 不是克制"、generic quiet、薄区块/空带/空图、"Full is the floor" | `I:skill/reference/mode-operate.md:7`；`I:skill/reference/quieter.md:33`；`H:references/gates.md:107,109,111,227`；`H:references/direction.md:13` | M6、S7 | **改造后采用**（P1-4）。不加渲染阈值，只写失败类与评审问句 |
| 大胆 = 放大系统已有的东西，不是加效果；"Busy is louder, not bolder" | `I:skill/reference/bolder.md:5-17`；`I:skill/reference/visualize.md:17` | M8 | **采用一句话**，作 posture 的说明 |
| 渲染层阈值（accent >5% WARN、>8% FAIL；单屏 >95 词；160px 空带） | `H:scripts/sloplint-render.mjs:630, 677-685, 524-532, 968` | — | **不采用**。Vismith 无渲染层（ADR-4，`V/references/critique.md:29-30`），阈值无法执行 |
| **反例：查表收敛**。类别 → 首选风格且查表压过检索；192 类别只落到 25 个首选；未命中回退 Minimalism + 同一套蓝橙 token；`--variance` 十档实为三档且只换标签，组件 CSS 与风格无关 | `X:scripts/design_system.py:441-447, 394-408, 71-87, 499-501`；N-ux:30, 71, 82-84 | 反面教材 | **不采用，并作为警戒**：(a) 不建"类别 → 一个答案"的表，`uu-style-matching.md:14-19` 已是雏形，P1-6 改为每类多个候选；(b) 档位必须与 token 耦合，否则只是换标签；(c) "禁用于"这类列必须进输出。上游自己也把"独特性"外包给了不在仓库里的插件（`X:stack/docs/STACK.md:33`，N-ux:240） |
| **评审与落地** | | | |
| 评审闭环：零上下文评审者、首词裁决 recapture/rebuild/fix/ship、条数上限、只定位不修、修复后自评、两轮封顶、无效截图整轮作废 | `I:agents/impeccable-finish-reviewer.md:29-49`；`I:skill/reference/new-work.md:112-124`；`H:references/gates.md:239-243` | M6 | **改造后采用**（P1-1）。截图可选；无子代理时降级并标注 |
| 评审必问："这一屏像不像模型会为这个 brief 做的东西？哪里露馅？""每屏有没有大到能成为理由的东西？"；方向特异性先于检测器输出作答；结尾写"修复时不得稀释什么" | `H:references/review-hero.md:16`；`H:references/review-finish.md:9,19`；`I:skill/reference/critique.md:63,165` | M6 | **采用**。这是"见过没有"在 Vismith 里第一次有提问点 |
| 写码前六轴自评（各 1–5，任一 <3 先返工） | `H:references/gates.md:34-47` | M6 | **改造后采用**（P1-5）。上游也不机器校验这一行（N-hm:124），不得写成硬门禁；无历史时"差异"轴标 n/a |
| 方向契约 + 评审逐块对照 + 知识随命令输出注入（防文件被截断或未读） | `I:skill/reference/new-work.md:66`；`I:agents/impeccable-finish-reviewer.md:33`；`I:crates/context/src/concept_seed.rs:56-68` | M3、M7 | **改造后采用**。六块约 150 词缩成"五行 + 选择理由 + 被弃候选 + 指纹"；"随输出注入"落在 direction.mjs 的输出里 |
| 构建日志：字段化、保留 20 条、发牌与发结构时屏蔽最近 3 条；指纹六轴与"不超过 3/6"规则 | `H:SKILL.md:140`；`H:scripts/theme.mjs:81-101`；`H:references/macrostructures.md:82-96` | M7、F4、F5 | **改造后采用**（P1-3）。加材料轴，因为上游六轴全是结构与工艺声部，对"纸墨朱砂"不敏感 |
| 结论三态 + 门禁 + "What's working" + "没有观测就没有发现" | `X:stack/.claude/agents/design-review.md:72, 86-87, 93-96`；`X:stack/docs/WORKFLOW.md:83` | M6 | **改造后采用**：取"保留好决定"与"无观测不报"，不取"无轮次上限" |
| **反例：七阶段评审没有"独特性"这一维**，品味只放在开工前的一次性承诺里 | `X:stack/.claude/agents/design-review.md:29-64`；`X:stack/CLAUDE.md:21-26`（N-ux:110） | 评测盲点 | **不采用其清单**。Vismith 的 critique 与 eval 都要补"分离度"这一问，否则会重复"全绿但同语" |
| 来源审计：输出里带"这是内置默认不是数据命中"的标记，并要求向用户声明 | `X:scripts/design_system.py:603-617`；`X:SKILL.md:174` | R4 | **改造后采用**（P1-3：decisions 的"依据"列写条目 id、original 或 default-fallback） |
| 对照评测：无技能对照臂、同题两次、模糊 brief、"技能有没有被加载"的痕迹探测 | `H:eval/gen-cli.mjs:16-20, 144-160`；`H:eval/briefs.json:74-245` | 验证 | **采用**（§五、P2-3） |

## 四、改进项清单

**四份笔记的出入与本方案的取舍**：
- 候选数：N-un 建议 3 个 World、N-hm 建议 3 个方向、N-imp 建议 7 个 → 统一为 5–7 个（D5），保留"跨材料族"的硬约束。
- 选择方式：N-hm I1、N-ux P1、N-un #1 都是"模型写候选并选一个 + 理由"，只有 N-imp 建议脚本指派 → 采用脚本指派；"选择理由"改写为"候选的共鸣行 + 被弃联想的留痕"。
- 条目名称：四个提案（`hm-named-look` / `direction-rut-and-calibration` / `default-directions-to-reject` / `slop-template-look`）合并为一个 `spent-looks.md`；姿态档位不进该条目，进 `tokens-starting-values.md`（3,072 B 预算所限）。
- 判定数值：N-ux:219 用 HSL 口径（纸面色相 20–50°、强调色 10–25°），N-hm:268 用 gate 65 的 OKLCH 口径 → 统一用后者（有上游实现，且本次有校准数据）。
- 记忆载体：N-un:201 主张读 `decisions.log.md` 最近 3 行，N-hm:288 主张新建 `builds.json` → 采用后者（机器可读，不动 decisions.log 的表格格式）。
- 停等：N-un:189 主张硬停，其余默认继续 → 列为 D2。
- 检查范围：N-imp:287 列了一串可静态判的"丑 AI 风"子集（渐变文字、glow、eyebrow…）→ 本轮只做"命名长相"一条；"丑 AI 风"的静态子集不进本轮，`slop-signs-visual.md:9` 的声明据实改为未实现。

每项末尾标注：该建议的依据是【源码】（上游或本仓库已有）还是【推断】（本文设计）。

### P0（7 项）

#### P0-1 重写 generate.md §1：先弃用第一联想，再多候选，掷骰后只固化被指派方向
- **文件**：`V/references/generate.md:5-12`（§1）；`V/references/redesign.md:15` 随 P1-7 同步。
- **改成**：
  - (a) **弃用**：一行写下"这个 brief 不假思索会得到的页面"（骨架、气质、配色）与"我为这类 brief 最先想到的那套配色"，两者标注"已弃用，不得作候选"。
  - (b) **套路槽**：写下这类产品默认长什么样、它可预测的反面、brief 字面联想出的画面——不得作候选；brief 的字面联想至多占 1 个。
  - (c) **候选 5–7 个**，按共鸣排序，每个两行：由 brief 或受众世界的哪个具体名词推出；长相（纸面与墨色、标题字声部、强调色、一个签名）。同一材料族至多 3 个，候选只有 5 个时至多 2 个；近似重复只算一个。
  - (d) **掷骰**：`node scripts/direction.mjs roll --count N`，只固化被指派的那个。模型自己的第一名只作一张 PICK，附"熟悉风险"一行，不领位。自行重掷只接受事实性理由，"不喜欢"不是理由；此前展示过的候选全部作废。
  - (e) **校准**：对照 `assets/knowledge/spent-looks.md`。"只凭类别"或"类别+回避"就能猜出美学 → 回到 (b)；温暖、书卷、儿童题材不构成豁免；brief 钉死的是世界，不是它最软的呈现。
  - (f) **换名/镜像测试**：把产品名换成同类另一产品，五行仍成立 → 重写 World 与 Signature；"同一句 brief 建两次会得到同一骨架吗？"会 → 先换一个决定再继续。
  - (g) **五行只写给被指派方向**。World 恢复为"场所或材料"，并决定中性色 tint、accent 与视觉；Moments 恢复为"1–2 处允许丰富色彩、材质、细节的位置"；Character 禁用 clean/modern/sleek/minimal/premium 与"简洁/现代/精致/极简/高级"，删除"或类别默认"。
  - (h) **回复第一段三行**：被指派方向（五行）、PICK（一行）、类别标准出口（一行）；默认继续。
  - (i) **边界**：契约已存在且 `style.direction` 不是占位，或用户/brief 已把世界与首屏体验都钉死 → 跳过 (a)–(d)，只做 (e)–(g)；局部扩展不掷。
- **解决**：M1、S5。这是整套方案里唯一直接作用于"选哪个方向"的改动。
- **依据**：`I:skill/reference/new-work-world.md:7-11`（套路槽、候选、PICK）、`:13`（重掷理由）、`I:crates/context/src/concept_seed.rs:477-484`（下标 ≥3）、`I:skill/reference/new-work.md:34`（局部扩展不掷）、`:58-62`（校准）；`H:references/direction.md:19-20`、`H:SKILL.md:80`；`U:SKILL.md:59-61`（禁词、World、Moments）。
- **风险**：① 候选同质时掷骰无效（N-imp:118 的推断，本文认同），靠 (b)(c) 兜底，分诊见 §五；② 被指派方向贴合度可能偏低，用 (c) 的"共鸣行"兜底，PICK 让用户一句话改向；③ `V/assets/budget.json:4` 给 `references/*.md` 的上限是 6,144 B，generate.md 现 3,168 B【实测】，本项预计 +1.3–1.6 KB，须跑 `node scripts/budget.mjs`，超限则把 (a)–(f) 拆到新的 `references/direction.md`；④ 协议变长，模型可能跳步，由 P0-2 的脚本输出兜底。
- **标注**：机制【源码】；能否在 Vismith 上降低趋同【推断】（§七）。

#### P0-2 新增 scripts/direction.mjs：掷骰指派 + 指纹日志
- **文件**：`vismith/scripts/direction.mjs`（新）；`V/SKILL.md:29-32` 脚本速查加一行；`V/references/routing.md:42-48` 无 Node 模式加一条。
- **改成**：零依赖 Node ESM，三个子命令。
  - `roll --count 5..7 [--reroll N] [--json]`：每次生成随机 seed key；`assigned = 3 + floor(u × (count − 2))`，u 取 SHA-256(seed key + 轮次标记) 的前 4 字节除以 2^32 → 下标恒 ≥3，前两位永不被指派。输出 `ASSIGNED INDEX`、`SEED KEY`、重掷规则，并在每次输出末尾重述 §1 的五个步骤（防 generate.md 被截断或未被读到）。`--json` 供收尾写入记录。
  - `recent [--n 3]`：打印 `.vismith/builds.json` 最近 N 条指纹（字段见 P1-3）。
  - `log --json '<对象>'`：校验必填字段后追加，保留最近 20 条，并打印与最近 3 条的轴重叠数。
  - 无 Node：模型自行取第 3 位以后，记录 `roll: manual`。
- **解决**：M1（"差异化要靠机制不靠自觉"第一次有可执行步骤，`V/assets/knowledge/hm-signature-variety.md:12`）、M7（指纹有落盘与读取点）。
- **依据**：`I:crates/context/src/concept_seed.rs:406-409, 477-484`；`I:crates/context/src/seed_text.rs:45`（重掷淘汰）、`:63-67`（抗截断重述）；`H:SKILL.md:98`（manual 退化）、`:140` 与 `H:scripts/theme.mjs:81-101`（日志字段、保留 20 条）。
- **风险**：多一个脚本就多一份维护面；随机 key 不可复现，SEED KEY 必须进记录；"已确立的世界不重掷"的边界若写不清，refine/redesign 会被误触发（P1-7 一并处理）。
- **标注**：下标公式【源码】；其余实现【推断】。

#### P0-3 新增知识条目 spent-looks.md，并在三处点名
- **文件**：`vismith/assets/knowledge/spent-looks.md`（新）；`V/assets/knowledge/SOURCES.md` 登记；`V/references/generate.md` §1 与 §5；`V/references/critique.md:18-27`。
- **改成**：
  - frontmatter：id `spent-looks`；title「已花掉的默认长相（防趋同校准）」；category `anti-slop`；product_types 全六类；source `original`。
  - 正文（≤3,072 B，`V/assets/budget.json:5`）：
    1. 定义：这些不是 slop，它们体面、可用；它们是"没人做方向决定时干净屏幕的落点"和"模型最先想到的那套"。brief 没钉死时出现，就是默认，不是选择。
    2. A 组·暖调文艺默认：浅暖纸面（奶白、米白、象牙、亚麻）+ 高对比衬线大标题 + 陶土/朱砂/赭红强调色。数值见 CHK-11。
    3. B 组·干净默认：近中性灰底 + Inter/system + 白字 + 一个品牌色按钮；浅底 + 一个胆小的强调色；全部居中堆叠；等宽等高的同类卡片并排。
    4. C 组·潮流替身：近黑底 + 一个霓虹/酸性强调色 + 发光边；报刊细线 + 斜体衬线 + 小号宽字距等宽标签；平涂饱和色 + 黑框 + 硬偏移阴影 + 压缩粗体。玻璃、颗粒、噪点、霓虹、bento——换一个潮流不等于有方向。
    5. 何时允许：brief 明示；真实品牌资产如此；内容世界确实是这种材料（出版社、酒庄、文创）。允许时写进契约并带证据，不默默使用。
    6. 处置顺序：先换强调色，再换纸面，最后换标题字；同色系换皮不算换方向；回到 brief 的真实素材重推材料（见 hm-theme-material）。
    7. 自检三问：只凭类别能猜出吗？类别加上"我要回避什么"能猜出吗？温暖、书卷、儿童题材算不算理由？前两问答"是"即重做，第三问答"不算"。
  - 点名处：generate §1(e) 按路径直接读本条，不走可弃权的检索；generate §5 自检加一行"对照 spent-looks 逐条标：未命中 / 命中且已改 / 命中且 brief 允许（写证据）"；critique §2 加一项"已花掉的默认长相"，并在 `:27` 的降级规则后加例外："命中命名长相且 brief 未要求，属规则判断，置信度按高计，报'问题'不报'建议'"。
- **解决**：知识库"反丑不反平庸"的空档（N-hm:248、N-ux:157、N-un:68 三份笔记独立得出同一结论）；给评审一个可点名的对象。
- **依据**：`H:references/gates.md:64, 215`、`H:references/direction.md:26-32`；`I:skill/reference/new-work.md:58-62`；`U:references/signs.md:111-118`、`U:SKILL.md:213,215`；`X:stack/CLAUDE.md:23-25`。
- **风险**：误伤正当方向（出版社、酒庄）→ 第 5 条给出口；名单外的衬线漏网 → CHK-11 的标题字条件同时认通用族 `serif` 兜底；新增后需跑 `search.mjs` 确认能被新检索词召回（P0-5）。
- **标注**：三组长相的内容【源码】；分组方式与自检三问【推断】。

#### P0-4 checks.mjs 增加 CHK-11：命名长相（可计算的启发式）
- **文件**：`V/scripts/checks.mjs`（RULES 表 `:330-334` 之后）；`V/scripts/lib/colors.mjs`（新增 `srgbToOklch`）；`V/references/critique.md:7-11` 解读规则加一行。
- **改成**：
  - `colors.mjs` 新增 `srgbToOklch({r,g,b}) → {L,C,H}`（标准 OKLab 换算，自行实现；现有 `parseColor` 可解析 hex/rgb/hsl，`:4-28`）。
  - **CHK-11a `named-look`**（warning + heuristic，按 `checks.mjs:90-92` 属 reflex，可带证据豁免）。只读契约：纸面取 `tokens.colors.surface`，强调色取 `tokens.colors.accent`、没有则 `colors.primary`，标题字取 `typography.display` 的首个字族。三条件同时成立才报：
    - 纸面：L ≥ 0.90 且 C ≥ 0.006 且 55 ≤ H ≤ 105 —— 浅、微暖、偏黄（奶白到米白）
    - 强调色：C ≥ 0.08 且 15 ≤ H ≤ 55 —— 陶土、朱砂、赭红、珊瑚
    - 标题字：首字族在高对比衬线名单内（Playfair、Cormorant、Fraunces、Instrument Serif、Newsreader、DM Serif、Bodoni/Didot、思源宋体/Noto Serif SC、宋体类），或字体栈以通用族 `serif` 兜底且不含 `sans-serif`
  - detail 打印实测值（如 `paper #F7F4EE L0.97 C0.01 H85 · accent #C65D3B C0.14 H38 · display Playfair Display`）；fix_hint："疑似已花掉的默认长相：动一个轴——先强调色，再纸面，后标题字；brief 确实要求则在 rules.json 写明证据豁免"；verify："重跑 checks.mjs，CHK-11 named-look 清零或已留痕"。只中两条 → `info`（"距命名长相一步"）。
  - **CHK-11b `template-default-direction`**（warning + certain）：`contract.style.direction` 为空，或等于旧模板文案"简洁数据密集型；低饱和主色 + 高对比数据色"，且 `typography.display` 仍为 Inter → "方向未经决策（仍为契约模板占位）"。
  - 校准数据【实测，标准 OKLab 换算】——纸面：`#F7F4EE` L0.968/C0.009/H85、`#FAF6EF` L0.974/C0.010/H82、`#FFF0E6` L0.964/C0.021/H56 命中；`#FFFFFF`（C0）、`#F8FAFC`（C0.003/H248）、`#EDEDED`（C0）、`#F0F4F0`（H146）不命中。强调色：`#C65D3B` H38、`#E34234` H29、`#EA580C` H41 命中；`#F59E0B`（H70）、`#2563EB`（H263）不命中。已知漏报：CSS 的 beige `#F5F5DC` 色相约 107，超上界。已知误报方向：品牌主色本身是正红（`#DC2626` H27）。
- **解决**：M4；让"三次复现的长相"至少有一条确定性可见的提示，"静态全绿"不再等于"没有已知问题"。
- **依据**：`H:references/gates.md:64`、`H:scripts/sloplint.mjs:2498-2509`（三条件与修复顺序）；`V/SKILL.md:38`（heuristic 先确认）；`V/scripts/checks.mjs:90-92`（tierOf）。
- **风险**：只读契约 token——项目把纸面写在 CSS 变量而未登记进契约时查不到（靠契约纪律，不扩到扫 CSS 变量，否则误报上升）；`parseColor` 不认 `oklch()` 字面量；heuristic 不阻断交付（设计如此），被一律豁免时只能靠 `V/assets/knowledge/hm-gate-tiering.md:19` 的人工判断；阈值只在 42 个色样上校准过，上线前应在 E5 的 32 份产物上批量跑一遍（§五）。
- **标注**：阈值与三条件【源码】；落到契约 token 与 info 级降档【推断】。

#### P0-5 修路由检索词与检索元数据
- **文件**：`V/references/routing.md:35,37`；`V/scripts/search.mjs:111`；`V/assets/synonyms.json`（可选）。
- **改成**：
  - `routing.md:37` creative 的 generate 检索词 "方向 signature" → "风格 主题 材料 趋同"。
  - `routing.md:35` marketing-site 的 "方向 营销 hero" 之后追加第二步 "风格 主题 材料 趋同"，并在表下加一句"分号分隔的检索词分两次查"。
  - `search.mjs:111` 的 `metaLower` 加入 `d.id`。
  - 可选：`synonyms.json` 增一组 `"direction": ["方向", "风格", "签名", "趋同"]`（该文件自注"保持精简，避免过度召回"，`:2`，故列为可选）。
  - 协议关键知识不走检索：P0-3 的条目由 generate §1 按路径直接读。
- **实测依据**（2026-11-29，HEAD，只读运行 `search.mjs`）：现状见 R1。候选词 "风格 主题 材料 趋同" 对 creative 与 marketing-site 均返回 hm-theme-material(16) / hm-signature-variety(6) / uu-style-matching(6)，abstain=false；"方向 签名 趋同 指纹" 返回 hm-signature-variety(11) 居首。
- **解决**：R1、R2。
- **风险**：id 计分会改变全库排序，仓库内没有检索回归测试（grep `ndcg` 只命中文档）→ 改后对现有六类路由词各跑一次前后对照，并补最小 fixtures；只解决 creative 与 marketing-site 两行，其余四类本轮不动。
- **标注**：现状【实测】；改后排序【推断，需复跑确认】。

#### P0-6 改契约模板默认与"只教克制"的条目
- **文件**：`V/assets/templates/contract.template.json:9,13,35-36`；`V/references/contract.md:13-14`；`V/assets/knowledge/tokens-starting-values.md:19`；`slop-signs-visual.md:20,22`；`hm-theme-material.md:16`。
- **改成**：
  - 模板：`style.direction` 改为空串，`typography.display` 改为空串；`provenance.note` 写"模板草案：方向、标题字、主色均未决策"。`primary` 与 body 留作数值起点。
  - `contract.md:13` 删"默认推荐" → "给三个在材料上相距最远的方向（纸面明暗、标题字声部、强调色带两两不同），不给默认推荐；提问里不先抛出自己的长相；用户说'你定' → 走 generate §1 的掷骰"。
  - `contract.md:14` "直接给一套与类别匹配的默认值" → "起步数值只作数值：标题字留空，方向定了再填"。
  - `tokens-starting-values.md:19` "accent 只占屏百分之几" → "这是 restrained 档的值；committed 档允许一个饱和色经表面承载 30–60%，full-palette 用 3–4 个角色色，drenched 整面即色（档位见 P1-2）"。
  - `slop-signs-visual.md:20` 加限定"（修的是'全都在强调'，不是要求整页安静）"；`:22` 加限定"（修的是字重堆叠；标题字声部由方向决定，粗衬线、粗黑体都可用）"。
  - `hm-theme-material.md:16` 句末加"（示例只示意推导方式；'纸+衬线'是最常见的第一联想，见 spent-looks）"。
- **解决**：S1–S4。
- **依据**：`H:references/craft.md:25-26`（四档数值）、`H:references/gates.md:71`（Inter 作标题字属"第一反应"）；`I:skill/reference/mode-operate.md:7`、`quieter.md:33`（克制不等于灰底一个 accent）；`U:references/signs.md:115`（冷灰底 + Inter + 一个品牌色按钮即 Template look 的样本）。
- **风险**：模板留空会让"最少问三次"的引导多一步；需确认 `contract.mjs validate/show` 对空串无副作用（schema 只要求 `style.direction` 是字符串，`V/assets/contract.schema.json:70-72`，空串可过）；`tokens-starting-values.md` 现 2,119 B / 3,072 B，加句后仍要过预算；现有项目契约不受影响。
- **标注**：改动位置均为【源码】；"这几行是趋同的放大器"为【推断】（N-ux:262 同）。

#### P0-7 修正 slop-signs-visual.md:9 的失实声明
- **文件**：`V/assets/knowledge/slop-signs-visual.md:9`。
- **改成**：scope_note 中的"v0.2 起进入 checks 规则" → "尚未脚本化，终检人工对照；配色与标题字的组合检查见 CHK-11 与 spent-looks"（CHK-11 落地后同步措辞）。
- **解决**：F1；检索到该条时不再误以为已有确定性检查。
- **依据**：`V/scripts/checks.mjs:330-334`。
- **风险**：无。F2 属历史文档，不在本轮写范围（§七）。
- **标注**：【源码】。

### P1（7 项）

#### P1-1 critique.md §3：从占位改为"协议先行、截图可选"
- **文件**：`V/references/critique.md:29-33`。
- **改成**：
  - **输入**：截图（宿主可截时）或改动文件 + brief + 契约 `style`（五行、选择理由、被弃候选）；不拿建造者的解释。
  - **锚点**：先答两句，再看 checks 输出——"这一屏像不像模型会为这个 brief 做的东西？哪里露馅？""每屏有没有一个大到能成为理由的东西？"（第二句只对 persuade/experience）。
  - **处置词**：首行 `recapture` / `rebuild` / `fix` / `ship`。无有效截图 → recapture；方向没被执行，或命中命名长相且无豁免 → rebuild；有实质修复项 → fix；否则 ship。父上下文照报，不得软化。
  - **条数与格式**：至多 5 条，按代价排序，每条"问题、位置、会怎么做"；只定位不修。
  - **保留清单**：结尾一句"修复时不得稀释什么"。
  - **轮次**：1 次评审 + 至多 1 轮确认；建造者对每条自评 resolved / partial / unresolved；结果行写 `reviews/`。
  - **隔离**：有子代理 → 新上下文评审，建造者不读评审指令；无 → 同上下文执行，报告首行标 `DEGRADED: in-thread`。无浏览器 → 维持"未做像素级视觉验证"声明，两句锚点改为对代码与契约的方向特异性检查。
- **解决**：M6。
- **依据**：`H:references/gates.md:239-243`、`H:references/review-hero.md:5-16`、`H:references/review-finish.md:5-13,19`、`H:SKILL.md:150`；`I:agents/impeccable-finish-reviewer.md:29-49`、`I:skill/reference/new-work.md:112-124`、`I:skill/reference/critique.md:7-10,63`。
- **风险**：没有渲染层（ADR-4）之前只能验"协议有没有写、有没有答"，验不了效果；in-thread 评审可信度低，标注必须留痕；critique.md 现 2,750 B / 6,144 B【实测】，本项预计 +1.2 KB。
- **标注**：协议【源码】；对 Vismith 的裁剪【推断】。

#### P1-2 引入 posture（配色策略档位）
- **文件**：`V/assets/contract.schema.json:64-79`（`style` 下加可选 `posture`）；`contract.template.json`、`V/references/contract.md` §2 第 3 步；`V/references/routing.md:23-28`；`V/references/generate.md` §2；`tokens-starting-values.md:19`。
- **改成**：
  - 四档定义写进 `tokens-starting-values.md`：`restrained`——强调色是信号不是填充，只占视口很小一部分；`committed`——一个颜色经表面承载 30–60%，强调色仍是信号；`full-palette`——3–4 个具名角色色，各有职责与足迹；`drenched`——表面即颜色，墨色与规则线由它派生。
  - schema 加可选字段 `style.posture`（enum 四值，缺省 `restrained`，向后兼容）。
  - routing 意图轴加一列"默认 posture 与世界可借范围"：persuade / experience 默认 committed 起步，允许 full-palette、drenched；operate / read 默认 restrained，但世界至少要在标题字声部、分隔语言、一个签名动作上看得见。
  - generate §2：方向定了就声明 posture 并写进契约；"明暗不是默认，先写一句物理场景再定"。
- **解决**：M8、S7、M5。
- **依据**：`H:references/craft.md:25-26`、`H:references/themes/README.md:29`、`H:scripts/sloplint.mjs:861`（guard 要求 stamp 里有 posture）；`I:skill/reference/new-work.md:54`。
- **风险**：无渲染层，占比阈值不能执行，只能声明，必须如实写；档位若不与 token 耦合就会变成只换标签（见对照表"查表收敛"）；schema 加字段的版本策略见 D6。
- **标注**：四档与数值【源码】；接进意图轴【推断】。

#### P1-3 结构化构建指纹 + generate 时加载最近 3 条
- **文件**：`V/references/memory.md:6-19`；`V/references/generate.md` §1 开头与 §6；`V/assets/knowledge/hm-signature-variety.md:18,20-21`；`direction.mjs` 的 `recent` / `log`（P0-2）。
- **改成**：
  - 新文件 `.vismith/builds.json`（只追加，保留 20 条）。字段：date、mode、category、intent、page、prompt 摘要、assigned_index、seed_key、fingerprint、sources。
  - fingerprint 九轴——材料四轴：`paper`（明暗带 + 色相带）、`display`（标题字声部）、`accent`（色相带）、`posture`；结构四轴（取自上游六轴中的四个，`H:references/macrostructures.md:82-96`）：`heading`（标题位置）、`composition`（正文构图）、`divider`（分隔语言）、`button`（按钮语气）；`signature` 一个自由词。
  - memory.md:15 加例外："generate / redesign 开始时读最近 3 条 builds（`node scripts/direction.mjs recent`），其余历史照旧不加载。"
  - generate §1 第 0 步："对照最近 3 条：材料轴相同 ≥3 → 至少换 2 个材料轴；九轴相同 ≥5 → 结构也重排；同色系换皮不算换。"
  - `hm-signature-variety.md:20` "差异从结构轴上做，不是换色换图" → "结构轴与材料轴各至少换一个；只换色不算差异，只换结构也不算"；`:18` 的六轴按上游改正（F5）。
  - decisions.log 的"依据"列写知识条目 id；检索 abstain 导致的方向写 `default-fallback`，并在回复里声明。
- **解决**：M7、F4、F5、R4、R5。
- **依据**：`H:SKILL.md:140`、`H:scripts/theme.mjs:81-101`、`H:references/macrostructures.md:82-96`、`H:references/gates.md:91`；`X:scripts/design_system.py:603-617`、`X:SKILL.md:174`。
- **风险与边界**：指纹靠模型自报，无机器校验（上游亦然，N-hm:124）；阈值是起步值，需在验证中校准。`.vismith/` 是项目本地（`V/references/memory.md:3`、`V/SKILL.md:22,40`），新目录下的单次从零生成没有历史可对照，本项对那种场景无效【推断】，那是 P0-1、P0-2 的职责；本项只解决同一项目多页、多版本的材料层收敛。这也是它不列 P0 的原因。
- **标注**：机制【源码】；材料四轴与九轴阈值【推断】。

#### P1-4 把"平庸的克制"写成失败类
- **文件**：`V/assets/knowledge/hm-screen-budget.md`（追加）；`V/references/critique.md` §2；`V/references/refine.md:12-13`。
- **改成**：
  - hm-screen-budget 追加：薄区块（只有标题 + 一段）、空带（hero 内容与折叠线之间 160px 以上空白）、空图位或空彩盒、整屏没有主角、浅底 + 一个胆小的强调色——修法是加体量（放大视觉或标题、合并区块），不是加字，也不是缩间距；好的克制以砍掉了什么计，不以剩了多少计。
  - critique §2 加一问："每屏有没有一个大到能成为理由的东西？"
  - refine.md:13 "判档依据：checks 输出 + 契约偏离度" → 追加"方向特异性（换名测试、命名长相、与最近指纹的重叠）"；`refine.md:12` 的 no-change 加条件"且换名测试通过、未命中命名长相"。
- **解决**：M6 的另一半——全绿但平庸的页面不再被判"已经很好"。
- **依据**：`H:references/gates.md:107,109,111,227,44-47`、`H:references/direction.md:13,28`、`H:references/layout.md:41`、`H:references/review-finish.md:9`；`U:SKILL.md:17`。
- **风险**：与同条目的词量上限是一体两面，措辞要防止"为了满而堆元素"；160px 等数值来自上游渲染层，无渲染层时只能人工估计。
- **标注**：【源码】。

#### P1-5 写码前方向自评
- **文件**：`V/references/generate.md` §5 之前。
- **改成**：对计划中的页面按 哲学 / 层次 / 执行 / 专属性 / 克制 / 差异 各打 1–5；任一 <3 先返工再写码；专属性 5 分 = 只可能属于这个产品；克制 5 分 = 砍掉了一个自己喜欢的东西；差异轴在无历史时标 n/a；全 5 要写砍了什么；结果一行进 decisions.log。
- **解决**：M6（现在的自检只有确定性检查与功能清单，`V/references/generate.md:33-36`）。
- **依据**：`H:references/gates.md:34-47`。
- **风险**：自报，不机器校验（上游也不校验，N-hm:124），协议里不得称其为门禁；占用 generate.md 预算。
- **标注**：【源码】。

#### P1-6 修正方向类条目的 scope 与"类别默认"
- **文件**：`V/SKILL.md:36`（铁律 2）；`V/assets/knowledge/uu-style-matching.md:12,14-19`；`hm-signature-variety.md:5`；`hm-theme-material.md:5`。
- **改成**：
  - 铁律 2 加半句："类别默认是候选之一，不是方向本身；brief 未钉死时不得直接落类别默认。"
  - `uu-style-matching.md:12` "先取产品类型的安全默认" → "先取 2–3 个类别候选，再按 brand.personality 推移，推移的维度写明"；`:19` creative → Brutalism 改为"候选之一"。
  - 两个 hm 条目的 product_types 扩到全六类（R3）。
- **解决**：R3、S6；把铁律 2 与防趋同的张力摆到明面。
- **依据**：`I:skill/reference/craft-floor.md:21-27`（轴自由时伸手拿默认 = 没有做决定）、`I:skill/SKILL.src.md:30`（brief wins）；`U:SKILL.md:56,215`。
- **风险**：动铁律措辞是产品取向决策（D4）；SKILL.md 现 4,273 B / 8,192 B【实测】。
- **标注**：以【推断】为主。

#### P1-7 redesign.md §3 同步
- **文件**：`V/references/redesign.md:14-15`。
- **改成**："大改（换风格方向）走 generate.md §1 的完整协议，含掷骰；微调、中度不掷，但要过校准与换名测试；新方向与旧方向的差异写在材料轴与结构轴上，同色系换皮不算换方向；旧页面作为反参照。"
- **解决**：redesign 路径与 generate 同构的趋同。
- **依据**：`I:skill/reference/new-work.md:11-15`（重设计与无视觉权威触发，既有世界不触发）、`I:skill/SKILL.src.md:31`（旧外观当作证据与反参照）。
- **风险**：小。
- **标注**：机制【源码】，落地【推断】。

### P2（3 项）

#### P2-1 "第一反应"标题字提示（info 级）
- **文件**：`V/scripts/checks.mjs`（CHK-11c）。
- **改成**：标题字首字族在名单内（Inter、Roboto、Open Sans、Poppins、Lato、system-ui；Playfair、Cormorant、Fraunces、Instrument Serif、Newsreader、DM Serif 等）→ `info`："第一反应字体，决策记录里需要一句理由"。
- **解决**：S1、S3 的另一半。
- **依据**：`I:skill/reference/new-work.md:56`；`H:references/gates.md:71`、`H:references/fonts.md:15`。
- **风险**：噪声大（Inter 是大量真实产品的有意选择），所以只到 info；中文项目的常见默认是否入名单需人定（D9）。
- **标注**：【推断】。

#### P2-2 扩 uu-style-matching 的候选面
- **文件**：`V/assets/knowledge/uu-style-matching.md`（现 1,563 B / 3,072 B【实测】）。
- **改成**：每类给 2–3 个在材料上不同的候选，并各带"适合 / 禁用于"；marketing-site 新增一行。
- **解决**：S6；避免 marketing-site 无锚点落到第一联想。
- **依据**：`X:data/styles.csv` 的 Best For / Do Not Use For 列（MIT；上游运行时不输出后者，N-ux:50）。
- **风险**：篇幅；候选表本身可能变成新的查表收敛（对照表"查表收敛"）→ 只给候选不给答案，并要求写否决理由。
- **标注**：【推断】。

#### P2-3 把对照实验固化为评测项（E6）
- **文件**：`eval/`（新 E6-PLAN，README 登记）。
- **改成**：无技能对照臂、同题两次全新目录、"设计语言分离度"评分维、"技能有没有被加载"的痕迹探测成为常规项。
- **解决**：F6；以后每次改方向机制都有同一把尺。
- **依据**：`H:eval/gen-cli.mjs:16-20, 144-160`、`H:eval/briefs.json:74-245`；`eval/E5-PLAN.md:22-27`。
- **风险**：成本；需用户批准。
- **标注**：【推断】。

## 五、验证方案

### 5.1 设计
- 提示词：与本次实验相同的三句（两题），逐字固定；交付约束照旧。
- 臂：D′ = 改后 Vismith；A = 无技能。原三份基线产物直接复用，若模型或采样条件有变则重跑。
- 隔离：每次全新目录，无 `.vismith/` 历史，D′ 不加载其他技能；臂间隔离、禁网络（沿用 `eval/E5-PLAN.md:30`）。
- 规模：每句提示词 D′ 跑 3 次，与基线 3 份一一配对，共 9 份；预算允许时加第三题。
- 过程留痕：每份 D′ 的 decisions.log 与 builds.json 一并归档。

### 5.2 判定标准（先看 1，再看 2、3）
1. **设计语言是否分离（主判据）**。由不知道臂归属的评审者，对每份产物提取"材料指纹"四轴：纸面（明暗 + 色相带）、标题字声部、强调色（色相带）、posture。通过线：
   - D′ 与其配对基线"四轴全同"的对数 = 0/9；
   - D′ 九份之间"四轴全同"的组不超过 1 组（自身不收敛）；
   - 命名长相 A 组在 D′ 中出现 0 次，除非 brief 钉死且有带证据的豁免。
   指纹提取用脚本辅助：从契约 token 或 CSS 变量取色算 OKLCH（与 CHK-11 同一套函数），字体取 `font-family`；脚本与评分表进 eval。
2. **静态检查**。
   - 改后的 checks.mjs 跑 D′ 九份：error = 0；CHK-11 的 warning 必须"已修"或"已带证据豁免"，不允许静默存在。
   - 不回退：改前的产物用改后的 checks 复跑，error 数不增（新规则只有 warning 与 info）。
   - 灵敏度：把本次三张"纸墨朱砂"产物的实际纸面、主色、标题字手工填进一份临时契约跑 CHK-11，三张都应命中；再把 E5 的 32 份产物批量过一遍阈值，记录命中与漏报。
3. **盲评（质量不降）**。产物脱敏打标、统一 1280×800 渲染截图、两名独立 grader + 仲裁，沿用 E5 六维；"反模板"维的定义改为"分离度 + 命名长相命中"（替换 `eval/rubric.md:10` 只数 slop 症状的口径）。通过线：D′ 六维均分 ≥ 配对基线，且不低于改前 E5 D 臂均分 22.88 减 1 分（≥ 21.9）；任何一份不得因 CHK error 被判不可用。

### 5.3 前置小实验（改代码之前，约半天）
- 阈值校准：对 E5 的 32 份产物与本次 6 份产物跑 OKLCH，统计 CHK-11 三条件的命中分布，定纸面色相上界（已知 CSS beige 约 107 会漏）与是否需要第二个强调色。
- 协议可执行性：让模型照 P0-1 的草案走一遍（不写码，只出候选与掷骰记录），看它是否写出 5 个以上候选、是否标出材料族、第一联想是否被弃用。走不通就先改措辞，不要等全量评测。

### 5.4 "改了但没分开"怎么办（按顺序排查）
1. **先看痕迹**：decisions 与 builds 里有没有 assigned_index、seed key、被弃的第一联想、候选数与族数。没有 → 协议没被执行，不是机制无效。处理：把 generate §1 第一步改成"先跑 `direction.mjs roll` 再列候选"，脚本输出内嵌步骤提醒；`V/SKILL.md:26` 第 4 步前加一句"generate 且无既定方向 → 先过 §1"。
2. **候选同质**：痕迹齐全，但候选都在同一材料族、或都是"纸"的变体 → 掷骰救不了。处理：让 `direction.mjs roll` 接收每个候选的三轴标签（纸面明暗带、标题字类、强调色带），同轴超限直接拒绝并要求重列（沿用 hallmark 发牌"两两不同轴"的检验，`H:scripts/theme.mjs:136-143`）。
3. **方向分开了，但被"安全演绎"**：被指派方向写在纸上，渲染出来仍像默认。处理：把候选"长相"行的具体值写进契约 token，CHK-11 增加一项"实际 token 与方向声明值是否一致"；P1-1 的评审加逐块对照。
4. **质量掉了**：盲评低于基线。处理：看 assigned_index 的分布——若总落在最后一位，说明候选尾部贴合度差；给"事实性理由可重掷一次"的出口，并要求"共鸣行"必须引用 brief 的具体名词。
5. **以上都做了仍然趋同**：说明约束不在流程而在模型先验。两条路：引入外部材料刺激（自建小 catalog，需用户批准，D8），或承认边界——至少把三个选项摆到了用户面前（被指派、PICK、类别标准），把改向成本降到一句话。结论里如实写，不靠调参硬凑。

## 六、需要用户决定的取舍

| # | 取舍 | 选项 | 建议 |
|---|---|---|---|
| D1 | 方向由谁定 | a) 脚本掷骰为默认，用户可凭 PICK 一句话改向；b) 不掷，只做"显式弃用 + 多候选 + 理由"；c) 只在无人可问时掷 | **a**。把选择交回模型等于交回品味函数【推断】。E5 里 C 臂的方向独特性是唯一拉开 D 臂的维度（`eval/results/E5-2026-11-23.md:40,59`），但那是多层机制叠加的结果，不能单独归功于掷骰（§七）。若用户更在意"别给我意外的方向"，选 b，并接受效果未经验证 |
| D2 | 默认继续还是硬停 | a) 保持默认继续，但第一段必须写出"被指派 / PICK / 类别标准"三行；b) 写完方向硬停等确认（`U:SKILL.md:44`）；c) 掷骰后硬停 | **a**。延迟成本最低，用户随时能改向。若用户认为"掷出意外方向还继续做"是浪费，选 c |
| D3 | 掷骰的适用边界 | a) 只在"无视觉权威"的从零生成（无契约，或契约方向仍是占位，且无品牌参考）；b) 所有 generate；c) a + redesign 的大改 | **c**。既有世界不重掷；refine 永不掷 |
| D4 | "类别默认"的地位 | a) 维持铁律 2 现状；b) 改为"类别默认是候选之一，未钉死时不得直接落默认"；c) 在 b 之上给"类别标准"一个合法出口——用户主动选它时，要求给 2–3 个同类产品作工艺标尺 | **c**。既不把默认当禁令，也不让它不声不响地胜出 |
| D5 | 候选规模 | 5 个还是 7 个；同族上限 | **5 个起步、同族 ≤2**。省 token，模型注意力更稳；验证中若候选质量够，再放到 7 个、同族 ≤3 |
| D6 | 契约 schema 怎么变 | a) 指纹与被弃候选写进 contract.json；b) 过程数据另存 `.vismith/builds.json`，契约只加可选 `style.posture` | **b**。不改 `version`（`V/assets/contract.schema.json:14-19` 现只允许 1），既有契约不受影响 |
| D7 | 许可与署名 | 掷骰下标公式与 gate 65 数值属机制借鉴、零文本复制，是否在 `NOTICE` / `SOURCES.md` 加一行"机制参考"；spent-looks 条目登记为 original 还是按 unslop CC BY 署名 | **加一行**（成本一行，避免"只研究行为"与"复用机制"的边界争议）；条目用自有表述、登记 original，尾注四份研究笔记 |
| D8 | 跨项目记忆 | 是否引入用户级"最近方向日志" | **不引入**。与铁律 6 的本地边界（`V/SKILL.md:40`）冲突；跨项目分离靠随机 seed key |
| D9 | 中文语境的命名长相 | 宋体类大标题 + 米白 + 朱砂是否与英文 gate 65 同列 | **同列**，名单加思源宋体 / Noto Serif SC / 宋体类；在 5.3 的阈值校准里一并验证 |
| D10 | 评审隔离 | 有子代理 → 新上下文评审，无 → 降级并标注：写成硬规则还是建议 | **硬规则 + 允许降级留痕**。静默降级等于没有评审（`I:skill/reference/critique.md:9` 的同款理由） |
| D11 | 性格禁词范围 | 只禁 unslop 的 5 个英文词与中文"简洁/现代/精致/极简/高级"；"温暖/克制/人文"是否也禁 | **只禁前一组**；后一组不禁，但要求跟一个具体材料名词（"温暖 → 黄铜与灯下的木桌"） |

## 七、未证实与未解问题

### 未证实（无直接证据；落地与评测时需验证）
1. "多候选 + 掷骰"在 Vismith 上能降低趋同：唯一相关证据是 E5 的 C 臂（n=4，均分 23.75，报告把"世界独特性"归因于 concept-seed，`eval/results/E5-2026-11-23.md:40,59`），但 C 臂同时带在线 challengers、Calibration、craft-floor、finish reviewer，无法归因到单一机制；hallmark 自己也没有"有无技能"的对照数字（N-hm:131）。
2. "显式弃用第一联想""放下第一稿"被模型遵守的程度：三家上游都没有测试或评测项（N-hm:324）。
3. 模型会不会对被指派方向做"安全演绎"：impeccable 靠零上下文评审对照方向契约兜底；Vismith 在有渲染层之前无法验证。
4. 三次复现的"纸+墨+朱砂+衬线"由哪一行直接导致：知识库正文没有显式种子（N-un:230、N-ux:262 的 grep），S1–S7 是"放大器"的推断。
5. 本次三张 Vismith 产物各自是否经过 contract init、契约里是否留着模板默认：未核对（实验记录不在本文范围）。
6. CHK-11 的误报率与漏报率：阈值只在 42 个色样上校准，未在真实产物上批量验证；`parseColor` 不认 `oklch()`。
7. impeccable 下标公式"恒 ≥3"没有直接断言它的测试（N-imp:309），结论来自源码推导。
8. hallmark gate 65 的实际效果：未见上游公布跨提示词趋同的降幅（N-hm:322）。

### 未解问题（需要人判断，或待验证后才能定）
1. 真实代码库里"何时允许重定向"：铁律 1"已确认的设计决策不重新发明"（`V/SKILL.md:35`）与多样性目标的边界（N-hm:331）。
2. 无人可问时谁当"设计总监"：PICK 与被指派方向冲突、用户又不在场时按哪个走（P0-1 默认按被指派方向，需确认）。
3. generate.md 的预算：P0-1 与 P1-5 同入是否超 6,144 B（现 3,168 B，估算余量约 1.6 KB）；超了是否接受新增 `references/direction.md`。
4. 宿主能否稳定提供子代理做新上下文评审；不能时 in-thread 结论的可信度如何标注（D10）。
5. "反模板"与"分离度"是一维还是两维：E6 试评后定。
6. 历史文档的同类失实表述（`docs/research/phase1-synthesis.md:15,40`）是否回改，或在 v0.4 发布说明里更正。
