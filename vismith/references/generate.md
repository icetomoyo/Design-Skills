# Generate 协议（从零创建界面）

前置：路由完成；contract 已建立（无则先走 contract.md §2）。

## 1. 方向抽签（从零生成且方向未定）
方向由脚本从候选里指派，模型自己的第一名只展示、不领位。candidates.json 字段、校验规则与命令参数以 node scripts/direction.mjs --help 为准。

**1.1 适用判断**：contract.style.direction 为空或仍是模板占位，且 brief 没同时钉死风格与首屏体验 → 走 1.2–1.7。不抽签的两种情况：① brief 同时钉死风格与首屏体验，照做；② 用户点名类别默认风格，拿 2–3 个同类产品作工艺标尺做到行业水平，用户原话与标尺产品记入 decisions.log.md 的依据列。两种情况都把五行（或 brief 原话）写回 contract.style.direction，再做 1.7 的换名测试；对照 spent-looks，命中是 brief 的要求就按 §5 留证豁免。
完成判据：能指出依据（契约字段值或 brief 原话），且 style.direction 非占位。

**1.2 检索与回忆**：① 跑 search.mjs；② 读 `craft-floor-visual.md`、`archetypes-modern-ui.md`、`spent-looks.md`；③ 跑 `contract.mjs palettes --product-type <类别> --limit 12 --dir <项目根>` 查 30 套色板（自带 `DESIGN.md` 先 `extract`）并跑 `direction.mjs recent`；若用户要趣味/立体/玻璃/复古/硬件风或 `creative`/`consumer-app` 需探索材质，再跑 `contract.mjs surfaces`（日常默认 `clean-layered`）。
完成判据：已读知识并查看可用色板/表面。

**1.3 套路槽与第一联想**（只记录，不进候选）：写下这个品类不加思考永远会出的页面、它可预测的反面、brief 字面联想出的画面（合称套路槽），以及自己为这个 brief 最先想到的配色与标题字（第一联想），填入 candidates.json 的 rut 与 first_idea。
完成判据：每格是具体名词，不是形容词。

**1.4 列候选**：5–6 个，按偏好排序；**每个候选优先从 `contract.mjs palettes` 挑一套未近期使用且彼此不重复的预校准色板（填入 `palette` 字段与对应色值，绝不临场胡编彩色壁纸或暗底亮青）**。多样性靠**不同交互骨架、材料世界、字体声部与信号色带**拉开，允许全部候选都用低彩度中性/微染画布与 `restrained` 克制用色。`operate`/`read` 先落现代产品壳，禁穿道具戏服。每项写素材句（含 brief 名词）/ 纸面 / 标题字 / 强调色 / 骨架 / 投入度 / family / palette。
完成判据：每条含 brief 名词；≥3 材料族；色板彼此不重复且避开最近已用色板。

**1.5 抽签**：运行 `node scripts/direction.mjs roll --file .vismith/candidates.json`（指定明暗加 `--tone light|dark`；求稳 `--register safer`，大胆 `--register bolder`）。抽中后用 `contract.mjs init --dir <项目> --palette <id> [--surface <id>] --force` 注入（启用非默认表面时须读 `contract.mjs surface <id>` 落实 `a11y_guardrails`）。默认序号 ≥3；仅事实错误可重抽。无 Node 退化：秒数对 `(n−2)` 取模加 3。
完成判据：拿到序号与 key，色板与表面已入契约。

**1.6 回复首段**：默认继续做被指派方向，但首段先给三行 + 示意图，让用户一眼能改：
- 被指派：#k《标题》— 纸面 / 标题字 / 强调色 / 素材一句
- 模型首选：#1《标题》（只展示）
- 该品类的标准长相：一句，取自套路槽
示意图是 .vismith/direction-cards.html（候选并排，被指派高亮）：宿主能截图就贴图，否则给文件绝对路径。末句固定："回复序号即改向（含第 1 个）"。用户回序号 → node scripts/direction.mjs pick 记录改向，按所选候选重做 1.7 固化。
完成判据：三行齐全、图可见或路径可打开、末句在。

**1.7 固化**：只为要做的方向写五行，World 与 Signature 必须用候选的材料：
- Product：这个界面帮用户完成什么（一句话）
- Character：三个词各跟一个材料名词（如"粗粝 = 水泥灰纸面"）
- World：场所或材料，决定中性色 tint、强调色与图片处理
- Moments：1–2 处允许丰富色彩、材质、细节的位置
- Signature：1 个可记忆的签名元素，取自素材句里的真实事物，出现在第一屏
换名测试：把产品名换成同类另一产品后五行仍成立 → 重写 World 与 Signature。然后写回 contract.style.direction（五行原文）；decisions.log.md 追加一行：决策 = 最终要做的序号与标题（被指派或改向）；依据 = key、命中的知识条目 id（检索 abstain 记 default-fallback）、换名测试结果；备选 = key 指向的 builds.json 记录（候选标题、模型首选 #1、套路槽、第一联想都在其中）。
完成判据：style.direction 非占位；换名测试结果已留；decisions.log.md 有这一行。

## 2. Tokens 决策
- 优先用 contract.tokens；缺口（如 shadow、z-index 约定）按类别知识补默认值并写回契约（记 decision）
- 标题字与颜色：标题字（typography.display）与主色取自要做的那个候选（display_font、accent），模板默认值（Inter、#2563EB）只是占位；先验证 neutrals 对 surface 的对比度（CHK-01 必须零 error 再开工）；用色幅度由该候选的投入度决定（四档见 tokens-starting-values）；CHK-11 named-look 命中时按提示的顺序改轴（长相对照 spent-looks）

## 3. 结构与组件
- 工艺底线：严格遵循 `craft-floor-visual.md`（表面阶梯、极淡边线、禁卡片套卡片、禁左侧粗彩条、禁编号戏服、标题字重 500–600、中文单位防断词）
- 布局：先信息架构（区块清单）再网格；密度按类别与访客意图轴
- 组件：用项目已有组件库；无库时按 contract.components 规则实现最小集
- 状态：空/加载/错误/成功四态齐全（数据展示页见 §4 硬规则；检索 empty-states 知识）
- 弹层焦点三件套（硬规则，E2）：凡 aria-modal/role="dialog" 弹层必须同时实现 Tab 圈定（首尾循环不逃逸）、Esc 关闭、关闭后焦点归还触发器，生成时即完成并键盘实测。

## 4. 数据页四态默认（硬规则，E1）
数据展示页默认建四态，不待要求：
- 载入：同形骨架（非全屏 spinner），`role="status"` + `aria-busy="true"` + `sr-only` 说明
- 错误：人话说明（发生了什么+下一步）+ 错误码 + 重试按钮，`role="alert"`
- 空态：区分"筛选无结果"（清除出口）与"真空"（主行动出口）
- 成功：正常内容
实现：走异步状态机（loading/success/error + reload），禁同步 mock 直出；四态用 URL 参数（`?mock=loading|error|empty`）或次级菜单/快捷键触达，**禁在主侧栏/顶栏平铺显眼调试按钮组**。范本：`eval/results/e1/S1-seedB/src/hooks/useOverview.js`、`PageStates.jsx`。

## 5. 自检与视觉巡检循环
写完即跑：`node scripts/checks.mjs <新文件> --contract .vismith/contract.json`；有可渲染入口必跑 `node scripts/capture.mjs <入口> --viewports 1280x800,390x844 --slices --wait 600`。
- 静态与渲染（`V-01~V-11`）Floor error 全清，`CHK-13/14`、`V-06~V-11`（高彩占比/SVG 图形边线/APCA 暗底发灰/首屏腰斩/键盘焦点环/移动端触控与折行）告警逐条核修
- **强制看图**：严格按 `references/visual-check.md` 打开原尺寸切片过六维像素清单，至少完成 1 轮“挑刺 → 修复 → 重截复验”（0 error ≠ ship）；无浏览器/无看图能力如实降级声明
- CHK-11：清零模板占位；named-look 已修或在 `.vismith/rules.json` 留 brief 证据豁免
- 功能验收清单逐条对照

## 6. 收尾
decisions.log.md：方向抽签行已在 §1.7 写入，这里补记新 token 与依据的知识条目 id；新页面若有页面级约束写入 contract.constraints.pages。
