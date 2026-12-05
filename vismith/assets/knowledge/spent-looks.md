---
id: spent-looks
title: 已花掉的默认长相（防趋同校准）
category: anti-slop
product_types: [saas-dashboard, admin-console, marketing-site, consumer-app, creative, data-intensive]
tech_stacks: [html, react, vue, tailwind]
kind: principle
source: original
scope_note: 中文语境下从零生成、方向未定时的校准清单；命中不是错，是没做方向决定
---

这些长相体面、可用，不是 slop。问题在于页面上找不到为这个产品做过的任何一个方向决定——它们也是模型最先想到的那一套，brief 没钉死时出现，就是默认而非选择。每组的"先动"是改轴顺序；同色系换皮不算换方向。

**A 暖调文艺**
- 长相：米白/暖米色纸 + 高对比衬线或宋体大标题 + 朱红/赭红强调
- 判定：纸面浅而偏黄；标题字是 Playfair、思源宋体一类高对比衬线；强调色落在陶土—朱砂—赭红带。三条同时成立即 CHK-11 named-look
- 先动：强调色 → 纸面 → 标题字
- 正当：brief 明确要纸感或书卷气，或内容世界本身就是这种材料（出版社、文学杂志、茶酒文创）；写进契约并引 brief 原话

**B 干净**
- 长相：近中性灰底 + Inter/system 标题 + 白字 + 一个品牌色按钮；淡底 + 一个小心翼翼的强调色；全部居中堆叠；等宽等高的同类卡片并排
- 判定：整屏没有一处颜色或字声由材料决定；换掉品牌色页面不变
- 先动：纸面与投入度（让表面承担颜色，或换成材料自身的明暗）→ 标题字 → 强调色只留有语义的那一个
- 正当：中性本身是品牌资产（工具类、数据密集），且契约写明了这个决定

**C 潮流替身**
- 长相：近黑底 + 单一霓虹强调 + 发光边；报刊细线 + 斜体衬线 + 小号宽字距等宽标签；平涂饱和色 + 黑框 + 硬偏移阴影 + 压缩粗体。玻璃、颗粒、噪点、霓虹、bento——换一个潮流不等于有方向
- 判定：拿掉潮流技法后页面没剩下什么
- 先动：回到 brief 的真实素材重推材料（hm-theme-material），再决定技法去留
- 正当：brief 点名，或受众世界确实用它（电竞、夜场活动的霓虹）

**自检**：只凭产品类别就能猜到的候选 = 默认；"类别 + 回避某潮流"仍能猜到 = 同样重做；温暖、书卷、儿童题材不是豁免理由。字体的"第一反应"（书→衬线、科技→等宽）出现时，在 decisions.log.md 写一句理由。

> 原创文本。依据 docs/research/ 下四份深研笔记（creative-deep-dive-impeccable/hallmark/uiuxpromax/unslop.md）与 phase2-synthesis.md，用自己的话重写。
