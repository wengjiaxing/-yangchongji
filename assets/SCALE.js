/* =========================================================================
   SCALE.js — 全局比例唯一真源 / single source of truth
   -------------------------------------------------------------------------
   全项目只有这一套尺寸标准：所有实体的高度都定义为「世界 Y 轴高度」，
   单位是世界单位，基准 1 个成年人身高 = 16 世界单位 = 地图 1 格 (T=16)。

   禁止在 scene3d.js / rpg.js / g3d-demo.js 写死任何实体尺寸或兜底数字。
   3D 模型用 fitModel(obj, SCALE.<key>) 缩放到标准高度，脚底对齐 y=0。
   面片（billboard）同样用 SCALE.world.<key> 作为标称高度，再乘
   SCALE.spriteHeight() 换算成沿 camera.up 的平面长度，使它与真 3D 建筑
   在 38° 俯角下的屏幕投影完全等价。素材导入前自动裁掉透明留白并按可见
   主体归一化，不再依赖任何手调倍率。
   ========================================================================= */
(function (global) {
  'use strict';
  var UNIT = 16;                    // 1 人高 = 1 格 = 16 世界单位
  var PITCH_DEG = 38;               // 相机俯角（锁死，与 scene3d.js 共用）
  var FOV = 42;                     // 相机视场角
  var spriteCos = Math.cos(PITCH_DEG * Math.PI / 180);

  // 相对「成年人高」的倍数 —— 唯一尺寸表
  var ratio = {
    human:     1.00,   // 成年主角 / 成年 NPC
    child:     0.80,   // 小孩 NPC
    pet:       0.44,   // 猫 / 狗
    bug:       0.38,   // 场景里飞的虫
    grassTuft: 0.30,   // 地面草丛
    flower:    0.40,   // 地面野花
    bush:      0.60,   // 地面灌木
    fern:      0.60,   // 蕨丛
    rock:      0.50,   // 岩石
    house:     2.50,   // 单层民居
    bigHouse:  3.10,   // 双层 / 大宅
    hall:      2.75,   // 师门大殿
    church:    4.00,   // 钟楼 / 地标
    tree:      2.75,   // 成年桂花树
    bamboo:    3.00    // 竹子
  };

  var world = {};
  Object.keys(ratio).forEach(function (k) { world[k] = Math.round(UNIT * ratio[k] * 100) / 100; });

  // 同类物体的微小高度变化，全部以 ratio 表示（严禁写死绝对值）
  var variance = {
    houseStep:   0.04,  // 民居 2.50 / 2.54 / 2.58 倍人高
    treeStep:    0.08,  // 桂花树 2.75 / 2.83 / 2.91 / 2.99 倍人高
    bambooRand:  0.50,  // 竹子 3.00 ~ 3.50 倍人高
    fernRand:    0.40,  // 蕨丛 0.60 ~ 1.00 倍人高
    rockStep:    0.06,  // 岩石 0.50 / 0.56 / 0.62 倍人高
    flowerRand:  0.12,  // 野花 0.40 ~ 0.52 倍人高
    grassTuftRand: 0.10, // 草丛 0.30 ~ 0.40 倍人高
    bushRand:    0.10   // 灌木 0.60 ~ 0.66 倍人高
  };

  var S = {
    UNIT: UNIT,
    ratio: ratio,
    world: world,
    variance: variance,
    plinth: 2.5,                         // 3D 建筑地基高度（世界单位）
    tile: { px: 16, world: 2 * UNIT },   // 16px 像素 tile = 32 世界单位 = 2 格
    camera: { pitchDeg: PITCH_DEG, fov: FOV },
    spriteCos: spriteCos,
    // 把世界 Y 轴高度换算成朝向相机面片的平面长度：
    // 真 3D 竖线在 camera.up 上的投影 = h × cos(pitch)，
    // 面片沿 camera.up 方向与屏幕 1:1，故 planeH = h / cos(pitch)。
    spriteHeight: function (worldH) { return worldH / spriteCos; },
    npc: {                               // 店面 NPC 配件（相对人高）
      signSize: 1.00,                    // 招牌边长 = 1 人高
      signY: 2.60,                       // 招牌中心离地高度
      ringRadius: 1.50,                  // 交互光环外半径
      ringInner: 1.28,                   // 交互光环内半径
      ringY: 0.12
    },
    move: {
      stickSpeed: UNIT * 5.5,            // 摇杆满推 ≈ 88 世界单位/秒
      clickStep: 1.8                     // 点击移动每帧步长
    }
  };
  // 兼容简写：SCALE.human === 16, SCALE.house === 40 ...
  Object.keys(world).forEach(function (k) { S[k] = world[k]; });

  global.SCALE = S;
})(window);
