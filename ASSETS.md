# 🎨 养虫记 · 美术资源方案

> 调研日期：2026-12-08
> 结论先行：**GitHub 上没有"现成的养虫游戏美术包"**。能免费用的是通用 CC0 素材（场景装饰、UI、图标），但昆虫主角必须靠 AI 生成——这正是它最值钱、最需要风格统一的部分。

---

## 一、能不能从 GitHub 直接拿素材用？

### 能，但要分三类看

| 资源类型 | GitHub 能否找到 | 授权 | 用法 | 建议 |
|---|---|---|---|---|
| **场景装饰**（树/石头/房屋/田地/水塘） | ✅ 有，且质量高 | CC0 可商用 | 直接下载 PNG 用 | **推荐用** |
| **UI 图标 / 按钮 / 边框** | ✅ 有 | CC0 可商用 | 直接用 | **推荐用** |
| **动物图标**（含昆虫吗？） | ⚠️ 有动物包，但**没有昆虫** | CC0 | 猫狗熊鸟等，无蝴蝶蜻蜓 | 不适用 |
| **昆虫主角**（36 种蝴蝶/蜻蜓/甲虫） | ❌ 没有成套资源 | — | 必须 AI 生成 | **AI 生成** |

一句话：**场景和 UI 可以白嫖现成的，虫子得自己生。**

---

## 二、推荐的 CC0 素材源（可直接商用、无需署名）

### 1. Kenney 素材库（最靠谱）
- **GitHub 仓库**：https://github.com/shorepine/kenney （镜像整理版，带分类目录）
- **官网**：https://kenney.nl
- **授权**：CC0 1.0（Creative Commons Zero）— 可个人/教育/商业使用，**署名非强制**（署名 Kenney 是礼貌，不是义务）
- **授权原文**：`LICENSE.txt` 明确写着 "You can use this content for personal, educational, and commercial purposes."

**对本项目有用的包**（都在 `2d/` 目录下）：

| 包名 | 用途 | 匹配度 |
|---|---|---|
| `Isometric Nature` | 等距视角的树/石头/灌木/地形块 | ⭐⭐⭐ 完美匹配 2.5D 场景 |
| `Isometric Medieval Town` | 等距房屋建筑 | ⭐⭐⭐ 乡村房屋可用 |
| `Tiny Farm` | 农场/田园小物件 | ⭐⭐ 菜园/稻田装饰 |
| `Foliage Pack` | 植物叶片 | ⭐⭐ 幼虫喂食的叶子 |
| `Particle Pack` | 粒子特效 | ⭐⭐ 光效背板可用 |
| `UI Pack`（`ui/` 目录） | 按钮、面板、图标 | ⭐⭐⭐ 界面美化 |

### 2. 昆虫素材的新发现（2026-12-08 补充）

之前说"没有成套昆虫素材"，深入搜 itch.io / OpenGameArt 后**部分修正**——有几个可直接商用的昆虫包：

| 素材 | 平台 | 授权 | 内容 | 适用性 |
|---|---|---|---|---|
| **Beowulf's Insects Pixel Art Pack** | itch.io | 可商用/免费项目（禁转售、禁印刷品） | 100 种昆虫像素图标，32/64/128px 三种尺寸 | ⭐⭐⭐ 图鉴小图标很合适；静态无动画 |
| **Animated Butterflies** | itch.io | **CC0**，免署名 | 26 只蝴蝶，160px，20 帧动画，含 Colorized/Retro 版 | ⭐⭐⭐ 蝴蝶成虫可直接用或做风格参考 |
| **Bees and butterflies** | itch.io | 可商用，免署名（禁转售/NFT） | 蜜蜂/蜻蜓/苍蝇 16px 四帧动画 | ⭐⭐ 小尺寸场景点缀 |
| 16x16 Flies | OpenGameArt | **CC0** | 苍蝇飞行动画 | ⭐ 场景装饰 |

> ⚠️ 注意：这些是**像素风**，和 Kenney 的 Q 版矢量风不完全统一。建议要么整体走像素风，要么只拿来做图鉴小图标、主角仍用 AI 生成。

### 3. 其他来源（谨慎）
- **itch.io** 上有大量 CC0 像素素材，但授权标注混乱，逐个确认才敢商用
- **OpenGameArt.org** 同样需按素材看授权（CC0 / CC-BY / GPL 混杂）
- **不建议**：从随机 GitHub 仓库抓来路不明的素材——商用游戏一旦被追责版权，损失远大于省下的时间

---

## 三、为什么昆虫主角必须 AI 生成

1. **没有现成资源**：搜遍 GitHub，没有 36 种昆虫的成套可商用美术（蝴蝶/蜻蜓/甲虫/蛾，还要分地域型）
2. **风格必须统一**：Q 版可爱向是用户已确认的方向，AI 生成可以锁定同一风格提示词，保证 36 只虫看起来是一家
3. **揭晓时刻是核心价值**：破茧而出的那一刻是游戏高潮，昆虫图必须精致且有辨识度——这正是值得花 token 的地方
4. **地域型差异的实现**：换色/局部调整即可，AI 生成一张底图后程序化变色，比找素材更可控

**AI 美术规划**（后续执行）：
- 虫卵：2–3 套共用（玩家分不清）
- 幼虫：3 套（毛毛虫 / 蛴螬 / 水虿）
- 蛹：1 套通用 + 少量变体
- **成虫：36 种独立生成**（揭晓时刻的全部价值，不省）
- 风格锁定：Q 版可爱向，扁平/几何容错高

---

## 四、当前原型为什么还用 emoji

灰盒阶段的**故意选择**：
- 用 emoji（🦋🪲✨）和 CSS 像素点阵代替美术，是为了先验证玩法
- 玩法不成立就换素材 = 白干；玩法成立了再贴皮，投入才有回报
- 现在原型已验证核心循环好玩，进入"贴皮"阶段的时机由用户决定

---

## 五、素材接入的版权台账（接入时填写）

接入任何素材时在此登记，避免日后忘记来源：

| 素材 | 来源仓库/URL | 授权 | 接入文件 | 接入日期 |
|---|---|---|---|---|
| 菜园场景图 caiyuan.jpg | AI 生成（本项目内生成） | 项目自有 | `assets/spots/` | 2026-12-08 |
| 稻田场景图 daotian.jpg | AI 生成 | 项目自有 | `assets/spots/` | 2026-12-08 |
| 老墙根场景图 laoqiang.jpg | AI 生成 | 项目自有 | `assets/spots/` | 2026-12-08 |
| 池塘边场景图 chitang.jpg | AI 生成 | 项目自有 | `assets/spots/` | 2026-12-08 |
| 灌木丛场景图 guanmu.jpg | AI 生成 | 项目自有 | `assets/spots/` | 2026-12-08 |
| 竹子 billboard bamboo.png | AI 生成（本项目内生成） | 项目自有 | `assets/nature/`，`scene3d.js` | 2026-12-10 |
| 桂花树 billboard osmanthus.png | AI 生成 | 项目自有 | `assets/nature/`，`scene3d.js` | 2026-12-10 |
| 蕨丛 billboard ferns.png | AI 生成 | 项目自有 | `assets/nature/`，`scene3d.js` | 2026-12-10 |
| 苔石 billboard rocks.png | AI 生成 | 项目自有 | `assets/nature/`，`scene3d.js` | 2026-12-10 |
| 角色多视角 front/side/back45/back.png | AI 生成（本项目内生成） | 项目自有 | `assets/characters/views/`，`hero-views.js` | 2026-12-10 |
| 角色8方向内嵌像素 hero-views.js | 由上述4视角镜像+编码 | 项目自有 | `scene3d.js` | 2026-12-10 |
| 吉卜力水彩小屋 house.png | AI 生成（本项目内生成） | 项目自有 | `assets/ghibli/`，`?ghibli=1` 样板 | 2026-12-10 |
| 吉卜力围裙女孩 hero.png | AI 生成 | 项目自有 | `assets/ghibli/`，`?ghibli=1` 样板 | 2026-12-10 |
| 吉卜力水彩大树 tree.png | AI 生成 | 项目自有 | `assets/ghibli/`，`?ghibli=1` 样板 | 2026-12-10 |
| 吉卜力云层天空 sky.jpg | AI 生成 | 项目自有 | `assets/ghibli/`，`?ghibli=1` 样板 | 2026-12-10 |
| 角色真背面/侧面 front/back/side.png | AI 生成（以正面图为参考图生图，保证同角色） | 项目自有 | `assets/ghibli/views/`，`tools/process-ghibli-views.js` 抠底+统一脚底 | 2026-12-10 |
| 吉卜力子场景插画 5 张（菜园/稻田/老墙/池塘/灌木） | AI 生成 | 项目自有 | `assets/ghibli/spots/`，`tools/process-ghibli-spots.js` 裁水印 | 2026-12-10 |
| 吉卜力建筑变体 house1~3.png | AI 生成 | 项目自有 | `assets/ghibli/houses/`，`tools/process-ghibli-houses.js` 抠底 | 2026-12-10 |

### 已接入：角色8方向行走（2026-12-10）

点击地面移动 + 8 方向转身。原来主角只有背影一张、且绑在镜头中心随拖动滑行。

- `assets/characters/views/raw/`：AI 原始生成图（浅灰底 + 水印，不用于游戏）
- `tools/process-views.js`：泛洪抠背景（正面用饱和度法、侧面/斜背/背面用颜色距离法），统一 112×150、脚底对齐
- `assets/characters/views/{front,side,back45,back}.png`：4 个透明底基础视角
- `tools/embed-views.js`：4 视角 + 水平镜像拼出 8 方向，编码为内嵌 RGBA → `assets/characters/hero-views.js`（704KB）
- `scene3d.js`：8 方向精灵组，每方向 4 帧程序化迈步；`player` 与 `cam` 解耦——左键点地面 raycast 设 `moveTarget` 角色走过去、镜头平滑跟随；拖动只平移镜头角色不动；右键旋转、热点点击保持

### 已接入：2.5D 自然素材（2026-12-10）

参考微信视频号里 **Pure Nature 2 : Asian Valley**（Unity 付费插件，未采用）的竹林/山谷氛围，
用本项目 AI 生成的 4 张透明底素材重做，规避付费/盗版授权风险。

- `assets/nature/raw/`：AI 原始生成图（带白底/棋盘格 + 右下角水印，不用于游戏）
- `tools/process-nature.js`：Edge + Canvas 统一抠背景（按饱和度软阈值）、去水印、裁边、缩放到 384px
- `assets/nature/{bamboo,osmanthus,ferns,rocks}.png`：处理后的透明底 billboard，合计约 690KB
- `scene3d.js`：加载时用 `texture.needsUpdate = true` 触发 GPU 上传（否则不显示）；
  低模树/竹竿/灌木已移除，改由这 4 张素材在同一批坐标上重建，风格统一为绘本风；蕨类避开石板路。

### 已接入：AI 生成的子场景插画（2026-12-08）

`assets/spots/*.jpg` 共 5 张，用于采集点特写场景背景。处理流程：

1. AI 生成 1536×1024 PNG（右下角带"AI生成"水印）
2. `tools/process-spots.js` 裁掉底部 110px 水印区 + 缩到 1100px 宽 + JPEG 压缩（每张 ~200KB）
3. 网页里作为 `background-image` + `cover` 使用，配 `artDrift` 缓慢推镜动画

> 注意：这几张图是**这一版灰盒的氛围图**，正式版若要统一画风，建议整批重生成（同一提示词模板 + 统一色板），或改为手绘/外包。

> 规则：只接 CC0 或明确允许商用的素材；CC-BY 需在游戏内署名；GPL 等传染性授权不用于商业游戏。

---

## 六、v0.8 美术重做的真实调研记录（2026-12-08）

用户要求「像宝可梦/FC 重装机兵那样有规划的村镇」，并明确要求**去 GitHub 找现成素材拼接**。
这一轮确实去查了，结论如下（不美化）：

### 6.1 查到了什么

用 GitHub Search API（`api.github.com` 可访问）检索 tileset / kenney / town / rpg 等关键词，可用仓库：

| 仓库 | 内容 | 授权 | 能不能商用 |
|---|---|---|---|
| `shorepine/kenney` | Kenney 全量素材镜像（2d/3d/icons），含 `2d/Tiny Town`、`2d/RPG Urban Pack`、`2d/Isometric Medieval Town` | Kenney 系列为 **CC0** | ✅ 可商用，无需署名 |
| `iwenzhou/kenney` | 同上，另一份镜像（Art/ 下 5190 个文件） | CC0-1.0 | ✅ |
| `OpenGameArt` LPC 系列 | 大量 16×16 / 32×32 RPG 图块 | CC-BY-SA 3.0 / GPL | ⚠️ 需署名 + 传染性，商业闭源游戏慎用 |
| 各类 "pokemon tileset" 仓库 | GBA 素材拆包 | **任天堂版权** | ❌ 绝对不能商用，微信小游戏上线即侵权下架 |

### 6.2 为什么这一版没直接贴 Kenney 的图

1. **下载通道受限**：本机 `raw.githubusercontent.com` 与 `opengameart.org` 均连不通（TLS 直接失败），只有 `api.github.com` 可用。要拿图只能走 contents API 逐张 base64 下载——`Tiny Town` 是 132 张独立 16×16 PNG，没有打包 atlas，拼接成本高且容易错位。
2. **风格不对味**：Kenney 的 RPG Urban Pack 是"现代城市路面/楼房"，Tiny Town 偏简笔；跟"村镇 + 农田 + 竹林 + 水塘"这套中式乡野需求并不贴，硬拼出来会更像"贴图大杂烩"。
3. **更重要的一点**：用户真正不满的是**"没有规划、方块乱拼"**，而不是"没用外部图"。规划感来自**地块网格 + 道路系统 + 建筑朝向 + 区域分区**，换素材解决不了这个问题。

### 6.3 所以这一版怎么做的

改为**瓦片地图引擎**（`scene2.js`，16px 网格，88×60 格），全部美术由同一套调色板和同一批 sprite 绘制函数生成：

- 主场景与 5 个子场景**共用同一个渲染器** → 风格天然统一，不可能再出现"主场景一个画风、子场景另一个画风"
- 布局先规划后摆件：十字主路 → 中央广场（石板）→ 村北巷两排民居 → 镇商业街 → 晒谷场 → 农田四块 → 池塘 → 竹林小径 → 果园 → 边界树林
- 房子是 3×2 格带院子（栅栏 + 花箱 + 门前小路），店铺带招牌与雨棚，摊位、路灯、井、长椅、界碑按街景节奏摆放

### 6.4 后续想换成真图怎么办

`scene2.js` 里地面与 sprite 都是独立绘制函数，替换路径有两条：

- **只换地面**：把 `groundTile()` 换成 drawImage 画 atlas（Kenney RFC 只需提供 8×8 图块索引）
- **只换建筑**：把 `house()` / `tree()` 换成贴图

需要我先确认素材可下载（放开 raw.githubusercontent 或提供 zip），再动这一层。

---

## 七、v1.0 真实下载与接入记录（2026-12-08）

### 7.1 下载通道实测（不是猜测）

| 站点 | 状态 | 说明 |
|---|---|---|
| `opengameart.org` | ✅ 200 | 本轮刚通，ZIP 可直接下载 |
| `api.github.com` | ✅ 200 | 只能拿到元数据，拿不到图片本体 |
| `raw.githubusercontent.com` | ❌ 000 | 仍不通 |
| `itch.io` | ❌ 000 | **LimeZu 等最细腻的素材在 itch.io，目前拿不到** |
| `kenney.nl` | ❌ 403 | 官网被拒，改从 OpenGameArt 拿同款原包 |

### 7.2 已下载并落盘

| 包 | 文件 | 协议 | 用途 | 结论 |
|---|---|---|---|---|
| Kenney Tiny Town | `assets/vendor/kenney_tiny-town.zip`（182 KB，143 文件） | **CC0-1.0** | 12×11 图集，132 格 16px，含草地/沙地/屋顶/墙体/栅栏/树/井/桶/箱 | ✅ 已接入渲染层 |
| isaiah658's Pixel Pack #1 | `assets/vendor/isaiah658-pixel-pack.zip`（305 KB，335 文件） | **CC0** | 星露谷灵感的 16px 包，9 栋建筑、角色、道具 | ❌ 预览是现代停车场/汽车风，与乡野村镇不符，暂不使用 |

授权注意：CC0 = 可商用、可修改、无需署名。Kenney 原包内 `Visit Kenney.url` 等链接保留，未改动原图。

### 7.3 接入方式（`scene2.js`）

- 图集：`assets/vendor/kenney-tiny-town/Tilemap/tilemap_packed.png`（192×176，12 列 × 11 行，无间距），`kTile(c, idx, …)` 按 `(idx%12)*16, floor(idx/12)*16` 切片
- 已换用 Kenney 图块：**地面**（草 0/1/2、土路/石板 12-15、沙 36-43）、**房屋**（屋顶 53-55/48-51/96-99，墙体 72-75/76-79/88-91，门在 74/78/90）、**水井 104、木桶 107、木箱 106、木牌 83**
- 树/栅栏**保留原程序化绘制**：Kenney 的树是 2×2 组合图块（16/28/31 只是下半块），80/81/82 是横栅栏、59 是竖栅栏；单格贴上去会出现"树枝碎片"，实测已回退
- 图片加载失败时 `kenReady=false`，自动回退到全套程序化绘制，不会白屏

**必须承认的局限**：Kenney 是 3/4 视角、3 色阶的简洁画风，比之前纯代码方块整齐，但**达不到"细腻、有风情"**——草地是亮绿小点重复、土路是大片橙色沙块、房屋只有 2 格高。用户要的那种"宝可梦村镇的温暖细腻感"，Kenney 给不了。

### 7.4 其它可用的素材作者（按风格契合度排序）

| 作者 / 包 | 风格 | 授权 | 获取 | 契合度 |
|---|---|---|---|---|
| **LimeZu** — Serene Village / Farmer's Village / Kitchen and more | 16×16 俯视，公认最细腻温馨，自动拼接地形、动画水面、成片树丛 | 免费商用（itch.io 页面标注） | ❌ itch.io 不通 | ⭐⭐⭐⭐⭐ 最符合"细腻有风情" |
| **0x72** — DungeonTileset II / µFantasy | 16×16 地牢奇幻，角色带行走动画 | CC0 | itch.io / OGA 镜像 | ⭐⭐⭐ 村镇不对味，角色可用 |
| **finalbossblues** — Atlantis / Jungle / Cloud City / Ashlands | SNES 风 16×16 RPG，色彩丰富 | 免费商用 | itch.io | ⭐⭐⭐⭐ 野外/竹林可用 |
| **IndieSquid** — Green Village Isometric | 等距村庄，夏日森林感 | CC0 / CC-BY 3.0 双授权 | ✅ OpenGameArt 可下 | ⭐⭐⭐ 投影与当前引擎不符 |
| **Shade** — PunyWorld Overworld / Puny Characters | 16×16 顶视角，居民精灵完整 | CC0 | ✅ OpenGameArt 可下 | ⭐⭐⭐ 可做 NPC |
| **isaiah658** — Pixel Pack #1 | 16×16 现代乡野，星露谷灵感 | CC0 | ✅ 已下载 | ⭐⭐ 偏现代，汽车/停车场 |
| **LPC（Liberated Pixel Cup）** | 32×32 奇幻 RPG，生态最全 | CC-BY-SA 3.0 | ✅ OpenGameArt | ⭐⭐ 需署名 + 传染性，闭源商用慎用 |
| **任天堂 / 厂商拆包图**（宝可梦、重装机兵） | 原汁原味 | ❌ 有版权 | — | ❌ 绝对不可商用，上线即下架 |

**结论**：想要用户描述的那种"细腻、有风情、不冰冷"的像素村镇，LimeZu 是唯一对症的选择。要接它，需要放开 `itch.io` 下载通道（或提供该素材包的 ZIP）。
