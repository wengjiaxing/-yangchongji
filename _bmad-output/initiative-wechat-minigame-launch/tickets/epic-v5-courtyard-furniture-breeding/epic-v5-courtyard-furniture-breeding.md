---
tracker_id: ""
type: epic
title: "v5 虫院家具、互动与配育"
parent: "initiative-wechat-minigame-launch"
covers: ["CAP-5"]
okrs: ["OKR-3", "OKR-4"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5"]
sources:
  - "_bmad-output/initiative-wechat-minigame-launch/initiative-wechat-minigame-launch.md"
  - "_bmad-output/game-design-v5/product-brief-v5.md"
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
  - "assets/wx/subpackages/art-props/atlas-map.json"
companions: []
after: ["epic-v5-catch-and-journal"]
refined: true
risk: high
---

# v5 虫院家具、互动与配育

## Description

把 18 件已手绘的道具（f1–f9 + p1–p9）全部接入虫院：3×3 摆放格、明确数值加成与 9 组相邻共鸣；虫从数字变成有饱食/心情/亲近与 4 种互动的伙伴；露水公式接入状态与家具，补上离线结算卡；图鉴改为线索可解并接入挑卵与配育，让 31–36 地域变异成为真正的收集目标。规格以 `ux-flow-spec-v5.md` 的 S3/S4/S8/S9/S10 与 §4 为准。

## Outcome

18 件美术不再只是装饰；玩家首日有摆放与互动，首周有配育；离院再回来有可见产出与小事件，收集有解谜与情感回报。

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-3 | 双端行为一致性 | E2 v4 虫院一致 | v5 虫院/图鉴/配育一致 | v5 全链路一致 + 自动回归 | 全链路一致 + 真机达标 | `tools/verify-wx-shell.js` 扩展回归 | S1, S2 |
| OKR-4 | v5 玩法体验验收 | v4 家具未接入、31–36 换名 | 首日 ≥1 摆放、≥3 互动 | 触发 ≥1 组共鸣、首周 ≥1 次配育 | 6 变异全可配育、虫语全解锁 | 浏览器脚本 + 状态断言 | S1, S2 |

## Invariants

- **INV-1 — 主包上限:** 主包 shall ≤ 1.5 MB，18 件道具仍从 `art-props` 分包图集按 `atlas-map.json` 裁切。
- **INV-2 — 上传白名单:** 仅白名单后缀，0 WebP。
- **INV-3 — 广告结算:** 激励视频「看视频双倍露水」仅 `res.isEnded === true` 且幂等发奖；本 epic 不改 E3 的门面接入点。
- **INV-4 — 玩法基准:** `ux-flow-spec-v5.md` §4 与本 epic 故事为唯一实现源。
- **INV-5 — 存档兼容:** 所有新增字段写入 `yangchongji_v5`，v4 迁移在 E4 完成，本 epic 不另开存档键。

## Requirements

- **E05-REQ-01 — S4 家具摆放:** WHEN the player opens the furniture screen, the yard shall render a 3×3 placement grid plus a furniture box listing all 18 keys (`f1..f9`, `p1..p9`) with owned/unowned status and unlock hints; tapping a furniture then a slot shall place/move/return it, with one item per slot.
- **E05-REQ-02 — 18 件家具功能与 9 组相邻共鸣:** WHEN furniture is placed, each of the 18 items shall apply its exact bonus per `ux-flow-spec-v5.md` §4.1, and each adjacent (up/down/left/right) pair shall activate its named resonance (`蝶舞/清溪/守夜/山风/晒秋/花间/夜探/夜行/远足`), with stacked resonance capped at +60% and a visible soft-glow link.
- **E05-REQ-03 — 虫状态与 4 种互动:** WHEN a bug is in the yard, it shall hold `satiety / mood / closeness` (initial 100/100/0; -8/h and -5/h decay; below 20 halves dew output with a reminder); 喂食(2 露, 饱食+35 心情+5, 20s)、喷水(1 露, 心情+25, 20s)、轻抚(亲近+8 心情+6, 30s)、陪玩(亲近+15 饱食-5, 60s) shall have particle/bubble feedback; closeness 100 shall unlock that species'「虫语」and write it to the codex.
- **E05-REQ-04 — 露水公式与离线结算:** WHEN dew accrues, `dewRate` shall follow `ux-flow-spec-v5.md` §4.2 (zone preference × furniture/resonance ≤1.6 × satiety × mood); online every 10 s, offline `min(hours, 2 + 山风 2) × dewRate × 360 × 0.6`; returning after ≥5 min shall show the「你不在时……」card with dew and 1 random yard event; the「看视频双倍」button shall keep the E3 facade contract (`isEnded === true` + one-time reward token) untouched.
- **E05-REQ-05 — S8 图鉴线索可解:** WHEN the codex renders, undiscovered species shall show silhouette + `天气 × 地点 × 诱饵` clue; tapping a clue shall jump to S1 and pre-select spot/bait/weather hint; 36 species shall each have a「虫语」story; completing a 9-species page shall grant the page reward.
- **E05-REQ-06 — S9 挑卵与配育:** WHEN the player visits the night market, 3 eggs with origin/weather/parent clues shall be offered with at least 1 pointing to an undiscovered species (15 coin each, first daily free, 15 coin reroll); selecting a matching egg grants +1 rep and queues hatching (max 2 concurrent). Breeding 2 distinct bugs shall cost `20 + 品级和×5` dew, put parents on 24 h cooldown, and yield a 31–36 regional variant with 30% probability (prioritizing undiscovered) or a higher-grade offspring with 70%.
- **E05-REQ-07 — 虫院与配育回归:** WHEN the regression script runs, furniture placement/resonance, bug interaction, dew & offline formula, codex clues, egg hatching, and breeding shall pass with 0 page errors; all 18 prop keys resolve within `atlas-map.json`, main package ≤ 1.5 MB, 0 WebP.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1 (5.1)** | 3×3 摆放、18 件家具与 9 组共鸣、虫状态互动、露水/离线结算卡 | E05-REQ-01..04 | INV-1, INV-2, INV-3, INV-4, INV-5 | OKR-3, OKR-4 |
| **S2 (5.2)** | 图鉴线索与虫语、夜市挑卵、配育 6 地域变异与回归 | E05-REQ-05..07 | INV-1, INV-4, INV-5 | OKR-3, OKR-4 |

## Done when

- 18 件道具全部有功能、9 组共鸣可触发且加成叠乘 ≤+60%（OKR-4、INV-4）。
- 虫三条状态、4 种互动、亲近满解锁虫语，露水与离线公式按 §4.2 生效，「你不在时」卡出现（OKR-4）。
- 图鉴 36 条线索可解、虫语齐备；挑卵与配育可产出全部 6 种地域变异，31–36 不再出现在普通抓捕池（OKR-4、INV-4）。
- 激励视频双倍仍严格 `isEnded === true` 且幂等（INV-3）；主包 ≤1.5 MB、0 WebP（INV-1、INV-2）。
- 双端回归 0 page errors（OKR-3）。

## Boundaries

- Non-goal: 采集判定与手账（owner: E4）、主题虫会与常驻委托（owner: E6）、`wx.loadSubpackage` 与激励视频真实广告位（owner: E3）。
- Must not change: `wx-game/src/platform/**`、`game.json` 分包声明、E1 图集与 `atlas-map.json`、`assets/v4` 原图。
- Touch point: `wx-game/src/core/rules.js`、`state.js`、`src/ui/game.js`、`src/ui/sprites.js`、`tools/verify-wx-shell.js` — owner: E5。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/initiative-wechat-minigame-launch.md`
- ux contract — `_bmad-output/game-design-v5/ux-flow-spec-v5.md` (S3, S4, S8, S9, S10, §4)
- product — `_bmad-output/game-design-v5/product-brief-v5.md` (支柱 2/3)
- assets — `assets/wx/subpackages/art-props/atlas-map.json`

## Notes

- 18 件道具 key 严格对应既有图集 `f1..f9` 与 `p1..p9`，不得新增美术素材依赖。
- 家具共鸣连线与状态条均用 Canvas 2D 绘制，沿用 E2 的稳定命中 key 机制，避免跨帧点击失效。
