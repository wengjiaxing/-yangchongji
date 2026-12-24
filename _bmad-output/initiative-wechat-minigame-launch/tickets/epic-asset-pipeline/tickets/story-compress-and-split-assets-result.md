---
title: "压缩全部 v4 素材并产出主包/分包清单"
ticket: 1
status: built
interactive: true
review: "medium"
baseline_revision: "c6a7a39253e6c3929a16a1e8f21fa80014717446"
---

# 压缩全部 v4 素材并产出主包/分包清单 — 结果

## Summary

`tools/compress-v4-assets.py` 将 `assets/v4` 的 6.3 MB 原始素材压缩为 773,998 B（0.74 MB），主包素材仅 426,710 B（0.41 MB），低于 ≤1.5 MB 硬目标。全部产物在微信代码包白名单内，无 WebP。

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-01 | `tools/compress-v4-assets.py:48-62` | `uv run --with pillow python tools/compress-v4-assets.py` | `courtyard.jpg` 1536×2688 q82 渐进式 JPEG，426,710 B ≤ 600 KB |
| E01-REQ-02 | `tools/compress-v4-assets.py:27-42` | 深色底总览 `.shots/wx-atlas-check.png` + Pillow alpha 检查 | 两张 PNG-8 图集含 `tRNS` 保留 alpha；36 虫 768×768、18 道具 960×480；无白边/色带/错切 |
| E01-REQ-03 | `assets/wx/main/manifest.json` | 清单 `main_bytes` 求和 | 426,710 B ≤ 1.5 MB |
| E01-REQ-04 | `tools/compress-v4-assets.py:24,90` | 白名单后缀断言 | 7 个产物全部 `.jpg/.png/.json`，0 个 WebP |
| E01-REQ-05 | `assets/wx/main/manifest.json` | 清单归类核对 | 主包仅 `main/courtyard.jpg`；虫/道具图集与 map 全部分包 |
| E01-REQ-06 | `assets/wx/game.subpackages.draft.json` | JSON 解析 | `subpackages` 含 `art-bugs`、`art-props` 两个 root |
| E01-REQ-07 | `tools/compress-v4-assets.py:40-42` | `.shots/wx-atlas-check.png` 肉眼对照 `assets/v4` 原图 | 36 虫 + 18 道具与背景均通过视觉验收，无需重量化 |
| INV-1 | `assets/wx/main/manifest.json` | 主包字节统计 | 426,710 B ≤ 4 MB 且 ≤ 1.5 MB |
| INV-2 | `tools/compress-v4-assets.py:24,90` | 后缀白名单断言 | 全部合规，无 WebP |
| OKR-1 | `assets/wx/main/manifest.json` | 压缩前后对比 | 6.3 MB → 0.74 MB 总资源，主包 0.41 MB；Good 档达成 |
| Done when 1 | `assets/wx/main/manifest.json` | 清单统计 | 主包 426,710 B ≤ 1.5 MB；分包合计 347,288 B ≤ 5 MB |
| Done when 2 | `assets/wx/game.subpackages.draft.json` | 后缀断言 | 无 WebP |
| Done when 3 | `.shots/wx-atlas-check.png` | 肉眼验收 | 无白边、无色带、无错切 |
| Done when 4 | `assets/wx/main/manifest.json`, `assets/wx/game.subpackages.draft.json` | 文件检查 | 清单与分包声明草案齐备 |

## Review

- Level: `medium`，独立 fresh reviewer 两遍审查（Pass 1 规格盲审，Pass 2 对照规格与证据）。
- Verdict: clean，0 findings；无覆盖缺口，无被驳回的误报。
- Checked: `tools/compress-v4-assets.py`, `assets/wx/**`, `assets/v4/**`, `.shots/wx-atlas-check.png`, story 与架构文档。

## Ruling

- 背景保持原分辨率 1536×2688、质量 q82（426,710 B 已达标），不降采样，避免文字/细纹损失；成本是比降采样多约 100 KB，仍远低于 1.5 MB。
- 精灵图集采用 Pillow `FASTOCTREE` 256 色量化保留 alpha，避免 WebP（不在微信白名单）；深色底肉眼验收无可见色带。

## Downstream Interface

- `assets/wx/main/manifest.json` — 主包/分包路径与字节清单。
- `assets/wx/subpackages/art-bugs/atlas-map.json` — bug id（"1".."36"）→ 图集坐标与源图路径。
- `assets/wx/subpackages/art-props/atlas-map.json` — 道具键（`f1`..`f9`, `p1`..`p9`）→ 图集坐标与源图路径。
- `assets/wx/game.subpackages.draft.json` — `game.json` 分包声明草案，由 E2 落进正式工程。
