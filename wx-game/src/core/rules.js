/* 养虫记 v4 冻结规则 — INV-4：与 prototype-full.html 逐项一致，不在此文件改玩法 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.YCJ_Rules = factory();
})(typeof GameGlobal !== 'undefined' ? GameGlobal : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  var GRADES = ['凡品', '良品', '上品', '珍品', '极品', '异品', '神品'];
  var WEATHERS = ['晴', '多云', '雾', '雨', '夜'];
  var NETS = [{ id: 0, name: '竹网', cap: 2, cost: 0 }, { id: 1, name: '藤网', cap: 4, cost: 60 }, { id: 2, name: '大师网', cap: 6, cost: 180 }];
  var BAITS = [{ id: 0, name: '蜜露', cat: '蝶', hint: '蝶蛾更易现身' }, { id: 1, name: '灯油', cat: '夜水蜓', hint: '夜行与水虫更易现身' }, { id: 2, name: '桑叶', cat: '甲', hint: '甲虫与草虫更易现身' }];
  var ZONES = [{ id: 'mulberry', name: '桑舍', cat: '蝶', hint: '蝶蛾舒适' }, { id: 'water', name: '水舍', cat: '水蜓', hint: '水虫舒适' }, { id: 'night', name: '夜舍', cat: '夜甲', hint: '夜行与甲虫舒适' }];
  var SPOTS = [
    { id: 'field', name: '桑田', way: '网捕', need: '初始开放', hint: '点或拖到虫要跳到的位置抛网，预判落点才抓得住。' },
    { id: 'stream', name: '溪边', way: '灯诱', need: '声望 2', hint: '点灯后虫会扑向灯，趁它们聚拢连续点虫，连击越高品级越高。' },
    { id: 'oldhouse', name: '老屋', way: '听声', need: '交付 1 单委托', hint: '鸣声从某块石头下传来，听波纹辨位置，翻对才出虫，翻错扣网。' },
    { id: 'bamboo', name: '竹丛', way: '摇枝', need: '虫会胜 1 场', hint: '点「摇竹」把虫抖下来，趁它落地前点住接好，漏掉就跑了。' },
    { id: 'market', name: '夜市', way: '开卵', need: '声望 6', hint: '买虫卵开盲盒，或用铜钱与虫友换地域限定虫。' }
  ];
  var RAW = [
    ['菜粉蝶', '晴', 1], ['金凤蝶', '多云', 2], ['红蜻蜓', '晴', 2], ['碧伟蜓', '晴', 2], ['豆娘', '多云', 2], ['玉带凤蝶', '雾', 3], ['水黾', '晴', 1], ['龙虱', '雨', 2], ['蜉蝣', '雨', 2], ['萤火虫', '夜', 3], ['斑衣蜡蝉', '雾', 2], ['绿翅蜻蜓', '晴', 1],
    ['独角仙', '晴', 2], ['锹甲', '雨', 2], ['红珠绢蝶', '雾', 3], ['金步甲', '晴', 1], ['枯叶蛾', '雾', 2], ['天牛', '晴', 2], ['竹节虫', '夜', 3], ['叩头虫', '雨', 1], ['中华虎凤蝶', '多云', 3],
    ['东亚豆粉蝶', '晴', 2], ['柑橘凤蝶', '多云', 2], ['美凤蝶', '雾', 3], ['七星瓢虫', '晴', 1], ['蟋蟀', '夜', 2], ['螳螂', '晴', 2], ['稻蝗', '雨', 1], ['菜蛾', '雾', 1], ['斑缘豆粉蝶', '多云', 2],
    ['菜粉蝶·水乡型', '晴', 1], ['菜粉蝶·山野型', '晴', 1], ['菜粉蝶·田野型', '晴', 1], ['金凤蝶·水乡型', '多云', 2], ['金凤蝶·山野型', '多云', 2], ['金凤蝶·田野型', '多云', 2]
  ];

  function catOf(n) {
    if (n.indexOf('蝶') >= 0 || n.indexOf('蛾') >= 0) return '蝶';
    if (n.indexOf('蜓') >= 0 || n.indexOf('豆娘') >= 0) return '水蜓';
    if (n.indexOf('黾') >= 0 || n.indexOf('龙虱') >= 0 || n.indexOf('蜉蝣') >= 0) return '水蜓';
    if (n.indexOf('萤') >= 0 || n.indexOf('竹节虫') >= 0 || n.indexOf('蟋蟀') >= 0) return '夜甲';
    return '夜甲';
  }
  function zoneOf(cat) { return cat === '蝶' ? 'mulberry' : (cat === '水蜓' ? 'water' : 'night'); }
  function spotOf(cat) { return cat === '蝶' ? 'field' : (cat === '水蜓' ? 'stream' : 'oldhouse'); }
  var CODEX = RAW.map(function (s, i) {
    return { id: i + 1, name: s[0], weather: s[1], star: s[2], cat: catOf(s[0]), zone: zoneOf(catOf(s[0])), spot: spotOf(catOf(s[0])) };
  });

  function unlocked(S, sp) {
    if (sp.id === 'field') return true;
    if (sp.id === 'stream') return S.rep >= 2;
    if (sp.id === 'oldhouse') return S.questDone >= 1;
    if (sp.id === 'bamboo') return S.showWin >= 1;
    if (sp.id === 'market') return S.rep >= 6;
    return false;
  }
  function addQuest(S, t, n) {
    S.quests.forEach(function (q) { if (q.t === t && q.p < q.g) q.p = Math.min(q.g, q.p + n); });
  }
  function checkQuests(S, onReady) {
    S.quests.forEach(function (q) { if (q.p >= q.g && !q.ready) { q.ready = true; if (onReady) onReady('委托可交付：' + q.n); } });
  }
  function poolForSpot(S) {
    var sp = S.spot, b = BAITS[S.bait], arr = [];
    CODEX.forEach(function (c) {
      if (!(c.weather === S.weather || Math.random() < 0.25)) {
        if (!(sp === 'market' || (sp === 'field' && c.cat === '蝶') || (sp === 'stream' && c.cat === '水蜓') || (sp === 'oldhouse' && c.cat === '夜甲') || (sp === 'bamboo' && (c.name.indexOf('竹') >= 0 || c.cat === '夜甲')))) return;
      }
      var w = 1;
      if (sp === 'field' && c.cat === '蝶') w += 2;
      if (sp === 'stream' && c.cat === '水蜓') w += 2;
      if (sp === 'oldhouse' && c.cat === '夜甲') w += 2;
      if (sp === 'bamboo' && (c.name.indexOf('竹') >= 0 || c.cat === '夜甲')) w += 2;
      if (b.cat.indexOf(c.cat) >= 0) w += 3;
      for (var i = 0; i < w; i++) arr.push(c);
    });
    return arr.length ? arr : CODEX;
  }
  function rollGrade(S) {
    var cap = NETS[S.net].cap;
    var g = Math.floor(Math.random() * (Math.min(cap, 3) + 1));
    if (Math.random() < 0.12) g = Math.min(cap, g + 2);
    return Math.min(cap, g);
  }
  function newBug(S, customGrade) {
    var p = poolForSpot(S), sp = p[Math.floor(Math.random() * p.length)];
    return { id: sp.id, name: sp.name, grade: customGrade !== undefined ? customGrade : rollGrade(S), star: sp.star, cat: sp.cat, zone: sp.zone, spot: sp.spot, uid: 'u' + Date.now() + Math.floor(Math.random() * 999) };
  }
  function dewRateOf(S) {
    return S.yard.reduce(function (a, it) {
      var sp = CODEX[it.id - 1];
      var bonus = (sp.zone === it.zone ? 1.4 : 0.6);
      return a + (1 + it.grade * 0.5) * bonus;
    }, 0);
  }
  function scoreOf(S, it) {
    var sp = CODEX[it.id - 1], s = (it.grade + 1) * 10 + sp.star * 5 + (it.food === 1 ? 3 : 0);
    if (sp.weather === S.weather) s += 9;
    if (sp.cat === '蝶' && it.zone === 'mulberry' || sp.cat === '水蜓' && it.zone === 'water' || sp.cat === '夜甲' && it.zone === 'night') s += 6;
    return s;
  }
  function priceOf(it) { return 6 + it.grade * 9 + it.star * 3; }
  function spotById(id) { return SPOTS.filter(function (x) { return x.id === id; })[0] || SPOTS[0]; }
  function zoneById(id) { return ZONES.filter(function (x) { return x.id === id; })[0] || ZONES[0]; }
  function makeBugFromCodex(sp, grade) {
    return { id: sp.id, name: sp.name, grade: grade, star: sp.star, cat: sp.cat, zone: sp.zone, spot: sp.spot, uid: 'u' + Date.now() + Math.floor(Math.random() * 999) };
  }

  return {
    GRADES: GRADES, WEATHERS: WEATHERS, NETS: NETS, BAITS: BAITS, ZONES: ZONES, SPOTS: SPOTS, CODEX: CODEX,
    catOf: catOf, zoneOf: zoneOf, spotOf: spotOf, unlocked: unlocked, addQuest: addQuest, checkQuests: checkQuests,
    poolForSpot: poolForSpot, rollGrade: rollGrade, newBug: newBug, dewRateOf: dewRateOf, scoreOf: scoreOf,
    priceOf: priceOf, spotById: spotById, zoneById: zoneById, makeBugFromCodex: makeBugFromCodex
  };
});
