---
tracker_id: ""
type: initiative
title: "《养虫记》v5 玩法重做与微信小游戏上线"
parent: ""
covers: []
okrs: ["OKR-1", "OKR-2", "OKR-3", "OKR-4"]
sources:
  - "_bmad-output/solution-design-wechat-minigame/solution-design-wechat-minigame.md"
  - "_bmad-output/game-design-v5/master-design-plan.md"
  - "_bmad-output/game-design-v5/product-brief-v5.md"
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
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
| OKR-3 | 浏览器原型与微信工程行为一致性 | 0 处 wx 适配 | 存档/抓捕/虫院/虫会 4 项一致 | 全链路一致 + 自动回归 | 全链路一致 + 真机性能达标 | 同脚本双端回归结果 | CAP-2, CAP-3, CAP-4, CAP-5, CAP-6 |
| OKR-4 | v5 玩法体验信号（手感 / 目标感 / 回访钩子） | v4 随机掉虫、3 条委托即空 | 首 10 分钟脚本全通 + 5 地点判定独立 | 熟练品级 ≥ 新手 +1.2 档、空网率 <15%、首日完成第 1 章 | D1 回访 ≥35%、第 7 天仍有未完成目标 | 双端自动脚本 + 人工试玩走查 | CAP-4, CAP-5, CAP-6 |

## Capabilities

| ID | Capability / Workstream | Owning Children | OKRs Moved |
| --- | --- | --- | --- |
| CAP-1 | 素材压缩与分包切分 | E1 | OKR-1 |
| CAP-2 | 微信工程骨架与平台门面 | E2 | OKR-1, OKR-2, OKR-3 |
| CAP-4 | v5 采集手感与手账主线 | E4 | OKR-3, OKR-4 |
| CAP-5 | v5 虫院经营与配育 | E5 | OKR-3, OKR-4 |
| CAP-6 | v5 虫会委托图鉴与回访 | E6 | OKR-3, OKR-4 |
| CAP-3 | 运行时接入与真机交付 | E3 | OKR-2, OKR-3 |

## Invariants

- **INV-1 — 主包上限:** 微信小游戏主包 shall ≤ 4 MB，且本 initiative 交付包 shall ≤ 1.5 MB。
- **INV-2 — 上传白名单:** 交付资源 shall 仅使用微信代码包白名单内格式，不得使用 WebP。
- **INV-3 — 广告结算:** IF 激励视频未以 `res.isEnded === true` 结束，THEN 平台门面 shall 不发放双倍露水奖励。
- **INV-4 — 玩法冻结:** v5 玩法基准（G0 通过后生效，取代 v4 原型）shall 为 `_bmad-output/game-design-v5/ux-flow-spec-v5.md`；36 虫种、5 地点 5 套独立判定、18 件家具、12 章手账、虫会委托图鉴与每日/每周规则 shall 与之保持一致。在 G0 确认前，E1/E2 既有交付仍以 `prototype-full.html` 为基准。
- **INV-5 — 存档兼容:** 平台门面 shall 以 `yangchongji_v5` 键读写 v5 存档，首次启动 shall 一次性读取 `yangchongji_v4_full_proto` 做迁移；迁移失败 shall 隔离异常并回退默认状态；首版 shall 不接入云同步。

## Done when

- 代码包主包 ≤ 1.5 MB、主包+分包 ≤ 30 MB，全部资源在微信白名单内（OKR-1、INV-1、INV-2）。
- 微信开发者工具可编译运行，首屏可交互，中端安卓真机冷启动 ≤ 5 s（OKR-2）。
- v5 玩法从第 1 章连续玩到夏末虫事展结算页，5 套抓法、18 家具、12 章、36 图鉴与 6 变异、主题虫会、委托、每日虫事全通；浏览器与微信双端一致（OKR-3、OKR-4、INV-4）。
- 首 10 分钟体验脚本无断点，熟练品级 ≥ 新手 +1.2 档、空网率 <15%、首日完成第 1 章（OKR-4，门禁 G1–G3 人工试玩 + 自动脚本）。
- 存档以 `yangchongji_v5` 读写，v4 老存档一次性迁移成功且失败隔离（INV-5）。
- 激励视频仅在 `res.isEnded === true` 时发放双倍露水，拉取失败时核心循环不受影响（INV-3）。
- 体验版提交微信审核通过。

## Boundaries

- Non-goal: 微信登录与账号体系、云开发/云同步、内购、好友实时交换、PVP/排行榜、旧 RPG 副本/装备/师门、旧 v2/v3 引擎与 5.9 MB `index.html` 迁移、`cocos-scaffold/` 重建。
- Touch point: `prototype-full.html` — 历史玩法基准，v5 生效后仅作回归对照；owner: CAP-4。
- Touch point: `INSECTS.md` — 36 虫种唯一数据源；owner: CAP-4。
- Touch point: `wx-game/src/platform/**`、`game.js/game.json/project.config.json`、`assets/wx/**` — E2 已完工，v5 全程保留；owner: CAP-2。

## References

- architecture — `_bmad-output/solution-design-wechat-minigame/solution-design-wechat-minigame.md` (Executive summary, INV-1..4, OKR-1..3)
- decision — `docs/decisions/adr-001-wx-canvas-runtime.md`
- master plan — `_bmad-output/game-design-v5/master-design-plan.md`
- product — `_bmad-output/game-design-v5/product-brief-v5.md`
- experience — `_bmad-output/game-design-v5/ux-flow-spec-v5.md`
- source — `prototype-full.html`
- source — `INSECTS.md`

## Notes

- Decision: 2026-12-24 用户确认主包 ≤ 1.5 MB 为硬目标，首版不做云同步、仅本地存档。
- Decision: 2026-12-24 按 3 个能力切片（素材管线 / 工程骨架 / 运行时与交付）；提审与真机回归折入 CAP-3 的 Done when，不单列上线阶段 epic。
- Decision: 2026-12-28 主策划（John）重排路线：E1 → E2 → E4 → E5 → E6 → E3。先在浏览器同源验证 v5 玩法，再接微信 AppID/广告与提审，避免把已确认不好玩的 v4 送审。
- Decision: 2026-12-28 主策划对 Q1–Q4 默认裁决：12 章 7–10 天节奏；失误只扣网次；保留放生积德并接入每日与章节；新键 `yangchongji_v5` + 一次性 v4 迁移。用户可随时推翻对应常量。
- Assumption: 压缩体积目标需实测验证；背景走 JPEG q80–85，透明精灵走 PNG-8 量化 + 图集。
- Open question: 微信小游戏 AppID 与激励视频广告位 `adUnitId` 由用户提供，CAP-3 接入前必须解决（不阻塞 CAP-4/5/6）。
- Parked: 若后续立项抖音小游戏／Steam 多端，重估原生工程 vs Cocos Creator，owner 用户 + Winston。
