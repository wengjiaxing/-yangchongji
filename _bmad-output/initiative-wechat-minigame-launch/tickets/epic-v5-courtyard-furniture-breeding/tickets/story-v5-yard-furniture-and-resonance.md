---
tracker_id: ""
id: 1
type: story
title: "虫院家具摆放、18 件功能与共鸣、虫状态互动与离线结算"
parent: "epic-v5-courtyard-furniture-breeding"
covers: ["E05-REQ-01", "E05-REQ-02", "E05-REQ-03", "E05-REQ-04"]
okrs: ["OKR-3", "OKR-4"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5"]
context:
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
  - "wx-game/src/core/rules.js"
  - "wx-game/src/core/state.js"
  - "wx-game/src/ui/game.js"
  - "wx-game/src/ui/sprites.js"
  - "assets/wx/subpackages/art-props/atlas-map.json"
after: ["4.2"]
assignee: ""
refined: true
hitl: false
risk: high
---

# 虫院家具摆放、18 件功能与共鸣、虫状态互动与离线结算

## Description

把 v4 的「露水提款机」改造成会回应的院子。实现 S4 的 3×3 摆放格与家具箱、18 件道具（f1–f9 + p1–p9）逐件功能与 9 组相邻共鸣、虫的饱食/心情/亲近三条状态与 4 种互动、按状态与家具计算的露水公式，以及离线「你不在时……」结算卡。激励视频「看视频双倍露水」只消费 E3 门面接口，本故事不改其 `isEnded === true` 与幂等契约。

## Requirements

- **E05-REQ-01 — S4 家具摆放:** WHEN the player opens S4, the yard shall render a 3×3 placement grid and a horizontally scrollable furniture box listing all 18 keys (`f1..f9`, `p1..p9`) with owned/unowned status and concrete unlock hints; tapping a furniture then a slot shall place/move/return it (1 item per slot), with drop shadow and adjacent-slot green preview.
- **E05-REQ-02 — 18 件功能与 9 组相邻共鸣:** WHEN furniture is placed, each key shall apply the exact bonus listed in `ux-flow-spec-v5.md` §4.1 (`f1` 蝶产露 +20%, `f2` 亲近 +25%, `f3` 水蜓产露 +20%, `f4` 心情衰减 -50%, `f5` 夜行产露 +20% + 夜晚 +1 网, `f6` 饱食衰减 -50%, `f7` 基础产露 +0.15, `f8` 心情恢复 +10/h, `f9` 收露铜钱 +10%, `p1` 蝶饱食衰减 -40%, `p2` 蝶心情 +10/h, `p3` 老屋窗口 +0.3s, `p4` 灯晕 +0.5s, `p5` 露水上限 +300, `p6` 夜稀有权重 +15%, `p7` 精准窗口 +8%, `p8` 露珠瓶上限 +1, `p9` 诱饵消耗 -1 至少 1). Adjacent pairs shall activate `蝶舞(f1+f2) / 清溪(f3+f4) / 守夜(f5+f6) / 山风(f7+f8) / 晒秋(f9+p5) / 花间(p1+p2) / 夜探(p3+p4) / 夜行(p6+p7) / 远足(p8+p9)`, stacked resonance capped at +60%, shown with a soft-glow dashed link and a「新共鸣：X」toast.
- **E05-REQ-03 — 虫状态与 4 种互动:** WHEN a bug is in `S.yard`, it shall hold `satiety / mood / closeness` (100/100/0 on arrival; -8/h, -5/h decay; below 20 halves dew output and shows「XX 有点饿了」); 喂食(2 露, 饱食+35 心情+5, 20s)、喷水(1 露, 心情+25, 20s)、轻抚(亲近+8 心情+6, 30s)、陪玩(亲近+15 饱食-5, 60s) shall show particles/hearts and update bars; closeness 100 shall unlock that species'「虫语」and write it to the codex.
- **E05-REQ-04 — 露水公式与离线结算:** WHEN dew accrues, `dewRate = Σ (1 + grade×0.5) × (分区对口 1.4 : 0.6) × (1 + 家具与共鸣 ≤1.6) × (0.6 + 0.4×饱食/100) × (0.7 + 0.3×心情/100)`; online every 10 s, offline `min(hours, 2 + 山风 2) × dewRate × 360 × 0.6`; returning after ≥5 min shall show the「你不在时……」card with dew and 1 random yard event; collecting dew offers 2:1 coin conversion and the「看视频双倍」button shall keep the E3 facade contract untouched (`isEnded === true` + one-time reward token).
- **INV-3 约束:** 激励视频未完播（`res.isEnded !== true`）时不得发奖，重复结算须幂等拦截；本故事只调用 `facade.ad.showRewarded`，不实现真实广告位。

## Invariants & Boundaries

- Binding invariants: `INV-1`, `INV-2`, `INV-3`, `INV-4`, `INV-5`。
- Must not change: `wx-game/src/platform/**`、`game.json` 分包声明、`assets/wx/subpackages/art-props/atlas-map.json` 与 E1 压缩产物。
- Non-goal (owner: E5 story 5.2): 图鉴详情与虫语文案写入、挑卵与配育。Non-goal (owner: E6): 主题虫会赛前喂食的数值入口可先复用本故事的互动，但赛制与委托由 E6 施工。Non-goal (owner: E3): 真实 `wx.loadSubpackage` 与广告位。
- Interface for E5 story 5.2: `S.furniture`、`S.placements`、`S.resonances`、`dewRateOf(S)` 与 `onBugClose(it)` 由本故事提供。

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E05-REQ-01 | 打开 S4 放置/移动/收起家具 | 3×3 格与 18 件列表可见，单格唯一，占用提示与未拥有解锁途径正确 | 浏览器脚本 + 截图 |
| E05-REQ-02 | 逐件放置 18 件家具并配对 9 组 | 每件加成生效，9 组共鸣可触发，叠乘 ≤+60%，软光连线与提示出现 | 状态断言 + 数值对照 §4.1 |
| E05-REQ-03 | 对同一只虫连续互动并推进时间 | 三条状态、冷却、粒子/心形反馈、亲近满解锁虫语均符合 §4.2/4.3 | 脚本 + 时间注入 |
| E05-REQ-04 | 在线累计与离线 8h 注入 | 露水按公式结算，山风延长离线至 4h，离线卡显示产出与小事件 | 脚本 + 状态注入 |
| INV-3 | 模拟广告未完播 / 重复结算 | 不发奖、不崩溃、第二次重复点击幂等 | 门面模拟断言 |
| INV-1/2 | 18 件道具绘制与主包统计 | 图集坐标 0 越界，主包 ≤1.5 MB，0 WebP | 坐标断言 + 字节统计 |

Verify: 扩展 `tools/verify-wx-shell.js`，覆盖 18 家具、9 共鸣、虫互动、露水/离线与广告幂等契约，0 page errors。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/tickets/epic-v5-courtyard-furniture-breeding/epic-v5-courtyard-furniture-breeding.md`
- ux contract — `_bmad-output/game-design-v5/ux-flow-spec-v5.md` (S3, S4, S10, §4)
- assets — `assets/wx/subpackages/art-props/atlas-map.json`

## Notes

- 18 件道具 key 必须严格对应 `atlas-map.json` 的 `f1..f9` 与 `p1..p9`，不新增图片。
- Canvas 2D 绘制沿用 E2 已修复的稳定命中 key 机制（滚动与动态精灵不失效）。
