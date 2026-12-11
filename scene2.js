/* =====================================================================
   scene2.js — 像素瓦片世界（宝可梦 / FC 重装机兵 风格）
   ---------------------------------------------------------------------
   设计原则：
   1) 先「城市/乡村规划」再摆房子：地块(G) 与 物件(OBJ) 分离，
      道路、广场、农田、水域都是网格化的，所以看起来是被规划过的。
   2) 全部美术由同一套 16px 瓦片与调色板绘制，主场景与子场景共用
      同一个渲染器 —— 风格天然统一，不会一场景一个样。
   3) 不再用 SVG 多边形拼立体块，改用 canvas 瓦片 + 立体小 sprite。
   ===================================================================== */
(function () {
  'use strict';

  var T = 16;                 // 一个瓦片 16px
  var MW = 88, MH = 60;       // 世界 88x60 瓦片
  var WPX = MW * T, HPX = MH * T;

  var sceneEl = document.getElementById('scene');
  if (!sceneEl) return;

  var svgEl = document.getElementById('isoScene');
  if (svgEl) svgEl.style.display = 'none';

  /* ---------------- 画布 ---------------- */
  var cvs = document.createElement('canvas');
  cvs.id = 'mapCanvas';
  cvs.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:2;display:block;touch-action:none';
  var anchor = document.getElementById('nightMask');
  sceneEl.insertBefore(cvs, anchor || null);
  var ctx = cvs.getContext('2d');

  /* ================= Kenney Tiny Town 图集（CC0，来自 OpenGameArt） =================
     12 列 x 11 行，每格 16x16，packed 版无间距。
     图块索引按 Tilesheet.txt 的顺序（tile_0000 = 第 0 格，从左到右、从上到下）。
     接进来后主场景与子场景共用同一套贴图，风格不会再分裂。 */
  var KEN = new Image();
  var kenReady = false;
  KEN.onload = function () { kenReady = true; if (window.applyCam) window.applyCam(); };
  KEN.onerror = function () { kenReady = false; };
  KEN.src = 'assets/tiles/kenney-town.png';
  function kTile(c, idx, x, y, w, h) {
    if (!kenReady) return false;
    c.drawImage(KEN, (idx % 12) * 16, Math.floor(idx / 12) * 16, 16, 16,
                x, y, w === undefined ? 16 : w, h === undefined ? 16 : h);
    return true;
  }
  /* 房屋：Kenney 的 3x2 格房子 = 上排屋顶 + 下排墙体（墙体自带门窗）。 */
  function kHouse(c, x, y, wT, hT, o) {
    o = o || {};
    var w = wT * T, gy = y + hT * T;
    var blue = o.roof && (o.roof === 'blue' || o.roof === '#6a86a0' || o.roof === '#5f7f9c' || o.roof === '#4a90ff');
    var grey = o.roof && (o.roof === 'grey' || o.roof === '#9aa3a8' || o.roof === '#d8dde2');
    var thatch = o.roof && (o.roof === '#c49a4a' || o.roof === '#d2a94e');
    var roof = grey ? [96, 97, 99] : (blue ? [48, 49, 51] : (thatch ? [21, 22, 23] : [53, 54, 55]));
    var wall = grey ? [88, 90, 91] : (blue ? [76, 78, 79] : [72, 74, 75]);
    shadow(c, x + w / 2, gy - 2, w * 0.5, 5);
    var roofY = gy - 2 * T, wallY = gy - T;
    for (var i = 0; i < wT; i++) {
      kTile(c, wall[Math.min(i, 3)], x + i * T, wallY);
      kTile(c, roof[Math.min(i, 3)], x + i * T, roofY);
    }
    if (o.sign) kTile(c, 83, x + w / 2 - 8, roofY - 10, 16, 16);
  }
  /* 树：只有 4（松）/5（圆树）是完整单格树；16/28/31 是下半块，不能用 */
  function kTree(c, x, y, kind, seed) {
    var idx = (kind === 'pine') ? 4 : ((kind === 'fruit' || seed % 2 === 0) ? 5 : 4);
    kTile(c, idx, x - 11, y - 22, 24, 24);
  }
  function kBush(c, x, y, s) { kTile(c, 18, x - 8, y - 12, 18, 18); }
  function kFence(c, x1, y1, x2, y2) {
    var horiz = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
    var d = ((horiz ? x2 : y2) >= (horiz ? x1 : y1)) ? 1 : -1;
    var n = Math.max(1, Math.round((horiz ? Math.abs(x2 - x1) : Math.abs(y2 - y1)) / 16));
    for (var i = 0; i <= n; i++) {
      var fx = x1 + (horiz ? d * i * 16 : 0), fy = y1 + (horiz ? 0 : d * i * 16);
      if (horiz) kTile(c, i === 0 ? 80 : (i === n ? 82 : 81), fx - 8, fy - 16);
      else kTile(c, 59, fx - 8, fy - 16);
    }
  }
  function kProp(c, idx, x, y, w, h) { kTile(c, idx, x - (w || 16) / 2, y - (h || 16), w || 16, h || 16); }


  /* ---------------- 样式 ---------------- */
  var st = document.createElement('style');
  st.textContent = [
    '.scene .iso{display:none!important}',
    '#hotLayer{position:absolute;inset:0;z-index:7;pointer-events:none}',
    '.pin{position:absolute;transform:translate(-50%,-100%);pointer-events:auto;cursor:pointer;',
    '  display:flex;flex-direction:column;align-items:center;gap:3px;user-select:none;',
    '  -webkit-tap-highlight-color:transparent;transition:transform .12s}',
    '.pin:active{transform:translate(-50%,-100%) scale(.92)}',
    '.pin .dot{width:36px;height:36px;border-radius:50%;background:#fff;position:relative;',
    '  display:flex;align-items:center;justify-content:center;font-size:18px;line-height:1;',
    '  box-shadow:0 3px 0 rgba(120,100,60,.35),0 6px 14px rgba(20,40,25,.25)}',
    '.pin .dot::before{content:"";position:absolute;inset:-5px;border-radius:50%;',
    '  border:2px solid rgba(255,255,255,.75);animation:pinPulse 2.4s ease-out infinite}',
    '.pin b{font-size:10px;font-weight:800;color:#26361f;background:rgba(255,255,255,.94);',
    '  padding:1px 8px;border-radius:9px;white-space:nowrap;box-shadow:0 2px 5px rgba(20,40,25,.18)}',
    '.pin.locked{opacity:.72}',
    '.pin.locked .dot{filter:grayscale(.5)}',
    '@keyframes pinPulse{0%{transform:scale(.86);opacity:.9}70%{transform:scale(1.32);opacity:0}100%{opacity:0}}',
    '.scene.isNight .pin b{background:rgba(38,52,42,.92);color:#e8f2e2}',
    '#svCanvas{position:absolute;inset:0;width:100%;height:100%;display:block}',
    '.spotView .svArtShade{background:linear-gradient(180deg,rgba(12,26,16,.30),rgba(12,26,16,0) 30%,rgba(10,22,14,0) 58%,rgba(10,22,14,.62))}',
    '.scene .areaNav,.scene .zoomBox{background:rgba(255,255,255,.7);border-radius:14px;padding:4px;',
    '  backdrop-filter:blur(6px);box-shadow:0 4px 14px rgba(20,40,25,.14)}',
    '.scene .areaNav{gap:4px;flex-direction:row!important;left:8px;right:8px;bottom:8px;overflow-x:auto;',
    '  flex-wrap:nowrap;padding:5px 6px}',
    '.scene .areaChip{background:transparent;box-shadow:none;border-radius:9px;padding:3px 7px;font-size:10px;white-space:nowrap}',
    '.scene .hint{display:none}',
    '.scene .nightMask{z-index:3}',
    '.scene .areaChip:active{background:#fff8e0}'
  ].join('\n');
  document.head.appendChild(st);

  /* ---------------- 颜色工具 ---------------- */
  function shade(hex, k) {
    var n = parseInt(hex.slice(1), 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    var f = function (v) {
      var o = k < 0 ? v * (1 + k) : v + (255 - v) * k;
      return Math.max(0, Math.min(255, Math.round(o)));
    };
    return '#' + ((1 << 24) + (f(r) << 16) + (f(g) << 8) + f(b)).toString(16).slice(1);
  }
  function px(c, x, y, w, h, col) {
    c.fillStyle = col;
    c.fillRect(x | 0, y | 0, Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  }
  function hash(x, y) {
    var n = (x | 0) * 374761393 + (y | 0) * 668265263;
    n = (n ^ (n >> 13)) * 1274126177;
    return ((n ^ (n >> 16)) >>> 0) / 4294967296;
  }
  function mixHex(a, b, t) {
    var A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
    var r = Math.round(((A >> 16) & 255) * (1 - t) + ((B >> 16) & 255) * t);
    var g = Math.round(((A >> 8) & 255) * (1 - t) + ((B >> 8) & 255) * t);
    var bl = Math.round((A & 255) * (1 - t) + (B & 255) * t);
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  }
  function vnoise(x, y, sc) {
    var fx = x / sc, fy = y / sc;
    var ix = Math.floor(fx), iy = Math.floor(fy);
    var tx = fx - ix, ty = fy - iy;
    var sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    var a = hash(ix, iy), b = hash(ix + 1, iy), c2 = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
    return (a * (1 - sx) + b * sx) * (1 - sy) + (c2 * (1 - sx) + d * sx) * sy;
  }
  function ell(c, x, y, rx, ry, col) {
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
  }

  var PAL = {
    grass: ['#7cbb60', '#73b358', '#85c268', '#6fae54'],
    grassLine: '#5c9a48',
    grassHi: '#9ad27a',
    dirt: '#c9a670', dirt2: '#bf9a63', dirtEdge: '#a9854f',
    stone: '#c8c2b0', stone2: '#bdb7a4', grout: '#a49b86',
    soil: '#8b6444', soil2: '#7d5839', soilLine: '#68482d',
    water: '#4d93c6', waterDeep: '#3d7cae', waterHi: '#7dbde0',
    sand: '#e2d0a6', sand2: '#d8c496',
    wood: '#a97a4b', woodD: '#8a6038',
    wall: '#f3e8d2', wallS: '#dccbaa',
    leaf: '#3a8a56', leafD: '#2c6f45', leafL: '#55a86c'
  };

  /* =====================================================================
     一、地块（G）
     0 草 1 土路 2 石板 3 耕地 4 水 5 沙 6 木栈 7 高草 8 小径
     ===================================================================== */
  var G = new Uint8Array(MW * MH);
  var CUR_W = MW, CUR_H = MH;   // 当前正在绘制的地图（主地图/子场景）尺寸
  function setT(x, y, v) { if (x >= 0 && y >= 0 && x < MW && y < MH) G[y * MW + x] = v; }
  function getT(x, y) { return (x < 0 || y < 0 || x >= CUR_W || y >= CUR_H) ? 0 : G[y * CUR_W + x]; }
  function fillT(x0, y0, x1, y1, v) {
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) setT(x, y, v);
  }

  function paintWorld() {
    fillT(0, 0, MW - 1, MH - 1, 0);

    /* 主路（石板）：南北 + 东西，在广场交汇 */
    fillT(43, 2, 45, MH - 3, 1);
    fillT(4, 29, MW - 5, 31, 1);
    /* 主路压出的两道车辙 */
    for (var ry = 4; ry < MH - 4; ry++) { if (getT(43, ry) === 1) { setT(43, ry, 1); } }
    /* 中央广场 */
    fillT(38, 24, 50, 36, 2);
    /* 村子：一条北巷，一条竖巷通主路 */
    fillT(8, 23, 38, 24, 1);
    fillT(21, 24, 22, 28, 1);
    /* 镇上街道（石板，两格宽） */
    fillT(50, 25, 79, 27, 1);
    /* 通竹林的小径：从主路往东北 */
    fillT(45, 12, 64, 12, 8);
    fillT(64, 8, 64, 12, 8);
    /* 农田（田埂分隔） */
    [[6, 38, 13, 45], [15, 38, 20, 45], [6, 47, 13, 56], [15, 47, 20, 56]].forEach(function (r) {
      fillT(r[0], r[1], r[2], r[3], 3);
    });
    fillT(4, 46, 20, 46, 0);
    fillT(14, 38, 14, 46, 0);
    /* 晒谷场（村南，挨着农田） */
    fillT(8, 33, 15, 36, 1);
    /* 从主路下农田的小路 */
    fillT(20, 32, 21, 41, 1);
    /* 池塘 */
    for (var ty = 43; ty <= 57; ty++) {
      for (var tx = 27; tx <= 41; tx++) {
        var dx = (tx - 34) / 6.6, dy = (ty - 50) / 6.2;
        var d = dx * dx + dy * dy;
        if (d < 1) setT(tx, ty, 4);
        else if (d < 1.4) setT(tx, ty, 5);
      }
    }
    fillT(33, 45, 34, 48, 6);
    /* 门前小路 */
    [[12, 20], [17, 20], [24, 20], [31, 20], [12, 26], [17, 26], [25, 26], [31, 26]].forEach(function (h) {
      fillT(h[0] + 1, h[1] + 2, h[0] + 1, h[1] + 2, 1);
    });
    /* 高草只长在草地上 */
    for (var i = 0; i < 300; i++) {
      var rx = 3 + Math.floor(hash(i, 7) * (MW - 6));
      var ry = 3 + Math.floor(hash(i, 19) * (MH - 6));
      if (getT(rx, ry) === 0 && hash(rx, ry) > 0.62) setT(rx, ry, 7);
    }
  }
  paintWorld();

  /* =====================================================================
     二、Sprite 库（全部以脚底为锚点，符合 3/4 俯视）
     ===================================================================== */
  var isNight = function () { return sceneEl.classList.contains('isNight'); };

  function shadow(c, x, y, rx, ry) {
    c.fillStyle = 'rgba(24,42,28,.17)';
    c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill();
  }

  /* --- 树 --- */
  function tree(c, x, y, kind, seed) {
    var s = 0.85 + hash(seed || 1, 3) * 0.35;
    shadow(c, x, y - 1, 10 * s, 4 * s);
    if (kind === 'pine') {
      px(c, x - 1, y - 8, 3, 8, PAL.woodD);
      for (var i = 0; i < 3; i++) {
        var w = (13 - i * 3) * s, yy = y - 7 - i * 7 * s;
        c.fillStyle = i === 2 ? '#2f7a4a' : '#26663e';
        c.beginPath();
        c.moveTo(x, yy - 9 * s); c.lineTo(x + w, yy + 3); c.lineTo(x - w, yy + 3);
        c.closePath(); c.fill();
        px(c, x - w * 0.45, yy - 3, w * 0.5, 1, 'rgba(255,255,255,.14)');
      }
      return;
    }
    px(c, x - 1, y - 9, 3, 9, PAL.woodD);
    px(c, x, y - 9, 1, 9, '#9a6d40');
    var r = 10 * s;
    ell(c, x, y - 16 * s, r + 1.5, r, PAL.leafD);
    ell(c, x - r * 0.35, y - 18 * s, r * 0.72, r * 0.66, PAL.leaf);
    ell(c, x + r * 0.42, y - 15 * s, r * 0.62, r * 0.58, PAL.leaf);
    ell(c, x - r * 0.25, y - 21 * s, r * 0.45, r * 0.36, PAL.leafL);
    if (kind === 'fruit') {
      var f = seed % 3 + 2;
      for (var k = 0; k < f; k++) {
        px(c, x - 6 + k * 5, y - 17 * s + (k % 2) * 5, 2, 2, '#e0553f');
      }
    }
  }

  /* --- 竹子 --- */
  function bamboo(c, x, y, seed) {
    shadow(c, x, y - 1, 8, 3);
    for (var i = 0; i < 3; i++) {
      var ox = (i - 1) * 5, hh = 26 + hash(seed, i) * 14;
      px(c, x + ox, y - hh, 2, hh, '#7fae52');
      px(c, x + ox, y - hh, 1, hh, '#9ac46a');
      for (var n = 1; n < 5; n++) px(c, x + ox, y - hh + n * (hh / 5), 2, 1, '#5f8c3c');
      ell(c, x + ox - 3, y - hh + 2, 5, 2.4, '#6ea34a');
      ell(c, x + ox + 4, y - hh - 2, 4.5, 2.2, '#82b95a');
    }
  }

  /* --- 灌木 --- */
  function bush(c, x, y, s) {
    s = s || 1;
    shadow(c, x, y - 1, 8 * s, 3 * s);
    ell(c, x, y - 5 * s, 8 * s, 6 * s, '#2f7a4c');
    ell(c, x - 3 * s, y - 8 * s, 5.5 * s, 4.5 * s, '#3d8f57');
    ell(c, x + 3.5 * s, y - 7 * s, 4.5 * s, 4 * s, '#438f5b');
    if (s > 0.9) {
      px(c, x - 4, y - 8, 2, 2, '#d9455a');
      px(c, x + 3, y - 5, 2, 2, '#d9455a');
    }
  }

  /* --- 石头 --- */
  function rock(c, x, y, s) {
    s = s || 1;
    shadow(c, x, y - 1, 7 * s, 3 * s);
    c.fillStyle = '#9aa198';
    c.beginPath();
    c.moveTo(x - 7 * s, y - 1); c.lineTo(x - 4 * s, y - 8 * s);
    c.lineTo(x + 2 * s, y - 9 * s); c.lineTo(x + 7 * s, y - 2);
    c.closePath(); c.fill();
    c.fillStyle = '#b6bdb2';
    c.beginPath();
    c.moveTo(x - 4 * s, y - 7 * s); c.lineTo(x + 2 * s, y - 8.5 * s); c.lineTo(x + 1 * s, y - 3);
    c.closePath(); c.fill();
    px(c, x - 2, y - 2.5, 4, 1.5, 'rgba(70,90,60,.5)');
  }

  /* --- 篱笆 --- */
  function fence(c, x1, y1, x2, y2) {
    var horiz = Math.abs(y2 - y1) < 2;
    var len = horiz ? Math.abs(x2 - x1) : Math.abs(y2 - y1);
    var n = Math.max(1, Math.round(len / 15));
    for (var i = 0; i <= n; i++) {
      var t = i / n;
      var x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t;
      px(c, x - 1, y - 11, 2, 11, '#b2895a');
      px(c, x - 1, y - 11, 1, 11, '#c9a173');
      px(c, x - 1, y - 12, 2, 2, '#8a6038');
    }
    if (horiz) {
      px(c, Math.min(x1, x2), y1 - 9, len, 2, '#c09a68');
      px(c, Math.min(x1, x2), y1 - 4, len, 2, '#b28a58');
    } else {
      px(c, x1 - 1, Math.min(y1, y2) - 9, 2, len, '#c09a68');
      px(c, x1 + 3, Math.min(y1, y2) - 4, 2, len, '#b28a58');
    }
  }

  /* --- 路灯 --- */
  function lamp(c, x, y) {
    shadow(c, x, y, 4, 2);
    px(c, x - 1, y - 20, 3, 20, '#5f5a4e');
    px(c, x, y - 20, 1, 20, '#7d7666');
    px(c, x - 4, y - 26, 9, 7, '#3f4a3c');
    px(c, x - 3, y - 25, 7, 5, isNight() ? '#ffe6a0' : '#f7e6b8');
    px(c, x - 5, y - 27, 11, 2, '#3f4a3c');
    if (isNight()) {
      var g = c.createRadialGradient(x, y - 22, 2, x, y - 22, 34);
      g.addColorStop(0, 'rgba(255,225,150,.42)');
      g.addColorStop(1, 'rgba(255,225,150,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y - 22, 34, 0, 7); c.fill();
    }
  }

  /* --- 水井 --- */
  function well(c, x, y) {
    if (kenReady) { kProp(c, 104, x, y, 20, 20); return; }
    shadow(c, x, y, 14, 5);
    px(c, x - 11, y - 12, 22, 12, '#b3ab99');
    px(c, x - 11, y - 13, 22, 3, '#cfc7b4');
    ell(c, x, y - 12, 10, 3.4, '#8fa4ab');
    ell(c, x, y - 12, 7.5, 2.2, '#4f7f96');
    px(c, x - 9, y - 3, 18, 3, '#a49b86');
    px(c, x - 9, y - 20, 2, 9, PAL.woodD);
    px(c, x + 7, y - 20, 2, 9, PAL.woodD);
    c.fillStyle = '#a34b3d';
    c.beginPath(); c.moveTo(x - 13, y - 20); c.lineTo(x + 13, y - 20); c.lineTo(x, y - 27);
    c.closePath(); c.fill();
    px(c, x - 1, y - 19, 2, 5, '#6f5a3a');
    px(c, x - 3, y - 16, 6, 4, '#8a6038');
  }

  /* --- 木牌 --- */
  function sign(c, x, y) {
    shadow(c, x, y, 5, 2);
    px(c, x - 1, y - 12, 3, 12, '#8a6038');
    px(c, x - 8, y - 20, 17, 10, '#d8b483');
    px(c, x - 8, y - 20, 17, 1.5, '#efd0a4');
    px(c, x - 6, y - 17, 9, 1.5, '#8a6038');
    px(c, x - 6, y - 14, 6, 1.5, '#8a6038');
  }

  /* --- 木桶 / 木箱 --- */
  function barrel(c, x, y) {
    if (kenReady) { kProp(c, 107, x, y, 14, 14); return; }
    shadow(c, x, y, 5, 2);
    px(c, x - 5, y - 12, 10, 12, '#a3743f');
    px(c, x - 5, y - 12, 10, 2, '#bb8b52');
    px(c, x - 5, y - 7, 10, 1.5, '#6f4d2b');
    px(c, x - 5, y - 3, 10, 1.5, '#6f4d2b');
    px(c, x - 4, y - 12, 2, 12, 'rgba(255,255,255,.14)');
  }
  function crate(c, x, y) {
    if (kenReady) { kProp(c, 106, x, y, 14, 14); return; }
    shadow(c, x, y, 6, 2);
    px(c, x - 6, y - 11, 12, 11, '#b98a52');
    px(c, x - 6, y - 11, 12, 2, '#d2a468');
    px(c, x - 6, y - 6, 12, 1, '#8a6038');
    px(c, x - 1, y - 11, 1.5, 11, '#8a6038');
  }

  /* --- 干草垛 --- */
  function hay(c, x, y) {
    shadow(c, x, y, 9, 3);
    ell(c, x, y - 7, 9, 7, '#d9b25e');
    ell(c, x - 2, y - 9, 5, 4, '#e8c674');
    px(c, x - 8, y - 4, 16, 1, '#b8923f');
    px(c, x - 6, y - 8, 12, 1, '#b8923f');
  }

  /* --- 稻草人 --- */
  function scarecrow(c, x, y) {
    shadow(c, x, y, 6, 2);
    px(c, x - 1, y - 22, 2, 22, '#8a6038');
    px(c, x - 9, y - 18, 19, 2, '#8a6038');
    px(c, x - 5, y - 17, 10, 9, '#c4a26a');
    px(c, x - 4, y - 26, 9, 9, '#dcc98f');
    px(c, x - 5, y - 27, 11, 3, '#b8894a');
    px(c, x - 3, y - 23, 2, 2, '#4a3a22');
    px(c, x + 1, y - 23, 2, 2, '#4a3a22');
  }

  /* --- 长椅 --- */
  function bench(c, x, y) {
    shadow(c, x, y, 8, 3);
    px(c, x - 8, y - 9, 16, 2, '#b98a52');
    px(c, x - 8, y - 6, 16, 2, '#a97a45');
    px(c, x - 6, y - 4, 2, 4, '#7d5836');
    px(c, x + 4, y - 4, 2, 4, '#7d5836');
  }

  /* --- 花丛 --- */
  function flowers(c, x, y, seed) {
    var cols = ['#f26b8a', '#ffd75e', '#f0f0f0', '#c58bf0'];
    for (var i = 0; i < 4; i++) {
      var ox = (hash(seed, i) - 0.5) * 14;
      var oy = (hash(seed, i + 9) - 0.5) * 6;
      px(c, x + ox, y + oy - 3, 1, 3, '#4e8a3f');
      px(c, x + ox - 1, y + oy - 5, 3, 2.5, cols[i % cols.length]);
    }
  }

  /* --- 菜畦（子场景用） --- */
  function cabbage(c, x, y) {
    ell(c, x, y - 2, 5.5, 4.5, '#4f8f4a');
    ell(c, x - 1, y - 3.5, 3.6, 2.8, '#79b86a');
    px(c, x - 1, y - 4, 2, 1.5, '#a8d493');
  }

  /* --- 房子 --- */
  function house(c, x, y, wT, hT, o) {
    o = o || {};
    o = o || {};
    if (kenReady) { kHouse(c, x, y, wT, hT, o); return; }
    var w = wT * T, h = hT * T, gy = y + h;
    var wallH = o.wallH || (hT > 3 ? 26 : 17);
    var roofH = Math.min(30, w * 0.30 + 9);
    var wallC = o.wall || PAL.wall, wallS = shade(wallC, -0.14);
    var roofC = o.roof || '#c4563f';

    shadow(c, x + w / 2, gy - 3, w * 0.56, 6);

    /* 地基 */
    px(c, x + 2, gy - 6, w - 4, 6, '#bcb096');
    px(c, x + 2, gy - 6, w - 4, 1.5, '#cfc4aa');

    /* 墙 */
    px(c, x + 3, gy - wallH - 5, w - 6, wallH + 3, wallC);
    px(c, x + 3, gy - 7, w - 6, 3, wallS);
    px(c, x + 3, gy - wallH - 5, 2, wallH + 3, shade(wallC, -0.10));
    px(c, x + w - 5, gy - wallH - 5, 2, wallH + 3, shade(wallC, -0.10));
    /* 木构横梁 */
    px(c, x + 3, gy - wallH + 2, w - 6, 1.5, shade(wallC, -0.22));

    /* 门 */
    var dw = Math.max(9, Math.min(13, w * 0.24)), dx = x + w / 2 - dw / 2;
    px(c, dx, gy - 17, dw, 16, '#7d5330');
    px(c, dx + 1, gy - 16, dw - 2, 15, '#96663c');
    px(c, dx + dw - 3.5, gy - 9, 1.6, 1.6, '#f5d98a');
    px(c, dx - 2, gy - 2, dw + 4, 2.5, '#cdbfa4');

    /* 窗（左右各一扇，避开门） */
    var wy = gy - wallH + 4, ww = 10, wh = 10;
    var wxs = [x + 6, x + w - 6 - ww];
    wxs.forEach(function (wx) {
      px(c, wx - 1.5, wy - 1.5, ww + 3, wh + 3, '#8b6a45');
      px(c, wx, wy, ww, wh, isNight() ? '#ffd98a' : '#b7dcee');
      px(c, wx + ww / 2 - 0.7, wy, 1.4, wh, '#8b6a45');
      px(c, wx, wy + wh / 2 - 0.7, ww, 1.4, '#8b6a45');
      px(c, wx - 2.5, wy + wh + 1.5, ww + 5, 2.2, '#a8865c');
      if (!isNight()) px(c, wx + 1, wy + 1, 3, 4, 'rgba(255,255,255,.5)');
    });

    /* 屋顶 */
    var ry = gy - wallH - 5, top = ry - roofH;
    c.beginPath();
    c.moveTo(x - 3, ry + 2); c.lineTo(x + w + 3, ry + 2);
    c.lineTo(x + w - 6, top); c.lineTo(x + 6, top);
    c.closePath();
    c.fillStyle = roofC; c.fill();
    /* 瓦垄 */
    c.strokeStyle = shade(roofC, -0.18);
    c.lineWidth = 1;
    for (var i = 1; i < 4; i++) {
      var t = i / 4, yy = ry + 2 - roofH * t;
      c.beginPath();
      c.moveTo(x - 3 + (x + 6 - (x - 3)) * t, yy);
      c.lineTo(x + w + 3 + ((x + w - 6) - (x + w + 3)) * t, yy);
      c.stroke();
    }
    /* 屋脊 + 亮边 */
    px(c, x + 6, top, w - 12, 2, shade(roofC, 0.18));
    px(c, x - 3, ry + 1, w + 6, 2, shade(roofC, 0.10));
    /* 檐下阴影 + 屋脊高光 */
    px(c, x + 3, ry + 3, w - 6, 4, 'rgba(52,34,24,.26)');
    px(c, x + 8, top + 1.5, w - 16, 1.6, 'rgba(255,255,255,.22)');
    /* 竖向瓦缝 */
    c.fillStyle = 'rgba(40,24,18,.10)';
    for (var vs = 0; vs < 5; vs++) {
      var vx = x + 8 + (w - 16) * (vs / 5);
      c.fillRect(vx, top + 2, 1, roofH - 4);
    }

    /* 烟囱 */
    if (o.chimney !== false) {
      var cx0 = x + w - 18;
      px(c, cx0, top - 8, 8, 12, '#a2937c');
      px(c, cx0, top - 8, 8, 2, 'rgba(255,255,255,.18)');
      px(c, cx0 - 1, top - 9.5, 10, 2, '#86796a');
      px(c, cx0 + 3, top - 4, 2, 2, '#8d7f68');
    }

    /* 店铺招牌 */
    if (o.sign) {
      px(c, x + w / 2 - 17, ry + 4, 34, 11, o.signC || '#3f6f4f');
      px(c, x + w / 2 - 17, ry + 4, 34, 1.5, 'rgba(255,255,255,.35)');
      c.fillStyle = '#fff6dd';
      c.font = 'bold 8px system-ui,sans-serif';
      c.textAlign = 'center';
      c.fillText(o.sign, x + w / 2, ry + 12);
      c.textAlign = 'start';
    }
    /* 门口花箱 */
    if (o.box) {
      px(c, dx - 6, gy - 9, 5, 4, '#8a6038');
      px(c, dx - 6, gy - 12, 5, 3, '#4f8f4a');
      px(c, dx + dw + 1, gy - 9, 5, 4, '#8a6038');
      px(c, dx + dw + 1, gy - 12, 5, 3, '#4f8f4a');
    }
  }

  /* --- 集市摊位 --- */
  function stall(c, x, y) {
    if (kenReady) { kProp(c, 83, x, y, 18, 18); return; }
    shadow(c, x, y, 17, 5);
    px(c, x - 15, y - 4, 30, 4, '#b98a52');
    px(c, x - 15, y - 22, 30, 4, '#c9a06a');
    px(c, x - 14, y - 19, 2, 16, '#8a6038');
    px(c, x + 12, y - 19, 2, 16, '#8a6038');
    for (var i = 0; i < 6; i++) {
      px(c, x - 16 + i * 5.4, y - 32, 5.4, 11, i % 2 ? '#e06a5a' : '#f6ecd4');
    }
    px(c, x - 16, y - 33, 32, 1.5, '#b04a3f');
    px(c, x - 9, y - 9, 5, 5, '#e0a44a');
    px(c, x - 1, y - 8, 5, 4, '#c05a4a');
    px(c, x + 7, y - 9, 4, 5, '#7fae52');
  }

  /* --- 老砖墙（一段） --- */
  function oldWall(c, x, y, len) {
    for (var i = 0; i < len; i++) {
      var bx = x + i * 16;
      px(c, bx, y - 15, 16, 15, '#a89a86');
      px(c, bx, y - 15, 16, 2, '#bcae98');
      for (var r = 0; r < 3; r++) {
        for (var k = 0; k < 2; k++) {
          var off = (r % 2) * 4;
          px(c, bx + 1 + k * 8 + off, y - 13 + r * 4.6, 7, 4.2, '#9c8e7a');
        }
      }
      px(c, bx + 1, y - 15, 1, 15, 'rgba(60,50,40,.10)');
      if (i % 3 === 0) { ell(c, bx + 6, y - 3, 4, 2.4, 'rgba(90,130,70,.55)'); }
      ell(c, bx + 13, y - 1, 4, 2, 'rgba(30,50,30,.14)');
    }
  }

  /* --- 芦苇 --- */
  function reeds(c, x, y) {
    for (var i = 0; i < 4; i++) {
      var ox = (i - 1.5) * 3.2, hh = 12 + hash(x + i, y) * 10;
      px(c, x + ox, y - hh, 1.4, hh, '#7f9a52');
      px(c, x + ox, y - hh, 1.4, 4, '#b08a4a');
    }
  }
  /* --- 荷叶 --- */
  function lily(c, x, y) {
    ell(c, x, y, 5.5, 3.4, '#4d8f4a');
    px(c, x - 1, y - 3.4, 3, 1.6, '#68a85f');
    if (hash(x, y) > 0.6) px(c, x - 1, y - 4, 3, 2.5, '#f2a3c4');
  }

  /* --- 神龛 --- */
  function shrine(c, x, y) {
    shadow(c, x, y, 12, 4);
    px(c, x - 9, y - 8, 18, 8, '#b9ad94');
    px(c, x - 6, y - 20, 12, 12, '#c8b79a');
    px(c, x - 10, y - 22, 20, 3, '#8f3f34');
    px(c, x - 8, y - 25, 16, 4, '#a34b3d');
    px(c, x - 3, y - 16, 6, 8, '#6f4a34');
    px(c, x - 1, y - 14, 2, 4, '#e8c674');
  }

  /* =====================================================================
     三、世界物件清单
     ===================================================================== */
  var HOUSE = {
    red: '#c4563f', blue: '#4f6f9c', thatch: '#8a6a3f', green: '#5b8a5e',
    grey: '#7e8794', clay: '#b86a4a'
  };

  var OBJS = [];
  function put(y, fn) { OBJS.push({ y: y, fn: fn }); }
  function houseAt(tx, ty, wT, hT, o) {
    var x = tx * T, y = ty * T;
    put(y + hT * T, function (c) { house(c, x, y, wT, hT, o); });
  }
  function propAt(tx, ty, fn) {
    var x = tx * T + T / 2, y = ty * T + T;
    put(y, function (c) { fn(c, x, y); });
  }

  function buildWorld() {
    OBJS.length = 0;

    /* ================= 村子：北巷两侧两排房子 ================= */
    var rowN = [[12, 20, HOUSE.red], [17, 20, HOUSE.blue], [24, 20, HOUSE.thatch], [31, 20, HOUSE.green]];
    var rowS = [[12, 26, HOUSE.green], [17, 26, HOUSE.red], [25, 26, HOUSE.blue], [31, 26, HOUSE.thatch]];
    rowN.forEach(function (h, i) {
      houseAt(h[0], h[1], 3, 2, { roof: h[2], box: true, sign: i === 0 ? '灯屋' : null });
      yard(h[0], h[1], 3, 2);
    });
    rowS.forEach(function (h) {
      houseAt(h[0], h[1], 3, 2, { roof: h[2], box: true });
      yard(h[0], h[1], 3, 2);
    });

    /* 晒谷场：草垛、竹筐、石碾 */
    propAt(9.4, 35.6, function (c, x, y) { hay(c, x, y); });
    propAt(10.8, 36.4, function (c, x, y) { hay(c, x, y); });
    propAt(13.6, 35.2, function (c, x, y) { hay(c, x, y); });
    propAt(12.2, 33.8, function (c, x, y) { crate(c, x, y); });
    propAt(14.4, 33.6, function (c, x, y) { barrel(c, x, y); });
    fenceLine(7.4, 33, 15.4, 33);
    fenceLine(7.4, 33, 7.4, 36.6);

    /* 村东菜园（篱笆围起，一垄一垄） */
    for (var cy = 0; cy < 4; cy++) {
      for (var cx = 0; cx < 3; cx++) {
        (function (a, b) { propAt(a, b, cabbage); })(34.4 + cx * 1.05, 18.6 + cy * 1.15);
      }
    }
    fenceLine(33.5, 18, 37.5, 18);
    fenceLine(33.5, 18, 33.5, 22);
    fenceLine(37.5, 18, 37.5, 22);
    propAt(33.5, 22.4, function (c, x, y) { barrel(c, x, y); });

    /* 打谷场 / 农具 */
    propAt(9, 27, function (c, x, y) { hay(c, x, y); });
    propAt(10.3, 28, function (c, x, y) { hay(c, x, y); });
    propAt(15, 22, function (c, x, y) { crate(c, x, y); });
    propAt(16.2, 22.4, function (c, x, y) { barrel(c, x, y); });

    /* 主路边小景 */
    propAt(41.6, 28.4, function (c, x, y) { sign(c, x, y); });
    propAt(46.6, 32.4, function (c, x, y) { bush(c, x, y, 0.9); });
    propAt(41.4, 33.6, function (c, x, y) { bush(c, x, y, 0.9); });
    propAt(38.6, 32.6, function (c, x, y) { barrel(c, x, y); });
    propAt(24, 32.4, function (c, x, y) { tree(c, x, y, 'tree', 61); });
    propAt(30.6, 32.4, function (c, x, y) { bush(c, x, y, 1); });
    propAt(17.6, 32.2, function (c, x, y) { flowers(c, x, y, 77); });

    /* ================= 镇上：临街一排商铺 ================= */
    houseAt(52, 22, 4, 3, { roof: HOUSE.clay, sign: '杂货铺', signC: '#8a4a3a', wall: '#f6ecd8' });
    houseAt(58, 21, 5, 3, { roof: HOUSE.blue, sign: '客栈', signC: '#3f5f8a' });
    houseAt(65, 22, 4, 3, { roof: HOUSE.grey, sign: '集市', signC: '#4a6f5a' });
    houseAt(72, 22, 4, 3, { roof: HOUSE.thatch, sign: '木工房', signC: '#6a5030' });
    /* 街对面 */
    houseAt(55, 30, 3, 2, { roof: HOUSE.red, box: true });
    houseAt(63, 30, 4, 2, { roof: HOUSE.green, sign: '茶摊', signC: '#6a5030' });
    houseAt(71, 30, 3, 2, { roof: HOUSE.blue, box: true });
    houseAt(76, 30, 3, 2, { roof: HOUSE.clay });

    propAt(60, 28.4, stall);
    propAt(68, 28.4, stall);
    propAt(51, 24.6, barrel);
    propAt(51.8, 25.4, crate);
    propAt(78, 25.6, barrel);

    /* ================= 中央广场 ================= */
    propAt(44, 30, well);
    propAt(39.5, 26, bench);
    propAt(48.5, 26, bench);
    propAt(39.5, 34, bench);
    propAt(48.5, 34, bench);
    propAt(38.6, 24.6, lamp);
    propAt(49.4, 24.6, lamp);
    propAt(38.6, 35.4, lamp);
    propAt(49.4, 35.4, lamp);
    propAt(41.5, 28, flowers);
    propAt(46.5, 28, flowers);
    propAt(41.5, 32.4, flowers);
    propAt(46.5, 32.4, flowers);
    propAt(44, 36.2, sign);

    /* 路边行道树 + 路灯 */
    [6, 12, 18, 24, 36, 42, 48, 54, 58].forEach(function (ty, i) {
      propAt(41.6, ty, function (c, x, y) { if (i % 2) lamp(c, x, y); else tree(c, x, y, 'tree', ty); });
      propAt(46.4, ty + 3, function (c, x, y) { if (i % 2) tree(c, x, y, 'tree', ty + 5); else lamp(c, x, y); });
    });

    /* ================= 农田（西南） ================= */
    houseAt(21, 40, 3, 2, { roof: HOUSE.thatch, sign: '农舍', signC: '#6a5030' });
    propAt(9, 40.6, scarecrow);
    propAt(17, 40.6, scarecrow);
    propAt(9, 48.6, scarecrow);
    propAt(17, 48.6, scarecrow);
    propAt(4.6, 44, function (c, x, y) { hay(c, x, y); });
    propAt(5.6, 45.2, function (c, x, y) { hay(c, x, y); });
    propAt(22, 44, function (c, x, y) { hay(c, x, y); });
    /* 秧苗 */
    [[6, 38], [15, 38], [6, 47], [15, 47]].forEach(function (b) {
      for (var r = 0; r < 4; r++) for (var k = 0; k < 7; k++) {
        (function (a, bb) {
          propAt(a, bb, function (c, x, y) {
            px(c, x - 1.6, y - 5.5, 1.5, 5.5, '#4f8f4a');
            px(c, x + 0.4, y - 5.2, 1.5, 5.2, '#67a95b');
            px(c, x - 0.6, y - 3.2, 1.4, 3.2, '#79b96a');
          });
        })(b[0] + 1.0 + k * 1.0, b[1] + 1.8 + r * 1.8);
      }
    });

    /* ================= 池塘 ================= */
    propAt(28, 47, reeds);
    propAt(30, 55, reeds);
    propAt(40, 54, reeds);
    propAt(41, 46, reeds);
    propAt(31, 50, lily);
    propAt(35, 53, lily);
    propAt(37, 47, lily);
    propAt(38, 51, lily);
    propAt(43, 49, function (c, x, y) { tree(c, x, y, 'tree', 21); });

    /* 池塘岸边：水草与灌木围一圈，遮住方格台阶 */
    for (var pz = 0; pz < 70; pz++) {
      var px2 = 26 + Math.floor(hash(pz, 41) * 17);
      var py2 = 42 + Math.floor(hash(pz, 43) * 17);
      var tt = getT(px2, py2);
      var nb = getT(px2 + 1, py2) === 4 || getT(px2 - 1, py2) === 4 || getT(px2, py2 + 1) === 4 || getT(px2, py2 - 1) === 4;
      if (tt !== 5 || !nb) continue;
      if (hash(pz, 47) > 0.45) {
        (function (a, b) { propAt(a, b, function (c, x, y) { reeds(c, x, y); }); })(px2, py2);
      } else {
        (function (a, b) { propAt(a, b, function (c, x, y) { bush(c, x, y, 0.75); }); })(px2, py2);
      }
    }

    /* ================= 竹林（东北） ================= */
    houseAt(70, 7, 3, 2, { roof: HOUSE.blue, wallH: 13, chimney: false, sign: '小庙', signC: '#8a4a3a' });
    propAt(67, 10, shrine);
    for (var i = 0; i < 30; i++) {
      var bx = 58 + Math.floor(hash(i, 5) * 24);
      var by = 4 + Math.floor(hash(i, 11) * 17);
      if (bx >= 65 && bx <= 68) continue;
      if (bx > 68 && bx < 74 && by > 6 && by < 11) continue;
      (function (a, bb) { propAt(a, bb, function (c, x, y) { bamboo(c, x, y, a + bb); }); })(bx, by);
    }
    /* 竹林西侧灌木丛 */
    for (var g2 = 0; g2 < 7; g2++) {
      (function (a, bb) { propAt(a, bb, function (c, x, y) { bush(c, x, y, 1.05); }); })(54 + hash(g2, 2) * 3, 8 + hash(g2, 6) * 4);
    }
    propAt(56.5, 6.5, function (c, x, y) { rock(c, x, y, 1.1); });

    /* ================= 野外草甸（西北） ================= */
    for (var j = 0; j < 26; j++) {
      var wx = 5 + Math.floor(hash(j, 3) * 28);
      var wy = 4 + Math.floor(hash(j, 13) * 10);
      if (wx > 11 && wx < 21 && wy > 16) continue;
      if (wy > 20) continue;
      (function (a, bb) { propAt(a, bb, flowers); })(wx, wy);
    }
    propAt(8, 9, function (c, x, y) { rock(c, x, y, 1.25); });
    propAt(26, 6, function (c, x, y) { rock(c, x, y, 0.9); });
    propAt(20, 11, function (c, x, y) { rock(c, x, y, 0.7); });

    /* ================= 老墙根 ================= */
    put(18 * T, function (c) { oldWall(c, 11 * T, 18 * T, 7); });
    propAt(9.4, 17, function (c, x, y) { tree(c, x, y, 'pine', 3); });
    propAt(18.4, 17.6, function (c, x, y) { bush(c, x, y, 1); });

    /* ================= 果园（北） ================= */
    for (var ox = 33; ox <= 56; ox += 4) {
      for (var oy = 6; oy <= 18; oy += 5) {
        if (ox >= 41 && ox <= 47) continue;
        (function (a, b) { propAt(a, b, function (c, x, y) { tree(c, x, y, 'fruit', a * 7 + b); }); })(ox, oy);
      }
    }

    /* ================= 边界树林 ================= */
    for (var b2 = 0; b2 < 190; b2++) {
      var ex, ey, side = Math.floor(hash(b2, 21) * 4), t2 = hash(b2, 33);
      if (side === 0) { ex = 1 + Math.floor(t2 * (MW - 2)); ey = 1; }
      else if (side === 1) { ex = 1 + Math.floor(t2 * (MW - 2)); ey = MH - 2; }
      else if (side === 2) { ex = 1; ey = 1 + Math.floor(t2 * (MH - 2)); }
      else { ex = MW - 2; ey = 1 + Math.floor(t2 * (MH - 2)); }
      if (getT(ex, ey) === 1 || getT(ex, ey) === 2) continue;
      (function (a, bb) {
        propAt(a, bb, function (c, x, y) { tree(c, x, y, hash(a, bb) > 0.5 ? 'pine' : 'tree', a * 3 + bb); });
      })(ex, ey);
    }
    /* 村里零散树木灌木 */
    [[10, 28], [35, 26], [10, 37], [35, 37], [27, 35], [16, 16]].forEach(function (p, i) {
      propAt(p[0], p[1], function (c, x, y) { tree(c, x, y, 'tree', i + 40); });
    });
    [[19, 22.4], [28, 22.4], [20, 31], [30, 34.6], [24, 18], [33, 25]].forEach(function (p, i) {
      propAt(p[0], p[1], function (c, x, y) { bush(c, x, y, 0.95); });
    });

    OBJS.sort(function (a, b) { return a.y - b.y; });
  }
  /* 房前屋后的小院子：左右各一段矮栏 + 花箱 */
  function yard(tx, ty, wT, hT) {
    var x0 = tx * T - 2, x1 = (tx + wT) * T + 2, yb = (ty + hT) * T + 1, cxm = tx * T + wT * T / 2;
    put(yb, function (c) {
      fence(c, x0, yb, cxm - 9, yb);
      fence(c, cxm + 9, yb, x1, yb);
    });
    put(yb, function (c) { flowers(c, x0 + 3, yb - 2, tx * 3); flowers(c, x1 - 4, yb - 2, tx * 5); });
  }

  /* 兼容：篱笆快捷函数 */
  function fenceLine(x1, y1, x2, y2) {
    var px1 = x1 * T + T / 2, py1 = y1 * T + T, px2 = x2 * T + T / 2, py2 = y2 * T + T;
    put(Math.max(py1, py2), function (c) { fence(c, px1, py1, px2, py2); });
  }

  /* =====================================================================
     四、地块绘制
     ===================================================================== */
  function groundTile(c, tx, ty, time) {
    var x = tx * T, y = ty * T, v = getT(tx, ty);
    var h1 = hash(tx, ty), h2 = hash(tx + 3, ty + 7);
    if (kenReady) {
      var ki;
      if (v === 0 || v === 7) ki = [0, 1, 2][Math.floor(h1 * 3)];
      else if (v === 1 || v === 8 || v === 2) ki = [12, 13, 14, 15][Math.floor(h2 * 4)];
      else if (v === 3) ki = [12, 13, 14, 15][Math.floor(h1 * 4)];
      else if (v === 5) ki = [36, 37, 38, 43][Math.floor(h2 * 4)];
      else if (v === 6) ki = [45, 46, 47, 46][Math.floor(h1 * 4)];
      if (ki !== undefined) { kTile(c, ki, x, y); return; }
    }
    var put = function (col) { c.fillStyle = col; c.fillRect(x - 0.5, y - 0.5, T + 1.2, T + 1.2); };

    if (v === 0 || v === 7) {
      var n1 = vnoise(tx, ty, 9), n2 = vnoise(tx + 40, ty + 13, 3.2);
      put(mixHex('#76b45a', '#8cc96c', n1 * 0.68 + n2 * 0.32));
      /* 极淡的深浅块，打散规则感 */
      if (n2 > 0.80) {
        c.fillStyle = 'rgba(70,126,56,.10)';
        c.beginPath(); c.ellipse(x + 5 + h2 * 7, y + 6 + h1 * 6, 7, 5, 0, 0, 7); c.fill();
      }
      /* 草叶：有的地方密，有的地方光秃 */
      if (h1 > 0.28) {
        var n = 1 + Math.floor(h2 * 3);
        for (var gi = 0; gi < n; gi++) {
          var gx = x + 1.5 + hash(tx * 7 + gi, ty * 3) * 12;
          var gy = y + 2 + hash(tx * 3, ty * 7 + gi) * 11;
          var gh = 2 + hash(tx + gi, ty + 5) * 3;
          c.fillStyle = 'rgba(72,132,58,.42)';
          c.fillRect(gx, gy, 0.9, gh);
          if (gi % 2 === 0) { c.fillStyle = 'rgba(78,140,62,.32)'; c.fillRect(gx + 1.2, gy + 0.8, 0.8, gh - 1); }
        }
      }
      if (h2 > 0.93) { c.fillStyle = 'rgba(56,110,46,.30)'; c.fillRect(x + 4 + h1 * 8, y + 8 + h2 * 4, 1.6, 1); }
      if (v === 7) {
        for (var k = 0; k < 5; k++) {
          var tx2 = x + 1 + Math.floor(hash(tx + k, ty * 2) * 13);
          c.fillStyle = 'rgba(64,122,54,.6)';
          c.fillRect(tx2, y + 6 + (k % 3) * 3, 1.3, 5.5);
        }
      }
      if (h1 > 0.97) { px(c, x + 7, y + 9, 2, 2, '#f7e58a'); px(c, x + 6, y + 10.4, 4, 1.2, '#e2c96a'); }
      return;
    }

    if (v === 1) {
      var nd = vnoise(tx, ty, 5);
      put(mixHex('#c2a06c', '#cdae7c', nd));
      /* 碎石与车辙 */
      for (var s2 = 0; s2 < 3; s2++) {
        px(c, x + hash(tx * 5 + s2, ty) * 14, y + hash(tx, ty * 5 + s2) * 14,
          1.6 + (s2 % 2), 1.3, 'rgba(132,104,66,.45)');
      }
      if (h1 > 0.6) px(c, x + 3 + h2 * 8, y + 2 + h1 * 10, 3.4, 1.2, 'rgba(214,190,150,.5)');
      /* 路缘：压出边界，避免路和草糊在一起 */
      var edge = function (ex, ey, ew, eh) { px(c, ex, ey, ew, eh, 'rgba(126,100,62,.35)'); };
      if (getT(tx - 1, ty) !== 1) edge(x, y, 2, T + 0.7);
      if (getT(tx + 1, ty) !== 1) edge(x + T - 2, y, 2, T + 0.7);
      if (getT(tx, ty - 1) !== 1) edge(x, y, T + 0.7, 2);
      if (getT(tx, ty + 1) !== 1) edge(x, y + T - 2, T + 0.7, 2);
      return;
    }

    if (v === 2) {
      /* 石板路：碎石铺装，细碎、低对比，别做成砖墙 */
      put(mixHex('#c0baa6', '#b5af9b', vnoise(tx, ty, 4)));
      var tones = ['#c4bfac', '#bcb6a2', '#c1bba7', '#b3ad99', '#c8c3b0'];
      for (var gy2 = 0; gy2 < 4; gy2++) {
        for (var gx2 = 0; gx2 < 4; gx2++) {
          var hh = hash(tx * 4 + gx2, ty * 4 + gy2);
          var tone = tones[Math.floor(hh * tones.length)];
          var sx2 = x + gx2 * 4 + 0.4, sy2 = y + gy2 * 4 + 0.4;
          px(c, sx2, sy2, 3.4, 3.4, tone);
          if (hh > 0.72) px(c, sx2, sy2, 2, 0.8, 'rgba(255,255,255,.20)');
        }
      }
      /* 磨损与草缝 */
      if (h1 > 0.88) px(c, x + 5 + h2 * 6, y + 6 + h1 * 6, 2.4, 1.6, 'rgba(110,105,90,.25)');
      if (h2 > 0.96) { px(c, x + 9, y + 4, 1, 3, 'rgba(96,132,76,.45)'); }
      /* 路肩 */
      var cg = 'rgba(150,142,124,.40)';
      if (getT(tx, ty - 1) !== 2) px(c, x, y, T + 0.7, 1.6, cg);
      if (getT(tx, ty + 1) !== 2) px(c, x, y + T - 1.6, T + 0.7, 1.6, cg);
      if (getT(tx - 1, ty) !== 2) px(c, x, y, 1.6, T + 0.7, cg);
      if (getT(tx + 1, ty) !== 2) px(c, x + T - 1.6, y, 1.6, T + 0.7, cg);
      return;
    }

    if (v === 3) {
      /* 耕地：松土 + 细浅沟 + 土块 */
      put(mixHex('#8b6446', '#855e41', vnoise(tx, ty, 8)));
      for (var r3 = 0; r3 < 2; r3++) {
        var ry3 = y + 3 + r3 * 8;
        px(c, x, ry3, T + 0.7, 1.1, 'rgba(82,56,36,.30)');
        px(c, x, ry3 + 2.4, T + 0.7, 0.8, 'rgba(178,142,104,.22)');
      }
      for (var q3 = 0; q3 < 7; q3++) {
        px(c, x + hash(tx * 11 + q3, ty) * 14, y + hash(tx, ty * 11 + q3) * 14,
          1 + (q3 % 2) * 0.6, 0.9, 'rgba(64,42,26,.20)');
      }
      if (h1 > 0.82) px(c, x + 3 + h2 * 8, y + 5 + h1 * 7, 2.6, 1.6, 'rgba(146,112,80,.35)');
      return;
    }

    if (v === 4) {
      put('#4a8fc2');
      /* 越靠岸越浅 */
      var shadeT = (getT(tx + 1, ty) !== 4 || getT(tx - 1, ty) !== 4 || getT(tx, ty + 1) !== 4 || getT(tx, ty - 1) !== 4);
      if (shadeT) px(c, x, y, T + 0.7, T + 0.7, 'rgba(120,180,215,.10)');
      var ph = Math.sin(time * 1.3 + tx * 0.8 + ty * 0.6);
      if (ph > 0.1) {
        px(c, x + 2, y + 4 + ph * 2, 7, 1.3, 'rgba(206,240,255,.42)');
        px(c, x + 9, y + 11 - ph * 2, 4.5, 1.2, 'rgba(206,240,255,.26)');
      }
      /* 岸边：深水线 + 一层浅色水花，压住方格的台阶感 */
      var up = getT(tx, ty - 1) !== 4, dn = getT(tx, ty + 1) !== 4;
      var lf = getT(tx - 1, ty) !== 4, rt = getT(tx + 1, ty) !== 4;
      if (up) { px(c, x, y, T + 0.7, 2.2, 'rgba(30,72,110,.42)'); px(c, x, y + 2.2, T + 0.7, 1.4, 'rgba(214,240,248,.35)'); }
      if (dn) { px(c, x, y + T - 2.2, T + 0.7, 2.2, 'rgba(30,72,110,.42)'); px(c, x, y + T - 3.6, T + 0.7, 1.4, 'rgba(214,240,248,.28)'); }
      if (lf) { px(c, x, y, 2.2, T + 0.7, 'rgba(30,72,110,.34)'); px(c, x + 2.2, y, 1.2, T + 0.7, 'rgba(214,240,248,.22)'); }
      if (rt) { px(c, x + T - 2.2, y, 2.2, T + 0.7, 'rgba(30,72,110,.34)'); px(c, x + T - 3.4, y, 1.2, T + 0.7, 'rgba(214,240,248,.22)'); }
      return;
    }

    if (v === 5) {
      put(mixHex('#e3d1a8', '#d9c79b', h1));
      for (var q2 = 0; q2 < 3; q2++) px(c, x + hash(tx + q2, ty) * 14, y + hash(tx, ty + q2) * 14, 1.4, 1.2, 'rgba(182,162,122,.55)');
      if (h1 > 0.7) px(c, x + 4, y + 9, 2, 1, 'rgba(255,250,225,.6)');
      return;
    }

    if (v === 6) {
      put('#a97a4b');
      for (var pl = 0; pl < 4; pl++) {
        px(c, x, y + pl * 4, T + 0.7, 0.9, '#7d5730');
        px(c, x + (pl % 2) * 8, y + pl * 4 + 0.9, 0.9, 3.1, '#7d5730');
      }
      return;
    }

    if (v === 8) {
      put('#b39169');
      for (var t3 = 0; t3 < 4; t3++) px(c, x + hash(tx + t3, ty) * 12, y + hash(tx, ty + t3 * 2) * 12, 2.2, 2.2, 'rgba(150,120,86,.55)');
      if (getT(tx - 1, ty) !== 8) px(c, x, y, 1.4, T + 0.7, 'rgba(130,104,72,.35)');
      if (getT(tx + 1, ty) !== 8) px(c, x + T - 1.4, y, 1.4, T + 0.7, 'rgba(130,104,72,.35)');
      return;
    }
  }


  /* =====================================================================
     五、相机 / 渲染
     ===================================================================== */
  var camW0 = 372;
  cam.w = 320; cam.minW = 220; cam.maxW = 700;
  WORLD.w = WPX; WORLD.h = HPX;

  var time0 = performance.now();
  var dirty = true;
  function nowSec() { return (performance.now() - time0) / 1000; }

  function sizeCanvas() {
    var r = sceneEl.getBoundingClientRect();
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = Math.max(1, Math.round(r.width * dpr));
    var h = Math.max(1, Math.round(r.height * dpr));
    if (cvs.width !== w || cvs.height !== h) { cvs.width = w; cvs.height = h; }
  }

  function renderWorld() {
    sizeCanvas();
    var Wc = cvs.width, Hc = cvs.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, Wc, Hc);
    ctx.imageSmoothingEnabled = false;
    var k = Wc / cam.w;
    ctx.setTransform(k, 0, 0, k, -cam.x * k, -cam.y * k);

    var t = nowSec();
    var x0 = Math.max(0, Math.floor(cam.x / T) - 1);
    var x1 = Math.min(MW - 1, Math.ceil((cam.x + cam.w) / T) + 1);
    var y0 = Math.max(0, Math.floor(cam.y / T) - 1);
    var y1 = Math.min(MH - 1, Math.ceil((cam.y + cam.h) / T) + 1);

    for (var ty = y0; ty <= y1; ty++) {
      for (var tx = x0; tx <= x1; tx++) groundTile(ctx, tx, ty, t);
    }
    /* 物件按纵深 */
    for (var i = 0; i < OBJS.length; i++) {
      var o = OBJS[i];
      if (o.y < cam.y - 40 || o.y > cam.y + cam.h + 60) continue;
      o.fn(ctx);
    }
  }

  /* 覆盖旧的 applyCam / fitCam / buildAll */
  window.applyCam = applyCam;
  function applyCam() {
    renderWorld();
    positionPins();
    if (typeof updateNPCPositions === 'function') updateNPCPositions();
  }
  function fitCam() {
    var r = sceneEl.getBoundingClientRect();
    if (!r.width) return;
    cam.h = cam.w * r.height / r.width;
    if (cam.h > HPX) cam.h = HPX;
    cam.x = Math.max(0, Math.min(WPX - cam.w, cam.x));
    cam.y = Math.max(0, Math.min(HPX - cam.h, cam.y));
    applyCam();
  }
  window.fitCam = fitCam;
  window.buildAll = function () {
    buildWorld();
    buildPins();
    fitCam();
    panTo(AREAS.village.x, AREAS.village.y, false);
  };

  /* 拖拽/缩放已在旧代码绑定，这里只保证裁剪边界正确 */
  var oldClamp = window.clampCam;
  window.clampCam = function () {
    cam.x = Math.max(0, Math.min(WPX - cam.w, cam.x));
    cam.y = Math.max(0, Math.min(HPX - cam.h, cam.y));
  };

  /* =====================================================================
     六、采集点：HTML 圆点（不再用 SVG 热点，点击更可靠）
     ===================================================================== */
  var pinLayer = document.createElement('div');
  pinLayer.id = 'hotLayer';
  sceneEl.appendChild(pinLayer);

  var PIN_POS = {
    caiyuan: { x: 35 * T, y: 22 * T },
    daotian: { x: 10 * T, y: 43 * T },
    laoqiang: { x: 15 * T, y: 17.5 * T },
    chitang: { x: 32 * T, y: 44 * T },
    guanmu: { x: 55 * T, y: 10 * T }
  };

  function buildPins() {
    pinLayer.innerHTML = CONFIG.spots.map(function (sp) {
      var lk = (typeof spotLocked === 'function') && spotLocked(sp);
      return '<div class="pin' + (lk ? ' locked' : '') + '" data-s="' + sp.id + '">' +
        '<div class="dot">' + (lk ? '🔒' : sp.emoji) + '</div><b>' + sp.name + '</b></div>';
    }).join('');
    Array.prototype.forEach.call(pinLayer.children, function (el) {
      el.addEventListener('pointerdown', function (e) { e.stopPropagation(); }, true);
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        openSpot(el.getAttribute('data-s'));
      });
    });
    positionPins();
  }
  function positionPins() {
    var r = sceneEl.getBoundingClientRect();
    if (!r.width) return;
    var k = r.width / cam.w;
    Array.prototype.forEach.call(pinLayer.children, function (el) {
      var id = el.getAttribute('data-s');
      var p = PIN_POS[id];
      if (!p) { el.style.display = 'none'; return; }
      var sx = (p.x - cam.x) * k, sy = (p.y - cam.y) * k;
      var vis = sx > -50 && sx < r.width + 50 && sy > 20 && sy < r.height - 10;
      el.style.display = vis ? 'flex' : 'none';
      el.style.left = sx + 'px';
      el.style.top = sy + 'px';
    });
  }
  window.renderHotspots = function () { buildPins(); };

  /* 场景内的按钮/页签不要触发地图拖拽（旧代码的 pointerdown 会抢走 click） */
  ['areaNav', 'zoomBox', 'hud'].forEach(function (cls) {
    var el = sceneEl.querySelector('.' + cls);
    if (!el) return;
    el.addEventListener('pointerdown', function (e) { e.stopPropagation(); }, true);
  });

  /* =====================================================================
     七、子场景：同一个瓦片引擎，只是换一张小地图
     ===================================================================== */
  var SPOT_BG = {
    caiyuan: function (g) {
      fill(g, 0, 0, 21, 13, 0);
      fill(g, 0, 3, 21, 4, 1);
      fill(g, 4, 6, 8, 10, 3); fill(g, 12, 6, 17, 10, 3);
    },
    daotian: function (g) {
      fill(g, 0, 0, 21, 13, 0);
      fill(g, 2, 4, 9, 10, 4); fill(g, 12, 4, 19, 10, 4);
      fill(g, 10, 4, 11, 10, 3);
      fill(g, 0, 2, 21, 3, 1);
    },
    laoqiang: function (g) {
      fill(g, 0, 0, 21, 13, 0);
      fill(g, 0, 9, 21, 13, 1);
      fill(g, 0, 6, 21, 6, 7);
    },
    chitang: function (g) {
      fill(g, 0, 0, 21, 13, 0);
      fill(g, 3, 4, 18, 12, 4);
      fill(g, 2, 3, 3, 12, 5); fill(g, 18, 4, 19, 12, 5);
      fill(g, 8, 1, 9, 4, 6);
    },
    guanmu: function (g) {
      fill(g, 0, 0, 21, 13, 0);
      fill(g, 0, 10, 21, 13, 7);
    }
  };
  function newMap(w, h) { return { w: w, h: h, g: new Uint8Array(w * h), objs: [] }; }
  function fill(m, x0, y0, x1, y1, v) {
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
      if (x >= 0 && y >= 0 && x < m.w && y < m.h) m.g[y * m.w + x] = v;
    }
  }
  function mget(m, x, y) { return (x < 0 || y < 0 || x >= m.w || y >= m.h) ? -1 : m.g[y * m.w + x]; }
  function mobj(m, tx, ty, fn) {
    var x = tx * T + T / 2, y = ty * T + T;
    m.objs.push({ y: y, fn: function (c) { fn(c, x, y); } });
  }

  function buildSpotMap(id) {
    var m = newMap(21, 13);
    var base = SPOT_BG[id] || SPOT_BG.caiyuan;
    /* 先铺草地，再按 id 覆盖 */
    fill(m, 0, 0, 20, 12, 0);
    if (id === 'caiyuan') {
      fill(m, 1, 2, 20, 2, 1);
      fill(m, 4, 5, 9, 10, 3); fill(m, 12, 5, 17, 10, 3);
      fill(m, 4, 3, 9, 4, 0); fill(m, 12, 3, 17, 4, 0);
      for (var i = 0; i < 6; i++) for (var j = 0; j < 4; j++) {
        (function (a, b) { mobj(m, a, b, cabbage); })(4.4 + i * 0.95, 5.6 + j * 1.3);
      }
      for (var i2 = 0; i2 < 6; i2++) for (var j2 = 0; j2 < 4; j2++) {
        (function (a, b) { mobj(m, a, b, cabbage); })(12.4 + i2 * 0.95, 5.6 + j2 * 1.3);
      }
      mobj(m, 1.5, 12, function (c, x, y) { fence(c, x - 8, y, x + 130, y); });
      mobj(m, 19.5, 10, function (c, x, y) { barrel(c, x, y); });
      mobj(m, 2.5, 8, function (c, x, y) { scarecrow(c, x, y); });
      mobj(m, 10.5, 3, function (c, x, y) { tree(c, x, y, 'tree', 4); });
      mobj(m, 18, 2, function (c, x, y) { tree(c, x, y, 'fruit', 2); });
    } else if (id === 'daotian') {
      fill(m, 1, 4, 9, 11, 4); fill(m, 12, 4, 20, 11, 4);
      fill(m, 10, 4, 11, 11, 3); fill(m, 0, 10, 21, 12, 3);
      fill(m, 0, 1, 21, 2, 1);
      for (var r = 0; r < 7; r++) {
        for (var k = 0; k < 8; k++) {
          (function (a, b) { mobj(m, a, b, function (c, x, y) { px(c, x - 1, y - 5, 1.4, 5, '#7fae52'); px(c, x + 1, y - 5, 1.4, 5, '#5f9a44'); }); })(1.6 + k * 1.0, 4.8 + r * 1.0);
          (function (a, b) { mobj(m, a, b, function (c, x, y) { px(c, x - 1, y - 5, 1.4, 5, '#7fae52'); px(c, x + 1, y - 5, 1.4, 5, '#5f9a44'); }); })(12.4 + k * 1.0, 4.8 + r * 1.0);
        }
      }
      mobj(m, 10.5, 8, function (c, x, y) { scarecrow(c, x, y); });
      mobj(m, 2, 12, function (c, x, y) { hay(c, x, y); });
      mobj(m, 19, 3, function (c, x, y) { tree(c, x, y, 'tree', 7); });
    } else if (id === 'laoqiang') {
      fill(m, 0, 10, 20, 12, 7);
      fill(m, 0, 3, 20, 3, 1);
      m.objs.push({ y: 6 * T + 8, fn: function (c) { oldWall(c, -2, 6 * T + 8, 22); } });
      mobj(m, 3, 9, function (c, x, y) { bush(c, x, y, 1); });
      mobj(m, 16, 9.5, function (c, x, y) { bush(c, x, y, 1.1); });
      mobj(m, 8, 9, function (c, x, y) { rock(c, x, y, 0.8); });
      mobj(m, 13, 8, function (c, x, y) { barrel(c, x, y); });
      mobj(m, 18.5, 11, function (c, x, y) { crate(c, x, y); });
      mobj(m, 1.5, 12, function (c, x, y) { tree(c, x, y, 'pine', 9); });
    } else if (id === 'chitang') {
      fill(m, 2, 3, 19, 12, 4);
      fill(m, 1, 2, 2, 12, 5); fill(m, 19, 3, 20, 12, 5);
      fill(m, 8, 0, 8, 3, 6); fill(m, 9, 0, 9, 3, 6);
      for (var l = 0; l < 9; l++) {
        (function (a, b) { mobj(m, a, b, function (c, x, y) { lily(c, x, y); }); })(3 + hash(l, 1) * 15, 5 + hash(l, 2) * 6);
      }
      mobj(m, 3, 12, function (c, x, y) { reeds(c, x, y); });
      mobj(m, 6, 11, function (c, x, y) { reeds(c, x, y); });
      mobj(m, 17, 12, function (c, x, y) { reeds(c, x, y); });
      mobj(m, 20, 2, function (c, x, y) { bush(c, x, y, 1); });
      mobj(m, 0.5, 2, function (c, x, y) { tree(c, x, y, 'tree', 11); });
    } else {
      fill(m, 0, 9, 20, 12, 7);
      for (var bI = 0; bI < 14; bI++) {
        (function (a, b) { mobj(m, a, b, function (c, x, y) { bush(c, x, y, 0.85 + hash(a, b) * 0.5); }); })(1 + hash(bI, 4) * 19, 8 + hash(bI, 8) * 4);
      }
      mobj(m, 4, 6, function (c, x, y) { tree(c, x, y, 'tree', 13); });
      mobj(m, 15, 5, function (c, x, y) { tree(c, x, y, 'fruit', 14); });
      mobj(m, 9, 9, function (c, x, y) { rock(c, x, y, 1); });
      mobj(m, 12, 10, function (c, x, y) { rock(c, x, y, 0.7); });
    }
    m.objs.sort(function (a, b) { return a.y - b.y; });
    return m;
  }

  var spotCache = {};
  var spotRaf = 0;
  function drawSpot(id) {
    var art = document.getElementById('svArt');
    if (!art) return;
    art.style.backgroundImage = 'none';
    var cv = document.getElementById('svCanvas');
    if (!cv) {
      cv = document.createElement('canvas');
      cv.id = 'svCanvas';
      art.appendChild(cv);
    }
    var r = art.getBoundingClientRect();
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.max(1, Math.round(r.width * dpr));
    cv.height = Math.max(1, Math.round(r.height * dpr));
    var c2 = cv.getContext('2d');
    var map = spotCache[id] || (spotCache[id] = buildSpotMap(id));
    var mw = map.w * T, mh = map.h * T;
    var k = Math.max(cv.width / mw, cv.height / mh) * 1.06;
    c2.setTransform(1, 0, 0, 1, 0, 0);
    c2.clearRect(0, 0, cv.width, cv.height);
    var ox = (cv.width - mw * k) / 2, oy = (cv.height - mh * k) / 2;
    c2.setTransform(k, 0, 0, k, ox, oy);
    /* 背景草地铺满 */
    c2.fillStyle = PAL.grass[1];
    c2.fillRect(-40, -40, mw + 80, mh + 80);
    var t = nowSec(), oldG = G, oldW = CUR_W, oldH = CUR_H;
    /* 借用同样的地面绘制：临时把 G 换成小地图 */
    G = map.g; CUR_W = map.w; CUR_H = map.h;
    for (var y = 0; y < map.h; y++) for (var x = 0; x < map.w; x++) groundTile(c2, x, y, t);
    G = oldG; CUR_W = oldW; CUR_H = oldH;
    map.objs.forEach(function (o) { o.fn(c2); });

    cancelAnimationFrame(spotRaf);
    var tick = function () {
      if (!document.getElementById('spotView').classList.contains('show')) return;
      drawSpot(id);
    };
    spotRaf = requestAnimationFrame(tick);
  }

  var origOpen = window.openSpot;
  window.openSpot = function (id) {
    origOpen(id);
    var sv = document.getElementById('spotView');
    if (sv && sv.classList.contains('show')) {
      requestAnimationFrame(function () { drawSpot(id); });
    }
  };

  /* 村民：按世界比例缩放（原来 65px 高，比房子门还大） */
  window.updateNPCPositions = function () {
    var r = sceneEl.getBoundingClientRect();
    if (!r.width) return;
    var k = r.width / cam.w, sN = k * 17 / 36;   // 小人大约 17 世界像素高
    ['npc1', 'npc2', 'npc3'].forEach(function (id, i) {
      var el = document.getElementById(id), n = NPCS[i];
      if (!el) return;
      if (!n) { el.style.display = 'none'; return; }
      var sx = (n.x - cam.x) * k, sy = (n.y - cam.y) * k;
      var vis = sx > -40 && sx < r.width + 40 && sy > -40 && sy < r.height + 40;
      el.style.display = vis ? 'block' : 'none';
      el.style.transformOrigin = 'left top';
      el.style.transform = 'scale(' + sN.toFixed(3) + ')';
      el.style.left = (sx - 12 * sN) + 'px';
      el.style.top = (sy - 36 * sN) + 'px';
    });
  };

  /* =====================================================================
     八、初始化
     ===================================================================== */
  function boot() {
    /* 世界坐标：采集点 / 区域 */
    CONFIG.spots.forEach(function (sp) {
      if (PIN_POS[sp.id]) sp.pos = { x: PIN_POS[sp.id].x, y: PIN_POS[sp.id].y };
    });
    AREAS.village.x = 26 * T; AREAS.village.y = 26 * T;
    AREAS.town.x = 63 * T; AREAS.town.y = 29 * T;
    AREAS.wild.x = 16 * T; AREAS.wild.y = 10 * T;
    AREAS.bamboo.x = 66 * T; AREAS.bamboo.y = 14 * T;
    AREAS.farm = { x: 12 * T, y: 48 * T, name: '农田' };

    /* NPC 挪到新村子 */
    if (typeof NPCS !== 'undefined' && NPCS.length) {
      NPCS[0].x = 43 * T; NPCS[0].y = 30 * T; NPCS[0].tx = NPCS[0].x; NPCS[0].ty = NPCS[0].y;
      NPCS[1].x = 39 * T; NPCS[1].y = 25 * T; NPCS[1].tx = NPCS[1].x; NPCS[1].ty = NPCS[1].y;
      NPCS[2].x = 47 * T; NPCS[2].y = 32 * T; NPCS[2].tx = NPCS[2].x; NPCS[2].ty = NPCS[2].y;
    }

    buildWorld();
    buildPins();
    fitCam();
    panTo(AREAS.village.x, AREAS.village.y, false);

    /* 初次进入若已在主界面 */
    if (!document.getElementById('mainScreen').classList.contains('hidden')) {
      applyCam();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  /* 每帧：地图动画（水面波光、夜晚灯光） */
  var last = 0;
  function loop(ts) {
    if (ts - last > 90) {
      last = ts;
      var cur = sceneEl.classList.contains('isNight');
      if (cur !== lastNight) { lastNight = cur; }
      renderWorld();
      positionPins();
    }
    requestAnimationFrame(loop);
  }
  var lastNight = null;
  requestAnimationFrame(loop);

  window.__scene2 = { cam: cam, render: renderWorld, WPX: WPX, HPX: HPX, getT: getT, OBJS: OBJS, kenReady: function(){return kenReady;} };
})();
