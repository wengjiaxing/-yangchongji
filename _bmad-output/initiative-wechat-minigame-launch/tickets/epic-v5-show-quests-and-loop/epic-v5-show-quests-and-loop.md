---
tracker_id: ""
type: epic
title: "v5 主题虫会、委托与回访闭环"
parent: "initiative-wechat-minigame-launch"
covers: ["CAP-6"]
okrs: ["OKR-1", "OKR-3", "OKR-4"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5", "INV-6"]
sources:
  - "_bmad-output/initiative-wechat-minigame-launch/initiative-wechat-minigame-launch.md"
  - "_bmad-output/game-design-v5/product-brief-v5.md"
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
companions: []
after: ["epic-v5-courtyard-furniture-breeding"]
refined: true
risk: high
---

# v5 主题虫会、委托与回访闭环

## Description

把 v4 的「硬编码分数虫会」与「3 条一次性委托」改造成可持续的目标闭环：每周轮换赛题、公开对手三只虫、赛前选虫与喂食、逐项亮分与段位；常驻 3 单虫事板 5 类模板；打通每日虫事、每周赛题与天气主动切换，完成 v5 全链路双端回归与独立审查，作为 E3 提审前的出口判据。

## Outcome

玩家每天有 3 件小事、每周有一场可备赛的主题虫会、随时有 3 单可做的委托；第 7 天仍有未完成目标；v5 全链路在浏览器与微信侧同源通过回归且主包 ≤1.5 MB。

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | 主包体积 | 6.3 MB 素材 | ≤ 3.5 MB | ≤ 1.5 MB | ≤ 1.0 MB | 上传前代码包统计 | S2 |
| OKR-3 | 双端行为一致性 | v4 全链路一致 | v5 全链路一致 | 全链路一致 + 自动回归 | 全链路一致 + 真机性能达标 | `tools/verify-wx-shell.js` + 无 DOM 烟测 | S1, S2 |
| OKR-4 | v5 玩法体验验收 | v4 3 分钟断线 | 第 7 天仍有未完成目标 | 首日第 1 章 + ≥1 共鸣 | 熟练品级 ≥ 新手 +1.2 档、D1 ≥35% | 回归脚本 + 日/周循环断言 | S1, S2 |

## Invariants

- **INV-1 — 主包上限:** 交付包 shall ≤ 1.5 MB。
- **INV-2 — 上传白名单:** 仅白名单后缀，0 WebP。
- **INV-4 — 玩法基准:** `ux-flow-spec-v5.md` 为唯一玩法验收源。
- **INV-5 — 存档兼容:** 所有新字段仅写 `yangchongji_v5`。
- **INV-6 — 节奏与范围:** 7–10 天自然推进、放生积德接入、不引入 PVP/内购/云同步/多广告位。

## Requirements

- **E06-REQ-01 — S6 主题虫会:** WHEN the player opens the show, it shall display the weekly theme (`雨夜的翅 / 桑田三色 / 守夜人 / 溪畔微光`), score weights (`品级40% / 赛题相性30% / 亲近20% / 天气10%`), and 3 named opponent bugs with public info; the player shall select 3 bugs into `初展/中展/压轴` and may feed them before entering; three rounds shall reveal scores item by item, two of three wins; losing shall give a concrete suggestion (`差 X 分，下场可换 XX`); only the first win per week grants rewards (repeat entries are practice matches).
- **E06-REQ-02 — S7 街坊委托虫事板:** WHEN the quest board renders, 3 active commissions shall be shown with commissioner icon, one-line request, progress `x/y`, coin/rep rewards, remaining time, and「交付」/「去完成」/「换一单（20 铜钱）」; 5 templates shall cover 指定虫/类别、指定品级参评、交露水、孵化配育、放生积德; timeouts shall auto-replace without penalty; completing 3 commissions shall raise the commission tier.
- **E06-REQ-03 — 每周赛题与天气主动规划:** WHEN a new week starts, the show theme shall rotate through the 4 themes; weather shall naturally shift every 90 s and the player shall get 1 free daily「等一场雨」from the weather hint to make codex clues plannable.
- **E06-REQ-04 — 回访闭环:** WHEN daily tasks, weekly show, commissions, and offline settlement are evaluated, they shall share the `onChapterCheck` / `onQuestProgress` events so daily task ③ (1 quest delivery or 1 release), chapter goals, and reputation all advance consistently; returning after ≥5 min shall show the offline card and a weekly-show reminder if unplayed.
- **E06-REQ-05 — v5 全链路回归与审查:** WHEN the epic completes, `tools/verify-wx-shell.js` shall cover S0/S1/S2/S3/S4/S5/S6/S7/S8/S9/S10 across browser and no-DOM wx simulation, assert main package ≤1.5 MB and 0 WebP, and pass an independent two-pass medium review with 0 findings; update INV-4/INV-5 acceptance baseline to v5.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1 (6.1)** | 主题虫会、虫事板委托、每周轮换与天气主动规划、回访闭环 | E06-REQ-01..04 | INV-4, INV-5, INV-6 | OKR-3, OKR-4 |
| **S2 (6.2)** | v5 全链路双端回归、主包与白名单断言、独立两遍审查 | E06-REQ-05 | INV-1, INV-2, INV-3, INV-4, INV-5 | OKR-1, OKR-3, OKR-4 |

## Done when

- 虫会 4 主题轮换、公开对手、赛前备赛、逐项亮分、段位与练习赛防刷均可用（OKR-4、INV-4）。
- 委托常驻 3 单与 5 类模板可持续刷新、超时不惩罚，接入每日虫事与章节（OKR-4、INV-6）。
- 第 7 天仍有未完成目标；每日虫事、每周赛题、天气主动切换与离线回访联动（OKR-4）。
- 全链路双端回归 0 page errors，主包 ≤ 1.5 MB、0 WebP，独立两遍 medium 审查 clean（OKR-1、OKR-3、INV-1、INV-2）。

## Boundaries

- Non-goal: `wx.loadSubpackage` 调用与激励视频真实广告位、真机计时与提审（owner: `epic-wx-runtime-launch`）；PVP、排行榜、好友交易、云同步、内购。
- Must not change: `wx-game/src/platform/**`、`game.json` 分包声明、E1 素材与图集。
- Touch point: `wx-game/src/core/rules.js`、`state.js`、`src/ui/game.js`、`tools/verify-wx-shell.js` — owner: E6。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/initiative-wechat-minigame-launch.md`
- ux contract — `_bmad-output/game-design-v5/ux-flow-spec-v5.md` (S6, S7, §6, §8)
- product — `_bmad-output/game-design-v5/product-brief-v5.md` (支柱 4)
- baseline — `tools/verify-wx-shell.js` (E2 33 项回归)

## Notes

- E6 完成即 v5 玩法完工，E3 方可进入真机提审；不得按 v4 玩法提审。
- 回归脚本须保留 E2 的平台门面/无 DOM/白名单断言，不得因 v5 重写而删减原覆盖。
