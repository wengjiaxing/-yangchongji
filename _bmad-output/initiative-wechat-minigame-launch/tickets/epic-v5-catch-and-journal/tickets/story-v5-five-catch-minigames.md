---
tracker_id: ""
id: 2
type: story
title: "实现五套独立采集判定与局末结算卡"
parent: "epic-v5-catch-and-journal"
covers: ["E04-REQ-03", "E04-REQ-04"]
okrs: ["OKR-3", "OKR-4"]
invariants: ["INV-4"]
context:
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
  - "wx-game/src/ui/game.js"
  - "wx-game/src/ui/canvas.js"
after: ["4.1"]
refined: true
hitl: false
risk: high
---

# 实现五套独立采集判定与局末结算卡

## Description

把五地点的「换皮随机」改为五套可学习的操作模型，让精准与连击真实决定品级；每局结束展示 S2 结算卡，给出成绩、新收录与下一步。

## Requirements

- **E04-REQ-03 — 五套独立判定:** WHEN 玩家在桑田/溪边/老屋/竹丛/夜市采集，UI shall 按 `ux-flow-spec-v5.md` §3 各自模型判定精准/普通/失误，并按 `网具上限内的(随机基底 + 精准 +1 + 连击≥3 +1)` 计算品级。
- **E04-REQ-04 — 局末结算卡:** WHEN 5 网或 45 秒结束，UI shall 展示 S/A/B/C 评级、逐张收获翻卡、最高连击/精准率/新收录与目标进度，并提供「收进虫院」「再开一局」两个动作 (OKR-4)。

## Invariants & Boundaries

- Binding invariants: `INV-4` (v5 玩法基准)
- Must not change: 平台门面与实际画布缩放上限；本故事只改采集判定与结算 UI。

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-03 | 五地点分别精准/普通/失误 | 命中、空网、连击与品级增量符合 §3 表 | 浏览器自动脚本逐地点断言 |
| E04-REQ-03 | 连续 2 局低于 A | 下一局精准窗口扩大 15% | 脚本断言 |
| E04-REQ-04 | 5 网用完 / 45 秒到 | 显示 S2 评级、收获卡与两个按钮 | UI + 状态断言 |
| E04-REQ-04 | 0 收获 | 显示具体提示且不扣铜钱/诱饵 | 负向测试 |

Verify: 运行 `tools/verify-wx-v5.js` 五地点判定与结算断言，并人工试玩确认手感可复现。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/tickets/epic-v5-catch-and-journal/epic-v5-catch-and-journal.md`
- experience — `_bmad-output/game-design-v5/ux-flow-spec-v5.md` (§2 S1/S2, §3)
