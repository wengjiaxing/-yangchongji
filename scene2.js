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

  /* ================= 等距 SVG 绘制（自宿主合并，唯一 2D 引擎文件） ================= */
/* ---------- 等距世界（可拖拽的大地图） ---------- */
const svgNum=n=>Math.round(n*10)/10;
const svgPts=a=>a.map(p=>svgNum(p[0])+','+svgNum(p[1])).join(' ');
const lerpP=(p,q,t)=>[p[0]+(q[0]-p[0])*t, p[1]+(q[1]-p[1])*t];
const ISO_WORLD={w:1520,h:1010};
const OBJ=[];                    // 立体物件，按 y 排序后绘制（近的盖远的）
function addObj(y,s){ OBJ.push({y:y,s:s}); }
// 固定种子随机，保证每次打开草地纹理一样（不会闪）
function makeRnd(seed){
  let t=seed>>>0;
  return function(){ t+=0x6D2B79F5; let r=Math.imul(t^t>>>15,1|t); r^=r+Math.imul(r^r>>>7,61|r);
    return ((r^r>>>14)>>>0)/4294967296; };
}
const wrnd=makeRnd(20261208);
const rr=(a,b)=>a+wrnd()*(b-a);

// 沿墙面 A→B 取一条带状四边形（t=沿边比例，v=相对墙顶的垂直偏移）
function wallBand(A,B,t1,t2,v1,v2){
  const a1=lerpP(A,B,t1), a2=lerpP(A,B,t2);
  return svgPts([[a1[0],a1[1]+v1],[a2[0],a2[1]+v1],[a2[0],a2[1]+v2],[a1[0],a1[1]+v2]]);
}
// 平滑折线（二次贝塞尔串），画路用
function smoothPath(pts){
  if(pts.length<2) return '';
  let d=`M${svgNum(pts[0][0])},${svgNum(pts[0][1])}`;
  for(let i=1;i<pts.length-1;i++){
    const mx=(pts[i][0]+pts[i+1][0])/2, my=(pts[i][1]+pts[i+1][1])/2;
    d+=` Q${svgNum(pts[i][0])},${svgNum(pts[i][1])} ${svgNum(mx)},${svgNum(my)}`;
  }
  const n=pts.length-1;
  d+=` L${svgNum(pts[n][0])},${svgNum(pts[n][1])}`;
  return d;
}
// 屋面瓦纹
function roofTex(A,P,Q,n){
  let s='';
  for(let i=1;i<n;i++){
    const t=i/n, p1=lerpP(A,P,t), p2=lerpP(A,Q,t);
    s+=`<line x1="${svgNum(p1[0])}" y1="${svgNum(p1[1])}" x2="${svgNum(p2[0])}" y2="${svgNum(p2[1])}"
      stroke="rgba(0,0,0,.10)" stroke-width="1"/>`;
  }
  return s;
}
/* ---------- 建筑 ---------- */
function isoBuilding(o){
  const {x,y,a,b,h}=o;
  const L=[x-a,y], B=[x,y+b], R=[x+a,y], T=[x,y-b];
  const wallL=o.wallL||'#e6c79c', wallR=o.wallR||'#f3ddba';
  const roofL=o.roofL||'#a4553c', roofR=o.roofR||'#c9704f';
  let s='';
  s+=`<ellipse cx="${x}" cy="${y+b*0.9}" rx="${svgNum(a*1.35)}" ry="${svgNum(b*0.8)}" fill="rgba(28,58,24,.18)"/>`;
  // 石砌墙基
  s+=`<polygon points="${svgPts([[L[0],L[1]+h-4],[B[0],B[1]+h-4],[R[0],R[1]+h-4],[R[0],R[1]+h],[B[0],B[1]+h],[L[0],L[1]+h]])}" fill="rgba(60,50,35,.28)"/>`;
  // 左墙（偏暗）
  s+=`<polygon points="${svgPts([L,B,[B[0],B[1]+h],[L[0],L[1]+h]])}" fill="${wallL}"/>`;
  // 右墙（受光）
  s+=`<polygon points="${svgPts([B,R,[R[0],R[1]+h],[B[0],B[1]+h]])}" fill="${wallR}"/>`;
  // 墙角竖线
  s+=`<line x1="${B[0]}" y1="${B[1]}" x2="${B[0]}" y2="${B[1]+h}" stroke="rgba(0,0,0,.10)" stroke-width="1"/>`;
  // 屋顶
  if(o.flat){
    s+=`<polygon points="${svgPts([T,R,B,L])}" fill="${roofR}" stroke="${roofL}" stroke-width="2.5"/>`;
    s+=`<polygon points="${svgPts([[T[0],T[1]+3],[R[0],R[1]+3],[B[0],B[1]+3],[L[0],L[1]+3]])}" fill="none" stroke="rgba(0,0,0,.08)" stroke-width="1"/>`;
  } else {
    const A=[x, y-(o.roofH||a*0.92)];
    s+=`<polygon points="${svgPts([T,R,B,L])}" fill="${roofR}"/>`;
    s+=`<polygon points="${svgPts([L,B,A])}" fill="${roofL}"/>`;
    s+=`<polygon points="${svgPts([B,R,A])}" fill="${roofR}"/>`;
    s+=roofTex(A,L,B,5)+roofTex(A,B,R,5);
    s+=`<polyline points="${svgPts([L,A,R])}" fill="none" stroke="rgba(255,255,255,.30)" stroke-width="2"/>`;
    s+=`<polyline points="${svgPts([L,B,R])}" fill="none" stroke="rgba(0,0,0,.14)" stroke-width="2"/>`;
    // 屋脊装饰
    if(o.finial) s+=`<circle cx="${A[0]}" cy="${A[1]-3}" r="3.2" fill="${roofL}" stroke="#8a6b4a" stroke-width="1"/>`;
  }
  // 门（右墙正面）
  if(o.door!==false){
    s+=`<polygon points="${wallBand(B,R,.30,.62,h*.42,h*.99)}" fill="${o.doorCol||'#7a5238'}"/>`;
    s+=`<polygon points="${wallBand(B,R,.315,.605,h*.44,h*.97)}" fill="${o.doorCol||'#8c6244'}" opacity=".55"/>`;
    s+=`<polygon points="${wallBand(B,R,.30,.62,h*.42,h*.46)}" fill="rgba(0,0,0,.18)"/>`;
  }
  // 窗
  if(o.win!==false){
    s+=`<polygon class="win" points="${wallBand(B,R,.72,.90,h*.34,h*.62)}" fill="#9ad7f2" stroke="#fff8e6" stroke-width="1.4"/>`;
    s+=`<polygon class="win" points="${wallBand(L,B,.34,.52,h*.34,h*.62)}" fill="#7fc3e4" stroke="rgba(255,248,230,.8)" stroke-width="1.2"/>`;
    s+=`<line x1="${svgNum(x+a*.02)}" y1="${svgNum(y+b+h*.34)}" x2="${svgNum(x+a*.02)}" y2="${svgNum(y+b+h*.62)}" stroke="rgba(255,248,230,.9)" stroke-width="1"/>`;
  }
  // 烟囱（底部扎进屋面，不能悬空）
  if(o.chimney){
    const rh=o.roofH||a*.9;
    const cx=x+a*.34, baseY=y-rh*0.50;   // 这个位置的屋面高度约 y-rh*0.66
    s+=`<rect x="${svgNum(cx-4)}" y="${svgNum(baseY-26)}" width="8" height="32" fill="#a2735a" stroke="#8a5b46" stroke-width="1"/>`;
    s+=`<rect x="${svgNum(cx-5)}" y="${svgNum(baseY-28)}" width="10" height="4.5" fill="#8a5b46"/>`;
    s+=`<g class="smoke" opacity=".45">`+
       `<circle cx="${svgNum(cx)}" cy="${svgNum(baseY-36)}" r="4" fill="#fff"/>`+
       `<circle cx="${svgNum(cx+5)}" cy="${svgNum(baseY-50)}" r="6" fill="#fff" opacity=".65"/>`+
       `<animateTransform attributeName="transform" type="translate" values="0 0; 5 -14; 0 0" dur="6s" repeatCount="indefinite"/>`+
       `</g>`;
  }
  // 遮阳棚（小卖部）
  if(o.awning){
    for(let i=0;i<7;i++){
      const t1=.06+i*.128, t2=t1+.064;
      s+=`<polygon points="${wallBand(B,R,t1,t2,h*.28,h*.46)}" fill="${i%2?o.awning:'#fff6e2'}"/>`;
    }
    s+=`<polygon points="${wallBand(B,R,.04,.96,h*.46,h*.50)}" fill="rgba(0,0,0,.16)"/>`;
  }
  // 招牌（贴着正面墙，带木框与三个小灯）
  if(o.sign){
    const c=o.signCol||'#7a4a2c';
    const v1=h*.05, v2=h*.19;
    const q1=lerpP(B,R,.30), q2=lerpP(B,R,.72);
    s+=`<polygon points="${svgPts([[q1[0],q1[1]+v1],[q2[0],q2[1]+v1],[q2[0],q2[1]+v2],[q1[0],q1[1]+v2]])}"
      fill="${c}" stroke="#4a2c18" stroke-width="1.2" stroke-linejoin="round"/>`;
    [.38,.50,.62].forEach(t=>{
      const p=lerpP(B,R,t);
      s+=`<circle cx="${svgNum(p[0])}" cy="${svgNum(p[1]+(v1+v2)/2)}" r="1.9" fill="#ffe9a8"/>`;
    });
  }
  return s;
}
// 谷仓：大木门 + 横板
function barn(x,y,a,b,h){
  let s=isoBuilding({x,y,a,b,h,wallL:'#c07a4e',wallR:'#d99462',roofL:'#6f4632',roofR:'#8d5b40',
    roofH:a*.5,win:false,door:false,finial:true});
  const B=[x,y+b], R=[x+a,y];
  s+=`<polygon points="${wallBand(B,R,.26,.74,h*.30,h*.99)}" fill="#8a5a3a" stroke="#6f4632" stroke-width="1.4"/>`;
  s+=`<line x1="${svgNum(B[0]+a*.26)}" y1="${svgNum(B[1]+h*.30)}" x2="${svgNum(B[0]+a*.74)}" y2="${svgNum(B[1]+h*.99)}" stroke="#6f4632" stroke-width="1.2"/>`;
  s+=`<line x1="${svgNum(B[0]+a*.74)}" y1="${svgNum(B[1]+h*.30)}" x2="${svgNum(B[0]+a*.26)}" y2="${svgNum(B[1]+h*.99)}" stroke="#6f4632" stroke-width="1.2"/>`;
  s+=`<polygon points="${wallBand(B,R,.34,.66,h*.18,h*.26)}" fill="#8a5a3a"/>`;
  return s;
}
// 小卖部（带棚子与招牌）
function shop(x,y,a,b,h,wall,roof,awn){
  return isoBuilding({x,y,a,b,h,wallL:wall[0],wallR:wall[1],roofL:roof[0],roofR:roof[1],
    roofH:a*.55,awning:awn,sign:true,chimney:false});
}
// 钟楼
function tower(x,y){
  const a=22,b=11,h=78;
  let s=isoBuilding({x,y,a,b,h,wallL:'#d8c6a4',wallR:'#efdfc1',roofL:'#6f4b64',roofR:'#8d5f7d',
    roofH:a*1.5,win:false,door:true,finial:true});
  // 钟面
  s+=`<circle cx="${x}" cy="${svgNum(y+b+h*.60)}" r="8" fill="#fff8e6" stroke="#8a6b4a" stroke-width="2"/>`;
  s+=`<line x1="${x}" y1="${svgNum(y+b+h*.60)}" x2="${x}" y2="${svgNum(y+b+h*.60-5)}" stroke="#5a4030" stroke-width="1.6"/>`;
  s+=`<line x1="${x}" y1="${svgNum(y+b+h*.60)}" x2="${svgNum(x+4)}" y2="${svgNum(y+b+h*.60+1)}" stroke="#5a4030" stroke-width="1.6"/>`;
  return s;
}
// 风车磨坊
function mill(x,y,a,b,h){
  let s=isoBuilding({x,y,a,b,h,wallL:'#e3d3ae',wallR:'#f0e2c2',roofL:'#8c6b4f',roofR:'#a5835f',roofH:a,door:true,win:true});
  const hx=x, hy=y-Math.round(h*.18);
  s+=`<g><animateTransform attributeName="transform" type="rotate" from="0 ${hx} ${hy}" to="360 ${hx} ${hy}" dur="22s" repeatCount="indefinite"/>`;
  s+=`<circle cx="${hx}" cy="${hy}" r="2.5" fill="#6b5238"/>`;
  [0,72,144,216,288].forEach(deg=>{
    s+=`<g transform="rotate(${deg} ${hx} ${hy})">`+
      `<rect x="${hx-1.5}" y="${hy-28}" width="3" height="28" fill="#8a6b4a"/>`+
      `<polygon points="${hx+1.5},${hy-28} ${hx+10},${hy-23} ${hx+10},${hy-12} ${hx+1.5},${hy-17}" fill="#f6efdb" stroke="#cbbf9e" stroke-width=".8"/>`+
      `</g>`;
  });
  return s+'</g>';
}
// 水井
function well(x,y){
  return `<ellipse cx="${x}" cy="${y+16}" rx="18" ry="7" fill="rgba(28,58,24,.18)"/>`+
    `<polygon points="${svgPts([[x-14,y],[x,y+7],[x,y+21],[x-14,y+14]])}" fill="#b0a68d"/>`+
    `<polygon points="${svgPts([[x,y+7],[x+14,y],[x+14,y+14],[x,y+21]])}" fill="#d3c9b0"/>`+
    `<ellipse cx="${x}" cy="${y+1}" rx="13" ry="6" fill="#8e8577"/>`+
    `<ellipse cx="${x}" cy="${y+2}" rx="9" ry="4" fill="#5f8fb8"/>`+
    `<ellipse cx="${x}" cy="${y+1}" rx="5" ry="2" fill="#8dc0e0" opacity=".85"/>`+
    `<rect x="${x-11}" y="${y-24}" width="2.5" height="26" fill="#8a6b4a"/>`+
    `<rect x="${x+9}" y="${y-24}" width="2.5" height="26" fill="#8a6b4a"/>`+
    `<polygon points="${svgPts([[x-18,y-23],[x,y-33],[x+18,y-23]])}" fill="#a4553c"/>`+
    `<polygon points="${svgPts([[x-18,y-23],[x,y-33],[x-18,y-25]])}" fill="#8d4832"/>`+
    `<rect x="${x-1}" y="${y-18}" width="2" height="11" fill="#6b5238"/>`+
    `<rect x="${x-9}" y="${y-12}" width="8" height="6" rx="1" fill="#9c8465"/>`;
}
function haystack(x,y){
  return `<ellipse cx="${x}" cy="${y+10}" rx="21" ry="7" fill="rgba(28,58,24,.18)"/>`+
    `<path d="M${x-19},${y+9} Q${x-15},${y-14} ${x},${y-24} Q${x+15},${y-14} ${x+19},${y+9} Z" fill="#e8c25c"/>`+
    `<path d="M${x-19},${y+9} Q${x-15},${y-14} ${x},${y-24}" stroke="#cfa740" stroke-width="2" fill="none"/>`+
    `<path d="M${x-11},${y+7} Q${x-7},${y-10} ${x},${y-17}" stroke="#c99f3a" stroke-width="2" fill="none"/>`+
    `<path d="M${x+6},${y+7} Q${x+9},${y-8} ${x+2},${y-15}" stroke="#c99f3a" stroke-width="2" fill="none"/>`;
}
/* ---------- 植被 ---------- */
function tree(x,y,r,shade){
  const c1=shade||'#4f9e5c', c2=shade?'#63b06f':'#5fb26a', c3=shade?'#3f8a4e':'#448a52';
  return `<ellipse cx="${x}" cy="${y+2}" rx="${svgNum(r*1.15)}" ry="${svgNum(r*.42)}" fill="rgba(28,58,24,.16)"/>`+
    `<rect x="${svgNum(x-3.5)}" y="${svgNum(y-8)}" width="7" height="22" fill="#8a6038"/>`+
    `<circle cx="${svgNum(x-r*.62)}" cy="${svgNum(y-r*.55)}" r="${svgNum(r*.66)}" fill="${c3}"/>`+
    `<circle cx="${svgNum(x+r*.58)}" cy="${svgNum(y-r*.5)}" r="${svgNum(r*.62)}" fill="${c3}"/>`+
    `<circle cx="${x}" cy="${svgNum(y-r*.85)}" r="${svgNum(r*.86)}" fill="${c2}"/>`+
    `<circle cx="${svgNum(x-r*.2)}" cy="${svgNum(y-r*.95)}" r="${svgNum(r*.5)}" fill="${c1}" opacity=".85"/>`;
}
function pine(x,y,r){
  return `<ellipse cx="${x}" cy="${y+2}" rx="${svgNum(r*.9)}" ry="${svgNum(r*.32)}" fill="rgba(28,58,24,.16)"/>`+
    `<rect x="${svgNum(x-2.5)}" y="${svgNum(y-6)}" width="5" height="16" fill="#7a5636"/>`+
    `<polygon points="${svgNum(x)},${svgNum(y-r*2.1)} ${svgNum(x-r*.8)},${svgNum(y-r*.55)} ${svgNum(x+r*.8)},${svgNum(y-r*.55)}" fill="#357a4a"/>`+
    `<polygon points="${svgNum(x)},${svgNum(y-r*1.7)} ${svgNum(x-r)},${svgNum(y-r*.25)} ${svgNum(x+r)},${svgNum(y-r*.25)}" fill="#3f8d55"/>`+
    `<polygon points="${svgNum(x)},${svgNum(y-r*1.3)} ${svgNum(x-r*1.1)},${svgNum(y+2)} ${svgNum(x+r*1.1)},${svgNum(y+2)}" fill="#4a9c60"/>`;
}
function bamboo(x,y,h){
  let s=`<ellipse cx="${x}" cy="${y+2}" rx="${h*.22}" ry="${h*.08}" fill="rgba(28,58,24,.14)"/>`;
  for(let i=-1;i<=1;i++){
    const bx=x+i*h*.16, hh=h*(i===0?1:.78);
    s+=`<path d="M${bx},${y} Q${svgNum(bx+i*3)},${svgNum(y-hh*.6)} ${svgNum(bx+i*5)},${svgNum(y-hh)}" stroke="#7aa84f" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    for(let k=1;k<=3;k++){
      const ly=y-hh*(k/4), lx=bx+i*4*(k/4);
      s+=`<ellipse cx="${svgNum(lx+i*9)}" cy="${svgNum(ly)}" rx="9" ry="2.6" fill="#5fa04c" transform="rotate(${i*18} ${svgNum(lx+i*9)} ${svgNum(ly)})"/>`;
      s+=`<ellipse cx="${svgNum(lx-i*9)}" cy="${svgNum(ly-4)}" rx="8" ry="2.2" fill="#6cb157" transform="rotate(${-i*18} ${svgNum(lx-i*9)} ${svgNum(ly-4)})"/>`;
    }
  }
  return s;
}
function bush(x,y,r){
  return `<ellipse cx="${x}" cy="${y+2}" rx="${svgNum(r*1.3)}" ry="${svgNum(r*.45)}" fill="rgba(28,58,24,.16)"/>`+
    `<circle cx="${svgNum(x-r*.62)}" cy="${svgNum(y-r*.35)}" r="${svgNum(r*.72)}" fill="#4a9a58"/>`+
    `<circle cx="${x}" cy="${svgNum(y-r*.7)}" r="${svgNum(r*.88)}" fill="#59ad68"/>`+
    `<circle cx="${svgNum(x+r*.68)}" cy="${svgNum(y-r*.3)}" r="${svgNum(r*.66)}" fill="#428c51"/>`+
    `<circle cx="${svgNum(x+r*.2)}" cy="${svgNum(y-r*.75)}" r="2" fill="#e0554f"/>`+
    `<circle cx="${svgNum(x-r*.34)}" cy="${svgNum(y-r*.5)}" r="2" fill="#e0554f"/>`;
}
function rock(x,y,r){
  return `<ellipse cx="${x}" cy="${y+2}" rx="${svgNum(r*1.1)}" ry="${svgNum(r*.4)}" fill="rgba(28,58,24,.16)"/>`+
    `<path d="M${svgNum(x-r)},${y} q${svgNum(r*.2)},${svgNum(-r*.95)} ${svgNum(r*.9)},${svgNum(-r*.8)}
      q${svgNum(r*.7)},${svgNum(-r*.2)} ${svgNum(r*.5)},${svgNum(r*.8)} z" fill="#b8b6ab"/>`+
    `<path d="M${svgNum(x-r*.1)},${svgNum(y-r*.75)} q${svgNum(r*.4)},${svgNum(-r*.16)} ${svgNum(r*.7)},${svgNum(r*.1)}" stroke="rgba(255,255,255,.5)" stroke-width="1.4" fill="none"/>`;
}
function stump(x,y){
  return `<ellipse cx="${x}" cy="${y+2}" rx="9" ry="3" fill="rgba(28,58,24,.16)"/>`+
    `<rect x="${x-7}" y="${y-15}" width="14" height="16" rx="2" fill="#8a6038"/>`+
    `<ellipse cx="${x}" cy="${y-15}" rx="7" ry="3" fill="#c09a6a"/>`+
    `<ellipse cx="${x}" cy="${y-15}" rx="4" ry="1.6" fill="#a07f52"/>`;
}
function log(x,y){
  return `<ellipse cx="${x}" cy="${y+3}" rx="15" ry="5" fill="rgba(28,58,24,.14)"/>`+
    `<rect x="${x-14}" y="${y-9}" width="28" height="11" rx="5" fill="#8a6038"/>`+
    `<ellipse cx="${x-14}" cy="${y-3.5}" rx="3.6" ry="5.5" fill="#c09a6a"/>`+
    `<path d="M${x-6},${y-9} q3,5 0,10" stroke="#6e4a2c" stroke-width="1.4" fill="none"/>`;
}
function mushroom(x,y){
  return `<rect x="${x-1.4}" y="${y-6}" width="3" height="7" fill="#fff2df"/>`+
    `<path d="M${x-6},${y-5} q6,-8 12,0 z" fill="#e05c4e"/>`+
    `<circle cx="${x-2}" cy="${y-7.4}" r="1.2" fill="#fff"/><circle cx="${x+2.4}" cy="${y-6.6}" r="1" fill="#fff"/>`;
}
function reeds(x,y){
  let s='';
  for(let i=0;i<5;i++){
    const dx=-8+i*4;
    s+=`<path d="M${x+dx},${y} q${i-2},-10 ${i-2},-18" stroke="#6aa64d" stroke-width="1.6" fill="none"/>`;
    if(i%2===0) s+=`<ellipse cx="${x+dx+(i-2)}" cy="${y-19}" rx="2" ry="4" fill="#a5713f"/>`;
  }
  return s;
}
function fence(x,y,n,step,dir){
  let s='', tops=[];
  for(let i=0;i<n;i++) tops.push([x+dir*step*i, y+step*.45*i]);
  s+=`<polyline points="${svgPts(tops.map(p=>[p[0],p[1]-8]))}" stroke="#d6a86c" stroke-width="2.2" fill="none"/>`;
  s+=`<polyline points="${svgPts(tops.map(p=>[p[0],p[1]-3]))}" stroke="#c1924f" stroke-width="2.2" fill="none"/>`;
  tops.forEach(p=>{ s+=`<rect x="${svgNum(p[0]-1.8)}" y="${svgNum(p[1]-11)}" width="3.6" height="13" rx="1" fill="#a87c46"/>`; });
  return s;
}
function stoneWall(x,y,n,dir){
  const d=dir||1;
  let s='';
  for(let i=0;i<n;i++){
    const px=x+d*i*18, py=y+i*9*d;
    s+=`<rect x="${px-10}" y="${py-15}" width="20" height="15" rx="2.5" fill="${i%2?'#cdc4b1':'#c0b6a2'}" stroke="#a89d88" stroke-width=".9"/>`;
    if(i%2===0) s+=`<rect x="${px-6}" y="${py-28}" width="14" height="13" rx="2.5" fill="#d2c9b6" stroke="#a89d88" stroke-width=".9"/>`;
    if(i%3===1) s+=`<path d="M${px-7},${py-16} q4,-3 8,0" stroke="#6b8a4a" stroke-width="2" fill="none"/>`;
  }
  return s;
}
function lanternPost(x,y){
  return `<ellipse cx="${x}" cy="${y+2}" rx="7" ry="2.6" fill="rgba(28,58,24,.16)"/>`+
    `<rect x="${x-1.6}" y="${y-34}" width="3.2" height="35" fill="#6b5238"/>`+
    `<path d="M${x},${y-34} q10,0 12,-4" stroke="#6b5238" stroke-width="2" fill="none"/>`+
    `<circle class="lampHalo" cx="${x+13}" cy="${y-30}" r="24" fill="rgba(255,214,110,.45)"/>`+
    `<ellipse cx="${x+13}" cy="${y-30}" rx="5" ry="6.5" fill="#ff6a5a" stroke="#c9483a" stroke-width="1"/>`+
    `<rect x="${x+11}" y="${y-38}" width="4" height="2.4" fill="#c9483a"/>`;
}
function lamp(x,y){
  return `<rect x="${x-1.6}" y="${y-32}" width="3.2" height="32" fill="#6b5238"/>`+
    `<circle class="lampHalo" cx="${x}" cy="${y-36}" r="26" fill="rgba(255,214,110,.5)"/>`+
    `<circle cx="${x}" cy="${y-36}" r="4.4" fill="#ffd97a" stroke="#c9922f" stroke-width="1"/>`+
    `<path d="M${x-6},${y-40} h12" stroke="#6b5238" stroke-width="2"/>`;
}
function crate(x,y){
  return `<ellipse cx="${x}" cy="${y+13}" rx="9" ry="3" fill="rgba(28,58,24,.16)"/>`+
    `<polygon points="${svgPts([[x-8,y],[x,y+5],[x+8,y],[x,y-5]])}" fill="#cf9f63" stroke="#a87c46" stroke-width=".8"/>`+
    `<polygon points="${svgPts([[x-8,y],[x,y+5],[x,y+13],[x-8,y+8]])}" fill="#a87c46"/>`+
    `<polygon points="${svgPts([[x,y+5],[x+8,y],[x+8,y+8],[x,y+13]])}" fill="#bd8f52"/>`;
}
function jar(x,y){
  return `<ellipse cx="${x}" cy="${y+7}" rx="7" ry="3" fill="rgba(28,58,24,.16)"/>`+
    `<path d="M${x-6},${y+6} q0,-9 2,-11 h8 q2,2 2,11 z" fill="#9b7b56"/>`+
    `<ellipse cx="${x}" cy="${y-5}" rx="6" ry="2.5" fill="#6b5238"/>`+
    `<ellipse cx="${x}" cy="${y-5}" rx="4.5" ry="1.6" fill="#3f5a78"/>`;
}
function scarecrow(x,y){
  return `<ellipse cx="${x}" cy="${y+2}" rx="10" ry="3" fill="rgba(28,58,24,.16)"/>`+
    `<rect x="${x-1.5}" y="${y-32}" width="3" height="34" fill="#8a6b4a"/>`+
    `<rect x="${x-13}" y="${y-24}" width="26" height="2.6" rx="1" fill="#8a6b4a"/>`+
    `<path d="M${x-8},${y-26} l8,-3 l8,3 l-2,15 l-12,0 z" fill="#e6b552"/>`+
    `<path d="M${x-8},${y-26} l8,2 l8,-2" stroke="#c99a3e" stroke-width="1" fill="none"/>`+
    `<circle cx="${x}" cy="${y-31}" r="5" fill="#f2dfb4"/>`+
    `<circle cx="${x-2}" cy="${y-31.6}" r=".9" fill="#5a4030"/><circle cx="${x+2}" cy="${y-31.6}" r=".9" fill="#5a4030"/>`+
    `<ellipse cx="${x}" cy="${y-36}" rx="10" ry="2.8" fill="#c99a5e"/>`+
    `<ellipse cx="${x}" cy="${y-38}" rx="5" ry="3.2" fill="#c99a5e"/>`;
}
function stall(x,y){
  let s=`<ellipse cx="${x}" cy="${y+8}" rx="30" ry="11" fill="rgba(28,58,24,.16)"/>`;
  s+=`<rect x="${x-19}" y="${y-10}" width="38" height="12" rx="2" fill="#a87c46"/>`;
  s+=`<rect x="${x-19}" y="${y-12}" width="38" height="4" rx="2" fill="#cf9f63"/>`;
  [[-17,-2],[17,-2]].forEach(p=>{ s+=`<rect x="${x+p[0]}" y="${y-34}" width="2.6" height="30" fill="#8a6b4a"/>`; });
  for(let i=0;i<6;i++){
    s+=`<polygon points="${x-22+i*7.4},${y-34} ${x-15+i*7.4},${y-34} ${x-11+i*7.4},${y-22} ${x-18+i*7.4},${y-22}"
      fill="${i%2?'#e2705c':'#fff3dc'}"/>`;
  }
  s+=`<circle cx="${x-8}" cy="${y-14}" r="3.4" fill="#e8a33e"/><circle cx="${x+1}" cy="${y-13.5}" r="3" fill="#7fb84e"/><circle cx="${x+9}" cy="${y-14}" r="3.2" fill="#d95f4e"/>`;
  return s;
}
function cart(x,y){
  return `<ellipse cx="${x}" cy="${y+6}" rx="20" ry="6" fill="rgba(28,58,24,.16)"/>`+
    `<rect x="${x-16}" y="${y-14}" width="30" height="10" rx="2" fill="#b98a56" stroke="#8a6034" stroke-width="1"/>`+
    `<circle cx="${x-9}" cy="${y+1}" r="6" fill="none" stroke="#6b4a2c" stroke-width="2.4"/>`+
    `<circle cx="${x+9}" cy="${y+1}" r="6" fill="none" stroke="#6b4a2c" stroke-width="2.4"/>`+
    `<path d="M${x+14},${y-10} l10,3" stroke="#8a6034" stroke-width="2"/>`;
}
function signpost(x,y){
  return `<rect x="${x-1.8}" y="${y-30}" width="3.6" height="31" fill="#8a6b4a"/>`+
    `<rect x="${x+2}" y="${y-28}" width="26" height="9" rx="2" fill="#cf9f63" stroke="#a87c46" stroke-width="1" transform="rotate(-6 ${x+2} ${y-28})"/>`+
    `<rect x="${x-26}" y="${y-16}" width="22" height="8" rx="2" fill="#cf9f63" stroke="#a87c46" stroke-width="1" transform="rotate(6 ${x-26} ${y-16})"/>`;
}
function bridge(x,y,w){
  let s='';
  for(let i=0;i<7;i++){
    s+=`<rect x="${x-w/2+i*(w/7)}" y="${svgNum(y-4-i*.6)}" width="${w/7-1}" height="10" rx="1.5" fill="${i%2?'#c79a62':'#b98a56'}"/>`;
  }
  s+=`<line x1="${x-w/2}" y1="${y-10}" x2="${x+w/2}" y2="${y-14}" stroke="#8a6b4a" stroke-width="2"/>`;
  s+=`<line x1="${x-w/2}" y1="${y+1}" x2="${x+w/2}" y2="${y-3}" stroke="#8a6b4a" stroke-width="2"/>`;
  return s;
}
/* ---------- 地面 ---------- */
const LAND='M64,520 C64,300 190,158 386,142 C566,128 700,86 902,106 C1124,128 1302,150 1424,292 '+
  'C1500,392 1482,636 1380,756 C1276,924 998,1000 774,992 C556,982 340,944 200,822 C88,700 64,620 64,520 Z';
function groundSVG(){
  let s='';
  // 海面
  s+=`<rect x="0" y="0" width="${ISO_WORLD.w}" height="${ISO_WORLD.h}" fill="url(#gradSea)"/>`;
  // 远海波纹
  for(let i=0;i<26;i++){
    const x=rr(0,1520), y=rr(0,980);
    s+=`<path d="M${svgNum(x)},${svgNum(y)} q10,-4 20,0 q10,4 20,0" stroke="rgba(255,255,255,.10)" stroke-width="2" fill="none"/>`;
  }
  // 陆地：土层 → 暗边 → 草面
  s+=`<path d="${LAND}" fill="#2f5640" transform="translate(0,20)"/>`;
  s+=`<path d="${LAND}" fill="#4b7a45" transform="translate(0,10)"/>`;
  s+=`<path d="${LAND}" fill="url(#gradGrass)"/>`;
  // 浪花
  s+=`<path d="${LAND}" fill="none" stroke="rgba(255,255,255,.42)" stroke-width="9" stroke-dasharray="26 34"/>`;
  s+=`<path d="${LAND}" fill="none" stroke="rgba(232,246,255,.55)" stroke-width="3"/>`;
  // 村落/镇子常走的裸土，让地面有层次
  [[470,706,158,76],[1090,540,176,84],[392,570,120,58],[700,690,90,44]].forEach(p=>{
    s+=`<ellipse cx="${p[0]}" cy="${p[1]}" rx="${p[2]}" ry="${p[3]}" fill="rgba(170,140,94,.22)"/>`;
    s+=`<ellipse cx="${p[0]}" cy="${p[1]}" rx="${svgNum(p[2]*.74)}" ry="${svgNum(p[3]*.66)}" fill="rgba(182,152,104,.18)"/>`;
  });
  // 草地色斑
  for(let i=0;i<90;i++){
    const x=rr(110,1410), y=rr(170,890);
    s+=`<ellipse cx="${svgNum(x)}" cy="${svgNum(y)}" rx="${svgNum(rr(20,64))}" ry="${svgNum(rr(8,24))}"
      fill="${wrnd()>.5?'rgba(255,255,255,.055)':'rgba(28,68,24,.06)'}"/>`;
  }

  /* ---- 池塘（不规则形状 + 沙岸 + 荷叶） ---- */
  const POND='M246,344 C252,306 300,286 352,290 C406,294 440,320 438,352 '+
    'C436,388 398,410 344,410 C290,410 240,386 246,344 Z';
  s+=`<path d="${POND}" fill="#e8dcb6" transform="translate(0,4) scale(1.03) translate(-10,-12)"/>`;
  s+=`<path d="${POND}" fill="url(#gradWater)"/>`;
  s+=`<path d="${POND}" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="2.5"/>`;
  s+=`<ellipse cx="322" cy="330" rx="46" ry="13" fill="#c8ecf6" opacity=".38"/>`;
  s+=`<g stroke="rgba(255,255,255,.6)" fill="none" stroke-width="1.6">
      <ellipse cx="342" cy="352" rx="52" ry="16" opacity=".45">
        <animate attributeName="rx" values="34;96;34" dur="8s" repeatCount="indefinite"/>
        <animate attributeName="opacity" values=".45;0;.45" dur="8s" repeatCount="indefinite"/></ellipse>
      <ellipse cx="342" cy="352" rx="80" ry="26" opacity=".25">
        <animate attributeName="rx" values="60;140;60" dur="11s" repeatCount="indefinite"/>
        <animate attributeName="opacity" values=".3;0;.3" dur="11s" repeatCount="indefinite"/></ellipse>
    </g>`;
  // 荷叶与荷花
  [[292,336,12],[400,338,10],[352,300,9],[318,384,10],[386,380,8]].forEach(p=>{
    s+=`<circle cx="${p[0]}" cy="${p[1]}" r="${p[2]}" fill="#5fae5c"/>`+
       `<path d="M${p[0]},${p[1]} l${p[2]},-${Math.round(p[2]*.3)}" stroke="#4a9a58" stroke-width="3"/>`;
  });
  s+=`<circle cx="352" cy="316" r="6" fill="#f2a1c0"/><circle cx="352" cy="316" r="2.4" fill="#ffe08a"/>`;
  s+=`<circle cx="410" cy="366" r="5" fill="#f7b8d0"/><circle cx="410" cy="366" r="2" fill="#ffe08a"/>`;
  // 池边石头与芦苇
  [[252,318],[434,332],[300,404],[404,404]].forEach(p=>{
    s+=`<ellipse cx="${p[0]}" cy="${p[1]}" rx="13" ry="6" fill="#b9b6a8"/><ellipse cx="${p[0]}" cy="${p[1]-2}" rx="11" ry="5" fill="#cdc9ba"/>`;
  });

  /* ---- 小溪（接池塘，向南流出） ---- */
  const STREAM='M268,400 C246,440 236,486 226,532 C216,584 200,624 176,662';
  s+=`<path d="${STREAM}" stroke="#d9cba6" stroke-width="26" fill="none" stroke-linecap="round"/>`;
  s+=`<path d="${STREAM}" stroke="#4aa3c4" stroke-width="18" fill="none" stroke-linecap="round"/>`;
  s+=`<path d="${STREAM}" stroke="#8ed2e6" stroke-width="7" fill="none" stroke-linecap="round" opacity=".75"/>`;
  // 溪中石头
  [[236,470],[214,556],[192,626]].forEach(p=>{
    s+=`<ellipse cx="${p[0]}" cy="${p[1]}" rx="8" ry="5" fill="#a9b0a6"/><ellipse cx="${p[0]}" cy="${p[1]-1.5}" rx="6" ry="3.6" fill="#c3c9be"/>`;
  });

  /* ---- 稻田（等距田块） ---- */
  s+=`<polygon points="${svgPts([[586,700],[684,650],[748,680],[650,732]])}" fill="#c9bf9a"/>`;
  s+=`<polygon points="${svgPts([[592,700],[684,654],[742,682],[650,728]])}" fill="url(#gradPaddy)"/>`;
  for(let r=0;r<5;r++){
    for(let c=0;c<7;c++){
      const bx=612+c*17+r*2.4, by=706-r*8.6+c*3;
      s+=`<path d="M${svgNum(bx)},${svgNum(by)} l0,-8" stroke="#79c257" stroke-width="2.2" stroke-linecap="round"/>`;
      s+=`<path d="M${svgNum(bx-2.6)},${svgNum(by-5.5)} l-1.4,-4.6 M${svgNum(bx+2.6)},${svgNum(by-5.5)} l1.4,-4.6"
        stroke="#93d66c" stroke-width="1.4" stroke-linecap="round"/>`;
    }
  }

  /* ---- 镇子广场（等距石板 + 砖纹） ---- */
  const plz=[[1105,490],[1201,538],[1105,586],[1009,538]];
  s+=`<polygon points="${svgPts(plz)}" fill="rgba(90,80,60,.18)" transform="translate(0,7)"/>`;
  s+=`<polygon points="${svgPts(plz)}" fill="url(#paver)"/>`;
  s+=`<polygon points="${svgPts(plz)}" fill="none" stroke="rgba(120,108,88,.35)" stroke-width="2"/>`;

  /* ---- 道路（细一些，自然弯曲） ---- */
  function road(pts,w){
    const d=smoothPath(pts);
    return `<path d="${d}" stroke="rgba(120,100,70,.22)" stroke-width="${w+4}" fill="none" stroke-linecap="round"/>`+
      `<path d="${d}" stroke="#cdb489" stroke-width="${w}" fill="none" stroke-linecap="round"/>`+
      `<path d="${d}" stroke="#e6d3a8" stroke-width="${w*.62}" fill="none" stroke-linecap="round"/>`;
  }
  // 村子 → 老墙 → 镇上（主路）
  s+=road([[500,706],[600,660],[700,618],[790,578],[880,552],[960,540],[1006,538]],11);
  // 村子 → 池塘
  s+=road([[486,700],[470,620],[452,540],[432,468],[410,430],[392,412]],9);
  // 村子 → 灌木丛
  s+=road([[640,712],[654,640],[650,560],[636,470],[626,392],[628,320]],8.5);
  // 镇上 → 竹林
  s+=road([[1104,586],[1160,540],[1220,470],[1268,410]],7.5);
  // 路面碎石
  for(let i=0;i<40;i++){
    const x=rr(200,1300), y=rr(300,780);
    s+=`<ellipse cx="${svgNum(x)}" cy="${svgNum(y)}" rx="${svgNum(rr(2,4))}" ry="${svgNum(rr(1,2))}" fill="rgba(150,132,100,.28)"/>`;
  }
  // 小草丛/野花（更密）
  for(let i=0;i<60;i++){
    const x=rr(110,1420), y=rr(170,890);
    s+=`<path d="M${svgNum(x)},${svgNum(y)} q-3,-8 -6,-10 M${svgNum(x)},${svgNum(y)} q1,-9 1,-12 M${svgNum(x)},${svgNum(y)} q4,-7 6,-9"
      stroke="${wrnd()>.5?'#6aa64d':'#7fb85c'}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
    if(wrnd()>.72){
      const fx=x+rr(-12,12), fy=y+rr(-5,5);
      s+=`<circle cx="${svgNum(fx)}" cy="${svgNum(fy)}" r="2" fill="${wrnd()>.5?'#fff6a8':'#ffd0e0'}"/>`+
         `<circle cx="${svgNum(fx)}" cy="${svgNum(fy)}" r=".9" fill="#f7b955"/>`;
    }
  }
  return s;
}

/* ---------- 世界布置 ---------- */
function addProps(){
  /* ================= 村庄（西南） ================= */
  // 主屋 + 后院
  addObj(646, isoBuilding({x:470,y:646,a:54,b:27,h:52,wallL:'#e8cda3',wallR:'#f6e2c0',
    roofL:'#a4553c',roofR:'#c9704f',roofH:50,chimney:true,finial:true}));
  addObj(690, barn(356,690,42,21,46));
  addObj(672, isoBuilding({x:596,y:672,a:34,b:17,h:38,wallL:'#d3b489',wallR:'#e8cba6',
    roofL:'#7d5a44',roofR:'#966f54',roofH:32,win:true}));
  // 后排两栋邻居
  addObj(566, isoBuilding({x:392,y:566,a:38,b:19,h:36,wallL:'#dfc6a4',wallR:'#efdcc0',
    roofL:'#7b5a70',roofR:'#96738c',roofH:34,win:true}));
  addObj(548, isoBuilding({x:556,y:548,a:32,b:16,h:32,wallL:'#cdb695',wallR:'#e2cbaa',
    roofL:'#8a5f3f',roofR:'#a3744e',roofH:30}));
  // 小棚 / 水井 / 草垛 / 稻草人
  addObj(742, isoBuilding({x:520,y:742,a:24,b:12,h:20,wallL:'#d9c39a',wallR:'#e8d5b0',flat:true,
    roofL:'#8a6b4a',roofR:'#9c7b56',win:false}));
  addObj(750, well(430,750));
  addObj(726, haystack(330,726));
  addObj(762, haystack(304,762));
  addObj(688, scarecrow(676,688));
  addObj(716, crate(408,716));
  addObj(724, crate(392,724));
  addObj(748, jar(560,748));
  addObj(770, cart(474,770));
  addObj(700, lamp(500,700));
  // 拴着的木桶、柴堆、狗窝、晾衣杆
  addObj(704, barrelDummy(452,704));
  addObj(736, `<g transform="translate(378,736)">
      <ellipse cx="0" cy="4" rx="20" ry="7" fill="rgba(28,58,24,.16)"/>
      <rect x="-18" y="-10" width="36" height="12" rx="3" fill="#b98a56"/>
      <circle cx="-18" cy="-4" r="4.5" fill="#d9b184"/><circle cx="-10" cy="-2" r="4" fill="#c99f6a"/>
      <circle cx="0" cy="-4" r="4.5" fill="#d9b184"/><circle cx="10" cy="-2" r="4" fill="#c99f6a"/>
      <circle cx="18" cy="-4" r="4.5" fill="#d9b184"/></g>`);
  addObj(768, `<g transform="translate(620,768)">
      <ellipse cx="0" cy="4" rx="15" ry="5" fill="rgba(28,58,24,.16)"/>
      <polygon points="-14,2 -10,-14 10,-14 14,2" fill="#c98c5e"/>
      <polygon points="-16,-12 -6,-24 6,-24 16,-12" fill="#8d5a3a"/>
      <ellipse cx="0" cy="-3" rx="6" ry="7" fill="#5a3d2a"/></g>`);
  addObj(660, `<g transform="translate(712,660)">
      <rect x="-1.5" y="-34" width="3" height="35" fill="#8a6b4a"/>
      <rect x="-18" y="-30" width="36" height="2.6" rx="1" fill="#8a6b4a"/>
      <path d="M-15,-29 q4,14 -2,20 q10,-4 12,4 q3,-10 13,-8 q-6,-8 -3,-16 z" fill="#f2e6d0" opacity=".95"/>
      <path d="M-4,-29 q3,12 -1,16" stroke="rgba(0,0,0,.08)" stroke-width="1"/></g>`);
  // 菜园（三畦菜地 + 竹架）
  for(let r=0;r<3;r++){
    const ox=316+r*9, oy=798-r*27;
    addObj(oy+18, `<polygon points="${svgPts([[ox,oy],[ox+22,oy-11],[ox+100,oy+28],[ox+78,oy+39]])}" fill="#96703f"/>`);
    addObj(oy+18, `<polygon points="${svgPts([[ox+4,oy+3],[ox+20,oy-5],[ox+92,oy+31],[ox+76,oy+39]])}" fill="#a87f4c"/>`);
    for(let c=0;c<5;c++){
      const px=ox+20+c*16, py=oy-2+c*7;
      addObj(py+3, `<circle cx="${px}" cy="${py}" r="5.6" fill="#71c25d"/>`+
        `<circle cx="${px-2.2}" cy="${py-1.9}" r="3.3" fill="#8ad475"/>`);
    }
  }
  addObj(796, `<g transform="translate(432,796)">
      <rect x="-2" y="-38" width="3" height="40" fill="#c9a36a"/>
      <rect x="-46" y="-38" width="3" height="40" fill="#c9a36a"/>
      <rect x="-46" y="-34" width="48" height="2.4" fill="#c9a36a"/>
      <rect x="-46" y="-24" width="48" height="2.4" fill="#c9a36a"/>
      <path d="M-44,-34 q10,10 20,2 q10,-8 20,4" stroke="#5fa04c" stroke-width="2" fill="none"/></g>`);
  // 篱笆与院门
  addObj(806, fence(300,806,6,17,1));
  addObj(690, fence(276,690,5,16,1));
  addObj(790, fence(626,790,4,16,-1));
  addObj(742, stoneWall(300,742,3,1));
  // 果树（村后小果园）
  addObj(530, tree(288,530,20,'#4a9a58'));
  addObj(508, tree(334,508,18,'#4a9a58'));
  addObj(560, tree(262,560,17,'#529f60'));

  /* ================= 村外农田（村子与镇子之间） ================= */
  addObj(726, mill(884,726,30,15,64));
  addObj(776, haystack(946,776));
  addObj(800, fence(812,800,6,17,1));
  addObj(742, cart(860,742));
  // 麦田（三条垄）
  for(let r=0;r<3;r++){
    const ox=744+r*10, oy=676-r*26;
    addObj(oy+14, `<polygon points="${svgPts([[ox,oy],[ox+20,oy-10],[ox+96,oy+28],[ox+76,oy+38]])}" fill="#b99a52"/>`);
    for(let c=0;c<7;c++){
      const px=ox+12+c*11, py=oy-4+c*5.4;
      addObj(py+6, `<path d="M${px},${py} l0,-9" stroke="#d9b45c" stroke-width="2"/>`+
        `<ellipse cx="${px}" cy="${py-11}" rx="2.2" ry="4" fill="#e8ca74"/>`);
    }
  }

  /* ================= 老墙根（中） ================= */
  addObj(620, stoneWall(796,620,9,1));
  addObj(604, stoneWall(756,604,4,-1));
  addObj(638, bush(742,638,10));
  addObj(588, bush(852,588,9));
  addObj(646, stump(872,646));
  addObj(600, tuftDummy(902,600));
  addObj(632, mushroom(768,632));
  addObj(596, mushroom(790,596));

  /* ================= 镇子（东） ================= */
  addObj(430, tower(962,430));
  addObj(500, shop(1046,500,40,20,46,['#e9cfa6','#f7e4c4'],['#a4553c','#c9704f'],'#e2705c'));
  addObj(520, shop(1160,520,38,19,42,['#d9c0a0','#eed6b8'],['#6f5a80','#8a7398'],'#5f9ec4'));
  // 客栈（更大、双面招牌）
  addObj(470, isoBuilding({x:1112,y:470,a:44,b:22,h:50,wallL:'#e2cba6',wallR:'#f2ddbd',
    roofL:'#8d5a3a',roofR:'#ad7448',roofH:42,awning:'#e2705c',sign:true,chimney:true}));
  // 杂货铺
  addObj(548, isoBuilding({x:1002,y:548,a:30,b:15,h:34,wallL:'#cdd6b8',wallR:'#e2e8cc',
    roofL:'#5f7a4a',roofR:'#7d9660',roofH:28,sign:true,awning:'#8fb85c'}));
  // 摊位 / 货箱 / 酒桶
  addObj(586, stall(1104,586));
  addObj(566, stall(1032,566));
  addObj(556, barrelDummy(1006,556));
  addObj(570, barrelDummy(1186,570));
  addObj(606, crate(1150,606));
  addObj(612, crate(1164,612));
  addObj(596, jar(1120,596));
  // 灯笼与指示牌
  addObj(470, lanternPost(1000,470));
  addObj(560, lanternPost(1198,560));
  addObj(520, signpost(1090,520));
  addObj(500, lamp(1060,500));
  // 广场长椅 + 花箱
  addObj(590, `<g transform="translate(1170,590)">
      <rect x="-16" y="-10" width="32" height="4" rx="2" fill="#b98a56"/>
      <rect x="-16" y="-16" width="32" height="4" rx="2" fill="#cf9f63"/>
      <rect x="-13" y="-6" width="3" height="9" fill="#8a6b4a"/><rect x="10" y="-6" width="3" height="9" fill="#8a6b4a"/></g>`);
  addObj(508, `<g transform="translate(978,508)">
      <rect x="-13" y="-9" width="26" height="12" rx="2" fill="#b98a56"/>
      <circle cx="-6" cy="-11" r="4" fill="#e2705c"/><circle cx="2" cy="-12" r="4.4" fill="#f2a1c0"/>
      <circle cx="9" cy="-11" r="3.6" fill="#f7c548"/></g>`);
  // 镇口大树与灌木
  addObj(474, tree(948,474,24,'#4f9e5c'));
  addObj(628, tree(1232,628,20,'#529f60'));
  addObj(452, bush(986,452,9));

  /* ================= 竹林小庙（东北） ================= */
  addObj(330, isoBuilding({x:1290,y:330,a:28,b:14,h:38,wallL:'#cfa9a0',wallR:'#e6c4b8',
    roofL:'#7d4a58',roofR:'#9b5f6d',roofH:30,win:false,finial:true}));
  addObj(348, bamboo(1216,348,56));
  addObj(360, bamboo(1352,360,50));
  addObj(300, bamboo(1310,300,46));
  addObj(384, bamboo(1246,384,42));
  addObj(392, stoneWall(1240,392,4,-1));
  addObj(318, rock(1180,318,10));
  addObj(372, `<g transform="translate(1330,372)">
      <ellipse cx="0" cy="4" rx="10" ry="4" fill="rgba(28,58,24,.16)"/>
      <rect x="-7" y="-16" width="14" height="20" rx="2" fill="#cdc9ba"/>
      <polygon points="-11,-16 0,-24 11,-16" fill="#b5b1a2"/>
      <circle cx="0" cy="-8" r="3.4" fill="#ffe08a"/></g>`);

  /* ================= 野外（西北） ================= */
  addObj(238, pine(196,238,23));
  addObj(196, pine(262,196,19));
  addObj(170, pine(344,170,21));
  addObj(214, tree(452,214,26));
  addObj(180, pine(524,180,18));
  addObj(162, pine(590,162,20));
  addObj(152, tree(668,152,24,'#468e55'));
  addObj(206, pine(760,206,17));
  addObj(224, tree(824,224,20,'#4f9e5c'));
  addObj(604, rock(300,604,10));
  addObj(470, rock(250,470,8));
  addObj(300, reeds(262,300));
  addObj(430, reeds(468,430));
  addObj(296, reeds(430,296));
  // 溪上木桥
  addObj(524, `<g transform="rotate(-22 232 524)">
      ${bridge(232,524,52)}
      <rect x="204" y="518" width="56" height="2" fill="rgba(0,0,0,.12)"/></g>`);
  addObj(316, stump(410,316));
  addObj(336, log(468,336));
  addObj(288, mushroom(560,288));
  addObj(276, mushroom(574,276));
  // 灌木丛（密集，逐步过渡到森林）
  addObj(276, bush(590,276,12));
  addObj(258, bush(646,258,14));
  addObj(268, bush(700,268,11));
  addObj(296, tree(742,296,22));
  addObj(250, bush(660,250,9));
  addObj(300, bush(600,300,10));
  addObj(312, bush(690,312,9));
  // 林间营地
  addObj(400, `<g transform="translate(524,400)">
      <ellipse cx="0" cy="6" rx="30" ry="9" fill="rgba(28,58,24,.16)"/>
      <polygon points="-26,4 0,-30 26,4" fill="#d9a441"/>
      <polygon points="0,-30 26,4 -2,4" fill="#c08f34"/>
      <polygon points="-4,4 0,-16 5,4" fill="#8a6b4a"/></g>`);
  addObj(424, `<g transform="translate(566,424)">
      <ellipse cx="0" cy="2" rx="11" ry="4" fill="rgba(28,58,24,.14)"/>
      <circle cx="-4" cy="-2" r="4" fill="#8a8f86"/><circle cx="4" cy="-3" r="3.4" fill="#a3a89e"/>
      <path d="M-6,-6 l2,-5 M5,-7 l1,-5" stroke="#7a7f76" stroke-width="1.4"/></g>`);
  addObj(700, scarecrow(742,700));
  addObj(760, bush(700,760,9));
  /* ================= 北面森林带（把地图边缘填满） ================= */
  [[180,200,22],[236,168,18],[300,196,20],[362,160,19],[420,188,21],[482,152,18],
   [542,184,22],[604,150,19],[662,186,20],[722,156,18],[788,190,22],[850,158,19],
   [902,200,21],[150,246,17]].forEach(t=>addObj(t[1], pine(t[0],t[1],t[2])));
  [[252,244,22],[520,232,24],[724,244,20],[812,262,18]].forEach(t=>addObj(t[1], tree(t[0],t[1],t[2])));

  /* ================= 西侧林缘 ================= */
  [[148,326,18],[142,414,17],[156,506,19],[146,600,17]].forEach(t=>addObj(t[1], pine(t[0],t[1],t[2])));
  [[206,470,20],[192,566,18],[236,392,16]].forEach(t=>addObj(t[1], tree(t[0],t[1],t[2])));

  /* ================= 村子补充 ================= */
  addObj(636, isoBuilding({x:302,y:636,a:30,b:15,h:34,wallL:'#ddc3a0',wallR:'#f0dcba',
    roofL:'#7f5c74',roofR:'#9a7590',roofH:30}));
  addObj(596, isoBuilding({x:668,y:596,a:34,b:17,h:36,wallL:'#e4cba8',wallR:'#f4e0c2',
    roofL:'#8d5a3a',roofR:'#a9744c',roofH:32,win:true}));
  addObj(646, isoBuilding({x:672,y:646,a:30,b:15,h:30,wallL:'#cfb894',wallR:'#e6d0ae',
    roofL:'#7a6248',roofR:'#97794f',roofH:28,win:false}));
  addObj(600, lanternPost(646,600));
  addObj(724, fence(640,724,5,16,-1));
  addObj(788, barrelDummy(624,788));
  addObj(812, flowerBed(520,812));
  addObj(806, flowerBed(462,806));

  /* ================= 镇子补充 ================= */
  addObj(470, isoBuilding({x:1236,y:470,a:32,b:16,h:38,wallL:'#e0c8a4',wallR:'#f2dfbe',
    roofL:'#8a4a44',roofR:'#a86058',roofH:32,awning:'#e2b45c',sign:true}));
  addObj(634, isoBuilding({x:1042,y:634,a:36,b:18,h:34,wallL:'#d6c2a0',wallR:'#ecd8b8',
    roofL:'#6f5a80',roofR:'#8a7398',roofH:30,win:true}));
  addObj(648, isoBuilding({x:1200,y:648,a:34,b:17,h:32,wallL:'#e2cba6',wallR:'#f2ddbd',
    roofL:'#8d5a3a',roofR:'#ad7448',roofH:28,win:true}));
  addObj(622, barrelDummy(1230,622));
  addObj(614, crate(1214,614));
  addObj(470, flowerBed(1004,470));
  addObj(600, tree(1226,600,18,'#529f60'));
  addObj(508, lamp(994,508));
  addObj(556, `<g transform="translate(1052,556)">
      <rect x="-14" y="-8" width="28" height="3.4" rx="1.6" fill="#cf9f63"/>
      <rect x="-14" y="-12" width="28" height="3.4" rx="1.6" fill="#e0b878"/>
      <rect x="-11" y="-5" width="2.6" height="8" fill="#8a6b4a"/><rect x="8" y="-5" width="2.6" height="8" fill="#8a6b4a"/></g>`);

  /* ================= 树篱 / 花丛 / 田埂 ================= */
  [[760,640],[784,646],[808,652],[832,658]].forEach(p=>addObj(p[1], bush(p[0],p[1],9)));
  [[712,742],[736,748]].forEach(p=>addObj(p[1], bush(p[0],p[1],8)));
  [[900,688],[922,694],[944,700]].forEach(p=>addObj(p[1], bush(p[0],p[1],9)));
  [[566,344],[590,336],[612,332]].forEach(p=>addObj(p[1], bush(p[0],p[1],10)));
  addObj(702, fence(876,702,5,16,-1));
  addObj(756, fence(690,756,5,16,1));
  addObj(380, reeds(520,380));
  addObj(360, rock(586,360,9));

  /* ================= 村外散落小景 ================= */
  addObj(660, signpost(598,660));
  addObj(690, `<g transform="translate(724,690)">
      <ellipse cx="0" cy="3" rx="16" ry="5" fill="rgba(28,58,24,.14)"/>
      <path d="M-14,2 q2,-10 14,-10 q12,0 14,10 z" fill="#e8c25c"/>
      <path d="M-8,1 q3,-7 8,-7" stroke="#cfa740" stroke-width="1.6" fill="none"/></g>`);
}
// 小花坛
function flowerBed(x,y){
  return `<ellipse cx="${x}" cy="${y+3}" rx="16" ry="6" fill="rgba(28,58,24,.14)"/>`+
    `<path d="M${x-14},${y+2} q0,-9 3,-11 h22 q3,2 3,11 z" fill="#b98a56"/>`+
    `<ellipse cx="${x}" cy="${y-9}" rx="14" ry="5.5" fill="#6f8f4a"/>`+
    `<circle cx="${x-7}" cy="${y-12}" r="3.6" fill="#e2705c"/><circle cx="${x}" cy="${y-14}" r="4" fill="#f2a1c0"/>`+
    `<circle cx="${x+7}" cy="${y-11}" r="3.4" fill="#f7c548"/><circle cx="${x+2}" cy="${y-9}" r="3" fill="#fff6a8"/>`;
}
// 小草簇道具
function tuftDummy(x,y){
  return `<path d="M${x},${y} q-4,-9 -7,-11 M${x},${y} q1,-10 1,-13 M${x},${y} q5,-8 8,-10"
    stroke="#6aa64d" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
}

// 木桶（镇上的小道具）
function barrelDummy(x,y){
  return `<ellipse cx="${x}" cy="${y+7}" rx="8" ry="3" fill="rgba(28,58,24,.16)"/>`+
    `<ellipse cx="${x}" cy="${y-8}" rx="7" ry="3" fill="#8a5f3a"/>`+
    `<path d="M${x-7},${y-8} v14 a7,3 0 0 0 14,0 v-14" fill="#a87c46"/>`+
    `<ellipse cx="${x}" cy="${y-8}" rx="7" ry="3" fill="#c79a62"/>`+
    `<path d="M${x-7.4},${y-2} h14.8 M${x-7.4},${y+3} h14.8" stroke="#7a5433" stroke-width="1.2"/>`;
}
function buildIsoAll(){
  const g=document.getElementById('ground'), ob=document.getElementById('objects');
  if(!g || !ob) return;
  try{
    g.innerHTML=groundSVG();
    OBJ.length=0;
    addProps();
    OBJ.sort((a,b)=>a.y-b.y);
    ob.innerHTML=OBJ.map(o=>o.s).join('');
  }catch(err){ console.error('buildAll',err); }
}

function renderIsoHotspots(CONFIG, spotLocked){
  const g=$('spotHotspots'); if(!g) return;
  try{
    g.innerHTML=CONFIG.spots.map(sp=>{
      const lk=spotLocked(sp);
      return `<g class="spotHot ${lk?'locked':''}" data-s="${sp.id}" transform="translate(${sp.pos.x},${sp.pos.y})">
        <circle class="hit" r="44"/>
        <circle class="ringPulse" r="24"/>
        <circle class="halo" r="31"/>
        <circle class="ring" r="21"/>
        <text class="ico" y="1">${lk?'🔒':sp.emoji}</text>
        <g class="capWrap" transform="translate(0,35)">
          <rect x="-34" y="-10.5" width="68" height="21" rx="10.5"/>
          <text y="0">${sp.name}</text>
        </g>
      </g>`;
    }).join('');
  }catch(err){ console.error('renderHotspots',err); }
}

  window.__scene2 = { cam: cam, render: renderWorld, WPX: WPX, HPX: HPX, getT: getT, OBJS: OBJS, kenReady: function(){return kenReady;},
    iso: { buildAll: buildIsoAll, groundSVG: groundSVG, addProps: addProps,
           renderHotspots: renderIsoHotspots, WORLD: ISO_WORLD, OBJ: OBJ } };
  if (window.__game) {
    window.__game.scene = {
      engine: 'scene2d',
      view: { worldSize: { w: WPX, h: HPX } }
    };
  }
})();
