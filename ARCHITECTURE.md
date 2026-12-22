# 养虫记 · 分层解耦与依赖关系梳理

> 审查基准：`76fa0c7`（全场景统一比例标准） · 审查工具：`python tools/audit-deps.py --check`
> 结论：当前是**「单文件内联 + 全局桥」的模块化单体**，5 条硬边界已通过；主要债务集中在双存档、全局桥暴露面、宿主 DOM 直连、旧 2D 引擎双份。

---

## 1. 现状分层与模块规模

| 层 | 模块 | 行数 | 职责 | 对外契约 |
|---|---|---:|---|---|
| L0 真源 | `assets/SCALE.js` | 85 | 世界尺寸唯一真源（1 人高 = 16 单位 = 1 格）、相机 38°/42°、面片换算 | `window.SCALE` |
| L0 真源 | `assets/characters/*` | 39 | 主角像素与 8 方向视图（内嵌 RGBA，避免异步纹理失效） | `CHARACTERS` / `HERO_PIXELS` / `HERO_VIEWS` |
| L1 渲染 | `scene3d.js` | 2269 | Three.js 2.5D 主城、真 3D 建筑、面片自然物、摇杆/相机/副本场景切换 | `window.__scene3d`、`window.__scene2`（兼容）、`applyCam/fitCam/...` |
| L1 渲染 | `scene2.js` | 1367 | 旧版等距瓦片引擎，仅 `?scene2d=1` 回退 | `window.__scene2` 等 7 个全局函数 |
| L1 渲染 | `g3d-demo.js` | 174 | `?g3d=1` 的 GLB 样板验证 | `window.__g3d` |
| L2 玩法 | `rpg.js` | 4768 | 存档 `G`、幻兽/玩家成长、8 格装备、战斗捕捉、店面 NPC、师门、副本 | `window.__rpg`（调试与自动化接口） |
| L2+L3 宿主 | `index.multifile.html` | 2750 | 机体 HTML/CSS、存档 `S`、配置 `CONFIG`、采集/养成/图鉴/集市/社交、摇杆、等距世界内嵌副本 | `CONFIG`、`__wallet`、`__codex`、`__social`、`switchTab` |
| L4 构建 | `build-standalone.py` | 130 | 7 个 JS 内联 + 图片转 base64 + `Image.src` 拦截 → `index.html` | `window.__INLINE_ASSETS__` |

构建链：`index.multifile.html` →（按 `JS_FILES` 固定顺序内联）→ `index.html`（单文件交付）。

---

## 2. 实际依赖方向

```
L4 build-standalone.py ──内联──> L3 index.multifile.html (HTML/CSS 宿主)
                                      │  #scene / #mainScreen / #tabs
                                      ▼
L2 rpg.js ──__scene3d──> L1 scene3d.js ──SCALE / HERO_*──> L0 assets/*
   │  ▲                      │  ▲
   │  │ __wallet/__codex/    │  │ __skipClick / __pinchRot / __scene3d
   │  │ __social/__CONFIG    │  │
   └──┴──────────────────────┴──┴── L3 index.multifile.html (内嵌脚本)

反向/越层边（当前存在）：
  L3 -> L2 : window.__rpg.enterDungeon()
  L1 -> L3 : window.__skipClick / window.__pinchRot（全局事件位）
  L2 -> L3 : window.S（let 声明，实际不可见 → 恒为 undefined，见 P0-1）
  L2 -> L3 : window.switchTab / $('mainScreen') / $('scene') / $('tabs')
```

### 全局桥清单（谁提供 → 谁消费）

| 桥 | 提供方 | 消费方 | 实际使用接口 |
|---|---|---|---|
| `window.__scene3d` | `scene3d.js:2197` | `index.multifile.html`、`rpg.js`、`g3d-demo.js`、45/86 个 `tools/*.js` | 输入：`beginDrag/dragTo/endDrag/setStick/stopStick`；玩法：`getPlayer/moveTo/enterDungeonScene/exitDungeonScene/getDungeonScene/snapCamTo`；暴露：`scene/camera/...` |
| `window.__wallet` | `index.multifile.html:865` | `rpg.js`（9 处） | `get/spend/add` |
| `window.__codex` | `index.multifile.html:873` | `rpg.js`（9 处） | `get/species/unlock/has` |
| `window.__social` | `index.multifile.html:891` | `rpg.js`（9 处） | `friends/ranks/give` |
| `window.CONFIG` | `index.multifile.html:871` | `rpg.js` | `species`（36 虫种真源） |
| `window.switchTab` | `index.multifile.html:2678` | `rpg.js`（2 处） | 切页签 |
| `window.__rpg` | `rpg.js:4456` | `index.multifile.html:2157` | `enterDungeon` |
| `window.__scene2` | `scene3d.js:2267` | `rpg.js:3033`（小地图） | `WPX/HPX` |

`scene3d.js` 导出 10 个顶层函数（`applyCam/fitCam/clampCam/buildAll/renderHotspots/updateNPCPositions` 等）作为旧接口兼容；`index.multifile.html` 内嵌的等距世界也重复定义了同名函数，靠加载顺序覆盖。

---

## 3. 耦合点清单与风险评级

### P0 — 建议优先处理

| 编号 | 耦合点 | 事实 | 影响 |
|---|---|---|---|
| **P0-1** | `rpg.js:1172` 越层读 `window.S` | `S` 在 `index.multifile.html:824` 用 `let` 声明，不会挂到 `window` | `dmgOf()` 的地区属性加成永远按 `'shui'` 计算，选「北方山林/竹林山庙」后加成失效；属于隐蔽的功能缺陷 |
| **P0-2** | 双存档并存 | `S` = `yangchongji_save_v4`，`G` = `yangchongji_rpg_v2`，各自 `localStorage` 独立落盘 | 金币/图鉴/好友靠 3 个内存桥单向代理，一旦 `S` 被 `save()` 覆盖或 `G` 离线回档，两个存档会不一致；导出/迁移/云存档成本翻倍 |

### P1 — 结构解耦重点

| 编号 | 耦合点 | 事实 | 影响 |
|---|---|---|---|
| **P1-1** | `__scene3d` 暴露面过宽 | 对外直接给出 `scene`、`camera`、`billboards`、`bugs`、`decor`、`houses3d`、`cityZones`；`rpg.js:4359` 取 `api.scene/api.camera` | 玩法层与 Three.js 内部对象绑死，无法替换渲染实现或做纯逻辑单测 |
| **P1-2** | 宿主 DOM 直连 | `rpg.js` 引用 76 个 DOM id，其中 `mainScreen`、`scene`、`tabs` 属于 `index.html` 宿主；通过 `setInterval` 轮询 `#mainScreen` 显隐控制功能栏 | 改 HTML 结构会连带打断 RPG 显隐；UI 状态靠轮询而非事件 |
| **P1-3** | 全局事件位散落 | `__skipClick`、`__pinchRot`、`__tipActions`、`__mysteryTimer`、`__npcTimer` 共 5 个跨模块可变全局变量 | 手势/点击抑制时序互相影响，难以定位输入冲突 |
| **P1-4** | 同名全局函数覆盖 | `scene3d.js` 与 `index.multifile.html` 内嵌等距引擎都写 `window.applyCam/fitCam/buildAll/renderHotspots` | 依赖脚本加载顺序，删除任一引擎都会留悬空调用 |

### P2 — 工程化债务

| 编号 | 耦合点 | 事实 | 影响 |
|---|---|---|---|
| **P2-1** | 旧 2D 引擎双份 | `index.multifile.html:1077-2110` 内嵌约 1030 行等距渲染，另有独立 `scene2.js` 1367 行 | 双份维护；`?scene2d=1` 回退路径与内嵌代码并不真正同源 |
| **P2-2** | 加载顺序双份维护 | `build-standalone.py:22` 的 `JS_FILES` 与 `index.multifile.html:2725` 的 `document.write` 各写一份 | 新增模块漏改一处即出现「多文件能跑、单文件白屏」 |
| **P2-3** | 验证脚本绑定全局桥 | 86 个 `tools/*.js` 中 45 个直接读 `window.__rpg/__scene3d/...` | 接口重构会同时打断回归套件；需保留兼容层或统一测试门面 |

---

## 4. 目标分层与依赖规则

```
L3 表现宿主 (HTML/CSS + 容器挂载点)    ← 只提供挂点与事件，不含业务规则
   ▲
L2 业务层 (rpg.js + 采集/养成/图鉴/集市/社交)  ← 唯一可持有玩家状态
   ▲
L1 场景层 (scene3d.js)                 ← 只认「角色位置 / 视角 / 场景切换」命令
   ▲
L0 契约层 (SCALE.js + CONFIG + 角色数据) ← 纯数据、零反向依赖
```

**硬规则**：
1. 依赖只能向下（L2→L1→L0），禁止 L1 引用 L2 的存档、函数或 DOM。
2. 所有跨层通信收敛到**一个显式门面**（如 `window.__game`），按能力分组：`scene.view`、`scene.actor`、`state.wallet`、`state.codex`、`state.social`、`ui.navigate`。
3. 场景层不持有玩法状态、不写 `localStorage`；玩法层不碰 `THREE.Scene` / `camera`。
4. UI 显隐由状态事件驱动，禁止跨模块轮询宿主 DOM class。
5. `SCALE.js` 是尺寸唯一真源（已落地并由 `verify-scale-contract.js` 守护）。

---

## 5. 分阶段解耦路线（零回归策略）

| 阶段 | 动作 | 验收 |
|---|---|---|
| **S1 修契约、收敛暴露面** | ① 修 `window.S`：在宿主暴露 `window.__game.state.region`（或 `__wallet.region`），`dmgOf()` 改读契约；② `__scene3d` 收窄为能力接口，暂留 `scene/camera` 兼容别名并打废弃标记；③ 把 `JS_FILES` 作为唯一清单，由构建脚本生成 HTML 加载块 | `audit-deps.py --check` 通过 + 12 套既有回归全绿 |
| **S2 统一存档门面** | 把 `__wallet/__codex/__social` 合并到 `window.__game.state`，`S`/`G` 的读写全部经门面，落盘改为「单次事务 + 版本号」，提供统一导入/导出 | 存档一致性与迁移测试通过 |
| **S3 拆出内嵌旧引擎** | 将 `index.multifile.html:1077-2110` 与 `scene2.js` 合并为单一 `scene2.js`，宿主按 `?scene2d=1` 动态加载；宿主脚本只保留配置、存档、UI | 单文件体积下降，两模式截图一致 |
| **S4 UI 事件化** | 宿主只提供 `#game-root` 挂载点，RPG 自建容器；显隐改为 `visibilitychange` 事件；全局事件位移入输入管理器 | 无轮询、无宿主 id 直连，回归全绿 |

> 每阶段单独提交并跑 `python build-standalone.py` 重建 `index.html`，再跑 `tools/verify-*.js` 全量回归。当前版本停留在 S0（已完成依赖梳理与硬边界守护），**未改动任何运行时代码**。

---

## 6. 自动化守护

```bash
python tools/audit-deps.py --check
```

已固化 5 条硬边界：
1. L0 契约层不得反向引用 `__*` 桥；
2. `scene3d.js` 不得引用 `rpg.js` 私有状态或存档 key；
3. `scene3d.js` 不得直接读写 `localStorage`；
4. `rpg.js` 不得直接调用 `index.html` 的顶层函数（只经 `window` 桥）；
5. `scene3d.js` / `rpg.js` 必须引用 `SCALE.js`。

后续每加一个模块或桥，先更新本文件与 `audit-deps.py`，再改代码。
