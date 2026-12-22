# 《养虫记》比例标准（SCALE）

> 一句话：**1 个成年人身高 = 16 世界单位 = 地图 1 格（T=16）**。
> 全项目只有一份尺寸标准：`assets/SCALE.js`。所有实体高度都定义为「世界 Y 轴高度」，代码里禁止再写死尺寸数字、兜底值或手调倍率，一律从 `SCALE.world` 派生。

## 为什么统一成一套口径

旧版同时存在「世界高度」和「billboard 屏幕视觉校准值」两套数字：真 3D 建筑沿世界 Y 轴、经 38° 俯角投影压缩 `cos38°≈0.788`；朝向相机的面片沿 `camera.up` 投影 1:1。同样标称 40，面片看起来比真 3D 高约 27%。再加上 PNG 透明留白未裁、各文件写死尺寸和兜底值，导致每次修一边就破坏另一边。

现在统一为：**唯一高度表 + 显式投影换算 + 素材自动裁边**。

## 标准比例表（世界 Y 轴高度）

基准 `UNIT = 16`，`world = UNIT × ratio`。

| 实体 key | 相对人高 ratio | 世界单位 world | 说明 |
|---|---|---|---|
| `human` | 1.00 | 16 | 成年主角 / 成年 NPC（店面 NPC 总高严格 16） |
| `child` | 0.80 | 12.8 | 小孩 NPC |
| `pet` | 0.44 | 7.04 | 猫 / 狗 |
| `bug` | 0.38 | 6.08 | 场景飞虫 |
| `grassTuft` | 0.30 | 4.80 | 地面草丛 |
| `flower` | 0.40 | 6.40 | 地面野花 |
| `bush` | 0.60 | 9.60 | 地面灌木 |
| `fern` | 0.60 | 9.60 | 蕨丛 |
| `rock` | 0.50 | 8.00 | 岩石 |
| `house` | 2.50 | 40.00 | 单层民居（含 2.5 地基，±微变见 `variance`） |
| `bigHouse` | 3.10 | 49.60 | 双层 / 大宅 |
| `hall` | 2.75 | 44.00 | 师门大殿 |
| `church` | 4.00 | 64.00 | 钟楼 / 地标 |
| `tree` | 2.75 | 44.00 | 成年桂花树 |
| `bamboo` | 3.00 | 48.00 | 竹子 |

同类微变只写在 `SCALE.variance`（以 ratio 表示），不得在业务代码里写绝对值。地砖规格 `SCALE.tile = { px: 16, world: 32 }`（16px 贴图覆盖 32 世界单位 = 2 格）。相机 `pitchDeg = 38`、`fov = 42` 同样锁在 `SCALE.camera`。

## 面片与真 3D 的投影等价

真 3D 竖线在 `camera.up` 上的投影为 `h × cos(38°)`，而面片沿 `camera.up` 与屏幕 1:1。因此面片平面长度统一由 `SCALE.spriteHeight(worldH) = worldH / cos(38°)` 换算：

```js
var planeH = SCALE.spriteHeight(SCALE.world.tree); // 44 / cos38° ≈ 55.83
new THREE.PlaneGeometry(planeH * aspect, planeH);
```

`faceSprite()` 按 `camera.up` 把底边推回世界锚点 `(ax, az)`，保证脚底贴地、旋转镜头不歪。素材加载时 `cropAlpha()` 自动裁掉透明留白，`aspect` 取**可见主体**的宽高比，不再依赖 `treeMul` 之类补偿倍率。

## 出图 / 建模工作流

1. **先查表，再出图**：新物体先在 `SCALE.ratio` 确定 key 与倍数，没有对应 key 不许开始生成。
2. **prompt 带比例锚点**：如『单层小屋，高度为成人的 2.5 倍，正面平视，脚/地基在图片底边』。
3. **透明底、主体居中、脚贴底边、无边框无文字**；即便留白不同，导入时也会自动裁边归一化。
4. **3D 模型**：用几何顶点算包围盒后 `fitModel(obj, SCALE.<key>)` 等比缩放到标准高度，脚底对齐 `y=0`。
5. **截图与契约核对**：运行 `node tools/verify-scale-contract.js`，校验全场景人/房/树/NPC/地砖/面片换算是否全部同源、零失配。

## 新增实体的步骤

1. 在 `SCALE.js` 的 `ratio` 里加一行（倍数按现实比例 + 俯视可读性定）。
2. `world` 自动算出高度，同类微变加到 `variance`。
3. 把这张表同步加一行。
4. 出图按上面的 prompt 规范；3D 导入用 `fitModel`，面片用 `SCALE.spriteHeight`。
5. 跑 `verify-scale-contract.js` 并截图核对新物体与旁边已知物体的视觉比例。
