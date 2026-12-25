---
tracker_id: ""
type: epic
title: "运行时接入与真机交付"
parent: "initiative-wechat-minigame-launch"
covers: ["CAP-3"]
okrs: ["OKR-2", "OKR-3"]
invariants: ["INV-3", "INV-4", "INV-5"]
sources:
  - "_bmad-output/initiative-wechat-minigame-launch/initiative-wechat-minigame-launch.md"
  - "_bmad-output/solution-design-wechat-minigame/solution-design-wechat-minigame.md"
  - "docs/decisions/adr-001-wx-canvas-runtime.md"
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
companions: []
after: ["epic-v5-show-quests-and-loop"]
refined: false
risk: medium
---

# 运行时接入与真机交付

## Description

在 v5 玩法（E4/E5/E6）完工后，接入美术分包按需加载与激励视频「看视频双倍露水」单点位，完成真机全链路回归与体验版提审。

## Outcome

玩家在微信真机可完整游玩 v5 全链路，双倍露水按广告完播结算，体验版提交审核通过。

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-2 | 冷启动到可交互 | 未适配 | ≤ 5 s | ≤ 3 s | ≤ 2 s | 真机 4G 冷启动计时 | S1 |
| OKR-3 | 双端行为一致性 | 0 处 wx 适配 | 存档/抓捕/虫院/虫会 4 项一致 | v5 全链路一致 + 自动回归 | 全链路一致 + 真机性能达标 | 真机全链路回归 | S1 |

## Invariants

- **INV-3 — 广告结算:** IF 激励视频未以 `res.isEnded === true` 结束，THEN 平台门面 shall 不发放双倍露水奖励。
- **INV-4 — 玩法基准（v5 修订）:** 以 `_bmad-output/game-design-v5/ux-flow-spec-v5.md` 为准，v4 原型不再作为验收源。
- **INV-5 — 存档兼容（v5 修订）:** 存档键 `yangchongji_v5`，含 v4 一次性迁移，首版不接云同步。

## Done when

- 首屏后立即通过 `wx.loadSubpackage` 加载美术分包（依据 ADR-001：`wx.preDownloadSubpackage` 不支持普通分包），进入抓虫/虫院前完成加载；加载失败有占位与重试，不阻塞主流程（OKR-2、INV-4）。
- 激励视频仅 `res.isEnded === true` 发放双倍露水，重复结算被幂等拦截，拉取失败时核心循环不受影响（INV-3）。
- 真机 v5 抓虫、虫院、手账、虫会、委托、虫谱全链路通过，存档读写与 v4 迁移正常（OKR-3、INV-4、INV-5）。
- 体验版提交微信审核通过。

## Boundaries

- Non-goal: 不新增其他广告位或内购，不接微信登录与云同步，不改玩法。
- Touch point: `game.json` 分包声明 — 由 `epic-asset-pipeline` 产出草案，本 epic 接入调用。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/initiative-wechat-minigame-launch.md` (Capabilities, Invariants)
- architecture — `_bmad-output/solution-design-wechat-minigame/solution-design-wechat-minigame.md`
- correction — `docs/decisions/adr-001-wx-canvas-runtime.md`
- ux contract — `_bmad-output/game-design-v5/ux-flow-spec-v5.md`

## Notes

- Decision: 2026-12-25 Sofia 将本 epic 后置到 E6 之后：v5 玩法重做完成前不应提审 v4 玩法。
- Open question: 微信小游戏 AppID 与激励视频广告位 `adUnitId` 由用户提供，接入前必须解决。
