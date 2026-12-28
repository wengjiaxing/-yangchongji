---
tracker_id: ""
id: 2
type: story
title: "v5 全链路双端回归、体积白名单断言与独立审查"
parent: "epic-v5-show-quests-and-loop"
covers: ["E06-REQ-05"]
okrs: ["OKR-1", "OKR-3", "OKR-4"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5"]
context:
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
  - "_bmad-output/initiative-wechat-minigame-launch/initiative-wechat-minigame-launch.md"
  - "tools/verify-wx-shell.js"
  - "wx-game/index.html"
after: ["6.1"]
assignee: ""
refined: true
hitl: false
risk: medium
---

# v5 全链路双端回归、体积白名单断言与独立审查

## Description

在 E4/E5/E6 玩法全部落地后，扩展 `tools/verify-wx-shell.js` 成为 v5 出口判据：覆盖 S0–S10 全部 10 屏与 4 类弹窗、首次 10 分钟脚本、无 `window`/`document` 的纯 `wx` 运行时烟测与跨帧触摸、主包 ≤1.5 MB 与 0 WebP、存档 `yangchongji_v5` 与 v4 迁移；随后执行独立 fresh reviewer 两遍 medium 审查，写结果回执并标记 `6.2 built`。本故事是 E3 真机提审的出口门禁。

## Requirements

- **E06-REQ-05 — v5 全链路回归与审查:** WHEN the story completes, `tools/verify-wx-shell.js` shall pass with 0 page errors across (a) browser Canvas interaction covering S0/S1/S2/S3/S4/S5/S6/S7/S8/S9/S10 and the four modal types, (b) no-DOM Node `wx` injection startup and cross-frame touch, (c) main package bytes ≤1.5 MB and whitelist extensions with 0 WebP, (d) `yangchongji_v5` save/reload and one-time v4 migration, (e) 36 species, 18 furniture keys, 9 resonances, 4 show themes, 5 commission templates, 12 chapters; an independent fresh reviewer shall complete two-pass medium review with 0 findings; a result file with `ticket: 2` and `status: built` shall exist so `tickets.py mark 6.2 built` succeeds.

## Invariants & Boundaries

- Binding invariants: `INV-1`, `INV-2`, `INV-3`, `INV-4`, `INV-5`。
- Must not change: `wx-game/src/platform/**`、`game.json` 分包声明、E1 压缩素材；不得删减 E2 已有的 33 项回归断言，只允许在其上扩展。
- Non-goal (owner: E3): 真机冷启动计时、微信开发者工具提审、真实 `wx.loadSubpackage` 与广告位 `adUnitId`。

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E06-REQ-05 / 浏览器全链路 | `node tools/verify-wx-shell.js` | S0–S10 与 4 类弹窗、首次 10 分钟脚本全部通过，0 page errors | 脚本断言 + 关键截图 |
| E06-REQ-05 / 无 DOM wx 烟测 | Node 注入 `wx`、删除 `window`/`document` | 首屏渲染与跨帧触摸命中通过，主画布长边 ≤1365 | 无 DOM 注入测试 |
| E06-REQ-05 / 包体白名单 | 主包文件统计 | ≤1.5 MB，全部白名单后缀，0 WebP | 字节与后缀断言 |
| E06-REQ-05 / 存档迁移 | 预置 v4 存档后启动 | 转换写入 `yangchongji_v5`，重载不丢 | 双端 reload 断言 |
| E06-REQ-05 / 数据完整性 | 规则常量对照 | 36 虫、18 家具、9 共鸣、4 赛题、5 委托模板、12 章齐备 | 脚本断言 |
| E06-REQ-05 / 审查 | 独立 fresh reviewer 两遍 medium 审查 | clean，0 findings；结果文件与 `mark 6.2 built` 成功 | Review 记录 + `tickets.py status` |

Verify: `node tools/verify-wx-shell.js` 全绿 + 独立两遍 medium 审查 clean + `tickets.py mark 6.2 built`。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/tickets/epic-v5-show-quests-and-loop/epic-v5-show-quests-and-loop.md`
- ux contract — `_bmad-output/game-design-v5/ux-flow-spec-v5.md` (§7, §8)
- baseline — `tools/verify-wx-shell.js` (E2 33 项断言)
- prior review — `_bmad-output/initiative-wechat-minigame-launch/tickets/epic-wx-project-shell/tickets/story-wx-shell-and-platform-facade-result.md`

## Notes

- 审查需覆盖 Canvas 稳定命中 key、滚动夹紧、布局越界、规则一致性与回归脚本是否空转（E2 曾出 3 findings，避免回归）。
- 本故事完成后应立即同步 GitHub 并通知用户：E3 只差 AppID 与 adUnitId 即可进入真机接入与提审。
