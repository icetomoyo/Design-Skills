---
id: cjk-typography
title: 中日韩（CJK）界面排版与标点规则
category: typography
product_types: [saas-dashboard, admin-console, marketing-site, consumer-app, creative, data-intensive]
tech_stacks: [html, css, react, vue, tailwind]
kind: principle
source: upstream:unslop#896748a (CC-BY-4.0)
scope_note: 中文（简体/繁体）、日文、韩文界面排版；与拉丁规则冲突时以本条为准
---

多数 CJK 界面失真来自把拉丁排版套到中文、日文、韩文页面（仅配拉丁字栈导致回退系统字、字重与宽度跳变）。与拉丁规则冲突时以本条为准。

## 字族与 lang 声明

- 选用为目标脚本设计且含真实字重的原生 CJK 字族，禁仅配 Inter/Geist 靠回退兜底：简体中文 Noto Sans SC / Source Han Sans SC；繁体中文（繁體中文）Noto Sans TC；日文 Noto Sans JP / Zen Kaku Gothic New；韩文 Pretendard / Noto Sans KR / IBM Plex Sans KR
- 根元素显式区分脚本：`<html lang="zh-Hans">`、`zh-Hant`、`ja`、`ko`，决定共享汉字字形与断行
- 实测确认 Web 字体真实加载；回退默认系统字是 CJK 中文排版显廉价的首因

## 字重、禁斜体、行高与字距

- 标题 `600–700` 为正常层级（豁免拉丁 400–500 规则）：CJK 笔画密集，500 与 400 难分层；全页限 3 档字重（如 400/500/700）
- 严禁斜体：CJK 无真斜体，浏览器强斜会破坏字形；改用字重或色彩强调
- 正文行高 `1.5–1.7`（方块字填满全角字框，略松于拉丁）
- 正文与小字 `letter-spacing: 0`；大标题收紧不超过 `-0.01em` 至 `-0.02em`

## 断行与标点文案

- 韩文按词断行：加 `word-break: keep-all` 防劈词，配 `overflow-wrap: anywhere` 允许长链接折行
- 中文与日文按字断行：加 `line-break: strict` 防避头标点或小假名落行首；短标题加 `text-wrap: balance` 防尾行孤字
- 标点全屏统一不混用：简体中文全角标点与弯引号（`，。“”‘’`）；繁体中文与日文直角引号（`、。「」`）；韩文用拉丁标点
- 完整句子（中文/日文 `。`、韩文敬语 `요`/`다`）在说明中也保留句号；标签、按钮、标题无句号
- 句首大写不适用；警惕拉丁大写眉题的 CJK 变体——不在每个标题上堆无意义的加粗小眉题，仅补充未言明信息时保留

> 改写自 unslop（https://github.com/heydamir/unslop），Damir Sokolovsky（@heydamir），CC BY 4.0，有修改；简繁脚本区分参考 ui-ux-pro-max-skill（MIT）。
