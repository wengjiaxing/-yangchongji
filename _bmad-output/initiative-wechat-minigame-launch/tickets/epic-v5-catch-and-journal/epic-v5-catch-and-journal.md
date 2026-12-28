---
tracker_id: ""
type: epic
title: "v6 场上采集手感与虫事手账"
parent: "initiative-wechat-minigame-launch"
covers: ["CAP-4"]
okrs: ["OKR-3", "OKR-4"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5", "INV-6"]
sources:
  - "_bmad-output/initiative-wechat-minigame-launch/initiative-wechat-minigame-launch.md"
  - "_bmad-output/game-design-v6/product-brief-v6.md"
  - "_bmad-output/game-design-v6/world-and-controls-spec-v6.md"
  - "_bmad-output/game-design-v6/master-design-plan-v6.md"
  - "_bmad-output/game-design-v5/product-brief-v5.md"
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
  - "docs/decisions/adr-001-wx-canvas-runtime.md"
companions: []
after: ["epic-wx-project-shell", "epic-v6-world-and-avatar-art"]
refined: true
risk: high
---

# v5 采集手感与虫事手账

## Description

把 v4「点一下随机掉虫」与 v5「固定面板点选」的采集层，整体重做为 **2400×1800 俯视连续大地图上的实时走位抓捕**：玩家用虚拟摇杆控制小采集童接近会游走/逃跑的虫，进入有效距离后在时机窗口内按动作键，由距离与精准决定品级；保留五套抓法内核、露珠瓶体力、局末 S/A/B/C 结算、12 章手账（章节解锁改为放下木桥/开柴门）与每日虫事历。采集层规格以 Sally 的 `world-and-controls-spec-v6.md` 为准，内容与经营层继续沿用 `ux-flow-spec-v5.md` 的 S0/S2–S10。

## Outcome

玩家开局 3 分钟内抓到第一只虫、收进虫院、完成第 1 章；每一局都能看到评级、新收录与目标推进，不再出现「玩三分钟就没内容」。

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-3 | 双端行为一致性 | E2 v4 全链路一致 | v5 抓捕/结算/手账一致 | v5 全链路一致 + 自动回归 | 全链路一致 + 真机性能达标 | `tools/verify-wx-shell.js` 扩展回归 | S1, S2 |
| OKR-4 | v5 玩法体验验收 | v4 无章节、无结算、3 分钟断线 | 首 10 分钟 ≥3 次新收录、首章完成 | 首日完成第 1 章、目标条常驻 | 熟练玩家品级 ≥ 新手 +1.2 档 | 浏览器脚本 + 首次 10 分钟脚本核对 | S1, S2 |

## Invariants

- **INV-1 — 主包上限:** 主包 shall ≤ 1.5 MB。
- **INV-2 — 上传白名单:** 仅白名单后缀，0 WebP。
- **INV-4 — 玩法基准:** 采集层按 `world-and-controls-spec-v6.md` 施工，内容与经营层按 `ux-flow-spec-v5.md` 施工，v4 原型不再作为验收源。
- **INV-5 — 存档兼容:** 新键 `yangchongji_v5`，首次启动一次性读取 `yangchongji_v4_full_proto` 转换虫院与图鉴，不保留双份活跃存档。
- **INV-6 — 节奏与范围:** 12 章按 7–10 天自然推进；失误只扣本局网次；保留放生积德并接入每日虫事与章节。

## Requirements

- **E04-REQ-01 — v5 规则内核与图鉴发现条件:** WHEN `src/core/rules.js` generates the spawn pool, the 36 species shall use `weather × spot × bait` as discoverable conditions (weight ×4 when matched, 0 otherwise, removing v4's 25% unconditional bypass); the 6 regional variants shall be excluded from the spawn pool and reserved for breeding (owner: E5).
- **E04-REQ-02 — 五套走位时机判定:** WHEN a catch round runs, `field/stream/oldhouse/bamboo` shall implement their own world-space timing models per `world-and-controls-spec-v6.md` §4 (leaf-shadow prediction within 100 px, shrinking lamp halo within 110 px, sound-ripple stone flip within 70 px, running to catch falling bug within 90 px); out-of-range action shall only show「再靠近些」without consuming a net; `grade = clamp(round(rollGrade(net.cap) + skillBonus + comboBonus), 0, net.cap)` with `skillBonus` +1.2 perfect / +0.3 normal, 5 nets / 45 s per round; `market` remains a point-and-tap stall for E5 egg-picking.
- **E04-REQ-03 — 露珠瓶体力:** WHEN a round starts, the state shall consume 1 dew bottle (initial 5, cap 8, +1 per 12 min, +2 on completing all daily tasks, +1 cap with 草帽 p8); if 0, the start button shall be disabled with recovery countdown and a shortcut to the yard.
- **E04-REQ-04 — 局末结算卡 S2:** WHEN 5 nets or 45 s are exhausted (or player taps 收网结算), the game shall present an S/A/B/C rating card with per-bug reveal, best combo, accuracy, new-discovery count, chapter progress delta, and two actions「收进虫院」「再开一局」; S grade grants +20 coin and +1 rep.
- **E04-REQ-05 — 开场手账 S0 与常驻目标条:** WHEN a new player boots, S0 shall show the one-line story and「翻开第一页」; after that, the HUD shall always display the current chapter, progress, and a one-line「下一步」that jumps directly to the target screen.
- **E04-REQ-06 — 12 章手账与章节结算:** WHEN chapter goals are met by events, the journal shall auto-check them, offer「去哪」deep links, show 2–3 lines of chapter story, and on completion present a chapter settlement card with reward and unlock; all 12 chapters per `ux-flow-spec-v5.md` §5 shall be implemented with a 7–10 day natural pace and a「夏末虫事展」summary after chapter 12.
- **E04-REQ-07 — 每日虫事历与放生积德:** WHEN the local day changes, the daily list shall refresh 3 tasks (1 round B+, 3 interactions, 1 quest delivery or 1 release), award 1 stamp +2 bottles on full completion, and grant extra rewards at 3/7 consecutive days; releasing bugs shall count toward daily and chapter goals per Q3.
- **E04-REQ-08 (INV-5) — v5 存档与 v4 迁移:** WHEN `src/core/state.js` loads, it shall read `yangchongji_v5`; if absent and `yangchongji_v4_full_proto` exists, it shall perform a one-time conversion of yard bugs and discovered codex entries into v5 format, then write only `yangchongji_v5`.
- **E04-REQ-09 (OKR-3/4) — 采集与手账回归:** WHEN the regression script runs, the first-10-minute script using simulated stick + action key (S0 → walk to field → catch → S2 → yard → chapter 1 settlement & bridge unlock) shall pass with 0 page errors, and main package shall stay ≤ 1.5 MB with 0 WebP.
- **E04-REQ-10 (OKR-4) — 连续世界、摄像机与通路解锁:** WHEN S1-W renders, the 2400×1800 world shall use a camera clamped to `camX ∈ [0,1970]`, `camY ∈ [0,1090]` with smooth follow; player collision shall separate against `world-collision.json` and slide along walls; chapter unlocks shall lower the north bridge (chapter 1), open the oldhouse gate (chapter 3), repair the bamboo stairs (chapter 5), and open the night market stall (chapter 2), with locked paths showing a wooden sign instead of a location button.
- **E04-REQ-11 (v6) — 双指摇杆与玩家实体:** WHEN touch input arrives, `wx.onTouchStart/Move/End/Cancel` shall track stick and action button independently by `identifier` so one finger walks while the other acts; movement speed shall be 150 px/s (90 px/s during action recovery), 4-direction ×3-frame walk animation from `avatar-atlas.png`, and one action shall resolve per `act` phase with no double-tap net loss.
- **E04-REQ-12 (v6) — 虫 AI 与场上刷虫:** WHEN a round starts, 8–12 bug entities shall spawn in the corresponding world zones with at least 1 matching `weather × spot × bait` and render from the 36-species atlas at world coordinates; each bug shall run `wander → alert (110 px, rare 140 px) → flee (0.8–1.4 s, 95 px/s) → cooldown (1.5 s) → wander`, remain re-catchable after cooldown, and respawn after capture; 2 consecutive sub-A rounds shall shrink the alert radius to 80 px.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1 (4.1)** | v6 连续世界、双指摇杆、虫 AI、五套走位时机判定、露珠瓶、局末结算与 v4 存档迁移 | E04-REQ-01..04, 08, 10..12 | INV-1, INV-2, INV-4, INV-5, INV-6 | OKR-3, OKR-4 |
| **S2 (4.2)** | S0 开场、常驻目标条、12 章通路解锁手账、每日虫事历与首 10 分钟回归 | E04-REQ-05..07, 09 | INV-4, INV-5, INV-6 | OKR-3, OKR-4 |

## Done when

- 玩家在 2400×1800 连续世界里用双指摇杆走位、接近会逃跑的虫并在时机窗口出手；五套抓法走位任务与判定独立，精准与连击真实影响品级；连续 2 局低于 A 触发感知圈缩小与窗口扩大，不直接送虫（OKR-4、INV-6）。
- 每局有 S/A/B/C 结算卡；露珠瓶恢复与耗尽提示正确；失误只扣网次（OKR-4、INV-6）。
- 12 章剧情、目标与章节结算可完整推进到第 12 章「夏末虫事展」；首 10 分钟脚本通过（OKR-4）。
- 存档键 `yangchongji_v5` 生效，v4 老存档一次性迁移正常（INV-5）。
- 主包 ≤ 1.5 MB，0 WebP，双端回归 0 page errors（INV-1、INV-2、OKR-3）。

## Boundaries

- Non-goal: 18 件家具功能与共鸣、虫状态互动、露水/离线公式、图鉴详情与挑卵配育（owner: `epic-v5-courtyard-furniture-breeding`）；主题虫会与常驻委托（owner: `epic-v5-show-quests-and-loop`）；`wx.loadSubpackage` 与激励视频（owner: `epic-wx-runtime-launch`）。
- Must not change: `wx-game/game.js / game.json / project.config.json`、`src/platform/**` 双端门面、E1 压缩素材与主包 ≤1.5 MB 约束。
- Touch point: `wx-game/src/core/rules.js`、`state.js`、`src/ui/game.js`、`canvas.js`、`tools/verify-wx-shell.js` — owner: E4。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/initiative-wechat-minigame-launch.md` (Capabilities, Invariants)
- product — `_bmad-output/game-design-v6/product-brief-v6.md` (D1–D4、v6 变更矩阵) + `_bmad-output/game-design-v5/product-brief-v5.md` (Q1–Q4)
- ux contract — `_bmad-output/game-design-v6/world-and-controls-spec-v6.md` (S1-W 世界、操作、虫 AI、§4 判定、§5 流程) + `_bmad-output/game-design-v5/ux-flow-spec-v5.md` (S0/S2/S5, §4–§7)
- correction — `docs/decisions/adr-001-wx-canvas-runtime.md`

## Notes

- Decision: 2026-12-25 用户拍板 Q1（7–10 天自然推进）、Q2（失误只扣网次）、Q3（放生积德保留）、Q4（新存档键 + v4 迁移）。
- Decision: 2026-12-28 用户拍板 D1（虚拟摇杆＋动作键）、D2（俯视连续大地图）、D3（走位接近＋时机出手）、D4（只采集移动＋补角色与场景）；采集层由 v5 面板点选升级为 v6 场上动作，新增 E7 世界与角色美术前置。
- Interface for E5: `S.yard`、`S.caught`、`S.dew`、`S.rep`、`S.fieldStats`（精准/连击）、事件总线 `onBugCaught / onChapterGoal / onRelease` 由 E4 定义，E5 消费。
