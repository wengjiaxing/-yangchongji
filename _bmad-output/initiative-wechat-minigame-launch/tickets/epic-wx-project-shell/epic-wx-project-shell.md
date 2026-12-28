---
tracker_id: ""
type: epic
title: "微信工程骨架与平台门面"
parent: "initiative-wechat-minigame-launch"
covers: ["CAP-2"]
okrs: ["OKR-1", "OKR-2", "OKR-3"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5"]
sources:
  - "_bmad-output/initiative-wechat-minigame-launch/initiative-wechat-minigame-launch.md"
  - "_bmad-output/solution-design-wechat-minigame/solution-design-wechat-minigame.md"
  - "prototype-full.html"
companions: []
after: ["epic-asset-pipeline"]
status: done
refined: true
risk: medium
---

# 微信工程骨架与平台门面

## Description

建立 `game.js / game.json / project.config.json` 与 `src/platform/wx.js`，把 v4 原型的玩法逻辑与存档搬到微信运行时，同时保留浏览器回退以便回归。

## Outcome

微信开发者工具可编译运行并在首屏完成抓虫，存档与浏览器原型互通，主包 ≤ 1.5 MB。

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | 主包体积 | 6.3 MB 素材 | ≤ 3.5 MB | ≤ 1.5 MB | ≤ 1.0 MB | 开发者工具上传前统计 | S1 |
| OKR-2 | 冷启动到可交互 | 未适配 | ≤ 5 s | ≤ 3 s | ≤ 2 s | 真机冷启动计时 | S1 |
| OKR-3 | 双端行为一致性 | 0 处 wx 适配 | 存档/抓捕/虫院/虫会 4 项一致 | 全链路一致 | 全链路一致 + 自动回归 | 双端同脚本回归 | S1 |

## Invariants

- **INV-1 — 主包上限:** 微信小游戏主包 shall ≤ 4 MB，且本 initiative 交付包 shall ≤ 1.5 MB。
- **INV-2 — 上传白名单:** 交付资源 shall 仅使用微信代码包白名单内格式，不得使用 WebP。
- **INV-4 — 玩法冻结:** v4 原型的 36 虫种、5 地点 5 抓法、虫院分区喂养配育、虫会评比、委托交易与虫谱规则 shall 保持不变。
- **INV-5 — 存档兼容:** 平台门面 shall 以 `yangchongji_v4_full_proto` 键读写与浏览器原型同结构的存档，首版 shall 不接入云同步。

## Done when

- 微信开发者工具导入工程零编译错误，主包 ≤ 1.5 MB（OKR-1、INV-1、INV-2）。
- 首屏可进入抓虫并抓到虫，中端安卓真机冷启动 ≤ 5 s（OKR-2、INV-4）。
- 抓捕、虫院、虫会、委托四项在浏览器与微信侧行为一致，存档键与结构不变（OKR-3、INV-5）。

## Boundaries

- Non-goal: 不接入分包下载调用与激励视频（owner: `epic-wx-runtime-launch`），不重做玩法与美术。
- Touch point: `prototype-full.html` — 逻辑来源与浏览器回归基准；owner: `epic-wx-project-shell`。
- Touch point: `INSECTS.md` — 36 虫种唯一数据源；owner: `epic-wx-project-shell`。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/initiative-wechat-minigame-launch.md` (Capabilities, Invariants)
- architecture — `_bmad-output/solution-design-wechat-minigame/solution-design-wechat-minigame.md` (Proposed solution, Integration and data flows)
- source — `prototype-full.html`

## Notes

- Decision: 2026-12-24 首版仅本地存档、不做云同步。
