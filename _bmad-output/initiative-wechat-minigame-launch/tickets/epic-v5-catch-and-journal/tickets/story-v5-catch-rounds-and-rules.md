---
tracker_id: ""
id: 1
type: story
title: "v5 规则内核、五套采集判定、露珠瓶与局末结算"
parent: "epic-v5-catch-and-journal"
covers: ["E04-REQ-01", "E04-REQ-02", "E04-REQ-03", "E04-REQ-04", "E04-REQ-08"]
okrs: ["OKR-3", "OKR-4"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5", "INV-6"]
context:
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
  - "_bmad-output/game-design-v5/product-brief-v5.md"
  - "wx-game/src/core/rules.js"
  - "wx-game/src/core/state.js"
  - "wx-game/src/ui/game.js"
  - "INSECTS.md"
after: ["2.1"]
assignee: ""
refined: true
hitl: false
risk: high
---

# v5 规则内核、五套采集判定、露珠瓶与局末结算

## Description

替换 v4「随机掉虫」的采集内核。在保留 E2 平台门面、Canvas 渲染器与 36 虫图集的前提下，重写 `src/core/rules.js` 与 `src/core/state.js`，实现可解的图鉴发现条件、五地点独立操作判定、品级手感公式、露珠瓶体力、S2 局末结算卡，以及 `yangchongji_v5` 存档与 v4 一次性迁移。夜市 `market` 本故事只保留入口，挑卵逻辑由 E5 故事 5.2 填入。

## Requirements

- **E04-REQ-01 — v5 规则内核与图鉴发现条件:** WHEN `src/core/rules.js` generates the spawn pool, the 36 species shall use `weather × spot × bait` as discoverable conditions (weight ×4 when matched, 0 otherwise, removing v4's 25% unconditional bypass); the 6 regional variants (id 31–36) shall be excluded from the spawn pool and reserved for breeding (owner: E5). 36 虫命名与 `INSECTS.md` 保持一致。
- **E04-REQ-02 — 五套独立采集判定:** WHEN a catch round runs, `field/stream/oldhouse/bamboo` shall implement their own input models per `ux-flow-spec-v5.md` §3 — 桑田叶影预判（≤14px 完美 / ≤28px 普通）、溪边灯晕收缩抢连击（连击 3 触发群聚）、老屋声纹翻石（翻错 2 次虫逃扣网）、竹丛摇枝接落（框中心 ±18px 完美，接满 5 只满接保底）；统一 `grade = clamp(round(rollGrade(net.cap) + skillBonus + comboBonus), 0, net.cap)`、5 网 / 45 秒；`market` 槽位留给 E5。
- **E04-REQ-03 — 露珠瓶体力:** WHEN a round starts, the state shall consume 1 dew bottle (initial 5, cap 8, +1 per 12 min, +2 on completing all daily tasks, +1 cap with 草帽 p8); if 0, the start button shall be disabled with recovery countdown and a「去虫院收露水」shortcut. 体力按真实时间恢复，切后台/离线同样计入。
- **E04-REQ-04 — 局末结算卡 S2:** WHEN 5 nets or 45 s are exhausted (or player taps「收网结算」), the game shall present an S/A/B/C rating card with per-bug reveal, best combo, accuracy, new-discovery count, chapter progress delta, and two actions「收进虫院」「再开一局」；S = 抓满 5 且连击 ≥3 且含 ≥1 新收录，A = 抓 ≥4 或连击 ≥3，B = ≥2 只，C = 其余；S 级额外铜钱 +20、声望 +1。0 收获时给具体提示而非惩罚。
- **E04-REQ-08 (INV-5) — v5 存档与 v4 迁移:** WHEN `src/core/state.js` loads, it shall read `yangchongji_v5`; if absent and `yangchongji_v4_full_proto` exists, it shall perform a one-time conversion of `yard` bugs and discovered codex entries into v5 format (补齐饱食/心情/亲近初值、章节进度 0、露珠瓶 5), then write only `yangchongji_v5`. 存档损坏时回退默认并提示，不清空用户目录。

## Invariants & Boundaries

- Binding invariants: `INV-1` (主包 ≤1.5 MB), `INV-2` (0 WebP), `INV-4` (v5 规格为基准), `INV-5` (v5 存档键 + v4 迁移), `INV-6` (失误只扣网次、7–10 天节奏、放生积德)。
- Must not change: `wx-game/game.js`、`game.json`、`project.config.json`、`src/platform/**`、E1 压缩素材、`assets/wx/**`。
- Non-goal (owner: E5): 18 件家具功能与共鸣、虫互动与露水/离线公式、图鉴详情与挑卵配育。Non-goal (owner: E6): 主题虫会与常驻委托。Non-goal (owner: E4 story 4.2): 12 章手账与每日虫事历。
- Interface for downstream: `S` 增加 `bottles/bottleAt/chapter/daily/stats/furniture/placements`；事件 `onBugCaught(bug, meta)`、`onRelease(bug)`、`onChapterCheck(key, delta)`、`onDewChanged()` 由本故事定义并挂在 `YCJ_App` 上，供 E5/E6 订阅。

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-01 | 指定天气+地点+诱饵 | 匹配种权重 ×4、不匹配种权重 0；31–36 不出现在抓捕池 | 单测 / 规则脚本断言 |
| E04-REQ-02 | 四地点分别按精准/普通/失误操作 | 叶影预判、灯晕连击、声纹翻石、摇枝接落各自命中与失误行为符合 §3；品级受精准与连击影响 | 浏览器 Canvas 自动交互脚本 |
| E04-REQ-02 | 连续 2 局低于 A | 下一局精准窗口扩大 15%，不直接送虫 | 脚本断言 |
| E04-REQ-03 | 连续开局 5 次 + 时间推进 | 开局扣 1 瓶、0 瓶主按钮禁用并显示恢复时间，12 分钟回 1 | 脚本断言 + 时间注入 |
| E04-REQ-04 | 5 网用完 / 主动收网 | 出现 S2 结算卡，评级、逐张翻卡、新收录计数、两按钮正确；S 级铜钱 +20 声望 +1 | 浏览器脚本 + 截图 |
| E04-REQ-08 | 预置 `yangchongji_v4_full_proto` 后启动 | 一次性转换虫院与图鉴写入 `yangchongji_v5`，无双份活跃存档 | 无 DOM wx 烟测 + 浏览器 reload 断言 |
| INV-1/2 | 主包文件统计 | ≤ 1.5 MB，0 WebP | 字节与后缀白名单断言 |
| INV-6 | 空网操作 | 只扣本局网次，铜钱与诱饵不变 | 脚本断言 |

Verify: 扩展 `tools/verify-wx-shell.js`，覆盖五套判定、体力、结算卡、v4 迁移与白名单断言；同时在无 `window`/`document` 的纯 `wx` 环境完成启动与跨帧触摸烟测。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/tickets/epic-v5-catch-and-journal/epic-v5-catch-and-journal.md`
- ux contract — `_bmad-output/game-design-v5/ux-flow-spec-v5.md` (S1, S2, §3, §7)
- product — `_bmad-output/game-design-v5/product-brief-v5.md` (Q1–Q4)

## Notes

- 用户拍板 Q2：失误只扣本局网次，严禁扣铜钱或诱饵。
- 用户拍板 Q4：新键 `yangchongji_v5`，一次性读取 v4 转换，不保留双份活跃存档。
- 夜市挑卵在 E5 故事 5.2 完成前，S1 的 `market` 页签显示「夜市筹备中」占位，不得回退到 v4 的 30 铜钱随机换虫。
