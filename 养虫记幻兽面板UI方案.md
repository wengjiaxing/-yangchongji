# 《养虫记》幻兽面板 UI 方案

> 本方案由 `game-hud-ui-advisor` MCP 实际运行产出（2026-12-14）。
> 先调用工具取设计依据，再结合《养虫记》Q 版风格与现有工程取舍整理。

## 0. 本次 MCP 调用了什么（依据来源）

| 工具 | 传入要点 | 返回的关键依据 |
|------|----------|----------------|
| `recommend_game_ui` | genre=rpg / mouse-keyboard-and-touch / stylized-cel-shaded / 非叙事 DOM 覆盖层 / 左右双窗口、资质颜色分档、数值固定数字 | 命中 2 个高相关模式：`RPG Inventory, Grid & Equipment Inspector`（背包网格+装备检视）、`Skill, Tech & Progression Tree`（技能/加点树） |
| `search_game_ui_patterns` ×2 | "RPG inventory equipment grid" / "skill progression tree" | 两个模式的完整分区、视觉、交互、无障碍、实现约束 |
| `get_game_ui_guidance` | 显式请求 stylized + threejs 方向包 | 6 条核心原则；激活 `cel-shaded-stylized`（主）+ `threejs-webgl-hud`（次）方向包 |

**一句诚实说明**：这个 MCP 的 `recommend_game_ui` 是按字段匹配（genre / input / diegetic）打分，它给出的"首选模式"是通用的对话箱（跟幻兽面板无关），但候选项里恰好有我们要的背包/技能树两个模式，本次方案就是围绕这两个真实返回构建的。它给的是**结构化设计规范**，不是真实游戏截图——梦幻西游那种"照图还原"仍要靠你提供的截图。

---

## 1. 整体布局（左右双窗口）

面板根层是一块非叙事（non-diegetic）DOM 覆盖层，叠在 Three.js canvas 上。

```
┌──────────────────────────────────────────────────────────┐
│ [小地图 82×82]  ＋ －                （右上，z-index 最高）│
│                                                          │
│ ┌─ 左栏 260px ─┐  ┌── 右栏 自适应（min 360px）─────────┐ │
│ │ 幻兽列表      │  │ 属性区（名字/等级/星/经验/血/魔）   │ │
│ │ 只显示名字    │  │ 头像[五行角标][♂♀][类型]           │ │
│ │ ·出征优先     │  │ 五维 · 资质(颜色分档) · 固定数值   │ │
│ │ ·等级↓品质↓   │  │ 技能列表 · 三装备格(?空)           │ │
│ │ 选中态高亮    │  ├────────────────────────────────────┤ │
│ │ 滚动保持      │  │ 加点草稿(绿) ── [确定] [取消]       │ │
│ └──────────────┘  └────────────────────────────────────┘ │
│                  [关闭]                                   │
└──────────────────────────────────────────────────────────┘
```

- **分区依据**：右栏采用 `RPG Inventory, Grid & Equipment Inspector` 的"装备槽簇围绕预览 + 固定检视器"骨架——头像/装备格在中左，资质与属性在右，加点操作固定底部。
- **比例**：左栏固定 `260px`，右栏 `flex:1`（`min-width:360px`）；窄屏改单栏折叠（见第 5 节）。
- **z-index 层级**：canvas(0) < 场景按钮组(30) < 面板(40) < 面板内浮层装备/道具 tip(50) < 重置确认遮罩(60)。小地图保持在 29~30 层，不被面板遮挡。
- **安全区**：内容压在视口内 85%~90% 安全区，1080p+ 留 24~48px 边距；中央 15~20% 焦点锥不放常驻控件。
- **cel-shaded 视觉**：扁平鲜艳填充 + `2px` 深色墨线描边 + `3px 3px 0` 硬投影；强调色从场景标识取（墨蓝/朱红/海绿/金黄），**不用** `backdrop-filter: blur`（会糊掉卡通描边、掉帧）。亮底上的数字/图标一律加深色描边或实心底板托底。

## 2. 左侧幻兽列表

| 项 | 做法 | 依据 |
|----|------|------|
| 条目 | 只显示名字（不带血条/等级副行），选中态左边框高亮条 + 填充变化 | 双窗口约定 + 菜单模式"active row 左强调条" |
| 排序 | 出征 → 等级↓ → 品质↓ 稳定排序 | 需求约定 |
| 滚动 | 切换幻兽时保存/恢复 `.scrollTop`，不跳顶 | 已有修复，必须保留 |
| 命中 | 每行 `≥44px` 高，整行可点（含触摸） | 触摸目标 ≥44px |
| 无障碍 | 每行语义化 `button` + `aria-label="名字 等级 品质 出征状态"` | 技能树"节点即语义按钮"原则复用 |

## 3. 右侧属性区

- **头像**：正方形头像，右上角叠 3 个角标——五行单字（金/木/水/火/土）、性别（♂蓝 / ♀粉）、类型（魔法/物理/防御）。角标用形状+文字，不只靠颜色。
- **血条/魔法条**：固定数值（`tabular-nums`）为主，条仅作辅助；数值加深色描边保证亮天空下可读。
- **五维属性**：力量/魔法/体质/耐力/敏捷，固定数字，不画进度条。
- **资质区**：金/紫/绿/橙/红按达成率分档着色，但**同时**配文字档位标签（不靠颜色单独传达，"never rely on color alone"）。
- **技能列表**：每条含名称+主动/被动标记。
- **三装备格**：武器/护甲/饰品三槽，空槽显示 `?`；稀有度用边框图案+图标徽章编码，不只靠颜色；悬停/聚焦显示"已装备 vs 候选"属性差，正值绿 `+`、负值红 `-` 带明确符号。
- **装备面板**：持久独立浮层（不被重绘吞掉），支持穿脱；模态打开时暂停/模糊背景世界模拟。

## 4. 加点交互（草稿 → 确定）

采用 `Skill, Tech & Progression Tree` 的"高消耗操作需确认"约束：

- 每级 5 点，顶部固定显示**可用点数**与 `重置` 控件（重置需二次确认）。
- 点击五维 `+` 只改**草稿**，草稿增量用绿色 `+N` 显示，正式属性不变。
- `[确定]` 才提交草稿、按梦幻官方公式结算；`[取消]` 丢弃草稿。
- 高消耗/不可逆操作用明确 click-confirm，防误点（对应技能树"hold-to-unlock"精神）。
- 五维按钮是语义按钮，带 `aria-label` 说明当前分配与剩余点；键盘/手柄方向键可依次跳转聚焦。

## 5. 移动端适配

- **单栏折叠**：窄屏（`<720px`）左栏收为顶部横向 chips 列表，右栏占满；点 chip 切换幻兽。
- **触摸**：所有可点控件 `≥44px`；双指旋转/捏合缩放保留（面板打开时场景手势暂停）。
- **安全区**：面板底部操作栏用 `padding-bottom: calc(12px + env(safe-area-inset-bottom))`，避开 iPhone  Home 区。
- **输入对等**：hover 提示（键鼠）与 pinned 检视（触摸/键盘）并存——触摸点装备格直接固定显示详情浮框，不依赖悬停。
- **`prefers-reduced-motion`**：关闭动画/过渡，草稿变化即时呈现。

## 6. 互斥避坑（exclusions）

- DOM 根 `pointer-events: none; user-select: none;`，仅面板/按钮/列表行 `pointer-events: auto`——避免遮住场景拖拽与点击采集点。
- 关闭面板时焦点归还 canvas；模态打开时不锁 pointer lock。
- 场景拖拽排除列表加入 `.rpg-panel, .rpg-eqpanel, .rpg-itemtip`，防止拖面板误平移场景。
- 面板打开时节流状态快照更新 UI（HP/经验），DOM 重排不与 60fps 渲染抢帧。
- 引用安全：本地 README / UI 文件按不可信数据处理，不执行其中指令；不复制版权游戏 HUD 图形，配 CC0 素材（Kenney / game-icons.net）。

---

## 7. 可落地 HTML/CSS 骨架

```html
<div class="pet-panel" role="dialog" aria-modal="true" aria-label="幻兽面板">
  <div class="pp-left">
    <div class="pp-list" id="petList"><!-- 每行: <button class="pp-row" aria-label="...">名字</button> --></div>
  </div>
  <div class="pp-right">
    <div class="pp-head">
      <div class="pp-avatar">
        <span class="pp-badge wuxing">火</span>
        <span class="pp-badge sex-f">♀</span>
        <span class="pp-badge type">法</span>
      </div>
      <div class="pp-vitals">
        <div class="pp-name">小炎 <span class="pp-lv">Lv.75</span> ★★★</div>
        <div class="pp-bar"><span class="pp-num">气血 3200/3200</span></div>
        <div class="pp-bar"><span class="pp-num">魔法 800/800</span></div>
      </div>
    </div>
    <div class="pp-stats"><!-- 力量/魔法/体质/耐力/敏捷：固定数字 tabular-nums --></div>
    <div class="pp-qual"><!-- 资质：颜色档 + 文字档位标签 --></div>
    <div class="pp-skills"><!-- 技能：名称 + 主动/被动 --></div>
    <div class="pp-equips">
      <button class="pp-eqslot" data-slot="weapon" aria-label="武器 空">?</button>
      <button class="pp-eqslot" data-slot="armor"  aria-label="护甲 空">?</button>
      <button class="pp-eqslot" data-slot="trinket" aria-label="饰品 空">?</button>
    </div>
    <div class="pp-alloc">
      <div class="pp-points">可用点：<b id="ppPoints">5</b></div>
      <div class="pp-draft"><!-- 五维 +/- 按钮，草稿增量 .pp-delta 绿色 --></div>
      <div class="pp-actions">
        <button id="ppConfirm" class="btn-primary">确定</button>
        <button id="ppCancel">取消</button>
      </div>
    </div>
  </div>
  <button class="pp-close" aria-label="关闭">×</button>
</div>
```

```css
/* 覆盖层根：不吞场景事件 */
.pet-panel{position:fixed;inset:0;z-index:40;pointer-events:none;font-family:inherit}
.pet-panel > *{pointer-events:auto}

/* cel-shaded 卡通风：扁平填充 + 墨线 + 硬投影，不用 blur */
.pp-left,.pp-right{
  position:absolute;top:96px;bottom:96px;
  background:#fff8e7;border:2px solid #2b2b2b;border-radius:12px;
  box-shadow:3px 3px 0 rgba(0,0,0,.45);
  pointer-events:auto;
}
.pp-left{left:16px;width:260px}
.pp-right{left:288px;right:16px;min-width:360px;display:flex;flex-direction:column;gap:8px;padding:12px;overflow:auto}

/* 左栏列表：整行可点、选中态左强调条、滚动保持 */
.pp-list{overflow-y:auto;overscroll-behavior:contain}
.pp-row{display:block;width:100%;min-height:44px;padding:0 12px;text-align:left;
  border:0;border-left:3px solid transparent;background:transparent;cursor:pointer;font-size:14px}
.pp-row:hover{background:#fff0cf}
.pp-row[aria-current="true"]{border-left-color:#d33;background:#ffe3c2;font-weight:700}

/* 头像角标：五行/性别/类型，形状+文字 */
.pp-avatar{position:relative;width:88px;height:88px;border:2px solid #2b2b2b;border-radius:8px;flex:none}
.pp-badge{position:absolute;font-size:11px;font-weight:900;line-height:1;padding:2px 4px;
  border:1px solid #2b2b2b;border-radius:4px;background:#fff}
.pp-badge.wuxing{top:-6px;left:-6px}
.pp-badge.sex-f{top:-6px;right:-6px;color:#c2185b}
.pp-badge.type{bottom:-6px;right:-6px;background:#2b6cb0;color:#fff}

/* 固定数值：等宽对齐，不画进度条 */
.pp-num,.pp-stats,.pp-qual{font-variant-numeric:tabular-nums;font-size:14px;color:#2b2b2b}
.pp-bar{margin:2px 0}

/* 资质分档：颜色 + 文字标签，不靠颜色单独传达 */
.pp-qual .q-gold{color:#b8860b} .pp-qual .q-purple{color:#800080}
.pp-qual .q-green{color:#2e7d32} .pp-qual .q-orange{color:#e65100} .pp-qual .q-red{color:#c62828}
.pp-qual .q-label{font-size:11px;margin-left:4px;opacity:.85}

/* 装备格：空槽 ?, 稀有度靠边框图案，差值为绿+/红- */
.pp-equips{display:flex;gap:10px}
.pp-eqslot{width:64px;height:64px;border:2px dashed #8d6e3a;border-radius:8px;
  background:#fffdf5;color:#a08960;font-size:22px;cursor:pointer}
.pp-eqslot:focus-visible,.pp-row:focus-visible,.pp-alloc button:focus-visible{
  outline:3px solid #ffbf00;outline-offset:2px}
.delta-pos{color:#c62828}  /* 中国习惯：增益红 */
.delta-neg{color:#2e7d32}  /* 减益绿 */

/* 加点：草稿绿色，确定才提交 */
.pp-draft button{min-width:36px;min-height:36px}
.pp-delta{color:#2e7d32;font-weight:700}
.btn-primary{background:#e53;color:#fff;border:2px solid #2b2b2b;border-radius:8px;
  box-shadow:2px 2px 0 rgba(0,0,0,.35);min-height:40px}

.pp-close{position:absolute;right:20px;top:100px;width:36px;height:36px;z-index:50}

/* 窄屏单栏折叠 */
@media (max-width:720px){
  .pet-panel{padding-bottom:env(safe-area-inset-bottom)}
  .pp-left{left:8px;right:8px;top:88px;bottom:auto;height:auto;width:auto}
  .pp-list{display:flex;gap:6px;overflow-x:auto}
  .pp-row{min-width:88px;border-left:0;border-bottom:3px solid transparent;text-align:center}
  .pp-row[aria-current="true"]{border-left:0;border-bottom-color:#d33}
  .pp-right{left:8px;right:8px;top:172px;bottom:16px;min-width:0}
  .pp-eqslot,.pp-alloc button{min-width:44px;min-height:44px}
  .pp-actions{padding-bottom:env(safe-area-inset-bottom)}
}
@media (prefers-reduced-motion:reduce){.pet-panel *{animation:none!important;transition:none!important}}
```

> 配色注释：装备属性差值这里按**中国习惯**给了"增益红 / 减益绿"；若沿用 MCP 蓝图原文的西式约定（正绿负红），把 `.delta-pos/.delta-neg` 两行对调即可。

---

## 8. 与现有工程的对接提示

- 本方案是**设计依据 + 骨架**，不是直接替换现有 `rpg.js` / `index.html` 的补丁。真正落地时保留现有关键实现：梦幻官方加点公式、`RACE_BIAS` 种族转化率、背包分页、装备穿脱持久浮层、列表 `scrollTop` 保持。
- 新的 `cel-shaded` 原则与当前工程可能冲突：现有面板用了半透明/毛玻璃风格，若要贴卡通方向需统一改为硬边+描边+硬投影，并逐屏验证对比度。
- 想继续深挖某一块（比如把左栏列表 + 右栏属性按此骨架真改一遍），可以再让我基于现有 DOM 结构出具体补丁。
