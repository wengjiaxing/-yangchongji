---
tracker_id: ""
id: 2
type: story
title: "开场手账、常驻目标条、12 章手账与每日虫事历"
parent: "epic-v5-catch-and-journal"
covers: ["E04-REQ-05", "E04-REQ-06", "E04-REQ-07", "E04-REQ-09"]
okrs: ["OKR-3", "OKR-4"]
invariants: ["INV-4", "INV-5", "INV-6"]
context:
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
  - "_bmad-output/game-design-v5/product-brief-v5.md"
  - "wx-game/src/ui/game.js"
  - "wx-game/src/ui/canvas.js"
  - "tools/verify-wx-shell.js"
after: ["4.1"]
assignee: ""
refined: true
hitl: false
risk: high
---

# 开场手账、常驻目标条、12 章手账与每日虫事历

## Description

把「从开始到结束」的内容链落到界面与状态：S0 开场手账、顶部常驻手账目标条（当前章 + 进度 + 下一步直达）、12 章剧情/目标/章节结算卡与「夏末虫事展」总结页、每日虫事历与印章连续奖励。放生积德按用户拍板 Q3 接入每日虫事与章节目标，节奏按 Q1 为 7–10 天自然推进，不速通。

## Requirements

- **E04-REQ-05 — 开场手账 S0 与常驻目标条:** WHEN a new player boots, S0 shall show《虫事手账 · 夏》封面与「外婆把竹网递给你：去桑田看看吧」＋「翻开第一页」，点击后写 `tutorial` 并进 S1-W 连续世界；HUD 下方（Y 52–96）shall 常驻显示当前章节名、进度 `x/y` 与一句话「下一步：…」，点整条直达 S5 手账，点「去哪」关闭手账、镜头定位到目标区域入口并显示引导箭头且预选诱饵（通路未解锁则提示解锁条件）。
- **E04-REQ-06 — 12 章手账与章节结算:** WHEN chapter goals are met by events (`onBugCaught / onRelease / onCatchGrade / onDewChanged / onUGC`…), the journal shall auto-check goals, show 2–3 lines of chapter story, offer a「领取章节奖励」button when all goals are complete, and present a chapter settlement card with reward and unlock per `ux-flow-spec-v5.md` §5 (12 chapters from「午后桑田」to「虫事手账 · 夏」). Completing chapter 12 shall present a「夏末虫事展」summary page (总收录、最佳连击、最亲近的虫、配育次数) and then return to free play. 章节目标跨天保留，奖励未领时顶部常驻提醒。
- **E04-REQ-07 — 每日虫事历与放生积德:** WHEN the local date changes, the 3 daily tasks shall refresh: ① 完成 1 局评级 B 以上 ② 喂虫/互动 3 次 ③ 交付 1 单委托或放生 1 只；全完成盖 1 印章并 +2 露珠瓶，连续 3 天 +60 铜钱、连续 7 天给纪念家具；未领奖在当天保留。放生 shall 计入 `S.rep`、每日虫事与第 3 章目标（Q3）。
- **E04-REQ-09 (OKR-3/4) — 首 10 分钟脚本回归:** WHEN the regression script runs, the first-10-minute script using simulated stick + action key (0:00 S0 → 0:15 摇杆走进桑田 → 0:30 走位时机抓到首只蝶 + 新收录金卡 → 1:30 S2 结算 → 2:00 收进虫院 → 2:30 轻抚 → 3:00 收露水 → 3:30 第 1 章结算放下北桥通向溪边) shall pass with 0 page errors, and main package shall stay ≤ 1.5 MB with 0 WebP.

## Invariants & Boundaries

- Binding invariants: `INV-4` (v5 规格), `INV-5` (存档键与迁移), `INV-6` (7–10 天节奏、放生积德)。
- Must not change: `wx-game/src/platform/**`、E1 素材与分包声明；不得破坏 4.1 定义的采集判定与结算卡。
- Non-goal (owner: E5): 18 件家具摆放与共鸣、虫互动的正式数值与配方（本故事只消费事件计数，互动界面与露水公式由 E5 施工）。Non-goal (owner: E6): 常驻委托虫事板与主题虫会（每日虫事第 3 项在 E6 完工前可仅由放生完成）。
- Touch point: `wx-game/src/ui/game.js`、`canvas.js`、`tools/verify-wx-shell.js`、`src/core/state.js`（章节与每日字段）。

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-05 | 全新存档启动 | 出现 S0 封面；点击后目标条常驻显示第 1 章与「下一步」 | 浏览器脚本 + 截图 |
| E04-REQ-05 | 点目标条 / 点「去哪」 | 打开 S5 手账；或定位到 S1-W 目标区域并预选诱饵、显示引导箭头 | 点击链路断言 |
| E04-REQ-06 | 依次完成第 1 章 4 个目标 | 自动打勾、章节结算卡出现、放下北桥通向溪边与解锁桑叶床 f1、翻到第 2 章 | 浏览器脚本 + 截图 |
| E04-REQ-06 | 注入全部 12 章完成条件 | 每章奖励与解锁正确，第 12 章出现「夏末虫事展」总结页，之后可自由经营 | 状态注入 + 全章遍历脚本 |
| E04-REQ-07 | 完成 3 件每日虫事 / 放生 1 只 | 盖章 +2 露珠瓶；连续 3 天 +60 铜钱；放生计入第 3 章与每日任务 | 日期注入 + 脚本断言 |
| E04-REQ-09 | 首次 10 分钟脚本 | 全链路通过、0 page errors、主包 ≤1.5 MB、0 WebP | `tools/verify-wx-shell.js` |
| INV-6 | 章节时间线 | 目标门槛按 7–10 天自然推进设计，无「一天速通 12 章」路径 | 规格与门槛核对 |

Verify: 扩展 `tools/verify-wx-shell.js` 跑完整首次 10 分钟脚本与 12 章遍历，0 page errors，主包 ≤ 1.5 MB、0 WebP。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/tickets/epic-v5-catch-and-journal/epic-v5-catch-and-journal.md`
- ux contract — `_bmad-output/game-design-v5/ux-flow-spec-v5.md` (S0, S5, §5, §6, §7)
- product — `_bmad-output/game-design-v5/product-brief-v5.md` (支柱 4, Q1/Q3)

## Notes

- 用户拍板 Q1：12 章按 7–10 天自然游玩，不速通；Q3：放生积德保留并接入每日虫事与章节。
- 章节奖励中的家具（如 f1 桑叶床）在本故事只写入 `S.furniture` 拥有列表，具体摆放与加成由 E5 故事 5.1 实现。
