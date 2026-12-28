---
tracker_id: ""
id: 2
type: story
title: "图鉴线索、虫语、夜市挑卵与地域变异配育"
parent: "epic-v5-courtyard-furniture-breeding"
covers: ["E05-REQ-05", "E05-REQ-06", "E05-REQ-07"]
okrs: ["OKR-3", "OKR-4"]
invariants: ["INV-1", "INV-4", "INV-5"]
context:
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
  - "wx-game/src/core/rules.js"
  - "wx-game/src/core/state.js"
  - "wx-game/src/ui/game.js"
  - "INSECTS.md"
  - "tools/verify-wx-shell.js"
after: ["5.1"]
assignee: ""
refined: true
hitl: false
risk: high
---

# 图鉴线索、虫语、夜市挑卵与地域变异配育

## Description

完成收集线的解谜与情感回报：S8 图鉴 36 条按「天气 × 地点 × 诱饵」给可解线索、点线索一键跳采集并预选条件、36 条虫语故事与页集齐奖励；S9 夜市从 v4 的「30 铜钱随机换虫」改为 3 选 1 挑卵（带线索、保证至少 1 枚未收录）；双亲配育产出 31–36 地域变异，把这 6 条从换名填充变成真正的长线目标。

## Requirements

- **E05-REQ-05 — S8 图鉴线索可解:** WHEN the codex renders, 4 pages × 9 cells shall show undiscovered species as silhouette + `天气 × 地点 × 诱饵` clue derived from `rules.js` discovery tuples; tapping a clue shall jump to S1 and pre-select spot, bait, and weather hint; all 36 species shall have a「虫语」story unlocked on first discovery or closeness 100 (per 5.1); completing a 9-species page shall grant its page reward; new discoveries shall show the S10 新收录金卡 (non-dismissible by background tap).
- **E05-REQ-06 — S9 挑卵与配育:** WHEN the player visits the night market, 3 eggs with origin/weather/parent clues shall be offered (15 coin each, first daily free, 15 coin reroll; at least 1 points to an undiscovered species); picking the matching egg grants +1 rep and queues hatching (max 2 concurrent, persisted across day changes). Breeding 2 distinct bugs shall cost `20 + 品级和×5` dew, put parents on 24 h cooldown, and yield a 31–36 regional variant with 30% probability (prioritizing undiscovered) or a higher-grade offspring of one parent with 70% (grade capped by net cap). 31–36 shall never appear in the normal catch pool (E4 REQ-01).
- **E05-REQ-07 — 虫院与配育回归:** WHEN the regression script runs, codex clues, new-discovery card, 36 虫语, egg hatching, all 6 regional variants reachable via breeding, prop atlas bounds, main package ≤ 1.5 MB and 0 WebP shall all pass with 0 page errors.

## Invariants & Boundaries

- Binding invariants: `INV-1` (主包 ≤1.5 MB), `INV-4` (v5 规格), `INV-5` (仅 `yangchongji_v5` 存档)。
- Must not change: `wx-game/src/platform/**`、E1 图集与 `atlas-map.json`、36 虫命名（`INSECTS.md`）。
- Non-goal (owner: E6): 主题虫会与常驻委托；Non-goal (owner: E3): 真实分包加载与广告位。
- Touch point: `wx-game/src/core/rules.js`（发现条件、配育表）、`state.js`（卵队列与亲代冷却）、`src/ui/game.js`（S8/S9）、`tools/verify-wx-shell.js`。

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E05-REQ-05 | 渲染 4 页图鉴并点未发现线索 | 剪影+线索可见；跳转 S1 并预选地点/诱饵/天气提示；新收录金卡与虫语出现 | 浏览器脚本 + 截图 |
| E05-REQ-05 | 集齐任一页 9 种 | 页面点亮并弹出页奖励 | 状态注入断言 |
| E05-REQ-06 | 夜市挑卵 3 选 1 | 至少 1 枚指向未收录种，选对 +1 声望，孵化队列 ≤2 且跨天保留 | 多次随机抽样脚本断言 |
| E05-REQ-06 | 配育 2 只亲代（重复采样） | 扣露水、亲代 24h 冷却、30% 产出 6 变异之一且优先未收录、70% 高品级后代 | 概率采样 + 状态断言 |
| E05-REQ-07 | 全链路回归 | 6 变异全可达、图集坐标 0 越界、主包 ≤1.5 MB、0 WebP、0 page errors | `tools/verify-wx-shell.js` |

Verify: 扩展 `tools/verify-wx-shell.js`，覆盖图鉴线索预选、挑卵保底、配育 6 变异可达与全回归断言。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/tickets/epic-v5-courtyard-furniture-breeding/epic-v5-courtyard-furniture-breeding.md`
- ux contract — `_bmad-output/game-design-v5/ux-flow-spec-v5.md` (S8, S9, S10, §4.4, §4.5)
- product — `_bmad-output/game-design-v5/product-brief-v5.md` (支柱 2/3)

## Notes

- 31–36 号地域变异由配育产出，配育配方提示写进手账章节与虫语，不靠盲猜。
- 挑卵「至少 1 枚指向未收录种」在图鉴全收集后可退化为「至少 1 枚指向高品级/地域型」。
