---
tracker_id: ""
type: epic
title: "v6 连续世界与玩家角色美术"
parent: "initiative-wechat-minigame-launch"
covers: ["CAP-7"]
okrs: ["OKR-1", "OKR-4"]
invariants: ["INV-1", "INV-2", "INV-4"]
sources:
  - "_bmad-output/initiative-wechat-minigame-launch/initiative-wechat-minigame-launch.md"
  - "_bmad-output/game-design-v6/product-brief-v6.md"
  - "_bmad-output/game-design-v6/world-and-controls-spec-v6.md"
  - "_bmad-output/game-design-v6/master-design-plan-v6.md"
  - "docs/decisions/adr-001-wx-canvas-runtime.md"
companions: []
after: ["epic-asset-pipeline"]
refined: true
risk: medium
---

# v6 连续世界与玩家角色美术

## Description

为 v6「玩家在场上移动」补齐两块此前不存在的美术资产：① 玩家角色（小采集童）多方向行走与抓捕动作图集；② 2400×1800 俯视连续夏日田野底图（桑田、溪边、老屋、竹丛、夜市与营地由十字主路连通，含木桥/柴门/石阶通路）。全部沿用既有治愈系手绘 Q 版画风，按 E1 的 JPEG q80 + PNG-8 量化 + 图集映射规格压缩进主包，为故事 4.1 提供可跑世界。

## Outcome

4.1 施工时不再有「无图可跑」阻塞；玩家一进游戏就能看见自己控制的小采集童与一片可走通的手绘田野，主包仍 ≤ 1.5 MB、0 WebP。

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | 主包体积 | 501 KB（E2 实测） | ≤ 1.5 MB | ≤ 1.25 MB | ≤ 1.0 MB | 主包字节统计 | S1 |
| OKR-4 | v6 场上动作验收 | v5 无角色与连续世界 | 角色与地图可读、画风统一 | 深色底验收图肉眼通过、图集 0 越界 | 首 10 分钟试玩认可手绘表现 | 截图 + 脚本断言 + 人工试玩 | S1 |

## Invariants

- **INV-1 — 主包上限:** 主包 shall ≤ 1.5 MB（新增地图 420–550 KB + 角色图集 80–120 KB，合计约 1.00–1.17 MB）。
- **INV-2 — 上传白名单:** 仅 JPEG/PNG-8 等白名单格式，0 WebP。
- **INV-4 — 玩法基准:** 视觉布局 shall 符合 `_bmad-output/game-design-v6/world-and-controls-spec-v6.md` §1 的区域坐标与通路设定。

## Requirements

- **E07-REQ-01 — 玩家角色图集:** WHEN 角色美术产出，shall 提供治愈系手绘 Q 版小采集童（草帽＋竹网，延续 p8 视觉语言），含 4 方向 ×3 行走帧与 5 抓法 ×2 动作帧，PNG-8 量化打包并附 `atlas-map.json`，主包预算 80–120 KB，0 坐标越界。
- **E07-REQ-02 — 连续大地图底图:** WHEN 世界底图产出，shall 提供 2400×1800 俯视连续田野 JPEG q80（桑田/溪边/老屋/竹丛/夜市/营地 + 十字主路 + 木桥/柴门/石阶 + 不可穿越的树/屋/溪水），区域位置符合 `world-and-controls-spec-v6.md` §1.2 世界矩形，主包预算 420–550 KB，并附一份可走区域与障碍清单供 4.1 碰撞使用。
- **E07-REQ-03 — 包体与白名单核算:** WHEN 资产并入 `wx-game/assets/wx/main/`，主包 shall ≤ 1.5 MB、0 WebP、图集坐标 0 越界，深色底验收截图肉眼通过，且 `manifest.json` 更新完整。

## Story Coverage Matrix

| Story | Title | Covers |
| --- | --- | --- |
| **7.1** | 玩家角色图集、连续大地图底图与主包核算 | E07-REQ-01, E07-REQ-02, E07-REQ-03 |

## Verification

- 主包字节统计 ≤ 1.5 MB；后缀白名单 0 WebP；图集坐标逐个校验 0 越界。
- 深色底验收截图肉眼确认手绘 Q 版风格与 36 虫、18 道具一致。
- 地图区域坐标与 `world-and-controls-spec-v6.md` §1.2 逐项对照；碰撞清单可直接被 4.1 消费。
