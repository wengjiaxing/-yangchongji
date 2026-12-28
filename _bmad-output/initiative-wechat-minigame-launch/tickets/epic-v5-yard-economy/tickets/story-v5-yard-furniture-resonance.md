---
tracker_id: ""
id: 1
type: story
title: "实现 18 件家具摆放、相邻共鸣与露水离线结算"
parent: "epic-v5-yard-economy"
covers: ["E05-REQ-01", "E05-REQ-02", "E05-REQ-03", "E05-REQ-06", "E05-REQ-07"]
okrs: ["OKR-3", "OKR-4"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5"]
context:
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
  - "wx-game/src/ui/game.js"
after: ["4.1"]
refined: true
hitl: false
risk: high
---

# 实现 18 件家具摆放、相邻共鸣与露水离线结算

## Description

让 18 件现有手绘道具成为有摆放决策的经营资产：3×3 格放置、9 组相邻共鸣、在线与离线露水按公式结算并弹「你不在时……」卡片。

## Requirements

- **E05-REQ-01 — 3×3 摆放与 18 家具功能:** WHEN 玩家在 S4 放置家具，系统 shall 按 `ux-flow-spec-v5.md` §4.1 为该 key 绑定对应类别/通用加成；IF 目标格已占 THEN shall 提示先收起。
- **E05-REQ-02 — 相邻共鸣:** WHEN 两件共鸣搭档上下左右相邻，系统 shall 触发对应共鸣并以柔光虚线常驻展示，叠乘加成上限 +60%。
- **E05-REQ-03 — 露水与离线结算:** WHEN 在线每 10 秒或离线 ≥5 分钟回来，系统 shall 按 §4.2 公式结算露水，并弹出「你不在时……」离线结算卡。
- **E05-REQ-06 (OKR-4) — 首日经营信号:** WHEN 首日游玩，系统 shall 支持 ≥1 次家具摆放、≥3 次虫互动与 ≥1 组共鸣触发。

## Invariants & Boundaries

- Binding invariants: `INV-1`, `INV-2`, `INV-4`, `INV-5`
- Must not change: `assets/wx/**` 图集坐标与 `src/platform/**`；虫互动与配育由 `5.2` 负责。

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E05-REQ-01 | 逐个放置 f1–f9、p1–p9 | 18 个 key 加成与规格逐项一致 | 数据表 + UI 断言 |
| E05-REQ-02 | f1 与 f2 上下相邻 / 斜角 | 相邻触发「蝶舞」，斜角不触发；叠乘 ≤+60% | 脚本断言 |
| E05-REQ-03 | 在线 10s / 模拟离线 3h | 露水按公式增长且弹离线结算卡 | 脚本断言 |
| E05-REQ-06 | 首日路径摆放 + 共鸣 | 目标条与手账进度打勾 | 自动脚本 |

Verify: 运行 `tools/verify-wx-v5.js` 家具/共鸣/离线公式断言。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/tickets/epic-v5-yard-economy/epic-v5-yard-economy.md`
- experience — `_bmad-output/game-design-v5/ux-flow-spec-v5.md` (§2 S3/S4/S10, §4.1, §4.2)
