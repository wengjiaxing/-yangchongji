---
tracker_id: ""
id: 3
type: story
title: "落地手账目标条、开场与 12 章主线"
parent: "epic-v5-catch-and-journal"
covers: ["E04-REQ-05", "E04-REQ-06"]
okrs: ["OKR-4"]
invariants: ["INV-4"]
context:
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
  - "wx-game/src/ui/game.js"
after: ["4.2"]
refined: true
hitl: true
risk: medium
---

# 落地手账目标条、开场与 12 章主线

## Description

新增常驻顶部手账目标条，让玩家任何时刻知道「下一步去哪」；落地 S0 开场、S5 手账与 12 章剧情/目标/奖励数据，打通首次 10 分钟体验与第 1 章结算。

## Requirements

- **E04-REQ-05 — 手账目标条与 12 章主线:** WHEN 任意屏可见，UI shall 常驻显示当前章节名、进度与「下一步」直达按钮；S5 shall 承载 12 章剧情、目标与章节奖励数据。
- **E04-REQ-06 — 首次 10 分钟脚本:** WHEN 首次玩家按 `ux-flow-spec-v5.md` §7 操作，系统 shall 在第 3–4 分钟完成第 1 章并解锁溪边，全程无断点 (OKR-4)。

## Invariants & Boundaries

- Binding invariants: `INV-4` (v5 玩法基准)
- Must not change: 底部 5 Tab 与采集/虫院基础布局；章节数据仅引用现有 36 虫与 18 道具 key。

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-05 | 任意页签 | 顶部目标条显示章节/进度/下一步，点击直达对应屏 | UI 断言 |
| E04-REQ-05 | 12 章数据 | 每章 2–3 句剧情、3–5 目标、解锁与奖励齐全 | 数据表断言 |
| E04-REQ-06 | 按 §7 脚本 0–4 分钟 | 第 1 章完成、解锁溪边与桑叶床、无页面错误 | 自动脚本 + 人工试玩走查 |

Verify: 运行 `tools/verify-wx-v5.js` 首次体验脚本断言，并由人工按 `ux-flow-spec-v5.md` §7 逐动作试玩确认目标感。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/tickets/epic-v5-catch-and-journal/epic-v5-catch-and-journal.md`
- experience — `_bmad-output/game-design-v5/ux-flow-spec-v5.md` (§1.1, §2 S0/S5, §5, §7)
