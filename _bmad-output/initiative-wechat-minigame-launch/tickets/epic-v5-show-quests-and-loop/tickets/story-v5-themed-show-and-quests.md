---
tracker_id: ""
id: 1
type: story
title: "主题虫会、虫事板委托与每日每周回访闭环"
parent: "epic-v5-show-quests-and-loop"
covers: ["E06-REQ-01", "E06-REQ-02", "E06-REQ-03", "E06-REQ-04"]
okrs: ["OKR-3", "OKR-4"]
invariants: ["INV-4", "INV-5", "INV-6"]
context:
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
  - "_bmad-output/game-design-v5/product-brief-v5.md"
  - "wx-game/src/core/rules.js"
  - "wx-game/src/core/state.js"
  - "wx-game/src/ui/game.js"
after: ["5.2"]
assignee: ""
refined: true
hitl: false
risk: high
---

# 主题虫会、虫事板委托与每日每周回访闭环

## Description

把 v4「对手分写死、委托做完即空」改造成可持续目标闭环：每周换赛题、公开对手三只虫、赛前选虫与喂食、逐项亮分与段位；常驻 3 单虫事板 5 类模板与超时自动替换；打通每日虫事、章节、声望与天气主动规划。按用户拍板 Q1（7–10 天自然推进）与 Q3（放生积德接入）设计门槛。

## Requirements

- **E06-REQ-01 — S6 主题虫会:** WHEN the player opens S6, it shall show the weekly theme (`雨夜的翅 / 桑田三色 / 守夜人 / 溪畔微光`), score weights (`品级40% / 赛题相性30% / 亲近20% / 天气10%`), and 3 named opponent bugs with public name/grade/category (generated from the 36 species by theme and rank, never a hardcoded score formula); the player shall select 3 bugs into `初展/中展/压轴` and may feed them before entering; three rounds shall reveal 4 score items per bug, two of three wins; losing shall give a concrete suggestion (`差 X 分，下场可换 XX`); only the first win per week grants coin/rep/rank (repeat entries are practice matches with no reward).
- **E06-REQ-02 — S7 街坊委托虫事板:** WHEN the quest board renders, 3 active commissions shall be shown with commissioner icon, one-line request, progress `x/y`, coin/rep reward, remaining time, and「交付」/「去完成」/「换一单（20 铜钱）」; 5 templates shall cover ① 指定虫种/类别 N 只 ② 指定品级参评 ③ 交付露水 N ④ 孵化/配育成功 ⑤ 放生 N 只积德; 1–3 day timeouts shall auto-replace without penalty; completing 3 commissions shall raise the commission tier (better rewards, slightly higher thresholds).
- **E06-REQ-03 — 每周赛题与天气主动规划:** WHEN a new week starts, the show theme shall rotate through the 4 themes; weather shall naturally shift every 90 s and the player shall get 1 free daily「等一场雨」from the weather hint card to make codex clues plannable.
- **E06-REQ-04 — 回访闭环:** WHEN daily tasks, weekly show, commissions, and offline settlement are evaluated, they shall share `onChapterCheck` / `onQuestProgress` / `onRelease` so daily task ③ (1 quest delivery or 1 release), chapter goals, and reputation advance consistently; returning after ≥5 min shall show the offline card and a weekly-show reminder if unplayed; day 7 shall still have unfinished chapter/codex/weekly goals.

## Invariants & Boundaries

- Binding invariants: `INV-4` (v5 规格), `INV-5` (`yangchongji_v5`), `INV-6` (7–10 天节奏、放生积德、无 PVP/内购/云同步)。
- Must not change: `wx-game/src/platform/**`、`game.json` 分包声明、E1 图集、E4/E5 已验收的采集与虫院规则。
- Non-goal (owner: E3): `wx.loadSubpackage` 与激励视频真实广告位；Non-goal (owner: E6 story 6.2): 全链路回归与审查。
- Touch point: `wx-game/src/core/rules.js`、`state.js`、`src/ui/game.js`、`tools/verify-wx-shell.js`。

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E06-REQ-01 | 打开 S6 并参评 | 赛题/权重/3 只公开对手可见，3 回合逐项亮分，三局两胜，输了有具体换虫建议 | 浏览器脚本 + 截图 |
| E06-REQ-01 | 同周第二次参评 | 练习赛不发奖，防止刷分 | 状态断言 |
| E06-REQ-02 | 刷新/交付/超时委托 | 常驻 3 单、5 类模板可触发、交付给奖、超时自动换新不惩罚、3 单后提升等级 | 日期注入 + 脚本断言 |
| E06-REQ-03 | 推进周次 / 点「等一场雨」 | 4 主题轮换；每日 1 次免费改天气，第二次禁用 | 日期注入 + 脚本断言 |
| E06-REQ-04 | 放生 / 交委托 / 离线回归 | 每日虫事③、章节目标、声望同步推进；离线卡与周赛提醒出现 | 事件断言 + 截图 |
| INV-6 | 第 7 天状态 | 仍有未完成的章节/图鉴/周赛目标，无「12 章一天速通」 | 状态断言 |

Verify: 扩展 `tools/verify-wx-shell.js` 验证虫会、委托、周轮换与回访联动，0 page errors。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/tickets/epic-v5-show-quests-and-loop/epic-v5-show-quests-and-loop.md`
- ux contract — `_bmad-output/game-design-v5/ux-flow-spec-v5.md` (S6, S7, §6)
- product — `_bmad-output/game-design-v5/product-brief-v5.md` (支柱 4, Q1/Q3)

## Notes

- 虫会对手必须由具名虫与同公式计算得出，严禁恢复 v4 的 `25 + showWin*12` 硬编码。
- 委托超时只替换不扣罚，延续用户拍板 Q2 的宽松惩罚原则。
