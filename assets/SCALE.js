/* =========================================================================
   SCALE.js — 全局比例标准（唯一真源 / single source of truth）
   -------------------------------------------------------------------------
   规则：任何实体（角色 / 建筑 / 植被 / 虫子）的高度都必须从这里派生，
   禁止在 scene3d.js / g3d-demo.js / index.html 里再写死尺寸数字。

   基准：1 个成年人身高 = 16 世界单位 = 地图上的 1 格（T = 16）。
   所有 ratio 是「相对成年人高」的倍数，world 值 = UNIT × ratio。

   出图 / 建模规范见 SCALE.md。导入 3D 模型后统一用
   fitModel(obj, SCALE.<key>) 缩放到对应的 world 值。
   ========================================================================= */
(function (global) {
  'use strict';
  var UNIT = 16; // 1 人高 = 16 世界单位 = 1 格

  // 相对「成年人高」的倍数 —— 这才是标准的核心
  var ratio = {
    human: 1.0,     // 成年主角 / 成年 NPC
    child: 0.8,     // 小孩 NPC
    pet: 0.44,      // 猫 / 狗
    bug: 0.38,      // 场景里飞的虫
    house: 2.5,     // 单层民居
    bigHouse: 3.1,  // 双层 / 大宅
    church: 4.0,    // 教堂地标
    tree: 2.75,     // 成年桂花树
    bamboo: 3.0,    // 竹子
    fern: 0.6,      // 蕨丛
    rock: 0.5       // 岩石
  };

  var S = { UNIT: UNIT, ratio: ratio, world: { human: UNIT } };
  Object.keys(ratio).forEach(function (k) {
    if (k !== 'human') S.world[k] = Math.round(UNIT * ratio[k] * 10) / 10;
  });
  // 兼容简写：SCALE.human === 16, SCALE.house === 40 ...
  Object.keys(S.world).forEach(function (k) { S[k] = S.world[k]; });

  // 2.5D 面片（billboard）系统：
  // plane 尺寸受「近大远小」透视 + 立绘四周留白影响，其数值是屏幕视觉校准值，
  // 并不等于世界单位。这里保留既有视觉数值作为唯一真源，避免改动已调好的主场景。
  // 全量切换到真 3D 后，billboard 这组会废弃，统一使用上面的 world 值。
  // 面片场景的视觉校准值（全量转真 3D 后废弃这组，统一用 world）。
  // 主角/房子/教堂一律从 world 标准派生，保证与 g3d 样板、SCALE.md 完全一致。
  S.billboard = {
    humanBase: 38, humanStep: 2,   // 房 38/40/42，围绕标准 40 微变（不再 30/34/38 忽大忽小）
    houseMul: 1.0,                 // 标准房高不再额外放大
    treeBase: 34, treeStep: 4, treeMul: 1.45,
    bambooBase: 42, bambooRand: 16,
    fernBase: 9, fernRand: 7,
    rockBase: 10, rockStep: 3,
    bug: 11,
    hero: S.world.human,           // 主角 = 标准人高 16，与 g3d 样板一致（原写死 46）
    church: S.world.church         // 教堂 = 标准地标 64（原写死 52）
  };

  // 玩家移动手感（世界单位/秒）—— 也纳入单一真源，调这里一处即可，禁止在 scene3d.js 写死。
  // 满推速度按「每秒几个身位」理解：stick.speed = 身位数 × UNIT；原 210≈13 身位/秒偏快。
  S.move = {
    stickSpeed: UNIT * 5.5,   // 摇杆满推 ≈ 88 单位/秒（原 210，降约 58%），轻推按比例更慢
    clickStep: 1.8            // 点击移动每帧步长（原 3.2），距离短、走得慢（按帧，非 dt）
  };

  global.SCALE = S;
})(window);
