---
tracker_id: ""
type: initiative
title: "《养虫记》v4 原型迁移微信小游戏上线"
parent: ""
covers: []
okrs: ["OKR-1", "OKR-2", "OKR-3"]
sources:
  - "_bmad-output/solution-design-wechat-minigame/solution-design-wechat-minigame.md"
  - "prototype-full.html"
  - "INSECTS.md"
companions: []
after: []
risk: medium
---

# 《养虫记》v4 原型迁移微信小游戏上线

## Description

把已验证的 v4 抓捕/虫院可玩原型承载为可上传、可广告变现的微信小游戏工程。主包压到 ≤1.5 MB，36 虫种与 18 件道具进美术分包，玩法与 36 虫种数据冻结不变，首版仅本地存档。架构依据 [_bmad-output/solution-design-wechat-minigame/solution-design-wechat-minigame.md](_bmad-output/solution-design-wechat-minigame/solution-design-wechat-minigame.md)。

## Outcome

玩家可在微信小游戏中从首屏进入抓虫与虫院完整循环，冷启动 ≤5 s，开发者可将代码包上传提审，主包 ≤1.5 MB。

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Children |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | 主包体积（代码 + 首屏素材） | 6.3 MB 素材 / 无工程 | ≤ 3.5 MB | ≤ 1.5 MB（硬目标） | ≤ 1.0 MB | 开发者工具上传前代码包统计 | CAP-1, CAP-2 |
| OKR-2 | 冷启动到可交互 | 未适配 | ≤ 5 s | ≤ 3 s | ≤ 2 s | 中端安卓真机 4G 冷启动计时 | CAP-2, CAP-3 |
| OKR-3 | 浏览器原型与微信工程行为一致性 | 0 处 wx 适配 | 存档/抓捕/虫院/虫会 4 项一致 | 全链路一致 + 自动回归 | 全链路一致 + 真机性能达标 | 同脚本双端回归结果 | CAP-2, CAP-3 |

## Capabilities

| ID | Capability / Workstream | Owning Children | OKRs Moved |
| --- | --- | --- | --- |
| CAP-1 | 素材压缩与分包切分 | E1 | OKR-1 |
| CAP-2 | 微信工程骨架与平台门面 | E2 | OKR-1, OKR-2, OKR-3 |
| CAP-3 | 运行时接入与真机交付 | E3 | OKR-2, OKR-3 |

## Invariants

- **INV-1 — 主包上限:** 微信小游戏主包 shall ≤ 4 MB，且本 initiative 交付包 shall ≤ 1.5 MB。
- **INV-2 — 上传白名单:** 交付资源 shall 仅使用微信代码包白名单内格式，不得使用 WebP。
- **INV-3 — 广告结算:** IF 激励视频未以 `res.isEnded === true` 结束，THEN 平台门面 shall 不发放双倍露水奖励。
- **INV-4 — 玩法冻结:** v4 原型的 36 虫种、5 地点 5 抓法、虫院分区喂养配育、虫会评比、委托交易与虫谱规则 shall 保持不变。
- **INV-5 — 存档兼容:** 平台门面 shall 以 `yangchongji_v4_full_proto` 键读写与浏览器原型同结构的存档，首版 shall 不接入云同步。

## Done when

- 代码包主包 ≤ 1.5 MB、主包+分包 ≤ 30 MB，全部资源在微信白名单内（OKR-1、INV-1、INV-2）。
- 微信开发者工具可编译运行，首屏可交互，中端安卓真机冷启动 ≤ 5 s（OKR-2）。
- 真机抓虫、虫院、虫会、委托、虫谱全链路与浏览器原型一致，存档可读写（OKR-3、INV-4、INV-5）。
- 激励视频仅在 `res.isEnded === true` 时发放双倍露水，拉取失败时核心循环不受影响（INV-3）。
- 体验版提交微信审核通过。

## Boundaries

- Non-goal: 微信登录与账号体系、云开发/云同步、内购、好友实时交换、旧 v2/v3 引擎与 5.9 MB `index.html` 迁移、`cocos-scaffold/` 重建。
- Touch point: `prototype-full.html` — 玩法逻辑来源与浏览器回归基准；owner: CAP-2。
- Touch point: `INSECTS.md` — 36 虫种唯一数据源；owner: CAP-2。

## References

- architecture — `_bmad-output/solution-design-wechat-minigame/solution-design-wechat-minigame.md` (Executive summary, INV-1..4, OKR-1..3)
- source — `prototype-full.html`
- source — `INSECTS.md`

## Notes

- Decision: 2026-12-24 用户确认主包 ≤ 1.5 MB 为硬目标，首版不做云同步、仅本地存档。
- Decision: 2026-12-24 按 3 个能力切片（素材管线 / 工程骨架 / 运行时与交付）；提审与真机回归折入 CAP-3 的 Done when，不单列上线阶段 epic。
- Assumption: 压缩体积目标需实测验证；背景走 JPEG q80–85，透明精灵走 PNG-8 量化 + 图集。
- Open question: 微信小游戏 AppID 与激励视频广告位 `adUnitId` 由用户提供，CAP-3 接入前必须解决。
- Parked: 若后续立项抖音小游戏／Steam 多端，重估原生工程 vs Cocos Creator，owner 用户 + Winston。
