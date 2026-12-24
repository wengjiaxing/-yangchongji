---
title: "搭建微信小游戏工程骨架、平台门面与 Canvas 2D 运行时"
ticket: 1
status: built
interactive: true
review: "medium"
baseline_revision: "5cb0296cabf00839a13bb99cc1093e8cde2428d2"
---

# 搭建微信小游戏工程骨架、平台门面与 Canvas 2D 运行时 — 结果

## Summary

按 ADR-001 在 `wx-game/` 建成原生微信小游戏工程：`game.js / game.json / project.config.json` + 平台门面 + 冻结的 `src/core` + Canvas 2D 渲染器，浏览器 `index.html` 与微信侧共用同一套 UMD 模块。主包实测 501,608 B（0.48 MB），低于 ≤1.5 MB 硬目标；19 个文件全部在微信上传白名单内、0 个 WebP。双端回归 33 项断言全通过，独立两遍审查 clean（0 findings）。

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E02-REQ-01 | `wx-game/game.js`, `game.json`, `project.config.json` | `node tools/verify-wx-shell.js` | 三件套齐备，`subpackages` 与 E1 草案逐字一致，主包 501,608 B ≤ 1.5 MB |
| E02-REQ-02 | `src/platform/wx.js`, `src/platform/browser.js`, `src/core/state.js` | 无 DOM wx 烟测 + 浏览器 reload 断言 | 键 `yangchongji_v4_full_proto`，JSON 结构与 v4 一致，重载后存档不变 |
| E02-REQ-03 | `src/ui/canvas.js`, `src/ui/bootstrap.js`, `src/ui/game.js` | Node 注入 wx（删除 `window`/`document`）+ 跨帧触摸 | 仅凭 wx API 启动渲染，主画布 631×1365（长边 ≤1365），onTouchStart/End 跨帧命中引导按钮 |
| E02-REQ-04 | `src/platform/index.js`, `wx-game/index.html`, `browser-only/json-shim.js` | 浏览器 canvas 回归 | 同源 UMD 模块；浏览器回退 localStorage 与模拟广告，双击露水 20→40 |
| E02-REQ-05 | `src/ui/sprites.js` | 图集坐标越界检查 + 分包缺失烟测 | 36 虫 + 18 道具裁切坐标全部在界内；分包缺失时走占位路径不阻塞 |
| E02-REQ-06 | `src/core/rules.js`, `src/ui/game.js` | 与 `prototype-full.html` 字面量对照 + 点击链路 | 36 虫、5 地点 5 抓法、NETS/BAITS/ZONES 逐项一致；抓虫→虫院→虫会→委托→虫谱全链路通过 |
| E02-REQ-07 | `src/ui/game.js` | 引导关闭→开局→固定落点抓捕→收进虫院 | 消耗 1 诱饵、5 网，抓捕结果弹窗出现，虫院与虫谱各 +1，网数 4 |
| E02-REQ-08 | `tools/verify-wx-shell.js` | 33 项断言 + 后缀白名单 | 33 passed, 0 failed；19 文件 0 WebP；0 page errors |
| INV-1 | `assets/wx/main/manifest.json` | 主包字节统计 | 501,608 B ≤ 4 MB 且 ≤ 1.5 MB |
| INV-2 | `tools/verify-wx-shell.js:10` | 后缀白名单断言 | `.js/.json/.jpg/.png` 全部合规，0 WebP |
| INV-4 | `src/core/rules.js` | 与 `prototype-full.html` 逐项对照 | 玩法规则冻结未改 |
| INV-5 | `src/core/state.js` | 存档读写与重载断言 | 键与结构不变，首版无云同步 |
| OKR-1 | 主包统计 | 压缩前后对比 | 6.3 MB 原始素材 → 0.48 MB 主包 + 0.34 MB 分包 |
| OKR-2 | `src/ui/bootstrap.js` | 启动路径检查 | 首屏不等待美术分包即可渲染，长边限 1365 |
| OKR-3 | 双端脚本 | 同源 core + 点击链路 | 存档/抓捕/虫院/虫会/委托一致 |
| Done when 1 | `wx-game/` | 无 DOM 启动 + 字节统计 | 微信侧可编译路径无 DOM 依赖，主包 ≤ 1.5 MB |
| Done when 2 | `tools/verify-wx-shell.js` | 抓捕链路断言 | 首屏进入抓虫并完成一次抓捕 |
| Done when 3 | `tools/verify-wx-shell.js` | 全链路断言 | 抓捕/虫院/虫会/委托/虫谱通过，存档键不变 |

## Review

- Level: `medium`，独立 fresh reviewer 两遍审查（Pass 1 规格盲审，Pass 2 对照规格与证据）。
- First pass: 3 findings（1 Critical：跨帧点击因 `regions` 每帧重建、对象引用匹配失效；2 Low：`+补` 按钮右缘超出 430；`scrollMeta` 单调累积导致列表缩短后空滚）。
- Fix: 命中改为稳定 `key`（`downKey` + 动态精灵稳定 `uid` id + 按钮 tag/label）；诱饵芯片 `bw=36` 且补货按钮收进 386..410；`begin()` 每帧重置 `scrollMeta` 并即时夹紧滚动。
- Second pass: clean，0 findings；3 条发现全部 resolved，无新增缺陷。
- Checked: `wx-game/**`, `tools/verify-wx-shell.js`, `tools/build-wx-browser-shim.py`, `docs/decisions/adr-001-wx-canvas-runtime.md`, story 与架构文档，`prototype-full.html`。

## Ruling

- 采用 UMD 模块同时服务微信 CommonJS 与浏览器 `<script>`，避免双份源码漂移；浏览器预览专用 `browser-only/json-shim.js` 与 `index.html` 由 `project.config.json` 排除，不进入微信代码包。
- 微信侧 `ad.showRewarded` 与 `assets.ensureSubpackage` 在 E2 保持 stub（分别返回 false），严格不提前接入广告位与 `wx.loadSubpackage`；E3 接入时仅替换门面实现，不动 core 与 ui。
- 真机冷启动计时、微信开发者工具编译与审核仍须在具备 AppID 与真机后于 E3 完成；E2 以无 DOM Node 运行时烟测 + 浏览器 Canvas 回归作为替代出口判据。

## Downstream Interface

- `wx-game/src/platform/wx.js` — E3 在此实现 `wx.loadSubpackage`（`art-bugs` / `art-props`）与 `wx.createRewardedVideoAd`（仅 `res.isEnded === true` 发奖，带一次性 `rewardToken` 幂等）。
- `wx-game/game.json` — 已声明 `art-bugs`、`art-props` 两个分包 root。
- `wx-game/index.html` — 浏览器预览与回归入口，直接打开即可试玩。
- `tools/verify-wx-shell.js` — E3 扩展真机/分包加载回归的基线脚本。
