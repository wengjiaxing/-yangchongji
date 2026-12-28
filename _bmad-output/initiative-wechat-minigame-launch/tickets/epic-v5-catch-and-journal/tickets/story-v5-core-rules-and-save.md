---
tracker_id: ""
id: 1
type: story
title: "重写 v5 核心规则、露珠瓶体力与存档迁移"
parent: "epic-v5-catch-and-journal"
covers: ["E04-REQ-01", "E04-REQ-02", "E04-REQ-07", "E04-REQ-08"]
okrs: ["OKR-3"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5"]
context:
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
  - "_bmad-output/game-design-v5/master-design-plan.md"
  - "wx-game/src/core/rules.js"
  - "wx-game/src/core/state.js"
after: ["2.1"]
refined: true
hitl: false
risk: high
---

# 重写 v5 核心规则、露珠瓶体力与存档迁移

## Description

把 E2 中冻结的 v4 规则与存档替换为 v5 核心，为后续五套抓法、家具与章节提供统一数据与存档底座。平台门面、画布与美术资产保持不动。

## Requirements

- **E04-REQ-01 — v5 规则与存档迁移:** WHEN 游戏启动，`src/core` shall 以 `yangchongji_v5` 读写存档；IF 该键不存在且 `yangchongji_v4_full_proto` 存在 THEN shall 一次性转换虫院与图鉴并写 v5 键；IF 迁移异常 THEN shall 隔离异常并回退默认状态。
- **E04-REQ-02 — 资源与体力:** WHEN 玩家开始一局采集，`src/core` shall 消耗 1 露珠瓶并强制 5 网 / 45 秒上限；IF 露珠瓶为 0 THEN UI shall 灰显开始按钮并告知下一格恢复时间。
- **E04-REQ-07 (INV-1/INV-2) — 包体与白名单:** WHEN 构建 v5 工程，新增逻辑 shall 仅修改 JS，主包 ≤ 1.5 MB 且 0 WebP。

## Invariants & Boundaries

- Binding invariants: `INV-1` (主包上限), `INV-2` (上传白名单), `INV-4` (v5 玩法基准), `INV-5` (存档兼容与迁移)
- Must not change: `wx-game/src/platform/**`、`game.js`、`game.json`、`project.config.json`、`assets/wx/**`。

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-01 | 空存档 + 注入 v4 存档 | 生成 `yangchongji_v5` 并保留虫院/图鉴 | 双端脚本断言 |
| E04-REQ-01 | 损坏 v4 存档 | 不崩溃、回退默认并提示重开手账 | 负向测试 |
| E04-REQ-02 | 露珠瓶 5 → 开局 | 变 4，5 网/45s 计时生效 | 脚本断言 |
| E04-REQ-02 | 露珠瓶 0 | 开始按钮灰显并显示恢复时间 | UI 断言 |
| E04-REQ-07 | 主包统计 + 后缀白名单 | ≤ 1.5 MB，0 WebP | 字节统计 + 白名单检查 |

Verify: 运行 `tools/verify-wx-v5.js` 中与 `4.1` 相关的存档、迁移、体力、包体断言。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/tickets/epic-v5-catch-and-journal/epic-v5-catch-and-journal.md`
- experience — `_bmad-output/game-design-v5/ux-flow-spec-v5.md` (§1.3, §4.2, §8.2)
- master plan — `_bmad-output/game-design-v5/master-design-plan.md` (§2 Q4, §3 Gate G1)
