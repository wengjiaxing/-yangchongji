---
tracker_id: ""
id: 1
type: story
title: "实现主题虫会与虫事板委托"
parent: "epic-v5-progression-and-return"
covers: ["E06-REQ-01", "E06-REQ-02", "E06-REQ-07"]
okrs: ["OKR-3", "OKR-4"]
invariants: ["INV-4", "INV-5"]
context:
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
  - "wx-game/src/ui/game.js"
after: ["5.2"]
refined: true
hitl: false
risk: medium
---

# 实现主题虫会与虫事板委托

## Description

把虫会改为公开对手、赛前可备赛、逐项亮分的主题赛；把一次性 3 条委托改为常驻 3 单、5 类模板的虫事板，保证中盘持续有具体目标。

## Requirements

- **E06-REQ-01 — 主题虫会:** WHEN 玩家参评，S6 shall 展示赛题、评分权重与对手三只虫公开信息，按同公式逐项亮分并三局两胜；IF 同周已领奖 THEN shall 转为练习赛不发奖。
- **E06-REQ-02 — 虫事板委托:** WHEN 委托板可见，S7 shall 常驻 3 单且覆盖 5 类模板；IF 超时 THEN shall 自动替换为新单且不惩罚；WHEN 玩家花 20 铜钱 THEN shall 主动换一单。

## Invariants & Boundaries

- Binding invariants: `INV-4` (v5 玩法基准), `INV-5` (存档写入 v5)
- Must not change: 家具/共鸣/配育规则；图鉴与每日虫事由 `6.2` 负责。

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E06-REQ-01 | 参评一场 | 赛题/权重/对手公开，四项逐项亮分，胜负建议可解释 | UI + 脚本断言 |
| E06-REQ-01 | 同周二次参评 | 转练习赛、不发奖 | 负向测试 |
| E06-REQ-02 | 委托板刷新与超时 | 常驻 3 单、5 类模板覆盖，超时自动替换无惩罚 | 脚本断言 |

Verify: 运行 `tools/verify-wx-v5.js` 虫会与委托断言。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/tickets/epic-v5-progression-and-return/epic-v5-progression-and-return.md`
- experience — `_bmad-output/game-design-v5/ux-flow-spec-v5.md` (§2 S6/S7, §6)
