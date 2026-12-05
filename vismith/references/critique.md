# Critique / Review 协议（M4）

三层审查：语义启发（Agent 独立判断）+ 静态检查（checks.mjs）+ 渲染视觉层（capture.mjs）。结论必须分层标注，不得把主观判断包装成错误。

## 0. 去锚定顺序（铁律）
先看源码/页面完成 §1 语义与设计特异性判断，**再看** §2 静态与 §3 渲染脚本输出，最后合成报告——先看 linter 报错会锚定审美判断。宿主支持子代理时，建议将 §1（Assessment A）与 §2+§3（Assessment B）隔离并行后再综合；单上下文执行时严格按「先 §1 后 §2/§3」顺序并在报告头声明。

## 1. 语义层（Agent 独立判断，逐项标注置信度）
按类别 checklist 检查（routing.md 类别列）：
- 视觉层次：首屏焦点是否唯一、扫读路径是否成立
- 信息密度：与类别/意图轴匹配度（admin 过疏、营销页过密都是问题）
- 一致性：同类组件样式/间距/文案语气一致；与 contract 偏离处列出
- 状态完整性：空/载/错/成
- 弹层焦点三件套（硬 checklist，E2 发现 #2）：凡 aria-modal/role="dialog" 弹层逐个键盘走查三项——Tab 圈定（焦点不逃逸出弹层，首尾循环互跳）、Esc 关闭、关闭后焦点归还触发器；缺一即缺陷，按"问题"报而非"建议"
- 文案：与 copy-tone 知识对照（无 hype、有具体性）
- 方向特异性：对照 assets/knowledge/spent-looks.md 逐组标"未命中 / 命中且已改 / 命中且 brief 允许（引 brief 原话）"；跑换名测试（把产品名换成同类另一产品，页面仍成立即命中，定义见 generate.md §1.7）
每条输出：发现 | 证据（文件:行 或 "视觉观察"）| 置信度（高/中/低）| 建议。
低置信度纯审美判断必须写"建议"而非"问题"；命中已花掉的默认长相且 brief 未要求属规则判断，按高置信度报"问题"。

## 2. 静态层（必做，永远可用）
node scripts/checks.mjs <目标> --contract .vismith/contract.json --json（CI 接入门禁可用 --format sarif）
解读规则：
- severity=error & confidence=certain：确定性错误，直接列出并给修复建议
- error & heuristic（如 CHK-05）：高度可能的问题，标注"需确认"
- warning：契约偏离或一致性风险（含 CHK-12 DOM 引用错配），按契约优先级评估
- info：说明性输出（豁免、降级提示、unused-ignore 过期豁免提醒）

### 豁免分级（Floor/Reflex）
- **floor**：`error + certain` 的发现——**不可豁免**，尝试豁免会被拒绝并在 detail 留痕。
- **reflex**：其余发现可豁免，`.vismith/rules.json` 条目须满足 `files` + `reason`（去空白/标点 >=12 有效字符）+ 可选 `evidence`；失效的豁免会被 `unused-ignore` 提醒清理。

## 3. 渲染与视觉层（可选，自动降级）
有可渲染入口（HTML 文件或本地 dev URL）时运行：
node scripts/capture.mjs <file.html|url> --viewports 1280x800,390x844 --slices --json
- **确定性门禁（V-01~V-11）**：实测对比度含 SVG `fill`（V-01）、横向溢出含隐形越界（V-02）、运行报错（V-03）、裂图与字体/样式 404（V-04）、首屏空白/opacity:0（V-05）、高彩度色块占比（V-06）、非文本控件/SVG 图形线条对比度（V-07）、APCA 暗面/小字感知可读性（V-08）、首屏腰斩/截字/遮挡（V-09）、键盘 Tab 焦点环实测（V-10）、窄屏触控目标与标题折行（V-11，支持 `--emulate-dark`）。Floor error 不可豁免，Reflex warning 须逐条核实或留证豁免。
- **人眼像素巡检与有界打磨**：严格执行 `references/visual-check.md`（Check 0 验图 + 六维像素走查 + 最多 3 轮 `Inspect → Fix → Re-capture → Verify` 闭环，0 error ≠ ship）。
- **降级诚实**：无本机浏览器或无看图能力时，按 `references/visual-check.md §5` 如实声明未验证项，不阻塞交付。

## 4. 报告与 Backlog 追踪
落 `.vismith/reviews/<日期>-<范围>.md`，文首记录：`target`、`target_hash`（目标文件短哈希或 URL）、`mode`（isolated/single-context）、`open_p0_p1` 列表；正文分三节：语义发现 + 静态/渲染摘要 + 未验证项声明。后续 `refine` 时比对 `target_hash` 未变则承接未闭环 P0/P1，修复复验清零后标注关闭。
