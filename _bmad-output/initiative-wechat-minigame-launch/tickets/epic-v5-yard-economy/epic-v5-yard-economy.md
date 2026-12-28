---
tracker_id: ""
type: epic
title: "v5 虫院经营与配育"
parent: "initiative-wechat-minigame-launch"
covers: ["CAP-5"]
okrs: ["OKR-3", "OKR-4"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5"]
sources:
  - "_bmad-output/game-design-v5/master-design-plan.md"
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
companions: []
after: ["epic-v5-catch-and-journal"]
refined: true
risk: high
---

# v5 虫院经营与配育

## Description

把虫院从「露水提款机」重建为有摆放决策、有虫状态互动、有孵化与配育的经营场。18 件现有手绘道具全部绑定功能与相邻共鸣，31–36 号地域变异通过配育产出。

## Outcome

玩家愿意把抓到的虫安顿进院子、布置家具并每天回来收露水与看虫，首日完成摆放、互动与至少 1 组共鸣。

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-3 | 双端行为一致性 | E4 同源 | 虫院/家具/配育双端一致 | 全链路自动回归 | 真机性能达标 | `tools/verify-wx-v5.js` | 5.1, 5.2 |
| OKR-4 | 经营参与度信号 | v4 家具 0 接入 | 18 家具全部绑定功能 | 首日 ≥1 摆放、≥3 互动、≥1 共鸣；首周 ≥1 配育 | 亲近满 100 解锁虫语 ≥3 只 | 脚本断言 + 人工试玩 | 5.1, 5.2 |

## Invariants

- **INV-1 — 主包上限:** 新增逻辑 shall 仅改 JS，主包 ≤ 1.5 MB。
- **INV-2 — 上传白名单:** 不得新增 WebP 或白名单外素材。
- **INV-4 — 玩法冻结:** 虫院规格 shall 与 `ux-flow-spec-v5.md` §2 S3/S4/S9、§4 一致。
- **INV-5 — 存档兼容:** 家具、虫状态、卵与配育冷却 shall 写入 `yangchongji_v5`。

## Requirements

- **E05-REQ-01 — 3×3 摆放与 18 家具功能:** WHEN 玩家在 S4 放置家具，系统 shall 按 `ux-flow-spec-v5.md` §4.1 为该 key 绑定对应类别/通用加成；IF 目标格已占 THEN shall 提示先收起。
- **E05-REQ-02 — 相邻共鸣:** WHEN 两件共鸣搭档上下左右相邻，系统 shall 触发对应共鸣并以柔光虚线常驻展示，叠乘加成上限 +60%。
- **E05-REQ-03 — 露水与离线结算:** WHEN 在线每 10 秒或离线 ≥5 分钟回来，系统 shall 按 §4.2 公式结算露水，并弹出「你不在时……」离线结算卡。
- **E05-REQ-04 — 虫状态与四种互动:** WHEN 玩家执行喂食/喷水/轻抚/陪玩，系统 shall 按 §4.3 更新饱食/心情/亲近并显示动画反馈；IF 亲近达到 100 THEN shall 解锁该虫虫语并写入图鉴。
- **E05-REQ-05 — 挑卵与配育:** WHEN 玩家在 S9 挑卵或配育，系统 shall 保证 3 枚卵至少 1 枚指向未收录种，配育以 30% 概率产出 31–36 地域变异、70% 产出高品级后代，亲代进入 24h 冷却 (OKR-4)。
- **E05-REQ-06 (OKR-4) — 首日经营信号:** WHEN 首日游玩，系统 shall 支持 ≥1 次家具摆放、≥3 次虫互动与 ≥1 组共鸣触发。
- **E05-REQ-07 (OKR-3) — 双端同源回归:** WHEN 虫院、家具与配育在浏览器与无 DOM 微信环境运行，系统 shall 产生一致的露水与状态结果。

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **5.1** | 家具摆放、共鸣、露水与离线结算 | E05-REQ-01, E05-REQ-02, E05-REQ-03, E05-REQ-06, E05-REQ-07 | INV-1, INV-2, INV-4, INV-5 | OKR-3, OKR-4 |
| **5.2** | 虫互动、虫语、挑卵与配育 | E05-REQ-04, E05-REQ-05 | INV-4, INV-5 | OKR-3, OKR-4 |

## Done when

- 18 件 key（f1–f9、p1–p9）全部在家具箱可见且功能/共鸣与规格逐项一致。
- 露水在线/离线公式与共鸣叠乘上限断言通过；离线结算卡可展示。
- 4 种互动、亲近满解锁虫语、挑卵保证未收录、配育 30% 变异与 24h 冷却断言通过。
- 主包 ≤ 1.5 MB、0 WebP；独立两遍审查 clean。

## Boundaries

- Non-goal: 虫会、委托、图鉴页签、每日虫事（owner: E6）；微信分包与激励视频（owner: E3）。
- Must not change: `assets/wx/**` 图集与 `src/platform/**`。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/initiative-wechat-minigame-launch.md`
- master plan — `_bmad-output/game-design-v5/master-design-plan.md` (§3 Gate G2)
- experience — `_bmad-output/game-design-v5/ux-flow-spec-v5.md` (§2 S3/S4/S9/S10, §4)

## Notes

- Decision: 2026-12-28 主策划裁决 Q3 保留放生积德并接入每日虫事与章节，作为虫院情感出口。
