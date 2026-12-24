/* =====================================================================
   养虫记 · RPG 系统（一期系统原型 · 占位素材版）
   ---------------------------------------------------------------------
   完全独立模块：自己的存档 key、自己的 UI、自己的战斗循环。
   只通过 window.__scene3d 读玩家位置、往场景加 Three.js 实体。
   不改动 scene3d.js / index.html 的既有逻辑（仅末尾引入一次）。

   玩法（用户拍板版）：
   - 城市矩形安全区（村子/镇上），进区所有战斗实体停战归位。
   - 5 只出战宠编队跟随；玩家范围内有怪自动出击，攻击后回到玩家身边。
   - 玩家无血条；5 只宠全倒=战败自动回城；野外补给点靠近全队复活。
   - BOSS 死后掉幻兽；钓鱼式捕捉（移动光标 × 范围点击），星级越高越难。
   - 幻兽栏 + 梦幻原版打书（随机覆盖）。
   开关：?rpg=0 整体关闭回退旧玩法。

   所有可调参数集中在下方【配置】区，改一行即全局生效（不写死在逻辑里）。
   ===================================================================== */
(function () {
  'use strict';
  var QP = new URLSearchParams(location.search);
  if (QP.get('rpg') === '0') { window.__rpg = { disabled: true }; return; }
  var THREE = window.THREE;
  // 唯一真源 SCALE.UNIT；仅 ?scene2d=1 旧版回退（不加载 SCALE.js）时保留兼容值
  var T = (window.SCALE && window.SCALE.UNIT) || 16;

  /* ============================ 配置（单一真源） ============================ */
  var KEY = 'yangchongji_rpg_v2';
  var STAR_COLORS = ['#bdbdbd', '#4caf50', '#2196f3', '#9c27b0', '#ffc107', '#ff9800', '#e040fb'];
  var STAR_NAMES  = ['一星', '二星', '三星', '四星', '五星', '六星', '七星'];

  /* ---- 星级 UI：只用 1 个五角星，5 个角各代表 1 星（用户拍板） ----
     1白 / 2绿 / 3蓝 / 4紫 / 5橙（5角全亮、中心空）
     6星：整颗实心变黄；7星：整颗实心变彩色（每角一色）            */
  var STAR_UI = ['#ffffff', '#4caf50', '#42a5f5', '#ab47bc', '#ff9800', '#ffeb3b'];
  var STAR_RAINBOW = ['#e53935', '#ff9800', '#ffeb3b', '#4caf50', '#2196f3'];
  var _starGeo = (function () {
    function pt(R, deg) {
      var a = deg * Math.PI / 180;
      return [(12 + R * Math.cos(a)).toFixed(2), (12 + R * Math.sin(a)).toFixed(2)];
    }
    var out = [], inn = [], i;
    for (i = 0; i < 5; i++) { out.push(pt(10, -90 + i * 72)); inn.push(pt(3.82, -90 + 36 + i * 72)); }
    var s = function (p) { return p[0] + ',' + p[1]; };
    var outline = 'M' + out.map(function (p, k) { return s(p) + 'L' + s(inn[k]); }).join('') + 'Z';
    var triangles = [];
    for (i = 0; i < 5; i++) triangles.push('M' + s(out[i]) + 'L' + s(inn[(i + 4) % 5]) + 'L' + s(inn[i]) + 'Z');
    return { outline: outline, triangles: triangles };
  })();
  function starGlyph(n, size) {
    n = Math.max(1, Math.min(7, n | 0));
    var sz = size || 15, inner = '', i;
    if (n >= 7) {
      for (i = 0; i < 5; i++) inner += '<path d="' + _starGeo.triangles[i] + '" fill="' + STAR_RAINBOW[i] + '"/>';
      inner += '<path d="' + _starGeo.outline + '" fill="#ffeb3b" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>';
    } else if (n === 6) {
      inner = '<path d="' + _starGeo.outline + '" fill="' + STAR_UI[5] + '" stroke="rgba(0,0,0,.35)" stroke-width="1.6" stroke-linejoin="round"/>';
    } else {
      var col = STAR_UI[n - 1];
      for (i = 0; i < n; i++) inner += '<path d="' + _starGeo.triangles[i] + '" fill="' + col + '"/>';
      // 深色描边打底，保证 1 星白色在浅色面板上也看得见
      inner += '<path d="' + _starGeo.outline + '" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="2.6" stroke-linejoin="round"/>' +
               '<path d="' + _starGeo.outline + '" fill="none" stroke="' + col + '" stroke-width="1.5" stroke-linejoin="round"/>';
    }
    return '<svg viewBox="0 0 24 24" width="' + sz + '" height="' + sz +
           '" style="vertical-align:-2px;flex:none" aria-label="' + n + '星">' + inner + '</svg>';
  }
  var RARITY_BONUS = { 1: 0, 2: 1, 3: 2 };
  var BASE_STAR_W = [40, 28, 16, 9, 4, 2, 1];

  // 出战编队：围在玩家身边的固定环形站位（不旋转）
  var FORMATION = [
    { x: -34, z: 16 }, { x: 34, z: 16 }, { x: -46, z: 36 }, { x: 46, z: 36 }, { x: 0, z: 54 }
  ]; // 旧队形保留仅供调试 API 兼容，实际已不用
  var ORBIT_R = 26;                  // 环绕半径（世界单位，约 1.6 格，贴近玩家身边）
  var ORBIT_PHASE = -Math.PI / 2;    // 固定起始角：1 号幻兽在玩家正前方（屏幕上方）
  var PET_SIZE = 12;                 // 出征幻兽体型（由原 18 缩小 1/3）
  var PET_LABEL_GAP = 3;             // 标签相对幻兽顶部的抬高量（贴近头顶）
  // 第 i 只幻兽相对玩家的固定环绕位置（均匀分布，始终围在身边，不转圈）
  function orbitPos(i, total, t, px, pz) {
    var a = ORBIT_PHASE + (i / Math.max(1, total)) * Math.PI * 2;
    return { x: px + Math.cos(a) * ORBIT_R, z: pz + Math.sin(a) * ORBIT_R };
  }
  var TEAM_SIZE = 5;                 // 出战宠数量
  var AGGRO_R = 16 * T;              // 玩家索敌半径（有怪进这个范围，宠出击）
  var ATTACK_R = 5 * T;              // 宠攻击命中距离
  var BOSS_ATK_R = 4 * T;            // BOSS 攻击宠的距离
  var RETURN_EPS = 6;                // 回到编队位的容差
  var FOLLOW_K = 5, CHASE_SPEED = 42, RETURN_SPEED = 52; // 跟随/出击/回位速度系数
  var PET_TELEPORT_R = 20 * T;       // 幻兽离玩家超过此距离 → 直接瞬移到身边归位点（不慢慢跑一大段）
  // 玩家等级上限 = 幻兽满级(150) × 1.5；幻兽比玩家高 10 级就不能出征。
  var MAX_PLAYER_LEVEL = 225;
  var PET_OVERLEVEL_LIMIT = 10;
  function clampPLv(n) { return Math.max(1, Math.min(MAX_PLAYER_LEVEL, Math.round(n || 1))); }
  function canDeployPet(pet) { return !!pet && (pet.level || 1) <= (G.player.level || 1) + PET_OVERLEVEL_LIMIT; }
  // 副本怪物分级：小怪/精英不可捕捉（只掉资源），只有 BOSS 掉可捕捉幻兽；属性按倍率缩放
  var MOB_TIERS = {
    wild:   { name: '野怪', hp: 1.1, atk: .35, size: 30, starAdj: 0,  exp: 1,   coin: 1,   capturable: true,  color: '#e53935' },
    minion: { name: '小怪', hp: .42, atk: .5, size: 20, starAdj: -1, exp: .5,  coin: .5,  capturable: false, color: '#b0bec5' },
    elite:  { name: '精英', hp: .85, atk: .9, size: 27, starAdj: 0,  exp: 1.3, coin: 1.3, capturable: false, color: '#8e24aa' },
    boss:   { name: 'BOSS', hp: 1.7, atk: 1.6, size: 34, starAdj: 1,  exp: 2.2, coin: 2.2, capturable: true,  color: '#ffb300' }
  };
  var waveClearedFor = null;         // 已经提示过「副本清空」的副本 id，避免重复 toast
  var currentWave = 0;               // 副本当前波次（0 起）
  var waveClearDelay = -1;           // 清波后推进下一波的倒计时（秒），-1=未在倒计时

  // 与 scene3d.js 共用的主城规划坐标映射（city-plan-v1：1800×1300 → 世界坐标，统一 0.4）
  var PLAN_S = 0.4;
  function PX(px) { return 26 * T + (px - 900) * PLAN_S; }
  function PZ(py) { return 26 * T + (py - 665) * PLAN_S; }

  // 城市矩形安全区：主城与现代像素规划图城墙一致；镇/田野保持各自区域
  var CITIES = [
    { id: 'village', name: '水乡主城·村', x1: PX(270), z1: PZ(240), x2: PX(1530), z2: PZ(1090) },
    { id: 'town',    name: '山林主城·镇', x1: 55 * T, z1: 21 * T, x2: 71 * T, z2: 37 * T },
    { id: 'field',   name: '田野主城',   x1: 37 * T, z1: 42 * T, x2: 51 * T, z2: 56 * T }
  ];
  var HOME_CITY = { x: 26 * T, z: 26 * T };   // 战败回城落点（中心广场）

  /* ---- 副本系统（用户拍板：三大区域各一个独立主城+副本地图，固定地图+随机刷怪） ----
     区域化副本：每个区域有主城（安全区）与副本刷怪区，场景传送点/副本UI双通道进入。
     进副本后 BOSS 只从该区域虫种池刷新，小地图显示区域名。地图仍是一张，靠分区+传送实现"独立副本"。 */
  var DUNGEONS = [
    { id: 'shui', name: '水乡·荷塘秘境', cityName: '水乡主城', region: 'shui',
      city: { x: PX(1610), z: PZ(470) }, arena: { x: 16 * T, z: 46 * T },
      lv: 1, diff: '普通', daily: 5, rewards: '水系虫种 · 金币 · 装备材料', color: '#4a90e2',
      waves: [{ minion: 4, elite: 1, boss: 0 }, { minion: 3, elite: 1, boss: 0 }, { minion: 2, elite: 1, boss: 1 }] },
    { id: 'shan', name: '山林·幽篁竹海', cityName: '山林主城', region: 'shan',
      city: { x: PX(170), z: PZ(470) }, arena: { x: 68 * T, z: 12 * T },
      lv: 5, diff: '精英', daily: 3, rewards: '山林虫种 · 高阶装备书', color: '#7cb342',
      waves: [{ minion: 4, elite: 2, boss: 0 }, { minion: 3, elite: 2, boss: 0 }, { minion: 2, elite: 2, boss: 1 }] },
    { id: 'tian', name: '田野·金穗麦田', cityName: '田野主城', region: 'tian',
      city: { x: PX(170), z: PZ(940) }, arena: { x: 30 * T, z: 52 * T },
      lv: 10, diff: '困难', daily: 3, rewards: '田野虫种 · 稀有材料', color: '#ffa726',
      waves: [{ minion: 5, elite: 2, boss: 0 }, { minion: 4, elite: 2, boss: 1 }, { minion: 3, elite: 3, boss: 1 }] }
  ];
  var currentDungeon = null;   // 当前所在副本 id（null=野外/主城）
  var nearPortalId = null;     // 玩家靠近的传送门副本 id（场景传送按钮用）
  var nearStoreNpc = null;     // 玩家靠近的店面 NPC（场景店面按钮用）

  // 野外补给点：靠近 → 全队复活。放在村/镇之间与野外道路旁，避开安全区
  var SUPPLIES = [
    { x: 44 * T, z: 26 * T, r: 4.5 * T, name: '田间补给站' },
    { x: 20 * T, z: 44 * T, r: 4.5 * T, name: '池塘补给点' },
    { x: 60 * T, z: 44 * T, r: 4.5 * T, name: '竹林补给点' }
  ];

  // 钓鱼式捕捉参数（按星级 1~7）
  // 统一规则（用户拍板）：所有星级 tries=10 次机会；need=需命中数=星级+1（1★中2次，以此类推）
  // speed=光标往返速度(条宽/秒)，zone=判定区宽度占比：星级越高越快越窄
  var CAPTURE_TRIES = 10;            // 所有星级统一 10 次机会
  // 速度/判定区梯度收敛到可玩区间：判定区经过时间(zone/speed)从 1★约0.64s 递减到 7★约0.16s，
  // 保证高星仍"更快更窄更难"，但不再出现 50ms 低于人类反应极限的不可玩情况。
  var CAPTURE = [
    { need: 2, tries: CAPTURE_TRIES, speed: 0.50, zone: 0.32 }, // 1星：10 中 2
    { need: 3, tries: CAPTURE_TRIES, speed: 0.62, zone: 0.30 }, // 2星：10 中 3
    { need: 4, tries: CAPTURE_TRIES, speed: 0.74, zone: 0.28 }, // 3星：10 中 4
    { need: 5, tries: CAPTURE_TRIES, speed: 0.86, zone: 0.26 }, // 4星：10 中 5
    { need: 6, tries: CAPTURE_TRIES, speed: 0.98, zone: 0.24 }, // 5星：10 中 6
    { need: 7, tries: CAPTURE_TRIES, speed: 1.10, zone: 0.22 }, // 6星：10 中 7
    { need: 8, tries: CAPTURE_TRIES, speed: 1.22, zone: 0.20 }  // 7星彩虹：10 中 8（最严）
  ];
  // 判定容差：向判定区两侧各放宽 zone 宽度的 12%（±约 0.02~0.04 条宽）。
  var HIT_TOLERANCE = 0.12;
  // 反应延迟补偿（关键）：判定不能只看"点击处理器执行那一刻"的光标位置。
  // 人看到绿区→手指按下有约 250~320ms 固有延迟，期间光标一直在移动：
  // 绿区停留时间 1★约640ms、3★约378ms、7★约164ms，所以从3★开始按下去时早已出区 → 误判 Miss。
  // 修法：记录光标最近 REACT_WINDOW 毫秒的轨迹，点击时若该窗口内"曾进入过绿区"即算命中，
  // 精确对应"我看到它在范围内时按下了"。窗口按人类反应时间取值，不会让乱点也中（高星仍需卡准节奏）。
  var _rwRaw = QP.get('react');      // ?react=0 可关闭回溯（对比修复前行为），默认 0.32s
  var REACT_WINDOW = _rwRaw != null ? (parseFloat(_rwRaw) || 0) : 0.32;
  var PERFECT_ITEM = 'perfect';      // 100%捕获道具 id
  /* ---- 繁殖系统（用户拍板：捕捉→公母交配→产蛋→真实时间孵化） ---- */
  var BREED = {
    sameStar: true,        // 必须同种同星
    cooldownMs: 30 * 60 * 1000,   // 亲本交配冷却 30 分钟
    minEggs: 1, maxEggs: 3,       // 一胎 1~3 枚
    hatchMs: 10 * 60 * 1000       // 孵化 10 分钟（真实时间，离线也走）
  };
  var DROP_TTL_MS = 5 * 60 * 1000;   // BOSS 掉落的待捕捉幻兽 5 分钟后自动消失（释放资源占用）
  // 商店：用主游戏金币（wallet()）购买捕捉道具，打通菜园赚钱→RPG花费的闭环
  var SHOP = [
    { id: 'net',     name: '捕捉网',   icon: '🕸', price: 20,  qty: 5, desc: '捕捉幻兽必备，每次消耗 1 张' },
    { id: 'book',    name: '技能书',   icon: '📖', price: 50,  qty: 1, desc: '给幻兽打书，随机学一个新技能' },
    { id: 'perfect', name: '必捕符',   icon: '✨', price: 300, qty: 1, desc: '下一次捕捉 100% 成功，跳过小游戏' },
    { id: 'energy',  name: '体力药',   icon: '🧪', price: 80,  qty: 1, desc: '恢复 100 点体力，每天限用 10 次' }
  ];
  // 背包物品总表：商店三件 + 战斗掉落两件（梦幻式一格一物）
  var BAG_ITEMS = SHOP.map(function (it) {
    return { id: it.id, name: it.name, icon: it.icon, desc: it.desc };
  }).concat([
    { id: 'herb', name: '草药', icon: '🌿', desc: '使用后恢复出战幻兽 40% 气血' },
    { id: 'dew',  name: '甘露', icon: '💧', desc: '使用后恢复出战幻兽 50% 魔法' }
  ]);

  /* ======================= 玩家成长 / 8格装备 / 打造专精 =======================
     玩家系统与幻兽三格装备完全独立：玩家 8 格、按等级每 10 级一套，书/材独立计数。 */
  var P_EQUIP_SLOTS = [
    { key: 'weapon',   name: '武器', icon: '⚔️', shop: 'weapon',  main: 'atk', desc: '主加攻击力' },
    { key: 'helmet',   name: '头盔', icon: '🪖', shop: 'cloth',   main: 'def', desc: '加防御与气血' },
    { key: 'armor',    name: '衣服', icon: '👕', shop: 'cloth',   main: 'def', desc: '主加防御与气血' },
    { key: 'pants',    name: '裤子', icon: '👖', shop: 'cloth',   main: 'def', desc: '加防御与少量速度' },
    { key: 'boots',    name: '鞋子', icon: '👢', shop: 'cloth',   main: 'spd', desc: '主加速度' },
    { key: 'bracelet', name: '手镯', icon: '💫', shop: 'jewelry', main: 'atk', desc: '加攻击与灵力' },
    { key: 'necklace', name: '项链', icon: '📿', shop: 'jewelry', main: 'hp',  desc: '主加气血与魔法' },
    { key: 'earring',  name: '耳环', icon: '💎', shop: 'jewelry', main: 'spi', desc: '主加灵力' }
  ];
  var P_SLOT_KEYS = P_EQUIP_SLOTS.map(function (s) { return s.key; });
  function pSlotByKey(k) { return P_EQUIP_SLOTS.find(function (s) { return s.key === k; }) || P_EQUIP_SLOTS[0]; }
  // 套装名：每 10 级一套（1~10 级=初学套，11~20=见习套…），tier 越高越稀有
  var P_SET_NAME = ['', '初学', '见习', '精锐', '卓越', '大师', '宗师', '传说', '神话', '至尊', '不朽'];
  function pTierName(t) { return P_SET_NAME[t] || ('第' + t + '套'); }
  function pTierOfLevel(lv) { return Math.max(1, Math.floor(((lv || 1) - 1) / 10) + 1); }
  // 玩家装备掉落/价格规则：tier 越高，掉落概率越低、神秘商店价格越高（单一真源）
  function pDropChance(tier, kind) {
    return kind === 'book' ? Math.max(0.03, 0.30 - (tier - 1) * 0.035)
                           : Math.max(0.06, 0.50 - (tier - 1) * 0.05);
  }
  function pMystPrice(tier, kind) {
    return kind === 'book' ? Math.round(50 + tier * tier * 12) : Math.round(20 + tier * tier * 6);
  }
  // 三类打造专精：学会后才能开对应工作台；专精等级决定能做的最高套
  var P_CRAFTS = [
    { key: 'weapon',  name: '武器打造', icon: '⚔️', cost: 200, slots: ['weapon'], desc: '解锁武器工作台' },
    { key: 'cloth',   name: '服装打造', icon: '🧵', cost: 200, slots: ['helmet', 'armor', 'pants', 'boots'], desc: '解锁头盔/衣服/裤子/鞋子工作台' },
    { key: 'jewelry', name: '饰品打造', icon: '💍', cost: 200, slots: ['bracelet', 'necklace', 'earring'], desc: '解锁手镯/项链/耳环工作台' }
  ];
  var P_FORGE_BOOK_COST = 1;   // 打造玩家装备消耗对应套装书
  var P_FORGE_MAT_COST  = 2;   // 打造玩家装备消耗对应套装材料
  var P_FORGE_STAMINA   = 15;  // 打造玩家装备消耗体力
  // 生成一件玩家装备：按槽位主属性 + 套装 tier 缩放；套装名进名字
  // id 带存档自增序号，避免同一毫秒连续打造时 id 碰撞（碰撞会让穿戴错乱）
  function makePlayerEquip(slotKey, tier) {
    tier = Math.max(1, Math.min(10, Math.round(tier || 1)));
    var sl = pSlotByKey(slotKey), g = tier;
    var rnd = function (a, b) { return Math.round(a + Math.random() * (b - a)); };
    G.pEquipSeq = (G.pEquipSeq || 0) + 1;
    var e = { id: 'pe' + Date.now().toString(36) + G.pEquipSeq.toString(36),
              slot: slotKey, tier: g, seed: Math.random() };
    if (sl.key === 'weapon')      { e.atk = rnd(g * 5, g * 8); e.spi = rnd(g, g * 3); }
    else if (sl.key === 'helmet') { e.def = rnd(g * 3, g * 5); e.hp = rnd(g * 18, g * 30); }
    else if (sl.key === 'armor')  { e.def = rnd(g * 5, g * 8); e.hp = rnd(g * 25, g * 40); }
    else if (sl.key === 'pants')  { e.def = rnd(g * 3, g * 6); e.spd = rnd(g, g * 2); }
    else if (sl.key === 'boots')  { e.spd = rnd(g * 4, g * 7); e.def = rnd(g, g * 2); }
    else if (sl.key === 'bracelet'){ e.atk = rnd(g * 2, g * 5); e.spi = rnd(g * 2, g * 5); }
    else if (sl.key === 'necklace'){ e.hp = rnd(g * 20, g * 35); e.mp = rnd(g * 8, g * 15); }
    else if (sl.key === 'earring') { e.spi = rnd(g * 4, g * 7); e.atk = rnd(g, g * 2); }
    e.name = pTierName(g) + sl.name;
    return e;
  }
  function pEquipById(id) { return (G.pEquipInv || []).find(function (e) { return e.id === id; }) || null; }
  function pEquipDesc(e) {
    if (!e) return '';
    var parts = [];
    if (e.atk) parts.push('攻击+' + e.atk);
    if (e.spi) parts.push('灵力+' + e.spi);
    if (e.def) parts.push('防御+' + e.def);
    if (e.hp)  parts.push('气血+' + e.hp);
    if (e.mp)  parts.push('魔法+' + e.mp);
    if (e.spd) parts.push('速度+' + e.spd);
    return parts.join(' ');
  }

  // 虫池：36 虫种唯一真源是主游戏 CONFIG.species（经 window.CONFIG 桥接）。
  // rpg.js 优先派生全套 36 种；主游戏未就绪时回退到下面的 12 种精简表（独立调试/单测也走这条）。
  var LEGACY_SPECIES = [
    { id: 'cai_shui', name: '菜粉蝶', shape: 'butterfly', region: 'shui', rarity: 1, emoji: '🦋' },
    { id: 'jin_shan', name: '金凤蝶', shape: 'butterfly', region: 'shan', rarity: 2, emoji: '🦋' },
    { id: 'ting_shui', name: '红蜻蜓', shape: 'dragonfly', region: 'shui', rarity: 1, emoji: '🪰' },
    { id: 'yudai',    name: '玉带凤蝶', shape: 'butterfly', region: 'shui', rarity: 3, emoji: '🦋' },
    { id: 'yinghuo',  name: '萤火虫', shape: 'beetle', region: 'shui', rarity: 3, emoji: '✨' },
    { id: 'dujiao',   name: '独角仙', shape: 'beetle', region: 'shan', rarity: 2, emoji: '🪲' },
    { id: 'huhu',     name: '中华虎凤蝶', shape: 'butterfly', region: 'shan', rarity: 3, emoji: '🦋' },
    { id: 'xishuai',  name: '蟋蟀', shape: 'cricket', region: 'tian', rarity: 2, emoji: '🦗' },
    { id: 'biwei',    name: '碧伟蜓', shape: 'dragonfly', region: 'all', rarity: 2, emoji: '🪰' },
    { id: 'qixing',   name: '七星瓢虫', shape: 'bug', region: 'tian', rarity: 1, emoji: '🐞' },
    { id: 'tanglang', name: '螳螂', shape: 'mantis', region: 'tian', rarity: 2, emoji: '🦗' },
    { id: 'meifeng',  name: '美凤蝶', shape: 'butterfly', region: 'tian', rarity: 3, emoji: '🦋' }
  ];
  // 旧 rpg 存档/种子用的 id 与主游戏 36 虫种不完全一致，这里做别名兼容：
  // 旧 id → 主游戏 id（七星瓢虫旧叫 qixing，主游戏叫 piaochong）。
  var SPECIES_ALIAS = { qixing: 'piaochong' };
  function deriveSpecies() {
    var src = speciesBridge(); src = (Array.isArray(src) && src.length) ? src : null;
    if (!src) return LEGACY_SPECIES;
    // 只取 rpg 需要的字段；name 去掉「·水乡型」等后缀，保持幻兽栏简洁
    var list = src.map(function (s) {
      return { id: s.id, name: String(s.name || '').replace(/·.*$/, ''), shape: s.shape,
               region: s.region, rarity: s.rarity, emoji: s.emoji };
    });
    // 为旧 id 补条目（指向同一虫种数据），让旧存档和种子幻兽照常解析
    Object.keys(SPECIES_ALIAS).forEach(function (oldId) {
      var target = list.find(function (s) { return s.id === SPECIES_ALIAS[oldId]; });
      if (target) { var alias = Object.assign({}, target); alias.id = oldId; list.push(alias); }
    });
    return list;
  }
  var SPECIES = deriveSpecies();
  // 统一查找：兼容别名，找不到时回退首个虫种，杜绝 sp.name 崩溃
  function findSpecies(id) {
    return SPECIES.find(function (s) { return s.id === id; }) || SPECIES[0];
  }
  function elemOf(shape) {
    if (shape === 'butterfly' || shape === 'moth') return 'wind';
    if (shape === 'dragonfly' || shape === 'mayfly') return 'water';
    if (shape === 'beetle' || shape === 'bug') return 'shell';
    return 'leap'; // cricket / mantis / grasshopper
  }
  var ELEM_NAME = { wind: '飞行', water: '水生', shell: '甲壳', leap: '鸣跃' };
  var ELEM_COLOR = { wind: '#7ec8e3', water: '#4a90e2', shell: '#c9a227', leap: '#8bc34a' };
  // 四系相克环：water > shell > leap > wind > water
  var BEATS = { water: 'shell', shell: 'leap', leap: 'wind', wind: 'water' };
  var HOME_BONUS = { shui: 'water', shan: 'shell', tian: 'leap' };

  // 技能：type 物理(吃伤害)/法术(吃灵力)；elem 决定系别加成，技能书随机获得
  var SKILLS = [
    { id: 'pounce', name: '扑击',   icon: '🐾', power: 12, elem: null,   type: '物理', grade: '普通', kind: '主动', cd: 0, cost: 0, desc: '基础扑击，无消耗无冷却，稳定输出。' },
    { id: 'bite',   name: '啃咬',   icon: '🦷', power: 16, elem: null,   type: '物理', grade: '普通', kind: '主动', cd: 2, cost: 2, desc: '用力咬击，消耗少量魔法。' },
    { id: 'wing',   name: '翅风',   icon: '🌪️', power: 14, elem: 'wind',  type: '法术', grade: '普通', kind: '主动', cd: 3, cost: 4, desc: '风刃法术，靠灵力输出，野外风系加成。' },
    { id: 'surf',   name: '浪涌',   icon: '🌊', power: 15, elem: 'water', type: '法术', grade: '普通', kind: '主动', cd: 3, cost: 4, desc: '水浪法术，水乡作战加成。' },
    { id: 'shell',  name: '岩甲撞', icon: '🪨', power: 15, elem: 'shell', type: '法术', grade: '普通', kind: '主动', cd: 3, cost: 4, desc: '硬壳冲撞，山林地区加成。' },
    { id: 'chirp',  name: '鸣震',   icon: '🔊', power: 14, elem: 'leap',  type: '法术', grade: '普通', kind: '主动', cd: 3, cost: 4, desc: '高频鸣叫，田间地头加成。' },
    { id: 'glow',   name: '闪光',   icon: '✨', power: 18, elem: null,   type: '法术', grade: '普通', kind: '主动', cd: 4, cost: 6, desc: '强光爆闪，威力较高。' },
    { id: 'sting',  name: '毒刺',   icon: '🦂', power: 17, elem: null,   type: '物理', grade: '普通', kind: '主动', cd: 3, cost: 5, desc: '毒针突刺，威力较高。' },
    { id: 'rush',   name: '疾冲',   icon: '💨', power: 20, elem: null,   type: '物理', grade: '普通', kind: '主动', cd: 4, cost: 7, desc: '全速冲刺，普通技能里威力最高。' },
    { id: 'guard',  name: '硬壳',   icon: '🛡️', power: 8,  elem: null,   type: '物理', grade: '普通', kind: '主动', cd: 2, cost: 2, desc: '缩壳反击，威力低但稳。' },
    { id: 'thunder', name: '雷击',  icon: '⚡', power: 28, elem: 'wind',  type: '法术', grade: '高级', kind: '主动', cd: 6, cost: 12, desc: '天雷轰击，高级法术，威力远超普通技能。' },
    { id: 'crush',  name: '碾压',  icon: '💥', power: 32, elem: null,   type: '物理', grade: '高级', kind: '主动', cd: 7, cost: 14, desc: '巨力碾压，高级物理技能，无视属性加成。' },
    { id: 'strong', name: '高级强力', icon: '💪', power: 0, elem: null, type: '被动', grade: '高级', kind: '被动', cd: 0, cost: 0, desc: '永久提升物理伤害 15%，无冷却。' },
    { id: 'agility', name: '高级敏捷', icon: '🌀', power: 0, elem: null, type: '被动', grade: '高级', kind: '被动', cd: 0, cost: 0, desc: '永久提升速度 20%，无冷却。' },
    { id: 'armor',  name: '高级防御', icon: '🛡️', power: 0, elem: null, type: '被动', grade: '高级', kind: '被动', cd: 0, cost: 0, desc: '永久提升防御 15%，无冷却。' },
    { id: 'vigor',  name: '健壮',   icon: '❤️', power: 0, elem: null, type: '被动', grade: '普通', kind: '被动', cd: 0, cost: 0, desc: '永久提升气血上限 10%，无冷却。' },
    { id: 'focus',  name: '凝神',   icon: '🔮', power: 0, elem: null, type: '被动', grade: '普通', kind: '被动', cd: 0, cost: 0, desc: '永久提升灵力 10%，无冷却。' }
  ];
  var skillById = function (id) { return SKILLS.find(function (s) { return s.id === id; }) || SKILLS[0]; };

  /* ============================ 幻兽装备 ============================ */
  // 三个装备格按三个维度：力量(str)/防御(def)/速度(spd)，各自独立；品阶 1~7 对应幻兽星级
  var EQUIP_SLOTS = [
    { key: 'str', name: '力量', icon: '⚔️', desc: '主加物理攻击，可双加法术攻击（有多有少）' },
    { key: 'def', name: '防御', icon: '🛡️', desc: '主加物理防御，兼加气血' },
    { key: 'spd', name: '速度', icon: '💨', desc: '加速度，出手更快' }
  ];
  var GRADE_NAME = ['', '一阶', '二阶', '三阶', '四阶', '五阶', '六阶', '七阶'];
  var GRADE_COLOR = ['', '#9e9e9e', '#66bb6a', '#42a5f5', '#b388ff', '#ffa726', '#ef5350', '#ffd54f'];
  var BAG_TABS = [
    { key: 'all',   name: '全部' },
    { key: 'item',  name: '物品' },
    { key: 'equip', name: '装备' },
    { key: 'mat',   name: '材料' }
  ];
  var BAG_PAGE_SIZE = 15;
  var bagTab = 'all', bagPage = 0;
  var EQUIP_STAMINA_COST = 20;   // 打造一件装备消耗的体力
  var EQUIP_MAT_COST = 2;        // 打造消耗的对应品阶材料数量
  var FORGE_BOOK_COST = 1;       // 打造消耗的对应品阶装备书数量
  function clampGrade(g) { return Math.max(1, Math.min(7, Math.round(g || 1))); }
  // 生成一件装备：力量装双加（物攻为主、法攻为辅，随机有多有少）
  function makeEquip(slot, grade) {
    grade = clampGrade(grade);
    var g = grade;
    var rnd = function (a, b) { return Math.round(a + Math.random() * (b - a)); };
    var e = { id: 'eq' + Date.now().toString(36) + Math.floor(Math.random() * 1e5).toString(36),
              slot: slot, grade: g, seed: Math.random() };
    if (slot === 'str') {
      e.atk = rnd(g * 3, g * 5);        // 主：物攻
      e.spi = rnd(Math.max(1, g), g * 3); // 副：法攻（双加，有多有少）
      e.name = GRADE_NAME[g] + '力量装';
    } else if (slot === 'def') {
      e.def = rnd(g * 2, g * 4);
      e.hp  = rnd(g * 12, g * 22);
      e.name = GRADE_NAME[g] + '护甲';
    } else { // spd
      e.spd = rnd(g, g * 3);
      e.name = GRADE_NAME[g] + '疾行装';
    }
    return e;
  }
  function equipById(id) { return (G.equipInv || []).find(function (e) { return e.id === id; }) || null; }
  // 装备属性文字（用于格子标题/面板）
  function equipDesc(e) {
    if (!e) return '';
    var parts = [];
    if (e.atk) parts.push('物攻+' + e.atk);
    if (e.spi) parts.push('法攻+' + e.spi);
    if (e.def) parts.push('防御+' + e.def);
    if (e.hp)  parts.push('气血+' + e.hp);
    if (e.spd) parts.push('速度+' + e.spd);
    return parts.join(' ');
  }

  /* ---- 幻兽类型 + 技能归属规则（前置：freshSave/loadSave 早期就要用） ----
     TYPE_BY_ELEM 由系别决定幻兽类型：shell→防御, wind/water→魔法, leap→物理 */
  var TYPE_BY_ELEM = { wind: 'magic', water: 'magic', leap: 'physical', shell: 'defense' };
  function petType(pet) { return TYPE_BY_ELEM[petElem(pet)] || 'physical'; }

  /* ---- 技能归属类型：主动技能只能在对应类型的幻兽身上 ----
     规则（按系别 elem 匹配）：
       · 被动技能 → 通用，任何幻兽都能学
       · 主动技能有 elem → 按系别映射（shell→防御, wind/water→魔法, leap→物理）
       · 主动技能无 elem → 按 type（法术→魔法, 物理→物理）
     返回 null 表示通用（被动）。 */
  function skillOwnerType(sk) {
    if (!sk) return null;
    if (sk.kind === '被动') return null;
    if (sk.elem && TYPE_BY_ELEM[sk.elem]) return TYPE_BY_ELEM[sk.elem];
    return sk.type === '法术' ? 'magic' : 'physical';
  }
  function canPetLearn(pet, sk) {
    var need = skillOwnerType(sk);
    return need === null || petType(pet) === need;
  }
  // 幻兽出生/迁移时的合规初始主动技能
  function initialSkill(pet) {
    var tp = petType(pet), e = petElem(pet);
    if (tp === 'defense') return 'shell';                 // 防御型 → 岩甲撞
    if (tp === 'magic') return e === 'water' ? 'surf' : 'wing';  // 水生→浪涌, 飞行→翅风
    return 'pounce';                                      // 物理型 → 扑击
  }
  // 按 sid 取初始技能（构造 pet 对象、还没有完整字段时用）
  function initialSkillBySid(sid) {
    var sp = findSpecies(sid), e = elemOf(sp.shape);
    var tp = TYPE_BY_ELEM[e] || 'physical';
    if (tp === 'defense') return 'shell';
    if (tp === 'magic') return e === 'water' ? 'surf' : 'wing';
    return 'pounce';
  }
  // 旧档/非法技能迁移：丢弃不合规的主动技能，补上合规初始技能；被动技能保留
  function normalizePetSkills(pet) {
    var out = [], init = initialSkill(pet);
    (pet.skills || []).forEach(function (id) {
      if (canPetLearn(pet, skillById(id)) && out.indexOf(id) < 0) out.push(id);
    });
    if (out.indexOf(init) < 0) out.unshift(init);
    if (!out.length) out = [init];
    pet.skills = out;
  }

  /* ============================ 存档 ============================ */
  function freshSave() {
    // 一期送 5 只不同星级幻兽，直接凑满编队可玩
    var seeds = [
      ['cai_shui', 3], ['ting_shui', 2], ['dujiao', 4], ['qixing', 1], ['yinghuo', 5]
    ];
    return {
      pets: seeds.map(function (s, i) {
        var sp = findSpecies(s[0]);
        // active: 是否出战。每只幻兽独立标记，下阵后不再占用编队位
        // sex: 'M'/'F' 公母，捕捉/种子时随机；breedAt: 上次交配时间戳（冷却用）
        return { uid: i + 1, sid: s[0], name: sp.name, star: s[1], skills: [initialSkillBySid(s[0])],
                 level: 1, exp: 0, qualitySeed: Math.random(), active: true,
                 sex: (i % 2 === 0) ? 'M' : 'F', breedAt: 0,
                 equips: { str: null, def: null, spd: null } };
      }),
      active: 1, uidSeq: seeds.length + 1,
      eggs: [],   // 幻兽蛋：{ uid, sid, star, sex, hatchAt(时间戳), bornAt }
      eggSeq: 1,
      dungeonRuns: {},   // 副本每日进入次数 { day, shui:n, shan:n, tian:n }
      items: { net: 8, book: 5, perfect: 1 },
      bossKills: 0, captures: 0, defeats: 0,
      // 玩家体力：打造装备消耗；每日 0 点自动补满；体力药每天限用 10 次
      stamina: { cur: 100, max: 100, potionUsed: 0, day: todayKey() },
      // 幻兽装备书/材料（按品阶 1~7 计数）+ 已打造装备背包
      equipBooks: {}, equipMats: {}, equipInv: [],
      // 玩家成长：等级/经验/五维加点/8格装备/当前血蓝 + 打造专精
      player: {
        level: 1, exp: 0, hp: -1, mp: -1,
        alloc: { body: 0, magic: 0, strength: 0, stamina: 0, agile: 0 },
        equips: { weapon: null, helmet: null, armor: null, pants: null, boots: null, bracelet: null, necklace: null, earring: null },
        craft: { weapon: 0, cloth: 0, jewelry: 0 }   // 0=未学，1~10=专精等级(=可做最高套)
      },
      // 玩家装备书/材料（按套装 1~10 计数）+ 已打造玩家装备背包，与幻兽完全独立
      pEquipBooks: {}, pEquipMats: {}, pEquipInv: [], pEquipSeq: 0,
      // 师门：每日 20 个任务，玩家只能拜入一个师门
      sect: { id: null, joinedAt: 0, day: '', tasks: [], doneTotal: 0 },
      // 神秘商店：每 2 小时刷新
      mystery: { items: [], nextAt: 0 }
    };
  }
  // 本地日期 key（跨天补满/每日限购用）
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function loadSave() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY));
      if (!raw || typeof raw !== 'object') return freshSave();
      var d = freshSave();
      raw.pets = Array.isArray(raw.pets) && raw.pets.length ? raw.pets : d.pets;
      // 旧存档迁移：active 编队标记 + 等级/经验/资质种子（首次读档按当前等级补经验起点）
      raw.pets.forEach(function (p, i) {
        if (typeof p.active !== 'boolean') p.active = i < TEAM_SIZE;
        // 繁殖迁移：旧幻兽随机补性别；交替分配保证老玩家一开局就有公母可配
        if (p.sex !== 'M' && p.sex !== 'F') p.sex = (i % 2 === 0) ? 'M' : 'F';
        if (typeof p.breedAt !== 'number') p.breedAt = 0;
        p.level = clampLv(p.level || 1);
        if (typeof p.exp !== 'number' || p.exp < 0) p.exp = 0;
        if (typeof p.mp !== 'number') p.mp = -1;   // -1=旧档未初始化，start 后按资质回满
        if (!p.qualitySeed) p.qualitySeed = Math.random();   // 同星级个体资质微差异的种子
        if (!p.equips || typeof p.equips !== 'object') p.equips = { str: null, def: null, spd: null };
        ['str', 'def', 'spd'].forEach(function (k) { if (p.equips[k] === undefined) p.equips[k] = null; });
        // 技能归属迁移：旧档里跨类型的主动技能（如魔法型带扑击）纠正为合规初始技能
        normalizePetSkills(p);
      });
      raw.items = Object.assign({}, d.items, raw.items || {});
      raw.uidSeq = raw.uidSeq || raw.pets.length + 1;
      raw.active = raw.active || raw.pets[0].uid;
      raw.bossKills = raw.bossKills || 0;
      raw.captures = raw.captures || 0;
      raw.defeats = raw.defeats || 0;
      // 旧档迁移：体力 / 装备 / 神秘商店
      if (!raw.stamina || typeof raw.stamina !== 'object') raw.stamina = { cur: 100, max: 100, potionUsed: 0, day: todayKey() };
      if (typeof raw.stamina.max !== 'number') raw.stamina.max = 100;
      if (typeof raw.stamina.cur !== 'number') raw.stamina.cur = raw.stamina.max;
      if (typeof raw.stamina.potionUsed !== 'number') raw.stamina.potionUsed = 0;
      if (!raw.equipBooks || typeof raw.equipBooks !== 'object') raw.equipBooks = {};
      if (!raw.equipMats || typeof raw.equipMats !== 'object') raw.equipMats = {};
      if (!Array.isArray(raw.equipInv)) raw.equipInv = [];
      // 玩家成长迁移：旧档补默认 player / 玩家装备体系
      if (!raw.player || typeof raw.player !== 'object') raw.player = d.player;
      var pl = raw.player;
      pl.level = clampPLv(pl.level || 1);
      if (typeof pl.exp !== 'number' || pl.exp < 0) pl.exp = 0;
      if (typeof pl.hp !== 'number') pl.hp = -1;
      if (typeof pl.mp !== 'number') pl.mp = -1;
      if (!pl.alloc || typeof pl.alloc !== 'object') pl.alloc = {};
      ['body', 'magic', 'strength', 'stamina', 'agile'].forEach(function (k) {
        if (typeof pl.alloc[k] !== 'number' || pl.alloc[k] < 0) pl.alloc[k] = 0;
      });
      if (!pl.equips || typeof pl.equips !== 'object') pl.equips = {};
      P_SLOT_KEYS.forEach(function (k) { if (pl.equips[k] === undefined) pl.equips[k] = null; });
      if (!pl.craft || typeof pl.craft !== 'object') pl.craft = { weapon: 0, cloth: 0, jewelry: 0 };
      P_CRAFTS.forEach(function (c) { if (typeof pl.craft[c.key] !== 'number') pl.craft[c.key] = 0; });
      if (!raw.pEquipBooks || typeof raw.pEquipBooks !== 'object') raw.pEquipBooks = {};
      if (!raw.pEquipMats || typeof raw.pEquipMats !== 'object') raw.pEquipMats = {};
      if (!Array.isArray(raw.pEquipInv)) raw.pEquipInv = [];
      if (typeof raw.pEquipSeq !== 'number') raw.pEquipSeq = raw.pEquipInv.length + 1;
      // 师门迁移：旧档未拜师，第一次接引时自选
      if (!raw.sect || typeof raw.sect !== 'object') raw.sect = { id: null, joinedAt: 0, day: '', tasks: [], doneTotal: 0 };
      if (!Array.isArray(raw.sect.tasks)) raw.sect.tasks = [];
      if (typeof raw.sect.doneTotal !== 'number') raw.sect.doneTotal = 0;
      if (!raw.mystery || typeof raw.mystery !== 'object') raw.mystery = { items: [], nextAt: 0 };
      // 副本迁移：每日进入次数记录
      if (!raw.dungeonRuns || typeof raw.dungeonRuns !== 'object') raw.dungeonRuns = {};
      // 繁殖迁移：旧档补蛋列表与序号
      if (!Array.isArray(raw.eggs)) raw.eggs = [];
      raw.eggs.forEach(function (e) { if (typeof e.hatchAt !== 'number') e.hatchAt = Date.now(); });
      if (typeof raw.eggSeq !== 'number') raw.eggSeq = raw.eggs.length + 1;
      checkStaminaDaily(raw);   // 跨天：体力补满、每日用药次数清零
      return raw;
    } catch (e) { return freshSave(); }
  }
  // 跨天检查：日期变了就补满体力、清零当日用药次数（在加载和定时循环里都调用）
  function checkStaminaDaily(store) {
    var st = (store || G).stamina; if (!st) return false;
    var t = todayKey();
    if (st.day !== t) {
      st.cur = st.max; st.potionUsed = 0; st.day = t;
      if (store) { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} }
      return true;
    }
    return false;
  }
  var G = loadSave();
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(G)); } catch (e) {} }
  // 存档经验结算（在 start() 里调用：此时 MAX_LEVEL / expNeed / addExp 都已就绪）
  // 历史版本只堆积 exp 没升级，导致面板显示“经验已满却不升级”。这里统一补结算。
  function settlePendingExp() {
    var changed = false;
    G.pets.forEach(function (pet) {
      var guard = 0;
      if (typeof pet.mp !== 'number' || pet.mp < 0) { pet.mp = petStat(pet).mp; changed = true; }  // 新档/旧档魔法值初始化
      // 升级前先固化旧分配，这样补结算升出来的等级才会发 5 点/级的自由点
      if ((pet.exp || 0) >= expNeed(pet.level)) petPoints(pet);
      while (pet.level < MAX_LEVEL && (pet.exp || 0) >= expNeed(pet.level) && guard++ < 500) {
        pet.exp -= expNeed(pet.level); pet.level++; changed = true;
      }
      if (pet.level >= MAX_LEVEL) { pet.exp = 0; }
    });
    if (changed) persist();
  }

  /* ===== 统一门面访问器（S2：保留 S/G 双 key，跨层读写收敛到 window.__game.state） ===== */
  function gameState() { return window.__game && window.__game.state ? window.__game.state : null; }
  function wallet() { var s = gameState(); return (s && s.wallet) || window['__wallet']; }
  function codexBridge() { var s = gameState(); return (s && s.codex) || window['__codex']; }
  function socialBridge() { var s = gameState(); return (s && s.social) || window['__social']; }
  function speciesBridge() {
    var s = gameState();
    return (s && s.species && s.species()) || (window['CONFIG'] && window['CONFIG'].species) || [];
  }
  function sceneApi() {
    var gs = window.__game && window.__game.scene;
    return (gs && gs.actor && gs.entity) ? gs : null;
  }
  function uiBridge() {
    return (window.__game && window.__game.ui) || {
      root: function () { return document.body; },
      tabs: function () { return null; },
      onVisibility: function (fn) { if (fn) fn(true); }
    };
  }

  /* ============================ 工具 ============================ */
  function $(id) { return document.getElementById(id); }
  function toast(msg) {
    var t = $('rpgToast');
    if (!t) return;
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._t); t._t = setTimeout(function () { t.classList.remove('show'); }, 1800);
  }
  // 道具详情独立浮框：不被 toast 顶掉，需点 ×/遮罩/按钮才关闭
  function showItemTip(icon, name, own, desc, actsHtml) {
    var tip = $('rpgItemTip'), body = $('rpgItemTipBody'); if (!tip || !body) return;
    body.innerHTML =
      '<div class="it-head"><span class="it-icon">' + icon + '</span>' +
        '<div><div class="it-name">' + (name || '') + '</div>' +
        (own != null ? '<div class="it-own">持有 ×' + own + '</div>' : '') + '</div></div>' +
      '<div class="it-desc">' + (desc || '') + '</div>' +
      (actsHtml ? '<div class="it-acts">' + actsHtml + '</div>' : '');
    tip.classList.remove('hidden');
    var closeBtn = $('rpgItemTipClose');
    if (closeBtn) closeBtn.onclick = closeItemTip;
    var mask = tip.querySelector('.rpg-itemtip-mask');
    if (mask) mask.onclick = closeItemTip;
    // 绑定浮框里的操作按钮（data-tipact）
    body.querySelectorAll('[data-tipact]').forEach(function (b) {
      b.onclick = function () {
        var fn = window.__game.input.actions && window.__game.input.actions[b.getAttribute('data-tipact')];
        if (fn) fn();
      };
    });
  }
  function closeItemTip() { var tip = $('rpgItemTip'); if (tip) tip.classList.add('hidden'); }
  function rollStar(sp) {
    var w = BASE_STAR_W.slice();
    var bonus = RARITY_BONUS[sp.rarity] || 0;
    for (var i = 0; i < bonus; i++) {
      for (var j = 0; j < w.length - 1; j++) { w[j + 1] += Math.ceil(w[j] * 0.25); w[j] = Math.floor(w[j] * 0.7); }
    }
    var total = w.reduce(function (a, b) { return a + b; }, 0);
    var r = Math.random() * total;
    for (var k = 0; k < w.length; k++) { r -= w[k]; if (r <= 0) return k + 1; }
    return 1;
  }
  /* ===== 幻兽成长体系（梦幻西游召唤兽公式，适配本游戏） =====
     五维=体质/魔力/力量/耐力/敏捷；每级5点潜力按系别自动分配
     成长率由星级决定（1★1.00 → 7★1.30），资质由系别倾向×星级档位决定
     派生属性走梦幻公式：气血/魔法/伤害/防御/速度/灵力，满级 150 */
  var MAX_LEVEL = 150;
  var GROWTH_BY_STAR = [1.00, 1.05, 1.10, 1.15, 1.20, 1.25, 1.30];
  var QUALITY_BASE = { hp: 4500, mp: 1300, atk: 1200, def: 1100, spd: 1200 };
  // 系别资质倾向（梦幻式：甲壳血防高、飞行速度快、水生法资高、鸣跃攻资高）
  var QUALITY_TREND = {
    wind:  { hp: .85, mp: 1.00, atk: 1.00, def: .90, spd: 1.25 },
    water: { hp: 1.00, mp: 1.30, atk: .85, def: .95, spd: 1.00 },
    shell: { hp: 1.25, mp: .85, atk: .95, def: 1.25, spd: .80 },
    leap:  { hp: 1.00, mp: .85, atk: 1.25, def: 1.00, spd: 1.10 }
  };
  // 每级 5 点潜力按系别分配：[体质, 魔力, 力量, 耐力, 敏捷]
  var POINT_TREND = {
    wind:  [1, 0, 2, 0, 2],
    water: [2, 2, 0, 0, 1],
    shell: [2, 0, 1, 2, 0],
    leap:  [1, 0, 3, 0, 1]
  };
  var POINT_KEYS = ['body', 'magic', 'strength', 'stamina', 'agile'];
  var POINT_NAME = { body: '体质', magic: '魔力', strength: '力量', stamina: '耐力', agile: '敏捷' };
  var QUALITY_NAME = { hp: '体力资质', mp: '法力资质', atk: '攻击资质', def: '防御资质', spd: '速度资质' };
  // 资质满值：该项在所有系别里的最高倾向 × 7星档位 × 个体上限，用来画"差多少满"的进度条
  function qualityCap(k) {
    var maxTrend = 0;
    Object.keys(QUALITY_TREND).forEach(function (e) { maxTrend = Math.max(maxTrend, QUALITY_TREND[e][k]); });
    return Math.round(QUALITY_BASE[k] * maxTrend * (0.60 + 7 * 0.08) * 1.04);
  }
  function clampLv(n) { return Math.max(1, Math.min(MAX_LEVEL, Math.round(n || 1))); }
  function petElem(pet) {
    var sp = findSpecies(pet && pet.sid);
    return elemOf(sp.shape);
  }
  /* ---- 幻兽类型：魔法型 / 物理型 / 防御型 ----
     类型由系别归类，对应梦幻「仙/人/魔」三族式的差异：
     只微调「主属性转化率」（像魔族力量成长略高、仙族魔法略高），
     不重分配跨属性收益；灵力系数全类型一致（梦幻官方：体0.3/魔0.7/力0.4/耐0.2）。
     类型同时决定打书技能偏向。 */
  var PET_TYPE = {
    magic:    { name: '魔法型', color: '#b388ff', skillType: '法术', desc: '魔法转化率略高，法术输出见长（类仙族）' },
    physical: { name: '物理型', color: '#ef5350', skillType: '物理', desc: '伤害转化率略高，物理输出见长（类魔族）' },
    defense:  { name: '防御型', color: '#66bb6a', skillType: '被动', desc: '气血/防御转化率略高，站桩生存见长（类人族）' }
  };
  // 种族式转化率倍率（基准 1.0），只作用于对应主属性的加点收益，幅度参考官方三族差异(约±15%)
  //   官方：伤害 仙0.57/人0.67/魔0.77；魔法 仙3.5/人3/魔2.5；防御 仙1.6/人1.5/魔1.4；气血 仙4.5/人5/魔6
  var RACE_BIAS = {
    magic:    { hp: 0.95, mp: 1.17, atk: 0.85, def: 0.95, spd: 1.00 },
    physical: { hp: 1.00, mp: 0.83, atk: 1.15, def: 1.00, spd: 1.05 },
    defense:  { hp: 1.15, mp: 0.95, atk: 0.92, def: 1.15, spd: 0.92 }
  };
  /* ---- 五行角标：金木水火土光暗 ----
     独立于四系相克（四系只管战斗克制），五行是展示用的身份标签，按个体种子稳定派生。 */
  var WUXING = ['金', '木', '水', '火', '土', '光', '暗'];
  var WUXING_COLOR = { 金: '#e6c27a', 木: '#7bc86c', 水: '#5fa8e6', 火: '#ef6c4c', 土: '#c8a05a', 光: '#f4e04d', 暗: '#b388ff' };
  function petWuXing(pet) {
    if (pet && WUXING.indexOf(pet.wuxing) >= 0) return pet.wuxing;
    var seed = (pet && typeof pet.qualitySeed === 'number') ? pet.qualitySeed : 0.5;
    return WUXING[Math.floor(seed * 7) % 7];
  }
  // 五项资质：系别倾向 × 星级档位（1★0.68 → 7★1.16）
  function petQuality(pet) {
    var star = Math.max(1, Math.min(7, pet.star || 3));
    var trend = QUALITY_TREND[petElem(pet)] || QUALITY_TREND.leap;
    var starMul = 0.60 + star * 0.08;
    var seed = typeof pet.qualitySeed === 'number' ? pet.qualitySeed : 0.5;
    var q = { growth: GROWTH_BY_STAR[star - 1] };
    // 同种同星的个体资质在 ±4% 内浮动，让每只幻兽略有不同
    Object.keys(QUALITY_BASE).forEach(function (k) {
      var ind = 0.96 + (Math.sin(seed * 97.3 + k.charCodeAt(0) * 1.7) * 0.5 + 0.5) * 0.08;
      q[k] = Math.round(QUALITY_BASE[k] * trend[k] * starMul * ind);
    });
    return q;
  }
  // 五维属性点：按系别比例自动分配 L×5 点（仅用于新宠初始化 / 旧存档迁移，之后玩家自行分配）
  function autoPoints(pet) {
    var L = clampLv(pet.level), trend = POINT_TREND[petElem(pet)] || POINT_TREND.leap;
    var total = L * 5, sum = trend.reduce(function (a, b) { return a + b; }, 0), assigned = 0;
    var pts = {};
    POINT_KEYS.forEach(function (k, i) {
      if (i === POINT_KEYS.length - 1) pts[k] = total - assigned;
      else { pts[k] = Math.round(total * trend[i] / sum); assigned += pts[k]; }
    });
    return pts;
  }
  // 五维属性点：优先读玩家分配结果 pet.alloc；旧存档首次访问时按当前等级自动分配并固化（数值不变）
  function petPoints(pet) {
    if (!pet.alloc || typeof pet.alloc !== 'object') pet.alloc = autoPoints(pet);
    return pet.alloc;
  }
  // 剩余可自由分配点数 = 当前等级应得总点数 − 已分配点数
  function freePoints(pet) {
    var pts = petPoints(pet), used = 0;
    POINT_KEYS.forEach(function (k) { used += (pts[k] || 0); });
    return Math.max(0, clampLv(pet.level) * 5 - used);
  }
  /* ---- 加点草稿：面板上 +/− 只改草稿，不写存档、不改属性；点「确定加点」才正式生效 ----
     用户拍板：加完必须点确定才生效；确定后已生效的点不能退回来。 */
  var allocDraft = null;   // { uid: 幻兽uid, points: { 体质: n, ... } }
  function draftPoints(pet) {
    if (!allocDraft || allocDraft.uid !== pet.uid) {
      var base = petPoints(pet), copy = {};
      POINT_KEYS.forEach(function (k) { copy[k] = base[k] || 0; });
      allocDraft = { uid: pet.uid, points: copy };
    }
    return allocDraft.points;
  }
  function draftFree(pet) {
    var pts = draftPoints(pet), used = 0;
    POINT_KEYS.forEach(function (k) { used += (pts[k] || 0); });
    return Math.max(0, clampLv(pet.level) * 5 - used);
  }
  function draftDirty(pet) {
    var d = draftPoints(pet), b = petPoints(pet);
    return POINT_KEYS.some(function (k) { return (d[k] || 0) !== (b[k] || 0); });
  }
  function changeDraft(uid, key, delta) {
    var pet = petByUid(uid);
    if (!pet || POINT_KEYS.indexOf(key) < 0) return false;
    var pts = draftPoints(pet), base = petPoints(pet);
    if (delta > 0) {
      if (draftFree(pet) <= 0) { toast('没有可分配的属性点了，升级后再来'); return false; }
      pts[key] = (pts[key] || 0) + 1;
    } else {
      var v = pts[key] || 0;
      if (v <= 0) return false;
      // 已确认生效的点数不许退；只有本次尚未确定的加点可以撤回重投
      if (v <= (base[key] || 0)) { toast('已生效的属性点不能退，升级后再分配'); return false; }
      pts[key] = v - 1;
    }
    return true;
  }
  function commitDraft(uid) {
    var pet = petByUid(uid);
    if (!pet || !allocDraft || allocDraft.uid !== uid) return false;
    if (!draftDirty(pet)) { toast('还没有待确认的加点'); return false; }
    var draft = draftPoints(pet), base = petPoints(pet), used = 0;
    POINT_KEYS.forEach(function (k) { used += draft[k] || 0; });
    if (used > clampLv(pet.level) * 5) { toast('属性点超出上限，请重新分配'); allocDraft = null; return false; }
    POINT_KEYS.forEach(function (k) { base[k] = draft[k] || 0; });
    persist();
    allocDraft = null;
    syncPetHpAfterAlloc(pet);
    toast('加点已确定，属性正式生效');
    return true;
  }
  // 玩家加点底层（系统/调试直接生效用；面板 UI 走草稿 + 确定）
  function allocatePoint(uid, key, delta) {
    var pet = petByUid(uid);
    if (!pet || POINT_KEYS.indexOf(key) < 0) return false;
    var pts = petPoints(pet);
    if (delta > 0) {
      if (freePoints(pet) <= 0) { toast('没有可分配的属性点了，升级后再来'); return false; }
      pts[key] = (pts[key] || 0) + 1;
    } else {
      if ((pts[key] || 0) <= 0) return false;
      pts[key]--;
    }
    persist();
    syncPetHpAfterAlloc(pet);
    return true;
  }
  // 属性变了，同步场景实体血量上限（按原血量比例缩放）
  function syncPetHpAfterAlloc(pet) {
    var p3 = pets3d.find(function (q) { return q.uid === pet.uid; });
    if (p3) {
      var ns = petStat(pet), ratio = p3.maxHp ? p3.hp / p3.maxHp : 1;
      p3.maxHp = ns.maxHp; p3.hp = Math.max(1, Math.round(ns.maxHp * ratio));
      if (p3.hp >= ns.maxHp) p3.down = false;
    }
  }
  function petStat(pet) {
    var star = Math.max(1, Math.min(7, pet.star || 3));
    var L = clampLv(pet.level), q = petQuality(pet), g = q.growth, pts = petPoints(pet);
    var bias = RACE_BIAS[petType(pet)] || RACE_BIAS.physical;
    // 基础值：梦幻召唤兽官方公式 + 少量 0 级基础值（宝宝出生自带属性），与加点无关的部分不变
    var baseHp = Math.round(q.hp * .03 + L * q.hp / 1000);
    var baseMp = Math.round(q.mp * .04 + L * q.mp / 500);
    var baseAtk = Math.round(q.atk * .02 + L * q.atk * (14 + 10 * g) / 7500);
    var baseDef = Math.round(q.def * .015 + L * q.def * (9.4 + 19 / 3 * g) / 7500);
    var baseSpd = Math.round(q.spd * .01);
    var baseSpi = Math.round(q.mp * .02 + L * (q.mp + 1662) * (1 + g) / 7500);
    // 加点收益：严格按梦幻官方召唤兽公式——每点只加一条主属性，另附一份公共「灵力」。
    //   体质 → 气血(成长×6)      + 灵力0.3
    //   魔力 → 魔法(成长×3)      + 灵力0.7
    //   力量 → 伤害(成长×1)      + 灵力0.4
    //   耐力 → 防御(成长×4/3)    + 灵力0.2
    //   敏捷 → 速度(速度资质/1000) 不加灵力
    // 种族式类型只微调主属性转化率(×bias)；灵力系数全类型一致，不乘成长(官方如此)。
    var addHp = g * pts.body * 6 * bias.hp;
    var addMp = g * pts.magic * 3 * bias.mp;
    var addAtk = g * pts.strength * 1.0 * bias.atk;
    var addDef = g * pts.stamina * (4 / 3) * bias.def;
    var addSpd = (pts.agile * q.spd / 1000) * bias.spd;
    var addSpi = pts.body * .3 + pts.magic * .7 + pts.strength * .4 + pts.stamina * .2;
    var maxHp = baseHp + Math.round(addHp);
    var mp    = baseMp + Math.round(addMp);
    var atk   = baseAtk + Math.round(addAtk);
    var def   = baseDef + Math.round(addDef);
    var spd   = baseSpd + Math.round(addSpd);
    var spi   = baseSpi + Math.round(addSpi);
    // 被动技能常驻加成（无 CD，学会即永久生效）
    var sk = pet.skills || [];
    if (sk.indexOf('strong') >= 0)  atk    = Math.round(atk * 1.15);
    if (sk.indexOf('agility') >= 0) spd    = Math.round(spd * 1.2);
    if (sk.indexOf('armor') >= 0)   def    = Math.round(def * 1.15);
    if (sk.indexOf('vigor') >= 0)   maxHp  = Math.round(maxHp * 1.1);
    if (sk.indexOf('focus') >= 0)   spi    = Math.round(spi * 1.1);
    // 装备加成（三格：力量/防御/速度，各自独立）
    var eqs = pet.equips || {};
    ['str', 'def', 'spd'].forEach(function (k) {
      var e = equipById(eqs[k]); if (!e) return;
      if (e.atk) atk += e.atk;
      if (e.spi) spi += e.spi;
      if (e.def) def += e.def;
      if (e.hp)  maxHp += e.hp;
      if (e.spd) spd += e.spd;
    });
    var fdef = spi;   // 梦幻新面板：1 灵力 = 1 法伤 + 1 法防，法防与最终灵力同源（含技能/装备）
    return { maxHp: maxHp, mp: mp, atk: atk, def: def, spd: spd, spi: spi, fdef: fdef,
             growth: g, quality: q, points: pts, slot: star, level: L, type: petType(pet) };
  }
  /* ---- 玩家成长 ----
     玩家五维每级 5 点自由分配；属性公式简洁可预期（区别于幻兽梦幻公式）。
     最终属性 = 基础(等级) + 五维加点 + 8格装备加成。 */
  var P_BASE = { hp: 120, mp: 40, atk: 18, def: 12, spd: 8, spi: 10 };
  var P_GROW = { hp: 22, mp: 7, atk: 4, def: 3, spd: 1.5, spi: 2 };
  var P_POINT_GAIN = { body: { hp: 12 }, magic: { mp: 8, spi: 3 }, strength: { atk: 3 },
                       stamina: { def: 3 }, agile: { spd: 2 } };
  var P_ATTR_NAME = { body: '体质', magic: '魔力', strength: '力量', stamina: '耐力', agile: '敏捷' };
  var P_POINT_KEYS = ['body', 'magic', 'strength', 'stamina', 'agile'];
  function pFreePoints() {
    var pl = G.player, used = 0;
    ['body', 'magic', 'strength', 'stamina', 'agile'].forEach(function (k) { used += (pl.alloc[k] || 0); });
    return Math.max(0, (pl.level - 1) * 5 - used);
  }
  function playerStat(pl) {
    pl = pl || G.player;
    var L = clampPLv(pl.level), a = pl.alloc || {};
    var st = {
      maxHp: Math.round(P_BASE.hp + L * P_GROW.hp),
      mp:    Math.round(P_BASE.mp + L * P_GROW.mp),
      atk:   Math.round(P_BASE.atk + L * P_GROW.atk),
      def:   Math.round(P_BASE.def + L * P_GROW.def),
      spd:   Math.round(P_BASE.spd + L * P_GROW.spd),
      spi:   Math.round(P_BASE.spi + L * P_GROW.spi)
    };
    // 五维加点收益
    Object.keys(P_POINT_GAIN).forEach(function (k) {
      var n = a[k] || 0, gain = P_POINT_GAIN[k];
      Object.keys(gain).forEach(function (attr) { st[attr] = (st[attr] || 0) + Math.round(n * gain[attr]); });
    });
    // 8 格玩家装备加成
    P_SLOT_KEYS.forEach(function (k) {
      var e = pEquipById(pl.equips[k]); if (!e) return;
      ['atk', 'spi', 'def', 'hp', 'mp', 'spd'].forEach(function (attr) {
        if (e[attr]) st[attr === 'hp' ? 'maxHp' : attr] += e[attr];
      });
    });
    st.fdef = st.spi;
    st.level = L;
    return st;
  }
  function pExpNeed(level) { return Math.round(120 * Math.pow(level, 1.45) + 80 * level); }
  function addPlayerExp(amount) {
    var pl = G.player, ups = 0;
    if (pl.level >= MAX_PLAYER_LEVEL) return 0;
    pl.exp = (pl.exp || 0) + amount;
    while (pl.level < MAX_PLAYER_LEVEL && pl.exp >= pExpNeed(pl.level)) { pl.exp -= pExpNeed(pl.level); pl.level++; ups++; }
    if (pl.level >= MAX_PLAYER_LEVEL) pl.exp = 0;
    if (ups > 0) { var st = playerStat(); pl.hp = st.maxHp; pl.mp = st.mp; }
    return ups;
  }
  function allocPoint(key, delta) {
    var pl = G.player;
    if (P_ATTR_NAME[key] == null) return false;
    if (delta > 0) {
      if (pFreePoints() <= 0) { toast('没有可分配的属性点了，升级后再来'); return false; }
      pl.alloc[key] = (pl.alloc[key] || 0) + 1;
    } else {
      if ((pl.alloc[key] || 0) <= 0) return false;
      pl.alloc[key]--;
    }
    var st = playerStat();
    pl.hp = Math.min(pl.hp < 0 ? st.maxHp : pl.hp, st.maxHp);
    if (pl.hp < 0) pl.hp = st.maxHp;
    heroAllocDraft = null;   // 底层直接加点时丢弃面板草稿，避免预览与存档叠加
    persist(); renderHero();
    return true;
  }
  function pHealFull() { var st = playerStat(); G.player.hp = st.maxHp; G.player.mp = st.mp; }
  function pCurHp() { var st = playerStat(); return G.player.hp < 0 ? st.maxHp : Math.min(G.player.hp, st.maxHp); }

  /* ---- 人物加点草稿：面板 +/− 只改草稿，点「确定加点」才写存档（与幻兽面板一致） ---- */
  var heroAllocDraft = null;
  function hDraft() { if (!heroAllocDraft) heroAllocDraft = {}; return heroAllocDraft; }
  function hPoint(key) { return (G.player.alloc[key] || 0) + (hDraft()[key] || 0); }
  function hPointsObj() {
    var o = {};
    P_POINT_KEYS.forEach(function (k) { o[k] = hPoint(k); });
    return o;
  }
  function hFreePoints() {
    var used = 0;
    P_POINT_KEYS.forEach(function (k) { used += hPoint(k); });
    return Math.max(0, (G.player.level - 1) * 5 - used);
  }
  function hDirty() {
    return P_POINT_KEYS.some(function (k) { return (hDraft()[k] || 0) !== 0; });
  }
  function hAllocDelta(key, delta) {
    if (P_ATTR_NAME[key] == null) return false;
    var d = hDraft();
    if (delta > 0) {
      if (hFreePoints() <= 0) { toast('没有可分配的属性点了，升级后再来'); return false; }
      d[key] = (d[key] || 0) + 1;
    } else {
      if (hPoint(key) <= (G.player.alloc[key] || 0)) { toast('已生效的属性点不能退，只能撤回本次加点'); return false; }
      d[key] = (d[key] || 0) - 1;
    }
    renderHero();
    return true;
  }
  function hConfirmAlloc() {
    if (!hDirty()) { toast('还没有待确认的加点'); return false; }
    var pts = hPointsObj(), used = 0;
    P_POINT_KEYS.forEach(function (k) { used += pts[k]; });
    if (used > (G.player.level - 1) * 5) {
      heroAllocDraft = null; toast('属性点超出上限，请重新分配'); renderHero(); return false;
    }
    var oldMax = playerStat().maxHp;
    P_POINT_KEYS.forEach(function (k) { G.player.alloc[k] = pts[k]; });
    heroAllocDraft = null;
    var st = playerStat(), ratio = oldMax > 0 ? pCurHp() / oldMax : 1;
    G.player.hp = Math.min(st.maxHp, Math.max(1, Math.round(st.maxHp * ratio)));
    G.player.mp = Math.min(G.player.mp < 0 ? st.mp : G.player.mp, st.mp);
    if (playerFighter) {
      playerFighter.maxHp = st.maxHp;
      playerFighter.hp = Math.min(st.maxHp, Math.max(1, Math.round(st.maxHp * ratio)));
    }
    persist(); renderHero(); toast('加点已确定，属性正式生效');
    return true;
  }

  /* ---- 师门：玩家只能拜入一个门派，每天 20 个任务，奖励大量角色/幻兽经验 ---- */
  var SECTS = [
    { id: 'qingyun', name: '青云剑宗', icon: '🗡️', color: '#42a5f5', pMul: 1.20, petMul: 1.00,
      desc: '剑气凌云，门规奖掖勤修', perk: '角色经验 +20%' },
    { id: 'wanshou', name: '万兽宗', icon: '🐾', color: '#7cb342', pMul: 1.00, petMul: 1.20,
      desc: '与灵兽同修，驯养一道独步', perk: '幻兽经验 +20%' },
    { id: 'baihua', name: '百花谷', icon: '🌸', color: '#ec407a', pMul: 1.10, petMul: 1.10,
      desc: '草木有情，滋养经脉与灵宠', perk: '双方经验 +10%，交付后回满血蓝' }
  ];
  var SECT_TASK_TYPES = [
    { key: 'greet',    icon: '🙇', name: '师门请安', desc: '向掌门请安一次',       target: 1 },
    { key: 'kill',     icon: '⚔️', name: '巡山除害', desc: '击败怪物 2 只',       target: 2 },
    { key: 'train',    icon: '🐾', name: '驯兽修行', desc: '培养幻兽获得经验',     target: 2 },
    { key: 'practice', icon: '🥋', name: '门派演练', desc: '完成一次门派演练',     target: 1 },
    { key: 'capture',  icon: '🕸️', name: '收服灵宠', desc: '捕捉一只幻兽',        target: 1 },
    { key: 'forge',    icon: '🔨', name: '门派铸造', desc: '打造一件人物装备',     target: 1 }
  ];
  function findSect(id) { return SECTS.find(function (s) { return s.id === id; }) || null; }
  function sectSeed(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function sectDailyTasks() {
    var seed = sectSeed(todayKey() + ':' + (G.sect.id || ''));
    function rnd() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
    var list = [];
    for (var i = 0; i < 20; i++) {
      // 六种课业轮换，难度随序号缓慢上升；每天固定 20 个，跨天自动换新
      var base = SECT_TASK_TYPES[(i + Math.floor(rnd() * 2)) % SECT_TASK_TYPES.length];
      var target = base.target + Math.floor(i / 14);
      list.push({ id: i + 1, type: base.key, name: base.name, icon: base.icon,
                  desc: base.desc, target: target, progress: 0, claimed: false });
    }
    return list;
  }
  function sectEnsureDaily() {
    if (!G.sect || !G.sect.id) return false;
    if (G.sect.day !== todayKey() || !Array.isArray(G.sect.tasks) || G.sect.tasks.length !== 20) {
      G.sect.day = todayKey();
      G.sect.tasks = sectDailyTasks();
      persist();
      return true;
    }
    return false;
  }
  function sectProgress(type, n) {
    if (!G.sect || !G.sect.id) return 0;
    sectEnsureDaily();
    var step = Math.max(1, n || 1), ready = 0, first = '';
    G.sect.tasks.forEach(function (t) {
      if (t.claimed || t.type !== type) return;
      var before = t.progress || 0;
      t.progress = Math.min(t.target, before + step);
      if (before < t.target && t.progress >= t.target) { ready++; if (!first) first = t.name; }
    });
    if (ready) toast('📜 ' + ready + ' 个师门任务可交付：' + first);
    persist(); renderSect();
    return ready;
  }
  function sectClaim(idx) {
    sectEnsureDaily();
    var t = G.sect.tasks[idx];
    if (!t || t.claimed || (t.progress || 0) < t.target) { toast('这个师门任务还没完成'); return false; }
    var sec = findSect(G.sect.id); if (!sec) return false;
    var pl = G.player;
    var pGain = Math.max(1, Math.round(pExpNeed(pl.level) * 1.2 * sec.pMul));
    var petNeed = G.pets.length
      ? Math.max.apply(null, G.pets.map(function (x) { return expNeed(x.level || 1); }))
      : expNeed(1);
    var petGain = Math.max(1, Math.round(petNeed * 1.2 * sec.pMul));
    var pUps = addPlayerExp(pGain), petUps = 0;
    G.pets.forEach(function (pet) { petUps += addExp(pet, petGain); });
    t.claimed = true; G.sect.doneTotal = (G.sect.doneTotal || 0) + 1;
    if (sec.id === 'baihua') {
      pHealFull();
      G.pets.forEach(function (pet) { var p3 = pets3d.find(function (q) { return q.uid === pet.uid; }); if (p3) { p3.hp = p3.maxHp; p3.down = false; } });
    }
    enforceDeployLevel();
    persist(); renderSect(); renderHero(); renderPanel(); renderBag();
    toast('✅ ' + t.name + ' 交付完成！角色 EXP+' + pGain + '（↑' + pUps + '级） · 幻兽 EXP+' + petGain + (petUps ? '（有幻兽升级）' : ''));
    return true;
  }
  function sectClaimReady() {
    sectEnsureDaily();
    var n = 0;
    for (var i = 0; i < G.sect.tasks.length; i++) {
      var t = G.sect.tasks[i];
      if (!t.claimed && (t.progress || 0) >= t.target) { if (sectClaim(i)) n++; }
    }
    if (!n) toast('还没有可交付的师门任务');
    return n;
  }
  function joinSect(id) {
    var sec = findSect(id); if (!sec) return false;
    if (G.sect.id) { toast('已经拜入「' + findSect(G.sect.id).name + '」，不能同时拜入多个师门'); return false; }
    G.sect.id = sec.id; G.sect.joinedAt = Date.now();
    G.sect.day = ''; G.sect.tasks = [];
    sectEnsureDaily();
    persist(); renderSect();
    toast('🙏 拜入「' + sec.name + '」！今日 20 个师门任务已发放（' + sec.perk + '）');
    return true;
  }
  function sectGreet() { if (!G.sect.id) return; sectProgress('greet', 1); toast('🙇 掌门：好好修行，莫负师门。'); }
  function sectPractice() { if (!G.sect.id) return; sectProgress('practice', 1); toast('🥋 门派演练完成，筋骨舒展。'); }
  function sectTrain() {
    if (!G.sect.id) return;
    var team = teamPets();
    if (!team.length) { toast('没有出战幻兽可训，先去幻兽栏上阵一只'); return; }
    var gain = Math.max(4, Math.round(expNeed(team[0].level || 1) * 0.25));
    team.forEach(function (pet) { addExp(pet, gain); });
    sectProgress('train', 1);
    persist(); renderPanel();
    toast('🐾 训宠完成，出战幻兽 EXP+' + gain);
  }
  // 幻兽比角色高 10 级 → 自动下阵；上阵时也再次校验
  function enforceDeployLevel() {
    if (!G || !G.pets) return false;
    var changed = false, names = [];
    G.pets.forEach(function (pet) {
      if (pet.active && !canDeployPet(pet)) { pet.active = false; changed = true; names.push(pet.name); }
    });
    if (changed) {
      if (entityApi) syncTeamMeshes();
      renderPanel(); renderBag();
      toast('🚫 ' + names.join('、') + ' 高于角色 10 级，已自动下阵');
    }
    return changed;
  }
  function renderSect() {
    var box = $('rpgSect'); if (!box) return;
    var sec = findSect(G.sect.id);
    if (!sec) {
      var cards = SECTS.map(function (s) {
        return '<div class="rpg-sect-card" style="--sc:' + s.color + '">' +
          '<div class="rpg-sect-ic">' + s.icon + '</div>' +
          '<div class="rpg-sect-info"><b>' + s.name + '</b>' +
          '<span class="rpg-mini">' + s.desc + ' · <em>' + s.perk + '</em></span></div>' +
          '<button data-sjoin="' + s.id + '">拜师</button></div>';
      }).join('');
      box.innerHTML = '<div class="rpg-sect-cardbox">' +
        '<button class="rpg-px" title="关闭">×</button>' +
        '<h3>🏯 师门接引</h3>' +
        '<div class="rpg-mini" style="margin-bottom:8px">一生只拜一师。选定师门后，每天可领 20 个师门任务，交付可得大量角色与幻兽经验。</div>' + cards + '</div>';
    } else {
      sectEnsureDaily();
      var done = G.sect.tasks.filter(function (t) { return t.claimed; }).length;
      var ready = G.sect.tasks.filter(function (t) { return !t.claimed && (t.progress || 0) >= t.target; }).length;
      var rows = G.sect.tasks.map(function (t, i) {
        var pct = Math.min(100, Math.round((t.progress || 0) / t.target * 100));
        var btn = t.claimed ? '<span class="rpg-sect-done">已交付</span>'
          : ((t.progress || 0) >= t.target
            ? '<button data-sclaim="' + i + '">交付</button>'
            : '<span class="rpg-sect-pg">' + (t.progress || 0) + '/' + t.target + '</span>');
        return '<div class="rpg-sect-task' + (t.claimed ? ' done' : '') + '">' +
          '<span class="rpg-sect-ti">' + t.icon + '</span>' +
          '<span class="rpg-sect-tn"><b>' + t.name + '</b><small>' + t.desc + '</small>' +
          '<i class="rpg-sect-bar"><u style="width:' + pct + '%"></u></i></span>' + btn + '</div>';
      }).join('');
      box.innerHTML = '<div class="rpg-sect-cardbox">' +
        '<button class="rpg-px" title="关闭">×</button>' +
        '<h3>' + sec.icon + ' ' + sec.name + ' <span class="rpg-mini">掌门门下</span></h3>' +
        '<div class="rpg-sect-head"><div>今日任务 <b>' + done + '/20</b></div>' +
        '<div>可交付 <b style="color:#c62828">' + ready + '</b></div><div>累计 <b>' + (G.sect.doneTotal || 0) + '</b></div></div>' +
        '<div class="rpg-sect-acts">' +
        '<button data-sact="greet">🙇 请安</button>' +
        '<button data-sact="practice">🥋 演练</button>' +
        '<button data-sact="train">🐾 训宠</button>' +
        '<button data-sclaimall="1"' + (ready ? '' : ' disabled') + '>一键交付(' + ready + ')</button></div>' +
        '<div class="rpg-mini" style="margin:4px 0">巡山/收服/铸造任务由打怪、捕捉、打造自动计入。' + sec.perk + '。</div>' +
        '<div class="rpg-sect-list">' + rows + '</div></div>';
    }
    box.querySelectorAll('[data-sjoin]').forEach(function (b) {
      b.onclick = function () { joinSect(b.getAttribute('data-sjoin')); };
    });
    box.querySelectorAll('[data-sact]').forEach(function (b) {
      b.onclick = function () {
        var k = b.getAttribute('data-sact');
        if (k === 'greet') sectGreet(); else if (k === 'practice') sectPractice(); else sectTrain();
      };
    });
    box.querySelectorAll('[data-sclaim]').forEach(function (b) {
      b.onclick = function () { sectClaim(parseInt(b.getAttribute('data-sclaim'), 10)); };
    });
    var all = box.querySelector('[data-sclaimall]'); if (all) all.onclick = sectClaimReady;
  }
  function openSect() {
    togglePanel('rpgSect', renderSect);
    var mask = $('rpgSectMask'), box = $('rpgSect');
    if (mask && box && !box.classList.contains('hidden')) mask.classList.remove('hidden');
  }
  function closeSect() {
    var mask = $('rpgSectMask'), box = $('rpgSect');
    if (mask) mask.classList.add('hidden');
    if (box) box.classList.add('hidden');
  }

  function dmgOf(pet, skill) {
    var st = petStat(pet);
    var elem = skill.elem || petElem(pet);
    // 法系技能走灵力，物理技能走伤害
    var base = (skill.elem ? st.spi : st.atk) + skill.power;
    // 经统一门面读取地区；宿主旧版以 let S 声明，window.S 恒为 undefined
    var region = (window.__game && window.__game.state && window.__game.state.region)
      ? window.__game.state.region() : 'shui';
    if (HOME_BONUS[region] === elem) base *= 1.3;
    return Math.round(base * (0.85 + Math.random() * 0.3));
  }
  // 升级经验曲线（梦幻式随等级递增）
  function expNeed(level) { return Math.round(100 * Math.pow(level, 1.5) + 100 * level); }
  function addExp(pet, amount) {
    if (pet.level >= MAX_LEVEL) return 0;
    // 升级前先把当前等级的自动分配固化为 alloc，这样每升 1 级新增的 5 点才真正变成可自由分配的点
    petPoints(pet);
    pet.exp = (pet.exp || 0) + amount;
    var ups = 0;
    while (pet.level < MAX_LEVEL && pet.exp >= expNeed(pet.level)) {
      pet.exp -= expNeed(pet.level); pet.level++; ups++;
    }
    if (pet.level >= MAX_LEVEL) pet.exp = 0;
    if (ups > 0) pet.mp = petStat(pet).mp;   // 升级回满魔法
    return ups;
  }
  function inCity(x, z) {
    return CITIES.some(function (c) { return x >= c.x1 && x <= c.x2 && z >= c.z1 && z <= c.z2; });
  }
  function cityName(x, z) {
    var c = CITIES.find(function (c) { return x >= c.x1 && x <= c.x2 && z >= c.z1 && z <= c.z2; });
    return c ? c.name : '';
  }

  /* ---- 副本进出 ---- */
  function clearEntities() {
    bosses.forEach(function (b) { if (entityApi && b.vis) entityApi.remove(b.vis.group); if (b.bar && b.bar.el) b.bar.el.remove(); });
    bosses.length = 0;
    drops.forEach(function (d) { if (entityApi && d.vis) entityApi.remove(d.vis.group); if (d.bar && d.bar.el) d.bar.el.remove(); });
    drops.length = 0;
    var cb = $('rpgCapture'); if (cb) cb.style.display = 'none';
  }
  function enterDungeon(id) {
    var dg = DUNGEONS.find(function (d) { return d.id === id; });
    if (!dg) return;
    if (!api) { toast('场景未就绪'); return; }
    currentDungeon = id;
    // 每日次数校验（存档计数，跨天重置）
    if (!G.dungeonRuns) G.dungeonRuns = {};
    var day = todayKey();
    if (G.dungeonRuns.day !== day) { G.dungeonRuns = { day: day }; }
    if ((G.dungeonRuns[id] || 0) >= dg.daily) { toast('今日「' + dg.name + '」次数已用完'); currentDungeon = null; return; }
    G.dungeonRuns[id] = (G.dungeonRuns[id] || 0) + 1;
    persist();
    clearEntities();
    // 切到独立副本地图（主世界整层隐藏，露出专属地面/边界/装饰）
    if (api && typeof api.enterDungeonScene === 'function') {
      var sc = api.enterDungeonScene(id);
      if (sc) { dg.arena.x = sc.x; dg.arena.z = sc.z; }
    } else {
      api.moveTo(dg.arena.x, dg.arena.z);
    }
    // 副本按固定波次刷怪（小怪/精英/BOSS），数量有限、清完为止，不无限刷新
    currentWave = 0; waveClearDelay = -1; waveClearedFor = null;
    spawnWave(dg, 0);
    snapPetsToPlayer();   // 出战宠瞬移到副本落点身边
    closeAllPanels();
    renderDungeon();
    var mm = $('rpgMmName'); if (mm) mm.textContent = dg.name;
    toast('⚔️ 进入 ' + dg.name + '（Lv.' + dg.lv + ' ' + dg.diff + '）· 第1/' + dg.waves.length + '波 · 今日剩余 ' + (dg.daily - G.dungeonRuns[id]) + ' 次');
  }
  function exitDungeon() {
    if (!currentDungeon) { toast('当前不在副本中'); return; }
    var dg = DUNGEONS.find(function (d) { return d.id === currentDungeon; });
    currentDungeon = null;
    clearEntities();
    // 退出独立副本地图，恢复主世界整层
    if (api && typeof api.exitDungeonScene === 'function') api.exitDungeonScene();
    if (dg && api) {
      api.moveTo(dg.city.x, dg.city.z);
      if (typeof api.snapCamTo === 'function') api.snapCamTo(dg.city.x, dg.city.z);
    }
    currentWave = 0; waveClearDelay = -1;
    // 回主城恢复少量野外野怪（保持主城周边有一点野外生态，且仍可无限补刷）
    for (var i = 0; i < 4; i++) spawnBoss();
    snapPetsToPlayer();   // 出战宠瞬移回主城身边
    closeAllPanels();
    renderDungeon();
    var mm = $('rpgMmName'); if (mm) mm.textContent = '主城';
    if (typeof window.showJoystick === 'function') window.showJoystick();
    toast('返回 ' + (dg ? dg.cityName : '主城'));
  }
  // 按当前副本的第 idx 波配置刷怪，返回本波刷出的怪物数
  function spawnWave(dg, idx) {
    if (!dg || !dg.waves || !dg.waves[idx]) return 0;
    var w = dg.waves[idx], n = 0;
    ['minion', 'elite', 'boss'].forEach(function (tier) {
      for (var i = 0; i < (w[tier] || 0); i++) { spawnBoss(tier, idx); n++; }
    });
    return n;
  }
  // 当前副本是否还有活着的怪（用于波次推进判定）
  function waveAliveCount() {
    return bosses.filter(function (b) { return !b.dead; }).length;
  }
  // 面板互斥切换：点一个入口，关掉其它所有面板 + 二级菜单，避免叠在一起/关不掉。
  // 必须在模块作用域（不能在 buildUI 内部），否则 integrateButtons 等外部函数调不到。
  function togglePanel(id, render) {
    closeDetail(); closeCodex(); closeSocial();
    if (id !== 'rpgHero') closeHero();
    if (id !== 'rpgSect') closeSect();
    ['rpgPanel', 'rpgShop', 'rpgStore', 'rpgBag', 'rpgHero', 'rpgBreed', 'rpgDungeon', 'rpgCodex', 'rpgSect'].forEach(function (x) {
      if (x !== id && $(x)) $(x).classList.add('hidden');
    });
    var pm = $('rpgPetMenu'); if (pm) pm.classList.add('hidden');
    var el = $(id); if (!el) return;
    var willShow = el.classList.contains('hidden');
    el.classList.toggle('hidden');
    if (willShow && render) render();
  }
  // 图鉴弹窗开关：遮罩 + 卡片同显同隐，任何其它面板打开时都会先关掉它
  function openCodex() {
    closeDetail(); closeSocial(); closeHero(); closeSect();
    ['rpgPanel', 'rpgShop', 'rpgStore', 'rpgBag', 'rpgHero', 'rpgBreed', 'rpgDungeon'].forEach(function (x) {
      var el = $(x); if (el) el.classList.add('hidden');
    });
    var pm = $('rpgPetMenu'); if (pm) pm.classList.add('hidden');
    var mask = $('rpgCodexMask'), box = $('rpgCodex');
    if (mask) mask.classList.remove('hidden');
    if (box) { box.classList.remove('hidden'); renderRpgCodex(); }
  }
  function closeCodex() {
    var mask = $('rpgCodexMask'), box = $('rpgCodex');
    if (mask) mask.classList.add('hidden');
    if (box) box.classList.add('hidden');
  }
  // 好友弹窗开关：与图鉴弹窗同款互斥逻辑
  function openSocial() {
    closeDetail(); closeCodex(); closeHero(); closeSect();
    ['rpgPanel', 'rpgShop', 'rpgStore', 'rpgBag', 'rpgHero', 'rpgBreed', 'rpgDungeon'].forEach(function (x) {
      var el = $(x); if (el) el.classList.add('hidden');
    });
    var pm = $('rpgPetMenu'); if (pm) pm.classList.add('hidden');
    var mask = $('rpgSocialMask'), box = $('rpgSocial');
    if (mask) mask.classList.remove('hidden');
    if (box) { box.classList.remove('hidden'); renderRpgSocial(); }
  }
  function closeSocial() {
    var mask = $('rpgSocialMask'), box = $('rpgSocial');
    if (mask) mask.classList.add('hidden');
    if (box) box.classList.add('hidden');
  }
  // 人物面板：与幻兽属性面板同款「遮罩 + 居中双窗口」，关闭时丢弃未确认加点草稿
  function openHero() {
    togglePanel('rpgHero', renderHero);
    var mask = $('rpgHeroMask');
    if (mask && !$('rpgHero').classList.contains('hidden')) mask.classList.remove('hidden');
  }
  function closeHero() {
    heroAllocDraft = null;
    var mask = $('rpgHeroMask'), box = $('rpgHero');
    if (mask) mask.classList.add('hidden');
    if (box) box.classList.add('hidden');
  }
  // 统一关闭所有浮层面板（进/出副本、二级菜单切换时调用），避免遮住场景
  function closeAllPanels() {
    ['rpgPanel', 'rpgShop', 'rpgStore', 'rpgBag', 'rpgHero', 'rpgBreed', 'rpgDungeon', 'rpgCodex', 'rpgSect'].forEach(function (x) {
      var el = $(x); if (el) el.classList.add('hidden');
    });
    closeCodex(); closeSocial(); closeHero(); closeSect();
    var pm = $('rpgPetMenu'); if (pm) pm.classList.add('hidden');
    closeDetail();
  }

  /* ============================ 3D 实体 ============================ */
  var api = null, entityApi = null;
  var pets3d = [], bosses = [], drops = [], floaters = [], supplyMeshes = [];
  function makeBugTexture(sp, color) {
    // Q 版像素虫精灵（星级光晕由引擎叠加），emoji 仅作精灵库缺失时的回退
    var S = 128;
    var c = document.createElement('canvas'); c.width = S; c.height = S;
    var x = c.getContext('2d');
    x.clearRect(0, 0, S, S);
    // 星级光晕底色（低透明），让虫在场景里更醒目
    if (color) {
      var grd = x.createRadialGradient(S/2, S/2, 8, S/2, S/2, S/2);
      grd.addColorStop(0, color); grd.addColorStop(1, 'rgba(0,0,0,0)');
      x.globalAlpha = .26; x.fillStyle = grd;
      x.beginPath(); x.arc(S/2, S/2, S/2, 0, 6.2832); x.fill(); x.globalAlpha = 1;
    }
    var QB = window.Q_BUG_SPRITES;
    var sprite = QB && QB.get ? QB.get(QB.keyOf(sp)) : null;
    if (sprite) {
      x.imageSmoothingEnabled = false;
      var sc = Math.floor((S * .86) / Math.max(sprite.width, sprite.height));
      var w = sprite.width * sc, h = sprite.height * sc;
      x.drawImage(sprite, Math.round((S - w) / 2), Math.round((S - h) / 2), w, h);
    } else {
      var emoji = (typeof sp === 'string') ? sp : ((sp && sp.emoji) || '🦋');
      x.font = '96px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(emoji, S/2, S/2 + 6);
    }
    var t = new THREE.CanvasTexture(c);
    if (t.colorSpace !== undefined) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function makeBugMesh(sp, color, h, star) {
    var g = new THREE.Group();
    var m = new THREE.Mesh(new THREE.PlaneGeometry(h, h),
      new THREE.MeshBasicMaterial({ map: makeBugTexture(sp, color), transparent: true, alphaTest: .02, side: THREE.DoubleSide, depthWrite: false }));
    m.position.y = h / 2; m.frustumCulled = false;
    g.add(m);
    if (star) {
      var ring = new THREE.Mesh(new THREE.RingGeometry(h * 0.45, h * 0.58, 24),
        new THREE.MeshBasicMaterial({ color: STAR_COLORS[star - 1], transparent: true, opacity: .85, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 1; g.add(ring);
    }
    entityApi.add(g);
    return { group: g, body: m, size: h };
  }
  // 让竖直虫面片始终正对相机（billboard）：否则俯视 3D 相机下平面转到侧面会变成一条线看不见
  function faceCamera(mesh) {
    if (!entityApi || !mesh) return;
    entityApi.face(mesh);
  }
  function makeSupplyMesh(s) {
    var g = new THREE.Group();
    var ring = new THREE.Mesh(new THREE.RingGeometry(s.r * .82, s.r, 40),
      new THREE.MeshBasicMaterial({ color: '#4caf50', transparent: true, opacity: .45, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 2; g.add(ring);
    var core = new THREE.Mesh(new THREE.RingGeometry(3, 5, 24),
      new THREE.MeshBasicMaterial({ color: '#a5d6a7', transparent: true, opacity: .75, side: THREE.DoubleSide }));
    core.rotation.x = -Math.PI / 2; core.position.y = 2.4; g.add(core);
    g.position.set(s.x, 0, s.z); entityApi.add(g); return g;
  }

  // 副本传送门：三大主城各一个蓝色光环，靠近显示"进入副本"按钮
  var portalMeshes = [];
  function makePortalMesh(dg) {
    var g = new THREE.Group();
    var ring = new THREE.Mesh(new THREE.RingGeometry(3 * T * .82, 3 * T, 40),
      new THREE.MeshBasicMaterial({ color: dg.color, transparent: true, opacity: .5, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 2; g.add(ring);
    var core = new THREE.Mesh(new THREE.RingGeometry(1.6 * T, 2 * T, 32),
      new THREE.MeshBasicMaterial({ color: '#bbdefb', transparent: true, opacity: .8, side: THREE.DoubleSide }));
    core.rotation.x = -Math.PI / 2; core.position.y = 2.6; g.add(core);
    g.position.set(dg.city.x, 0, dg.city.z); entityApi.add(g);
    return { group: g, ring: ring, dg: dg };
  }

  // 城中独立 NPC：每家店面一个掌柜 + 一位师门接引使，必须与 NPC 对话才能打开对应界面
  var STORE_NPCS = [
    { id: 'general', kind: 'shop', name: '🛒 杂货铺', npc: '货郎阿福', icon: '🛒', x: PX(485), z: PZ(920),
      color: '#ffb300', desc: '捕捉道具 · 神秘商店' },
    { id: 'weapon',  kind: 'gear', name: '⚔️ 武器店', npc: '铁匠老周', icon: '⚔️', x: PX(485), z: PZ(650),
      color: '#ef5350', tab: 'weapon', desc: '铁匠铺 · 买武器 / 打造武器' },
    { id: 'cloth',   kind: 'gear', name: '🧵 服装店', npc: '裁缝阿芸', icon: '🧵', x: PX(1255), z: PZ(650),
      color: '#42a5f5', tab: 'cloth', desc: '裁缝铺 · 头盔/衣服/裤子/鞋子' },
    { id: 'jewelry', kind: 'gear', name: '💍 饰品店', npc: '首饰匠小满', icon: '💍', x: PX(1255), z: PZ(920),
      color: '#ab47bc', tab: 'jewelry', desc: '首饰铺 · 手镯/项链/耳环' },
    { id: 'sect',    kind: 'sect', name: '🏯 师门接引', npc: '接引长老', icon: '🏯', x: PX(900), z: PZ(472),
      color: '#26a69a', desc: '拜师 · 每日 20 个师门任务' }
  ];
  var storeNpcMeshes = [];
  function makeStoreNpcMesh(sn) {
    var g = new THREE.Group();
    var c = document.createElement('canvas'); c.width = 96; c.height = 96;
    var x = c.getContext('2d');
    var grd = x.createRadialGradient(48, 48, 6, 48, 48, 44);
    grd.addColorStop(0, sn.color); grd.addColorStop(1, 'rgba(0,0,0,0)');
    x.globalAlpha = .45; x.fillStyle = grd; x.beginPath(); x.arc(48, 48, 44, 0, 6.2832); x.fill(); x.globalAlpha = 1;
    x.font = '58px "Segoe UI Emoji","Apple Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(sn.icon || '🏪', 48, 50);
    var tex = new THREE.CanvasTexture(c);
    if (tex.colorSpace !== undefined) tex.colorSpace = THREE.SRGBColorSpace;
    // NPC 本体：总高严格等于 SCALE.world.human，所有部件与配件均从唯一标准派生
    var SC = window.SCALE, H = (SC && SC.world.human) || T;
    var NP = (SC && SC.npc) || { signSize: 1, signY: 2.6, ringRadius: 1.5, ringInner: 1.28, ringY: 0.12 };
    var bodyH = H * .44, headR = H * .19, hatH = H * .18;
    var body = new THREE.Mesh(new THREE.CylinderGeometry(H * .28, H * .375, bodyH, 8),
      new THREE.MeshLambertMaterial({ color: sn.color }));
    body.position.y = bodyH / 2; g.add(body);
    var head = new THREE.Mesh(new THREE.SphereGeometry(headR, 10, 8),
      new THREE.MeshLambertMaterial({ color: '#ffd9b3' }));
    head.position.y = bodyH + headR * .9; g.add(head);
    var hat = new THREE.Mesh(new THREE.ConeGeometry(H * .5, hatH, 10),
      new THREE.MeshLambertMaterial({ color: '#3a2a1a' }));
    hat.position.y = H - hatH / 2; g.add(hat);
    var signSize = NP.signSize * H;
    var sign = new THREE.Mesh(new THREE.PlaneGeometry(signSize, signSize),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: .02, side: THREE.DoubleSide, depthWrite: false }));
    sign.position.y = NP.signY * H; sign.frustumCulled = false; g.add(sign);
    var ring = new THREE.Mesh(new THREE.RingGeometry(NP.ringInner * H, NP.ringRadius * H, 36),
      new THREE.MeshBasicMaterial({ color: sn.color, transparent: true, opacity: .55, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = NP.ringY * H; g.add(ring);
    g.userData.humanH = H; g.userData.signSize = signSize; g.userData.ringOuterR = NP.ringRadius * H;
    g.userData.npcId = sn.id;
    g.position.set(sn.x, 0, sn.z); entityApi.add(g);
    return { group: g, sign: sign, ring: ring, sn: sn };
  }

  /* ---------------- 队伍 ---------------- */
  // 出战编队：按每只幻兽自己的 active 标记决定，最多 TEAM_SIZE 只
  function teamPets() { return G.pets.filter(function (p) { return p.active; }).slice(0, TEAM_SIZE); }
  // 性别徽标：♂公（蓝）/♀母（粉），幻兽栏 / 详情列表 / 图鉴统一用这一处
  function sexBadge(sex) {
    if (sex !== 'F' && sex !== 'M') return '';
    return '<span class="rpg-sex ' + (sex === 'M' ? 'm' : 'f') + '" title="' + (sex === 'M' ? '公' : '母') + '">' +
           (sex === 'M' ? '♂' : '♀') + '</span>';
  }
  // 全项目唯一的幻兽排列规则（幻兽栏 + 详情左侧列表共用，避免两处顺序不一致）：
  // 出战优先 → 星级高 → 等级高 → 获得顺序（uid 小在前，即先得到的靠前）
  function sortPets(list) {
    return list.slice().sort(function (a, b) {
      if (!!a.active !== !!b.active) return a.active ? -1 : 1;
      var sa = a.star || 1, sb = b.star || 1;
      if (sa !== sb) return sb - sa;
      var la = a.level || 1, lb = b.level || 1;
      if (la !== lb) return lb - la;
      return (a.uid || 0) - (b.uid || 0);
    });
  }
  function syncTeamMeshes() {
    var team = teamPets();
    // 移除多余的（队伍缩小时）
    while (pets3d.length > team.length) { var ex = pets3d.pop(); entityApi.remove(ex.vis.group); if (ex.bar) ex.bar.el.remove(); }
    team.forEach(function (pet, i) {
      var sp = findSpecies(pet.sid);
      var st = petStat(pet);
      if (!pets3d[i] || pets3d[i].uid !== pet.uid) {
        if (pets3d[i]) { entityApi.remove(pets3d[i].vis.group); if (pets3d[i].bar) pets3d[i].bar.el.remove(); }
        pets3d[i] = { uid: pet.uid, slot: i, vis: makeBugMesh(sp, ELEM_COLOR[elemOf(sp.shape)], PET_SIZE, pet.star),
                      hp: st.maxHp, maxHp: st.maxHp, atkCd: Math.random(), down: false, target: null, state: 'follow',
                      tx: 0, tz: 0, phase: Math.random() * 6.28 };
        var pp = api.getPlayer();
        var op = orbitPos(i, team.length, performance.now(), pp.x, pp.z);
        pets3d[i].vis.group.position.set(op.x, 0, op.z);
      } else {
        pets3d[i].slot = i; pets3d[i].maxHp = st.maxHp;
      }
    });
  }
  // 把全部出战宠立即瞬移到玩家身边的编队位（进/出副本、战败回城时调用，避免慢慢跑一大段）
  function snapPetsToPlayer() {
    if (!api) return;
    var pp = api.getPlayer(), n = pets3d.length, now = performance.now();
    pets3d.forEach(function (pet, i) {
      var op = orbitPos(i, n, now, pp.x, pp.z);
      pet.vis.group.position.set(op.x, 0, op.z);
      pet.state = 'follow'; pet.target = null;
    });
  }
  function petByUid(uid) { return G.pets.find(function (p) { return p.uid === uid; }); }
  // 幻兽血量：出战中的读 3D 实体实时值；待命的读存档字段（缺省视为满血）
  function petHp(pet) {
    var max = petStat(pet).maxHp;
    var p3 = pets3d.find(function (p) { return p.uid === pet.uid; });
    if (p3) return { hp: Math.max(0, Math.round(p3.hp)), max: p3.maxHp || max };
    return { hp: pet.hp != null ? Math.max(0, Math.min(pet.hp, max)) : max, max: max };
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function popFloater(x, z, text, color) { floaters.push({ x: x, z: z, text: text, color: color, t: 0 }); }

  /* ---------------- 刷新 / 战斗 ---------------- */
  function spawnBoss(tier, wave) {
    if (!api) return;
    tier = tier || 'wild';              // wild=野外普通怪；minion/elite/boss=副本分级怪
    var waveIdx = wave || 0;
    var cfg = MOB_TIERS[tier] || MOB_TIERS.wild;
    // 副本内只刷本区域虫种（+all 通用虫）；野外刷全池
    var pool = SPECIES;
    if (currentDungeon) {
      var dg = DUNGEONS.find(function (d) { return d.id === currentDungeon; });
      if (dg) {
        var local = SPECIES.filter(function (s) { return s.region === dg.region || s.region === 'all'; });
        if (local.length) pool = local;
      }
    }
    var sp = pool[Math.floor(Math.random() * pool.length)];
    var star = rollStar(sp);
    if (cfg.starAdj) star = Math.max(1, Math.min(STAR_COLORS.length, star + cfg.starAdj));
    // 在玩家周围 12~16T 找非安全区点刷新，保证看得见又不进村
    var pp = api.getPlayer();
    var pt = null;
    for (var tries = 0; tries < 12; tries++) {
      var ang = Math.random() * Math.PI * 2, dist = (12 + Math.random() * 4) * T;
      var c = { x: pp.x + Math.cos(ang) * dist, z: pp.z + Math.sin(ang) * dist };
      var inArena = true;
      if (currentDungeon) {
        // 副本里必须落在独立地图的边界内
        var dm = api.getDungeonScene && api.getDungeonScene();
        inArena = !dm || (Math.abs(c.x - pp.x) <= 15 * T && Math.abs(c.z - pp.z) <= 13 * T);
      }
      if (inArena && !inCity(c.x, c.z) && c.x > 0 && c.z > 0 && c.x < 88 * T && c.z < 60 * T) { pt = c; break; }
    }
    if (!pt) pt = { x: pp.x + (currentDungeon ? 10 : 14) * T, z: pp.z };
    // 等级：副本怪按副本推荐等级+每波递增；野外怪跟随出战队伍平均等级
    var team = teamPets(), bossLv;
    if (currentDungeon) {
      var cdg = DUNGEONS.find(function (d) { return d.id === currentDungeon; });
      bossLv = (cdg ? cdg.lv : 1) + waveIdx * 2;
    } else {
      bossLv = team.length
        ? clampLv(team.reduce(function (a, p) { return a + (p.level || 1); }, 0) / team.length)
        : 1;
    }
    var fake = { sid: sp.id, star: star, level: bossLv, qualitySeed: Math.random() };
    var bst = petStat(fake);
    var hp = Math.max(20, Math.round(bst.maxHp * cfg.hp));
    // 怪物本身就是昆虫（孵化美术），按分级放大尺寸一眼辨识；BOSS 用星级配色，其余用分级色
    var visColor = (tier === 'boss' || tier === 'wild') ? STAR_COLORS[star - 1] : cfg.color;
    var vis = makeBugMesh(sp, visColor, cfg.size + star * 3, star);
    bosses.push({
      sp: sp, star: star, tier: tier, wave: waveIdx, level: bossLv,
      elem: elemOf(sp.shape), hp: hp, maxHp: hp,
      atk: Math.max(3, Math.round(bst.atk * cfg.atk)), home: { x: pt.x, z: pt.z }, x: pt.x, z: pt.z,
      vis: vis, phase: Math.random() * 6.28, dead: false, respawn: 0, hitCd: 0,
      capturable: cfg.capturable, expMul: cfg.exp, coinMul: cfg.coin, tierName: cfg.name
    });
  }
  function nearestPet(x, z, onlyAlive) {
    var best = null, bd = 1e9;
    pets3d.forEach(function (p) {
      if (onlyAlive && p.down) return;
      var g = p.vis.group.position, dx = x - g.x, dz = z - g.z, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = p; }
    });
    return best ? { pet: best, dist: Math.sqrt(bd) } : null;
  }
  /* ---- 玩家独立战斗单位 ----
     主角本体由玩家操控移动，不能自动追击；所以玩家站桩自动攻击「进入自身范围」的怪，
     同时会被靠近的怪攻击。玩家有独立血条，倒下或全宠倒下即战败回城。 */
  var P_ATTACK_R = 6 * T;              // 玩家普攻命中距离
  var P_ATK_CD = 0.9;                  // 玩家普攻间隔（秒）
  var playerFighter = null;            // { hp, maxHp, atkCd, down, bar }
  function initPlayerFighter() {
    var st = playerStat();
    if (!playerFighter) playerFighter = { atkCd: 0, down: false, bar: null, labelUntil: 0, __barKind: 'player' };
    playerFighter.maxHp = st.maxHp;
    playerFighter.hp = pCurHp();
    if (playerFighter.hp <= 0) { playerFighter.hp = st.maxHp; G.player.hp = st.maxHp; }  // 登录满血开场
  }
  function playerAttackTarget(dt, px, pz, safeNow) {
    var f = playerFighter; if (!f) return;
    f.atkCd -= dt;
    if (safeNow || f.down) return;
    var best = null, bd = P_ATTACK_R * P_ATTACK_R;
    bosses.forEach(function (b) {
      if (b.dead) return;
      var dx = px - b.x, dz = pz - b.z, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = b; }
    });
    if (!best || f.atkCd > 0) return;
    f.atkCd = P_ATK_CD;
    var st = playerStat();
    var dmg = Math.round(st.atk * (0.9 + Math.random() * 0.25) + 8);
    best.hp -= dmg;
    popFloater(best.x, best.z, '-' + dmg, '#ffd54f');
    if (best.hp <= 0) killBoss(best);
  }
  function hurtPlayer(dmg) {
    var f = playerFighter; if (!f || f.down) return;
    f.hp -= dmg;
    G.player.hp = Math.max(0, f.hp);
    f.labelUntil = Date.now() + LABEL_SHOW_MS;
    persist();
    if (f.hp <= 0) { f.hp = 0; G.player.hp = 0; f.down = true; toast('🧍 人物倒下了！'); }
  }
  function playerDown() { return !playerFighter || playerFighter.down; }
  function killBoss(b) {
    b.dead = true; b.vis.group.visible = false;
    // 野外怪 18 秒重生；副本怪数量有限、死亡后不重生（波次清空后推进下一波）
    b.respawn = (b.tier === 'wild') ? 18 : 0;
    var bar = b.bar; if (bar && bar.el) { bar.el.remove(); b.bar = null; }
    G.bossKills++;
    sectProgress('kill', 1);   // 师门「巡山除害」按击杀次数计数
    var expMul = b.expMul || 1, coinMul = b.coinMul || 1;
    // 击杀经验：按野怪等级与星级结算，给全部幻兽（含待命，倒地的也给——都该有经验）；小怪/精英按倍率打折
    var gain = Math.max(4, Math.round(expNeed(b.level || 1) * (0.18 + b.star * 0.04) * expMul));
    var ups = [];
    G.pets.forEach(function (pet) {
      var p3 = pets3d.find(function (q) { return q.uid === pet.uid; });
      var before = pet.level;
      var lvUps = addExp(pet, gain);
      if (lvUps > 0) {
        ups.push(pet.name + ' Lv.' + before + '→' + pet.level);
        if (p3) { var ns = petStat(pet); p3.maxHp = ns.maxHp; p3.hp = ns.maxHp; p3.down = false; }
      }
    });
    enforceDeployLevel();   // 幻兽升级后若已高于角色 10 级，立即下阵
    // 玩家经验：击杀同样获得（稍低于幻兽），升级提示单独一行
    var pUps = addPlayerExp(Math.max(3, Math.round(gain * 0.8)));
    if (pUps > 0) { ups.push('人物 Lv.' + (G.player.level - pUps) + '→' + G.player.level + '（+' + (pUps * 5) + '属性点）'); }
    // 掉落：金币进钱包、道具进背包（全局共享，不绑定任何幻兽）
    var coinGain = Math.max(2, Math.round((6 + (b.level || 1) * 2 + b.star * 4) * coinMul));
    var w = wallet();
    if (w && typeof w.add === 'function') w.add(coinGain);
    var roll = Math.random(), dropTxt = '';
    if (roll < 0.18) { G.items.book = (G.items.book || 0) + 1; dropTxt = ' 📖技能书'; }
    else if (roll < 0.42) { G.items.net = (G.items.net || 0) + 2; dropTxt = ' 🕸捕捉网×2'; }
    else if (roll < 0.62) { G.items.herb = (G.items.herb || 0) + 1; dropTxt = ' 🌿草药'; }
    else if (roll < 0.72) { G.items.dew = (G.items.dew || 0) + 1; dropTxt = ' 💧甘露'; }
    else if (roll < 0.76) { G.items[PERFECT_ITEM] = (G.items[PERFECT_ITEM] || 0) + 1; dropTxt = ' ✨必捕符'; }
    // 装备相关掉落（独立概率，可与上面叠加）：野怪星级决定品阶，书偏稀、材料偏多
    var eg = clampGrade(b.star || 1);
    if (Math.random() < 0.16) {
      G.equipBooks[eg] = (G.equipBooks[eg] || 0) + 1;
      dropTxt += ' 📕' + GRADE_NAME[eg] + '装备书';
    }
    if (Math.random() < 0.34) {
      var mc = 1 + (Math.random() < 0.4 ? 1 : 0);
      G.equipMats[eg] = (G.equipMats[eg] || 0) + mc;
      dropTxt += ' 🔩' + GRADE_NAME[eg] + '材料×' + mc;
    }
    // 玩家装备书/材料（独立）：按怪等级换算套装 tier（每10级一套），tier 越高概率越低
    var ptier = pTierOfLevel(b.level || 1);
    var pBookChance = pDropChance(ptier, 'book');   // 1套30% → 每高一套降3.5%
    var pMatChance  = pDropChance(ptier, 'mat');    // 1套50% → 每高一套降5%
    if (Math.random() < pBookChance) {
      G.pEquipBooks[ptier] = (G.pEquipBooks[ptier] || 0) + 1;
      dropTxt += ' 📗' + pTierName(ptier) + '书';
    }
    if (Math.random() < pMatChance) {
      var pmc = 1 + (Math.random() < 0.35 ? 1 : 0);
      G.pEquipMats[ptier] = (G.pEquipMats[ptier] || 0) + pmc;
      dropTxt += ' ⚙' + pTierName(ptier) + '材料×' + pmc;
    }
    persist();
    popFloater(b.x, b.z, '+' + gain + ' EXP', '#ffd54f');
    if (ups.length) toast('⬆️ ' + ups.join('、'));
    var tn = b.tierName || '野怪';
    if (b.capturable !== false) {
      // 只有 BOSS（及野外野怪）死亡才掉落可捕捉幻兽；小怪/精英只给经验金币道具，不出宝宝
      var vis = makeBugMesh(b.sp, STAR_COLORS[b.star - 1], 22, b.star);
      vis.group.position.set(b.x + 6, 0, b.z + 6);
      drops.push({ x: b.x + 6, z: b.z + 6, star: b.star, sp: b.sp, vis: vis, t: 0, near: false,
                   expireAt: Date.now() + DROP_TTL_MS });
      toast(tn + ' ' + '★'.repeat(b.star) + ' ' + b.sp.name + ' 出现！掉落 🪙' + coinGain + dropTxt + '，靠近点捕捉');
    } else {
      toast(tn + ' 已击败 · 获得 🪙' + coinGain + ' EXP+' + gain + dropTxt + '（该怪不可捕捉，击败BOSS才会出现幻兽宝宝）');
    }
    renderPanel(); renderBag(); renderShop();
    // 经验/等级变了：属性面板若开着，同步刷新，避免显示停在旧值让人误以为"经验满了不升级"
    if (detailUid != null) renderDetail();
    // 副本：本波清空 → 延迟推进下一波；最后一波清空 → 通关提示
    if (currentDungeon && waveClearDelay < 0 && waveAliveCount() <= 0) {
      var cdg = DUNGEONS.find(function (d) { return d.id === currentDungeon; });
      if (cdg && currentWave + 1 < cdg.waves.length) {
        waveClearDelay = 2.2;
        toast('✅ 第 ' + (currentWave + 1) + ' 波清空！2 秒后进入下一波…');
      } else if (cdg && waveClearedFor !== currentDungeon) {
        waveClearedFor = currentDungeon;
        toast('🏆 副本「' + cdg.name + '」已通关！全部怪物清空，可退出或继续探索');
      }
    }
  }
  function reviveAll(reason) {
    pets3d.forEach(function (p) {
      p.hp = p.maxHp; p.down = false; p.target = null; p.state = 'follow';
      p.vis.body.visible = true; p.vis.body.material.opacity = 1;
    });
    G.pets.forEach(function (pet) { pet.mp = petStat(pet).mp; });  // 补给点回满魔法
    if (playerFighter) { pHealFull(); playerFighter.hp = playerFighter.maxHp; playerFighter.down = false; }
    if (reason) toast(reason);
  }
  var last = 0, defeatCd = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    if (!api || !entityApi) return;
    var dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts;
    var p = api.getPlayer(), px = p.x, pz = p.z;
    var safeNow = inCity(px, pz);
    if (defeatCd > 0) defeatCd -= dt;

    // 出战宠：跟随 / 出击 / 回位 状态机
    pets3d.forEach(function (pet, i) {
      var g = pet.vis.group.position;
      // 倒地：留在原地、半透明、不战斗
      if (pet.down) {
        pet.vis.body.visible = true;
        pet.vis.body.material.opacity = .28;
        faceCamera(pet.vis.body);
        return;
      }
      pet.vis.body.visible = true;
      if (pet.vis.body.material.opacity !== 1) pet.vis.body.material.opacity = 1;
      pet.atkCd -= dt;
      // 归位点 = 环绕玩家的当前位置（随整体旋转）
      var form = orbitPos(i, pets3d.length, ts, px, pz);
      var hx = form.x, hz = form.z;

      if (safeNow) {
        // 城市：停战归位
        pet.target = null; pet.state = 'follow';
      } else if (pet.state === 'chase' && (!pet.target || pet.target.dead)) {
        pet.state = 'return'; pet.target = null;
      } else if (pet.state === 'follow') {
        // 找玩家范围内最近的活 BOSS
        var best = null, bd = AGGRO_R * AGGRO_R;
        bosses.forEach(function (b) {
          if (b.dead) return;
          var dx = px - b.x, dz = pz - b.z, d = dx * dx + dz * dz;
          if (d < bd) { bd = d; best = b; }
        });
        if (best) { pet.target = best; pet.state = 'chase'; }
      }

      var dest;
      if (pet.state === 'chase' && pet.target) {
        var tb = pet.target;
        var dx = tb.x - g.x, dz = tb.z - g.z, d = Math.sqrt(dx * dx + dz * dz) || 1;
        if (d > ATTACK_R) {
          dest = { x: g.x + dx / d * CHASE_SPEED * dt, z: g.z + dz / d * CHASE_SPEED * dt };
        } else if (pet.atkCd <= 0) {
          pet.atkCd = 1.05;
          var cfgPet = petByUid(pet.uid) || teamPets()[i];
          var nowMs = performance.now();
          if (!pet.cdMap) pet.cdMap = {};
          var skill = skillById('pounce');   // 普攻兜底：零消耗零冷却，魔法不够也能打
          if (cfgPet.mode !== 'normal') {
            var usable = (cfgPet.skills || []).map(skillById).filter(function (s) {
              return s.kind !== '被动' && (pet.cdMap[s.id] || 0) <= nowMs && (cfgPet.mp || 0) >= (s.cost || 0);
            });
            if (usable.length) {
              var elemSkills = usable.filter(function (s) { return s.elem; });
              var pool = elemSkills.length ? elemSkills : usable;
              skill = pool[Math.floor(Math.random() * pool.length)];
              if (skill.cost) cfgPet.mp = Math.max(0, (cfgPet.mp || 0) - skill.cost);
              if (skill.cd) pet.cdMap[skill.id] = nowMs + skill.cd * 1000;
            }
          }
          var dmg = dmgOf(cfgPet, skill);
          if (BEATS[skill.elem] === tb.elem) dmg = Math.round(dmg * 1.5);
          tb.hp -= dmg;
          popFloater(tb.x, tb.z, '-' + dmg, '#fff');
          if (tb.hp <= 0) killBoss(tb);
          pet.state = 'return'; pet.target = null;   // 打一下就回玩家身边
        }
      }
      // 归位/跟随态：离玩家太远直接瞬移到身边（进副本/出副本/战败回城后不再慢慢跑一大段）
      // 注意：chase 追怪态不瞬移（否则追到一半被拉回），只在 return/follow 态做掉队瞬移
      if (!dest && (pet.state === 'return' || pet.state === 'follow')) {
        var pdx = g.x - px, pdz = g.z - pz;
        if (pdx * pdx + pdz * pdz > PET_TELEPORT_R * PET_TELEPORT_R) {
          g.x = hx; g.z = hz;
          pet.state = 'follow'; pet.target = null;
          dest = { x: hx, z: hz };
        }
      }
      if (pet.state === 'return') {
        var rdx = hx - g.x, rdz = hz - g.z, rd = Math.sqrt(rdx * rdx + rdz * rdz) || 1;
        if (rd <= RETURN_EPS) { pet.state = 'follow'; dest = { x: hx, z: hz }; }
        else dest = { x: g.x + rdx / rd * RETURN_SPEED * dt, z: g.z + rdz / rd * RETURN_SPEED * dt };
      } else if (pet.state === 'follow' && !dest) {
        dest = { x: g.x + (hx - g.x) * Math.min(1, dt * FOLLOW_K),
                 z: g.z + (hz - g.z) * Math.min(1, dt * FOLLOW_K) };
      }
      if (dest) { g.x = dest.x; g.z = dest.z; }
      faceCamera(pet.vis.body);
      pet.vis.body.position.y = pet.vis.size / 2 + Math.sin(ts / 260 + pet.phase) * 1.2;
    });

    // 玩家独立参战：站桩自动攻击进入范围的怪
    playerAttackTarget(dt, px, pz, safeNow);

    // 副本波次推进：清波倒计时结束后刷下一波（数量有限，清完为止）
    if (currentDungeon && waveClearDelay > 0) {
      waveClearDelay -= dt;
      if (waveClearDelay <= 0) {
        waveClearDelay = -1;
        var ndg = DUNGEONS.find(function (d) { return d.id === currentDungeon; });
        if (ndg) {
          currentWave++;
          var added = spawnWave(ndg, currentWave);
          if (added > 0) toast('⚔️ 第 ' + (currentWave + 1) + '/' + ndg.waves.length + ' 波来袭！' +
            (ndg.waves[currentWave].boss ? ' ⚠BOSS出没，击败可捕捉' : ''));
        }
      }
    }
    // BOSS：城市停战归位 / 野外索敌 / 攻击最近宠
    for (var bi = bosses.length - 1; bi >= 0; bi--) {
      var b = bosses[bi];
      if (b.dead) {
        // 只有野外怪(respawn>0)会重生；副本怪死亡后从场景与数组彻底移除，不无限刷新
        if (b.respawn > 0) {
          b.respawn -= dt;
          if (b.respawn <= 0) {
            b.dead = false; b.x = b.home.x; b.z = b.home.z;
            b.star = rollStar(b.sp);
            var team = teamPets();
            b.level = team.length
              ? clampLv(team.reduce(function (a, p) { return a + (p.level || 1); }, 0) / team.length) : 1;
            var bst = petStat({ sid: b.sp.id, star: b.star, level: b.level, qualitySeed: Math.random() });
            b.maxHp = Math.max(30, Math.round(bst.maxHp * 1.1)); b.hp = b.maxHp;
            b.atk = Math.max(4, Math.round(bst.atk * .35));
            b.vis.group.visible = true;
            b.vis.group.children[1] && (b.vis.group.children[1].material.color.set(STAR_COLORS[b.star - 1]));
          }
        } else {
          if (entityApi) entityApi.remove(b.vis.group);
          if (b.bar && b.bar.el) { b.bar.el.remove(); b.bar = null; }
          bosses.splice(bi, 1);
        }
        continue;
      }
      var dx = px - b.x, dz = pz - b.z, dist = Math.sqrt(dx * dx + dz * dz);
      b.hitCd -= dt;
      if (safeNow || dist > 34 * T) {
        b.x += (b.home.x - b.x) * Math.min(1, dt * 2);
        b.z += (b.home.z - b.z) * Math.min(1, dt * 2);
        b.vis.group.visible = true;
      } else if (dist < 18 * T) {
        b.x += dx / dist * dt * 22; b.z += dz / dist * dt * 22;
        var nearPet = nearestPet(b.x, b.z, true);
        // 目标优先级：近处幻兽 > 玩家（玩家离怪更近时也会挨打）
        var bdx = px - b.x, bdz = pz - b.z, pDist = Math.sqrt(bdx * bdx + bdz * bdz);
        var targetIsPlayer = playerFighter && !playerFighter.down && pDist < BOSS_ATK_R &&
          (!nearPet || nearPet.dist > pDist);
        if (b.hitCd <= 0 && (targetIsPlayer || (nearPet && nearPet.dist < BOSS_ATK_R))) {
          b.hitCd = 1.5;
          var dmg = Math.round(b.atk * (0.8 + Math.random() * 0.4));
          if (targetIsPlayer) {
            hurtPlayer(dmg);
            popFloater(px, pz, '-' + dmg, '#ff5252');
          } else {
            nearPet.pet.hp -= dmg;
            nearPet.pet.labelUntil = Date.now() + LABEL_SHOW_MS;   // 受击时头顶标签亮起
            var pg = nearPet.pet.vis.group.position;
            popFloater(pg.x, pg.z, '-' + dmg, '#e53935');
            if (nearPet.pet.hp <= 0) {
              nearPet.pet.hp = 0; nearPet.pet.down = true; nearPet.pet.target = null; nearPet.pet.state = 'follow';
              toast(petByUid(nearPet.pet.uid).name + ' 倒下了！');
            }
          }
        }
      }
      b.vis.group.position.x = b.x; b.vis.group.position.z = b.z;
      b.vis.body.position.y = b.vis.size / 2 + Math.sin(ts / 300 + b.phase) * 1.5;
      faceCamera(b.vis.body);
    }

    // 补给点：靠近 → 全队复活
    // 副本传送门缓慢旋转
    portalMeshes.forEach(function (p) { p.ring.rotation.z += dt * .5; });
    // 店面 NPC 招牌朝向相机 + 光环呼吸
    storeNpcMeshes.forEach(function (sm) {
      faceCamera(sm.sign);
      sm.ring.material.opacity = .4 + Math.sin(ts / 400 + sm.sn.x) * .16;
    });
    supplyMeshes.forEach(function (m, i) {
      m.children[0].rotation.z += dt * .3;
      var s = SUPPLIES[i], dx = px - s.x, dz = pz - s.z;
      if (dx * dx + dz * dz < s.r * s.r) {
        var need = pets3d.some(function (q) { return q.down || q.hp < q.maxHp - 1; }) ||
                   (playerFighter && (playerFighter.down || playerFighter.hp < playerFighter.maxHp - 1));
        if (need) reviveAll('⛺ ' + s.name + '：全队复活！');
      }
    });

    // 玩家倒下 或 全队倒下 → 战败回城
    var teamWiped = pets3d.length && pets3d.every(function (q) { return q.down; });
    if (!defeatCd && (playerDown() || teamWiped)) {
      defeatCd = 3; G.defeats++; persist();
      api.moveTo(HOME_CITY.x, HOME_CITY.z);
      reviveAll('人物力竭或全队倒下，自动回城休整…');
    }

    // 掉落幻兽
    // 待捕捉幻兽 5 分钟未抓自动消失（倒序遍历，安全 splice）
    for (var di = drops.length - 1; di >= 0; di--) {
      var d = drops[di];
      if (d.expireAt && Date.now() >= d.expireAt) {
        entityApi.remove(d.vis.group);
        if (d.bar && d.bar.el) d.bar.el.remove();
        drops.splice(di, 1);
        popFloater(d.x, d.z, '幻兽离开了', '#999');
        continue;
      }
      d.t += dt;
      faceCamera(d.vis.body);
      d.vis.body.position.y = d.vis.size / 2 + Math.sin(d.t * 3) * 2;
      var dx = px - d.x, dz = pz - d.z;
      d.near = (dx * dx + dz * dz) < (5 * T) * (5 * T);
    }

    updateBars(ts);
    updateFloaters(ts);
  }

  /* ---------------- 血条 + 飘字 ---------------- */
  var fxLayer = null;
  var LABEL_SHOW_MS = 5000;          // 登录/受击后标签亮起的时长
  var labelGlobalUntil = 0;          // 全局显示截止（进入游戏时亮 5 秒）
  function ensureBar(ent) {
    if (ent.bar || !fxLayer) return;
    var el = document.createElement('div');
    el.className = 'rpg-bar';
    // 锚点对齐到底部（translate -100%）：整块标签浮在投影点上方，即幻兽头顶
    // 不设固定宽度：绝对定位默认 shrink-to-fit，宽度跟着文字走，避免长名字溢出互相压盖
    el.style.cssText = 'position:absolute;z-index:33;transform:translate(-50%,-100%);pointer-events:none;white-space:nowrap';
    // 无底板：文字靠描边阴影保证可读，画面更干净
    el.style.padding = '0';
    // 去掉底板后靠多方向描边保证文字在任意背景上都看得清
    var outline = 'text-shadow:0 0 3px #000,1px 1px 2px #000,-1px -1px 2px #000,1px -1px 2px #000,-1px 1px 2px #000';
    var label = document.createElement('div');
    label.style.cssText = 'font:700 10px/1.2 sans-serif;' + outline + ';text-align:center;color:#fff;margin-bottom:1px;white-space:nowrap';
    var hpText = document.createElement('div');
    hpText.style.cssText = 'font:700 9px/1 sans-serif;' + outline + ';text-align:center;color:#ffe9a8;margin-bottom:2px;white-space:nowrap';
    var track = document.createElement('div');
    track.style.cssText = 'height:5px;width:60px;background:rgba(0,0,0,.55);border-radius:3px;overflow:hidden;margin:0 auto';
    var fill = document.createElement('div');
    fill.style.cssText = 'height:100%;background:#e53935;width:100%';
    track.appendChild(fill); el.appendChild(label); el.appendChild(hpText); el.appendChild(track);
    fxLayer.appendChild(el);
    ent.bar = { el: el, fill: fill, label: label, hpText: hpText };
  }
  function updateBars(ts) {
    if (!fxLayer || !entityApi) return;
    // 关键：画布与标签层都在 #scene 内，投影必须用叠加层实际尺寸，不能用 window。
    // PC 上 #scene 比窗口小一大截（标题栏/边距），用 window 会让所有标签整体偏移 → "位置不同步"。
    var W = fxLayer.clientWidth || window.innerWidth;
    var H = fxLayer.clientHeight || window.innerHeight;
    function place(ent, wx, wz, height, name, star, level, hp, maxHp, color) {
      ensureBar(ent);
      if (!ent.bar) return;
      var v = entityApi.project(wx, height, wz);
      var isPet = ent.__barKind === 'pet';
      var now = Date.now();
      // 幻兽标签：默认隐藏，登录/受击后亮 LABEL_SHOW_MS；BOSS 常显但超出远裁剪隐藏
      if (isPet) {
        var until = Math.max(labelGlobalUntil, ent.labelUntil || 0);
        if (now > until) { ent.bar.el.style.display = 'none'; return; }
      } else if (v.z > 1) { ent.bar.el.style.display = 'none'; return; }
      var el = ent.bar.el;
      el.style.display = 'block';
      // 普通野怪平时只留细血条，登录/受击 5 秒内才亮名字与数值，避免地图被名字糊满
      var quiet = ent.__barKind === 'wild' && now > Math.max(labelGlobalUntil, ent.labelUntil || 0);
      ent.bar.label.style.display = quiet ? 'none' : 'block';
      ent.bar.hpText.style.display = quiet ? 'none' : 'block';
      ent.bar.fill.style.width = Math.max(0, Math.round(hp / maxHp * 100)) + '%';
      ent.bar.fill.style.background = color;
      // 一个五角星按星级拆角填充 + 名字 + 等级
      var html = starGlyph(star, 13) + '<span style="vertical-align:middle">' +
                 esc(name) + (level ? ' Lv.' + level : '') + '</span>';
      if (ent.bar.labelHTML !== html) { ent.bar.label.innerHTML = html; ent.bar.labelHTML = html; }
      ent.bar.hpText.textContent = '❤' + Math.max(0, Math.round(hp)) + '/' + Math.round(maxHp);
      // 严格按投影定位，贴在幻兽头顶；不做夹取/错高，保证位置与实体同步
      var cx = (v.x * .5 + .5) * W, by = (-v.y * .5 + .5) * H;
      if (!isFinite(cx)) cx = W / 2;
      if (!isFinite(by)) by = H / 2;
      el.style.left = cx + 'px';
      el.style.top = by + 'px'; // 锚点=底边（translate -100%）
    }
    bosses.forEach(function (b) {
      var bh = 34 + b.star * 2;
      b.__barKind = (b.tier === 'boss' || b.tier === 'elite') ? 'boss' : 'wild';
      // 头顶标签带分级前缀：小怪/精英/BOSS/野怪，一眼分辨；BOSS 金色高亮
      var tcfg = MOB_TIERS[b.tier] || MOB_TIERS.wild;
      var tag = (b.tier === 'boss' ? '👑' : b.tier === 'elite' ? '✦' : b.tier === 'minion' ? '·' : '') +
                tcfg.name + ' ';
      var nm = tag + b.sp.name;
      var col = (b.tier === 'boss') ? '#ffb300' : (b.tier === 'elite' ? '#ab47bc' : (b.tier === 'minion' ? '#b0bec5' : '#e53935'));
      if (!b.bar && !b.dead) place(b, b.x, b.z, bh, nm, b.star, b.level, b.hp, b.maxHp, col);
      else if (b.dead && b.bar) { b.bar.el.remove(); b.bar = null; }
      else if (b.bar) place(b, b.x, b.z, bh, nm, b.star, b.level, b.hp, b.maxHp, col);
    });
    pets3d.forEach(function (p3) {
      var cfg = petByUid(p3.uid) || {};
      p3.__barKind = 'pet';
      // 标签高度跟随幻兽体型，缩小后仍贴在头顶
      place(p3, p3.vis.group.position.x, p3.vis.group.position.z, PET_SIZE + PET_LABEL_GAP,
            (cfg.name || '宠') + (p3.down ? '(倒)' : ''), cfg.star || 0, cfg.level || 1,
            p3.hp, p3.maxHp, p3.down ? '#999' : '#4caf50');
    });
    // 玩家血条：贴在主角头顶（主角世界坐标 = 玩家位置），玩家常显
    if (playerFighter && api) {
      var pp = api.getPlayer();
      place(playerFighter, pp.x, pp.z, 46, '🧍 人物 Lv.' + G.player.level, 0, 0,
            playerFighter.hp, playerFighter.maxHp, playerFighter.down ? '#999' : '#2196f3');
    }
  }
  function updateFloaters(ts) {
    if (!fxLayer || !entityApi) return;
    var W = fxLayer.clientWidth || window.innerWidth;
    var H = fxLayer.clientHeight || window.innerHeight;
    floaters = floaters.filter(function (f) {
      f.t += 0.016;
      if (f.t > 1.1) { if (f.el) f.el.remove(); return false; }
      if (!f.el) {
        f.el = document.createElement('div'); f.el.className = 'rpg-float';
        f.el.textContent = f.text; f.el.style.color = f.color; fxLayer.appendChild(f.el);
      }
      var v = entityApi.project(f.x, 30 + f.t * 30, f.z);
      f.el.style.left = ((v.x * .5 + .5) * W) + 'px';
      f.el.style.top = ((-v.y * .5 + .5) * H) + 'px';
      f.el.style.opacity = String(Math.max(0, 1 - f.t));
      return true;
    });
  }

  /* ============================ 钓鱼式捕捉 ============================ */
  var cap = null, capRaf = null;   // cap: {d, cfg, pos, dir, zoneX, hits, tries}
  function openCapture(d) {
    if (cap) return;
    if (G.items[PERFECT_ITEM] > 0) {   // 100% 捕获道具：跳过小游戏直接成功
      G.items[PERFECT_ITEM]--;
      commitCapture(d, true, '✨ 必捕符生效！直接捕获');
      return;
    }
    if (G.items.net <= 0) { toast('捕捉网用完了，去商店买！'); return; }
    G.items.net--;
    var cfg = CAPTURE[d.star - 1] || CAPTURE[0];
    cap = { d: d, cfg: cfg, pos: 0, dir: 1, zoneX: randZone(cfg.zone), hits: 0, tries: 0, hist: [] };
    $('rpgCapTitle').innerHTML = '捕捉 ' + starGlyph(d.star, 16) + ' ' + esc(d.sp.name) + '幻兽';
    $('rpgCapGame').classList.remove('hidden');
    drawCap();
    var lastT = 0;
    function tick(ts) {
      if (!cap) return;
      var dt = Math.min(.05, (ts - lastT) / 1000 || .016); lastT = ts;
      cap.pos += cap.dir * cap.cfg.speed * dt;
      if (cap.pos >= 1) { cap.pos = 1; cap.dir = -1; }
      if (cap.pos <= 0) { cap.pos = 0; cap.dir = 1; }
      // 记录光标轨迹（时间戳+位置），供命中判定回溯反应延迟窗口用
      cap.hist.push({ t: ts, p: cap.pos });
      var cut = ts - REACT_WINDOW * 1000;
      while (cap.hist.length && cap.hist[0].t < cut) cap.hist.shift();
      drawCap();
      capRaf = requestAnimationFrame(tick);
    }
    capRaf = requestAnimationFrame(tick);
  }
  function randZone(zoneW) { return 0.03 + Math.random() * (0.94 - zoneW); }
  function drawCap() {
    if (!cap) return;
    var cfg = cap.cfg;
    // 记录"用户看到的"光标位置：判定以最后一帧渲染值为准，避免点击事件排队期间光标已移动导致错位
    cap.drawPos = cap.pos;
    $('rpgCapCursor').style.left = (cap.pos * 100) + '%';
    var z = $('rpgCapZone');
    z.style.left = (cap.zoneX * 100) + '%';
    z.style.width = (cfg.zone * 100) + '%';
    $('rpgCapScore').textContent = '命中 ' + cap.hits + '/' + cfg.need + ' · 剩余机会 ' + (cfg.tries - cap.tries);
    // 命中格
    var cells = '';
    for (var i = 0; i < cfg.need; i++) cells += '<span class="rpg-cap-cell ' + (i < cap.hits ? 'hit' : '') + '"></span>';
    $('rpgCapCells').innerHTML = cells;
  }
  function hitCapture() {
    if (!cap) return;
    var tol = cap.cfg.zone * HIT_TOLERANCE;
    var lo = cap.zoneX - tol, hi = cap.zoneX + cap.cfg.zone + tol;
    // 判定分两步（解决"光标在范围内却点不到"）：
    // 1) 点击瞬间的光标位置在区内 → 命中（原逻辑）；
    // 2) 否则回溯反应窗口内的光标轨迹：只要最近 REACT_WINDOW 毫秒内"曾进入过绿区"也算命中，
    //    补偿人眼看到→手指按下固有延迟（3星及以上绿区停留<400ms，延迟会让光标早已出区）。
    var seen = (cap.drawPos != null) ? cap.drawPos : cap.pos;
    var inZone = seen >= lo && seen <= hi;
    if (!inZone && cap.hist && cap.hist.length) {
      for (var i = cap.hist.length - 1; i >= 0; i--) {
        var p = cap.hist[i].p;
        if (p >= lo && p <= hi) { inZone = true; break; }
      }
    }
    cap.tries++;
    if (inZone) {
      cap.hits++;
      cap.zoneX = randZone(cap.cfg.zone);   // 命中后判定区换位置，增加难度和趣味
      cap.hist.length = 0;                  // 换区后清空轨迹，避免旧区历史误判下一次
      popFloater(cap.d.x, cap.d.z, '命中!', '#4caf50');
    } else {
      popFloater(cap.d.x, cap.d.z, 'Miss', '#e53935');
    }
    if (cap.hits >= cap.cfg.need) { commitCapture(cap.d, true); return; }
    if (cap.tries >= cap.cfg.tries) { commitCapture(cap.d, false); return; }
    drawCap();
  }
  function closeCap() {
    if (capRaf) cancelAnimationFrame(capRaf);
    capRaf = null; cap = null;
    $('rpgCapGame').classList.add('hidden');
  }
  function commitCapture(d, success, overrideMsg) {
    var idx = drops.indexOf(d);
    if (idx >= 0) {
      entityApi.remove(d.vis.group); drops.splice(idx, 1);
      if (d.bar) d.bar.el.remove();
    }
    var capBtn = $('rpgCapture'); if (capBtn) capBtn.style.display = 'none';
    if (success) {
      var uid = G.uidSeq++;
      // 新捕获的幻兽默认待命，玩家可在幻兽栏手动上阵
      G.pets.push({ uid: uid, sid: d.sp.id, name: d.sp.name, star: d.star, skills: [initialSkillBySid(d.sp.id)],
                    level: 1, exp: 0, mp: -1, qualitySeed: Math.random(), active: false,
                    sex: Math.random() < 0.5 ? 'M' : 'F', breedAt: 0 });
      G.captures++;
      sectProgress('capture', 1);   // 师门「收服灵宠」
      unlockCodex(d.sp.id);   // 收集到宝宝 → 点亮图鉴
      syncTeamMeshes();
    }
    persist(); renderPanel(); renderBag(); closeCap();
    toast(overrideMsg || (success ? ('✨ 捕捉成功！' + '★'.repeat(d.star) + ' ' + d.sp.name + ' 已入栏') : '捕捉失败…幻兽逃走了'));
  }
  /* ============================ 繁殖系统 ============================ */
  // 交配：同种同星、一公一母、双方过了冷却 → 产 1~3 枚蛋（真实时间孵化）
  function breed(uidA, uidB) {
    var a = petByUid(uidA), b = petByUid(uidB);
    if (!a || !b || a.uid === b.uid) { toast('请选择两只不同的幻兽'); return; }
    if (a.sid !== b.sid || (BREED.sameStar && a.star !== b.star)) { toast('需要同种同星的两只幻兽'); return; }
    if (a.sex === b.sex) { toast('需要一公一母才能交配'); return; }
    var now = Date.now();
    if (now - (a.breedAt || 0) < BREED.cooldownMs || now - (b.breedAt || 0) < BREED.cooldownMs) {
      toast('亲本还在恢复中，请稍后再配'); return;
    }
    var n = BREED.minEggs + Math.floor(Math.random() * (BREED.maxEggs - BREED.minEggs + 1));
    var sp = findSpecies(a.sid);
    for (var i = 0; i < n; i++) {
      G.eggs.push({ uid: G.eggSeq++, sid: a.sid, star: a.star,
                    sex: Math.random() < 0.5 ? 'M' : 'F',
                    bornAt: now, hatchAt: now + BREED.hatchMs });
    }
    a.breedAt = now; b.breedAt = now;
    persist(); renderBreed();
    toast('💕 ' + sp.name + ' 产下 ' + n + ' 枚幻兽蛋，' + Math.round(BREED.hatchMs / 60000) + ' 分钟后孵化');
  }
  // 孵化：蛋到真实时间才允许孵，孵出宝宝进幻兽栏（默认待命）
  function hatchEgg(eggUid) {
    var idx = G.eggs.findIndex(function (e) { return e.uid === eggUid; });
    if (idx < 0) return;
    var e = G.eggs[idx];
    if (Date.now() < e.hatchAt) { toast('还没到孵化时间'); return; }
    G.eggs.splice(idx, 1);
    var uid = G.uidSeq++;
    var sp = findSpecies(e.sid);
    G.pets.push({ uid: uid, sid: e.sid, name: sp.name, star: e.star, skills: [initialSkillBySid(e.sid)],
                  level: 1, exp: 0, mp: -1, qualitySeed: Math.random(), active: false,
                  sex: e.sex || (Math.random() < 0.5 ? 'M' : 'F'), breedAt: 0 });
    unlockCodex(e.sid);   // 孵化出宝宝 → 点亮图鉴
    persist(); renderBreed(); renderPanel(); syncTeamMeshes();
    toast('🐣 ' + sp.name + ' 宝宝孵化成功！已入栏（待命）');
  }
  // 蛋倒计时文案（真实时间，离线也走）
  function eggTimerText(e) {
    var ms = e.hatchAt - Date.now();
    if (ms <= 0) return '可孵化';
    var min = Math.floor(ms / 60000), sec = Math.floor((ms % 60000) / 1000);
    return min + '分' + String(sec).padStart(2, '0') + '秒';
  }
  function doCapture() {
    var d = drops.find(function (x) { return x.near; });
    if (!d) { toast('先走近幻兽再捕捉'); return; }
    openCapture(d);
  }

  /* ============================ UI ============================ */
  function injectCSS() {
    var css = '' +
      '.rpg-btn{position:absolute;z-index:30;font:600 14px/1 var(--font-sans,sans-serif);cursor:pointer;border:0;border-radius:10px;padding:10px 14px;box-shadow:0 3px 10px rgba(0,0,0,.18)}' +
      '.rpg-entry{left:14px;top:128px;padding:8px 10px;font-size:12px;background:#ffb02e;color:#5a3a00}' +
      '.rpg-entry:hover{background:#ffc255}' +
      '.rpg-shop-entry{right:16px;top:142px;background:#4caf50;color:#fff}' +
      '.rpg-shop-entry:hover{background:#5ec45f}' +
      '.rpg-bag-entry{right:16px;top:188px;background:#2196f3;color:#fff}' +
      '.rpg-bag-entry:hover{background:#42a5f5}' +
      '.rpg-hero-entry{left:16px;top:96px;background:#8e24aa;color:#fff}' +
      '.rpg-hero-entry:hover{background:#a142c4}' +
      '.rpg-shop,.rpg-bag{position:absolute;z-index:40;right:16px;top:234px;width:300px;max-height:calc(100% - 250px);overflow:auto;-webkit-overflow-scrolling:touch;background:var(--card,#fff);color:var(--foreground,#222);border:1px solid var(--border,#ddd);border-radius:14px;padding:10px;box-shadow:0 8px 30px rgba(0,0,0,.25);font:13px/1.5 var(--font-sans,sans-serif)}' +
      // 繁殖面板：与商店/背包同定位，分「选亲本交配」+「蛋孵化」两块
      '.rpg-breed{position:absolute;z-index:41;right:16px;top:120px;width:320px;max-height:calc(100% - 140px);overflow:auto;-webkit-overflow-scrolling:touch;background:var(--card,#fff);color:var(--foreground,#222);border:2px solid #d4af37;border-radius:14px;padding:12px;box-shadow:0 8px 30px rgba(0,0,0,.3);font:13px/1.5 var(--font-sans,sans-serif)}' +
      '.rpg-breed.hidden{display:none}' +
      '.rpg-breed h3{margin:0 0 8px;font-size:15px;color:var(--green-d,#3a7a4a)}' +
      '.rpg-breed .sec{margin:8px 0;padding:8px;background:rgba(212,175,55,.08);border-radius:9px;border:1px solid rgba(212,175,55,.3)}' +
      '.rpg-breed .sec-t{font-weight:800;color:#8a6a00;margin-bottom:6px;font-size:12px}' +
      '.rpg-breed .pick{display:inline-flex;align-items:center;gap:3px;margin:2px;padding:3px 6px;border:1px solid #d4af37;border-radius:14px;font-size:11px;cursor:pointer;background:#fffdf5}' +
      '.rpg-breed .pick.on{background:#ffe9a8;box-shadow:inset 0 0 0 1px #8a6a00}' +
      '.rpg-breed .pick.dis{opacity:.4;cursor:not-allowed}' +
      '.rpg-breed .egg-row{display:flex;align-items:center;gap:6px;padding:5px 6px;margin:4px 0;border:1px solid var(--border,#ddd);border-radius:8px;background:#fffdf5}' +
      '.rpg-breed .egg-row .ico{font-size:20px}' +
      '.rpg-breed .egg-row .info{flex:1;min-width:0;font-size:11px}' +
      '.rpg-breed .egg-row button{padding:3px 8px;font-size:11px;font-weight:800;border:0;border-radius:7px;background:linear-gradient(180deg,#ffe9a8,#d4af37);color:#3a2a00;cursor:pointer}' +
      '.rpg-breed .egg-row button:disabled{background:#e0e0e0;color:#999;cursor:not-allowed}' +
      '.rpg-breed .btn-breed{width:100%;padding:8px;margin-top:6px;font-size:13px;font-weight:800;border:0;border-radius:9px;background:linear-gradient(180deg,#ff8fa3,#e53935);color:#fff;cursor:pointer}' +
      '.rpg-breed .btn-breed:disabled{background:#e0e0e0;color:#999;cursor:not-allowed}' +
      // 副本面板
      '.rpg-dungeon{position:absolute;z-index:41;right:16px;top:120px;width:330px;max-height:calc(100% - 140px);overflow:auto;-webkit-overflow-scrolling:touch;background:var(--card,#fff);color:var(--foreground,#222);border:2px solid #5a7ab0;border-radius:14px;padding:12px;box-shadow:0 8px 30px rgba(0,0,0,.3);font:13px/1.5 var(--font-sans,sans-serif)}' +
      '.rpg-dungeon.hidden{display:none}' +
      '.rpg-dungeon h3{margin:0 0 6px;font-size:15px;color:var(--green-d,#3a7a4a)}' +
      '.rpg-dungeon .dg-card{margin:8px 0;padding:9px;border:1px solid var(--border,#ddd);border-left-width:5px;border-radius:10px;background:#fff}' +
      '.rpg-dungeon .dg-card.cur{background:rgba(90,158,111,.12);border-style:dashed}' +
      '.rpg-dungeon .dg-name{font-weight:800;font-size:13px}' +
      '.rpg-dungeon .dg-meta{font-size:11px;color:#666;margin:3px 0}' +
      '.rpg-dungeon .dg-rew{font-size:10.5px;color:#8a6a00;background:rgba(212,175,55,.12);border-radius:5px;padding:2px 5px;display:inline-block}' +
      '.rpg-dungeon .dg-btn{margin-top:6px;width:100%;padding:6px;font-size:12px;font-weight:800;border:0;border-radius:8px;background:linear-gradient(180deg,#6a9be0,#3a6ab0);color:#fff;cursor:pointer}' +
      '.rpg-dungeon .dg-btn.out{background:linear-gradient(180deg,#9e9e9e,#616161)}' +
      '.rpg-dungeon .dg-btn:disabled{background:#e0e0e0;color:#999;cursor:not-allowed}' +
      '.rpg-shop.hidden,.rpg-bag.hidden{display:none}' +
      '.rpg-shop-coin{font-weight:700;color:#e69100}' +
      '.rpg-goods{border:1px solid var(--border,#ddd);border-radius:10px;padding:9px;margin-bottom:8px;display:flex;align-items:center;gap:9px}' +
      '.rpg-goods-ic{font-size:22px;line-height:1}' +
      '.rpg-goods-info{flex:1;min-width:0}' +
      '.rpg-goods-info b{font-size:13px}' +
      '.rpg-goods-info .rpg-mini{display:block}' +
      '.rpg-buy{background:#ffb02e;color:#5a3a00;border:0;border-radius:8px;padding:7px 10px;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap}' +
      '.rpg-buy:disabled{background:#e0e0e0;color:#999;cursor:not-allowed}' +
      // 神秘商店：每 2 小时刷新的随机货架
      '.rpg-mystery{border:1px solid #b388ff;border-radius:10px;padding:8px;margin-bottom:10px;background:linear-gradient(160deg,#f3e9ff,#e9f0ff)}' +
      '.rpg-mystery-h{display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:800;color:#6a1b9a;margin-bottom:2px}' +
      '.rpg-mystery-cd{font-size:10px;font-weight:700;color:#7e57c2;background:rgba(255,255,255,.7);border-radius:8px;padding:1px 6px}' +
      // 玩家人物面板：属性 + 五维加点 + 8格装备
      '.rpg-hero-stat{display:flex;justify-content:space-between;padding:3px 0;border-bottom:1px dashed var(--border,#eee);font-size:12px}' +
      '.rpg-hero-stat b{color:#2e6da4}' +
      '.rpg-hero-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin:6px 0}' +
      '.rpg-hero-slot{position:relative;aspect-ratio:1;border:1px solid #b388ff;border-radius:9px;background:radial-gradient(circle at 50% 35%,#fff,#f0e6ff);display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:22px;cursor:pointer;overflow:hidden}' +
      '.rpg-hero-slot.empty{opacity:.7;border-style:dashed}' +
      '.rpg-hero-slot .hs-lb{font-size:9px;color:#7b5cc0;font-weight:800;line-height:1.1}' +
      '.rpg-hero-slot .hs-tier{position:absolute;top:1px;right:2px;font-size:8px;color:#fff;background:#7e57c2;border-radius:4px;padding:0 3px}' +
      '.rpg-alloc-row{display:flex;align-items:center;gap:4px;margin:3px 0;font-size:12px}' +
      '.rpg-alloc-row .an{flex:1}' +
      '.rpg-alloc-row button{width:22px;height:22px;border:1px solid #7e57c2;background:#f3e9ff;color:#6a1b9a;border-radius:6px;font:800 14px/1 sans-serif;cursor:pointer}' +
      '.rpg-alloc-row button:disabled{opacity:.4;cursor:not-allowed}' +
      // 店面面板（武器/服装/饰品/打造台/专精）
      '.rpg-store{position:absolute;z-index:40;right:16px;top:150px;width:320px;max-height:calc(100% - 170px);overflow:auto;-webkit-overflow-scrolling:touch;background:var(--card,#fff);color:var(--foreground,#222);border:2px solid #d4af37;border-radius:14px;padding:10px;box-shadow:0 8px 30px rgba(0,0,0,.3);font:13px/1.5 var(--font-sans,sans-serif)}' +
      '.rpg-store.hidden{display:none}' +
      '.rpg-store-tabs{display:flex;gap:4px;margin:4px 0 8px;border-bottom:2px solid #d4af37;padding-bottom:4px;flex-wrap:wrap}' +
      '.rpg-store-tabs button{flex:1;min-width:60px;padding:5px 3px;font-size:11px;font-weight:800;border:1px solid transparent;border-radius:6px;background:var(--muted,rgba(0,0,0,.05));color:var(--muted-foreground,#888);cursor:pointer;white-space:nowrap}' +
      '.rpg-store-tabs button.on{background:linear-gradient(180deg,#ffe9a8,#d4af37);color:#3a2a00;border-color:#d4af37}' +
      '.rpg-store-sec{font-size:12px;font-weight:800;color:#6a1b9a;margin:8px 0 4px;padding-bottom:2px;border-bottom:1px dashed #b388ff}' +
      '.rpg-craft-lv{font-size:11px;color:#5a3a00;background:rgba(212,175,55,.14);border-radius:6px;padding:3px 6px;margin-bottom:4px}' +
      '.rpg-forge-row{display:flex;align-items:center;gap:6px;padding:5px 6px;margin-bottom:5px;border:1px solid var(--border,#ddd);border-radius:8px;font-size:11px}' +
      '.rpg-forge-row .fr-n{flex:1;min-width:0}' +
      '.rpg-forge-row button{padding:4px 9px;font-size:11px;font-weight:800;border:0;border-radius:7px;background:linear-gradient(180deg,#81c784,#43a047);color:#fff;cursor:pointer;white-space:nowrap}' +
      '.rpg-forge-row button:disabled{background:#e0e0e0;color:#999;cursor:not-allowed}' +
      '.rpg-bag-item{border:1px solid var(--border,#ddd);border-radius:10px;padding:9px;margin-bottom:8px;display:flex;align-items:center;gap:9px}' +
      '.rpg-bag-item .rpg-goods-ic{font-size:22px}' +
      '.rpg-bag-qty{font-weight:700;font-size:15px;color:#4caf50;white-space:nowrap}' +
      // 梦幻式背包：一格一物，正方形格子 + 右下角数量
      '.rpg-bag h3,.rpg-shop h3{margin:0 0 4px;font-size:15px}' +
      // 统一面板关闭按钮（×）：每个浮层右上角常驻，解决"打开后关不掉"
      '.rpg-px{position:sticky;top:0;float:right;z-index:3;width:26px;height:26px;line-height:24px;text-align:center;border:1px solid #c62828;background:#fff;color:#c62828;border-radius:50%;font:800 18px/24px sans-serif;cursor:pointer;padding:0;box-shadow:0 2px 6px rgba(0,0,0,.15)}' +
      '.rpg-px:active{background:#ffebee}' +
      // 性别徽标：♂公（蓝）/♀母（粉），幻兽栏+详情列表+图鉴统一显示
      '.rpg-sex{display:inline-block;min-width:16px;padding:0 3px;margin-right:2px;border-radius:4px;font:800 11px/1.5 var(--font-sans,sans-serif);text-align:center;vertical-align:middle}' +
      '.rpg-sex.m{background:#e3f2fd;color:#1565c0;border:1px solid #90caf9}' +
      '.rpg-sex.f{background:#fce4ec;color:#c2185b;border:1px solid #f48fb1}' +
      // 幻兽栏头像展示图 + 图上性别角标（♂公蓝 / ♀母粉）
      '.rpg-pet{display:flex;gap:8px;align-items:flex-start}' +
      '.rpg-pet-main{flex:1;min-width:0}' +
      '.rpg-pet-avatar{position:relative;flex:0 0 46px;width:46px;height:46px;border-radius:10px;border:1px solid rgba(126,87,194,.5);background:radial-gradient(circle at 50% 35%,#fff,#e9defc);display:flex;align-items:center;justify-content:center;font-size:28px;line-height:1;overflow:visible;box-shadow:inset 0 0 0 2px rgba(255,255,255,.6)}' +
      '.rpg-pet-avatar .rpg-sex-pin{position:absolute;right:-5px;bottom:-5px;width:19px;height:19px;line-height:17px;text-align:center;border-radius:50%;font:800 13px/17px var(--font-sans,sans-serif);box-shadow:0 2px 5px rgba(0,0,0,.35)}' +
      '.rpg-sex-pin.m{background:#e3f2fd;color:#1565c0;border:1.5px solid #90caf9}' +
      '.rpg-sex-pin.f{background:#fce4ec;color:#c2185b;border:1.5px solid #f48fb1}' +
      // 图鉴弹窗：遮罩 + 居中卡片，点遮罩/×/ESC 都能关
      '.rpg-codex-mask{position:absolute;inset:0;z-index:42;background:rgba(0,0,0,.52)}' +
      '.rpg-codex-mask.hidden{display:none}' +
      // 幻兽二级菜单：点「幻兽」弹出，含 幻兽/图鉴/繁殖
      '.rpg-petmenu{position:absolute;z-index:43;right:10px;bottom:62px;width:150px;background:var(--card,#fff);border:2px solid #d4af37;border-radius:12px;padding:6px;box-shadow:0 8px 26px rgba(0,0,0,.3);display:flex;flex-direction:column;gap:4px}' +
      '.rpg-petmenu.hidden{display:none}' +
      '.rpg-petmenu button{padding:9px 10px;font:800 13px/1 var(--font-sans,sans-serif);border:1px solid rgba(212,175,55,.5);border-radius:8px;background:linear-gradient(180deg,#fffdf5,#fff3cf);color:#5a4a00;cursor:pointer;text-align:left}' +
      '.rpg-petmenu button:active{background:#ffe9a8}' +
      // 图鉴弹窗（居中 + 圆形遮罩，不再切走主场景）
      '.rpg-codex{position:absolute;z-index:43;left:50%;top:50%;transform:translate(-50%,-50%);width:min(94%,430px);max-height:calc(100% - 90px);overflow:auto;-webkit-overflow-scrolling:touch;background:var(--card,#fff);color:var(--foreground,#222);border:2px solid #7e57c2;border-radius:14px;padding:12px;box-shadow:0 12px 46px rgba(0,0,0,.45);font:13px/1.5 var(--font-sans,sans-serif)}' +
      '.rpg-codex.hidden{display:none}' +
      '.rpg-codex h3{margin:0 0 6px;font-size:15px;color:#6a1b9a}' +
      '.rpg-codex .cx-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:6px}' +
      '.rpg-codex .cx-cell{border:1px solid var(--border,#ddd);border-radius:8px;padding:6px 3px;text-align:center;background:#faf8ff;min-height:66px;cursor:pointer}' +
      '.rpg-codex .cx-cell.got{background:linear-gradient(160deg,#fff6d8,#ffe9a8);border-color:#d4af37;box-shadow:0 0 0 1px #ffd54f inset}' +
      '.rpg-codex .cx-cell .cx-ic{font-size:24px;line-height:1.2}' +
      '.rpg-codex .cx-cell .cx-nm{font-size:10px;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.rpg-codex .cx-cell .cx-st{font-size:9px;color:#8a6a00}' +
      '.rpg-codex .cx-closebar{display:flex;justify-content:flex-end;margin-top:8px}' +
      '.rpg-codex .cx-closebar button{padding:6px 16px;border:1px solid #7e57c2;border-radius:8px;background:#7e57c2;color:#fff;font:800 12px var(--font-sans,sans-serif);cursor:pointer}' +
      // 好友弹窗（遮罩 + 居中卡片）
      '.rpg-social{position:absolute;z-index:43;left:50%;top:50%;transform:translate(-50%,-50%);width:min(94%,430px);max-height:calc(100% - 90px);overflow:auto;-webkit-overflow-scrolling:touch;background:var(--card,#fff);color:var(--foreground,#222);border:2px solid #2e7d32;border-radius:14px;padding:12px;box-shadow:0 12px 46px rgba(0,0,0,.45);font:13px/1.5 var(--font-sans,sans-serif)}' +
      '.rpg-social.hidden{display:none}' +
      '.rpg-social h3{margin:0 0 4px;font-size:15px;color:#2e7d32}' +
      '.rpg-social h4{margin:10px 0 2px;font-size:12px;color:#555}' +
      '.rpg-social .sf{display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid var(--border,#eee)}' +
      '.rpg-social .sf .ic{font-size:24px}' +
      '.rpg-social .sf .info{flex:1;min-width:0}' +
      '.rpg-social .sf .nm{font-size:12px;font-weight:800}' +
      '.rpg-social .sf .ds{font-size:10px;color:var(--muted-foreground,#888);margin-top:1px;overflow:hidden;text-overflow:ellipsis}' +
      '.rpg-social .sf button{padding:5px 9px;border:1px solid #2e7d32;border-radius:7px;background:#2e7d32;color:#fff;font:800 11px var(--font-sans,sans-serif);cursor:pointer;white-space:nowrap}' +
      '.rpg-social .rk{display:flex;align-items:center;gap:8px;padding:5px 2px;font-size:12px}' +
      '.rpg-social .rk .no{width:18px;font-weight:800;color:var(--muted-foreground,#888);text-align:center}' +
      '.rpg-social .rk .no.top3{color:#d4af37}' +
      '.rpg-social .rk .nm{flex:1}' +
      '.rpg-social .rk.me{background:var(--lime,#eaf5d0);border-radius:6px;padding:5px 4px;font-weight:800}' +
      '.rpg-social .rk .sc{font-weight:800;color:#2e7d32}' +
      '.rpg-social .soc-closebar{display:flex;justify-content:flex-end;margin-top:10px}' +
      '.rpg-social .soc-closebar button{padding:6px 16px;border:1px solid #2e7d32;border-radius:8px;background:#2e7d32;color:#fff;font:800 12px var(--font-sans,sans-serif);cursor:pointer}' +
      '.rpg-bag-tabs{display:flex;gap:3px;margin:2px 0 6px;border-bottom:1px solid var(--border,#ddd);padding-bottom:4px}' +
      '.rpg-bag-tabs button{flex:1;padding:4px 2px;font-size:11px;font-weight:800;border:1px solid transparent;border-radius:5px;background:var(--muted,rgba(0,0,0,.05));color:var(--muted-foreground,#888);cursor:pointer;white-space:nowrap}' +
      '.rpg-bag-tabs button.on{border-color:#d4af37;background:linear-gradient(180deg,#ffe9a8,#d4af37);color:#3a2a00}' +
      '.rpg-bag-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:5px;margin:6px 0}' +
      '.rpg-bag-empty{grid-column:1/-1;text-align:center;padding:26px 8px;color:#a08a5a;font-size:12px;line-height:1.7;border:1px dashed rgba(201,162,39,.35);border-radius:8px}' +
      '.rpg-bag-empty span{font-size:10px;color:#9fc7c0}' +
      '.rpg-cell .cell-g{position:absolute;left:2px;top:1px;font-size:9px;font-weight:800;background:rgba(0,0,0,.6);color:#ffe9a8;border-radius:4px;padding:0 2px;line-height:1.3}' +
      '.rpg-bag-pager{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:5px;font-size:10px;color:var(--muted-foreground,#888)}' +
      '.rpg-bag-pager button{padding:3px 9px;font-size:11px;font-weight:800;border:1px solid #d4af37;border-radius:4px;background:linear-gradient(180deg,#ffe9a8,#d4af37);color:#3a2a00;cursor:pointer}' +
      '.rpg-bag-pager button:disabled{opacity:.4;cursor:default}' +
      '.rpg-cell{position:relative;height:50px;border:1px solid rgba(201,162,39,.5);border-radius:7px;background:linear-gradient(160deg,#fffaf0,#f1e2c4);display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:manipulation}' +
      '.rpg-cell:active{transform:scale(.95)}' +
      '.rpg-cell.empty{background:rgba(0,0,0,.04);border:1px dashed rgba(201,162,39,.3);cursor:default;transform:none}' +
      '.rpg-cell-ic{font-size:25px;line-height:1}' +
      '.rpg-cell-n{position:absolute;right:2px;bottom:1px;font-size:10px;font-weight:800;color:#c62828;background:rgba(255,255,255,.85);border-radius:5px;padding:0 3px}' +
      '.rpg-bag-stat{display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px dashed var(--border,#eee)}' +
      '.rpg-panel{position:absolute;z-index:40;right:16px;top:140px;bottom:14px;width:300px;max-height:none;overflow:auto;-webkit-overflow-scrolling:touch;background:var(--card,#fff);color:var(--foreground,#222);border:1px solid var(--border,#ddd);border-radius:14px;padding:14px;padding-bottom:24px;box-shadow:0 8px 30px rgba(0,0,0,.25);font:13px/1.5 var(--font-sans,sans-serif)}' +
      // 面板内子入口（图鉴/养虫/集市并入）
      '.rpg-sublink{display:inline-block;margin:4px 4px 0 0;padding:4px 9px;font-size:11px;font-weight:800;border:1px solid #d4af37;border-radius:14px;background:#fffdf5;color:#8a6a00;cursor:pointer}' +
      '.rpg-sublink:active{background:#ffe9a8}' +
      '.rpg-panel.hidden{display:none}' +
      '.rpg-panel h3{margin:0 0 8px;font-size:15px;font-weight:600}' +
      '.rpg-pet{border:1px solid var(--border,#ddd);border-radius:10px;padding:8px;margin-bottom:8px}' +
      '.rpg-pet.active{border-color:#ffb02e;background:rgba(255,176,46,.08)}' +
      '.rpg-stars{letter-spacing:0;font-size:12px;white-space:nowrap}' +
      '.rpg-stars svg{vertical-align:-3px}' +
      '.rpg-skill{display:inline-block;background:var(--muted,#f0f0f0);border-radius:6px;padding:2px 6px;margin:3px 3px 0 0;font-size:11px}' +
      '.rpg-mini{font-size:11px;color:var(--muted-foreground,#888)}' +
      '.rpg-act{background:#4caf50;color:#fff;border:0;border-radius:8px;padding:5px 9px;font-size:12px;cursor:pointer;margin-top:5px}' +
      '.rpg-act.gray{background:#bbb}' +
      '.rpg-act.book{background:#9c27b0}' +
      '.rpg-capture{left:50%;bottom:120px;transform:translateX(-50%);background:#e91e63;color:#fff;font-size:15px;padding:12px 22px;display:none}' +
      '.rpg-portal{left:50%;bottom:176px;transform:translateX(-50%);background:linear-gradient(135deg,#5a7ab0,#3a6ab0);color:#fff;font-size:13px;padding:9px 18px;display:none;box-shadow:0 4px 14px rgba(58,106,176,.5)}' +
      // 副本内常驻「退出副本」：进副本即在场景左上常显，随时可点回主城
      '.rpg-exit-dungeon{left:9px;top:52px;background:linear-gradient(135deg,#e53935,#b71c1c);color:#fff;font-size:13px;padding:8px 13px;display:none;box-shadow:0 4px 14px rgba(183,28,28,.5);border:1px solid #ff8a80}' +
      '.rpg-toast{position:absolute;z-index:50;left:50%;top:70px;transform:translateX(-50%);background:rgba(20,20,20,.85);color:#fff;border-radius:10px;padding:9px 16px;font:13px/1.4 sans-serif;opacity:0;transition:opacity .2s;pointer-events:none;max-width:80vw;text-align:center}' +
      '.rpg-toast.show{opacity:1}' +
      '.rpg-float{position:absolute;z-index:35;font:700 15px/1 sans-serif;text-shadow:0 1px 3px #000;pointer-events:none;transform:translate(-50%,-50%)}' +
      '.rpg-capgame{position:absolute;z-index:60;left:50%;bottom:150px;transform:translateX(-50%);width:min(94vw,420px);background:var(--card,#fff);color:var(--foreground,#222);border:1px solid var(--border,#ddd);border-radius:16px;padding:16px;box-shadow:0 10px 40px rgba(0,0,0,.35);font:13px/1.5 var(--font-sans,sans-serif)}' +
      '.rpg-capgame.hidden{display:none}' +
      '.rpg-cap-h{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}' +
      '.rpg-cap-h b{font-size:14px}' +
      '.rpg-cap-score{font-size:12px;color:var(--muted-foreground,#888)}' +
      '.rpg-cap-track{position:relative;height:40px;background:var(--muted,#f0f0f0);border-radius:10px;overflow:hidden;margin:10px 0;cursor:pointer;border:1px solid var(--border,#ddd)}' +
      '.rpg-cap-zone{position:absolute;top:0;bottom:0;background:rgba(76,175,80,.42);border-left:2px solid #4caf50;border-right:2px solid #4caf50}' +
      '.rpg-cap-cursor{position:absolute;top:-2px;bottom:-2px;width:4px;background:#e91e63;transform:translateX(-50%);box-shadow:0 0 4px rgba(0,0,0,.3)}' +
      '.rpg-cap-cells{display:flex;gap:4px;margin-bottom:10px}' +
      '.rpg-cap-cell{width:18px;height:8px;border-radius:4px;background:var(--muted,#ddd)}' +
      '.rpg-cap-cell.hit{background:#4caf50}' +
      '.rpg-cap-hit{width:100%;background:#e91e63;color:#fff;border:0;border-radius:10px;padding:10px;font-size:14px;cursor:pointer}' +
      '.rpg-cap-tip{font-size:11px;color:var(--muted-foreground,#888);text-align:center;margin-top:8px}' +
      // —— 幻兽：血量 / 上阵下阵 / 独立属性面板 ——
      '.rpg-act.red{background:#e53935;color:#fff}' +
      '.rpg-act.detail{background:#2196f3;color:#fff}' +
      '.rpg-hpbar{height:8px;background:rgba(0,0,0,.13);border-radius:6px;overflow:hidden;margin:4px 0}' +
      '.rpg-hpbar>i{display:block;height:100%;background:linear-gradient(90deg,#43a047,#8bc34a);transition:width .25s}' +
      '.rpg-hpbar.low>i{background:linear-gradient(90deg,#e53935,#ff9800)}' +
      '.rpg-expbar{height:6px;background:rgba(0,0,0,.10);border-radius:6px;overflow:hidden;margin:4px 0}' +
      '.rpg-expbar>i{display:block;height:100%;background:linear-gradient(90deg,#7e57c2,#ab47bc)}' +
      '.rpg-sec-title{font-size:11px;font-weight:700;color:var(--muted-foreground,#888);margin:10px 0 2px;border-bottom:1px solid var(--border,#eee)}' +
      '.rpg-stat-line{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0}' +
      '.rpg-stat-tag{background:var(--muted,#f0f0f0);border-radius:6px;padding:2px 6px;font-size:11px}' +
      '.rpg-name{cursor:pointer;border-bottom:1px dashed currentColor}' +
      // —— 完全按用户给的梦幻西游原图排版：左右双窗口（召唤兽属性 / 召唤兽资质）——
      '.rpg-detail-mask{position:absolute;inset:0;z-index:44;background:rgba(0,0,0,.5)}' +
      '.rpg-detail-mask.hidden{display:none}' +
      '.rpg-detail{position:absolute;z-index:45;left:50%;top:50%;transform:translate(-50%,-50%);width:min(96%,740px);height:auto;max-height:calc(100% - 8px);overflow:hidden;background:#0d2630;color:#e8e2d0;border:2px solid #d4af37;border-radius:6px;padding:4px;box-shadow:0 16px 60px rgba(0,0,0,.65),inset 0 0 0 2px rgba(212,175,55,.2);font:11px/1.35 var(--font-sans,sans-serif);display:flex;flex-direction:column;gap:4px}' +
      '.rpg-detail.hidden{display:none}' +
      '.rpg-win2{display:flex;gap:4px;flex:1;min-height:0}' +
      '.rpg-win{flex:1 1 0;min-width:0;display:flex;flex-direction:column;border:1px solid #7a6a3a;border-radius:4px;background:linear-gradient(160deg,#173c40,#0e252c);overflow:hidden}' +
      '.rpg-win.left{flex:0 0 56%}' +
      '.rpg-win.right{flex:1 1 44%}' +
      '.rpg-wintitle{position:relative;flex:0 0 20px;display:flex;align-items:center;justify-content:center;background:linear-gradient(180deg,#2b5f7a,#173e56);border-bottom:1px solid #d4af37;color:#ffe9a8;font-size:12px;font-weight:800;letter-spacing:2px;text-shadow:0 1px 2px #000}' +
      '.rpg-wintitle .wt-x,.rpg-wintitle .wt-q{position:absolute;top:1px;width:18px;height:17px;line-height:15px;text-align:center;border:1px solid #d4af37;border-radius:3px;background:#7a2e2e;color:#ffe9a8;font-size:11px;cursor:pointer;padding:0}' +
      '.rpg-wintitle .wt-x{right:3px;font-size:13px}' +
      '.rpg-wintitle .wt-q{right:25px;background:#244a48}' +
      '.rpg-winbody{flex:1;min-height:0;overflow:hidden;padding:4px 5px 5px}' +
      '.rpg-pettop{display:flex;gap:5px;height:96px;margin-bottom:3px}' +
      '.rpg-petlist{flex:0 0 42%;min-width:0;border:2px solid #7a6a3a;border-radius:4px;background:linear-gradient(180deg,#b7a6e8,#8f7fd0);padding:3px;color:#16264a;overflow-y:auto;overflow-x:hidden;scrollbar-width:none}' +
      '.rpg-petlist::-webkit-scrollbar{display:none}' +
      '.rpg-petlist .pl-item{font-size:11px;font-weight:800;line-height:1.3;padding:2px 3px;border-radius:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}' +
      '.rpg-petlist .pl-item:hover{background:rgba(255,255,255,.35)}' +
      '.rpg-petlist .pl-item.on{background:#ffe9a8;color:#5a3a00;box-shadow:inset 0 0 0 1px #7a6a3a}' +
      '.rpg-petview{flex:1;min-width:0;position:relative;border:2px solid #7a6a3a;border-radius:4px;background:radial-gradient(circle at 50% 35%,#8f86c8,#4a5a82);display:flex;align-items:center;justify-content:center;overflow:hidden}' +
      '.rpg-petview .pv-portrait{font-size:50px;line-height:1;filter:drop-shadow(0 4px 6px rgba(0,0,0,.45))}' +
      '.rpg-petview .pv-wuxing{position:absolute;left:3px;top:3px;width:20px;height:20px;line-height:18px;text-align:center;font-size:12px;font-weight:800;border-radius:5px;border:1px solid rgba(255,255,255,.7);text-shadow:0 1px 2px #000;box-shadow:0 2px 5px rgba(0,0,0,.4)}' +
      '.rpg-petview .pv-type{position:absolute;right:3px;top:3px;font-size:9px;font-weight:800;padding:1px 4px;border-radius:5px;background:rgba(6,20,30,.72);border:1px solid rgba(255,255,255,.35);text-shadow:0 1px 2px #000}' +
      // 展示图上的性别符号：左下角大圆标（♂公蓝 / ♀母粉）
      '.rpg-petview .pv-sex{position:absolute;left:5px;bottom:18px;width:26px;height:26px;line-height:24px;text-align:center;border-radius:50%;font:800 17px/24px var(--font-sans,sans-serif);box-shadow:0 2px 7px rgba(0,0,0,.5);text-shadow:none}' +
      '.rpg-petview .pv-sex.m{background:#e3f2fd;color:#0d47a1;border:2px solid #64b5f6}' +
      '.rpg-petview .pv-sex.f{background:#fce4ec;color:#ad1457;border:2px solid #f06292}' +
      '.rpg-petview .pv-foot{position:absolute;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:flex-end;gap:4px;padding:2px 3px;background:rgba(6,20,30,.7);font-size:9px;color:#ffe9a8}' +
      '.rpg-petview .pv-foot button{padding:0 3px;height:14px;line-height:12px;font-size:8px;font-weight:800;border:1px solid #d4af37;border-radius:3px;background:linear-gradient(180deg,#ffe9a8,#d4af37);color:#3a2a00;cursor:pointer}' +
      '.rpg-petview .pv-foot button.red{background:linear-gradient(180deg,#e53935,#b71c1c);color:#fff;border-color:#ff8a80}' +
      '.rpg-carry{font-size:10px;color:#ffe9a8;margin:2px 0 4px}' +
      '.rpg-cols{display:flex;gap:8px}' +
      '.rpg-statcol,.rpg-alloccol{flex:1 1 0;min-width:0}' +
      '.rpg-sline{display:flex;align-items:center;justify-content:space-between;height:18px;font-size:10px;border-bottom:1px solid rgba(255,255,255,.06)}' +
      '.rpg-sline .sl{flex:0 0 auto;color:#ffb74d;white-space:nowrap}' +
      '.rpg-sline .sv{flex:1;min-width:0;text-align:right;color:#fff;font-weight:800;white-space:nowrap}' +
      '.rpg-aline{display:flex;align-items:center;gap:2px;height:18px;font-size:10px}' +
      '.rpg-aline .al{flex:0 0 26px;color:#ffd54f;white-space:nowrap}' +
      '.rpg-aline .av{flex:1;min-width:0;text-align:right;color:#fff;font-weight:800;margin-right:2px;white-space:nowrap}' +
      '.rpg-aline button{flex:0 0 16px;height:15px;line-height:13px;padding:0;border:1px solid #ff8a80;border-radius:3px;background:linear-gradient(180deg,#e53935,#b71c1c);color:#fff;font-size:11px;font-weight:800;cursor:pointer}' +
      '.rpg-aline button:disabled{opacity:.35;cursor:default}' +
      '.rpg-pot{height:18px;margin-top:3px;display:flex;align-items:center;color:#ffd54f;font-size:10px;font-weight:800;white-space:nowrap}' +
      '.rpg-acts{display:flex;flex-direction:column;gap:3px;margin-top:3px}' +
      '.rpg-acts button{padding:4px 8px;font-size:10px;font-weight:800;border:1px solid #d4af37;border-radius:3px;background:linear-gradient(180deg,#ffe9a8,#d4af37);color:#3a2a00;cursor:pointer}' +
      '.rpg-acts button:disabled{opacity:.45;cursor:default;background:#6b6b5a;color:#ccc;border-color:#888}' +
      '.rpg-bottom{display:flex;gap:4px;margin-top:5px}' +
      '.rpg-bottom button{flex:1;min-width:0;padding:4px 1px;font-size:10px;font-weight:800;border:1px solid #ff8a80;border-radius:3px;background:linear-gradient(180deg,#c62828,#8e1b1b);color:#fff;cursor:pointer}' +
      '.rpg-exprow{display:flex;align-items:center;gap:4px;margin-top:4px;font-size:10px;color:#ffe9a8}' +
      '.rpg-exprow .eb{flex:1;min-width:0;height:12px;border:1px solid #708c9a;border-radius:7px;background:#e9edf5;position:relative;overflow:hidden}' +
      '.rpg-exprow .eb>i{display:block;height:100%;background:linear-gradient(180deg,#ba68c8,#8e24aa)}' +
      '.rpg-exprow .ev{position:absolute;right:4px;top:-1px;color:#20344d;font-weight:800;z-index:1}' +
      '.rpg-orbs{display:flex;gap:10px;justify-content:center;margin:2px 0 6px}' +
      '.rpg-eqslot{position:relative;width:46px;height:46px;border-radius:10px;border:2px solid #6a7ab0;background:radial-gradient(circle,#c9c4f0,#8a83c9);display:flex;align-items:center;justify-content:center;font-size:22px;cursor:pointer;user-select:none;touch-action:manipulation}' +
      '.rpg-eqslot:active{transform:scale(.93)}' +
      '.rpg-eqslot.has{border-color:#ffd54f;box-shadow:0 0 8px rgba(255,213,79,.6)}' +
      '.rpg-eqslot .eq-g{position:absolute;top:-6px;left:-4px;font-size:9px;font-weight:800;color:#ffe9a8;background:#7a2e2e;border:1px solid #ffd54f;border-radius:7px;padding:0 3px;white-space:nowrap}' +
      '.rpg-eqslot .eq-lab{position:absolute;bottom:-2px;right:-2px;font-size:8px;font-weight:800;color:#fff;background:rgba(0,0,0,.55);border-radius:5px;padding:0 3px}' +
      '.rpg-eqslot.empty{background:radial-gradient(circle,#3a4a6a,#26304a);border-style:dashed;border-color:#5a6a95}' +
      '.rpg-eqslot .eq-q{font-size:24px;font-weight:800;color:#8fa3cc;opacity:.75}' +
      // 装备打造面板（覆盖在详情面板内）
      '.rpg-eqpanel{position:absolute;z-index:62;left:50%;top:50%;transform:translate(-50%,-50%);width:min(96%,408px);max-height:calc(100% - 12px);overflow:auto;background:linear-gradient(160deg,#173c40,#0e252c);border:2px solid #d4af37;border-radius:8px;padding:8px 10px;color:#e8e2d0;box-shadow:0 10px 40px rgba(0,0,0,.7);font:11px/1.4 var(--font-sans,sans-serif)}' +
      '.rpg-eqpanel.hidden{display:none}' +
      '.rpg-eqpanel h4{margin:0 0 6px;font-size:13px;color:#ffe9a8;text-align:center}' +
      '.rpg-eqpanel .eq-close{position:absolute;right:5px;top:4px;width:18px;height:18px;line-height:16px;text-align:center;border:1px solid #d4af37;background:#7a2e2e;color:#ffe9a8;border-radius:3px;cursor:pointer;padding:0}' +
      '.rpg-eqpanel .eq-cur{border:1px solid #7a6a3a;border-radius:5px;padding:5px 7px;margin-bottom:6px;background:rgba(0,0,0,.18)}' +
      '.rpg-eqpanel .eq-row{display:flex;align-items:center;gap:5px;padding:3px 4px;border-bottom:1px dashed rgba(212,175,55,.25)}' +
      '.rpg-eqpanel .eq-row .eq-n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.rpg-eqpanel .eq-row button{padding:2px 6px;font-size:9px;font-weight:800;border:1px solid #d4af37;border-radius:3px;background:linear-gradient(180deg,#ffe9a8,#d4af37);color:#3a2a00;cursor:pointer;white-space:nowrap}' +
      '.rpg-eqpanel .eq-row button:disabled{opacity:.4;cursor:default}' +
      '.rpg-eqpanel .eq-hint{font-size:10px;color:#9fc7c0;margin:4px 0 2px}' +
      '.rpg-eqpanel .eq-hint.eq-empty{color:#c8a05a;font-style:italic;line-height:1.5}' +
      // 背包式装备网格：槽位 tab / 5列方格 / 翻页
      '.rpg-eqpanel .eq-tabs{display:flex;gap:4px;margin:4px 0 6px}' +
      '.rpg-eqpanel .eq-tab{flex:1;padding:5px 2px;font-size:10px;font-weight:800;border:1px solid #6a7ab0;border-radius:4px;background:#16323a;color:#c9d6e0;cursor:pointer;white-space:nowrap}' +
      '.rpg-eqpanel .eq-tab.on{border-color:#d4af37;background:linear-gradient(180deg,#ffe9a8,#d4af37);color:#3a2a00;box-shadow:0 0 8px rgba(255,213,79,.45)}' +
      '.rpg-eqpanel .eq-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:5px;margin:5px 0}' +
      '.rpg-eqpanel .eq-grid-cell{position:relative;aspect-ratio:1/1;border:2px solid #5a6a95;border-radius:7px;background:radial-gradient(circle,#2a3a5a,#1a2440);display:flex;align-items:center;justify-content:center;cursor:pointer;transition:transform .08s}' +
      '.rpg-eqpanel .eq-grid-cell:active{transform:scale(.92)}' +
      '.rpg-eqpanel .eq-grid-cell.fit{border-color:#ffd54f;background:radial-gradient(circle,#c9c4f0,#8a83c9);box-shadow:0 0 9px rgba(255,213,79,.55)}' +
      '.rpg-eqpanel .eq-grid-cell.dim{opacity:.5}' +
      '.rpg-eqpanel .eq-grid-cell.worn{box-shadow:0 0 0 2px #8bc34a,0 0 10px rgba(139,195,74,.6)}' +
      '.rpg-eqpanel .eq-grid-cell.blank{border-style:dashed;border-color:rgba(122,138,181,.35);background:rgba(255,255,255,.02);cursor:default}' +
      '.rpg-eqpanel .egc-ic{font-size:22px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.5))}' +
      '.rpg-eqpanel .egc-g{position:absolute;left:1px;top:1px;font-size:8px;font-weight:800;color:#ffe9a8;background:rgba(122,46,46,.9);border-radius:4px;padding:0 2px}' +
      '.rpg-eqpanel .egc-worn{position:absolute;right:1px;bottom:1px;font-size:8px;font-weight:800;color:#fff;background:#2e7d32;border-radius:4px;padding:0 3px}' +
      '.rpg-eqpanel .eq-pager{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:6px;font-size:10px;color:#9fc7c0}' +
      '.rpg-eqpanel .eq-pager button{padding:3px 8px;font-size:10px;font-weight:800;border:1px solid #d4af37;border-radius:4px;background:linear-gradient(180deg,#ffe9a8,#d4af37);color:#3a2a00;cursor:pointer}' +
      '.rpg-eqpanel .eq-pager button:disabled{opacity:.4;cursor:default}' +
      // 装备背包格里的穿戴行 + 当前穿戴卡
      '.rpg-eqpanel .eq-bag-row{display:flex;align-items:center;gap:5px;padding:3px 4px;border-bottom:1px dashed rgba(212,175,55,.25)}' +
      '.rpg-eqpanel .eq-bag-row.worn{background:rgba(255,213,79,.1)}' +
      '.rpg-eqpanel .eq-bag-item{display:flex;align-items:center;gap:6px;flex:1;min-width:0;cursor:pointer}' +
      '.rpg-eqpanel .eqb-ic{width:26px;height:26px;flex:0 0 26px;border:1px solid #6a7ab0;border-radius:6px;background:radial-gradient(circle,#c9c4f0,#8a83c9);display:flex;align-items:center;justify-content:center;font-size:15px}' +
      '.rpg-eqpanel .eqb-n{display:flex;flex-direction:column;min-width:0;line-height:1.3}' +
      '.rpg-eqpanel .eqb-n b{font-size:10px;color:#ffe9a8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.rpg-eqpanel .eqb-n small{font-size:9px;color:#9fc7c0}' +
      '.rpg-eqpanel .eqb-wear{padding:2px 6px;font-size:9px;font-weight:800;border:1px solid #d4af37;border-radius:3px;background:linear-gradient(180deg,#ffe9a8,#d4af37);color:#3a2a00;cursor:pointer;white-space:nowrap}' +
      '.rpg-eqpanel .eqb-wear:disabled{opacity:.45;cursor:default}' +
      '.rpg-eqpanel .eq-slot-worn{display:flex;align-items:center;gap:6px;padding:5px;border:1px solid #7a6a3a;border-radius:5px;background:rgba(0,0,0,.18);cursor:pointer}' +
      '.rpg-eqpanel .eqw-ic{width:30px;height:30px;flex:0 0 30px;border:1px solid #d4af37;border-radius:6px;background:radial-gradient(circle,#c9c4f0,#8a83c9);display:flex;align-items:center;justify-content:center;font-size:17px}' +
      '.rpg-eqpanel .eqw-txt{display:flex;flex-direction:column;flex:1;min-width:0;line-height:1.3}' +
      '.rpg-eqpanel .eqw-txt small{font-size:9px;color:#9fc7c0}' +
      '.rpg-eqpanel .eqw-more{font-size:10px;color:#ffd54f;white-space:nowrap}' +
      // 装备属性详情视图
      '.rpg-eqpanel .eq-detail-card{border:1px solid #7a6a3a;border-radius:6px;padding:8px;margin:5px 0;background:rgba(0,0,0,.2);text-align:center}' +
      '.rpg-eqpanel .eqd-grade{font-size:10px;color:#ffd54f;margin-bottom:6px;line-height:1.4}' +
      '.rpg-eqpanel .eqd-attrs{display:flex;flex-wrap:wrap;gap:4px;justify-content:center}' +
      '.rpg-eqpanel .eqd-attr{font-size:11px;font-weight:800;color:#8bc34a;background:rgba(76,175,80,.14);border:1px solid rgba(139,195,74,.5);border-radius:4px;padding:2px 6px}' +
      '.rpg-eqpanel .eq-actions{display:flex;gap:6px;margin-top:6px}' +
      '.rpg-eqpanel .eq-actions button{flex:1;padding:5px 4px;font-size:11px;font-weight:800;border:1px solid #d4af37;border-radius:4px;cursor:pointer}' +
      '.rpg-eqpanel .eq-act-wear,.rpg-eqpanel .eq-act-back{background:linear-gradient(180deg,#ffe9a8,#d4af37);color:#3a2a00}' +
      '.rpg-eqpanel .eq-act-unwear{background:linear-gradient(180deg,#e53935,#8e1b1b);color:#fff;border-color:#ff8a80}' +
      // 打造槽位选择
      '.rpg-eqpanel .forge-slots{display:flex;gap:5px;margin:6px 0}' +
      '.rpg-eqpanel .forge-slot{flex:1;padding:5px 2px;font-size:10px;font-weight:800;border:1px solid #6a7ab0;border-radius:4px;background:#16323a;color:#c9d6e0;cursor:pointer}' +
      '.rpg-eqpanel .forge-slot.on{border-color:#d4af37;background:linear-gradient(180deg,#ffe9a8,#d4af37);color:#3a2a00}' +
      // 背包标题里的打造入口按钮
      '.rpg-forge-entry{float:right;margin-left:6px;padding:2px 8px;font-size:11px;font-weight:800;border:1px solid #d4af37;border-radius:4px;background:linear-gradient(180deg,#ffe9a8,#d4af37);color:#3a2a00;cursor:pointer}' +
      // 道具详情独立浮框：遮罩 + 卡片，点 ×/遮罩关闭，不会被 toast 顶掉
      '.rpg-itemtip{position:absolute;inset:0;z-index:70;display:flex;align-items:center;justify-content:center;pointer-events:none}' +
      '.rpg-itemtip.hidden{display:none}' +
      '.rpg-itemtip-mask{position:absolute;inset:0;background:rgba(0,0,0,.42);pointer-events:auto}' +
      '.rpg-itemtip-card{position:relative;pointer-events:auto;width:min(88%,320px);max-height:80%;overflow:auto;background:linear-gradient(160deg,#173c40,#0e252c);border:2px solid #d4af37;border-radius:9px;padding:14px 14px 12px;color:#e8e2d0;box-shadow:0 12px 44px rgba(0,0,0,.7);font:12px/1.5 var(--font-sans,sans-serif)}' +
      '.rpg-itemtip-card .eq-close{position:absolute;right:6px;top:5px;width:22px;height:22px;line-height:19px;text-align:center;border:1px solid #d4af37;background:#7a2e2e;color:#ffe9a8;border-radius:4px;cursor:pointer;padding:0;font-size:14px}' +
      '.rpg-itemtip .it-head{display:flex;align-items:center;gap:9px;margin-bottom:8px;padding-right:22px}' +
      '.rpg-itemtip .it-icon{font-size:34px;line-height:1;filter:drop-shadow(0 2px 4px rgba(0,0,0,.5))}' +
      '.rpg-itemtip .it-name{font-size:15px;font-weight:800;color:#ffe9a8}' +
      '.rpg-itemtip .it-own{font-size:11px;color:#9fc7c0;margin-top:2px}' +
      '.rpg-itemtip .it-desc{font-size:12px;color:#d8e4dc;background:rgba(0,0,0,.2);border:1px solid #7a6a3a;border-radius:5px;padding:7px 8px;line-height:1.6}' +
      '.rpg-itemtip .it-acts{display:flex;gap:6px;margin-top:9px}' +
      '.rpg-itemtip .it-acts button{flex:1;padding:6px 4px;font-size:12px;font-weight:800;border:1px solid #d4af37;border-radius:4px;background:linear-gradient(180deg,#ffe9a8,#d4af37);color:#3a2a00;cursor:pointer}' +
      '.rpg-itemtip .it-acts button:disabled{opacity:.45;cursor:default}' +
      '.rpg-qlist{border:1px solid rgba(212,175,55,.45);border-radius:4px;background:rgba(0,0,0,.18);padding:3px 5px;margin-bottom:5px}' +
      '.rpg-qline{display:flex;align-items:center;gap:4px;height:18px;font-size:10px}' +
      '.rpg-qline .qn{flex:0 0 52px;color:#ffb74d;white-space:nowrap}' +
      '.rpg-qline .qb{flex:1;min-width:0;height:12px;border:1px solid #708c9a;border-radius:7px;background:linear-gradient(180deg,#e9edf5,#c7d0e0);position:relative;overflow:hidden}' +
      '.rpg-qline .qb>i{display:block;height:100%;border-radius:6px}' +
      '.rpg-qline .qv{position:absolute;right:4px;top:-1px;color:#20344d;font-weight:800;z-index:1}' +
      '.rpg-skillarea{display:flex;gap:4px}' +
      '.rpg-skillgrid{flex:1;min-width:0;display:grid;grid-template-columns:repeat(4,1fr);gap:3px}' +
      '.rpg-skill-cell{position:relative;aspect-ratio:1/1;border-radius:3px;border:2px solid #d4af37;background:linear-gradient(145deg,#ffe9a8,#d4af37);display:flex;align-items:center;justify-content:center;font-size:20px;line-height:1;cursor:pointer;box-shadow:inset 0 0 0 1px #fff6d0;user-select:none;-webkit-user-select:none;touch-action:manipulation;color:#3a2600}' +
      '.rpg-skill-cell:active{transform:scale(.93)}' +
      '.rpg-skill-cell.rare{border-color:#e040fb;background:linear-gradient(145deg,#f8d0ff,#c25ce0)}' +
      '.rpg-skill-cell.passive{background:linear-gradient(145deg,#cfe8d8,#7fbf9a)}' +
      '.rpg-skill-cell.empty{background:rgba(255,255,255,.05);border:1px dashed rgba(212,175,55,.3);box-shadow:none;cursor:default}' +
      '.rpg-skill-cell .si-elem{position:absolute;right:-2px;bottom:-2px;font-size:9px;background:#fff;border:1px solid #d4af37;border-radius:8px;padding:0 3px;line-height:1.3;color:#333}' +
      '.rpg-skill-cell .si-badge{position:absolute;left:-2px;bottom:-2px;font-size:9px;background:#5d4037;color:#fff;border-radius:6px;padding:0 3px;line-height:1.3}' +
      '.rpg-skill-cell .si-badge.cd{background:#1565c0}' +
      '.rpg-sidebtns{flex:0 0 20px;display:flex;flex-direction:column;gap:3px}' +
      '.rpg-sidebtns button{flex:1;min-height:0;padding:0;border:1px solid #ff8a80;border-radius:3px;background:linear-gradient(180deg,#c62828,#8e1b1b);color:#fff;font-size:10px;font-weight:800;writing-mode:vertical-rl;letter-spacing:2px;cursor:pointer}' +
      '.rpg-skill-tip{position:absolute;z-index:60;left:50%;top:0;width:min(88%,300px);background:linear-gradient(160deg,#1e3a38,#122422);border:2px solid #d4af37;border-radius:9px;padding:9px 12px;box-shadow:0 8px 28px rgba(0,0,0,.6);font-size:12px;line-height:1.5;color:#e8e2d0;pointer-events:none}' +
      '.rpg-skill-tip.hidden{display:none}' +
      '.rpg-skill-tip .st-h{display:flex;align-items:center;gap:7px;margin-bottom:4px}' +
      '.rpg-skill-tip .st-h .st-ic{font-size:24px}' +
      '.rpg-skill-tip .st-h b{font-size:14px;color:#ffe9a8}' +
      '.rpg-skill-tip .st-tags{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:5px}' +
      '.rpg-skill-tip .st-tag{font-size:10px;background:#0c1a1a;border:1px solid #7a6a3a;border-radius:5px;padding:1px 5px;color:#ffe9a8}' +
      '.rpg-skill-tip .st-desc{font-size:11px;color:#c8d8cf}' +
      '.rpg-preview{font-size:9px;color:#5fd47a;background:rgba(76,175,80,.18);border-radius:4px;padding:0 2px;font-weight:800;line-height:1.2;white-space:nowrap}' +
      '.rpg-name-input{flex:1;min-width:0;font:inherit;font-size:11px;padding:4px 6px;border:1px solid #d4af37;border-radius:3px;background:#1a3030;color:#ffe9a8}' +
      '.rpg-name-row{display:flex;gap:4px;margin-top:3px}' +
      '.rpg-name-row button{padding:3px 8px;font-size:10px;font-weight:800;border:1px solid #d4af37;border-radius:3px;background:linear-gradient(180deg,#ffe9a8,#d4af37);color:#3a2a00;cursor:pointer}' +
      '.rpg-win.flash{box-shadow:0 0 0 2px #ffd54f,0 0 18px #ffd54f}' +
      // 底部功能栏：商店/角色/幻兽/背包/任务，图标+文字，常驻在底部标签栏上方
      '.rpg-fnbar{display:flex;gap:4px;justify-content:space-around;align-items:center;padding:5px 8px;background:#fff;border-top:1px solid var(--line,#e5e5e5);position:relative;left:auto;right:auto;top:auto;bottom:auto;width:100%;transform:none;flex:0 0 auto;box-shadow:none;z-index:29}' +
      '.rpg-fnbar button{position:static!important;left:auto!important;right:auto!important;top:auto!important;bottom:auto!important;transform:none!important;flex:1 1 0;min-width:0;margin:0!important;padding:3px 1px 4px!important;border:0;border-radius:10px;background:transparent!important;color:var(--green-d,#3a7a4a)!important;font:800 10px/1.2 var(--font-sans,sans-serif)!important;text-align:center;box-shadow:none!important;cursor:pointer}' +
      '.rpg-fnbar button .fn-ic{display:block;font-size:19px;line-height:1.25;filter:none}' +
      '.rpg-fnbar button:active{background:rgba(90,158,111,.16)!important}' +
      // 右上角小地图
      '.rpg-minimap{position:absolute;right:9px;top:9px;z-index:29;width:82px;height:82px;border-radius:50%;border:2px solid rgba(255,255,255,.9);background:rgba(30,70,45,.55);box-shadow:0 3px 12px rgba(0,0,0,.3);overflow:hidden;cursor:pointer}' +
      '.rpg-minimap canvas{width:100%;height:100%;display:block}' +
      '.rpg-minimap .mm-name{position:absolute;left:0;right:0;bottom:0;text-align:center;font:800 9px/1.4 var(--font-sans,sans-serif);color:#fff;text-shadow:0 1px 3px #000;background:rgba(0,0,0,.28)}' +
      // ===== cel-shaded 卡通皮肤覆盖（方案骨架：奶油底 + 2px墨线 + 硬投影，无渐变/无模糊）=====
      // 面板框架
      '.rpg-detail{background:#fff8e7;color:#3a2a1a;border:3px solid #2b2b2b;border-radius:12px;box-shadow:5px 5px 0 rgba(0,0,0,.45);padding:6px;gap:5px;font:12px/1.4 var(--font-sans,sans-serif)}' +
      '.rpg-win2{gap:6px}' +
      '.rpg-win{background:#fffdf5;border:2px solid #2b2b2b;border-radius:8px;box-shadow:2px 2px 0 rgba(0,0,0,.3)}' +
      '.rpg-wintitle{background:#5ec8d8;border-bottom:3px solid #2b2b2b;color:#1a2b2b;font-size:12px;letter-spacing:2px;text-shadow:none;border-radius:6px 6px 0 0}' +
      '.rpg-wintitle .wt-x,.rpg-wintitle .wt-q{border:2px solid #2b2b2b;border-radius:5px;background:#fff;color:#c2185b;box-shadow:2px 2px 0 rgba(0,0,0,.3)}' +
      '.rpg-wintitle .wt-q{background:#ffd54f;color:#3a2a00}' +
      '.rpg-winbody{padding:6px;overflow:auto;scrollbar-width:thin}' +
      // 左侧列表 + 头像（角标保留功能色字，加墨线框）
      '.rpg-pettop{height:110px;gap:6px}' +
      '.rpg-petlist{background:#eef3ff;border:2px solid #2b2b2b;border-radius:7px;color:#2b2b2b;padding:4px}' +
      '.rpg-petlist .pl-item{color:#2b2b2b;font-weight:800;font-size:11px;padding:3px 4px}' +
      '.rpg-petlist .pl-item:hover{background:rgba(94,200,216,.32)}' +
      '.rpg-petlist .pl-item.on{background:#ffd54f;color:#3a2a00;border:2px solid #2b2b2b;box-shadow:2px 2px 0 rgba(0,0,0,.25)}' +
      '.rpg-petview{background:#f0e6ff;border:2px solid #2b2b2b;border-radius:7px;box-shadow:inset 0 0 0 2px rgba(255,255,255,.5)}' +
      '.rpg-petview .pv-wuxing{border:2px solid #2b2b2b;border-radius:6px;box-shadow:2px 2px 0 rgba(0,0,0,.25);text-shadow:none;line-height:16px;width:22px;height:22px}' +
      '.rpg-petview .pv-type{border:2px solid #2b2b2b;border-radius:5px;text-shadow:none}' +
      '.rpg-petview .pv-sex{border-width:3px;box-shadow:2px 2px 0 rgba(0,0,0,.3)}' +
      '.rpg-petview .pv-foot{background:#2b2b2b;color:#ffd54f}' +
      '.rpg-petview .pv-foot button{border:2px solid #fff;background:#ffd54f;color:#3a2a00;box-shadow:none}' +
      '.rpg-petview .pv-foot button.red{background:#ff8a80;color:#3a0000}' +
      '.rpg-carry{color:#3a2a1a;font-size:11px}' +
      // 数值 / 加点（固定数字 tabular-nums）
      '.rpg-sline{border-bottom:1px dashed #d9c9a0}' +
      '.rpg-sline .sl{color:#8a6a00}' +
      '.rpg-sline .sv{color:#2b2b2b;font-variant-numeric:tabular-nums}' +
      '.rpg-aline .al{color:#8a6a00}' +
      '.rpg-aline .av{color:#2b2b2b;font-variant-numeric:tabular-nums}' +
      '.rpg-aline button{border:2px solid #2b2b2b;border-radius:5px;background:#ff8a80;color:#3a0000;box-shadow:2px 2px 0 rgba(0,0,0,.25)}' +
      '.rpg-pot{color:#8a6a00}' +
      '.rpg-acts button{border:2px solid #2b2b2b;border-radius:6px;background:#ffd54f;color:#3a2a00;box-shadow:2px 2px 0 rgba(0,0,0,.25)}' +
      '.rpg-acts button:disabled{background:#ddd;color:#888;border-color:#999;box-shadow:none}' +
      '.rpg-bottom button{border:2px solid #2b2b2b;border-radius:6px;background:#ff8a80;color:#3a0000;box-shadow:2px 2px 0 rgba(0,0,0,.25)}' +
      '.rpg-exprow{color:#5a4a00}' +
      '.rpg-exprow .eb{border:2px solid #2b2b2b;background:#fff;border-radius:7px}' +
      '.rpg-exprow .eb>i{background:#7e57c2}' +
      '.rpg-exprow .ev{color:#2b2b2b}' +
      // 装备格
      '.rpg-eqslot{background:#fff;border:2px solid #2b2b2b;border-radius:10px;box-shadow:2px 2px 0 rgba(0,0,0,.25)}' +
      '.rpg-eqslot.has{border-color:#2b2b2b;box-shadow:2px 2px 0 #ffd54f}' +
      '.rpg-eqslot.empty{background:#f5f5f5;border-style:dashed;border-color:#999}' +
      '.rpg-eqslot .eq-q{color:#aaa;opacity:1}' +
      '.rpg-eqslot .eq-g{border:2px solid #2b2b2b;border-radius:7px;background:#ffd54f;color:#3a2a00;box-shadow:none}' +
      '.rpg-eqslot .eq-lab{background:#2b2b2b;color:#fff;border-radius:5px}' +
      // 资质条（保留色档，加白底提升对比 + 文字档位）
      '.rpg-qlist{background:#fffdf5;border:2px solid #2b2b2b;border-radius:7px;padding:4px 6px}' +
      '.rpg-qline .qn{color:#8a6a00;font-weight:800}' +
      '.rpg-qline .qb{border:1px solid #bbb;background:#f0f0f0;border-radius:7px}' +
      '.rpg-qline .qv{background:#fff;border-radius:4px;padding:0 3px;text-shadow:none!important}' +
      '.rpg-qline .qg{flex:0 0 14px;text-align:center;font-weight:800;font-size:10px}' +
      // 技能格
      '.rpg-skill-cell{border:2px solid #2b2b2b;border-radius:6px;background:#ffd54f;color:#3a2a00;box-shadow:2px 2px 0 rgba(0,0,0,.25)}' +
      '.rpg-skill-cell.rare{background:#e1bee7;border-color:#2b2b2b}' +
      '.rpg-skill-cell.passive{background:#c8e6c9;border-color:#2b2b2b}' +
      '.rpg-skill-cell.empty{background:#f5f5f5;border:2px dashed #ccc;box-shadow:none}' +
      '.rpg-sidebtns button{border:2px solid #2b2b2b;border-radius:5px;background:#ff8a80;color:#3a0000;box-shadow:2px 2px 0 rgba(0,0,0,.25)}' +
      '.rpg-skill-tip{background:#fff8e7;color:#3a2a1a;border:3px solid #2b2b2b;border-radius:9px;box-shadow:4px 4px 0 rgba(0,0,0,.35)}' +
      '.rpg-skill-tip .st-h b{color:#c2185b}' +
      '.rpg-skill-tip .st-tag{background:#fff;border:1px solid #2b2b2b;color:#3a2a1a}' +
      '.rpg-skill-tip .st-desc{color:#5a4a3a}' +
      // 装备浮层 / 道具浮框（统一卡通）
      '.rpg-eqpanel{background:#fff8e7;color:#3a2a1a;border:3px solid #2b2b2b;border-radius:10px;box-shadow:4px 4px 0 rgba(0,0,0,.35)}' +
      '.rpg-eqpanel h4{color:#c2185b}' +
      '.rpg-eqpanel .eq-close{border:2px solid #2b2b2b;background:#fff;color:#c2185b;border-radius:5px;box-shadow:2px 2px 0 rgba(0,0,0,.25)}' +
      '.rpg-eqpanel .eq-tab{border:2px solid #2b2b2b;background:#f0f0f0;color:#3a2a1a;border-radius:6px}' +
      '.rpg-eqpanel .eq-tab.on{background:#ffd54f;color:#3a2a00;box-shadow:2px 2px 0 rgba(0,0,0,.25)}' +
      '.rpg-eqpanel .eq-grid-cell{border:2px solid #2b2b2b;background:#f0e6ff;border-radius:7px;box-shadow:2px 2px 0 rgba(0,0,0,.2)}' +
      '.rpg-eqpanel .eq-grid-cell.fit{border-color:#2b2b2b;background:#c9c4f0;box-shadow:2px 2px 0 #ffd54f}' +
      '.rpg-eqpanel .eq-grid-cell.blank{border-style:dashed;border-color:#ccc;background:#fafafa;box-shadow:none}' +
      '.rpg-eqpanel .eqd-attr{background:#e8f5e9;color:#2e7d32;border:1px solid #2e7d32}' +
      '.rpg-eqpanel .eq-actions button,.rpg-eqpanel .eq-pager button,.rpg-eqpanel .eqb-wear,.rpg-eqpanel .forge-slot{border:2px solid #2b2b2b;background:#ffd54f;color:#3a2a00;border-radius:6px;box-shadow:2px 2px 0 rgba(0,0,0,.25)}' +
      '.rpg-eqpanel .eq-act-unwear{background:#ff8a80;color:#3a0000}' +
      '.rpg-itemtip-card{background:#fff8e7;color:#3a2a1a;border:3px solid #2b2b2b;border-radius:10px;box-shadow:4px 4px 0 rgba(0,0,0,.35)}' +
      '.rpg-itemtip .it-name{color:#c2185b}' +
      '.rpg-itemtip .it-desc{background:#fff;border:2px solid #2b2b2b;color:#3a2a1a;border-radius:6px}' +
      '.rpg-itemtip .it-acts button{border:2px solid #2b2b2b;background:#ffd54f;color:#3a2a00;border-radius:6px;box-shadow:2px 2px 0 rgba(0,0,0,.25)}' +
      // 加点预览绿（方案要求）+ 高亮
      '.rpg-preview{color:#2e7d32;background:#e8f5e9;border:1px solid #2e7d32}' +
      '.rpg-win.flash{box-shadow:0 0 0 3px #ffd54f,0 0 18px #ffd54f}' +
      // 人物面板：参考三栏角色界面（左装备 / 中展示 / 右属性）
      '.rpg-hero-detail{width:min(96%,900px)!important;max-height:calc(100% - 8px);overflow:auto;padding:0!important;gap:0!important}' +
      '.rpg-hero-shell{display:flex;flex-direction:column;min-height:0}' +
      '.rpg-hero-top{display:flex;align-items:center;gap:8px;padding:6px 8px;background:linear-gradient(180deg,#3b3b3b,#2b2b2b);border-bottom:3px solid #d4af37;color:#ffe9a8}' +
      '.rpg-hero-top .rht-title{font-size:14px;font-weight:800;letter-spacing:3px;padding:2px 10px;border:2px solid #d4af37;border-radius:6px;background:#173c40}' +
      '.rpg-hero-tabs{display:flex;gap:4px;flex:1;min-width:0}' +
      '.rpg-hero-tabs button{padding:5px 10px;font-size:11px;font-weight:800;color:#ffe9a8;border:2px solid #7a6a3a;border-radius:5px;background:#1e3a38;cursor:pointer;white-space:nowrap}' +
      '.rpg-hero-tabs button.on{background:#ffd54f;color:#3a2a00;border-color:#2b2b2b;box-shadow:2px 2px 0 rgba(0,0,0,.3)}' +
      '.rpg-hero-top .wt-x{position:static!important;margin-left:auto}' +
      '.rpg-hero-main{display:flex;gap:8px;padding:8px;flex:1;min-height:0}' +
      '.rpg-hero-equip{flex:0 0 68px;display:flex;flex-direction:column;gap:4px;align-items:center;padding:6px 4px;border:3px solid #2b2b2b;border-radius:9px;background:#eef3ff;box-shadow:2px 2px 0 rgba(0,0,0,.25);max-height:100%;overflow-y:auto;scrollbar-width:none}' +
      '.rpg-hero-equip::-webkit-scrollbar{display:none}' +
      '.rpg-hero-equip .rhe-t{font-size:10px;font-weight:800;color:#8a6a00;letter-spacing:2px;flex:0 0 auto}' +
      '.rpg-hero-equip .rpg-eqslot{width:46px;height:46px;font-size:23px;flex:0 0 46px}' +
      '.rpg-hero-equip .eq-lab{display:none}' +
      '.rpg-hero-equip .eq-g{top:-5px;left:-5px;font-size:9px}' +
      '.rpg-hero-stage{flex:0 0 40%;position:relative;min-height:330px;border:3px solid #2b2b2b;border-radius:10px;background:radial-gradient(circle at 50% 40%,#fff8dc 0%,#e8d9b5 45%,#8f9e78 100%);box-shadow:inset 0 0 0 3px rgba(255,255,255,.45),2px 2px 0 rgba(0,0,0,.25);display:flex;align-items:center;justify-content:center;overflow:hidden}' +
      '.rpg-hero-stage .rhs-glow{position:absolute;width:190px;height:190px;border-radius:50%;background:radial-gradient(circle,rgba(255,213,79,.55),rgba(255,213,79,0) 70%)}' +
      '.rpg-hero-stage .rhs-portrait{position:relative;font-size:72px;line-height:1;filter:drop-shadow(0 8px 8px rgba(0,0,0,.35))}' +
      '.rpg-hero-stage .rhs-lv{position:absolute;left:6px;top:6px;font-size:14px;font-weight:800;color:#ffe9a8;background:#2b2b2b;border:2px solid #d4af37;border-radius:6px;padding:2px 7px}' +
      '.rpg-hero-stage .rhs-tag{position:absolute;right:6px;top:6px;font-size:10px;font-weight:800;color:#3a2a00;background:#ffd54f;border:2px solid #2b2b2b;border-radius:6px;padding:2px 6px}' +
      '.rpg-hero-stage .rhs-name{position:absolute;left:0;right:0;bottom:44px;text-align:center;font-size:12px;font-weight:800;color:#fff;text-shadow:0 2px 4px #000}' +
      '.rpg-hero-stage .rhs-emblems{position:absolute;left:0;right:0;bottom:6px;display:flex;justify-content:center;gap:7px}' +
      '.rpg-hero-stage .rhs-emblems i{width:30px;height:30px;line-height:26px;text-align:center;font-style:normal;font-size:17px;border:2px solid #2b2b2b;border-radius:50%;background:#ffd54f;box-shadow:2px 2px 0 rgba(0,0,0,.25)}' +
      '.rpg-hero-info{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}' +
      '.rpg-hero-score{border:3px solid #2b2b2b;border-radius:8px;background:linear-gradient(180deg,#fff3cf,#ffe08a);padding:6px 8px;box-shadow:2px 2px 0 rgba(0,0,0,.25)}' +
      '.rpg-hero-score .sc-vip{display:inline-block;font-size:10px;font-weight:800;color:#fff;background:#b71c1c;border:2px solid #2b2b2b;border-radius:5px;padding:0 6px;margin-right:5px}' +
      '.rpg-hero-score .sc-lv{font-size:15px;font-weight:800;color:#3a2a00}' +
      '.rpg-hero-score .sc-sum{font-size:11px;color:#6a4a00;margin-top:3px}' +
      '.rpg-hero-statlist{border:2px solid #2b2b2b;border-radius:7px;background:#fffdf5;padding:5px 7px;max-height:220px;overflow:auto}' +
      '.rpg-hero-statlist .rhs-line{display:flex;align-items:center;justify-content:space-between;gap:5px;min-height:18px;font-size:11px;border-bottom:1px dashed #d9c9a0}' +
      '.rpg-hero-statlist .rhs-line .n{color:#8a6a00;font-weight:800;white-space:nowrap}' +
      '.rpg-hero-statlist .rhs-line .v{flex:1;min-width:0;text-align:right;color:#2e7d32;font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.rpg-hero-alloc{border:2px solid #2b2b2b;border-radius:7px;background:#eef3ff;padding:5px 7px}' +
      '.rpg-hero-alloc .rha-t{font-size:11px;font-weight:800;color:#8a6a00;border-bottom:1px dashed #c9c9c9;padding-bottom:3px;margin-bottom:3px}' +
      '.rpg-hero-alloc .rpg-aline{height:19px}' +
      '.rpg-hero-bagbox{border:2px solid #2b2b2b;border-radius:7px;background:#fffdf5;padding:5px 7px;max-height:270px;overflow:auto;flex:1}' +
      '.rpg-hero-bottom{display:flex;gap:7px;padding:0 8px 8px}' +
      '.rpg-hero-bottom button{flex:1;padding:8px 3px;font-size:12px;font-weight:800;color:#3a2a00;background:linear-gradient(180deg,#ffe9a8,#d4af37);border:2px solid #2b2b2b;border-radius:7px;box-shadow:2px 2px 0 rgba(0,0,0,.25);cursor:pointer;white-space:nowrap}' +
      '.rpg-hero-bottom button.alt{background:linear-gradient(180deg,#ffab91,#e53935);color:#fff}' +
      '.rpg-hero-bottom button:disabled{background:#ddd;color:#888;border-color:#999;box-shadow:none;cursor:default}' +
      '@media (max-width:600px){' +
        '.rpg-hero-detail{width:min(96%,430px)!important}' +
        '.rpg-hero-shell{min-height:auto}' +
        '.rpg-hero-top{gap:4px;padding:5px}' +
        '.rpg-hero-top .rht-title{display:none}' +
        '.rpg-hero-tabs button{padding:4px 6px;font-size:10px}' +
        '.rpg-hero-main{flex:none;min-height:auto;flex-direction:column;padding:6px;gap:6px}' +
        '.rpg-hero-equip{flex:none;display:grid;grid-template-columns:repeat(8,1fr);gap:3px;padding:5px 3px;max-height:none;overflow:visible}' +
        '.rpg-hero-equip .rhe-t{grid-column:1/-1;text-align:center}' +
        '.rpg-hero-equip .rpg-eqslot{width:100%;height:42px;flex:none;font-size:19px}' +
        '.rpg-hero-stage{flex:none;min-height:170px;height:170px}' +
        '.rpg-hero-stage .rhs-portrait{font-size:88px}' +
        '.rpg-hero-stage .rhs-glow{width:140px;height:140px}' +
        '.rpg-hero-info{flex:none;min-height:auto;max-height:none}' +
        '.rpg-hero-statlist,.rpg-hero-bagbox{max-height:none;overflow:visible}' +
      '}' +
      '.rgg-tip{font-size:10px;color:#6a5a3a;margin:4px 0 0;line-height:1.5}' +
      '.rpg-hero-bagrow{display:flex;align-items:center;gap:6px;padding:4px;margin-bottom:4px;border:2px solid #2b2b2b;border-radius:6px;background:#fffdf5;font-size:10px}' +
      '.rpg-hero-bagrow .hrb-ic{font-size:19px;line-height:1}' +
      '.rpg-hero-bagrow .hrb-n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.rpg-hero-bagrow button{padding:3px 7px;font-size:10px;font-weight:800;border:2px solid #2b2b2b;border-radius:5px;background:#ffd54f;color:#3a2a00;box-shadow:2px 2px 0 rgba(0,0,0,.25);cursor:pointer;white-space:nowrap}' +
      '.rgg-empty{font-size:11px;color:#6a5a3a;background:#fff;border:2px dashed #c9c9c9;border-radius:6px;padding:7px;line-height:1.6;text-align:center}' +
      // 师门面板：遮罩居中卡片，任务列表可滚动
      '.rpg-sect{position:absolute;inset:0;z-index:62;display:flex;align-items:center;justify-content:center;pointer-events:none}' +
      '.rpg-sect.hidden{display:none}' +
      '.rpg-sect-cardbox{position:relative;pointer-events:auto;width:min(94%,520px);max-height:88%;overflow:auto;background:#fffdf5;color:#3a2a1a;border:3px solid #2b2b2b;border-radius:12px;box-shadow:4px 4px 0 rgba(0,0,0,.35);padding:12px;font:12px/1.5 var(--font-sans,sans-serif)}' +
      '.rpg-sect .rpg-px{position:absolute;right:6px;top:5px;width:24px;height:24px;line-height:20px;text-align:center;border:2px solid #2b2b2b;border-radius:5px;background:#ff8a80;color:#3a0000;font-weight:800;cursor:pointer;padding:0}' +
      '.rpg-sect h3{margin:0 0 7px;font-size:16px;color:#3a2a00;padding-right:26px}' +
      '.rpg-sect-card{display:flex;align-items:center;gap:8px;padding:8px;margin-bottom:7px;border:2px solid #2b2b2b;border-radius:9px;background:#fff;border-left:6px solid var(--sc)}' +
      '.rpg-sect-card .rpg-sect-ic{font-size:28px;width:38px;text-align:center}' +
      '.rpg-sect-card .rpg-sect-info{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}' +
      '.rpg-sect-card .rpg-sect-info b{font-size:14px;color:#3a2a00}' +
      '.rpg-sect-card button{padding:6px 12px;border:2px solid #2b2b2b;border-radius:6px;background:#ffd54f;color:#3a2a00;font-weight:800;cursor:pointer;box-shadow:2px 2px 0 rgba(0,0,0,.25)}' +
      '.rpg-sect-head{display:flex;justify-content:space-between;gap:6px;padding:6px 8px;border:2px solid #2b2b2b;border-radius:7px;background:#eef3ff;margin-bottom:6px;font-size:12px}' +
      '.rpg-sect-acts{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:5px}' +
      '.rpg-sect-acts button{flex:1;min-width:72px;padding:6px 4px;border:2px solid #2b2b2b;border-radius:6px;background:#ffd54f;color:#3a2a00;font-weight:800;cursor:pointer;box-shadow:2px 2px 0 rgba(0,0,0,.22)}' +
      '.rpg-sect-acts button:disabled{background:#e0e0e0;color:#999;cursor:default;box-shadow:none}' +
      '.rpg-sect-list{max-height:340px;overflow:auto;border:2px solid #2b2b2b;border-radius:8px;background:#fff}' +
      '.rpg-sect-task{display:flex;align-items:center;gap:7px;padding:5px 7px;border-bottom:1px dashed #d9c9a0;font-size:11px}' +
      '.rpg-sect-task.done{opacity:.55}' +
      '.rpg-sect-ti{font-size:19px;width:24px;text-align:center;flex:0 0 24px}' +
      '.rpg-sect-tn{flex:1;min-width:0;display:flex;flex-direction:column}' +
      '.rpg-sect-tn small{color:#6a5a3a;font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.rpg-sect-bar{display:block;height:5px;border-radius:3px;background:#e0e0e0;overflow:hidden;margin-top:2px}' +
      '.rpg-sect-bar u{display:block;height:100%;background:linear-gradient(90deg,#81c784,#43a047)}' +
      '.rpg-sect-task>button{padding:4px 9px;border:2px solid #2b2b2b;border-radius:5px;background:#ffd54f;color:#3a2a00;font-weight:800;cursor:pointer;white-space:nowrap}' +
      '.rpg-sect-done{font-size:10px;color:#2e7d32;font-weight:800;white-space:nowrap}' +
      '.rpg-sect-pg{font-size:10px;color:#6a5a3a;white-space:nowrap}' +
      '@media (max-width:600px){.rpg-sect-cardbox{width:96%;max-height:90%;padding:9px}.rpg-sect-list{max-height:46vh}}';
    var s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
  }
  function buildUI() {
    injectCSS();
    var host = uiBridge().root();
    // 关闭按钮事件委托：所有 .rpg-px 点一下就关掉所在面板
    host.addEventListener('click', function (e) {
      var t = e.target;
      if (t && t.classList && t.classList.contains('rpg-px')) {
        var box = t.closest('.rpg-panel,.rpg-shop,.rpg-store,.rpg-bag,.rpg-breed,.rpg-dungeon,.rpg-codex,.rpg-social,.rpg-sect');
        if (box) {
          box.classList.add('hidden');
          if (box.id === 'rpgCodex') closeCodex();   // 图鉴弹窗连同遮罩一起关
          if (box.id === 'rpgSocial') closeSocial(); // 好友弹窗连同遮罩一起关
          if (box.id === 'rpgSect') closeSect();     // 师门弹窗连同遮罩一起关
        }
      }
    });
    // ESC 关闭图鉴弹窗（桌面端多一条退路）
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeCodex(); closeSocial(); closeHero(); closeSect(); }
    });

    var entry = document.createElement('button');
    entry.className = 'rpg-btn rpg-entry'; entry.id = 'rpgEntry'; entry.textContent = '🐾 幻兽';
    entry.onclick = function () {
      var pet = G.pets.find(function (p) { return p.active; }) || G.pets[0];
      if (!pet) { toast('还没有幻兽，先去副本打怪捕捉'); return; }
      openDetail(pet.uid);
    };
    host.appendChild(entry);

    var panel = document.createElement('div');
    panel.className = 'rpg-panel hidden'; panel.id = 'rpgPanel'; host.appendChild(panel);

    var shopEntry = document.createElement('button');
    shopEntry.className = 'rpg-btn rpg-shop-entry'; shopEntry.id = 'rpgShopEntry'; shopEntry.textContent = '🛒 商店';
    shopEntry.onclick = function () { togglePanel('rpgShop', renderShop); };
    host.appendChild(shopEntry);

    var shop = document.createElement('div');
    shop.className = 'rpg-shop hidden'; shop.id = 'rpgShop'; host.appendChild(shop);

    // 三类功能店面（武器/服装/饰品 + 打造台 + 专精）
    var storeEntry = document.createElement('button');
    storeEntry.className = 'rpg-btn rpg-shop-entry'; storeEntry.id = 'rpgStoreEntry'; storeEntry.textContent = '🏪 店面';
    storeEntry.onclick = function () { togglePanel('rpgStore', renderStore); };
    host.appendChild(storeEntry);
    var store = document.createElement('div');
    store.className = 'rpg-store hidden'; store.id = 'rpgStore'; host.appendChild(store);

    var bagEntry = document.createElement('button');
    bagEntry.className = 'rpg-btn rpg-bag-entry'; bagEntry.id = 'rpgBagEntry'; bagEntry.textContent = '🎒 背包';
    bagEntry.onclick = function () { togglePanel('rpgBag', renderBag); };
    host.appendChild(bagEntry);

    var bag = document.createElement('div');
    bag.className = 'rpg-bag hidden'; bag.id = 'rpgBag'; host.appendChild(bag);

    var heroEntry = document.createElement('button');
    heroEntry.className = 'rpg-btn rpg-hero-entry'; heroEntry.id = 'rpgHeroEntry'; heroEntry.textContent = '🧍 人物';
    heroEntry.onclick = openHero;
    host.appendChild(heroEntry);
    // 人物属性面板：遮罩 + 居中卡片，排版与幻兽属性面板一致
    var heroMask = document.createElement('div');
    heroMask.className = 'rpg-detail-mask hidden'; heroMask.id = 'rpgHeroMask';
    heroMask.onclick = closeHero; host.appendChild(heroMask);
    var heroPanel = document.createElement('div');
    heroPanel.className = 'rpg-detail rpg-hero-detail hidden'; heroPanel.id = 'rpgHero'; host.appendChild(heroPanel);

    // 繁殖浮层（同种同星一公一母交配产蛋 + 真实时间孵化）
    var breed = document.createElement('div');
    breed.className = 'rpg-breed hidden'; breed.id = 'rpgBreed'; host.appendChild(breed);

    // 副本浮层（三大区域主城 + 独立副本地图）
    var dungeon = document.createElement('div');
    dungeon.className = 'rpg-dungeon hidden'; dungeon.id = 'rpgDungeon'; host.appendChild(dungeon);

    // 图鉴弹窗（遮罩 + 居中卡片，不切走主场景，点遮罩/×/ESC 都能关）
    var codexMask = document.createElement('div');
    codexMask.className = 'rpg-codex-mask hidden'; codexMask.id = 'rpgCodexMask';
    codexMask.onclick = closeCodex; host.appendChild(codexMask);
    var codex = document.createElement('div');
    codex.className = 'rpg-codex hidden'; codex.id = 'rpgCodex'; host.appendChild(codex);

    // 好友弹窗（遮罩 + 居中卡片，不切走主场景）
    var socialMask = document.createElement('div');
    socialMask.className = 'rpg-codex-mask hidden'; socialMask.id = 'rpgSocialMask';
    socialMask.onclick = closeSocial; host.appendChild(socialMask);
    var social = document.createElement('div');
    social.className = 'rpg-social hidden'; social.id = 'rpgSocial'; host.appendChild(social);

    // 师门弹窗：RPC 对话打开；底部「任务」按钮是快捷入口，打开的仍是同一面板
    var sectMask = document.createElement('div');
    sectMask.className = 'rpg-codex-mask hidden'; sectMask.id = 'rpgSectMask';
    sectMask.onclick = closeSect; host.appendChild(sectMask);
    var sectBox = document.createElement('div');
    sectBox.className = 'rpg-sect hidden'; sectBox.id = 'rpgSect';
    sectBox.innerHTML = '<div class="rpg-sect-cardbox"></div>'; host.appendChild(sectBox);

    // 幻兽二级菜单：幻兽 / 图鉴 / 繁殖
    var petMenu = document.createElement('div');
    petMenu.className = 'rpg-petmenu hidden'; petMenu.id = 'rpgPetMenu';
    petMenu.innerHTML =
      '<button data-pm="pet">🐾 幻兽</button>' +
      '<button data-pm="codex">📚 图鉴</button>' +
      '<button data-pm="breed">💕 繁殖</button>';
    host.appendChild(petMenu);

    // 幻兽独立属性面板（遮罩 + 卡片）
    var mask = document.createElement('div');
    mask.className = 'rpg-detail-mask hidden'; mask.id = 'rpgDetailMask';
    mask.onclick = closeDetail; host.appendChild(mask);
    var detail = document.createElement('div');
    detail.className = 'rpg-detail hidden'; detail.id = 'rpgDetail'; host.appendChild(detail);

    // 幻兽装备背包浮层（点装备格打开，独立于幻兽详情面板，不随 renderDetail 重建）
    var eqPanel = document.createElement('div');
    eqPanel.className = 'rpg-eqpanel hidden'; eqPanel.id = 'rpgEqPanel'; host.appendChild(eqPanel);

    // 装备打造浮层（背包入口打开，独立于幻兽详情面板）
    var forge = document.createElement('div');
    forge.className = 'rpg-eqpanel hidden'; forge.id = 'rpgForgePanel'; host.appendChild(forge);

    // 道具详情浮框（点背包道具弹出，独立遮罩，不被 toast 顶掉）
    var itemTip = document.createElement('div');
    itemTip.className = 'rpg-itemtip hidden'; itemTip.id = 'rpgItemTip';
    itemTip.innerHTML = '<div class="rpg-itemtip-mask"></div>' +
      '<div class="rpg-itemtip-card"><button class="eq-close" id="rpgItemTipClose">×</button>' +
      '<div class="rpg-itemtip-body" id="rpgItemTipBody"></div></div>';
    host.appendChild(itemTip);

    var cap = document.createElement('button');
    cap.className = 'rpg-btn rpg-capture'; cap.id = 'rpgCapture'; cap.textContent = '🕸 捕捉幻兽';
    cap.onclick = doCapture; host.appendChild(cap);

    // 场景传送按钮：靠近主城传送门时显示，点击进入对应副本
    var portalBtn = document.createElement('button');
    portalBtn.className = 'rpg-btn rpg-portal'; portalBtn.id = 'rpgPortal'; portalBtn.style.display = 'none';
    portalBtn.textContent = '🌀 进入副本'; host.appendChild(portalBtn);
    portalBtn.onclick = function () { if (nearPortalId) enterDungeon(nearPortalId); };

    // 靠近城中 NPC 时显示对话按钮：不同 NPC 打开不同店面/师门，底部不再有商店入口
    var storeBtn = document.createElement('button');
    storeBtn.className = 'rpg-btn rpg-portal'; storeBtn.id = 'rpgStoreNpcBtn';
    storeBtn.style.display = 'none'; storeBtn.textContent = '💬 与 NPC 对话'; host.appendChild(storeBtn);
    storeBtn.onclick = function () {
      if (!nearStoreNpc) return;
      toast('💬 ' + nearStoreNpc.npc + '：' + (nearStoreNpc.kind === 'sect'
        ? '想拜师？入我门下，每日二十桩课业。'
        : '来看看货吧，都是自家经营的。'));
      if (nearStoreNpc.kind === 'shop') togglePanel('rpgShop', renderShop);
      else if (nearStoreNpc.kind === 'sect') openSect();
      else { storeTab = nearStoreNpc.tab; togglePanel('rpgStore', renderStore); }
    };

    // 副本内常驻退出按钮：进副本即显示，点一下回主城（不依赖打开副本面板）
    var exitBtn = document.createElement('button');
    exitBtn.className = 'rpg-btn rpg-exit-dungeon'; exitBtn.id = 'rpgExitDungeon';
    exitBtn.style.display = 'none'; exitBtn.textContent = '🏠 退出副本'; host.appendChild(exitBtn);
    exitBtn.onclick = function () { exitDungeon(); };

    var toastEl = document.createElement('div');
    toastEl.className = 'rpg-toast'; toastEl.id = 'rpgToast'; host.appendChild(toastEl);

    var game = document.createElement('div');
    game.className = 'rpg-capgame hidden'; game.id = 'rpgCapGame';
    game.innerHTML =
      '<div class="rpg-cap-h"><b id="rpgCapTitle">捕捉幻兽</b><span class="rpg-cap-score" id="rpgCapScore"></span></div>' +
      '<div style="font-size:11px;color:var(--muted-foreground,#888)">光标进入绿色范围时点击，点早/点晚都算失误</div>' +
      '<div class="rpg-cap-track" id="rpgCapTrack"><div class="rpg-cap-zone" id="rpgCapZone"></div><div class="rpg-cap-cursor" id="rpgCapCursor"></div></div>' +
      '<div class="rpg-cap-cells" id="rpgCapCells"></div>' +
      '<button class="rpg-cap-hit" id="rpgCapHit">点击捕捉</button>' +
      '<div class="rpg-cap-tip">星级越高：光标越快 · 范围越窄 · 需命中越多</div>';
    host.appendChild(game);
    // pointerdown：按下即判定，避免 click 在移动端/触摸下的事件排队延迟导致光标已跑过判定区
    $('rpgCapTrack').addEventListener('pointerdown', hitCapture);
    $('rpgCapHit').addEventListener('pointerdown', hitCapture);

    fxLayer = document.createElement('div');
    fxLayer.style.cssText = 'position:absolute;inset:0;z-index:34;pointer-events:none';
    host.appendChild(fxLayer);
    integrateButtons();
  }
  // 打开主游戏的旧 section（图鉴/养虫/集市/好友），并显示"返回场景"按钮。
  // 这些内容是主游戏的渲染逻辑，直接复用 switchTab，不重写，降低风险。
  function openLegacy(tab) {
    closeAllPanels();
    if (typeof window.switchTab === 'function') window.switchTab(tab);
    var back = $('rpgLegacyBack');
    if (!back) {
      back = document.createElement('button');
      back.id = 'rpgLegacyBack'; back.className = 'rpg-btn';
      // 关键修复：switchTab 会隐藏 #scene 所在的 section，按钮放在 #scene 里会一起被隐藏 → 无法返回。
      // 改挂到 body 并用 fixed 定位，确保任何 section 下都看得见、点得到。
      back.style.cssText = 'position:fixed;left:14px;top:14px;z-index:9999;background:#37474f;color:#fff;font-size:13px;padding:8px 12px;border:0;border-radius:8px;box-shadow:0 2px 10px rgba(0,0,0,.3);cursor:pointer';
      back.textContent = '‹ 返回游戏';
      back.onclick = function () {
        if (typeof window.switchTab === 'function') window.switchTab('collect');
        back.style.display = 'none';
      };
      document.body.appendChild(back);
    }
    back.style.display = 'block';
  }
  // 底部功能栏：商城/角色/幻兽/背包/任务/副本/好友。
  // 商城=货郎的杂货铺/神秘商店，任务=师门任务；三类装备店仍只由城中对应 NPC 对话打开。
  // 图鉴/繁殖收进幻兽二级菜单。
  function integrateButtons() {
    var host = uiBridge().root(); if (!host) return;
    // 恢复上一版被收起的区域跳转与缩放
    var an = host.querySelector('.areaNav'); if (an) an.style.display = '';
    var zb = host.querySelector('.zoomBox'); if (zb) zb.style.display = '';
    // 场景里的入口按钮不再重复出现（功能改由底部功能栏承载）
    ['rpgHeroEntry', 'rpgEntry', 'rpgBagEntry', 'rpgShopEntry', 'rpgStoreEntry'].forEach(function (id) {
      var el = $(id); if (el) el.style.display = 'none';
    });
    var tabs = uiBridge().tabs();
    if (tabs) tabs.style.display = 'none';
    var bar = document.createElement('div');
    bar.className = 'rpg-fnbar'; bar.id = 'rpgFnBar';
    bar.innerHTML =
      '<button data-fn="shop"><span class="fn-ic">🛒</span>商城</button>' +
      '<button data-fn="hero"><span class="fn-ic">🧍</span>角色</button>' +
      '<button data-fn="pet"><span class="fn-ic">🐾</span>幻兽</button>' +
      '<button data-fn="bag"><span class="fn-ic">🎒</span>背包</button>' +
      '<button data-fn="task"><span class="fn-ic">📜</span>任务</button>' +
      '<button data-fn="dungeon"><span class="fn-ic">🗺️</span>副本</button>' +
      '<button data-fn="social"><span class="fn-ic">🤝</span>好友</button>';
    if (tabs && tabs.parentNode) tabs.parentNode.insertBefore(bar, tabs);
    else host.appendChild(bar);
    bar.querySelectorAll('[data-fn]').forEach(function (b) {
      b.onclick = function () {
        var fn = b.getAttribute('data-fn');
        var pm = $('rpgPetMenu');
        if (fn === 'pet') {
          // 幻兽：弹出二级菜单（幻兽/图鉴/繁殖），再点一次收起
          if (pm) pm.classList.toggle('hidden');
          return;
        }
        if (pm) pm.classList.add('hidden');
        if (fn === 'shop') { var e1 = $('rpgShopEntry'); if (e1) e1.click(); }
        else if (fn === 'hero') { var e2 = $('rpgHeroEntry'); if (e2) e2.click(); }
        else if (fn === 'bag') { var e4 = $('rpgBagEntry'); if (e4) e4.click(); }
        else if (fn === 'task') { openSect(); }
        else if (fn === 'dungeon') { togglePanel('rpgDungeon', renderDungeon); }
        else if (fn === 'social') { openSocial(); }
      };
    });
    // 二级菜单三个入口
    var pm = $('rpgPetMenu');
    if (pm) pm.querySelectorAll('[data-pm]').forEach(function (b) {
      b.onclick = function () {
        var k = b.getAttribute('data-pm');
        pm.classList.add('hidden');
        if (k === 'pet') {
          // 幻兽列表面板（点个体再开独立属性卡）
          togglePanel('rpgPanel', renderPanel);
        } else if (k === 'codex') {
          openCodex();
        } else if (k === 'breed') {
          togglePanel('rpgBreed', renderBreed);
        }
      };
    });
    buildMiniMap(host);
  }
  // 右上角小地图：玩家点实时跟随，标出区域/幻兽/野怪
  function buildMiniMap(host) {
    var mm = document.createElement('div');
    mm.className = 'rpg-minimap'; mm.id = 'rpgMinimap';
    mm.innerHTML = '<canvas id="rpgMmCanvas" width="164" height="164"></canvas><div class="mm-name" id="rpgMmName">村子</div>';
    host.appendChild(mm);
    mm.onclick = function () {
      var names = [];
      Object.keys(AREAS).forEach(function (k) { names.push(AREAS[k].name); });
      toast('当前位置：' + ($('rpgMmName') ? $('rpgMmName').textContent : '?') + '（区域：' + names.join('/') + '）');
    };
    miniMapTimer = setInterval(drawMiniMap, 180);
  }
  var miniMapTimer = null;
  function drawMiniMap() {
    var gs = sceneApi();
    var cv = $('rpgMmCanvas'); if (!cv || !gs || !gs.actor) return;
    var ctx = cv.getContext('2d');
    var W = cv.width, H = cv.height;
    var p = gs.actor.getPlayer ? gs.actor.getPlayer() : { x: 0, z: 0 };
    var sz = (gs.view && gs.view.worldSize) || {};
    var wx = sz.w || 88 * 16, wz = sz.h || 60 * 16;
    var showR = 200;  // 玩家周围显示半径（世界单位）
    function toXY(x, z) {
      return [W / 2 + (x - p.x) / showR * (W / 2 - 8), H / 2 + (z - p.z) / showR * (H / 2 - 8)];
    }
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(70,120,80,.55)'; ctx.fillRect(0, 0, W, H);
    // 网格
    ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1;
    for (var gx = 0; gx <= W; gx += W / 6) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
    for (var gy = 0; gy <= H; gy += H / 6) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
    // 区域标记
    Object.keys(AREAS).forEach(function (k) {
      var a = AREAS[k], xy = toXY(a.x, a.y);
      if (xy[0] < -10 || xy[0] > W + 10 || xy[1] < -10 || xy[1] > H + 10) return;
      ctx.fillStyle = '#ffd54f'; ctx.beginPath(); ctx.arc(xy[0], xy[1], 4, 0, 6.28); ctx.fill();
    });
    // 野怪
    bosses.forEach(function (b) {
      if (b.dead) return;
      var xy = toXY(b.x, b.z);
      if (xy[0] < 0 || xy[0] > W || xy[1] < 0 || xy[1] > H) return;
      ctx.fillStyle = '#ef5350'; ctx.beginPath(); ctx.arc(xy[0], xy[1], 3, 0, 6.28); ctx.fill();
    });
    // 幻兽
    pets3d.forEach(function (q) {
      var g = q.vis.group.position, xy = toXY(g.x, g.z);
      if (xy[0] < 0 || xy[0] > W || xy[1] < 0 || xy[1] > H) return;
      ctx.fillStyle = '#64b5f6'; ctx.beginPath(); ctx.arc(xy[0], xy[1], 3, 0, 6.28); ctx.fill();
    });
    // 玩家（中心）
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(W / 2, H / 2, 5, 0, 6.28); ctx.fill();
    ctx.fillStyle = '#e53935'; ctx.beginPath(); ctx.arc(W / 2, H / 2, 3, 0, 6.28); ctx.fill();
    // 当前区域名
    var best = null, bd = 1e12;
    Object.keys(AREAS).forEach(function (k) {
      var a = AREAS[k], d = (a.x - p.x) * (a.x - p.x) + (a.y - p.z) * (a.y - p.z);
      if (d < bd) { bd = d; best = a.name; }
    });
    var nm = $('rpgMmName');
    // 副本内保持副本名，不被主世界区域名覆盖
    if (nm && best && !currentDungeon) nm.textContent = best;
  }
  function renderPanel() {
    var p = $('rpgPanel'); if (!p) return;
    settlePendingExp();   // 显示前兜底结算：运行期只要经验溢出就立刻升级，不再只靠启动时那一次
    var head = '<button class="rpg-px" title="关闭">×</button>' +
      '<h3>🐾 幻兽栏 <span class="rpg-mini">捕捉网 ' + G.items.net + ' · 技能书 ' + G.items.book + ' · 必捕符 ' + (G.items[PERFECT_ITEM] || 0) + '</span></h3>' +
      '<div><span class="rpg-sublink" data-open-codex="1">📚 图鉴</span><span class="rpg-sublink" data-legacy="raise">🥚 养虫</span></div>' +
      '<div class="rpg-mini" style="font-size:10px;color:#888;margin:2px 0 4px">排列：出战 → 星级高 → 等级高 → 先获得 · ♂公 ♀母</div>';
    var team = teamPets();
    // 全项目统一排列：出战优先 → 星级高 → 等级高 → 先获得的靠前
    var ordered = sortPets(G.pets);
    var list = ordered.map(function (x) {
      var inTeam = team.indexOf(x) >= 0;
      var elem = elemOf(findSpecies(x.sid).shape);
      var st = petStat(x);
      var hp = petHp(x);
      var pct = Math.max(0, Math.min(100, Math.round(hp.hp / hp.max * 100)));
      var isMax = (x.level || 1) >= MAX_LEVEL;
      var need = expNeed(x.level || 1), cur = x.exp || 0;
      var expPct = isMax ? 100 : Math.max(0, Math.min(100, Math.round(cur / need * 100)));
      var skills = (x.skills || []).map(function (id) {
        var sk = skillById(id);
        return '<span class="rpg-skill">' + sk.name + (sk.elem ? '·' + ELEM_NAME[sk.elem] : '') + '</span>';
      }).join('');
      var avatarSp = findSpecies(x.sid);
      var sexCls = x.sex === 'F' ? 'f' : 'm', sexSym = x.sex === 'F' ? '♀' : '♂';
      return '<div class="rpg-pet ' + (inTeam ? 'active' : '') + '">' +
        '<div class="rpg-pet-avatar" title="' + (x.sex === 'F' ? '母' : '公') + '">' + (avatarSp && avatarSp.emoji ? avatarSp.emoji : '🐛') +
          '<span class="rpg-sex-pin ' + sexCls + '">' + sexSym + '</span></div>' +
        '<div class="rpg-pet-main">' +
        '<div>' + sexBadge(x.sex) + '<b class="rpg-name" data-detail="' + x.uid + '">' + esc(x.name) + '</b> ' +
        '<span class="rpg-mini">Lv.' + (x.level || 1) + '</span> <span class="rpg-stars">' + starGlyph(x.star, 16) + '</span> ' +
        '<span class="rpg-mini">' + (inTeam ? '出战' : '待命') + ' · ' + ELEM_NAME[elem] + ' · ' + skills.length + '/' + st.slot + '格</span></div>' +
        '<div class="rpg-mini">❤ ' + hp.hp + '/' + hp.max + '　⚔ ' + st.atk + '　🛡 ' + st.def + '</div>' +
        '<div class="rpg-mini">' + (isMax ? '等级已满 ' + MAX_LEVEL : 'EXP ' + cur + '/' + need) + ' · 成长 ' + st.growth.toFixed(2) + '</div>' +
        '<div>' + skills + '</div>' +
        '<button class="rpg-act ' + (inTeam ? 'red' : '') + '" data-act="' + x.uid + '">' + (inTeam ? '下阵' : '上阵') + '</button> ' +
        '<button class="rpg-act detail" data-detail="' + x.uid + '">属性</button> ' +
        '<button class="rpg-act book" data-book="' + x.uid + '">打书 (-1)</button>' +
        '</div></div>';
    }).join('');
    p.innerHTML = head + list + '<div class="rpg-mini">击败 ' + G.bossKills + ' · 捕获 ' + G.captures + ' · 战败 ' + G.defeats + ' · 出战 ' + team.length + '/' + TEAM_SIZE + '</div>';
    p.querySelectorAll('[data-act]').forEach(function (b) {
      b.onclick = function () { toggleTeam(+b.getAttribute('data-act')); };
    });
    p.querySelectorAll('[data-detail]').forEach(function (b) {
      b.onclick = function () { openDetail(+b.getAttribute('data-detail')); };
    });
    p.querySelectorAll('[data-book]').forEach(function (b) {
      b.onclick = function () { doBook(+b.getAttribute('data-book')); };
    });
    p.querySelectorAll('[data-legacy]').forEach(function (b) {
      b.onclick = function () { openLegacy(b.getAttribute('data-legacy')); };
    });
    // 图鉴一律走弹窗，不再 switchTab 切到主游戏整页（那个页面关不回来）
    p.querySelectorAll('[data-open-codex]').forEach(function (b) {
      b.onclick = function () { openCodex(); };
    });
    var entry = $('rpgEntry'); if (entry) entry.textContent = '🐾 幻兽';
  }

  /* ---------------- 繁殖面板 ---------------- */
  var breedSel = { M: null, F: null };   // 当前选中的公/母 uid
  function renderBreed() {
    var box = $('rpgBreed'); if (!box) return;
    var now = Date.now();
    var html = '<button class="rpg-px" title="关闭">×</button>' +
      '<h3>💕 幻兽繁殖</h3>' +
      '<div class="rpg-mini" style="font-size:11px;color:#888;margin-bottom:6px">同种同星·一公一母 · 亲本冷却 ' + Math.round(BREED.cooldownMs / 60000) + ' 分钟 · 一胎 ' + BREED.minEggs + '~' + BREED.maxEggs + ' 枚</div>';

    // —— 选亲本 ——
    var bySex = { M: [], F: [] };
    G.pets.forEach(function (p) { if (p.sex === 'M' || p.sex === 'F') bySex[p.sex].push(p); });
    function pickList(sex) {
      if (!bySex[sex].length) return '<span class="rpg-mini">无</span>';
      return bySex[sex].map(function (p) {
        var cd = now - (p.breedAt || 0) < BREED.cooldownMs;
        var on = breedSel[sex] === p.uid;
        return '<span class="pick' + (on ? ' on' : '') + (cd ? ' dis' : '') + '" data-sex="' + sex + '" data-uid="' + p.uid + '">' +
          (sex === 'M' ? '♂' : '♀') + esc(p.name) + ' Lv' + (p.level || 1) + starGlyph(p.star, 10) + (cd ? ' 冷却' : '') + '</span>';
      }).join('');
    }
    html += '<div class="sec"><div class="sec-t">① 选亲本（♂公 / ♀母）</div>' +
      '<div style="font-size:11px">公：' + pickList('M') + '</div>' +
      '<div style="font-size:11px;margin-top:3px">母：' + pickList('F') + '</div>' +
      '<button class="btn-breed" id="doBreedBtn" disabled>交配产蛋</button></div>';

    // —— 蛋孵化 ——
    html += '<div class="sec"><div class="sec-t">② 幻兽蛋（真实时间孵化，离线也走）</div>';
    if (!G.eggs.length) {
      html += '<div class="rpg-mini" style="font-size:11px;color:#888">暂无幻兽蛋，交配后获得</div>';
    } else {
      G.eggs.forEach(function (e) {
        var sp = findSpecies(e.sid), ready = now >= e.hatchAt;
        html += '<div class="egg-row"><span class="ico">🥚</span>' +
          '<span class="info"><b>' + esc(sp.name) + '</b> ' + starGlyph(e.star, 10) + ' ' + (e.sex === 'M' ? '♂' : '♀') +
          '<br><span style="color:' + (ready ? '#2e7d32' : '#888') + '">' + eggTimerText(e) + '</span></span>' +
          '<button data-hatch="' + e.uid + '"' + (ready ? '' : ' disabled') + '>' + (ready ? '孵化' : '等待') + '</button></div>';
      });
    }
    html += '</div>';
    box.innerHTML = html;

    // 绑定亲本选择
    box.querySelectorAll('[data-sex]').forEach(function (el) {
      el.onclick = function () {
        if (el.classList.contains('dis')) { toast('该幻兽还在交配冷却中'); return; }
        var s = el.getAttribute('data-sex'), u = +el.getAttribute('data-uid');
        breedSel[s] = (breedSel[s] === u) ? null : u;
        renderBreed();
      };
    });
    // 校验并启用交配按钮
    var ma = breedSel.M && petByUid(breedSel.M), fe = breedSel.F && petByUid(breedSel.F);
    var canBreed = ma && fe && ma.uid !== fe.uid && ma.sid === fe.sid &&
                   (!BREED.sameStar || ma.star === fe.star) && ma.sex !== fe.sex;
    var bb = $('doBreedBtn'); if (bb) { bb.disabled = !canBreed; bb.onclick = function () { breed(breedSel.M, breedSel.F); }; }
    // 孵化按钮
    box.querySelectorAll('[data-hatch]').forEach(function (el) {
      el.onclick = function () { hatchEgg(+el.getAttribute('data-hatch')); };
    });
  }

  /* ---------------- 图鉴弹窗（收集到对应宝宝即激活） ---------------- */
  // 收集/孵化幻兽宝宝时写入图鉴（走主游戏桥，和菜园图鉴共享同一份 S.codex）
  function unlockCodex(sid) {
    if (!sid) return;
    if (codexBridge() && typeof codexBridge().unlock === 'function') {
      try { codexBridge().unlock(sid); } catch (e) { /* 桥未就绪时静默，图鉴仍按已拥有幻兽展示 */ }
    }
  }
  function renderRpgCodex() {
    var box = $('rpgCodex'); if (!box) return;
    var codex = (codexBridge() && typeof codexBridge().get === 'function') ? codexBridge().get() : {};
    var cb = codexBridge();
    var src = (cb && typeof cb.species === 'function') ? cb.species() : speciesBridge();
    var species = src.length ? src : SPECIES;
    // 已激活 = 图鉴有记录 或 幻兽栏/蛋里已有该虫种（双保险，旧档也能点亮）
    var ownedSid = {};
    (G.pets || []).forEach(function (p) { ownedSid[p.sid] = true; });
    (G.eggs || []).forEach(function (e) { ownedSid[e.sid] = true; });
    species.forEach(function (s) { if (ownedSid[s.id] && !codex[s.id]) unlockCodex(s.id); });
    var isGot = function (id) { return !!(codex[id] || ownedSid[id]); };
    var got = species.filter(function (s) { return isGot(s.id); }).length;
    var html = '<button class="rpg-px" title="关闭">×</button>' +
      '<h3>📚 图鉴 <span class="rpg-mini">' + got + '/' + species.length + '</span></h3>' +
      '<div class="rpg-mini" style="font-size:11px;color:#888;margin-bottom:4px">收集到对应幻兽宝宝即点亮 · 点空白处或 × 关闭</div>' +
      '<div class="cx-grid">';
    species.forEach(function (s) {
      var rec = codex[s.id], own = isGot(s.id);
      var cnt = (G.pets || []).filter(function (p) { return p.sid === s.id; }).length;
      html += '<div class="cx-cell' + (own ? ' got' : '') + '"' +
        (own ? ' title="' + esc(s.name || '') + ' · 已拥有 ' + cnt + ' 只"' : '') + '>' +
        (own
          ? '<div class="cx-ic">' + (s.emoji || '🦋') + '</div>' +
            '<div class="cx-nm">' + esc(s.name || '') + '</div>' +
            '<div class="cx-st">' + '★'.repeat(s.rarity || 1) + (cnt ? ' · ×' + cnt : '') + '</div>'
          : '<div class="cx-ic" style="filter:grayscale(1);opacity:.4">❔</div>' +
            '<div class="cx-nm" style="color:#999">未收集</div>' +
            '<div class="cx-st">' + '★'.repeat(s.rarity || 1) + '</div>') +
        '</div>';
    });
    html += '</div><div class="cx-closebar"><button id="rpgCodexDone">关闭</button></div>';
    box.innerHTML = html;
    var done = $('rpgCodexDone'); if (done) done.onclick = closeCodex;
  }

  /* ---------------- 好友弹窗（索要 + 排行榜，走主游戏桥） ---------------- */
  function renderRpgSocial() {
    var box = $('rpgSocial'); if (!box) return;
    var friends = (socialBridge() && typeof socialBridge().friends === 'function') ? socialBridge().friends() : [];
    var ranks = (socialBridge() && typeof socialBridge().ranks === 'function') ? socialBridge().ranks() : [];
    var html = '<button class="rpg-px" title="关闭">×</button>' +
      '<h3>🤝 好友交换</h3>' +
      '<div class="rpg-mini" style="font-size:11px;color:#888">找好友索要异地独占虫，集齐图鉴 · 点遮罩/×/ESC 关闭</div>' +
      '<h4>👥 好友</h4>';
    if (!friends.length) {
      html += '<div class="rpg-mini" style="color:#888">暂无好友数据</div>';
    } else {
      friends.forEach(function (f, i) {
        var names = (f.give || []).map(function (id) {
          var sp = findSpecies(id); return sp ? sp.name : id;
        }).join('、');
        html += '<div class="sf"><div class="ic">' + (f.emoji || '👤') + '</div>' +
          '<div class="info"><div class="nm">' + esc(f.name) + ' · ' + esc(f.region) + '</div>' +
          '<div class="ds">可交换：' + esc(names) + '</div></div>' +
          '<button data-give="' + i + '">索要</button></div>';
      });
    }
    html += '<h4>🏆 排行榜 <span class="rpg-mini">按图鉴评分</span></h4>';
    ranks.forEach(function (p, i) {
      html += '<div class="rk' + (p.me ? ' me' : '') + '">' +
        '<div class="no' + (i < 3 ? ' top3' : '') + '">' + (i + 1) + '</div>' +
        '<div class="nm">' + esc(p.name) + (p.me ? '（我）' : '') + '</div>' +
        '<div class="sc">' + (p.score || 0) + '</div></div>';
    });
    html += '<div class="soc-closebar"><button id="rpgSocialDone">关闭</button></div>';
    box.innerHTML = html;
    box.querySelectorAll('[data-give]').forEach(function (b) {
      b.onclick = function () {
        var i = +b.getAttribute('data-give');
        var res = (socialBridge() && typeof socialBridge().give === 'function') ? socialBridge().give(i) : null;
        if (!res) { toast('好友数据未就绪'); return; }
        if (res.none) { toast('这位好友的虫子你都有了'); return; }
        renderRpgSocial();   // 刷新列表（可交换项减少）+ 排行榜（我的分数更新）
        toast('收到 ' + res.name + '！已录入图鉴');
      };
    });
    var done = $('rpgSocialDone'); if (done) done.onclick = closeSocial;
  }

  /* ---------------- 副本面板 ---------------- */
  function renderDungeon() {
    var box = $('rpgDungeon'); if (!box) return;
    var day = todayKey();
    if (!G.dungeonRuns || G.dungeonRuns.day !== day) G.dungeonRuns = { day: day };
    var html = '<button class="rpg-px" title="关闭">×</button>' +
      '<h3>🗺️ 副本地图</h3>' +
      '<div class="rpg-mini" style="font-size:11px;color:#888;margin-bottom:6px">独立副本地图（不复用主场景）· 每副本分波刷新固定数量怪物（小怪/精英/BOSS），清完为止不无限刷 · 只有 BOSS 死亡才出现可捕捉幻兽</div>';
    DUNGEONS.forEach(function (dg) {
      var used = G.dungeonRuns[dg.id] || 0, left = dg.daily - used;
      var here = currentDungeon === dg.id;
      html += '<div class="dg-card' + (here ? ' cur' : '') + '" style="border-left-color:' + dg.color + '">' +
        '<div class="dg-name">' + esc(dg.name) + (here ? ' <span style="font-size:10px;color:#2e7d32">· 当前</span>' : '') + '</div>' +
        '<div class="dg-meta">🏰 ' + dg.cityName + ' · 推荐 Lv.' + dg.lv + ' · ' + dg.diff + ' · 今日 ' + left + '/' + dg.daily + '</div>' +
        '<div class="dg-rew">产出：' + esc(dg.rewards) + '</div>' +
        '<button class="dg-btn' + (here ? ' out' : '') + '" data-dg="' + dg.id + '"' + (!here && left <= 0 ? ' disabled' : '') + '>' +
        (here ? '返回' + dg.cityName : (left > 0 ? '进入副本' : '今日次数已用完')) + '</button>' +
        '</div>';
    });
    html += '<div class="rpg-mini" style="font-size:10.5px;color:#888;margin-top:6px">💡 也可在场景主城点传送标记进入 · 副本内 BOSS 按区域虫种刷新</div>';
    box.innerHTML = html;
    box.querySelectorAll('[data-dg]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-dg');
        if (currentDungeon === id) exitDungeon(); else enterDungeon(id);
      };
    });
  }
  /* ---------------- 幻兽独立属性面板 ---------------- */
  var detailUid = null;
  var detailTab = 'main';   // 梦幻双页签：main=属性/资质, skill=技能
  function openDetail(uid) {
    if (!petByUid(uid)) return;
    detailUid = uid;
    detailTab = 'main';
    var mask = $('rpgDetailMask'), box = $('rpgDetail');
    if (mask) mask.classList.remove('hidden');
    if (box) { box.classList.remove('hidden'); renderDetail(); }
  }
  function closeDetail() {
    detailUid = null;
    allocDraft = null;   // 未点「确定加点」的草稿直接丢弃，不写存档
    var mask = $('rpgDetailMask'), box = $('rpgDetail');
    if (mask) mask.classList.add('hidden');
    if (box) box.classList.add('hidden');
    closeEquipPanel();   // 关详情时一并关掉装备背包浮层
  }
  function renderDetail() {
    var box = $('rpgDetail'); if (!box || detailUid == null) return;
    var oldList = box.querySelector('.rpg-petlist');
    var savedPetScroll = oldList ? oldList.scrollTop : 0;   // 整块重建前记住列表滚动位置
    settlePendingExp();   // 面板打开/刷新时兜底结算，杜绝经验溢出停在旧等级
    var x = petByUid(detailUid); if (!x) { closeDetail(); return; }
    var sp = findSpecies(x.sid);
    var elem = elemOf(sp.shape);
    var wx = petWuXing(x), tpInfo = PET_TYPE[petType(x)] || PET_TYPE.physical;
    var st = petStat(x);
    var hp = petHp(x);
    var inTeam = !!x.active;
    var isMax = (x.level || 1) >= MAX_LEVEL;
    var need = expNeed(x.level || 1), cur = x.exp || 0;
    var expPct = isMax ? 100 : Math.max(0, Math.min(100, Math.round(cur / need * 100)));
    // 草稿加点：正式值不变，草稿算虚拟属性 → 面板显示「+几→终值」，点确定才写存档
    var pts = draftPoints(x), base = petPoints(x), free = draftFree(x), dirty = draftDirty(x);
    var preSt = petStat(Object.assign({}, x, { alloc: pts }));
    function previewTag(key, live) {
      var d = preSt[key] - live;
      return d ? '<b class="rpg-preview" title="加点预览，确认后生效">' + (d > 0 ? '+' : '') + d + '→' + preSt[key] + '</b>' : '';
    }
    var hpDelta = preSt.maxHp - st.maxHp, mpDelta = preSt.mp - st.mp;
    var mpNow = Math.max(0, Math.min(x.mp == null ? st.mp : x.mp, st.mp));
    var hpPct = st.maxHp > 0 ? Math.max(0, Math.min(100, Math.round(Math.min(hp.hp, st.maxHp) / st.maxHp * 100))) : 0;
    var mpPct = st.mp > 0 ? Math.max(0, Math.min(100, Math.round(mpNow / st.mp * 100))) : 0;
    function softPct(v, span) { return Math.max(3, Math.min(100, Math.round(v / span * 100))); }
    // 原图左栏：数值槽（浅蓝条 + 右侧数值）
    function sline(label, kind, pct, valTxt, prev) {
      return '<div class="rpg-sline"><span class="sl">' + label + '</span>' +
        '<span class="sv">' + valTxt + (prev || '') + '</span></div>';
    }
    // 左上角列表：全部幻兽（含性别）；排序统一走 sortPets，和幻兽栏完全一致
    var sortedPets = sortPets(G.pets || []);
    var petItems = sortedPets.map(function (p) {
      return '<div class="pl-item' + (p.uid === x.uid ? ' on' : '') + '" data-pet="' + p.uid + '" title="' + esc(p.name) + '（' + (p.sex === 'F' ? '母' : '公') + '）">' +
        sexBadge(p.sex) + esc(p.name) + '</div>';
    }).join('');
    var lv = x.level || 1;
    var leftStats =
      sline('气血', '', hpPct, Math.min(hp.hp, st.maxHp) + '/' + st.maxHp,
        hpDelta ? '<b class="rpg-preview">' + (hpDelta > 0 ? '+' : '') + hpDelta + '→' + preSt.maxHp + '</b>' : '') +
      sline('魔法', 'mp', mpPct, mpNow + '/' + st.mp,
        mpDelta ? '<b class="rpg-preview">' + (mpDelta > 0 ? '+' : '') + mpDelta + '→' + preSt.mp + '</b>' : '') +
      sline('攻击', 'stat', softPct(st.atk, lv * 2 + 25), '' + st.atk, previewTag('atk', st.atk)) +
      sline('防御', 'stat', softPct(st.def, lv * 1.5 + 20), '' + st.def, previewTag('def', st.def)) +
      sline('速度', 'stat', softPct(st.spd, lv + 20), '' + st.spd, previewTag('spd', st.spd)) +
      sline('灵力', 'stat', softPct(st.spi, lv * 3 + 30), '' + st.spi, previewTag('spi', st.spi)) +
      sline('法伤', 'stat', softPct(st.spi, lv * 3 + 30), '' + st.spi, '') +
      sline('法防', 'stat', softPct(st.fdef, lv * 1.5 + 20), '' + st.fdef, previewTag('fdef', st.fdef)) +
      sline('忠诚', '', 100, '100', '');
    // 原图右栏：五维 +/− 与 潜能，下面 预览/确认加点
    var allocRows = POINT_KEYS.map(function (k) {
      var v = pts[k] || 0, locked = v <= (base[k] || 0);
      return '<div class="rpg-aline"><span class="al">' + POINT_NAME[k] + '</span>' +
        '<span class="av">' + v + '</span>' +
        '<button data-alloc="' + k + '" data-d="1"' + (free <= 0 ? ' disabled' : '') + ' title="分配一点">+</button>' +
        '<button data-alloc="' + k + '" data-d="-1"' + (locked ? ' disabled' : '') + ' title="撤回本次加点，已确认的点不能退">−</button></div>';
    }).join('') + '<div class="rpg-pot">潜能 ' + free + ' 点</div>';
    // 原图右窗口：资质横条。按占上限比例分档染色：满资质金 → 接近满紫 → 良好绿 → 一般橙 → 偏低红
    // qualityCap 是 7 星上限再 ×1.04，实际 7 星主力资质约 96%，故金色门槛取 95
    function qColor(p) {
      return p >= 95 ? '#ffd54f' : p >= 85 ? '#b388ff' : p >= 70 ? '#66bb6a' : p >= 50 ? '#ffa726' : '#ef5350';
    }
    // 资质档位文字：颜色 + 文字双重编码，不靠颜色单独传达（game-hud-ui-advisor 核心原则）
    function qGrade(p) {
      return p >= 95 ? '金' : p >= 85 ? '紫' : p >= 70 ? '绿' : p >= 50 ? '橙' : '红';
    }
    var qMap = [['攻击资质', 'atk', st.quality.atk, qualityCap('atk')],
      ['防御资质', 'def', st.quality.def, qualityCap('def')],
      ['体力资质', 'hp', st.quality.hp, qualityCap('hp')],
      ['法力资质', 'mp', st.quality.mp, qualityCap('mp')],
      ['速度资质', 'spd', st.quality.spd, qualityCap('spd')],
      ['躲闪资质', 'dodge', Math.round(st.quality.spd * 1.07), qualityCap('spd')],
      ['寿命', 'life', x.life || 6230, 9999],
      ['成长', 'growth', st.growth, 1.5]];
    var qBars = qMap.map(function (row) {
      var p = Math.max(2, Math.min(100, Math.round(row[2] / row[3] * 100)));
      var c = qColor(p);
      return '<div class="rpg-qline"><span class="qn">' + row[0] + '</span>' +
        '<span class="qb"><i style="width:' + p + '%;background:' + c + '"></i><span class="qv" style="color:' + c + ';text-shadow:0 1px 2px #000,0 0 3px #000">' + (row[1] === 'growth' ? row[2].toFixed(3) : row[2]) + '</span></span>' +
        '<span class="qg" style="color:' + c + '" title="资质档位">' + qGrade(p) + '</span></div>';
    }).join('');
    // 原图右窗口：4×3 金色技能格
    var skills = x.skills || [], skillCells = '';
    for (var si = 0; si < 12; si++) {
      var sid = skills[si];
      if (!sid) { skillCells += '<div class="rpg-skill-cell empty"></div>'; continue; }
      var sk = skillById(sid);
      var passive = sk.kind === '被动';
      var badge = passive ? '<span class="si-badge">被</span>' : (sk.cd ? '<span class="si-badge cd">' + sk.cd + 's</span>' : '');
      var elemMark = sk.elem ? '<span class="si-elem" style="color:' + ELEM_COLOR[sk.elem] + '">' + ELEM_NAME[sk.elem].slice(0, 1) + '</span>' : '';
      skillCells += '<div class="rpg-skill-cell' + (sk.grade === '高级' ? ' rare' : '') + (passive ? ' passive' : '') + '" data-skill="' + si + '" title="' + esc(sk.name) + '">' +
        (sk.icon || '✨') + badge + elemMark + '</div>';
    }
    box.innerHTML =
      '<div class="rpg-win2">' +
        '<div class="rpg-win left">' +
          '<div class="rpg-wintitle">召唤兽属性' +
            '<button class="wt-q" id="rpgDetailQ" title="操作说明">?</button>' +
            '<button class="wt-x" id="rpgDetailX" title="关闭">×</button></div>' +
          '<div class="rpg-winbody">' +
            '<div class="rpg-pettop">' +
              '<div class="rpg-petlist">' + petItems + '</div>' +
              '<div class="rpg-petview">' +
                '<span class="pv-wuxing" style="color:' + WUXING_COLOR[wx] + ';background:rgba(0,0,0,.35)">' + wx + '</span>' +
                '<span class="pv-type" style="color:' + tpInfo.color + '">' + tpInfo.name + '</span>' +
                '<span class="pv-portrait">' + (sp.emoji || '🦋') + '</span>' +
                '<span class="pv-sex ' + (x.sex === 'F' ? 'f' : 'm') + '" title="' + (x.sex === 'F' ? '母' : '公') + '">' + (x.sex === 'F' ? '♀' : '♂') + '</span>' +
                '<div class="pv-foot">' +
                  '<button id="rpgDetailTeam" class="' + (inTeam ? 'red' : '') + '">' + (inTeam ? '下阵' : '参战') + '</button>' +
                  '<button id="rpgNameBtn">改名</button></div>' +
              '</div>' +
            '</div>' +
            '<div class="rpg-carry">' + sexBadge(x.sex) + '<b>' + esc(x.name) + '</b> · 携带数量： ' + G.pets.length + '/8</div>' +
            '<div class="rpg-cols"><div class="rpg-statcol">' + leftStats + '</div>' +
              '<div class="rpg-alloccol">' + allocRows +
                '<div class="rpg-acts">' +
                  '<button id="rpgAllocConfirm"' + (dirty ? '' : ' disabled') + '>' + (dirty ? '确定加点' : '已生效') + '</button>' +
                '</div>' +
              '</div></div>' +
            '<div class="rpg-bottom">' +
              '<button id="rpgDetailBook">打书</button>' +
              '<button id="rpgDetailMode">' + (x.mode === 'normal' ? '普攻模式' : '技能模式') + '</button>' +
              '<button id="rpgDetailJudge">鉴定</button>' +
              '<button id="rpgDetailQualBtn">查看资质</button>' +
            '</div>' +
            '<div class="rpg-exprow"><span>经验</span><span class="eb"><i style="width:' + expPct + '%"></i>' +
              '<span class="ev">' + (isMax ? '已满级' : cur + '/' + need) + '</span></span></div>' +
            '<div id="rpgNameRow" class="rpg-name-row hidden"><input id="rpgNameInput" class="rpg-name-input" maxlength="12" value="' + esc(x.name) + '"><button id="rpgNameSave">保存</button></div>' +
          '</div>' +
        '</div>' +
        '<div class="rpg-win right" id="rpgRightWin">' +
          '<div class="rpg-wintitle">召唤兽资质</div>' +
          '<div class="rpg-winbody">' +
            '<div class="rpg-orbs">' + EQUIP_SLOTS.map(function (sl) {
              var e = equipById((x.equips || {})[sl.key]);
              return '<div class="rpg-eqslot' + (e ? ' has' : ' empty') + '" data-eqslot="' + sl.key + '" title="点开' + sl.name + '装备背包">' +
                (e ? '<span class="eq-g">' + GRADE_NAME[e.grade] + '</span>' : '') +
                (e ? sl.icon : '<span class="eq-q">?</span>') + '<span class="eq-lab">' + sl.name + '</span></div>';
            }).join('') + '</div>' +
            '<div class="rpg-qlist">' + qBars + '</div>' +
            '<div class="rpg-skillarea"><div class="rpg-skillgrid">' + skillCells + '</div>' +
              '<div class="rpg-sidebtns"><button id="rpgSideSkill">技能</button><button id="rpgSideInner">内丹</button><button id="rpgSideAdv">进阶</button></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div id="rpgSkillTip" class="rpg-skill-tip hidden"></div>';
    // 还原幻兽列表滚动位置：切换幻兽/加点刷新面板时不要跳回顶部
    var newList = box.querySelector('.rpg-petlist');
    if (newList && savedPetScroll) newList.scrollTop = savedPetScroll;
    // 装备格点击：打开装备打造/穿戴面板
    box.querySelectorAll('[data-eqslot]').forEach(function (el) {
      el.onpointerdown = function (e) { e.stopPropagation(); };
      el.onclick = function (e) { e.stopPropagation(); openEquipPanel(el.getAttribute('data-eqslot'), x.uid); };
    });
    // 技能 tip：点图标 / 长按显示详情，再点或点别处关闭
    (function () {
      var tip = $('rpgSkillTip');
      if (!tip) return;
      var holdTimer = null;
      function showTip(idx, ico) {
        var sk = skillById((x.skills || [])[idx]); if (!sk) return;
        var typeColor = sk.type === '法术' ? '#7e57c2' : '#c62828';
        var elemTag = sk.elem ? ELEM_NAME[sk.elem] + '系' : '无属性';
        var owner = skillOwnerType(sk);
        var ownerTag = owner === null ? '所有幻兽可学'
          : '仅' + (PET_TYPE[owner] ? PET_TYPE[owner].name : owner) + '可学';
        tip.innerHTML =
          '<div class="st-h"><span class="st-ic">' + (sk.icon || '✨') + '</span><b>' + esc(sk.name) +
            (sk.grade === '高级' ? ' <span style="font-size:10px;color:#e040fb">高级</span>' : '') + '</b></div>' +
          '<div class="st-tags"><span class="st-tag" style="color:' + typeColor + '">' + (sk.kind === '被动' ? '被动' : (sk.type || (sk.elem ? '法术' : '物理'))) + '</span>' +
          '<span class="st-tag">' + (sk.grade || '普通') + '</span>' +
          '<span class="st-tag">' + elemTag + '</span><span class="st-tag">威力 ' + sk.power + '</span>' +
          (sk.kind === '被动' ? '' : '<span class="st-tag">CD ' + (sk.cd || 0) + '秒 · 耗魔 ' + (sk.cost || 0) + '</span>') + '</div>' +
          '<div class="st-desc">' + esc(sk.desc || '') + '</div>' +
          '<div class="st-desc" style="color:#2e7d32;font-weight:700;margin-top:4px">适用：' + ownerTag + '</div>';
        tip.classList.remove('hidden');
        if (ico) {
          var br = box.getBoundingClientRect(), ir = ico.getBoundingClientRect();
          var tw = tip.offsetWidth, th = tip.offsetHeight;
          var left = Math.max(6, Math.min(br.width - tw - 6, ir.left - br.left + ir.width / 2 - tw / 2));
          var top = ir.top - br.top - th - 8;
          if (top < 6) top = ir.bottom - br.top + 8;
          tip.style.left = left + 'px';
          tip.style.top = Math.max(6, Math.min(br.height - th - 6, top)) + 'px';
        }
      }
      function hideTip() { tip.classList.add('hidden'); }
      box.querySelectorAll('[data-skill]').forEach(function (ico) {
        var idx = parseInt(ico.getAttribute('data-skill'), 10);
        ico.onclick = function (e) { e.stopPropagation(); tip.classList.contains('hidden') ? showTip(idx, ico) : hideTip(); };
        ico.onpointerdown = ico.ontouchstart = function () { holdTimer = setTimeout(function () { showTip(idx, ico); }, 380); };
        ico.onpointerup = ico.ontouchend = ico.onpointerleave = function () { if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; } };
      });
      box.onclick = function (e) {
        if (!e.target.closest('.rpg-skill-cell') && !e.target.closest('.rpg-skill-tip')) hideTip();
        // 装备面板已独立于 detail（host 兄弟节点），其内部点击不再冒泡到这里，无需在此关闭
      };
    })();
    // 事件：确定加点 / 上阵 / 打书 / 改名 / 模式 / 查看资质
    $('rpgDetailX').onclick = closeDetail;
    $('rpgDetailQ').onclick = function () { toast('点 +/− 调整属性 → 确定加点；点金色技能格看详情'); };
    $('rpgDetailTeam').onclick = function () { toggleTeam(x.uid); renderDetail(); };
    $('rpgDetailBook').onclick = function () { doBook(x.uid); renderDetail(); };
    $('rpgDetailMode').onclick = function () {
      x.mode = x.mode === 'normal' ? 'skill' : 'normal'; persist(); renderDetail();
      toast(x.mode === 'normal' ? '已切换：只用普攻，不消耗魔法' : '已切换：自动释放技能（消耗魔法+CD）');
    };
    $('rpgDetailJudge').onclick = function () {
      toast(x.name + ' · ' + starGlyph(x.star, 12) + ' · 成长' + st.growth.toFixed(3) + ' · ' + ELEM_NAME[elem] + ' · 技能' + skills.length + '/' + st.slot);
    };
    $('rpgDetailQualBtn').onclick = function () { toast('这个按钮先留着，后续安排功能'); };
    box.querySelectorAll('[data-pet]').forEach(function (el) {
      el.onpointerdown = function (e) { e.stopPropagation(); };   // 防 #scene 拖拽 setPointerCapture 吞掉桌面端 click
      el.onclick = function () {
        var uid = parseInt(el.getAttribute('data-pet'), 10);
        if (uid === detailUid) return;
        allocDraft = null; detailUid = uid; renderDetail();
        toast('已切换幻兽：' + (petByUid(uid) || {}).name);
      };
    });
    $('rpgSideSkill').onclick = function () { toast('点击金色技能格查看技能详情'); };
    $('rpgSideInner').onclick = function () { toast('内丹系统后续开放'); };
    $('rpgSideAdv').onclick = function () { toast('进阶系统后续开放'); };
    $('rpgNameBtn').onclick = function () { $('rpgNameRow').classList.remove('hidden'); };
    var confirmBtn = $('rpgAllocConfirm');
    if (confirmBtn) confirmBtn.onclick = function () { if (commitDraft(x.uid)) renderDetail(); };
    box.querySelectorAll('[data-alloc]').forEach(function (b) {
      b.onclick = function () {
        if (changeDraft(x.uid, b.getAttribute('data-alloc'), parseInt(b.getAttribute('data-d'), 10))) renderDetail();
      };
    });
    $('rpgNameSave').onclick = function () {
      var v = ($('rpgNameInput').value || '').trim();
      if (!v) { toast('名字不能为空'); return; }
      x.name = v; persist(); renderPanel(); renderDetail(); toast('已改名为 ' + v);
    };
  }
  /* ---------------- 装备格：背包式 5×3 装备框 + 槽位高亮 + 翻页 + 穿脱 ---------------- */
  var EQ_PAGE_SIZE = 15;   // 5列×3行
  var eqPanelSlot = 'str', eqPanelUid = null, eqView = 'grid', eqDetailId = null, eqPage = 0;
  function openEquipPanel(slot, uid) {
    var p = $('rpgEqPanel'); if (!p) return;
    eqPanelSlot = slot; eqPanelUid = uid; eqView = 'grid'; eqDetailId = null; eqPage = 0;
    p.classList.remove('hidden');
    renderEquipPanel();
  }
  function closeEquipPanel() { var p = $('rpgEqPanel'); if (p) p.classList.add('hidden'); }
  function renderEquipPanel() {
    var p = $('rpgEqPanel'); if (!p) return;
    var sl = EQUIP_SLOTS.find(function (s) { return s.key === eqPanelSlot; }) || EQUIP_SLOTS[0];
    var pet = G.pets.find(function (x) { return x.uid === eqPanelUid; });
    if (!pet) { p.classList.add('hidden'); return; }
    var curId = (pet.equips || {})[sl.key];
    var all = G.equipInv || [];
    var html = '<button class="eq-close" id="rpgEqClose">×</button>';

    if (eqView === 'detail') {
      var e = equipById(eqDetailId);
      if (!e) { eqView = 'grid'; return renderEquipPanel(); }
      var worn = curId === e.id;
      var slotOfE = EQUIP_SLOTS.find(function (s) { return s.key === e.slot; }) || EQUIP_SLOTS[0];
      var fits = e.slot === sl.key;
      var attrHtml = equipDesc(e).split(' ').filter(Boolean).map(function (a) {
        return '<span class="eqd-attr">' + a + '</span>';
      }).join('') || '<span class="eqd-attr">无属性</span>';
      html += '<h4>' + slotOfE.icon + ' ' + esc(e.name) + '</h4>' +
        '<div class="eq-detail-card">' +
          '<div class="eqd-grade">' + GRADE_NAME[e.grade] + ' · ' + slotOfE.name + '装备 · ' + slotOfE.desc + '</div>' +
          '<div class="eqd-attrs">' + attrHtml + '</div>' +
        '</div>';
      if (worn) {
        html += '<div class="eq-actions"><button id="eqUnequipBtn" class="eq-act-unwear">脱下</button>' +
          '<button id="eqBackBtn" class="eq-act-back">返回背包</button></div>';
      } else if (fits) {
        html += '<div class="eq-actions"><button id="eqWearBtn" class="eq-act-wear">穿上</button>' +
          '<button id="eqBackBtn" class="eq-act-back">返回背包</button></div>';
      } else {
        html += '<div class="eq-hint eq-empty" style="text-align:center;margin:8px 0">这件是' + slotOfE.name + '装备，只能穿在' + slotOfE.name + '格</div>' +
          '<div class="eq-actions"><button id="eqBackBtn" class="eq-act-back">返回背包</button></div>';
      }
      p.innerHTML = html;
      $('rpgEqClose').onclick = closeEquipPanel;
      $('eqBackBtn').onclick = function () { eqView = 'grid'; eqDetailId = null; renderEquipPanel(); };
      var wb = $('eqWearBtn'); if (wb) wb.onclick = function () { wearEquip(sl.key, e.id); };
      var ub = $('eqUnequipBtn'); if (ub) ub.onclick = function () { unwearEquip(sl.key); };
      return;
    }

    // 背包式网格：三个槽位 tab（切换高亮），5×3 全装备格，当前槽位可穿的装备高亮
    html += '<h4>🎒 ' + esc(pet.name) + ' 装备背包</h4>' +
      '<div class="eq-tabs">' + EQUIP_SLOTS.map(function (s) {
        var wornId = (pet.equips || {})[s.key];
        return '<button class="eq-tab' + (s.key === eqPanelSlot ? ' on' : '') + '" data-eqtab="' + s.key + '">' +
          s.icon + ' ' + s.name + (wornId ? ' ✓' : '') + '</button>';
      }).join('') + '</div>' +
      '<div class="eq-hint" style="text-align:center">' + sl.icon + ' 当前选「' + sl.name + '」格 · 高亮的是可穿装备</div>';

    // 当前穿戴小条
    var cur = equipById(curId);
    if (cur) {
      html += '<div class="eq-slot-worn" data-eqdetail="' + cur.id + '">' +
        '<span class="eqw-ic">' + sl.icon + '</span>' +
        '<span class="eqw-txt"><b style="color:#ffd54f">' + GRADE_NAME[cur.grade] + ' ' + esc(cur.name) + '</b>' +
        '<small>已穿戴 · ' + equipDesc(cur) + '</small></span>' +
        '<span class="eqw-more">详情 ›</span></div>';
    }

    // 分页
    var pages = Math.max(1, Math.ceil(all.length / EQ_PAGE_SIZE));
    if (eqPage >= pages) eqPage = pages - 1;
    if (eqPage < 0) eqPage = 0;
    var start = eqPage * EQ_PAGE_SIZE;
    var pageItems = all.slice(start, start + EQ_PAGE_SIZE);
    var cells = '';
    pageItems.forEach(function (e2) {
      var fits = e2.slot === eqPanelSlot;
      var worn2 = curId === e2.id;
      var slotIcon = (EQUIP_SLOTS.find(function (s2) { return s2.key === e2.slot; }) || EQUIP_SLOTS[0]).icon;
      cells += '<div class="eq-grid-cell' + (fits ? ' fit' : ' dim') + (worn2 ? ' worn' : '') +
        '" data-eqdetail="' + e2.id + '" title="' + esc(e2.name) + '：' + equipDesc(e2) + '">' +
        '<span class="egc-ic">' + slotIcon + '</span>' +
        '<span class="egc-g">' + GRADE_NAME[e2.grade] + '</span>' +
        (worn2 ? '<span class="egc-worn">穿</span>' : '') +
        '</div>';
    });
    while (pageItems.length < EQ_PAGE_SIZE) { cells += '<div class="eq-grid-cell blank"></div>'; pageItems.push(0); }
    html += '<div class="eq-grid">' + cells + '</div>' +
      '<div class="eq-pager">' +
        '<button data-eqpage="-1"' + (eqPage <= 0 ? ' disabled' : '') + '>‹ 上一页</button>' +
        '<span>' + (eqPage + 1) + ' / ' + pages + ' 页 · 共 ' + all.length + ' 件</span>' +
        '<button data-eqpage="1"' + (eqPage >= pages - 1 ? ' disabled' : '') + '>下一页 ›</button>' +
      '</div>' +
      (all.length === 0 ? '<div class="eq-hint eq-empty" style="text-align:center;margin-top:6px">背包里还没有装备<br>去「背包 → 🔨装备打造」制作，或打怪 / 神秘商店获取</div>' : '');

    p.innerHTML = html;
    $('rpgEqClose').onclick = closeEquipPanel;
    p.querySelectorAll('[data-eqtab]').forEach(function (b) {
      b.onclick = function () { eqPanelSlot = b.getAttribute('data-eqtab'); eqPage = 0; eqView = 'grid'; renderEquipPanel(); };
    });
    p.querySelectorAll('[data-eqdetail]').forEach(function (el) {
      el.onclick = function () { eqView = 'detail'; eqDetailId = el.getAttribute('data-eqdetail'); renderEquipPanel(); };
    });
    p.querySelectorAll('[data-eqpage]').forEach(function (b) {
      b.onclick = function () { eqPage += parseInt(b.getAttribute('data-eqpage'), 10); renderEquipPanel(); };
    });
  }
  function wearEquip(slot, id) {
    var pet = G.pets.find(function (x) { return x.uid === eqPanelUid; }); if (!pet) return;
    pet.equips = pet.equips || {}; pet.equips[slot] = id;
    persist(); renderDetail(); eqView = 'grid'; renderEquipPanel();
    toast(pet.name + ' 穿上了 ' + (equipById(id) || {}).name);
  }
  function unwearEquip(slot) {
    var pet = G.pets.find(function (x) { return x.uid === eqPanelUid; }); if (!pet) return;
    pet.equips[slot] = null;
    persist(); renderDetail(); eqView = 'grid'; renderEquipPanel();
    toast('已脱下' + (EQUIP_SLOTS.find(function (s) { return s.key === slot; }) || {}).name + '装备');
  }
  /* ---------------- 装备打造（背包内独立入口，打造后进背包，不自动穿） ---------------- */
  var forgeSlot = 'str';
  function openForgePanel() {
    var p = $('rpgForgePanel'); if (!p) return;
    p.classList.remove('hidden'); renderForgePanel();
  }
  function closeForgePanel() { var p = $('rpgForgePanel'); if (p) p.classList.add('hidden'); }
  function renderForgePanel() {
    var p = $('rpgForgePanel'); if (!p) return;
    var html = '<button class="eq-close" id="rpgForgeClose">×</button>' +
      '<h4>🔨 装备打造</h4>' +
      '<div class="eq-hint">每件需：<b style="color:#ffe9a8">装备书×' + FORGE_BOOK_COST + ' + 材料×' + EQUIP_MAT_COST + ' + 体力×' + EQUIP_STAMINA_COST + '</b>。打造出的装备进背包，再去幻兽装备格穿。</div>' +
      '<div class="forge-slots">' + EQUIP_SLOTS.map(function (sl) {
        return '<button class="forge-slot' + (forgeSlot === sl.key ? ' on' : '') + '" data-fslot="' + sl.key + '">' + sl.icon + ' ' + sl.name + '</button>';
      }).join('') + '</div>' +
      '<div class="eq-hint">选品阶打造（拥有的书/材 → 够不够）：</div>';
    for (var g = 1; g <= 7; g++) {
      var books = G.equipBooks[g] || 0, mats = G.equipMats[g] || 0;
      var okBook = books >= FORGE_BOOK_COST, okMat = mats >= EQUIP_MAT_COST, okSt = G.stamina.cur >= EQUIP_STAMINA_COST;
      var can = okBook && okMat && okSt;
      var costTxt = '书<b style="color:' + (okBook ? '#8bc34a' : '#ef5350') + '">' + books + '/' + FORGE_BOOK_COST + '</b>' +
        ' 材<b style="color:' + (okMat ? '#8bc34a' : '#ef5350') + '">' + mats + '/' + EQUIP_MAT_COST + '</b>' +
        ' 力<b style="color:' + (okSt ? '#8bc34a' : '#ef5350') + '">' + G.stamina.cur + '/' + EQUIP_STAMINA_COST + '</b>';
      var lack = !okBook ? '缺装备书' : !okMat ? '缺材料' : !okSt ? '缺体力' : '';
      html += '<div class="eq-row"><span class="eq-n" style="font-size:10px">' + GRADE_NAME[g] +
        ' <span style="color:#9fc7c0">' + costTxt + '</span>' +
        (lack ? '<br><span style="color:#ef5350;font-size:9px">' + lack + '，去打怪/神秘商店获取</span>' : '') +
        '</span><button data-forge="' + g + '"' + (can ? '' : ' disabled') + '>打造</button></div>';
    }
    p.innerHTML = html;
    $('rpgForgeClose').onclick = closeForgePanel;
    p.querySelectorAll('[data-fslot]').forEach(function (b) {
      b.onclick = function () { forgeSlot = b.getAttribute('data-fslot'); renderForgePanel(); };
    });
    p.querySelectorAll('[data-forge]').forEach(function (b) {
      b.onclick = function () { doForge(forgeSlot, parseInt(b.getAttribute('data-forge'), 10)); };
    });
  }
  // 打造：扣书/材料/体力，生成装备进背包（不自动穿戴）
  function doForge(slot, grade) {
    if ((G.equipBooks[grade] || 0) < FORGE_BOOK_COST) { toast('缺少' + GRADE_NAME[grade] + '装备书'); return; }
    if ((G.equipMats[grade] || 0) < EQUIP_MAT_COST) { toast('缺少' + GRADE_NAME[grade] + '材料'); return; }
    if (!spendStamina(EQUIP_STAMINA_COST)) return;
    G.equipBooks[grade] -= FORGE_BOOK_COST;
    G.equipMats[grade] -= EQUIP_MAT_COST;
    var e = makeEquip(slot, grade);
    G.equipInv.push(e);
    persist(); renderBag(); renderHero(); renderForgePanel();
    toast('🔨 打造成功：' + e.name + '（' + equipDesc(e) + '）已放入背包');
  }
  function getCoin() {
    var w = wallet();
    return (w && typeof w.get === 'function') ? (w.get() || 0) : 0;
  }
  var POTION_DAILY_LIMIT = 10;   // 体力药每天限用次数
  // 使用体力药：+100，不超过上限；每天限 10 次
  function useEnergyPotion() {
    checkStaminaDaily();
    var st = G.stamina;
    if (!G.items.energy || G.items.energy <= 0) { toast('没有体力药了，去商店买'); return; }
    if (st.potionUsed >= POTION_DAILY_LIMIT) { toast('今天的体力药已用完 ' + POTION_DAILY_LIMIT + '/10，明天再来'); return; }
    if (st.cur >= st.max) { toast('体力已满（' + st.cur + '/' + st.max + '），先去打造装备消耗体力吧'); return; }
    G.items.energy--;
    st.potionUsed++;
    st.cur = Math.min(st.max, st.cur + 100);
    persist(); renderBag(); renderHero(); renderShop();
    toast('🧪 恢复体力 +100 → ' + st.cur + '/' + st.max + '（今日 ' + st.potionUsed + '/' + POTION_DAILY_LIMIT + '）');
  }
  // 消耗体力（打造装备用）；不够返回 false
  function spendStamina(cost) {
    checkStaminaDaily();
    if (G.stamina.cur < cost) { toast('体力不足（' + G.stamina.cur + '/' + G.stamina.max + '），用体力药或等明天补满'); return false; }
    G.stamina.cur -= cost; persist(); renderHero(); return true;
  }
  function renderShop() {
    var s = $('rpgShop'); if (!s) return;
    var coin = getCoin();
    checkMysteryRefresh();
    var head = '<button class="rpg-px" title="关闭">×</button>' +
      '<h3>🛒 杂货铺 <span class="rpg-shop-coin">🪙 ' + coin + '</span></h3>' +
      '<div><span class="rpg-sublink" data-legacy="market">🏡 集市</span></div>' +
      '<div class="rpg-mini" style="margin-bottom:10px">打怪掉金币，在这里换捕捉道具</div>';
    // 神秘商店：每 2 小时刷新
    var myst = '<div class="rpg-mystery">' +
      '<div class="rpg-mystery-h">🔮 神秘商店 <span class="rpg-mystery-cd" id="rpgMysteryCd">' + mysteryTimeLeft() + ' 后刷新</span></div>' +
      '<div class="rpg-mini" style="margin-bottom:5px">随机出售幻兽装备书、材料、技能书等，稀有品阶看运气</div>';
    (G.mystery.items || []).forEach(function (it, idx) {
      var can = coin >= it.price;
      myst += '<div class="rpg-goods">' +
        '<div class="rpg-goods-ic">' + it.icon + '</div>' +
        '<div class="rpg-goods-info"><b>' + it.name + (it.qty ? ' ×' + it.qty : '') + '</b> ' +
        '<span class="rpg-shop-coin">🪙' + it.price + '</span>' +
        '<span class="rpg-mini">' + it.desc + '</span></div>' +
        '<button class="rpg-buy" data-mbuy="' + idx + '"' + (can ? '' : ' disabled') + '>购买</button></div>';
    });
    myst += '</div>';
    // 每 1 秒更新倒计时
    if (window.__game.timers.mystery) clearInterval(window.__game.timers.mystery);
    window.__game.timers.mystery = setInterval(function () {
      var cd = $('rpgMysteryCd');
      if (cd && G.mystery) { cd.textContent = mysteryTimeLeft() + ' 后刷新'; }
    }, 1000);
    var goods = SHOP.map(function (it) {
      var own = (it.id === PERFECT_ITEM) ? (G.items[PERFECT_ITEM] || 0) : (G.items[it.id] || 0);
      var can = coin >= it.price;
      return '<div class="rpg-goods">' +
        '<div class="rpg-goods-ic">' + it.icon + '</div>' +
        '<div class="rpg-goods-info"><b>' + it.name + ' ×' + it.qty + '</b> ' +
        '<span class="rpg-shop-coin">🪙' + it.price + '</span>' +
        '<span class="rpg-mini">' + it.desc + ' · 持有 ' + own + '</span></div>' +
        '<button class="rpg-buy" data-buy="' + it.id + '"' + (can ? '' : ' disabled') + '>购买</button>' +
        '</div>';
    }).join('');
    s.innerHTML = head + myst + goods;
    s.querySelectorAll('[data-mbuy]').forEach(function (b) {
      b.onclick = function () { buyMystery(parseInt(b.getAttribute('data-mbuy'), 10)); };
    });
    s.querySelectorAll('[data-buy]').forEach(function (b) {
      b.onclick = function () { buyItem(b.getAttribute('data-buy')); };
    });
    s.querySelectorAll('[data-legacy]').forEach(function (b) {
      b.onclick = function () { openLegacy(b.getAttribute('data-legacy')); };
    });
  }
  function buyItem(id) {
    var it = SHOP.find(function (x) { return x.id === id; });
    if (!it) return;
    var w = wallet();
    if (!w || typeof w.spend !== 'function') { toast('钱包未就绪，请从游戏入口打开'); return; }
    if (!w.spend(it.price)) { toast('金币不够，去副本打怪赚金币吧'); return; }
    G.items[id] = (G.items[id] || 0) + it.qty;
    persist(); renderShop(); renderPanel(); renderBag();
    toast('买到 ' + it.name + ' ×' + it.qty);
  }
  /* ---------------- 神秘商店（每 2 小时刷新） ---------------- */
  var MYSTERY_INTERVAL = 2 * 60 * 60 * 1000;
  // 检查/执行神秘商店刷新；到期或首次进入时生成新商品
  function checkMysteryRefresh() {
    if (!G.mystery) G.mystery = { items: [], nextAt: 0 };
    var now = Date.now();
    if (!G.mystery.items || !G.mystery.items.length || now >= (G.mystery.nextAt || 0)) {
      rollMystery();
      return true;
    }
    return false;
  }
  function rollMystery() {
    var pool = [];
    // 装备书 / 材料：品阶越高越稀有
    for (var g = 1; g <= 7; g++) {
      var w = Math.max(1, 9 - g);   // 1阶权重9，7阶权重2
      for (var i = 0; i < w; i++) {
        pool.push({ kind: 'book', grade: g, name: GRADE_NAME[g] + '装备书', icon: '📕',
                    price: 40 + g * 45, desc: '打造' + GRADE_NAME[g] + '装备的配方' });
        pool.push({ kind: 'mat', grade: g, name: GRADE_NAME[g] + '材料', icon: '🔩',
                    price: 15 + g * 18, qty: 2, desc: GRADE_NAME[g] + '锻造材料 ×2' });
      }
    }
    // 玩家装备书/材料：套装越高越稀有（权重降）、越贵（价格升）
    for (var pt = 1; pt <= 10; pt++) {
      var pw = Math.max(1, 11 - pt * 1.2);   // 1套约10，10套约1
      for (var j = 0; j < pw; j++) {
        pool.push({ kind: 'pbook', tier: pt, name: pTierName(pt) + '装备书', icon: '📗',
                    price: pMystPrice(pt, 'book'), desc: '打造玩家' + pTierName(pt) + '套装备' });
        pool.push({ kind: 'pmat', tier: pt, name: pTierName(pt) + '材料', icon: '⚙️',
                    price: pMystPrice(pt, 'mat'), qty: 3, desc: pTierName(pt) + '打造材料 ×3' });
      }
    }
    pool.push({ kind: 'item', item: 'book', name: '技能书', icon: '📖', price: 55, qty: 1, desc: '随机学一个技能' });
    pool.push({ kind: 'item', item: 'energy', name: '体力药', icon: '🧪', price: 70, qty: 1, desc: '恢复100体力' });
    pool.push({ kind: 'item', item: 'perfect', name: '必捕符', icon: '✨', price: 280, qty: 1, desc: '100%捕捉成功' });
    // 抽 4 件不重复（按 kind+grade+item 去重）
    var picked = [], used = {};
    var guard = 0;
    while (picked.length < 4 && guard++ < 60) {
      var c = pool[Math.floor(Math.random() * pool.length)];
      var key = c.kind + ':' + (c.grade || c.tier || c.item || '');
      if (used[key]) continue;
      used[key] = true; picked.push(c);
    }
    G.mystery = { items: picked, nextAt: Date.now() + MYSTERY_INTERVAL };
    persist();
  }
  function mysteryTimeLeft() {
    var ms = Math.max(0, (G.mystery.nextAt || 0) - Date.now());
    var m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function buyMystery(idx) {
    var m = G.mystery; if (!m || !m.items) return;
    var it = m.items[idx]; if (!it) return;
    var w = wallet();
    if (!w || typeof w.spend !== 'function') { toast('钱包未就绪'); return; }
    if (!w.spend(it.price)) { toast('金币不够，去副本打怪赚金币吧'); return; }
    if (it.kind === 'book') G.equipBooks[it.grade] = (G.equipBooks[it.grade] || 0) + 1;
    else if (it.kind === 'mat') G.equipMats[it.grade] = (G.equipMats[it.grade] || 0) + (it.qty || 1);
    else if (it.kind === 'pbook') G.pEquipBooks[it.tier] = (G.pEquipBooks[it.tier] || 0) + 1;
    else if (it.kind === 'pmat') G.pEquipMats[it.tier] = (G.pEquipMats[it.tier] || 0) + (it.qty || 1);
    else G.items[it.item] = (G.items[it.item] || 0) + (it.qty || 1);
    persist(); renderShop(); renderBag();
    toast('神秘商店买到 ' + it.name + (it.qty ? ' ×' + it.qty : ''));
  }

  /* ---------------- 三类功能店面 + 打造专精 ----------------
     武器店(武器)、服装店(头盔/衣服/裤子/鞋子)、饰品店(手镯/项链/耳环)。
     每店卖当前玩家可做的低阶成品，并带对应打造台；打造需先学专精，专精等级=可做最高套。 */
  var STORE_TABS = [
    { key: 'weapon',  name: '⚔️ 武器店' },
    { key: 'cloth',   name: '🧵 服装店' },
    { key: 'jewelry', name: '💍 饰品店' }
  ];
  var storeTab = 'weapon';   // 每次只渲染一家店，由城中对应 NPC 指定，不再有综合页/页签
  function learnCraft(key) {
    var c = P_CRAFTS.find(function (x) { return x.key === key; }); if (!c) return;
    var lv = G.player.craft[key] || 0;
    if (lv === 0) {
      var w = wallet();
      if (!w || typeof w.spend !== 'function' || !w.spend(c.cost)) { toast('金币不够学习' + c.name + '（需🪙' + c.cost + '）'); return; }
      G.player.craft[key] = 1;
      persist(); renderStore();
      toast('✅ 学会「' + c.name + '」！可做第 1 套装备，继续升级专精解锁更高套');
      return;
    }
    // 升级专精：需做过当前套，花金币 + 当前套书 1 本
    var needTier = lv + 1;
    var bookHave = G.pEquipBooks[lv] || 0;
    var upCost = c.cost * lv;
    if (bookHave < 1) { toast('升级专精需要 1 本「' + pTierName(lv) + '装备书」（打怪/神秘商店获得）'); return; }
    var w2 = wallet();
    if (!w2 || typeof w2.spend !== 'function' || !w2.spend(upCost)) { toast('金币不够升级专精（需🪙' + upCost + '）'); return; }
    G.pEquipBooks[lv]--;
    G.player.craft[key] = Math.min(10, needTier);
    persist(); renderStore();
    toast('⬆️ ' + c.name + ' 升到 Lv.' + G.player.craft[key] + '！现在可做「' + pTierName(needTier) + '」套');
  }
  function pForge(slotKey, tier) {
    var sl = pSlotByKey(slotKey), craftKey = sl.shop;
    var craftLv = G.player.craft[craftKey] || 0;
    if (craftLv <= 0) { toast('还没学' + (P_CRAFTS.find(function (c) { return c.key === craftKey; }) || {}).name); return; }
    if (tier > craftLv) { toast('专精等级不足：需' + cName(craftKey) + ' Lv.' + tier + '（当前 Lv.' + craftLv + '）'); return; }
    if ((G.pEquipBooks[tier] || 0) < P_FORGE_BOOK_COST) { toast('缺少「' + pTierName(tier) + '装备书」'); return; }
    if ((G.pEquipMats[tier] || 0) < P_FORGE_MAT_COST) { toast('缺少「' + pTierName(tier) + '材料」×' + P_FORGE_MAT_COST); return; }
    if (!spendStamina(P_FORGE_STAMINA)) return;
    G.pEquipBooks[tier] -= P_FORGE_BOOK_COST;
    G.pEquipMats[tier] -= P_FORGE_MAT_COST;
    var e = makePlayerEquip(slotKey, tier);
    G.pEquipInv.push(e);
    sectProgress('forge', 1);   // 师门「门派铸造」
    persist(); renderStore(); renderHero(); renderBag();
    toast('🔨 打造成功：' + e.name + '（' + pEquipDesc(e) + '）已放入玩家装备背包');
  }
  function cName(key) { var c = P_CRAFTS.find(function (x) { return x.key === key; }); return c ? c.name : key; }
  // 成品直购：只卖玩家当前可做的 1 套装备，价格随套装 tier 上升
  function buyPlayerGear(slotKey) {
    var sl = pSlotByKey(slotKey);
    var tier = Math.max(1, (G.player.craft[sl.shop] || 0) || 1);
    var price = 60 + tier * 45;
    var w = wallet();
    if (!w || typeof w.spend !== 'function' || !w.spend(price)) { toast('金币不够（需🪙' + price + '）'); return; }
    var e = makePlayerEquip(slotKey, tier);
    G.pEquipInv.push(e);
    persist(); renderStore(); renderBag();
    toast('买到 ' + e.name + '（' + pEquipDesc(e) + '）');
  }
  function renderStore() {
    var s = $('rpgStore'); if (!s) return;
    var coin = getCoin();
    var pl = G.player;
    var cat = STORE_TABS.find(function (t) { return t.key === storeTab; }) || STORE_TABS[0];
    var craft = P_CRAFTS.find(function (c) { return c.key === cat.key; });
    var lv = pl.craft[cat.key] || 0;
    var html = '<button class="rpg-px" title="关闭">×</button>' +
      '<h3>' + cat.name + ' <span class="rpg-shop-coin">🪙 ' + coin + '</span></h3>' +
      '<div class="rpg-mini" style="margin-bottom:4px">独立店面 · 先学打造专精，再用「装备书+材料+体力」打造；也可直接买成品</div>' +
      '<div class="rpg-craft-lv">打造专精 Lv.' + lv + (lv === 0 ? '（未学习）' : '（可做最高「' + pTierName(lv) + '」套）') + '</div>';
    var learnTxt = lv === 0 ? ('学习 · 🪙' + craft.cost) : ('升到 Lv.' + (lv + 1) + ' · 🪙' + (craft.cost * lv) + ' + ' + pTierName(lv) + '书×1');
    var maxed = lv >= 10;
    html += '<div class="rpg-forge-row"><span class="fr-n">' + craft.desc +
      (maxed ? ' · <b style="color:#ffb300">已满级</b>' : '') + '</span>' +
      '<button data-learn="' + cat.key + '"' + (maxed ? ' disabled' : '') + '>' + (maxed ? 'MAX' : learnTxt) + '</button></div>';
    craft.slots.forEach(function (slotKey) {
      var sl = pSlotByKey(slotKey);
      var tier = Math.max(1, lv || 1);
      var price = 60 + tier * 45;
      html += '<div class="rpg-goods">' +
        '<div class="rpg-goods-ic">' + sl.icon + '</div>' +
        '<div class="rpg-goods-info"><b>' + sl.name + '</b> <span class="rpg-shop-coin">🪙' + price + '</span>' +
        '<span class="rpg-mini">' + sl.desc + '</span></div>' +
        '<button class="rpg-buy" data-bgear="' + slotKey + '">购买</button></div>';
      var tiers = [];
      for (var t = 1; t <= (lv || 1); t++) tiers.push(t);
      if (tiers.length > 3) tiers = tiers.slice(-3);
      tiers.forEach(function (tt) {
        var bk = G.pEquipBooks[tt] || 0, mt = G.pEquipMats[tt] || 0;
        var can = bk >= P_FORGE_BOOK_COST && mt >= P_FORGE_MAT_COST && G.stamina.cur >= P_FORGE_STAMINA && tt <= lv;
        html += '<div class="rpg-forge-row"><span class="fr-n">🔨 ' + pTierName(tt) + sl.name +
          ' <span style="color:#9fc7c0">书' + bk + '/' + P_FORGE_BOOK_COST + ' 材' + mt + '/' + P_FORGE_MAT_COST + ' 力' + G.stamina.cur + '/' + P_FORGE_STAMINA + '</span></span>' +
          '<button data-forge="' + slotKey + ':' + tt + '"' + (can ? '' : ' disabled') + '>打造</button></div>';
      });
      if (!tiers.length) html += '<div class="rpg-mini" style="margin:2px 0 6px">学专精后解锁打造台</div>';
    });
    s.innerHTML = html;
    s.querySelectorAll('[data-learn]').forEach(function (b) {
      b.onclick = function () { learnCraft(b.getAttribute('data-learn')); };
    });
    s.querySelectorAll('[data-bgear]').forEach(function (b) {
      b.onclick = function () { buyPlayerGear(b.getAttribute('data-bgear')); };
    });
    s.querySelectorAll('[data-forge]').forEach(function (b) {
      b.onclick = function () {
        var a = b.getAttribute('data-forge').split(':');
        pForge(a[0], parseInt(a[1], 10));
      };
    });
  }
  // 把背包所有东西汇总成统一条目；每项 {type,key,name,icon,qty,desc,grade}
  // type: item(普通道具) / book(装备书,按品阶独立) / mat(材料,按品阶独立) / equip(成品装备)
  function bagEntries() {
    var list = [];
    // 只收录实际持有（qty>0）的条目，空格不进列表 → 背包自动紧凑排列，不留空位
    BAG_ITEMS.forEach(function (it) {
      var n = G.items[it.id] || 0;
      if (n <= 0) return;
      list.push({ type: 'item', key: it.id, name: it.name, icon: it.icon, qty: n, desc: it.desc, grade: 0 });
    });
    for (var g = 1; g <= 7; g++) {
      var bn = G.equipBooks[g] || 0;
      if (bn <= 0) continue;
      list.push({ type: 'book', key: 'book' + g, name: GRADE_NAME[g] + '装备书', icon: '📕',
                  qty: bn, grade: g,
                  desc: '打造' + GRADE_NAME[g] + '装备的配方。装备书×' + FORGE_BOOK_COST + ' + ' + GRADE_NAME[g] + '材料×' + EQUIP_MAT_COST + ' + 体力×' + EQUIP_STAMINA_COST + ' 可打造一件' + GRADE_NAME[g] + '装备。' });
    }
    for (var g2 = 1; g2 <= 7; g2++) {
      var mn = G.equipMats[g2] || 0;
      if (mn <= 0) continue;
      list.push({ type: 'mat', key: 'mat' + g2, name: GRADE_NAME[g2] + '材料', icon: '🔩',
                  qty: mn, grade: g2,
                  desc: GRADE_NAME[g2] + '锻造材料。配合' + GRADE_NAME[g2] + '装备书打造' + GRADE_NAME[g2] + '装备。' });
    }
    (G.equipInv || []).forEach(function (e) {
      var sl = EQUIP_SLOTS.find(function (s) { return s.key === e.slot; }) || EQUIP_SLOTS[0];
      list.push({ type: 'equip', key: e.id, name: e.name, icon: sl.icon, qty: 1, grade: e.grade,
                  desc: GRADE_NAME[e.grade] + ' · ' + sl.name + '装备 · ' + sl.desc + '<br>' + equipDesc(e) });
    });
    // 玩家装备体系（书/材料/成品），用 p 前缀复用 same 类型点击逻辑
    for (var pt = 1; pt <= 10; pt++) {
      var pbn = G.pEquipBooks[pt] || 0;
      if (pbn > 0) list.push({ type: 'book', key: 'pbook' + pt, name: pTierName(pt) + '装备书', icon: '📗',
        qty: pbn, grade: pt, desc: '打造玩家' + pTierName(pt) + '套装备的配方（人物装备，非幻兽）。' });
      var pmn = G.pEquipMats[pt] || 0;
      if (pmn > 0) list.push({ type: 'mat', key: 'pmat' + pt, name: pTierName(pt) + '材料', icon: '⚙️',
        qty: pmn, grade: pt, desc: pTierName(pt) + '打造材料，配合对应装备书打造人物装备。' });
    }
    (G.pEquipInv || []).forEach(function (e) {
      var psl = pSlotByKey(e.slot);
      list.push({ type: 'equip', key: 'p_' + e.id, name: e.name, icon: psl.icon, qty: 1, grade: e.tier,
                  desc: '【人物装备】' + pTierName(e.tier) + ' · ' + psl.name + ' · ' + pEquipDesc(e) +
                        '<br><span style="color:#9fc7c0">打开人物 → 装备格 → 选这件穿上</span>' });
    });
    return list;
  }
  function renderBag() {
    var s = $('rpgBag'); if (!s) return;
    var head = '<button class="rpg-px" title="关闭">×</button>' +
      '<h3>🎒 背包 <span class="rpg-shop-coin">🪙 ' + getCoin() + '</span>' +
      '<button id="rpgForgeEntry" class="rpg-forge-entry" title="用装备书+材料+体力打造装备">🔨 打造</button></h3>' +
      '<div class="rpg-bag-tabs">' + BAG_TABS.map(function (t) {
        return '<button data-bagtab="' + t.key + '" class="' + (bagTab === t.key ? 'on' : '') + '">' + t.name + '</button>';
      }).join('') + '</div>';
    // 按标签过滤
    var entries = bagEntries().filter(function (en) {
      if (bagTab === 'all') return true;
      if (bagTab === 'item') return en.type === 'item';
      if (bagTab === 'equip') return en.type === 'equip';
      if (bagTab === 'mat') return en.type === 'book' || en.type === 'mat';
      return true;
    });
    var totalPages = Math.max(1, Math.ceil(entries.length / BAG_PAGE_SIZE));
    if (bagPage >= totalPages) bagPage = totalPages - 1;
    var pageItems = entries.slice(bagPage * BAG_PAGE_SIZE, (bagPage + 1) * BAG_PAGE_SIZE);
    // 只渲染实际持有的条目，自动紧凑排列，不再补虚线空格
    var cells = pageItems.map(function (en) {
      var gTag = en.grade ? '<span class="cell-g" style="color:' + GRADE_COLOR[en.grade] + '">' + en.grade + '</span>' : '';
      return '<div class="rpg-cell has" data-btype="' + en.type + '" data-bkey="' + en.key + '" title="' + en.name + '（持有 ' + en.qty + '）">' +
        gTag + '<span class="rpg-cell-ic">' + en.icon + '</span><span class="rpg-cell-n">' + en.qty + '</span></div>';
    });
    if (!cells.length) {
      cells.push('<div class="rpg-bag-empty">' + (entries.length === 0 ? '这个分类还是空的<br><span>去打怪 / 商店 / 神秘商店获取物品</span>' : '这一页没有物品') + '</div>');
    }
    var pager = '<div class="rpg-bag-pager">' +
      '<button data-bagpage="-1"' + (bagPage <= 0 ? ' disabled' : '') + '>‹ 上一页</button>' +
      '<span>' + (bagPage + 1) + ' / ' + totalPages + ' 页</span>' +
      '<button data-bagpage="1"' + (bagPage >= totalPages - 1 ? ' disabled' : '') + '>下一页 ›</button></div>';
    s.innerHTML = head + '<div class="rpg-bag-grid">' + cells.join('') + '</div>' + pager;
    // 标签切换
    s.querySelectorAll('[data-bagtab]').forEach(function (b) {
      b.onclick = function () { bagTab = b.getAttribute('data-bagtab'); bagPage = 0; renderBag(); };
    });
    // 翻页
    s.querySelectorAll('[data-bagpage]').forEach(function (b) {
      b.onclick = function () { bagPage += parseInt(b.getAttribute('data-bagpage'), 10); renderBag(); };
    });
    // 打造入口
    var fe = $('rpgForgeEntry'); if (fe) fe.onclick = openForgePanel;
    // 格子点击
    s.querySelectorAll('[data-btype]').forEach(function (c) {
      c.onclick = function () {
        var type = c.getAttribute('data-btype'), key = c.getAttribute('data-bkey');
        var en = bagEntries().find(function (x) { return x.type === type && String(x.key) === key; });
        if (!en || en.qty <= 0) { toast('这格是空的'); return; }
        if (type === 'item') { onBagItemClick(en); return; }
        if (type === 'book' || type === 'mat') {
          showItemTip(en.icon, en.name, en.qty, en.desc); return;
        }
        if (type === 'equip') {
          var isPlayerGear = String(key).indexOf('p_') === 0 || String(key).indexOf('pbook') !== 0 && en.desc.indexOf('人物装备') >= 0;
          showItemTip(en.icon, en.name, 1, en.desc +
            (isPlayerGear ? '<br><span style="color:#9fc7c0">打开人物 → 装备格 → 选这件穿上</span>' :
             '<br><span style="color:#9fc7c0">打开幻兽 → 资质栏装备格 → 选这件穿上</span>'));
        }
      };
    });
  }
  // 普通道具点击： herb/dew 直接使用，energy 弹带使用按钮的浮框，其余弹详情
  function onBagItemClick(en) {
    var id = en.key, own = en.qty;
    if (id === 'herb') {
      var pet = teamPets()[0];
      var p3 = pet && pets3d.find(function (q) { return q.uid === pet.uid; });
      if (!p3) { toast('没有出战幻兽可以治疗'); return; }
      var heal = Math.max(1, Math.round(p3.maxHp * 0.4));
      p3.hp = Math.min(p3.maxHp, p3.hp + heal);
      if (pet) pet.hp = Math.round(p3.hp);
      G.items.herb--; persist(); renderBag();
      toast('🌿 ' + pet.name + ' 恢复 ' + heal + ' 点气血');
      return;
    }
    if (id === 'dew') {
      var mpPet = teamPets()[0];
      if (!mpPet) { toast('没有出战幻兽'); return; }
      var maxMp = petStat(mpPet).mp, gain = Math.max(1, Math.round(maxMp * 0.5));
      mpPet.mp = Math.min(maxMp, (mpPet.mp || 0) + gain);
      G.items.dew--; persist(); renderBag();
      toast('💧 ' + mpPet.name + ' 恢复 ' + gain + ' 点魔法');
      return;
    }
    if (id === 'energy') {
      showItemTip(en.icon, en.name, own, en.desc + '<br>恢复 100 点体力，每天限用 10 次。',
        '<button data-tipact="useEnergy">🧪 使用（+100 体力）</button>');
      window.__game.input.actions = window.__game.input.actions || {};
      window.__game.input.actions.useEnergy = function () { closeItemTip(); useEnergyPotion(); };
      return;
    }
    showItemTip(en.icon, en.name, own, en.desc);
  }
  var heroSubTab = 'info';   // info=个人信息 / show=个人展示 / equip=装备背包
  function renderHero() {
    var h = $('rpgHero'); if (!h) return;
    checkStaminaDaily();
    var pl = G.player, pst = playerStat(), curHp = pCurHp();
    var pre = playerStat(Object.assign({}, pl, { alloc: hPointsObj() }));
    var mpNow = pl.mp < 0 ? pst.mp : Math.max(0, Math.min(pl.mp, pst.mp));
    var expPct = pl.level >= MAX_PLAYER_LEVEL ? 100 : Math.round((pl.exp || 0) / pExpNeed(pl.level) * 100);
    function pv(diff, next) {
      return diff ? '<b class="rpg-preview" title="加点预览，确认后生效">' + (diff > 0 ? '+' : '') + diff + '→' + next + '</b>' : '';
    }
    function line(label, val, prev) {
      return '<div class="rhs-line"><span class="n">' + label + '</span><span class="v">' + val + (prev || '') + '</span></div>';
    }
    var usedPts = 0;
    P_POINT_KEYS.forEach(function (k) { usedPts += (pl.alloc[k] || 0); });
    var totalPts = (pl.level - 1) * 5;
    var wornCount = Object.values(pl.equips).filter(Boolean).length;
    var score = Math.round(pst.maxHp * 6 + pst.atk * 90 + pst.def * 70 + pst.spd * 45 + pst.spi * 55 + usedPts * 320);
    var statLines =
      line('等级', 'Lv.' + pl.level) +
      line('气血', curHp + '/' + pst.maxHp, pv(pre.maxHp - pst.maxHp, pre.maxHp)) +
      line('魔法', mpNow + '/' + pst.mp, pv(pre.mp - pst.mp, pre.mp)) +
      line('攻击', '' + pst.atk, pv(pre.atk - pst.atk, pre.atk)) +
      line('防御', '' + pst.def, pv(pre.def - pst.def, pre.def)) +
      line('速度', '' + pst.spd, pv(pre.spd - pst.spd, pre.spd)) +
      line('灵力', '' + pst.spi, pv(pre.spi - pst.spi, pre.spi)) +
      line('法伤', '' + pst.spi, pv(pre.spi - pst.spi, pre.spi)) +
      line('法防', '' + pst.fdef, pv(pre.fdef - pst.fdef, pre.fdef)) +
      line('体力', G.stamina.cur + '/' + G.stamina.max) +
      line('装备', wornCount + '/8 件') +
      line('经验', pl.level >= MAX_PLAYER_LEVEL ? '已满级' : ((pl.exp || 0) + '/' + pExpNeed(pl.level)));
    var free = hFreePoints(), dirty = hDirty();
    var allocRows = P_POINT_KEYS.map(function (k) {
      var v = hPoint(k), locked = v <= (pl.alloc[k] || 0);
      return '<div class="rpg-aline"><span class="al">' + P_ATTR_NAME[k] + '</span>' +
        '<span class="av">' + v + '</span>' +
        '<button data-halloc="' + k + ':1"' + (free <= 0 ? ' disabled' : '') + ' title="分配一点">+</button>' +
        '<button data-halloc="' + k + ':-1"' + (locked ? ' disabled' : '') + ' title="撤回本次加点，已确认的点不能退">−</button></div>';
    }).join('') + '<div class="rpg-pot">潜能 ' + free + ' 点</div>';
    // 左栏：8 格装备竖排，与参考图一致
    var slots = P_EQUIP_SLOTS.map(function (sl) {
      var e = pEquipById(pl.equips[sl.key]);
      return '<div class="rpg-eqslot' + (e ? ' has' : ' empty') + '" data-pslot="' + sl.key + '" title="' +
        (e ? esc(e.name + ' · ' + pEquipDesc(e)) : sl.name + '（空，点击提示）') + '">' +
        (e ? '<span class="eq-g">' + e.tier + '套</span>' : '') +
        (e ? sl.icon : '<span class="eq-q">?</span>') + '<span class="eq-lab">' + sl.name + '</span></div>';
    }).join('');
    // 右栏：页签切换「属性 / 展示 / 装备背包」
    var rightBody;
    if (heroSubTab === 'equip') {
      var inv = (G.pEquipInv || []).slice().reverse();
      var bagHtml = !inv.length
        ? '<div class="rgg-empty">还没有人物装备<br>去「武器店 / 服装店 / 饰品店」购买或打造</div>'
        : inv.map(function (e) {
            var isWorn = pl.equips[e.slot] === e.id, sl = pSlotByKey(e.slot);
            return '<div class="rpg-hero-bagrow"><span class="hrb-ic">' + sl.icon + '</span>' +
              '<span class="hrb-n" title="' + esc(e.name + ' · ' + pEquipDesc(e)) + '">' + esc(e.name) +
              (isWorn ? '（穿戴中）' : '') + '</span>' +
              '<button data-pwear="' + e.id + '">' + (isWorn ? '脱下' : '穿戴') + '</button></div>';
          }).join('');
      rightBody = '<div class="rpg-hero-bagbox"><div class="rha-t">玩家装备背包（' + (G.pEquipInv || []).length + ' 件）</div>' + bagHtml + '</div>';
    } else if (heroSubTab === 'show') {
      rightBody = '<div class="rpg-hero-statlist">' +
        line('战斗定位', '独立参战') +
        line('角色身份', '乡下养虫少年') +
        line('已穿戴', wornCount + '/8 件') +
        line('打造专精', (G.player.craft.weapon || 0) + '/' + (G.player.craft.cloth || 0) + '/' + (G.player.craft.jewelry || 0)) +
        line('携带幻兽', (G.pets || []).length + '/8 只') +
        line('潜能', free + ' 点') +
        '</div><div class="rgg-tip">中心人物与幻兽分开出战；人物装备与幻兽装备互不通用。</div>';
    } else {
      rightBody = '<div class="rpg-hero-statlist">' + statLines + '</div>' +
        '<div class="rpg-hero-alloc"><div class="rha-t">五维加点 <span style="color:#c62828">潜能 ' + free + ' 点</span></div>' +
        allocRows + '</div>';
    }
    var tabs = [['info', '个人信息'], ['show', '个人展示'], ['equip', '装备背包']].map(function (t) {
      return '<button data-hsub="' + t[0] + '" class="' + (heroSubTab === t[0] ? 'on' : '') + '">' + t[1] + '</button>';
    }).join('');
    var html =
      '<div class="rpg-hero-shell">' +
        '<div class="rpg-hero-top">' +
          '<div class="rht-title">角色</div>' +
          '<div class="rpg-hero-tabs">' + tabs + '</div>' +
          '<button class="wt-x" id="rpgHeroX" title="关闭">×</button>' +
        '</div>' +
        '<div class="rpg-hero-main">' +
          '<div class="rpg-hero-equip"><div class="rhe-t">装 备</div>' + slots + '</div>' +
          '<div class="rpg-hero-stage">' +
            '<div class="rhs-glow"></div>' +
            '<span class="rhs-lv">Lv.' + pl.level + '</span>' +
            '<span class="rhs-tag">养虫达人</span>' +
            '<div class="rhs-portrait">🧑‍🌾</div>' +
            '<div class="rhs-name">乡下养虫少年 · 独立参战</div>' +
            '<div class="rhs-emblems"><i>⚔️</i><i>🛡️</i><i>💨</i><i>🔮</i></div>' +
          '</div>' +
          '<div class="rpg-hero-info">' +
            '<div class="rpg-hero-score">' +
              '<span class="sc-vip">VIP0</span><span class="sc-lv">Lv.' + pl.level + '</span>' +
              '<div class="sc-sum">属性评分：' + score.toLocaleString('zh-CN') + ' · 已分配 ' + usedPts + '/' + totalPts + '</div>' +
            '</div>' +
            rightBody +
          '</div>' +
        '</div>' +
        '<div class="rpg-hero-bottom">' +
          '<button id="rpgHeroHeal" class="alt">回满血蓝</button>' +
          '<button data-hsub="equip">我的衣柜</button>' +
          '<button id="rpgHeroAllocConfirm"' + (dirty ? '' : ' disabled') + '>' + (dirty ? '确定加点' : '属性已生效') + '</button>' +
        '</div>' +
      '</div>';
    h.innerHTML = html;
    $('rpgHeroX').onclick = closeHero;
    $('rpgHeroHeal').onclick = function () { pHealFull(); persist(); renderHero(); toast('气血与魔法已回满'); };
    h.querySelectorAll('[data-hsub]').forEach(function (b) {
      b.onclick = function () { heroSubTab = b.getAttribute('data-hsub'); renderHero(); };
    });
    h.querySelectorAll('[data-halloc]').forEach(function (b) {
      b.onclick = function () {
        var a = b.getAttribute('data-halloc').split(':');
        hAllocDelta(a[0], parseInt(a[1], 10));
      };
    });
    var confirm = $('rpgHeroAllocConfirm'); if (confirm) confirm.onclick = hConfirmAlloc;
    h.querySelectorAll('[data-pwear]').forEach(function (b) {
      b.onclick = function () { wearPlayerEquip(b.getAttribute('data-pwear')); };
    });
    h.querySelectorAll('[data-pslot]').forEach(function (b) {
      b.onclick = function () { unwearPlayerEquip(b.getAttribute('data-pslot')); };
    });
  }
  function wearPlayerEquip(id) {
    var e = pEquipById(id); if (!e) return;
    var pl = G.player;
    if (pl.equips[e.slot] === id) { // 再点一次脱下
      pl.equips[e.slot] = null; toast('已脱下 ' + e.name);
    } else {
      pl.equips[e.slot] = id; toast('已穿戴 ' + e.name + '（' + pEquipDesc(e) + '）');
    }
    var oldMax = playerFighter ? playerFighter.maxHp : 0;
    var ns = playerStat();
    if (playerFighter) {
      var ratio = oldMax > 0 ? playerFighter.hp / oldMax : 1;
      playerFighter.maxHp = ns.maxHp;
      playerFighter.hp = Math.min(ns.maxHp, Math.max(1, Math.round(ns.maxHp * ratio)));
    }
    G.player.hp = Math.min(ns.maxHp, Math.max(1, pCurHp()));
    persist(); renderHero();
  }
  function unwearPlayerEquip(slotKey) {
    var pl = G.player, id = pl.equips[slotKey];
    if (!id) { toast('这个格是空的，去商店买或打造'); return; }
    var e = pEquipById(id);
    pl.equips[slotKey] = null;
    var ns = playerStat();
    if (playerFighter) { playerFighter.maxHp = ns.maxHp; playerFighter.hp = Math.min(playerFighter.hp, ns.maxHp); }
    G.player.hp = Math.min(pCurHp(), ns.maxHp);
    persist(); renderHero();
    if (e) toast('已脱下 ' + e.name);
  }
  // 上阵 / 下阵：每只幻兽按自己的 active 标记独立控制，不再靠数组位置顶替
  function toggleTeam(uid) {
    var pet = G.pets.find(function (x) { return x.uid === uid; });
    if (!pet) return;
    if (pet.active) {
      var p3 = pets3d.find(function (p) { return p.uid === uid; });
      if (p3) pet.hp = Math.max(0, Math.round(p3.hp));  // 记住下阵时的血量，待命时显示
      pet.active = false;
      toast(pet.name + ' 已下阵');
    } else {
      if (teamPets().length >= TEAM_SIZE) {
        toast('出战已满 ' + TEAM_SIZE + ' 只，请先下阵一只');
        return;
      }
      if (!canDeployPet(pet)) {
        toast(pet.name + ' Lv.' + pet.level + ' 高于角色 Lv.' + G.player.level + ' 超过 ' + PET_OVERLEVEL_LIMIT + ' 级，不能出征');
        return;
      }
      pet.active = true;
      toast(pet.name + ' 已上阵');
    }
    persist(); syncTeamMeshes(); renderPanel(); renderBag();
  }
  function doBook(uid) {
    if (G.items.book <= 0) { toast('技能书用完了'); return; }
    var pet = G.pets.find(function (x) { return x.uid === uid; });
    if (!pet) return;
    G.items.book--;
    // 严格按技能归属类型过滤：主动技能只能打在对应类型的幻兽上，被动技能通用
    var allowed = SKILLS.filter(function (s) { return canPetLearn(pet, s); });
    var pool = allowed.filter(function (s) { return (pet.skills || []).indexOf(s.id) < 0; });
    if (!pool.length) pool = allowed;   // 该类技能已学全，允许覆盖同类
    var pick = pool[Math.floor(Math.random() * pool.length)];
    var replaced = null;
    if ((pet.skills || []).length >= petStat(pet).slot) {
      var i = Math.floor(Math.random() * pet.skills.length);
      replaced = skillById(pet.skills[i]).name;
      pet.skills[i] = pick.id;
    } else {
      pet.skills = pet.skills || []; pet.skills.push(pick.id);
    }
    persist(); renderPanel(); renderBag();
    toast(replaced ? ('打书成功！' + replaced + ' 被覆盖 → ' + pick.name) : ('学会新技能：' + pick.name));
  }

  /* ============================ 启动 ============================ */
  function start() {
    // 优先取统一门面；旧桥 __scene3d 仅作兼容回退
    api = sceneApi() || window.__scene3d;
    if (!api) { setTimeout(start, 120); return; }
    entityApi = (api.entity) || {
      add: api.addEntity, remove: api.removeEntity,
      project: api.projectToScreen, face: api.faceCamera
    };
    settlePendingExp();   // 补结算历史存档堆积的经验，修复"经验满不升级"
    enforceDeployLevel(); // 历史档里高于角色 10 级的幻兽直接下阵
    initPlayerFighter();  // 玩家独立战斗单位：血量/血条初始化
    labelGlobalUntil = Date.now() + LABEL_SHOW_MS;   // 登录/刷新后头顶标签亮 5 秒
    buildUI();
    syncTeamMeshes();
    SUPPLIES.forEach(function (s) { supplyMeshes.push(makeSupplyMesh(s)); });
    DUNGEONS.forEach(function (dg) { portalMeshes.push(makePortalMesh(dg)); });
    STORE_NPCS.forEach(function (sn) { storeNpcMeshes.push(makeStoreNpcMesh(sn)); });
    for (var i = 0; i < 4; i++) spawnBoss();
    setInterval(function () {
      if (!scene || currentDungeon) return;   // 副本中禁止野外补刷，副本怪物数量由波次严格控制
      var alive = bosses.filter(function (b) { return !b.dead && b.tier === 'wild'; }).length;
      if (alive < 4) spawnBoss();
    }, 6000);
    setInterval(function () {
      var capBtn = $('rpgCapture'); if (!capBtn) return;
      var nearDrop = drops.find(function (d) { return d.near; });
      capBtn.style.display = (nearDrop && !cap) ? 'block' : 'none';
      // 捕捉按钮上显示剩余时间，提醒玩家幻兽即将离开
      if (nearDrop && nearDrop.expireAt) {
        var left = Math.max(0, nearDrop.expireAt - Date.now());
        var mm = Math.floor(left / 60000), ss = Math.floor((left % 60000) / 1000);
        capBtn.textContent = '🕸 捕捉 ' + mm + ':' + String(ss).padStart(2, '0');
      } else {
        capBtn.textContent = '🕸 捕捉幻兽';
      }
      // 副本内常驻「退出副本」按钮：只要进了副本就显示，随时可点回主城
      var eb = $('rpgExitDungeon');
      if (eb) {
        eb.style.display = currentDungeon ? 'block' : 'none';
        var cur = currentDungeon ? DUNGEONS.find(function (d) { return d.id === currentDungeon; }) : null;
        eb.textContent = '🏠 退出副本' + (cur ? '·' + cur.name.split('·')[0] : '');
      }
      // 场景传送门：主城中靠近传送门时显示"进入副本"按钮
      var pb = $('rpgPortal');
      if (pb) {
        if (currentDungeon || !api) { pb.style.display = 'none'; nearPortalId = null; }
        else {
          var pp = api.getPlayer(), found = null;
          portalMeshes.forEach(function (pm) {
            var dx = pp.x - pm.dg.city.x, dz = pp.z - pm.dg.city.z;
            if (dx * dx + dz * dz < (4 * T) * (4 * T)) found = pm.dg;
          });
          nearPortalId = found ? found.id : null;
          pb.style.display = found ? 'block' : 'none';
          if (found) pb.textContent = '🌀 进入 ' + found.name.split('·')[0];
        }
      }
      // 场景店面 NPC：靠近显示"进入店面"，招牌朝向相机
      var sb = $('rpgStoreNpcBtn');
      if (sb) {
        if (currentDungeon || !api) { sb.style.display = 'none'; nearStoreNpc = null; }
        else {
          var sp2 = api.getPlayer(), snf = null;
          storeNpcMeshes.forEach(function (sm) {
            var dx = sp2.x - sm.sn.x, dz = sp2.z - sm.sn.z;
            if (dx * dx + dz * dz < (4 * T) * (4 * T)) snf = sm.sn;
          });
          nearStoreNpc = snf;
          sb.style.display = snf ? 'block' : 'none';
          if (snf) sb.textContent = '💬 与 ' + snf.npc + ' 对话';
        }
      }
    }, 200);
    // 功能栏/小地图显隐由宿主可见性事件驱动，不再轮询 #mainScreen
    uiBridge().onVisibility(function (vis) {
      var bar = $('rpgFnBar'); if (bar) bar.style.display = vis ? 'flex' : 'none';
      var mm = $('rpgMinimap'); if (mm) mm.style.display = vis ? 'block' : 'none';
      if (!vis) {
        var p = $('rpgPanel'); if (p) p.classList.add('hidden'); closeDetail();
      }
    });
    // 跨天补满体力：游戏开着过零点也能自动恢复
    setInterval(function () {
      if (checkStaminaDaily()) { renderHero(); renderShop(); toast('🌅 新的一天，体力已补满 ' + G.stamina.cur + '/' + G.stamina.max); }
      checkMysteryRefresh();
    }, 15000);
    // 繁殖蛋倒计时：面板可见时每秒刷新（真实时间，离线期间照走，回来按 hatchAt 判定）
    setInterval(function () {
      var b = $('rpgBreed');
      if (b && !b.classList.contains('hidden')) renderBreed();
      if (G.eggs && G.eggs.some(function (e) { return Date.now() >= e.hatchAt && !e._notified; })) {
        G.eggs.forEach(function (e) { if (Date.now() >= e.hatchAt) e._notified = true; });
        toast('🥚 有幻兽蛋孵化完成，去繁殖面板看看');
      }
    }, 1000);
    requestAnimationFrame(loop);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  /* ---------------- 调试/自动化接口 ---------------- */
  window.__rpg = {
    getState: function () { return JSON.parse(JSON.stringify(G)); },
    debugConsistency: function () {
      var s = gameState();
      return s ? s.consistency() : { ok: false, reason: '门面未就绪' };
    },
    debugInfo: function () { return { speciesCount: SPECIES.length, speciesIds: SPECIES.map(function (s) { return s.id; }) }; },
    /* ---- 玩家成长 / 装备 / 店面 / 战斗 调试接口 ---- */
    debugPlayer: function () {
      var st = playerStat();
      return { level: G.player.level, exp: G.player.exp, expNeed: pExpNeed(G.player.level),
               hp: pCurHp(), maxHp: st.maxHp, mp: st.mp, atk: st.atk, def: st.def, spd: st.spd, spi: st.spi,
               freePoints: pFreePoints(), alloc: JSON.parse(JSON.stringify(G.player.alloc)),
               equips: JSON.parse(JSON.stringify(G.player.equips)), craft: JSON.parse(JSON.stringify(G.player.craft)),
               tier: pTierOfLevel(G.player.level) };
    },
    debugAddPlayerExp: function (n) { var u = addPlayerExp(n || 0); persist(); renderHero(); return { ups: u, level: G.player.level }; },
    debugAlloc: function (k, n) { return allocPoint(k, n); },
    debugSetStamina: function (n) { G.stamina.cur = n || 10000; G.stamina.max = Math.max(G.stamina.max, G.stamina.cur); persist(); return G.stamina.cur; },
    debugGivePlayerMat: function (tier, book, mat) {
      G.pEquipBooks[tier] = (G.pEquipBooks[tier] || 0) + (book || 0);
      G.pEquipMats[tier] = (G.pEquipMats[tier] || 0) + (mat || 0);
      persist(); renderBag(); renderStore();
      return { book: G.pEquipBooks[tier], mat: G.pEquipMats[tier] };
    },
    debugLearnCraft: function (key, lv, free) {
      G.player.craft[key] = lv || 1;
      if (free !== false) { var w = wallet(); if (w && w.get && typeof w.add === 'function') w.add(100000); }
      persist(); renderStore(); return G.player.craft[key];
    },
    debugForgePlayer: function (slot, tier) { pForge(slot, tier); return (G.pEquipInv || []).slice(-1)[0]; },
    debugWearPlayer: function (id) { wearPlayerEquip(id); return JSON.parse(JSON.stringify(G.player.equips)); },
    debugPlayerFighter: function () {
      return playerFighter ? { hp: Math.round(playerFighter.hp), maxHp: playerFighter.maxHp, down: playerFighter.down } : null;
    },
    debugHurtPlayer: function (n) { hurtPlayer(n || 1); updateBars(performance.now()); return this.debugPlayerFighter(); },
    debugHealPlayer: function () { pHealFull(); if (playerFighter) { playerFighter.hp = playerFighter.maxHp; playerFighter.down = false; } persist(); return this.debugPlayerFighter(); },
    debugMystery: function () { return JSON.parse(JSON.stringify(G.mystery.items || [])); },
    debugRerollMystery: function () { rollMystery(); return JSON.parse(JSON.stringify(G.mystery.items || [])); },
    // 掉落/价格规则查询：tier 越高掉率越低、神秘商店价格越高
    debugDropRule: function () {
      var out = [];
      for (var t = 1; t <= 10; t++) {
        out.push({ tier: t, name: pTierName(t),
          bookChance: +pDropChance(t, 'book').toFixed(3),
          matChance: +pDropChance(t, 'mat').toFixed(3),
          mystBookPrice: pMystPrice(t, 'book'), mystMatPrice: pMystPrice(t, 'mat') });
      }
      return out;
    },
    renderStore: renderStore,
    renderHero: renderHero,
    // 繁殖调试：给一对同种同星公母 / 产蛋 / 把蛋孵化时间改到当前（测试用）
    debugBreedPair: function (sid, star) {
      sid = sid || 'cai_shui'; star = star || 3;
      var a = G.uidSeq++, b = G.uidSeq++;
      G.pets.push({ uid: a, sid: sid, name: findSpecies(sid).name, star: star, skills: [initialSkillBySid(sid)], level: 1, exp: 0, mp: -1, qualitySeed: .5, active: false, sex: 'M', breedAt: 0 });
      G.pets.push({ uid: b, sid: sid, name: findSpecies(sid).name, star: star, skills: [initialSkillBySid(sid)], level: 1, exp: 0, mp: -1, qualitySeed: .5, active: false, sex: 'F', breedAt: 0 });
      persist(); renderPanel();
      return { male: a, female: b };
    },
    debugBreed: breed,
    debugHatchNow: function () { G.eggs.forEach(function (e) { e.hatchAt = Date.now(); }); persist(); },
    getEggs: function () { return JSON.parse(JSON.stringify(G.eggs)); },
    debugDropTTL: function () { return drops.map(function (d) { return { star: d.star, sid: d.sp.id, expireAt: d.expireAt }; }); },
    debugExpireDrops: function () { drops.forEach(function (d) { d.expireAt = Date.now() - 1; }); },
    debugDungeons: function () { return DUNGEONS.map(function (d) { return { id: d.id, name: d.name, region: d.region, lv: d.lv, diff: d.diff, daily: d.daily }; }); },
    enterDungeon: enterDungeon,
    exitDungeon: exitDungeon,
    getDungeon: function () { return currentDungeon; },
    getDungeonScene: function () { return (api && typeof api.getDungeonScene === 'function') ? api.getDungeonScene() : null; },
    closeAllPanels: closeAllPanels,
    openCodex: openCodex,
    closeCodex: closeCodex,
    renderRpgCodex: renderRpgCodex,
    openSocial: openSocial,
    closeSocial: closeSocial,
    openSect: openSect,
    closeSect: closeSect,
    debugSectState: function () {
      sectEnsureDaily();
      return { id: G.sect.id, name: (findSect(G.sect.id) || {}).name || null, day: G.sect.day,
               total: G.sect.tasks.length, claimed: G.sect.tasks.filter(function (t) { return t.claimed; }).length,
               doneTotal: G.sect.doneTotal, tasks: G.sect.tasks.map(function (t) {
                 return { id: t.id, type: t.type, name: t.name, progress: t.progress, target: t.target, claimed: t.claimed };
               }) };
    },
    debugJoinSect: joinSect,
    debugSectProgress: function (type, n) { return sectProgress(type, n); },
    debugSectClaimReady: sectClaimReady,
    debugSectResetDaily: function () { G.sect.day = ''; G.sect.tasks = []; sectEnsureDaily(); return G.sect.tasks.length; },
    debugSetPetLevel: function (uid, lv) {
      var pet = G.pets.find(function (x) { return x.uid === uid; }); if (!pet) return null;
      pet.level = Math.max(1, Math.min(MAX_LEVEL, Math.round(lv || 1))); pet.exp = 0;
      enforceDeployLevel(); persist(); renderPanel();
      return { uid: pet.uid, level: pet.level, active: !!pet.active };
    },
    debugLevelRules: function () {
      return { petMax: MAX_LEVEL, playerMax: MAX_PLAYER_LEVEL, overlevelLimit: PET_OVERLEVEL_LIMIT,
               playerLevel: G.player.level, deployable: G.pets.filter(canDeployPet).length };
    },
    debugCityNpcs: function () { return STORE_NPCS.map(function (s) { return { id: s.id, kind: s.kind, name: s.name, npc: s.npc, x: s.x, z: s.z }; }); },
    debugNpcScale: function () {
      return storeNpcMeshes.map(function (m) {
        return { id: m.sn.id, humanH: m.group.userData.humanH,
                 signSize: m.group.userData.signSize, ringOuterR: m.group.userData.ringOuterR };
      });
    },
    spawnBoss: spawnBoss,
    killAll: function () { bosses.forEach(function (b) { if (!b.dead) killBoss(b); }); },
    addItems: function (n) { G.items.net += n || 5; G.items.book += n || 5; G.items[PERFECT_ITEM] += n || 1; persist(); renderPanel(); renderShop(); renderBag(); },
    debugGiveEquip: function (kind, grade, n) {
      if (kind === 'book') G.equipBooks[grade] = (G.equipBooks[grade] || 0) + (n || 1);
      if (kind === 'mat') G.equipMats[grade] = (G.equipMats[grade] || 0) + (n || 1);
      persist(); renderBag();
    },
    debugMakeGear: function (slot, grade) {
      var e = makeEquip(slot || 'str', grade || 1);
      G.equipInv.push(e); persist();
      if (detailUid != null) renderDetail();
      return e.id;
    },
    shopConfig: function () { return SHOP; },
    buyItem: buyItem,
    getCoin: getCoin,
    renderBag: renderBag,
    debugDrops: function () { return drops.map(function (d) { return { x: d.x, z: d.z, star: d.star, near: d.near }; }); },
    debugBosses: function () { return bosses.map(function (b) { return { x: b.x, z: b.z, star: b.star, hp: b.hp,
      dead: b.dead, tier: b.tier, wave: b.wave, capturable: b.capturable, size: b.vis.size, level: b.level }; }); },
    debugWave: function () {
      var dg = DUNGEONS.find(function (d) { return d.id === currentDungeon; });
      return { dungeon: currentDungeon, wave: currentWave, totalWaves: dg ? dg.waves.length : 0,
               alive: waveAliveCount(), delay: waveClearDelay, cleared: waveClearedFor === currentDungeon && !!currentDungeon };
    },
    debugSnapPets: snapPetsToPlayer,
    debugPetTeleportR: PET_TELEPORT_R,
    debugSpawnWave: function (idx) { var dg = DUNGEONS.find(function (d) { return d.id === currentDungeon; }); return dg ? spawnWave(dg, idx == null ? currentWave : idx) : 0; },
    // 测试钩子：击杀指定分级的首只活怪 / 清空当前波 / 跳到指定波
    debugKillTier: function (tier) {
      var t = bosses.find(function (b) { return !b.dead && b.tier === tier; });
      if (!t) return false;
      killBoss(t); return true;
    },
    debugClearWave: function () {
      var n = 0;
      bosses.slice().forEach(function (b) { if (!b.dead && b.wave === currentWave) { killBoss(b); n++; } });
      return n;
    },
    debugGotoWave: function (idx) {
      var dg = DUNGEONS.find(function (d) { return d.id === currentDungeon; });
      if (!dg || !dg.waves[idx]) return false;
      bosses.slice().forEach(function (b) { if (entityApi) entityApi.remove(b.vis.group); if (b.bar && b.bar.el) b.bar.el.remove(); });
      bosses.length = 0; waveClearDelay = -1; currentWave = idx;
      return spawnWave(dg, idx);
    },
    debugPets: function () {
      return pets3d.map(function (p) {
        return { uid: p.uid, hp: Math.round(p.hp), maxHp: p.maxHp, down: p.down, state: p.state,
                 size: p.vis.size, x: Math.round(p.vis.group.position.x), z: Math.round(p.vis.group.position.z) };
      });
    },
    debugCity: function (x, z) { return { inCity: inCity(x, z), name: cityName(x, z) }; },
    // 测试钩子：查看环绕队形在任意时刻的位置，以及任意星级的五角星 SVG
    debugOrbit: function (t) {
      var pp = api.getPlayer(), out = [];
      for (var i = 0; i < TEAM_SIZE; i++) out.push(orbitPos(i, TEAM_SIZE, t || 0, pp.x, pp.z));
      return out;
    },
    debugStar: function (n) { return starGlyph(n, 20); },
    // 测试钩子：查看任意等级/星级的幻兽面板（不改存档）
    debugStat: function (lv, star, sid, alloc) {
      var p = { sid: sid || SPECIES[0].id, star: star || 3, level: lv || 1, qualitySeed: 0.5 };
      if (alloc && typeof alloc === 'object') p.alloc = alloc;   // 传自定义加点验证收益公式
      var st = petStat(p);
      return { level: st.level, type: st.type, growth: st.growth, maxHp: st.maxHp, mp: st.mp,
               atk: st.atk, def: st.def, spi: st.spi, fdef: st.fdef, spd: st.spd,
               quality: st.quality, points: st.points, expNeed: expNeed(st.level) };
    },
    debugGrantExp: function (uid, n) {
      var pet = G.pets.find(function (x) { return x.uid === uid; }); if (!pet) return null;
      var before = pet.level, ups = addExp(pet, n || 0); persist(); renderPanel();
      if (detailUid != null) renderDetail();
      return { before: before, after: pet.level, ups: ups, exp: pet.exp, free: freePoints(pet) };
    },
    debugLabels: function () {
      updateBars(performance.now());   // 强制刷新一帧，绕过无头浏览器 rAF 限制
      var shown = 0, total = 0;
      document.querySelectorAll('.rpg-bar').forEach(function (b) { total++; if (b.style.display !== 'none') shown++; });
      return { shown: shown, total: total, globalUntil: labelGlobalUntil, now: Date.now() };
    },
    debugHideLabels: function () { labelGlobalUntil = 0; },
    debugHitLabel: function (uid) {
      var p3 = pets3d.find(function (q) { return q.uid === uid; });
      if (p3) p3.labelUntil = Date.now() + LABEL_SHOW_MS;
      return !!p3;
    },
    debugExp: function (uid) {
      var pet = G.pets.find(function (x) { return x.uid === uid; }); if (!pet) return null;
      return { level: pet.level, exp: pet.exp, need: expNeed(pet.level),
               overflow: (pet.exp || 0) >= expNeed(pet.level), free: freePoints(pet) };
    },
    // 模拟异常存档：直接把经验写成溢出（不走 addExp），用来验证渲染前兜底结算
    debugForceOverflow: function (uid, amount) {
      var pet = G.pets.find(function (x) { return x.uid === uid; }); if (!pet) return null;
      pet.exp = expNeed(pet.level) + (amount || 10);
      return { level: pet.level, exp: pet.exp, need: expNeed(pet.level) };
    },
    debugSkill: function (uid) {
      var pet = G.pets.find(function (x) { return x.uid === uid; }); if (!pet) return null;
      var p3 = pets3d.find(function (q) { return q.uid === uid; });
      var st = petStat(pet);
      return { mp: pet.mp, maxMp: st.mp, mode: pet.mode || 'skill',
               skills: (pet.skills || []).map(function (id) {
                 var s = skillById(id);
                 return { id: s.id, grade: s.grade, kind: s.kind, cd: s.cd, cost: s.cost, power: s.power };
               }),
               cdMap: p3 ? JSON.parse(JSON.stringify(p3.cdMap || {})) : null,
               atk: st.atk, def: st.def, spd: st.spd };
    },
    debugGrantSkill: function (uid, id) {
      var pet = G.pets.find(function (x) { return x.uid === uid; }); if (!pet) return null;
      pet.skills = pet.skills || [];
      if (pet.skills.indexOf(id) < 0) pet.skills.push(id);
      persist(); renderPanel(); if (detailUid != null) renderDetail();
      return pet.skills.slice();
    },
    // 技能归属规则自测：返回每个技能的归属类型、被动是否通用、以及各类型幻兽能否学习
    debugSkillRule: function () {
      return {
        skills: SKILLS.map(function (s) {
          return { id: s.id, name: s.name, kind: s.kind, elem: s.elem, type: s.type, owner: skillOwnerType(s) };
        }),
        petTypes: ['cai_shui', 'ting_shui', 'dujiao', 'xishuai'].map(function (sid) {
          var sp = findSpecies(sid);
          var fake = { sid: sid };
          return { sid: sid, name: sp.name, elem: elemOf(sp.shape), type: petType(fake), initial: initialSkillBySid(sid) };
        }),
        can: function (sid, skillId) { return canPetLearn({ sid: sid }, skillById(skillId)); }
      };
    },
    debugKillFirst: function () {
      var b = bosses.find(function (x) { return !x.dead; }); if (!b) return null;
      var coinBefore = getCoin(), itemBefore = JSON.parse(JSON.stringify(G.items));
      killBoss(b);
      return { coinBefore: coinBefore, coinAfter: getCoin(),
               itemBefore: itemBefore, itemAfter: JSON.parse(JSON.stringify(G.items)), bossKills: G.bossKills };
    },
    // 测试：注入“经验溢出但未升级”的旧档状态，再跑结算，验证修复
    debugSettle: function () {
      if (!G.pets.length) return null;
      var p = G.pets[0];
      p.level = 1; p.exp = 1000;
      var before = { level: p.level, exp: p.exp };
      settlePendingExp();
      return { before: before, after: { level: p.level, exp: p.exp } };
    },
    debugPoints: function (uid) {
      var pet = G.pets.find(function (x) { return x.uid === uid; }); if (!pet) return null;
      var st = petStat(pet);
      return { level: pet.level, alloc: JSON.parse(JSON.stringify(st.points)), free: freePoints(pet),
               maxHp: st.maxHp, atk: st.atk, def: st.def, spd: st.spd };
    },
    debugAllocate: function (uid, key, delta) {
      var ok = allocatePoint(uid, key, delta);
      var pet = G.pets.find(function (x) { return x.uid === uid; });
      return { ok: ok, alloc: pet ? JSON.parse(JSON.stringify(petPoints(pet))) : null,
               free: pet ? freePoints(pet) : null };
    },
    // 加点草稿探针：验证「+/- 不改正式属性，点确定才生效」
    debugDraft: function (uid) {
      var pet = G.pets.find(function (x) { return x.uid === uid; }); if (!pet) return null;
      return { draft: JSON.parse(JSON.stringify(draftPoints(pet))), live: JSON.parse(JSON.stringify(petPoints(pet))),
               dirty: draftDirty(pet), free: draftFree(pet), atk: petStat(pet).atk };
    },
    debugDraftChange: function (uid, key, delta) {
      var ok = changeDraft(uid, key, delta);
      var pet = G.pets.find(function (x) { return x.uid === uid; });
      return { ok: ok, draft: pet ? JSON.parse(JSON.stringify(draftPoints(pet))) : null,
               live: pet ? JSON.parse(JSON.stringify(petPoints(pet))) : null,
               dirty: pet ? draftDirty(pet) : null, atk: pet ? petStat(pet).atk : null };
    },
    debugDraftCommit: function (uid) {
      var ok = commitDraft(uid);
      var pet = G.pets.find(function (x) { return x.uid === uid; });
      return { ok: ok, live: pet ? JSON.parse(JSON.stringify(petPoints(pet))) : null,
               free: pet ? freePoints(pet) : null, atk: pet ? petStat(pet).atk : null };
    },
    // 测试钩子：让前 n 只宠倒下（n>=5 触发全灭回城）；-1 表示全部打残但留一口气
    debugDown: function (n) {
      if (n === -1) { pets3d.forEach(function (p) { p.hp = 1; }); return; }
      pets3d.slice(0, Math.min(n, pets3d.length)).forEach(function (p) { p.hp = 0; p.down = true; p.target = null; });
    },
    captureAt: function (i) {
      var d = drops[i || 0]; if (!d) return false;
      var pp = api.getPlayer(); d.x = pp.x; d.z = pp.z; d.near = true; doCapture(); return true;
    },
    // 捕捉小游戏自动化：瞬间把光标移到判定区中心并点击 N 次
    autoCapture: function () {
      if (!cap) return false;
      cap.pos = cap.zoneX + cap.cfg.zone / 2;
      cap.drawPos = cap.pos;   // 判定基于渲染位置，测试钩子同步设置
      hitCapture();
      return true;
    },
    // 返回当前捕捉面板状态，用于验证判定边界
    debugCap: function () {
      if (!cap) return null;
      return { star: cap.d.star, zoneX: cap.zoneX, zone: cap.cfg.zone,
               need: cap.cfg.need, tries: cap.cfg.tries, hits: cap.hits,
               triesUsed: cap.tries, pos: cap.pos, drawPos: cap.drawPos, tol: cap.cfg.zone * HIT_TOLERANCE,
               reactWindow: REACT_WINDOW, histLen: cap.hist ? cap.hist.length : 0 };
    },
    config: function () { return { CITIES: CITIES, SUPPLIES: SUPPLIES, CAPTURE: CAPTURE,
                                   TEAM_SIZE: TEAM_SIZE, FORMATION: FORMATION, HOME_CITY: HOME_CITY }; }
  };
})();
