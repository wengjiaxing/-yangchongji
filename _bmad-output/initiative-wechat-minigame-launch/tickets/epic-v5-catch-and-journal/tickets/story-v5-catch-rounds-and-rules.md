---
tracker_id: ""
id: 1
type: story
title: "v6 世界内核、双指摇杆、虫 AI 与走位抓捕"
parent: "epic-v5-catch-and-journal"
covers: ["E04-REQ-01", "E04-REQ-02", "E04-REQ-03", "E04-REQ-04", "E04-REQ-08", "E04-REQ-10", "E04-REQ-11", "E04-REQ-12"]
okrs: ["OKR-3", "OKR-4"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5", "INV-6"]
context:
  - "_bmad-output/game-design-v6/world-and-controls-spec-v6.md"
  - "_bmad-output/game-design-v6/product-brief-v6.md"
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
  - "wx-game/src/core/rules.js"
  - "wx-game/src/core/state.js"
  - "wx-game/src/ui/game.js"
  - "wx-game/src/ui/canvas.js"
  - "assets/wx/main/world-collision.json"
  - "assets/wx/main/avatar-atlas-map.json"
  - "INSECTS.md"
after: ["2.1", "7.1"]
assignee: ""
refined: true
hitl: false
risk: high
---

# v6 世界内核、双指摇杆、虫 AI 与走位抓捕

## Description

替换 v4「随机掉虫」与 v5「固定面板点选」的采集内核。在保留 E2 平台门面、Canvas 2D 渲染器与 36 虫图集的前提下，新增实时游戏循环、2400×1800 连续世界摄像机、碰撞分离、双指摇杆与动作键、玩家行走帧动画、场上虫 AI 状态机，以及五套「走位接近 + 时机出手」判定；同时重写 `src/core/rules.js` 与 `src/core/state.js` 实现可解的发现条件、露珠瓶体力、S2 局末结算卡与 `yangchongji_v5` 存档迁移。夜市 `market` 本故事只保留地图摊位入口，挑卵逻辑由 E5 故事 5.2 填入。

## Requirements

- **E04-REQ-01 — v5 规则内核与图鉴发现条件:** WHEN `src/core/rules.js` generates the spawn pool, the 36 species shall use `weather × spot × bait` as discoverable conditions (weight ×4 when matched, 0 otherwise, removing v4's 25% unconditional bypass); the 6 regional variants (id 31–36) shall be excluded from the spawn pool and reserved for breeding (owner: E5). 36 虫命名与 `INSECTS.md` 保持一致。
- **E04-REQ-02 — 五套走位时机判定:** WHEN a catch round runs, `field/stream/oldhouse/bamboo` shall implement their own world-space timing models per `world-and-controls-spec-v6.md` §4 — 桑田叶影预判（有效距离 100 px，≤24 px 且窗口内完美 / ≤48 px 普通）、溪边灯晕收缩抢连击（110 px，最佳环 R=24–40 完美 / R≤70 普通）、老屋声纹翻石（70 px，1.8 s 周期峰值 0.4 s，翻错 2 次虫逃扣网）、竹丛摇枝跑动接落（90 px，落点 ±28 px 完美 / ±50 px 普通）；超距出手仅提示「再靠近些」不扣网次；统一 `grade = clamp(round(rollGrade(net.cap) + skillBonus + comboBonus), 0, net.cap)`、`skillBonus` 完美 +1.2 / 普通 +0.3、5 网 / 45 秒；`market` 槽位留给 E5。
- **E04-REQ-03 — 露珠瓶体力:** WHEN a round starts, the state shall consume 1 dew bottle (initial 5, cap 8, +1 per 12 min, +2 on completing all daily tasks, +1 cap with 草帽 p8); if 0, the start button shall be disabled with recovery countdown and a「去虫院收露水」shortcut. 体力按真实时间恢复，切后台/离线同样计入。
- **E04-REQ-04 — 局末结算卡 S2:** WHEN 5 nets or 45 s are exhausted (or player taps「收网结算」), the game shall present an S/A/B/C rating card with per-bug reveal, best combo, accuracy, new-discovery count, chapter progress delta, and two actions「收进虫院」「再开一局」；S = 抓满 5 且连击 ≥3 且含 ≥1 新收录，A = 抓 ≥4 或连击 ≥3，B = ≥2 只，C = 其余；S 级额外铜钱 +20、声望 +1。0 收获时给失误原因提示而非惩罚。
- **E04-REQ-08 (INV-5) — v5 存档与 v4 迁移:** WHEN `src/core/state.js` loads, it shall read `yangchongji_v5`; if absent and `yangchongji_v4_full_proto` exists, it shall perform a one-time conversion of `yard` bugs and discovered codex entries into v5 format (补齐饱食/心情/亲近初值、章节进度 0、露珠瓶 5), then write only `yangchongji_v5`. 存档损坏时回退默认并提示，不清空用户目录。
- **E04-REQ-10 (OKR-4) — 连续世界、摄像机与通路解锁:** WHEN S1-W renders, the 2400×1800 world shall use a camera clamped to `camX ∈ [0,1970]`, `camY ∈ [0,1090]` with smooth follow; player collision shall separate against `world-collision.json` and slide along walls; chapter unlocks shall lower the north bridge (chapter 1), open the oldhouse gate (chapter 3), repair the bamboo stairs (chapter 5), and open the night market stall (chapter 2), with locked paths showing a wooden sign instead of a location button.
- **E04-REQ-11 (v6) — 双指摇杆与玩家实体:** WHEN touch input arrives, `wx.onTouchStart/Move/End/Cancel` shall track stick and action button independently by `identifier` so one finger walks while the other acts; movement speed shall be 150 px/s (90 px/s during action recovery), 4-direction ×3-frame walk animation from `avatar-atlas.png`, and one action shall resolve per `act` phase with no double-tap net loss.
- **E04-REQ-12 (v6) — 虫 AI 与场上刷虫:** WHEN a round starts, 8–12 bug entities shall spawn in the corresponding world zones with at least 1 matching `weather × spot × bait` and render from the 36-species atlas at world coordinates; each bug shall run `wander → alert (110 px, rare 140 px) → flee (0.8–1.4 s, 95 px/s) → cooldown (1.5 s) → wander`, remain re-catchable after cooldown, and respawn after capture; 2 consecutive sub-A rounds shall shrink the alert radius to 80 px.

## Invariants & Boundaries

- Binding invariants: `INV-1` (主包 ≤1.5 MB), `INV-2` (0 WebP), `INV-4` (v6 采集规格为基准), `INV-5` (v5 存档键 + v4 迁移), `INV-6` (失误只扣网次、7–10 天节奏、放生积德)。
- Must not change: `wx-game/game.js`、`game.json`、`project.config.json`、`src/platform/**`、E1 压缩素材与 `assets/wx/subpackages/**`。
- Non-goal (owner: E5): 18 件家具功能与共鸣、虫互动与露水/离线公式、图鉴详情与挑卵配育。Non-goal (owner: E6): 主题虫会与常驻委托。Non-goal (owner: E4 story 4.2): 12 章手账与每日虫事历。
- Interface for downstream: `S` 增加 `bottles/bottleAt/chapter/daily/stats/furniture/placements` 与 `world/player/bugs` 运行时状态；事件 `onBugCaught(bug, meta)`、`onRelease(bug)`、`onChapterCheck(key, delta)`、`onDewChanged()` 由本故事定义并挂在 `YCJ_App` 上，供 E5/E6 订阅。

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-01 | 指定天气+地点+诱饵 | 匹配种权重 ×4、不匹配种权重 0；31–36 不出现在抓捕池 | 单测 / 规则脚本断言 |
| E04-REQ-02 / V6-02 | 玩家距虫 200 px 按动作键 | 提示「再靠近些」，网次与铜钱不变 | Canvas 自动双指脚本 |
| E04-REQ-02 / V6-03 | 桑田叶影窗口内距落点 ≤24 px 出手 | 完美命中，`skillBonus +1.2`，品级提升 | Canvas 自动双指脚本 |
| E04-REQ-03 | 连续开局 5 次 + 时间推进 | 开局扣 1 瓶、0 瓶主按钮禁用并显示恢复时间，12 分钟回 1 | 脚本断言 + 时间注入 |
| E04-REQ-04 | 5 网用完 / 主动收网 | 出现 S2 结算卡，评级、逐张翻卡、新收录计数、两按钮正确；S 级铜钱 +20 声望 +1 | 浏览器脚本 + 截图 |
| E04-REQ-08 | 预置 `yangchongji_v4_full_proto` 后启动 | 一次性转换虫院与图鉴写入 `yangchongji_v5`，无双份活跃存档 | 无 DOM wx 烟测 + 浏览器 reload 断言 |
| E04-REQ-10 / V6-05 | 未解锁溪边时向木桥移动；完成第 1 章后再走 | 碰撞阻挡并提示「完成第 1 章」；解锁后木桥放下可通行 | 状态注入 + 移动脚本 |
| E04-REQ-10 / V6-06 | 玩家走到世界角落 | `camX ∈ [0,1970]`、`camY ∈ [0,1090]`，无黑边 | 摄像机断言 |
| E04-REQ-11 / V6-01 | 双指：摇杆 `stickId` 按住向左 + 动作键 `actionId` 抬起 | 玩家移动中完成一次出手，两指互不干扰 | 浏览器 touch 模拟 + 无 DOM wx 烟测 |
| E04-REQ-12 / V6-04 | 玩家进入虫 110 px 感知圈 | 虫状态转 `alert→flee` 并远离玩家；1.5 s 冷却后恢复可抓 | 状态断言 |
| INV-1/2 | 主包文件统计 | ≤ 1.5 MB，0 WebP | 字节与后缀白名单断言 |
| INV-6 | 空网操作 | 只扣本局网次，铜钱与诱饵不变 | 脚本断言 |

Verify: 扩展 `tools/verify-wx-shell.js` / 新增 `tools/verify-wx-v6.js`，覆盖双指走位、距离与时机、虫 AI、摄像机碰撞、体力、结算卡、v4 迁移与白名单断言；同时在无 `window`/`document` 的纯 `wx` 环境完成启动与跨帧触摸烟测；G1 另需人工试玩确认手感。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/tickets/epic-v5-catch-and-journal/epic-v5-catch-and-journal.md`
- ux contract — `_bmad-output/game-design-v6/world-and-controls-spec-v6.md` (S1-W、§1–§5、V6-01..08)
- product — `_bmad-output/game-design-v6/product-brief-v6.md` (D1–D4) + `_bmad-output/game-design-v5/product-brief-v5.md` (Q1–Q4)

## Notes

- 用户拍板 Q2：失误只扣本局网次，严禁扣铜钱或诱饵；超距出手连网次也不扣。
- 用户拍板 Q4：新键 `yangchongji_v5`，一次性读取 v4 转换，不保留双份活跃存档。
- 用户拍板 D1–D4：虚拟摇杆＋动作键、俯视连续大地图、走位接近＋时机出手、只采集移动＋补角色与场景。
- 夜市挑卵在 E5 故事 5.2 完成前，地图上夜市摊位显示「夜市筹备中」占位，不得回退到 v4 的 30 铜钱随机换虫。
