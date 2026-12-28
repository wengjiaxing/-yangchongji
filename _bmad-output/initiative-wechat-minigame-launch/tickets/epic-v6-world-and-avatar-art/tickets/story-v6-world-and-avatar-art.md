---
tracker_id: ""
id: 1
type: story
title: "玩家角色图集、连续大地图底图与主包核算"
parent: "epic-v6-world-and-avatar-art"
covers: ["E07-REQ-01", "E07-REQ-02", "E07-REQ-03"]
okrs: ["OKR-1", "OKR-4"]
invariants: ["INV-1", "INV-2", "INV-4"]
context:
  - "_bmad-output/game-design-v6/world-and-controls-spec-v6.md"
  - "_bmad-output/game-design-v6/product-brief-v6.md"
  - "assets/wx/subpackages/art-bugs/atlas-map.json"
  - "assets/wx/subpackages/art-props/atlas-map.json"
after: ["1.1"]
assignee: ""
refined: true
hitl: false
risk: medium
---

# 玩家角色图集、连续大地图底图与主包核算

## Description

为 v6 场上采集补齐唯一缺的两块美术：玩家角色图集与连续大地图底图。沿用既有治愈系手绘 Q 版画风与 E1 压缩管线（JPEG q80 + PNG-8 量化 + `atlas-map.json` 坐标裁切），产出可直接被故事 4.1 消费的图片、映射与障碍清单，主包仍 ≤ 1.5 MB。

## Requirements

- **E07-REQ-01 — 玩家角色图集:** WHEN 角色美术产出，shall 提供治愈系手绘 Q 版小采集童（草帽＋竹网，延续 p8 视觉语言），含 4 方向 ×3 行走帧与 5 抓法 ×2 动作帧，PNG-8 量化打包并附 `atlas-map.json`，主包预算 80–120 KB，0 坐标越界。
- **E07-REQ-02 — 连续大地图底图:** WHEN 世界底图产出，shall 提供 2400×1800 俯视连续田野 JPEG q80，区域位置符合 `world-and-controls-spec-v6.md` §1.2：营地 (1040–1360, 780–1020)、桑田 (180–820, 160–760)、溪边 (1580–2220, 160–760)、老屋 (180–820, 1040–1640)、竹丛 (1580–2220, 1040–1640)、夜市 (980–1420, 1240–1620)，十字主路 y 840–960 / x 1140–1260，木桥/柴门/石阶为章节解锁通路；另附可走区域与障碍矩形清单供 4.1 碰撞使用。
- **E07-REQ-03 — 包体与白名单核算:** WHEN 资产并入 `wx-game/assets/wx/main/`，主包 shall ≤ 1.5 MB、0 WebP、图集坐标 0 越界，深色底验收截图肉眼通过，且 `manifest.json` 更新完整；E1 的 36 虫/18 道具分包图集保持不变。

## Invariants & Boundaries

- Binding invariants: `INV-1` (主包 ≤1.5 MB), `INV-2` (0 WebP), `INV-4` (v6 世界坐标规格)。
- Must not change: `wx-game/src/platform/**`、`game.json` 分包声明、E1 已产出的 `art-bugs` / `art-props` 图集与 `atlas-map.json`。
- Non-goal (owner: E4 story 4.1): 渲染器实时循环、摄像机、摇杆与动作键、虫 AI 与判定逻辑；本故事只交付美术与数据清单。
- Interface for downstream: `assets/wx/main/world-map.jpg`、`assets/wx/main/avatar-atlas.png`、`assets/wx/main/avatar-atlas-map.json`、`assets/wx/main/world-collision.json`、`manifest.json` 更新项。

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E07-REQ-01 | 读取 `avatar-atlas-map.json` 全部帧 | 4 方向×3 行走 + 5 抓法×2 动作帧齐全，坐标 0 越界，图集 80–120 KB | 脚本断言 + 深色底截图 |
| E07-REQ-02 | 对照 §1.2 世界矩形与障碍清单 | 6 区域 + 十字主路 + 3 条解锁通路位置一致；障碍清单可直接用于碰撞 | 坐标对照脚本 + 肉眼验收 |
| E07-REQ-03 | 统计主包文件 | ≤ 1.5 MB、0 WebP、`manifest.json` 完整 | 字节与后缀白名单断言 |
