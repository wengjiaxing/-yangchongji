---
tracker_id: ""
id: 2
type: story
title: "实现虫状态互动、虫语与挑卵配育"
parent: "epic-v5-yard-economy"
covers: ["E05-REQ-04", "E05-REQ-05"]
okrs: ["OKR-3", "OKR-4"]
invariants: ["INV-4", "INV-5"]
context:
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
  - "wx-game/src/core/rules.js"
after: ["5.1"]
refined: true
hitl: false
risk: medium
---

# 实现虫状态互动、虫语与挑卵配育

## Description

给每只虫加上饱食/心情/亲近三条状态与四种互动，亲近满解锁虫语；落地 S9 夜市挑卵线索与配育系统，把 31–36 号地域变异变成可解目标。

## Requirements

- **E05-REQ-04 — 虫状态与四种互动:** WHEN 玩家执行喂食/喷水/轻抚/陪玩，系统 shall 按 `ux-flow-spec-v5.md` §4.3 更新饱食/心情/亲近并显示动画反馈；IF 亲近达到 100 THEN shall 解锁该虫虫语并写入图鉴。
- **E05-REQ-05 — 挑卵与配育:** WHEN 玩家在 S9 挑卵或配育，系统 shall 保证 3 枚卵至少 1 枚指向未收录种，配育以 30% 概率产出 31–36 地域变异、70% 产出高品级后代，亲代进入 24h 冷却 (OKR-4)。

## Invariants & Boundaries

- Binding invariants: `INV-4` (v5 玩法基准), `INV-5` (存档写入 `yangchongji_v5`)
- Must not change: 36 虫精灵与 18 道具图集；图鉴页签展示由 `6.2` 负责。

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E05-REQ-04 | 四互动各一次 | 数值与冷却符合 §4.3，亲近满解锁虫语 | 脚本断言 |
| E05-REQ-05 | 挑卵刷新 20 次 | 每次 3 枚中至少 1 枚未收录 | 统计断言 |
| E05-REQ-05 | 配育 100 次（固定种子） | 变异约 30%、后代品级不超网具上限、亲代 24h 冷却 | 概率断言 |

Verify: 运行 `tools/verify-wx-v5.js` 互动、虫语、挑卵与配育断言。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/tickets/epic-v5-yard-economy/epic-v5-yard-economy.md`
- experience — `_bmad-output/game-design-v5/ux-flow-spec-v5.md` (§2 S9, §4.3, §4.4)
