---
title: "《养虫记》主策划总规划 · 从 G0 批准到微信上线"
author: "John (Lead Product / 主策划, BMAD)"
status: "active"
version: "v5.0"
created: "2026-12-28"
approved_g0: "2026-12-25"
initiative: "initiative-wechat-minigame-launch"
upstream:
  - "_bmad-output/game-design-v5/product-brief-v5.md"
  - "_bmad-output/game-design-v5/ux-flow-spec-v5.md"
  - "_bmad-output/initiative-wechat-minigame-launch/initiative-wechat-minigame-launch.md"
---

# 《养虫记》主策划总规划

> 主策划（John）的统筹与排期层：现在在哪、先做什么后做什么、每阶段交付什么、门禁怎么验、谁接哪一棒。
> 产品定位见 `product-brief-v5.md`，逐屏交互见 `ux-flow-spec-v5.md`，工单树见 `initiative-wechat-minigame-launch/tickets/`。

---

## 0. 总路线：先验证好玩，再接微信上线

**G0 已于 2026-12-25 由用户批准**：v5 策划、四项拍板与路线重排均已生效并写入 `.memlog.md` 与 initiative 的 INV-4 / INV-5 / INV-6。

```
E1 素材压缩 ✅ built  →  E2 工程骨架 ✅ built  →  E4 v5 采集与手账  →  E5 v5 虫院家具配育
                                                        ↓
                              E3 微信运行时与上线  ←  E6 v5 虫会委托与回访闭环
```

**理由**：v5 全部玩法跑在已完工的 E2 Canvas 2D 运行时上，复用平台门面与图集，不依赖 AppID；先把「好玩」在浏览器同源验证出来，再接 AppID、激励视频与提审，避免把已确认不好玩的 v4 送审。

---

## 1. 现状盘点（2026-12-28）

| 项 | 状态 | 说明 |
|---|---|---|
| 美术资产 | ✅ 完成 | 36 虫逐只手绘 + 18 件道具 + 庭院背景，已压到 0.74 MB |
| E1 素材压缩与分包 | ✅ built | 主包 0.41 MB，PNG-8 图集 + `atlas-map.json` |
| E2 工程骨架与门面 | ✅ built | 33 项双端回归全绿，主包 0.48 MB ≤1.5 MB，独立审查 clean |
| G0 策划批准 | ✅ 已通过 | 2026-12-25 批准 John 定位 + Sally 交互规格 + Q1–Q4 四项拍板 |
| Sofia 工单树 | ✅ 已落地 | E4/E5/E6 三个 epic + 6 个 Refined Story，E3 后置；`status` 校验 8 条工单、依赖无环 |
| v5 可玩实现 | ⏳ 下一棒 | 工单 `4.1` 为第一条可施工故事；源码目前仍是 v4 规则 |
| 微信 AppID / adUnitId | ⏳ 待提供 | 仅 E3 需要，不阻塞 E4/E5/E6 |
| GitHub 同步 | ✅ 已同步 | 2026-12-28 合并远端已批准版本后推送 |

---

## 2. 已拍板的四项取舍（2026-12-25，INV-6）

| # | 议题 | 已批准裁决 | 落点 |
|---|---|---|---|
| Q1 | 12 章节奏 | **7–10 天自然推进**（1–3 快、4–9 中、10–12 慢） | 章节目标阈值与每日虫事历 |
| Q2 | 采集失误惩罚 | **宽松，只扣本局网次**，不扣铜钱/诱饵 | 五套判定与连击公式 |
| Q3 | 放生积德 | **保留**，接入每日虫事与第 3 章委托 | 声望与章节目标 |
| Q4 | 存档兼容 | **新键 `yangchongji_v5` + 一次性读取 v4 迁移** | INV-5，迁移失败隔离回退 |

---

## 3. 五道阶段门禁（Gate）

| Gate | 阶段 | 交付物 | 验收方式（全部满足才算过） |
|---|---|---|---|
| **G0** | 策划锁定 | John 定位 + Sally 交互规格 + Q1–Q4 + E4/E5/E6 切片 | **✅ 2026-12-25 已通过**，INV-4/5/6 生效 |
| **G1** | E4 可玩骨架 | 4.1 规则内核与五套判定、露珠瓶、局末结算；4.2 手账/12 章/每日虫事 | `tools/verify-wx-v5.js` 双端断言；首 10 分钟脚本 0–4 分钟走通；**人工试玩确认手感与目标感**；独立两遍审查 clean |
| **G2** | E5 经营闭环 | 5.1 家具/共鸣/虫互动/离线；5.2 图鉴线索/挑卵/配育变异 | 18 key 与 9 组共鸣逐项断言；亲近满解锁虫语；首日经营信号成立 |
| **G3** | E6 内容完整 | 6.1 主题虫会/虫事板/回访闭环；6.2 全链路双端回归与审查 | 从第 1 章连续玩到夏末虫事展；主包 ≤1.5 MB、0 WebP；独立两遍审查 clean |
| **G4** | E3 真机上线 | `wx.loadSubpackage`、激励视频（严格 `isEnded === true` + 幂等）、真机回归与提审 | 用户提供 AppID 与 adUnitId；真机跑通分包与广告；体验版审核通过 |

---

## 4. 已批准工单树（Sofia 2026-12-25 切片）

| Epic | 故事 | 范围 | 依赖 |
|---|---|---|---|
| **E4** `epic-v5-catch-and-journal` | **4.1** `story-v5-catch-rounds-and-rules` | v5 规则内核、五套采集判定、露珠瓶体力、局末结算 | `2.1` → **下一棒** |
| | **4.2** `story-v5-journal-chapters-and-daily` | 开场手账、常驻目标条、12 章手账、每日虫事历 | `4.1` |
| **E5** `epic-v5-courtyard-furniture-breeding` | **5.1** `story-v5-yard-furniture-and-resonance` | 18 件家具摆放与 9 组共鸣、虫状态互动、露水与离线结算 | `4.2` |
| | **5.2** `story-v5-codex-hatching-and-breeding` | 图鉴线索、虫语、夜市挑卵与地域变异配育 | `5.1` |
| **E6** `epic-v5-show-quests-and-loop` | **6.1** `story-v5-themed-show-and-quests` | 主题虫会、虫事板委托、每日每周回访闭环 | `5.2` |
| | **6.2** `story-v5-full-regression-and-review` | v5 全链路双端回归、体积白名单断言与独立审查 | `6.1` |
| **E3** `epic-wx-runtime-launch` | 3.1 / 3.2 | 美术分包加载、激励视频；真机回归与提审 | `E6` + AppID/adUnitId |

**关键路径**：`1.1 → 2.1 → 4.1 → 4.2 → 5.1 → 5.2 → 6.1 → 6.2 → E3`。
其中 4.1（五套手感）与 5.1（家具共鸣）是决定「好不好玩」的两块大石头，优先集中精力。

---

## 5. 不变约束与风险兜底

### 硬约束（INV-1..6）
- **INV-1** 主包 ≤1.5 MB；**INV-2** 白名单，0 WebP；**INV-3** 激励视频严格 `res.isEnded === true` 发奖
- **INV-4** 玩法基准为已批准的 `product-brief-v5.md` + `ux-flow-spec-v5.md`（`prototype-full.html` 仅历史对照）
- **INV-5** `yangchongji_v5` 存档 + v4 一次性迁移，首版无云同步
- **INV-6** 12 章 7–10 天；失误只扣网次；保留放生积德；不引入 PVP/内购/云同步/多广告位
- **架构** E2 工程骨架与平台门面保留，物理画布长边 ≤1365，无 BOM/DOM；**美术** 零新增素材需求

### 风险与兜底
| 风险 | 触发信号 | 兜底 |
|---|---|---|
| 玩法再次「不好玩」 | G1/G2 人工试玩未确认手感或目标感 | 门禁不放行，先调 4.1 判定窗口与 4.2 目标节奏，不往后堆系统 |
| 主包膨胀 | 字节断言 >1.5 MB | 新增全是 JS，禁止新增图片；超则压缩 UI 代码 |
| 存档迁移失败 | v4 老档读入异常 | 隔离异常、回退默认，提示「已重新开一本手账」，不清空目录 |
| AppID / adUnitId 未就位 | G4 阻塞 | 不阻塞 G1–G3，已提前列为用户待提供项 |
| 分包真机加载失败 | 真机白图或报错 | E2 已实现占位绘制；E3 接 `wx.loadSubpackage` + 失败重试 |
| 激励视频发奖作弊 | `isEnded !== true` 或重复点击 | 单例 + 幂等 token + 严格 `isEnded === true` |

---

## 6. 立即执行清单

1. **解锁 4.1**：E2 的 `2.1` 状态为 `built`（已构建并通过 33 项回归 + clean 审查）；按门禁把它推进至 `done`，`4.1` 即成为 `ready_to_start`。
2. **Amelia 开工 4.1**：按 `ux-flow-spec-v5.md` §1.3 / §3 / §4.2 重写 `src/core` 与采集判定，加 `tools/verify-wx-v5.js` 双端断言。
3. **每过一道门禁就试玩**：G1 先拿手感说话，不等全部做完再验证「到底好不好玩」。
4. **E3 前置准备**：向用户收集微信小游戏 AppID 与流量主开通后的激励视频 adUnitId。

---

## 7. 角色分工（BMAD）

| 角色 | 职责 | 产出 |
|---|---|---|
| John（主策划 / PM） | 路线、裁决、门禁、验收信号 | `master-design-plan.md`、`product-brief-v5.md` |
| Sally（UX） | 逐屏流程、交互判定、反馈与边界 | `ux-flow-spec-v5.md` |
| Sofia（PO） | 工单切片、依赖与追溯 | `tickets/epic-v5-*/**` |
| Amelia（Dev） | 按故事施工、验证、审查与回执 | 待 4.1 开工 |
| Winston（架构） | 仅在触及架构变更时介入 | ADR-001 仍有效 |

---

## Notes

- Decision: 2026-12-28 发现本地仓库落后于远端已批准版本（远端 `2648842` 含 12-25 用户批准的策划与 Sofia 工单树）；已安全合并并以已批准版本为准清理重复工单，本总规划对齐到已批准事实。
