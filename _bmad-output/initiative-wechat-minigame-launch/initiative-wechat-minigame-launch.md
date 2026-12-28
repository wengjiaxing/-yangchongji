---
tracker_id: ""
type: initiative
title: "《养虫记》v5 玩法重做与微信小游戏上线"
parent: ""
covers: []
okrs: ["OKR-1", "OKR-2", "OKR-3", "OKR-4"]
sources:
  - "_bmad-output/solution-design-wechat-minigame/solution-design-wechat-minigame.md"
  - "_bmad-output/game-design-v5/product-brief-v5.md"
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
  - "docs/decisions/adr-001-wx-canvas-runtime.md"
companions: []
after: []
risk: medium
---

# 《养虫记》v5 玩法重做与微信小游戏上线

## Description

在已完工的原生微信小游戏工程骨架（E1 压缩素材 + E2 平台门面与 Canvas 2D 运行时）上，按已批准的 v5 玩法规格重做玩法骨架与内容编排：五套独立采集判定、露珠瓶体力、局末结算、12 章《虫事手账》、18 件家具与共鸣、虫互动与配育、主题虫会与常驻委托；最后接入美术分包与激励视频并完成真机提审。首版仅本地存档、不做云同步。

## Outcome

玩家从开场到第 12 章「夏末虫事展」有完整目标链与情绪回报，每一局采集有手感与结算；工程满足主包 ≤1.5 MB 与微信白名单，真机全链路通过并提审。

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Children |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | 主包体积（代码 + 首屏素材） | 6.3 MB 素材 / 无工程 | ≤ 3.5 MB | ≤ 1.5 MB（硬目标） | ≤ 1.0 MB | 开发者工具上传前代码包统计 | CAP-1, CAP-2, CAP-6, CAP-7 |
| OKR-2 | 冷启动到可交互 | 未适配 | ≤ 5 s | ≤ 3 s | ≤ 2 s | 中端安卓真机 4G 冷启动计时 | CAP-2, CAP-3 |
| OKR-3 | 浏览器原型与微信工程行为一致性 | 0 处 wx 适配 | 存档/抓捕/虫院/虫会 4 项一致 | v5 全链路一致 + 自动回归 | 全链路一致 + 真机性能达标 | 同脚本双端回归结果 | CAP-2, CAP-4, CAP-5, CAP-6, CAP-3 |
| OKR-4 | v6 玩法体验验收（新增） | v4 无章节/无结算/3 分钟断线 | 首 10 分钟 ≥3 次新收录、首章完成 | 首日完成第 1 章、≥1 次家具摆放与共鸣 | 熟练玩家品级 ≥ 新手 +1.2 档、D1 回访 ≥35% | 浏览器自动脚本 + 埋点/真机试玩 | CAP-4, CAP-5, CAP-6, CAP-7 |

## Capabilities

| ID | Capability / Workstream | Owning Children | OKRs Moved |
| --- | --- | --- | --- |
| CAP-1 | 素材压缩与分包切分（已完成） | E1 | OKR-1 |
| CAP-2 | 微信工程骨架与平台门面（已完成） | E2 | OKR-1, OKR-2, OKR-3 |
| CAP-7 | v6 连续世界与玩家角色美术 | E7 | OKR-1, OKR-4 |
| CAP-4 | v6 场上采集手感与虫事手账 | E4 | OKR-3, OKR-4 |
| CAP-5 | v5 虫院家具、互动与配育 | E5 | OKR-3, OKR-4 |
| CAP-6 | v5 主题虫会、委托与回访闭环 | E6 | OKR-1, OKR-3, OKR-4 |
| CAP-3 | 运行时接入与真机交付 | E3 | OKR-2, OKR-3 |

## Invariants

- **INV-1 — 主包上限:** 微信小游戏主包 shall ≤ 4 MB，且本 initiative 交付包 shall ≤ 1.5 MB。
- **INV-2 — 上传白名单:** 交付资源 shall 仅使用微信代码包白名单内格式，不得使用 WebP。
- **INV-3 — 广告结算:** IF 激励视频未以 `res.isEnded === true` 结束，THEN 平台门面 shall 不发放双倍露水奖励。
- **INV-4 — 玩法基准（v6 修订）:** E1/E2 完成时以 v4 原型为冻结基准；2026-12-25 用户批准 v5 后，玩法基准改为 v5 规格；2026-12-28 用户要求「玩家在场上移动」并拍板 D1–D4 后，**采集层**基准升级为 `_bmad-output/game-design-v6/world-and-controls-spec-v6.md` 与 `product-brief-v6.md`（2400×1800 连续俯视大地图、虚拟摇杆＋动作键双指、虫 AI 与走位接近＋时机出手），**内容与经营层**继续沿用 `_bmad-output/game-design-v5/ux-flow-spec-v5.md` 的 S0/S2–S10 与 18 家具、12 章手账、虫会委托、图鉴配育。`prototype-full.html` 仅保留为历史对照，不再作为玩法验收源。
- **INV-5 — 存档兼容（v5 修订）:** 玩家存档 shall 以 `yangchongji_v5` 键读写；首次启动时 shall 一次性读取 `yangchongji_v4_full_proto` 并转换虫院与已收录图鉴，不保留双份活跃存档；首版 shall 不接入云同步。
- **INV-6 — 节奏与范围（新增）:** 12 章按 7–10 天自然推进；采集失误只扣本局网次、不扣铜钱与诱饵；保留「放生积德」接入每日虫事与章节；不引入 PVP、内购、云同步与多广告位。

## Done when

- 代码包主包 ≤ 1.5 MB、主包+分包 ≤ 30 MB，全部资源在微信白名单内（OKR-1、INV-1、INV-2）。
- v5 五套采集判定、局末结算与 12 章手账可完整通关至「夏末虫事展」，首日完成第 1 章（OKR-4、INV-4、INV-6）。
- 18 件家具全部接入功能与共鸣，虫状态互动、挑卵与配育、主题虫会与常驻委托可用（OKR-4、INV-4）。
- 微信开发者工具可编译运行，首屏可交互，中端安卓真机冷启动 ≤ 5 s（OKR-2）。
- 真机 v5 全链路与浏览器同源一致，存档键 `yangchongji_v5` 与 v4 迁移正常（OKR-3、INV-5）。
- 激励视频仅在 `res.isEnded === true` 时发放双倍露水，拉取失败时核心循环不受影响（INV-3）。
- 体验版提交微信审核通过。

## Boundaries

- Non-goal: 微信登录与账号体系、云开发/云同步、内购、好友实时交换、排行榜、旧 v2/v3 引擎与 5.9 MB `index.html` 迁移、`cocos-scaffold/` 重建。
- Touch point: `prototype-full.html` — 历史玩法对照（非验收基准）；owner: CAP-4。
- Touch point: `INSECTS.md` — 36 虫种命名唯一数据源；owner: CAP-4。
- Touch point: `wx-game/src/platform/**` — E2 已完工平台门面，E4/E5/E6 不得破坏其双端接口；owner: CAP-4/5/6。

## References

- architecture — `_bmad-output/solution-design-wechat-minigame/solution-design-wechat-minigame.md`
- correction — `docs/decisions/adr-001-wx-canvas-runtime.md`
- product — `_bmad-output/game-design-v5/product-brief-v5.md`
- ux contract — `_bmad-output/game-design-v5/ux-flow-spec-v5.md`

## Notes

- Decision: 2026-12-24 用户确认主包 ≤ 1.5 MB 为硬目标，首版不做云同步、仅本地存档。
- Decision: 2026-12-24 Winston 签署 ADR-001（无 DOM/BOM、Canvas 2D、`wx.loadSubpackage`、长边 ≤1365）。
- Decision: 2026-12-25 用户指出 v4 玩法无内容，批准 John（PM）与 Sally（UX）的 v5 策划，并拍板四题：Q1 12 章 7–10 天自然推进；Q2 失误只扣网次；Q3 保留放生积德；Q4 新存档键 + v4 一次性迁移。
- Decision: 2026-12-25 Sofia 切片为 E4/E5/E6 重做玩法，E3 运行时接入与真机提审后移至 E6 之后，避免按 v4 玩法提审。
- Assumption: D1 回访 ≥35% 为待实测校准的假设目标。
- Open question: 微信小游戏 AppID 与激励视频广告位 `adUnitId` 由用户提供，E3 接入前必须解决。
