---
tracker_id: ""
type: epic
title: "素材压缩与分包切分"
parent: "initiative-wechat-minigame-launch"
covers: ["CAP-1"]
okrs: ["OKR-1"]
invariants: ["INV-1", "INV-2"]
sources:
  - "_bmad-output/initiative-wechat-minigame-launch/initiative-wechat-minigame-launch.md"
  - "_bmad-output/solution-design-wechat-minigame/solution-design-wechat-minigame.md"
companions: []
after: []
status: done
refined: true
risk: medium
---

# 素材压缩与分包切分

## Description

把 `assets/v4` 的 6.3 MB 原始素材按微信白名单格式压缩、量化并切分到主包与美术分包，产出可直接被小游戏工程引用的资源清单与分包声明。架构依据 [solution-design](_bmad-output/solution-design-wechat-minigame/solution-design-wechat-minigame.md)。

## Outcome

小游戏主包素材 ≤ 1.5 MB，36 虫精灵与 18 件道具全部可用且肉眼无白边、无色带。

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | 主包体积（代码 + 首屏素材） | 6.3 MB 素材 | ≤ 3.5 MB | ≤ 1.5 MB | ≤ 1.0 MB | 压缩后资源清单统计 | S1 |

## Invariants

- **INV-1 — 主包上限:** 微信小游戏主包 shall ≤ 4 MB，且本 initiative 交付包 shall ≤ 1.5 MB。
- **INV-2 — 上传白名单:** 交付资源 shall 仅使用微信代码包白名单内格式，不得使用 WebP。

## Requirements

- **E01-REQ-01 — 背景压缩:** WHEN the asset pipeline processes `assets/v4/concept-courtyard.png`, the asset pipeline shall output a JPEG file whose size is ≤ 600 KB.
- **E01-REQ-02 — 精灵量化:** WHEN the asset pipeline processes the 36 bug sprites and 18 prop sprites, the asset pipeline shall output alpha-preserving PNG-8 sprites or atlases with no white halo and no visible color banding.
- **E01-REQ-03 (OKR-1) — 主包素材上限:** WHEN the main-package asset manifest is generated, the asset pipeline shall keep total main-package asset size ≤ 1.5 MB.
- **E01-REQ-04 — 白名单合规:** WHEN the delivery manifest is generated, the asset pipeline shall include only file extensions in the WeChat Mini Game upload whitelist and shall exclude WebP.
- **E01-REQ-05 — 分包划归:** WHEN the subpackage manifest is generated, the asset pipeline shall place all 36 bug sprite atlases and 18 prop sprite atlases in art subpackages and shall keep only first-screen essentials in the main package.
- **E01-REQ-06 — 分包声明草案:** WHEN the split completes, the asset pipeline shall produce a `game.json` `subpackages` declaration draft naming every art subpackage root.
- **E01-REQ-07 — 视觉回退:** IF visual comparison against `assets/v4` originals shows white halos, color banding, or mis-cropped sprites, THEN the asset pipeline shall re-quantize the affected assets until the comparison passes.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** | 压缩全部 v4 素材并产出主包/分包清单与分包声明草案 | E01-REQ-01..07 | INV-1, INV-2 | OKR-1 |

## Done when

- 主包素材（含首屏背景与必要图标）≤ 1.5 MB，分包素材合计 ≤ 5 MB [ASSUMPTION: 待实测]。
- 全部交付文件后缀在微信白名单内，无 WebP。
- 36 虫精灵、18 件道具与首屏背景逐屏与 `assets/v4` 原图肉眼对照，无白边、无色带、无错切。
- 产出主包/分包路径清单与 `game.json` 分包声明草案。

## Boundaries

- Non-goal: 不写 `game.js` 与平台门面代码（owner: `epic-wx-project-shell`），不接入 `wx.loadSubpackage()`（owner: `epic-wx-runtime-launch`），不修改 36 虫种数据与玩法。
- Touch point: `assets/v4/concept-courtyard.png` — 背景原图，压缩为 JPEG；owner: `epic-asset-pipeline`。
- Touch point: `assets/v4/bugs/`、`assets/v4/props/` — 透明精灵原图，量化为 PNG-8 图集；owner: `epic-asset-pipeline`。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/initiative-wechat-minigame-launch.md` (Capabilities, Invariants)
- architecture — `_bmad-output/solution-design-wechat-minigame/solution-design-wechat-minigame.md` (Proposed solution, INV-1/2)

## Notes

- Assumption: 压缩体积目标需实测；背景走 JPEG q80–85，透明精灵走 PNG-8 量化 + 图集。
