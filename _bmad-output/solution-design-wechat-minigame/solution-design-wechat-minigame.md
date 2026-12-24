---
title: "《养虫记》v4 原型迁移微信小游戏工程架构"
template: solution-design
version: 1.0.0
category: decisions
description: "将已验证的 v4 抓捕/虫院原型迁移为可上传、可广告变现的微信小游戏工程的技术方案"
agents: [bmad-agent-architect]
status: final
superseded_by: "../../docs/decisions/adr-001-wx-canvas-runtime.md"
created: "2026-12-24"
updated: "2026-12-24"
sources:
  - "../../prototype-full.html"
  - "../../assets/v4"
  - "../../INSECTS.md"
  - "../../GAME_DESIGN.md"
  - "https://developers.weixin.qq.com/minigame/dev/guide/base-ability/code-package.html"
  - "https://developers.weixin.qq.com/minigame/dev/guide/base-ability/subPackage/useSubPackage.html"
  - "https://developers.weixin.qq.com/miniprogram/dev/framework/open-ability/ad/rewarded-video-ad.html"
---

# 《养虫记》v4 原型迁移微信小游戏工程架构

## Table of Contents

- [Executive summary](#executive-summary)
- [Problem and constraints](#problem-and-constraints)
- [Options considered](#options-considered)
- [Proposed solution](#proposed-solution)
- [Integration and data flows](#integration-and-data-flows)
- [Operational and security posture](#operational-and-security-posture)
- [Rollout and risks](#rollout-and-risks)
- [Cost and effort](#cost-and-effort)
- [Open questions](#open-questions)

## Executive summary

**问题**：v4 原型（`prototype-full.html`，47 KB）已完成「5 地点 5 抓法 / 虫院分区喂养配育 / 虫会评比 / 委托交易 / 36 虫种手绘精灵」的可玩闭环，但它仍是浏览器 HTML，微信侧 `game.js`、`game.json`、`project.config.json` 三个文件全缺，`wx.*` 调用为 0；同时 `assets/v4` 共 **6.3 MB**（概念图 4.6 MB、虫精灵 1.0 MB、道具精灵 716 KB），远超微信小游戏 **主包 4 MB** 硬上限，**连上传都过不了**。

**推荐方案**：采用**原生微信小游戏 Canvas/DOM 混合渲染 + 平台适配门面 + 分包加载美术**。主包只放入口、核心逻辑、平台门面和首屏必需压缩素材；36 虫精灵与 18 件道具拆进美术分包，用 `wx.preDownloadSubpackage()` / `wx.loadSubpackage()` 在首屏之后按需拉取；存档沿用现有 `localStorage` 键与数据结构，通过门面映射到 `wx.setStorageSync`；激励视频只接「看视频双倍露水」一个点位，严格按 `res.isEnded` 结算。

**为何胜出**：相比 Cocos Creator 重建，不用引入引擎包体与 TS 迁移成本，现有 47 KB 原型逻辑可直接复用；相比继续加浏览器功能，直接解除上线阻塞。

**接受的取舍**：首版不做云同步、不做账号登录、不迁移旧 v2/v3 引擎与 5.9 MB 的 `index.html`；美术分包首次进入需额外下载数秒，因此主包首屏须有轻量降级表现。

**成本与风险**：约 3–4 人日 [ASSUMPTION: 单人开发、不含微信账号资质与审核等待]，零服务器成本；最大风险是素材压缩后画质损失与真机分包加载时机，均通过阶段验收控制。

**签署结论（2026-12-24）**：用户已确认采用「原生小游戏工程 + 美术分包」路线，并将 **主包 ≤ 1.5 MB** 锁定为硬目标、**首版不做云同步／仅本地存档**锁定为范围边界；进入 Sofia 任务切片与 Amelia 施工。

> **架构修订（2026-12-24）**：E2 开工前按微信开放文档核对，发现「沿用 DOM + CSS」与「`wx.preDownloadSubpackage` 预下载普通美术分包」两项不成立。以 `docs/decisions/adr-001-wx-canvas-runtime.md` 取代本文件 §Proposed solution 第 1、2、5 条：UI 改 Canvas 2D，普通分包改 `wx.loadSubpackage`。其余约束不变。

## Problem and constraints

### 技术驱动

| 现状项 | 实测值 | 后果 |
|---|---|---|
| 原型代码 | `prototype-full.html` 47 KB，0 处 `data:image` 内联，全为相对路径 `assets/v4/...` | 逻辑干净，可模块化迁移 |
| 背景概念图 | `assets/v4/concept-courtyard.png` 4.6 MB | 单文件即超主包上限 |
| 虫精灵 | `assets/v4/bugs/bug-1..36.png` 合计 1.0 MB | 需压缩/合并 |
| 道具精灵 | `assets/v4/props/*.png` 合计 716 KB | 需压缩/合并 |
| 微信工程文件 | `game.js` / `game.json` / `project.config.json` 均不存在 | 无法导入开发者工具 |
| 存档 | `localStorage['yangchongji_v4_full_proto']` | 浏览器 API，小游戏环境无 `localStorage` |

### 硬约束（INV）

- **INV-1 主包 ≤ 4 MB**：全部主包 + 分包 ≤ 30 MB；单个独立分包 ≤ 4 MB，普通分包不限大小（[微信代码包规范](https://developers.weixin.qq.com/minigame/dev/guide/base-ability/code-package.html)、[分包加载](https://developers.weixin.qq.com/minigame/dev/guide/base-ability/subPackage/useSubPackage.html)）。
- **INV-2 上传文件类型白名单**：允许 `png / jpg / jpeg / gif / svg / js / json / mp3 / wav / ttf / fnt / gz` 等，**不含 WebP**。此前「转 WebP 进主包」的设想不成立，本方案予以纠正。
- **INV-3 激励视频语义**：`wx.createRewardedVideoAd({ adUnitId })` 返回单例、仅当前页面有效；须用户主动触发 `show()`；只有 `onClose` 回调 `res.isEnded === true` 才发奖励；存在每用户每日观看上限，展示入口前应先确认广告已拉取成功（[激励视频文档](https://developers.weixin.qq.com/miniprogram/dev/framework/open-ability/ad/rewarded-video-ad.html)）。
- **INV-4 玩法与数据不变**：36 虫种（`INSECTS.md`）、5 地点 5 抓法、虫院/虫会/委托/虫谱规则按 v4 原型冻结，本次只做工程承载，不改玩法。

### 目标（OKR）

| 编号 | 指标 | Passable | Good |
|---|---|---|---|
| OKR-1 | 主包体积（含引擎无关代码 + 首屏素材） | ≤ 3.5 MB | ≤ 1.5 MB（已锁定为硬目标，2026-12-24 用户确认） |
| OKR-2 | 冷启动到可交互 | ≤ 5 s [ASSUMPTION: 4G 中端机] | ≤ 3 s |
| OKR-3 | 浏览器原型与微信工程行为一致性 | 存档/抓捕/虫院/虫会 4 项一致 | 全链路一致 + 自动回归 |

### 非目标

- 不接微信登录、云开发、跨设备云同步。
- 不迁移旧版 v2/v3 引擎（`scene2d-pixel.js`、`assets/pixel2d-art.js`、`index.html` 5.9 MB）与 `cocos-scaffold/`。
- 不新增广告位或内购；首版 IAA 仅「看视频双倍露水」。

## Options considered

| Option | Strengths | Costs & risks | OKR / INV fit |
|---|---|---|---|
| **A. 原生小游戏工程 + 美术分包（推荐）** | 47 KB 原型逻辑可直接模块化复用；包体完全可控；无第三方引擎开销；平台门面可保留浏览器回归能力 | 需自写平台门面与资源加载器；分包期间需降级表现；Canvas/DOM 差异需真机校准 | 满足 INV-1/2/3/4；OKR-1 Good 可达 |
| **B. Cocos Creator 重建**（`cocos-scaffold/` 已有早期 TS 骨架） | 引擎自带分包、资源管理与多端发布；长期多端（抖音/Steam）更省心 | 引擎运行库占主包；现有 DOM/HTML 原型需重写为组件与预制体；单人学习/迁移成本高；对纯 2D 精灵合成偏重 | 满足 INV-1，但 OKR-1 Good 难达；工期显著更长 |
| **C. 继续做浏览器 HTML 原型，之后再想上线** | 零迁移成本；迭代最快 | 无法上传微信，商业化阻塞原封不动；6.3 MB 素材问题继续累积 | 违反 INV-1，直接出局 |
| **D. 原生工程 + 一并接云同步/账号体系** | 一次解决跨设备存档（用户已注意到 localStorage 不通用） | 引入云环境与权限、鉴权、隐私合规与后端运维；个人主体前期 IAA 收益未必覆盖 | 满足 INV 但超出非目标，风险/工期失控 |

**选择 A**：以最低工程代价解除上线阻塞，并把浏览器原型保留成回归基准；D 留待首版数据验证后再评估。

## Proposed solution

### 组件与职责

```mermaid
flowchart TB
  subgraph Main["主包 ≤ 4MB（目标 ≤ 1.5MB）"]
    Entry["game.js / game.json / project.config.json"]
    Core["src/core：状态、36虫种数据、抓捕/虫院/虫会/委托规则"]
    Plat["src/platform/wx.js：storage / ad / systemInfo / loader 门面"]
    UI["src/ui：DOM 层界面与事件"]
    MainArt["assets/main：首屏压缩背景 + 必要图标"]
  end
  subgraph Subs["分包（总包 ≤ 30MB）"]
    Bugs["subpackages/art-bugs：36 虫精灵量化/图集"]
    Props["subpackages/art-props：18 件草丛与家具"]
    Scenes["subpackages/scenes：扩展场景（后续）"]
  end
  WX["微信运行时 wx.*"] <--> Plat
  Entry --> Core --> UI
  UI --> Plat
  Core --> MainArt
  Plat -->|preDownloadSubpackage / loadSubpackage| Subs
  Subs --> UI
```

### 关键设计

1. **平台门面 `src/platform/wx.js`**：统一暴露 `storage.get/set`、`ad.showRewarded(reason)`、`system.getWindowInfo()`、`assets.load(path)`。浏览器环境回退到 `localStorage` 与模拟广告 Promise，使 `prototype-full.html` 的玩法逻辑同一套代码可在两侧运行与回归。
2. **分包与加载时机**：`game.json` 中声明 `subpackages`；主包启动进入首屏后即调用 `wx.preDownloadSubpackage()` 预下载虫/道具分包，进入抓虫或虫院前用 `wx.loadSubpackage()` 完成加载；加载失败时保留「文字 + 色块」占位并允许重试，不阻塞主流程。
3. **素材压缩管线（遵守 INV-2，不用 WebP）**：
   - 背景 `concept-courtyard.png` 4.6 MB → JPEG q80–85 渐进式，目标 300–600 KB [ASSUMPTION: 需实测量化结果]，用于不透明底图。
   - 36 虫精灵 128×128 透明 PNG → PNG-8 调色板量化（保留 alpha）+ 合并为 2–3 张图集，单图集 < 400 KB [ASSUMPTION]。
   - 18 件道具 160×160 透明 PNG → 同样 PNG-8 量化 + 图集，目标合计 < 350 KB [ASSUMPTION]。
   - 主包只放首屏必需图，其余全部落分包；压缩前后逐屏肉眼对照，避免色带与白边。
4. **存档兼容**：键名保持 `yangchongji_v4_full_proto`，JSON 结构不变；通过门面在 `wx.getStorageSync` / `localStorage` 间切换，保证浏览器与真机互不破坏。
5. **渲染策略**：沿用 v4 原型的 DOM + CSS + 精灵图实现，不引入 Canvas 引擎；若真机出现 DOM 层级或触摸事件差异，仅在 UI 层做适配，不触碰 `src/core`。

## Integration and data flows

### 启动与分包加载

```mermaid
sequenceDiagram
  participant U as 玩家
  participant M as 主包 game.js
  participant P as 平台门面
  participant W as 微信运行时
  participant S as 美术分包
  U->>M: 启动小游戏
  M->>P: 读存档 + 取窗口尺寸
  P->>W: wx.getStorageSync / wx.getWindowInfo
  W-->>P: 存档与尺寸
  M->>U: 渲染首屏（主包轻量素材）
  M->>P: preDownloadSubpackage(art-bugs, art-props)
  P->>W: wx.preDownloadSubpackage
  W->>S: 后台下载
  U->>M: 点「开始抓虫」
  M->>P: loadSubpackage
  P->>W: wx.loadSubpackage
  S-->>M: 精灵图集就绪
  M->>U: 渲染完整抓虫场景
```

### 激励视频结算（唯一广告点位）

```mermaid
sequenceDiagram
  participant U as 玩家
  participant UI as 虫院 UI
  participant P as 平台门面
  participant W as wx.createRewardedVideoAd
  U->>UI: 点「看视频双倍」
  UI->>P: ad.showRewarded('dew_double')
  P->>P: 检查 adReady / 当日次数
  alt 广告已就绪
    P->>W: show()
    W-->>P: onClose({ isEnded })
    alt isEnded === true
      P-->>UI: resolve(true)
      UI->>UI: 幂等结算双倍露水并存档
    else 中途关闭 / 拉取失败
      P-->>UI: resolve(false)
      UI->>U: 提示未发放，可稍后重试
    end
  else 未就绪
    P-->>UI: resolve(false)
    UI->>U: 隐藏/禁用按钮并提示稍后再来
  end
```

**契约**：`showRewarded` 只返回 `boolean`，不直接改业务状态；奖励发放由 UI 层用一次性 `rewardToken` 防重复结算。广告实例在应用生命周期只创建一次并注册一次 `onLoad/onError/onClose`（避免重复回调）。

## Operational and security posture

- **鉴权与数据**：无账号、无后端；存档存本地 `wx.setStorageSync`，单机 IAA 场景下篡改风险可接受 [ASSUMPTION: 不做排行榜或跨用户交易时无经济外部性]。若后续加好友交换，须改为服务端权威存档。
- **广告合规与防滥用**：严格以 `res.isEnded` 为准；单次结算带 `rewardToken` 幂等；遵循微信每日观看上限，不诱导高频刷量；按钮在广告未拉取成功时禁用。
- **失败隔离与降级**：分包失败→占位精灵 + 重试按钮；广告失败→仅影响双倍收益，核心抓捕/虫院继续可玩；存档读取异常→重置为初始状态并保留一份损坏存档的调试标记，不清空用户目录。
- **可观测性**：关键节点埋点 `launch_ok`、`subpackage_loaded_ms`、`ad_ready`、`ad_reward_granted`、`storage_error`，用于验证 OKR-1/2/3；不采集个人敏感信息。
- **上线合规（非技术但阻塞）**：个人主体微信小游戏账号、小程序备案、微信认证（30 元/年）、软著；广告位 `adUnitId` 需在流量主开通后取得。

## Rollout and risks

| 阶段 | 内容 | 出口判据 | 回滚 |
|---|---|---|---|
| 0 素材管线 | 压缩背景/虫/道具，产出图集与主包/分包清单 | 主包 ≤ 1.5 MB、分包 ≤ 5 MB [ASSUMPTION]，逐屏肉眼验收无色带/白边 | 保留 `assets/v4` 原始 PNG |
| 1 工程骨架 | `game.js/game.json/project.config.json` + `src/platform/wx.js` | 微信开发者工具可编译运行，首屏可达 | 回退到 `prototype-full.html` 浏览器基准 |
| 2 分包与广告 | 接入 `loadSubpackage` 与激励视频单点位 | 真机抓虫/虫院/虫会/委托全链路通过，`isEnded` 结算正确 | 关闭广告入口、回退到主包内置低清图 |
| 3 提审 | 体验版真机回归、备案/软著/流量主配置 | 提审通过 | 代码包版本回退 |

**主要技术风险**

| 风险 | 影响 | 缓解 |
|---|---|---|
| 量化后手绘水彩出现色带 | 商业化观感回退 | 逐屏与原始图并排肉眼验收；背景走 JPEG、透明精灵走 PNG-8 并保留 alpha |
| 分包下载慢导致首次抓虫等待 | 首屏 3 秒流失 | 首屏后立即 `preDownloadSubpackage` 并行下载；主包放首屏降级图 |
| DOM/CSS 在微信小游戏环境差异 | 布局错位、点击失效 | 阶段 1 先跑真机最小界面；差异收敛在 `src/ui`，不污染 `src/core` |
| 激励视频拉取失败率高 | 双倍入口不可用 | 展示前检测 `adReady`，失败时静默降级，不影响核心循环 |

**签署与责任**

| Approver | Area | Status |
|---|---|---|
| Winston（架构） | 方案与约束 | 已签署（final） |
| 用户（产品/上线） | 路线、主包 ≤1.5 MB、首版无云同步 | 已签署（2026-12-24） |
| Amelia（开发） | 施工与回归 | 待 Sofia 切片后接手 |

## Cost and effort

| 项 | 估算 | 说明 |
|---|---|---|
| 素材压缩与图集管线 | 0.5 人日 [ASSUMPTION] | 需逐屏肉眼验收 |
| 微信工程骨架 + 平台门面 | 1 人日 [ASSUMPTION] | 47 KB 原型逻辑复用 |
| 分包加载 + 激励视频单点位 | 1 人日 [ASSUMPTION] | 含真机调试 |
| 真机回归与提审配合 | 0.5–1 人日 [ASSUMPTION] | 不含资质/审核等待时间 |
| 运行成本 | 0 元/月 [ASSUMPTION] | 无服务器；微信认证 30 元/年另计 |

## Open questions

| 问题 | Owner | Needed by |
|---|---|---|
| 微信小游戏 AppID 与广告位 `adUnitId` 是否已具备？ | 用户 | 阶段 2 前 |
| 旧 v2/v3 代码与 `cocos-scaffold/` 是否长期保留作素材库？ | 用户 | 阶段 3 前 |
| 若后续确定要上抖音小游戏／Steam 多端，是否重估原生工程 vs Cocos？ | 用户 + Winston | 多端立项时 |
