---
tracker_id: ""
type: epic
title: "v5 虫会委托图鉴与回访"
parent: "initiative-wechat-minigame-launch"
covers: ["CAP-6"]
okrs: ["OKR-3", "OKR-4"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5"]
sources:
  - "_bmad-output/game-design-v5/master-design-plan.md"
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
companions: []
after: ["epic-v5-yard-economy"]
refined: true
risk: medium
---

# v5 虫会委托图鉴与回访

## Description

补齐中长线目标与回访钩子：主题虫会提供展示与策略场，虫事板委托持续给具体小事，图鉴线索可解，每日虫事历与章节结算把一整个夏天串到夏末虫事展。

## Outcome

玩家从第 1 章一路玩到第 12 章总结页，每天有明确目标、每周有主题比赛、虫谱能靠线索主动规划，关掉游戏后仍有回来的理由。

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-3 | 双端行为一致性 | E5 同源 | 虫会/委托/图鉴/每日双端一致 | 全链路自动回归 | 真机性能达标 | `tools/verify-wx-v5.js` | 6.1, 6.2 |
| OKR-4 | 长线目标信号 | v4 3 条委托即空 | 12 章与 36 图鉴数据齐备 | 首日完成第 1 章、第 7 天仍有未完成目标 | D1 回访 ≥35% | 脚本断言 + 人工试玩 | 6.1, 6.2 |

## Invariants

- **INV-1 — 主包上限:** 主包 shall ≤ 1.5 MB。
- **INV-2 — 上传白名单:** 不得新增 WebP 或白名单外素材。
- **INV-4 — 玩法冻结:** 虫会/委托/图鉴/每日规格 shall 与 `ux-flow-spec-v5.md` §2 S6/S7/S8、§6、§5 一致。
- **INV-5 — 存档兼容:** 虫会段位、委托、每日印章与图鉴记录 shall 写入 `yangchongji_v5`。

## Requirements

- **E06-REQ-01 — 主题虫会:** WHEN 玩家参评，S6 shall 展示赛题、评分权重与对手三只虫公开信息，按同公式逐项亮分并三局两胜；IF 同周已领奖 THEN shall 转为练习赛不发奖。
- **E06-REQ-02 — 虫事板委托:** WHEN 委托板可见，S7 shall 常驻 3 单且覆盖 5 类模板；IF 超时 THEN shall 自动替换为新单且不惩罚；WHEN 玩家花 20 铜钱 THEN shall 主动换一单。
- **E06-REQ-03 — 图鉴线索可解:** WHEN 玩家查看未发现虫，S8 shall 显示「天气 × 地点 × 诱饵」线索并提供一键设好出发条件；WHEN 条件满足 THEN 该种出现权重 shall ×4（取消 v4 的 25% 无视条件放行）。
- **E06-REQ-04 — 每日虫事历:** WHEN 3 件每日虫事全完成，S5 shall 盖 1 枚印章并给露珠瓶 +2；IF 连续 3/7 天 THEN shall 给额外奖励。
- **E06-REQ-05 — 章节结算与夏末虫事展:** WHEN 章节目标全满，系统 shall 弹章节结算卡并解锁下一章；WHEN 第 12 章完成 THEN shall 展示「夏末虫事展」总结页并转自由经营。
- **E06-REQ-06 (OKR-4) — 长线目标:** WHEN 第 7 日登录，系统 shall 仍提供未完成的章节/图鉴/周赛目标与每日虫事。
- **E06-REQ-07 (OKR-3) — 双端同源回归:** WHEN 虫会、委托、图鉴与每日虫事在浏览器与无 DOM 微信环境运行，系统 shall 产生一致的评分与进度结果。

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **6.1** | 主题虫会与虫事板委托 | E06-REQ-01, E06-REQ-02, E06-REQ-07 | INV-4, INV-5 | OKR-3, OKR-4 |
| **6.2** | 线索图鉴、每日虫事历与夏末总结页 | E06-REQ-03, E06-REQ-04, E06-REQ-05, E06-REQ-06 | INV-1, INV-2, INV-4, INV-5 | OKR-3, OKR-4 |

## Done when

- 可从第 1 章连续玩到第 12 章「夏末虫事展」结算页，12 章 / 36 图鉴 / 6 变异 / 5 类委托 / 4 主题虫会数据齐备。
- 主题赛对手公开、逐项亮分、同周防刷；委托常驻 3 单不中断；图鉴线索一键设条件且权重 ×4。
- 每日印章与连续奖励、章节结算卡、夏末总结页断言通过。
- 主包 ≤ 1.5 MB、0 WebP；独立两遍审查 clean。

## Boundaries

- Non-goal: 微信分包加载、激励视频、真机与提审（owner: E3）；社交/PVP/云同步为 initiative 非目标。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/initiative-wechat-minigame-launch.md`
- master plan — `_bmad-output/game-design-v5/master-design-plan.md` (§3 Gate G3)
- experience — `_bmad-output/game-design-v5/ux-flow-spec-v5.md` (§2 S5/S6/S7/S8, §5, §6)

## Notes

- Decision: 2026-12-28 主策划裁决 Q1 12 章 7–10 天自然推进、Q3 放生积德接入每日与章节。
