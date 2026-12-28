---
tracker_id: ""
type: epic
title: "v5 采集手感与手账主线"
parent: "initiative-wechat-minigame-launch"
covers: ["CAP-4"]
okrs: ["OKR-3", "OKR-4"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5"]
sources:
  - "_bmad-output/game-design-v5/master-design-plan.md"
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
companions: []
after: ["epic-wx-project-shell"]
refined: true
risk: high
---

# v5 采集手感与手账主线

## Description

把 v4 的「随机掉虫」重建为五套有独立判定、有目标、有结算的采集小游戏，并用常驻手账目标条与 12 章主线把玩家从开场一路牵引到章节结算。规则与存档落在已完工的 E2 Canvas 工程上，不改平台门面与美术资产。

## Outcome

玩家每次进入采集都知道要抓什么、抓得好有明确正反馈、每一局有成绩与去向，并在第 3–4 分钟完成第 1 章。

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-3 | 浏览器与微信行为一致性 | E2 已同源 | v5 规则/存档双端一致 | 全链路一致 + 自动回归 | 全链路一致 + 真机性能达标 | `tools/verify-wx-v5.js` 双端断言 | 4.1, 4.2, 4.3 |
| OKR-4 | 手感与目标感信号 | v4 随机、无局末结算 | 5 地点判定独立 + 局末评级可复现 | 熟练品级 ≥ 新手 +1.2 档、空网率 <15%、首日完成第 1 章 | 首 10 分钟脚本 ≥3 次新收录 | 自动脚本 + 人工试玩走查 | 4.2, 4.3 |

## Invariants

- **INV-1 — 主包上限:** `wx-game/` 主包 shall ≤ 1.5 MB。
- **INV-2 — 上传白名单:** 交付资源 shall 仅使用白名单格式，不得使用 WebP。
- **INV-4 — 玩法冻结:** v5 玩法基准 shall 为 `_bmad-output/game-design-v5/ux-flow-spec-v5.md` 的 §1–§3、§5、§7。
- **INV-5 — 存档兼容:** 平台门面 shall 以 `yangchongji_v5` 读写存档，首次启动一次性迁移 `yangchongji_v4_full_proto`，失败隔离并回退默认。

## Requirements

- **E04-REQ-01 — v5 规则与存档迁移:** WHEN 游戏启动，src/core shall 加载 `yangchongji_v5` 存档，IF 该键不存在且 v4 存档存在 THEN shall 一次性转换虫院与图鉴并写 v5 键，IF 迁移异常 THEN shall 隔离异常并回退默认状态。
- **E04-REQ-02 — 资源与体力:** WHEN 玩家开始一局采集，src/core shall 消耗 1 露珠瓶并强制 5 网 / 45 秒上限；IF 露珠瓶为 0 THEN UI shall 灰显开始按钮并告知下一格恢复时间。
- **E04-REQ-03 — 五套独立判定:** WHEN 玩家在桑田/溪边/老屋/竹丛/夜市采集，src/ui shall 按 `ux-flow-spec-v5.md` §3 各自模型判定精准/普通/失误，并按 `网具上限内的(随机基底 + 精准 +1 + 连击≥3 +1)` 计算品级。
- **E04-REQ-04 — 局末结算卡:** WHEN 5 网或 45 秒结束，UI shall 展示 S/A/B/C 评级、逐张收获翻卡、最高连击/精准率/新收录与目标进度，并提供「收进虫院」「再开一局」两个动作 (OKR-4)。
- **E04-REQ-05 — 手账目标条与 12 章主线:** WHEN 任意屏可见，UI shall 常驻显示当前章节名、进度与「下一步」直达按钮；S5 shall 承载 12 章剧情、目标与章节奖励数据。
- **E04-REQ-06 — 首次 10 分钟脚本:** WHEN 首次玩家按 `ux-flow-spec-v5.md` §7 操作，系统 shall 在第 3–4 分钟完成第 1 章并解锁溪边，全程无断点 (OKR-4)。
- **E04-REQ-07 (INV-1/INV-2) — 包体与白名单:** WHEN 构建 v5 工程，新增逻辑 shall 仅修改 JS，主包 ≤ 1.5 MB 且 0 WebP。
- **E04-REQ-08 (OKR-3) — 双端同源回归:** WHEN `src/core` 与 `src/ui` 在浏览器与无 DOM 微信环境加载，系统 shall 产生一致的存档、判定与结算结果。

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **4.1** | v5 规则与存档迁移，双端同源 | E04-REQ-01, E04-REQ-02, E04-REQ-07, E04-REQ-08 | INV-1, INV-2, INV-4, INV-5 | OKR-3 |
| **4.2** | 五套抓法 + S2 局末结算 | E04-REQ-03, E04-REQ-04 | INV-4 | OKR-3, OKR-4 |
| **4.3** | 手账目标条 + S0/S5 + 12 章 + 首次脚本 | E04-REQ-05, E04-REQ-06 | INV-4 | OKR-4 |

## Done when

- `tools/verify-wx-v5.js` 双端断言通过：存档键、v4 迁移、体力、5 地点判定、S2 评级、12 章数据齐全。
- 首 10 分钟脚本 0–4 分钟逐动作走通，第 1 章在第 3–4 分钟完成。
- 主包 ≤ 1.5 MB、0 WebP；E2 平台门面与 `assets/wx/**` 未改动。
- 独立两遍审查 clean（0 findings）。

## Boundaries

- Non-goal: 家具摆放、虫互动、配育（owner: E5）；虫会、委托、图鉴、每日虫事（owner: E6）；`wx.loadSubpackage` 与激励视频（owner: E3）。
- Must not change: `wx-game/src/platform/**`、`game.js`、`game.json`、`project.config.json`、`assets/wx/**`。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/initiative-wechat-minigame-launch.md` (Capabilities, Invariants)
- master plan — `_bmad-output/game-design-v5/master-design-plan.md` (§3 Gate G1, §4)
- experience — `_bmad-output/game-design-v5/ux-flow-spec-v5.md` (§1, §2 S0/S1/S2/S5, §3, §5, §7)

## Notes

- Decision: 2026-12-28 主策划裁决 Q2 宽松惩罚（只扣本局网次）、Q4 新键 `yangchongji_v5` + 一次性 v4 迁移、Q1 12 章 7–10 天节奏。
