/* 养虫记 v4 存档 — INV-5：键名与 JSON 结构与 prototype-full.html 完全一致 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.YCJ_State = factory();
})(typeof GameGlobal !== 'undefined' ? GameGlobal : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';
  var KEY = 'yangchongji_v4_full_proto';

  function defaultState() {
    return {
      coin: 40, dew: 0, rep: 0, net: 0, baits: [3, 2, 3], bait: 0, spot: 'field',
      weather: '晴', weatherAt: Date.now(),
      yard: [], caught: {}, egg: null, lineup: [],
      quests: [
        { t: 'catchButterfly', n: '抓 2 只蝶类入虫院', p: 0, g: 2, coin: 35, rep: 2 },
        { t: 'release', n: '放生 2 只虫积德', p: 0, g: 2, coin: 25, rep: 1 },
        { t: 'showWin', n: '虫会获胜 1 场', p: 0, g: 1, coin: 45, rep: 2 }
      ],
      questDone: 0, showWin: 0, tutorial: false
    };
  }

  function load(facade) {
    try {
      var raw = facade.storage.get(KEY);
      if (raw) {
        var d = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (d && d.yard) return d;
      }
    } catch (e) { /* 损坏存档回退初始状态，不清空用户目录 */ }
    return defaultState();
  }

  function save(facade, S) {
    try { facade.storage.set(KEY, JSON.stringify(S)); } catch (e) { /* 存档失败隔离，不阻塞玩法 */ }
  }

  function weatherTick(S, WEATHERS, facade) {
    if (Date.now() - S.weatherAt > 90000) {
      S.weatherAt = Date.now();
      S.weather = WEATHERS[Math.floor(Math.random() * WEATHERS.length)];
      save(facade, S);
      return true;
    }
    return false;
  }

  return { KEY: KEY, defaultState: defaultState, load: load, save: save, weatherTick: weatherTick };
});
