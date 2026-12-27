# Routing — 模式、语义模式与 18 图型路由

## 1. 任务模式判定

| 模式 | 触发线索 | 首选动作 |
|---|---|---|
| `generate` | 画/做/生成一张架构图、流程图、时序图等 | 路由图型 → 读契约 → 按几何与图型规范绘制 → 三层门禁 |
| `refine` | 调整布局、改几个节点文案、换配色、把某条线理顺 | 最小 diff 改原文件，保住既有语义与契约，复跑 `checks.mjs` + `render.mjs` |
| `redraw` | 把 Mermaid / `.drawio` / 草图重绘成发表级图表 | 先跑 `extract.mjs` 抽拓扑 → 定四旋钮 → 彻底重绘 + 输出保真账本 |
| `review` | 检查/审查/诊断已有 SVG、HTML 或 Mermaid 图表问题 | 跑 `checks.mjs` + `render.mjs` → 按 `references/review.md` 出评分与修改指令，不擅自改原文件 |
| `contract` | 建立/修改图表主题、继承 `vismith` 品牌规范 | 跑 `contract.mjs init` 或 `inherit` → `validate` |

## 2. 先过「该不该画」删除闸门

出现以下情形时，直接建议改用文字或表格，跳过绘图：
- 仅比较 2–4 个对象的静态属性列表 → Markdown 表格
- 只有一个圆/框配一句话的「伪图」 → 直接写句子
- 纯目录树或简单步骤列表且无分支、无跨层依赖 → 有序/无序列表

## 3. 行为语义模式优先路由

当图表的核心命题是**系统行为、边界或约束**而非静态结构时，先读 `assets/knowledge/semantic-patterns.md` 锁定主语义模式，再采用对应的承载图型：

| 行为命题 | 语义模式 | 承载图型 |
|---|---|---|
| 多路汇聚、队列积压、有限容量瓶颈 | 扇入瓶颈（Fan-in Queue） | `data-flow` |
| 前后两版拓扑增删改迁对比 | 架构演进（Topology Delta） | `architecture-delta` |
| 信任边界、允许/禁止入口、安全通道 | 安全铺装路（Trusted Boundary） | `architecture` |
| 分层防线、残余风险逐层递减 | 补偿安全层（Compensating Layers） | `layers` |
| 同一输入走两套规则并标出首次分叉 | 策略双轨对比（Policy Trace） | `flowchart` |
| 单主体经历阶段、等待、重试与终态 | 生命周期相位（Lifecycle Phase） | `state-machine` |
| 按 ID 可追溯的模块分解与输入输出 | 可追溯分解（Traceable Breakdown） | `tree` |
| 跨阶段重复固定槽位（输入/规则/产出） | 阶段槽位框架（Stage Slots） | `swimlane` |

## 4. 18 种核心图型索引

### 结构与系统类（详规见 `references/types-structural.md`）
1. `architecture` — 组件、服务、存储与调用关系
2. `architecture-delta` — Before / Changes / After 拓扑增删改对比
3. `data-flow` — 数据源、转换管道、队列、缓冲与消费端
4. `deployment` — 区域、网络、节点、容器与制品部署
5. `layers` — 抽象层级堆叠与跨层控制面
6. `nested` — 容器包含关系（组织/权限/区域嵌套）
7. `tree` — 父子层级、分类法、模块分解
8. `er-schema` — 实体、字段、主键与外键基数
9. `dependency` — 模块依赖、扇入扇出与环路暴露

### 行为、时间与分析类（详规见 `references/types-behavioral.md`）
10. `flowchart` — 分支判定与执行路径
11. `sequence` — 多参与者按时间轴交互（含 `ALT` / `OPT` 片段）
12. `state-machine` — 状态节点、守卫条件与转移事件
13. `swimlane` — 跨角色/跨部门交接流程
14. `timeline` — 里程碑与关键时间节点
15. `gantt` — 阶段、任务排期与依赖
16. `quadrant` — 二维四象限取舍与定位
17. `sankey` — 流量/预算分流与汇流（带数值守恒标记）
18. `bar-comparison` — 分类定量对比（含基准线与差值标注）

## 5. 无 Node 指导模式（降级协议）

当宿主环境无 Node ≥ 18 时：
- 仍按路由表、契约规范、`geometry.md` 与对应图型规范完成 HTML+SVG 撰写或人工审查；
- 手工逐条核对 6 条正交连线规则、4px 网格、CJK 字宽预算（中文按 `1.0em`、英文按 `0.62em` 估算）与无障碍 `<title>/<desc>`；
- 交付末尾必须明确列出未执行的自动化步骤：`contract.mjs`、`checks.mjs (DG-01~DG-14)`、`render.mjs (DV-01~DV-08)` 与截图巡检。
