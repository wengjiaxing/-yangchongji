---
title: "微信小游戏运行时改用 Canvas 2D 与 loadSubpackage 预加载"
template: decision-record
version: 1.0.0
category: decisions
description: "修正 solution-design-wechat-minigame 中关于 DOM/CSS 复用与 wx.preDownloadSubpackage 的两处平台事实错误"
agents: [bmad-agent-architect]
status: accepted
created: "2026-12-24"
updated: "2026-12-24"
supersedes: "solution-design-wechat-minigame §Proposed solution 第 1、2、5 条"
---

# 微信小游戏运行时改用 Canvas 2D 与 loadSubpackage 预加载

## Status

accepted — Winston（架构）于 2026-12-24 依据微信开放文档核对后签署。本记录取代 `solution-design-wechat-minigame.md` 中「沿用 DOM + CSS」与「首屏后调用 `wx.preDownloadSubpackage()` 预下载普通美术分包」两处表述；原方案其余约束（INV-1/2/3/4/5、OKR-1/2/3、平台门面、主包 ≤ 1.5 MB、首版无云同步）继续有效。

## Context

E1 完成素材压缩与分包切分后，E2 开工前核对微信开放文档，发现已签署架构方案依赖两项不成立的运行时能力：

1. 微信小游戏在 iOS 为 JavaScriptCore、Android 为 V8，官方明确「没有 BOM 和 DOM API，没有全局 `document` 和 `window` 对象」。`prototype-full.html` 的 747 行代码大量使用 `document.getElementById`、`innerHTML`、`classList`、`getBoundingClientRect` 与 CSS 布局，无法在微信小游戏直接运行。官方 `weapp-adapter` 只模拟 canvas/image/audio 等引擎最小集，不提供 HTML 排版与 CSS 布局。
2. `wx.preDownloadSubpackage()` 的 API 文档注明「目前只开放了下载 worker 分包的能力，还不支持下载普通类型的分包」。`solution-design` 与 E3 的「首屏后 preDownload 美术分包」在普通分包上不可调用。
3. 微信 Canvas 在安卓存在 1365×1365 上限风险，`430×860` 逻辑尺寸直接乘 DPR 3 会达到 `1290×2580`，必须限制物理缩放系数。

治理约束：`INV-1`（主包 ≤ 4 MB 且交付 ≤ 1.5 MB）、`INV-2`（仅上传白名单格式，无 WebP）、`INV-4`（v4 玩法冻结）、`INV-5`（存档键 `yangchongji_v4_full_proto` 与结构不变）、`OKR-2`（冷启动 ≤ 5 s）、`OKR-3`（双端行为一致）。

## Decision drivers

1. 平台真实性：方案必须能在微信开发者工具与真机编译运行，不依赖不存在的 API。
2. 玩法冻结：`INV-4` 要求 36 虫种、5 地点 5 抓法、虫院/虫会/委托/虫谱规则一字不改。
3. 存档兼容：`INV-5` 要求浏览器与微信侧共享同一存档键与结构。
4. 包体与启动：`INV-1` 与 `OKR-2`，不引入引擎运行库或 DOM 模拟层。

## Options considered

| Option | 优点 | 成本与风险 | 结论 |
| --- | --- | --- | --- |
| A. 保留 DOM/CSS 原型，引入 weapp-adapter 或自建 DOM 模拟 | 玩法代码零改写 | 官方 adapter 不实现 HTML 排版/CSS；自建 DOM+CSS 引擎等于重写浏览器，体积与启动均违反 `INV-1`/`OKR-2` | 排除 |
| B. Cocos Creator 重建 | 引擎自带 Canvas 与分包管理 | 引入引擎包体与 TS 重写，37 KB 逻辑推倒重来，违背 `OKR-1` Good 档与工期 | 排除 |
| C. 抽出冻结的 `src/core` 规则/状态，UI 层改为 Canvas 2D 渲染器，双端共用 UMD 模块 | 主包仅几十 KB 代码 + 0.41 MB 背景；同一套 core 与存档在浏览器/微信运行，可做自动回归 | 需把 747 行 DOM 界面重绘为 Canvas 控件与触摸命中，UI 层工程量约 1 人日 | 采用 |
| D. 首屏后调用 `wx.preDownloadSubpackage` 预下载美术分包 | 后台并行下载 | 普通分包不受支持，调用即失败 | 排除 |
| E. 首屏后调用 `wx.loadSubpackage` 触发普通美术分包下载，进入抓虫前 await 完成 | 官方支持（基础库 2.1.0+）；下载与执行同步完成，随后可用 `wx.createImage` 读取分包图集 | 首屏到抓虫之间有数秒等待，需给加载态与失败重试 | 采用 |

## Decision

We will 用 Canvas 2D 渲染器替换 `prototype-full.html` 的 DOM/CSS 界面层，冻结并抽出 `src/core` 规则与存档模块，通过平台门面让同一套 UMD 模块在微信小游戏与浏览器双端运行；美术分包改用 `wx.loadSubpackage()` 在首屏后主动加载，加载失败保留占位与重试，不阻塞主流程。Canvas 物理缩放系数限制为 `min(devicePixelRatio, 1365 / 逻辑高度)`，规避安卓大画布崩溃。

理由：Option C + E 是唯一同时满足 `INV-1`、`INV-4`、`INV-5`、`OKR-2` 与 `OKR-3` 的组合；主包代码增量小于 100 KB，不引入第三方引擎，浏览器回归基准继续可用。

## Consequences

- 更容易：核心规则与存档成为单一真源，双端差异收敛在 `src/platform` 与 `src/ui`；主包体积可控。
- 更困难：Canvas 2D 需要自绘圆角卡片、文本换行、滚动区与命中测试，长列表（虫谱 36 格、虫院列表）需手写裁剪与滚动；触摸事件要用 `wx.onTouchStart/Move/End` 映射逻辑坐标，鼠标悬停准星在微信侧退化为拖动预览。
- 成本：E2 新增 Canvas UI 层实现与双端回归；E3 的「首屏后立即预下载」改为「首屏后立即 `wx.loadSubpackage`」，并补加载失败重试。
- 后续约束：任何 UI 改动只落在 `src/ui`，`src/core` 的规则与存档结构受 `INV-4`/`INV-5` 保护。

## Confirmation

- 微信开发者工具导入 `wx-game/` 零编译错误，`game.json` 的 `subpackages` 与 E1 草案一致。
- 浏览器打开 `wx-game/index.html` 跑同脚本回归：存档键 `yangchongji_v4_full_proto`、抓虫、虫院、虫会、委托、虫谱与 `prototype-full.html` 行为一致。
- 主包物理字节（代码 + `assets/wx/main/courtyard.jpg`）≤ 1.5 MB，全部文件后缀在微信白名单内。
- 真机阶段（E3）：`wx.loadSubpackage` 成功后 36 虫与 18 道具精灵正常显示；冷启动到可交互 ≤ 5 s。

## Links

- supersedes — `_bmad-output/solution-design-wechat-minigame/solution-design-wechat-minigame.md` §Proposed solution 第 1、2、5 条
- governing — `_bmad-output/initiative-wechat-minigame-launch/initiative-wechat-minigame-launch.md` (INV-1..5, OKR-1..3)
- upstream — `_bmad-output/initiative-wechat-minigame-launch/tickets/epic-asset-pipeline/tickets/story-compress-and-split-assets-result.md`
- sources — 微信开放文档「Adapter」「分包加载」「wx.preDownloadSubpackage」「文件系统」；核对日期 2026-12-24
