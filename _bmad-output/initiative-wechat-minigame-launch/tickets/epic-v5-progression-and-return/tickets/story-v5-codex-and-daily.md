---
tracker_id: ""
id: 2
type: story
title: "实现线索图鉴、每日虫事历与夏末虫事展"
parent: "epic-v5-progression-and-return"
covers: ["E06-REQ-03", "E06-REQ-04", "E06-REQ-05", "E06-REQ-06"]
okrs: ["OKR-3", "OKR-4"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5"]
context:
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
  - "wx-game/src/ui/game.js"
after: ["6.1"]
refined: true
hitl: true
risk: medium
---

# 实现线索图鉴、每日虫事历与夏末虫事展

## Description

让图鉴靠「天气 × 地点 × 诱饵」线索可主动规划、一键设好出发条件；补齐每日印章与连续奖励、章节结算卡与第 12 章「夏末虫事展」总结页，闭合从开始到结束的内容弧线。

## Requirements

- **E06-REQ-03 — 图鉴线索可解:** WHEN 玩家查看未发现虫，S8 shall 显示「天气 × 地点 × 诱饵」线索并提供一键设好出发条件；WHEN 条件满足 THEN 该种出现权重 shall ×4（取消 v4 的 25% 无视条件放行）。
- **E06-REQ-04 — 每日虫事历:** WHEN 3 件每日虫事全完成，S5 shall 盖 1 枚印章并给露珠瓶 +2；IF 连续 3/7 天 THEN shall 给额外奖励。
- **E06-REQ-05 — 章节结算与夏末虫事展:** WHEN 章节目标全满，系统 shall 弹章节结算卡并解锁下一章；WHEN 第 12 章完成 THEN shall 展示「夏末虫事展」总结页并转自由经营。
- **E06-REQ-06 (OKR-4) — 长线目标:** WHEN 第 7 日登录，系统 shall 仍提供未完成的章节/图鉴/周赛目标与每日虫事。

## Invariants & Boundaries

- Binding invariants: `INV-1`, `INV-2`, `INV-4`, `INV-5`
- Must not change: 36 虫精灵与图集；微信运行时接入由 E3 负责。

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E06-REQ-03 | 点图鉴线索 / 满足条件采样 | 一键设好地点与诱饵；满足条件权重 ×4，不满足为 0 | UI + 概率断言 |
| E06-REQ-04 | 完成 3 件 / 连续 3、7 天 | 盖章、+2 瓶、连续奖励生效 | 脚本断言 |
| E06-REQ-05 | 逐章通关至第 12 章 | 每章弹结算卡，第 12 章展示总结页并转自由经营 | 自动脚本 + 人工试玩 |
| E06-REQ-06 | 模拟第 7 日登录 | 仍有未完成章节/图鉴/周赛目标与每日虫事 | 脚本断言 |

Verify: 运行 `tools/verify-wx-v5.js` 图鉴/每日/12 章通关断言，并人工走查夏末总结页。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/tickets/epic-v5-progression-and-return/epic-v5-progression-and-return.md`
- experience — `_bmad-output/game-design-v5/ux-flow-spec-v5.md` (§2 S5/S8/S10, §5, §6)
