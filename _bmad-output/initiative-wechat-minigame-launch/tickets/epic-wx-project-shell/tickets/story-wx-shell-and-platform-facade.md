---
tracker_id: ""
id: 1
type: story
title: "搭建微信小游戏工程骨架、平台门面与 Canvas 2D 运行时"
parent: "epic-wx-project-shell"
covers: ["E02-REQ-01", "E02-REQ-02", "E02-REQ-03", "E02-REQ-04", "E02-REQ-05", "E02-REQ-06", "E02-REQ-07", "E02-REQ-08"]
okrs: ["OKR-1", "OKR-2", "OKR-3"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5"]
context:
  - "_bmad-output/solution-design-wechat-minigame/solution-design-wechat-minigame.md"
  - "docs/decisions/adr-001-wx-canvas-runtime.md"
  - "assets/wx/main/manifest.json"
  - "assets/wx/game.subpackages.draft.json"
  - "assets/wx/subpackages/art-bugs/atlas-map.json"
  - "assets/wx/subpackages/art-props/atlas-map.json"
  - "prototype-full.html"
after: ["1.1"]
assignee: ""
refined: true
hitl: false
risk: high
---

# 搭建微信小游戏工程骨架、平台门面与 Canvas 2D 运行时

## Description

把已验证的 v4 原型迁移为可导入微信开发者工具的原生小游戏工程。依据 ADR-001，微信小游戏无 BOM/DOM，因此界面层从 DOM/CSS 改造为 Canvas 2D 渲染器；玩法规则与存档结构冻结抽出为 `src/core`，通过平台门面在微信与浏览器双端运行。

## Requirements

- **E02-REQ-01 — 微信工程三件套:** WHEN the project is imported into WeChat DevTools, the project shall provide `game.js`, `game.json`, and `project.config.json`, with `game.json` declaring `subpackages` from `assets/wx/game.subpackages.draft.json` and total main-package bytes ≤ 1.5 MB.
- **E02-REQ-02 (INV-5) — 平台门面与存档兼容:** WHEN `src/platform` reads or writes the save, the facade shall map to `wx.getStorageSync` / `wx.setStorageSync` on WeChat and `localStorage` in browser, using key `yangchongji_v4_full_proto` and the unchanged v4 JSON structure.
- **E02-REQ-03 (ADR-001) — Canvas 2D 渲染:** WHEN running inside WeChat Mini Game (no `document` / `window`), the shell shall render HUD, tutorial, 5 catch modes, yard, show, quest, codex, modal and toast on a single Canvas 2D surface, with physical canvas dimensions capped at 1365 on the long edge and touch coordinates mapped to logical 430×860 space.
- **E02-REQ-04 — 双端同源与回退:** WHEN the same UMD modules are loaded by `game.js` and by `index.html`, the browser fallback shall use `localStorage` and a simulated rewarded-ad Promise, so both ends share one core and one UI implementation.
- **E02-REQ-05 — 图集裁切与占位:** WHEN bug or prop sprites are drawn, the renderer shall crop from `bugs-atlas.png` / `props-atlas.png` using coordinates in `atlas-map.json`, and shall show a non-blocking placeholder while an art subpackage is not yet loaded.
- **E02-REQ-06 (INV-4) — 玩法冻结:** WHEN gameplay runs on either end, the 36 species, 5 spots × 5 catch methods, yard zones/feeding/breeding, show scoring, quests and codex shall preserve `prototype-full.html` rules without change.
- **E02-REQ-07 (OKR-2) — 首屏可达:** WHEN the player dismisses the tutorial, the catch screen shall be interactive and able to complete a full catch (net selection, bait consumption, arena tap, catch result modal, keep/release/sell).
- **E02-REQ-08 (OKR-3) — 双端回归:** WHEN the regression script runs, save key, catch, yard, show and quest behavior shall match `prototype-full.html`, and all package files shall use only whitelist extensions with zero WebP.

## Invariants & Boundaries

- Binding invariants: `INV-1` (主包上限), `INV-2` (上传白名单), `INV-4` (玩法冻结), `INV-5` (存档兼容)
- Must not change: 36 虫种数据与玩法规则；`assets/v4` 原始素材与 E1 压缩产物；`prototype-full.html` 浏览器回归基准。
- Non-goal (owner: `epic-wx-runtime-launch`): 不接入 `wx.loadSubpackage` 调用与激励视频广告位，不提审。本故事仅提供平台门面的接口与占位实现。

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E02-REQ-01 | `wx-game/` 工程目录 | 三件套齐备，`game.json` 含 `art-bugs`/`art-props` 分包，主包 ≤ 1.5 MB | 文件检查 + 字节统计 |
| E02-REQ-02 | 读写存档 | 键 `yangchongji_v4_full_proto`，JSON 字段与 v4 一致 | 双端脚本断言 |
| E02-REQ-03 | 无 `document`/`window` 模拟环境 | 首屏与各页在 Canvas 2D 渲染，逻辑 430×860，物理长边 ≤ 1365 | 无 DOM 注入测试 + 尺寸断言 |
| E02-REQ-04 | `game.js` 与 `index.html` | 共用 `src/core`、`src/platform`、`src/ui` UMD 模块 | 源码路径核对 |
| E02-REQ-05 | 图集绘制 | 按 `atlas-map.json` 坐标裁切，未加载分包时显示占位 | 浏览器渲染与坐标断言 |
| E02-REQ-06 | 抓虫/虫院/虫会/委托/虫谱 | 与 `prototype-full.html` 规则逐项一致 | 同源 core 与规则对照 |
| E02-REQ-07 | 关闭引导后点击开始 | 消耗 1 诱饵、5 网，可抓到虫并弹出结果卡 | 浏览器自动交互脚本 |
| E02-REQ-08 | 双端回归脚本 | 存档/抓捕/虫院/虫会/委托一致，0 个 WebP | 脚本断言 + 后缀白名单 |
| OKR-1 | 主包字节统计 | ≤ 1.5 MB | 清单求和 |
| OKR-2 | 启动路径 | 首屏不等待美术分包即可渲染 | 代码路径与加载态检查 |
| OKR-3 | 双端行为 | 全链路一致 | 回归脚本 |

Verify: 运行 `tools/verify-wx-shell.js`（浏览器 canvas 回归）+ 主包字节与后缀白名单断言，确认 8 条 REQ 与 INV-1/2/4/5 全部通过。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/tickets/epic-wx-project-shell/epic-wx-project-shell.md` (Requirements, OKRs, Invariants)
- architecture — `_bmad-output/solution-design-wechat-minigame/solution-design-wechat-minigame.md`
- correction — `docs/decisions/adr-001-wx-canvas-runtime.md`
- source — `prototype-full.html`

## Notes

- ADR-001 修正了原架构的两处平台事实错误：小游戏无 DOM/BOM；`wx.preDownloadSubpackage` 不支持普通分包。E3 将用 `wx.loadSubpackage` 接入美术分包。
- `adUnitId` 与 `AppID` 仍为 E3 阶段的用户提供项，本故事不阻塞。
