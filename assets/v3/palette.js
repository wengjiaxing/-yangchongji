/* =====================================================================
 * 养虫记 · Art Direction v3 —— 唯一色板与像素绘制原语
 * 口径：星露谷式正交网格 + 统一 3/4 立体物 | TILE=16px | 主角 24px
 * 光源：左上 45° 主光，右下硬边接触影 | 描边统一深褐，禁止纯黑
 * 色彩脚本：60% 低饱和基底 / 30% 木石结构 / 10% 高饱和强调
 * ===================================================================== */
(function (global) {
  'use strict';

  var C = {
    ink: '#3B3028', inkSoft: '#5A4A3C', inkFaint: '#7A6754',
    paper: '#F3EAD6', paperShade: '#E2D5B8',

    /* 60% 基底：低饱和温润（压饱和，让建筑与地标成为视觉锚点） */
    grassA: '#C4B584', grassB: '#D0C291', grassC: '#B9A978', grassD: '#D8CBA0',
    grassEdge: '#A59668', tuft: '#8C9864', tuftHi: '#A4AE7E',
    soil: '#B5A07C', soilDark: '#9C8A6C', soilHi: '#C6B492',
    stone: '#C7BCA4', stoneHi: '#D8CEB8', stoneDark: '#A99C82', stoneLine: '#968973',
    curb: '#B0A28A', curbHi: '#D2C7AF',

    /* 30% 结构：原木 + 青灰瓦 + 米墙 */
    wood: '#8C5A34', woodDark: '#5C3B22', woodHi: '#A87447', woodPale: '#C29463',
    tile: '#3E7C7D', tileDark: '#2E6164', tileHi: '#5A9A98', tileRidge: '#78B2AD',
    wall: '#EFE4CC', wallShade: '#DDD0B4', wallDark: '#C4B494',

    /* 10% 强调：朱红 / 金桂 / 靛蓝 */
    red: '#C84B3B', redDark: '#96372B', redHi: '#E06B55',
    gold: '#E6B34A', goldHi: '#F5D07A', goldDark: '#B9892E',
    indigo: '#2E6D9E', indigoDark: '#225480', indigoHi: '#4A8BBB',

    /* 水体 */
    water: '#5A92A4', waterHi: '#8BBCC6', waterDeep: '#487C8E', sand: '#D4C5A0',

    /* 秋叶（树冠占比 ≤25%） */
    leafGold: '#E0AE4A', leafOrange: '#C87438', leafRust: '#A84E3C',
    leafGreen: '#4F8254', leafGreenDark: '#386343', leafGreenHi: '#75A56E',

    /* 角色与织布 */
    skin: '#F0CFA8', skinShade: '#D9AE82', hair: '#3A2C26',
    robe: '#3E7C7D', robeDark: '#2E6164', robeLight: '#5A9A98',
    sash: '#C84B3B', cloth: '#F3EAD6', clothShade: '#DDD0B4',

    /* 氛围 */
    shadow: 'rgba(59,48,40,0.20)',
    shadowHard: 'rgba(59,48,40,0.28)',
    lantern: '#F5C96B', lanternGlow: 'rgba(245,201,107,0.22)',
    night: '#29384A'
  };

  var TILE = 16, HERO_H = 24;

  function P(g, x, y, w, h, col) {
    g.fillStyle = col;
    g.fillRect(x | 0, y | 0, w | 0, h | 0);
  }
  function O(g, x, y, w, h, col) {
    x |= 0; y |= 0; w |= 0; h |= 0;
    g.fillStyle = col;
    g.fillRect(x, y, w, 1); g.fillRect(x, y + h - 1, w, 1);
    g.fillRect(x, y, 1, h); g.fillRect(x + w - 1, y, 1, h);
  }
  function E(g, cx, cy, rx, ry, col) {
    cx |= 0; cy |= 0; rx = Math.max(1, rx | 0); ry = Math.max(1, ry | 0);
    g.fillStyle = col;
    for (var dy = -ry; dy <= ry; dy++) {
      var t = 1 - (dy * dy) / ((ry + .5) * (ry + .5));
      if (t <= 0) continue;
      var dx = Math.round(rx * Math.sqrt(t));
      g.fillRect(cx - dx, cy + dy, dx * 2 + 1, 1);
    }
  }
  function EO(g, cx, cy, rx, ry, col) {
    cx |= 0; cy |= 0; rx = Math.max(1, rx | 0); ry = Math.max(1, ry | 0);
    g.fillStyle = col;
    for (var dy = -ry; dy <= ry; dy++) {
      var t = 1 - (dy * dy) / ((ry + .5) * (ry + .5));
      if (t <= 0) continue;
      var dx = Math.round(rx * Math.sqrt(t));
      g.fillRect(cx - dx, cy + dy, 1, 1);
      g.fillRect(cx + dx, cy + dy, 1, 1);
    }
    for (var dx2 = -rx; dx2 <= rx; dx2++) {
      var t2 = 1 - (dx2 * dx2) / ((rx + .5) * (rx + .5));
      if (t2 <= 0) continue;
      var dy2 = Math.round(ry * Math.sqrt(t2));
      g.fillRect(cx + dx2, cy - dy2, 1, 1);
      g.fillRect(cx + dx2, cy + dy2, 1, 1);
    }
  }
  function Line(g, x0, y0, x1, y1, col) {
    x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
    g.fillStyle = col;
    var dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    var sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx + dy;
    for (;;) {
      g.fillRect(x0, y0, 1, 1);
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  function Poly(g, pts, col) {
    if (pts.length < 3) return;
    var minY = 1e9, maxY = -1e9, i;
    for (i = 0; i < pts.length; i++) { minY = Math.min(minY, pts[i][1]); maxY = Math.max(maxY, pts[i][1]); }
    g.fillStyle = col;
    for (var y = minY | 0; y <= (maxY | 0); y++) {
      var xs = [];
      for (i = 0; i < pts.length; i++) {
        var a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
          xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
        }
      }
      xs.sort(function (u, v) { return u - v; });
      for (i = 0; i + 1 < xs.length; i += 2) {
        var l = Math.ceil(xs[i]), rr = Math.floor(xs[i + 1]);
        if (rr >= l) g.fillRect(l, y, rr - l + 1, 1);
      }
    }
  }
  /* 统一左上 45° 主光 → 物体右下硬边接触影 */
  function Shadow(g, cx, footY, rx, ry, hard) {
    E(g, cx + 3, footY + 1, rx + 2, ry, hard ? C.shadowHard : C.shadow);
  }
  function rand(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  global.V3 = {
    C: C, TILE: TILE, HERO_H: HERO_H,
    P: P, O: O, E: E, EO: EO, Line: Line, Poly: Poly, Shadow: Shadow, rand: rand
  };
})(window);
