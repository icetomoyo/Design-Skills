# Refine 协议（不破坏产品特征的改善）

铁律：最小 diff；invariants 不可动；不顺手重构、不换库、不改技术栈。

## 1. 现状理解
- 无 contract：contract.md §3 提取草稿并确认 invariants（refine 的红线）
- 有 contract：项目较大时先用 `node scripts/contract.mjs map .vismith/contract.json --page <目标>` 加载紧凑视图 + 读 invariants
- 若 `.vismith/reviews/` 有针对本目标且 `target_hash` 匹配的未关闭 P0/P1，纳入本次优先修复清单

## 2. 三档决策（先判档再动手）
- heavy：明显问题多（对比度 fail、层次混乱、状态缺失）-> 分层修复
- light：基本健康 -> 只做 2-3 处提升
- no-change：已经很好 -> 明说"当前界面已满足契约与检查"，只提 2-3 个可选小改进，不动代码
判档依据：checks/capture 输出 + 契约偏离度，不凭感觉。

## 3. 分层修复顺序（heavy 档）
1. 确定性 error（对比度/语义/焦点/渲染 V-01~V-11）
2. 契约偏离（硬编码色/间距/字号 -> tokens）
3. 层次与密度（视觉权重、留白节奏）
4. 状态完整性（空/载/错）
一轮只做一层，整页推进；每层结束重跑 checks。

## 4. 高频精修微操作（按用户意图选用，不越界改风格世界）
- **降噪克制（quieter）**：去多余边框/阴影/装饰图标/全大写徽章；把同级卡片压成清淡列表或网格，保留唯一主行动按钮
- **增强张力（bolder）**：拉大主标题与正文字号比、收紧行宽与分组间距、把单一强调色集中到关键数据/主行动（不加渐变光晕）
- **表单提效与防错**：即时失焦校验+提交汇总定位、字段旁人话纠错（说明怎么改，不只说"无效"）、保留已填值、提交态禁用防重与清晰恢复出口
- **窄屏重排（390px）**：先跑 `capture.mjs --viewports 390x844` 清零 V-02 溢出；宽表切卡片或显式横向滚槽，触控目标 >=44px

## 5. 验证
- checks error 清零；heuristic 逐条确认；有可渲染入口时跑 `capture.mjs --slices` 复验 V-01~V-11，并按 `references/visual-check.md` 看图确认改动前后视觉清晰无回归
- invariants 逐条复核（功能性红线靠人工/测试确认，不只靠静态）
- diff 审视：改动是否超出 refine 范围（超了 -> 停，转 redesign 建议）

## 6. 收尾
decisions.log.md 记录改了什么/为什么；新例外进 exceptions.md；review 承接项清零后在 reviews/ 标记关闭。
