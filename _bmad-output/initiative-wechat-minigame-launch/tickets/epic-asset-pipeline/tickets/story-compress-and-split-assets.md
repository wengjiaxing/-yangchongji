---
tracker_id: ""
id: 1
type: story
title: "压缩全部 v4 素材并产出主包/分包清单"
parent: "epic-asset-pipeline"
covers: ["E01-REQ-01", "E01-REQ-02", "E01-REQ-03", "E01-REQ-04", "E01-REQ-05", "E01-REQ-06", "E01-REQ-07"]
okrs: ["OKR-1"]
invariants: ["INV-1", "INV-2"]
context:
  - "_bmad-output/solution-design-wechat-minigame/solution-design-wechat-minigame.md"
  - "assets/v4/concept-courtyard.png"
  - "assets/v4/bugs/bug-1.png"
  - "assets/v4/props/p1.png"
after: []
assignee: ""
refined: true
hitl: false
risk: medium
---

# 压缩全部 v4 素材并产出主包/分包清单

## Description

把 `assets/v4` 的 6.3 MB 原始素材转为微信小游戏可上传的白名单格式，切分主包与美术分包，并给出分包声明草案。这是整个微信工程落地的前置硬阻塞：主包超过 4 MB 就无法上传，本故事把主包素材锁定在 ≤ 1.5 MB。

## Requirements

- **E01-REQ-01 — 背景压缩:** WHEN the asset pipeline processes `assets/v4/concept-courtyard.png`, the asset pipeline shall output a JPEG file whose size is ≤ 600 KB.
- **E01-REQ-02 — 精灵量化:** WHEN the asset pipeline processes the 36 bug sprites and 18 prop sprites, the asset pipeline shall output alpha-preserving PNG-8 sprites or atlases with no white halo and no visible color banding.
- **E01-REQ-03 (OKR-1) — 主包素材上限:** WHEN the main-package asset manifest is generated, the asset pipeline shall keep total main-package asset size ≤ 1.5 MB.
- **E01-REQ-04 — 白名单合规:** WHEN the delivery manifest is generated, the asset pipeline shall include only file extensions in the WeChat Mini Game upload whitelist and shall exclude WebP.
- **E01-REQ-05 — 分包划归:** WHEN the subpackage manifest is generated, the asset pipeline shall place all 36 bug sprite atlases and 18 prop sprite atlases in art subpackages and shall keep only first-screen essentials in the main package.
- **E01-REQ-06 — 分包声明草案:** WHEN the split completes, the asset pipeline shall produce a `game.json` `subpackages` declaration draft naming every art subpackage root.
- **E01-REQ-07 — 视觉回退:** IF visual comparison against `assets/v4` originals shows white halos, color banding, or mis-cropped sprites, THEN the asset pipeline shall re-quantize the affected assets until the comparison passes.

## Invariants & Boundaries

- Binding invariants: `INV-1` (主包上限), `INV-2` (上传白名单)
- Must not change: 36 虫种数据与玩法规则；`assets/v4` 原始素材保持原样作为对照基准。

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-01 | `assets/v4/concept-courtyard.png` (4.6 MB) | 单个 JPEG ≤ 600 KB | 文件大小统计 |
| E01-REQ-02 | 36 虫 + 18 道具透明 PNG | 保留 alpha 的 PNG-8 图集，无白边/色带 | 深色底总览图肉眼对照 + alpha 通道检查 |
| E01-REQ-03 | 主包素材清单 | 合计 ≤ 1.5 MB | 清单求和 |
| E01-REQ-04 | 交付清单全部路径 | 仅白名单后缀，0 个 WebP | 后缀白名单脚本检查 |
| E01-REQ-05 | 分包清单 | 虫/道具图集全部在分包，主包仅首屏必需 | 清单路径核对 |
| E01-REQ-06 | 分包声明草案 | `subpackages` 含全部分包 root | JSON 解析校验 |
| E01-REQ-07 | 压缩图与原图逐屏比对 | 无白边/色带/错切，否则重量化 | 肉眼验收 |

Verify: 运行资源统计脚本，确认主包素材 ≤ 1.5 MB、无 WebP、36 虫与 18 道具图集均落在分包，并打开深色底总览图逐屏核对无白边与色带。

## References

- parent — `_bmad-output/initiative-wechat-minigame-launch/tickets/epic-asset-pipeline/epic-asset-pipeline.md` (Requirements)
- architecture — `_bmad-output/solution-design-wechat-minigame/solution-design-wechat-minigame.md` (Proposed solution, INV-1/2)

## Notes

- Assumption: 背景 JPEG q80–85、透明精灵 PNG-8 量化 + 图集的具体质量参数须在实机压缩后按肉眼验收微调。
- E2 直接使用 assets/wx/main/manifest.json、两张 atlas-map.json 与 game.subpackages.draft.json；精灵渲染改为按 atlas-map 坐标裁切，不再逐张加载 PNG
