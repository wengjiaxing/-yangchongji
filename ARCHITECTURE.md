# 养虫记 · 分层解耦与依赖关系（S1–S4 已落地 · v2.23 默认切换 2D 顶视像素引擎）

> 审查基准：分层解耦提交 + v2.23 正交顶视 2D 切换 · 审查工具：`python tools/audit-deps.py --check`
> 结论：已从「全局桥散布 + 宿主 DOM 直连 + 双份 2D 引擎」收敛为**单一门面 `window.__game` + 唯一构建清单 + 事件驱动 UI**；9 条硬边界全部通过，33 套回归全绿，旧桥保留兼容别名不影响既有验证脚本。
> 渲染范式：默认 `scene2d-pixel.js`（Canvas 2D 正交 90° 顶视像素，零透视、零旋转），`?scene2d=1` 保留旧瓦片 2D 回退，3D 透视脚本退役不再进入默认构建。

---

## 1. 模块规模与分层

| 层 | 模块 | 行数 | 职责 | 对外契约 |
|---|---|---:|---|---|
| L0 真源 | `assets/SCALE.js` | 85 | 世界尺寸唯一真源（1 人高 = 16 单位 = 1 格）；2D 契约在 `scene2d-pixel.js` 声明 90° 正交 / 1:1 高度 | `window.SCALE` |
| L0 真源 | `assets/characters/*` | 39 | 主角像素与 8 方向视图（内嵌 RGBA，避免异步纹理失效） | `CHARACTERS` / `HERO_PIXELS` / `HERO_VIEWS` |
| L0 清单 | `assets/manifest.js` | 14 | 运行时加载与单文件内联的唯一 JS 清单 | `window.__BUILD_MANIFEST__` |
| L0 规划 | `assets/city-plan-data.js` | — | 由 `city-plan-data.json` 生成的主城 14 层 / 60 对象运行时真源，编辑器与渲染层共用 | `window.__CITY_PLAN__` |
| L1 兼容 | `assets/three2d-shim.js` | — | 最小 `THREE` 2D 垫片（Vector3/Group/Mesh/Geometry/Material/Texture），使 `rpg.js` 零改动 | `window.THREE` |
| L1 美术 | `assets/pixel2d-art.js` | — | 纯 Canvas 2D 像素美术库（6 种 16px tile + 14 类自然/建筑精灵），零 Three.js 依赖 | `window.PIXEL2D` |
| L1 渲染 | `scene2d-pixel.js` | — | **默认引擎**：正交 90° 顶视 2D 像素主城、Y 排序遮挡、镜头跟随、天气/昼夜、采集点 DOM、副本场景 | `window.__game.scene`、`window.__scene3d`、`window.__scene2`（兼容） |
| L1 退役/回退 | `scene3d.js` / `scene2.js` / `g3d-demo.js` | 4641 | 3D 透视引擎与旧瓦片 2D 引擎不进默认清单；`?scene2d=1` 保留旧 2D 回退 | `window.__scene2` 等 |
| L2 玩法 | `rpg.js` | 4799 | 存档 `G`、幻兽/玩家成长、8 格装备、战斗捕捉、店面 NPC、师门、副本 | `window.__rpg`（调试与自动化接口） |
| L2+L3 宿主 | `index.multifile.html` | 2077 | HTML/CSS、存档 `S`、配置 `CONFIG`、采集/养成/图鉴/集市/社交、摇杆、统一门面与 `weather()` | `window.__game` |
| L4 构建 | `build-standalone.py` | 127 | 读 `assets/manifest.js` 内联 JS + 图片转 base64 + `Image.src` 拦截 → `index.html` | `window.__INLINE_ASSETS__` |

构建链：`assets/manifest.js` → `index.multifile.html`（`document.write` 遍历清单）与 `build-standalone.py`（内联同一清单）→ `index.html`（5.60 MB 单文件）。
默认清单：`SCALE.js` → `three2d-shim.js` → `pixel2d-art.js` → `city-plan-data.js` → `characters/*` → `scene2d-pixel.js` → `rpg.js`，**不含 `three.min.js` 与 `scene3d.js`**。

---

## 2. 解耦后的依赖方向

```
L3 表现宿主 (index.multifile.html: HTML/CSS + __game.ui 挂点与事件)
   ▲  onVisibility / root / tabs / hideJoystick
L2 业务层 (rpg.js + 宿主业务逻辑)
   │  经 __game.state.{wallet,codex,social,region,species,consistency}
   │  经 __game.scene.{actor,view,dungeon,entity}（不碰 scene/camera）
   │  经 __game.input / __game.timers（输入抑制与生命周期计时器）
   ▼
L1 场景层 (scene2d-pixel.js) ──SCALE / PIXEL2D / __CITY_PLAN__ / HERO_*──> L0 assets/*
   ▲  THREE 2D 垫片仅服务于 rpg.js 的可见对象，引擎本体零 Three.js 依赖
```

无反向越层边；旧桥 `__wallet / __codex / __social / CONFIG / __scene3d / __scene2 / __skipClick / __pinchRot / __tipActions / __mysteryTimer / __npcTimer` 全部保留为兼容别名，通过 `Object.defineProperty` 代理到门面，既有 45 个依赖全局桥的验证脚本无需改动即可运行。

### 统一门面 `window.__game`

| 分组 | 提供方 | 主要接口 |
|---|---|---|
| `state` | 宿主 | `region()`、`consistency()`、`wallet/get/spend/add`、`codex/get/species/unlock/has`、`social/friends/ranks/give`、`species()` |
| `scene` | 场景层注册 | `actor/getPlayer/moveTo/setPlayerPos/setStick/stopStick`、`view/rotateBy/setAzimuth/snapCamTo/beginDrag/dragTo/endDrag/worldSize`、`dungeon/enter/exit/get/center`、`entity/add/remove/project/face`；外加同名扁平白名单方法（不含 `scene/camera`） |
| `ui` | 宿主 | `root()`、`tabs()`、`isVisible()`、`onVisibility(fn)`、`emitVisibility()`、`hideJoystick/showJoystick` |
| `input` | 宿主 | `suppressClick(ms)`、`isClickSuppressed()`、`setPinchRotating(v)`、`isPinchRotating()`、`actions` |
| `timers` | 宿主/玩法 | `npc`、`mystery` |
| `weather` | 宿主 | `weather()` 返回 `{kind,rain,fog,night,hour}`，供 2D 渲染层画雨丝与夜色遮罩 |

`S`(`yangchongji_save_v4`) 与 `G`(`yangchongji_rpg_v2`) **双 key 与玩家数据完全不变**，仅读写入口收敛到门面，`__rpg.debugConsistency()` 与 `__game.state.consistency()` 提供一致性读数。

---

## 3. 已解决的问题清单

| 编号 | 原问题 | 解决方式 |
|---|---|---|
| **P0-1** | `rpg.js` 读 `window.S`（`let` 不挂 window）→ 地区属性加成恒按 `'shui'` | `dmgOf()` 改读 `__game.state.region()`，加成正常生效 |
| **P0-2** | `S`/`G` 双存档靠 3 个内存桥同步，读写分散 | 保留双 key，新增 `__game.state` 统一门面 + `consistency()` 校验，旧桥代理 |
| **P1-1** | `__scene3d` 暴露 `scene/camera/billboards/...` | 新增 `entity.add/remove/project/face` 能力接口与扁平白名单；`rpg.js` 不再触碰 Three.js 内部对象 |
| **P1-2** | `rpg.js` 直连 `#scene/#mainScreen/#tabs` 并 500ms 轮询显隐 | 改造为 `__game.ui.root()/tabs()/onVisibility()` 事件驱动（宿主 `enterGame()` 派发事件） |
| **P1-3** | 5 个全局事件位散落 | `__game.input` / `__game.timers` 统一管理，`window.__*` 以 getter/setter 代理兼容 |
| **P1-4** | 宿主与 `scene3d.js` 同名 `window.applyCam` 等靠加载顺序覆盖 | 宿主等距引擎搬出后，重复全局函数定义消除 |
| **P2-1** | 宿主内嵌 744 行等距 SVG 与 `scene2.js` 双份 | 内嵌绘制与 `renderHotspots` 合并进 `scene2.js` 的 `iso` 命名空间，`?scene2d=1` 回退保留 |
| **P2-2** | 构建内联清单与 HTML 加载顺序双份维护 | 新增 `assets/manifest.js` 唯一真源，构建与运行时共用 |
| **P2-3** | 45/86 个验证脚本绑定全局桥 | 保留全部旧桥兼容别名；同步修复 4 个过期验证脚本（`verify-hotspot`、`verify-joystick`、`verify-ghibli`）与副本摇杆显隐 |

---

## 4. 硬规则（后续开发必须遵守）

1. 依赖只能向下（L2→L1→L0），禁止 L1 引用 L2 的存档、函数或 DOM。
2. 所有跨层通信走 `window.__game`，新能力按 `state/scene/ui/input/timers` 分组注册；旧桥只作兼容，新代码不得使用。
3. 场景层不持有玩法状态、不写 `localStorage`；玩法层不碰 `THREE.Scene` / `camera`。
4. UI 显隐由 `__game.ui.onVisibility` 事件驱动，禁止跨模块轮询宿主 DOM class。
5. `assets/SCALE.js` 是尺寸唯一真源，`assets/manifest.js` 是加载顺序唯一真源，`city-plan-data.json` 是主城布局唯一真源。
6. 默认 2D 引擎 `scene2d-pixel.js` 与美术库 `pixel2d-art.js` 零 Three.js 依赖；`assets/three2d-shim.js` 只为 `rpg.js` 的可见对象做兼容，不得在引擎本体中使用 `THREE.*`。
7. 正交顶视锁定视角：不做透视、不做镜头旋转；镜头只在玩家实际移动时跟随，手动拖拽平移后保持视角。

---

## 5. 自动化守护

```bash
python tools/audit-deps.py --check
```

9 条硬边界（当前全部 PASS）：
1. L0 契约层不得反向引用 `__*` 桥；
2. `scene3d.js` 不得引用 `rpg.js` 私有状态或存档 key；
3. `scene3d.js` 不得直接读写 `localStorage`；
4. `rpg.js` 不得直接调用 `index.html` 顶层函数（只经 `window` 桥）；
5. `scene3d.js` / `rpg.js` 必须引用 `SCALE.js`；
6. `rpg.js` 不得直接访问 `api.scene` / `api.camera`；
7. `rpg.js` / `scene3d.js` 不得直接读写 5 个 `__*` 全局事件位；
8. `rpg.js` 不得直连宿主 DOM id（`mainScreen` / `scene` / `tabs`）；
9. 构建清单共用 `assets/manifest.js`，宿主不再内嵌等距 SVG 绘制。

2D 范式切换后新增/改写的契约守护：`verify-scale-contract.js`（90° 正交、1:1 高度、零 Three.js）、`verify-pixel-tiles.js`、`verify-pixel-buildings.js`、`verify-nature-anchors.js`、`verify-city-foundation.js`、`verify-camera-npc.js`、`verify-weather3d.js`；旧 3D 透视脚本 `verify-g3d.js` / `verify-ghibli.js` / `verify-three-fixes.js` 标记 `[RETIRED]`。

验证基线：`python build-standalone.py` 重建 `index.html`（5.60 MB）后，33 套 `tools/verify-*.js` 与 `audit-deps.py --check`（9 条硬边界）全绿，零页面错误。
