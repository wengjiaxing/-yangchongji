/* =========================================================================
   assets/pixel2d-art.js — 2D 顶视像素美术库（L0 纯绘制，零反向依赖）
   -------------------------------------------------------------------------
   风格基准：assets/pixel-style-samples/reference.png（16-bit 正交俯视 3/4，
   金黄秋草、点状分层深绿树冠、粗棕树干、亮蓝池塘、1px 暗描边、硬边像素）。
   色板与 scene3d.js 已定稿的秋日像素色板一致；尺寸全部由 SCALE.world 派生。
   ========================================================================= */
(function (global) {
  'use strict';
  var SC = global.SCALE;
  if (!SC) throw new Error('pixel2d-art requires SCALE.js');

  var P = {
    ink: '#2F2A28', ink2: '#4A4038', paper: '#F4EFE3', glow: '#FFF6DB',
    stone: '#D8C9A6', stoneDark: '#A89470', stoneLight: '#F0E4C8',
    wood: '#8A4B18', woodDark: '#5C2F10', woodLight: '#B87333',
    red: '#D9533F', redDark: '#9E3F35', redLight: '#E08B76',
    grass: '#E8A81C', grassDark: '#156B34', grassLight: '#4EC83B', grassMid: '#C48210',
    // 秋草色系：草簇与地面点缀改用暖调，避免亮绿点与金黄底互补打架
    grassWarm: '#D99528', grassPale: '#F2C65A', grassDry: '#B8802A',
    tuftDark: '#A87018', tuftLight: '#D9A13B',
    // 秋叶色系：金黄 / 橙红 / 赭红 / 亮金，仅用于秋树冠
    autumnGold: '#E5A02C', autumnOrange: '#D9712B', autumnRed: '#B9472E',
    autumnRust: '#8F4A22', autumnHi: '#F5C85A',
    treeDark: '#0D5C2E', treeMid: '#18763A', treeLight: '#39A34A', treeHi: '#7FE05A',
    // 降饱和温润水色：与秋日暖金基调同调，不再使用高饱和荧光蓝
    water: '#3A8FB2', waterLight: '#88D0D8', waterDeep: '#216382',
    gold: '#E0BE72', goldDark: '#B8802A', goldLight: '#F0BD3A',
    teal: '#2AA6A0', tealDark: '#1A6E6C', night: '#2C3A4E'
  };

  function rand(seed) {
    var s = seed >>> 0;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }
  function canvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    var x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    return { c: c, x: x };
  }
  function px(x, col, a, b, w, h) {
    x.fillStyle = col; x.fillRect(a | 0, b | 0, (w || 1) | 0, (h || 1) | 0);
  }
  function outline(x, col, a, b, w, h) {
    px(x, col, a, b, w, 1); px(x, col, a, b + h - 1, w, 1);
    px(x, col, a, b, 1, h); px(x, col, a + w - 1, b, 1, h);
  }
  function ellipse(x, col, cx, cy, rx, ry) {
    x.fillStyle = col;
    x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); x.fill();
  }

  /* ---------------- 16px 无缝地面 tile（与 3D 版同图案） ---------------- */
  var tiles = {};
  function makeTile(name, draw) {
    var o = canvas(SC.tile.px, SC.tile.px);
    draw(o.x, P, rand(20261215 + name.length * 977));
    tiles[name] = o.c;
  }
  makeTile('grass', function (x, p, r) {
    px(x, p.grass, 0, 0, 16, 16);
    for (var i = 0; i < 8; i++) px(x, r() < .6 ? p.grassMid : p.goldLight, 1 + ((r() * 14) | 0), 1 + ((r() * 14) | 0));
    for (i = 0; i < 2; i++) {
      var a = 2 + ((r() * 10) | 0), b = 3 + ((r() * 9) | 0);
      px(x, p.tuftDark, a, b, 2, 1); px(x, p.tuftLight, a, b - 1);
    }
    px(x, p.goldLight, 4, 12, 2, 1); px(x, p.stoneDark, 13, 11);
  });
  // 大尺度分区地面变体：同像素密度，仅替换主色与稀疏颗粒，消除单 tile 麻子感
  makeTile('grassGold', function (x, p, r) {
    px(x, p.grassPale, 0, 0, 16, 16);
    for (var i = 0; i < 7; i++) px(x, r() < .5 ? p.goldLight : p.grassWarm, 1 + ((r() * 14) | 0), 1 + ((r() * 14) | 0));
    px(x, p.tuftDark, 5, 9, 2, 1); px(x, p.tuftLight, 5, 8);
  });
  makeTile('grassDry', function (x, p, r) {
    px(x, p.grassWarm, 0, 0, 16, 16);
    for (var i = 0; i < 7; i++) px(x, r() < .55 ? p.grassMid : p.autumnOrange, 1 + ((r() * 14) | 0), 1 + ((r() * 14) | 0));
    px(x, p.stoneDark, 10, 4, 2, 1);
  });
  makeTile('grassMoss', function (x, p, r) {
    px(x, p.gold, 0, 0, 16, 16);
    for (var i = 0; i < 6; i++) px(x, r() < .5 ? p.tuftDark : p.grassMid, 1 + ((r() * 14) | 0), 1 + ((r() * 14) | 0));
    px(x, p.treeDark, 4, 11); px(x, p.stone, 12, 6);
  });
  makeTile('dirtPath', function (x, p, r) {
    px(x, p.goldDark, 0, 0, 16, 16);
    for (var i = 0; i < 10; i++) px(x, r() < .55 ? p.wood : p.stoneDark, 1 + ((r() * 14) | 0), 1 + ((r() * 14) | 0));
    px(x, p.stoneLight, 3, 5, 2, 1); px(x, p.tuftDark, 11, 12, 2, 1);
  });
  makeTile('stone', function (x, p, r) {
    px(x, p.stone, 0, 0, 16, 16);
    px(x, p.stoneDark, 0, 7, 16, 1); px(x, p.stoneDark, 0, 15, 16, 1);
    px(x, p.stoneDark, 7, 0, 1, 7); px(x, p.stoneDark, 3, 8, 1, 7);
    px(x, p.stoneDark, 12, 8, 1, 7); px(x, p.stoneDark, 15, 0, 1, 16);
    px(x, p.stoneLight, 1, 1, 5, 1); px(x, p.stoneLight, 9, 9, 3, 1);
    px(x, p.paper, 2, 2, 2, 1);
    px(x, p.grassDark, 6, 7); px(x, p.grassDark, 12, 15);
    for (var i = 0; i < 4; i++) px(x, p.stoneDark, 2 + ((r() * 11) | 0), 2 + ((r() * 11) | 0));
  });
  makeTile('plaza', function (x, p) {
    px(x, p.stone, 0, 0, 16, 16);
    px(x, p.stoneDark, 0, 5, 16, 1); px(x, p.stoneDark, 0, 11, 16, 1); px(x, p.stoneDark, 0, 15, 16, 1);
    px(x, p.stoneDark, 7, 0, 1, 5); px(x, p.stoneDark, 3, 6, 1, 5);
    px(x, p.stoneDark, 11, 6, 1, 5); px(x, p.stoneDark, 7, 12, 1, 3); px(x, p.stoneDark, 15, 0, 1, 16);
    px(x, p.stoneLight, 1, 1, 2, 1); px(x, p.stoneLight, 9, 7, 2, 1);
    px(x, p.goldLight, 13, 3);
  });
  makeTile('dirt', function (x, p, r) {
    px(x, p.goldDark, 0, 0, 16, 16);
    for (var i = 0; i < 22; i++) px(x, r() < .5 ? p.wood : (r() < .5 ? p.woodDark : p.goldLight), (r() * 16) | 0, (r() * 16) | 0);
    px(x, p.stoneDark, 4, 9, 2, 1); px(x, p.grassDark, 9, 13, 1, 2);
  });
  makeTile('farm', function (x, p, r) {
    px(x, p.woodDark, 0, 0, 16, 16);
    for (var i = 0; i < 4; i++) {
      var a = i * 4 + 1;
      px(x, p.gold, a, 0, 2, 16); px(x, p.goldLight, a, 1, 1, 3);
      px(x, p.grassDark, a, 3, 1, 2); px(x, p.grassDark, a + 1, 10, 1, 2);
    }
    for (i = 0; i < 6; i++) px(x, p.wood, (r() * 16) | 0, (r() * 16) | 0);
  });
  makeTile('water', function (x, p, r) {
    px(x, p.water, 0, 0, 16, 16);
    px(x, p.waterLight, 1, 3, 5, 1); px(x, p.waterLight, 9, 6, 5, 1); px(x, p.waterLight, 4, 11, 6, 1);
    px(x, p.glow, 12, 2); px(x, p.glow, 6, 9);
    px(x, p.waterDeep, 2, 14, 4, 1);
    for (var i = 0; i < 3; i++) px(x, p.night, (r() * 16) | 0, (r() * 16) | 0);
  });

  /* ---------------- 大尺度地面分区 ---------------- */
  // 用低频连续场划分浅金 / 秋草 / 枯草 / 近水苔痕，避免逐 tile 花斑
  var patterns = {};
  function patternOf(name, x) {
    if (!patterns[name]) patterns[name] = x.createPattern(tiles[name], 'repeat');
    return patterns[name];
  }
  function zoneTile(tx, ty, opt) {
    var v = Math.sin(tx * .17 + 1.1) * Math.cos(ty * .21 - .6)
          + .42 * Math.sin((tx + ty) * .09 + 2.3)
          + .16 * (((tx * 73856093) ^ (ty * 19349663)) & 255) / 255;
    var jitter = (((tx * 1103515245 + ty * 12345) ^ (tx * 7919)) & 255) / 255;
    if (opt && opt.waterNear && opt.waterNear(tx * SC.tile.px, ty * SC.tile.px) && v > -.35) return 'grassMoss';
    // 阈值附近做散点式混合带，避免低频色块形成硬直马赛克边
    if (v > .52 || (v > .36 && jitter < (v - .36) / .16)) return 'grassGold';
    if (v < -.52 || (v < -.36 && jitter < (-v - .36) / .16)) return 'grassDry';
    return 'grass';
  }
  function fillZonedGround(x, w, h, opt) {
    var sz = SC.tile.px;
    for (var ty = 0; ty < Math.ceil(h / sz); ty++) {
      for (var tx = 0; tx < Math.ceil(w / sz); tx++) {
        x.fillStyle = patternOf(zoneTile(tx, ty, opt), x);
        x.fillRect(tx * sz, ty * sz, sz, sz);
      }
    }
  }

  /* ---------------- 精灵缓存 ---------------- */
  var cache = {};
  function cached(key, build) { return cache[key] || (cache[key] = build()); }

  // 秋叶色板：与绿树冠共用同一套点状分层画法，保证像素密度与描边完全一致
  var AUTUMN_PALETTES = {
    gold:   { dark: P.autumnRust, mid: P.autumnGold,   light: P.autumnHi,     hi: P.glow },
    orange: { dark: P.autumnRed,  mid: P.autumnOrange, light: P.autumnGold,   hi: P.autumnHi },
    red:    { dark: P.autumnRust, mid: P.autumnRed,    light: P.autumnOrange, hi: P.autumnGold }
  };
  // 点状分层树冠：参考图最核心的视觉特征
  function leafyCrown(x, cx, cy, rx, ry, seed, flower, pal) {
    var r = rand(seed), ix, iy;
    var cDark = (pal && pal.dark) || P.treeDark, cMid = (pal && pal.mid) || P.treeMid;
    var cLight = (pal && pal.light) || P.treeLight, cHi = (pal && pal.hi) || P.treeHi;
    ellipse(x, P.ink, cx, cy + 1, rx + 1, ry + 1);          // 1px 暗描边
    ellipse(x, cDark, cx, cy, rx, ry);
    // 分层点状叶簇：深→中→亮，随机错落 2x2 像素块
    for (var i = 0; i < Math.round(rx * ry * 0.42); i++) {
      var ang = r() * 6.2832, rad = Math.sqrt(r()) * 0.92;
      ix = Math.round(cx + Math.cos(ang) * rx * rad);
      iy = Math.round(cy + Math.sin(ang) * ry * rad);
      var col = (iy < cy - ry * 0.28) ? (r() < .5 ? cLight : cHi)
              : (r() < .45 ? cMid : cDark);
      px(x, col, ix, iy, r() < .35 ? 2 : 1, r() < .35 ? 2 : 1);
    }
    // 顶部高光点
    for (i = 0; i < 10; i++) {
      ix = Math.round(cx + (r() - .5) * rx * 1.1);
      iy = Math.round(cy - ry * (.35 + r() * .55));
      px(x, cHi, ix, iy);
    }
    if (flower) {
      for (i = 0; i < 16; i++) {
        ix = Math.round(cx + (r() - .5) * rx * 1.6);
        iy = Math.round(cy + (r() - .5) * ry * 1.6);
        px(x, r() < .5 ? P.goldLight : P.paper, ix, iy);
      }
    }
  }
  function shadow(x, cx, cy, rx, ry) {
    x.save(); x.globalAlpha = .32; ellipse(x, P.ink2, cx, cy, rx, ry); x.restore();
  }

  // 圆冠阔叶树（h 来自 SCALE.world.tree）
  function treeRound(h, seed, isOsmanthus, pal) {
    var w = Math.round(h * 1.05), o = canvas(w, h), x = o.x;
    var trunkW = Math.max(4, Math.round(h * .16)), cx = w >> 1;
    shadow(x, cx, h - 2, w * .34, Math.max(2, h * .06));
    // 粗棕树干 + 暗边 + 亮边 + 树根
    px(x, P.ink, cx - (trunkW >> 1) - 1, h - h * .48, trunkW + 2, h * .48);
    px(x, P.wood, cx - (trunkW >> 1), h - h * .48, trunkW, h * .48);
    px(x, P.woodLight, cx - (trunkW >> 1) + 1, h - h * .45, 1, h * .4);
    px(x, P.woodDark, cx + (trunkW >> 1) - 1, h - h * .45, 1, h * .4);
    px(x, P.woodDark, cx - trunkW, h - 3, 2, 2); px(x, P.woodDark, cx + trunkW - 2, h - 3, 2, 2);
    leafyCrown(x, cx, Math.round(h * .36), Math.round(w * .46), Math.round(h * .38), seed, isOsmanthus, pal);
    return o.c;
  }

  // 针叶松：三角分层锯齿
  function treePine(h, seed) {
    var w = Math.round(h * .82), o = canvas(w, h), x = o.x, cx = w >> 1;
    shadow(x, cx, h - 2, w * .3, Math.max(2, h * .05));
    px(x, P.ink, cx - 3, h - h * .32, 7, h * .32);
    px(x, P.wood, cx - 2, h - h * .32, 4, h * .32);
    var tiers = 4, r = rand(seed);
    for (var t = 0; t < tiers; t++) {
      var ty = Math.round(h * (.12 + t * .17));
      var tw = Math.round(w * (.28 + t * .17));
      for (var row = 0; row < Math.round(h * .24); row++) {
        var half = Math.max(1, Math.round(tw * row / (h * .24)));
        px(x, P.ink, cx - half - 1, ty + row, half * 2 + 2, 1);
        px(x, row < 3 ? P.treeLight : (r() < .35 ? P.treeMid : P.treeDark), cx - half, ty + row, half * 2, 1);
        if (r() < .4) px(x, P.treeHi, cx - half + ((r() * half * 2) | 0), ty + row);
      }
    }
    return o.c;
  }

  // 竹子：细竹竿 + 竹节 + 叶簇
  function bamboo(h, seed) {
    var w = Math.round(h * .55), o = canvas(w, h), x = o.x, r = rand(seed);
    shadow(x, w >> 1, h - 2, w * .34, Math.max(2, h * .04));
    for (var i = 0; i < 3; i++) {
      var bx = Math.round(w * (.25 + i * .25)) + ((r() * 3) | 0) - 1;
      var bh = Math.round(h * (.72 + r() * .26));
      px(x, P.ink, bx - 1, h - bh, 4, bh);
      px(x, P.treeMid, bx, h - bh, 2, bh);
      px(x, P.treeHi, bx, h - bh, 1, bh);
      for (var j = 1; j < 5; j++) px(x, P.treeDark, bx - 1, h - Math.round(bh * j / 5), 4, 1);
      for (j = 0; j < 5; j++) {
        var lx = bx + (r() < .5 ? -3 : 3) + ((r() * 3) | 0) - 1;
        var ly = h - bh + ((r() * bh * .4) | 0);
        px(x, P.treeDark, lx, ly, 4, 1); px(x, P.treeLight, lx, ly - 1, 3, 1);
      }
    }
    return o.c;
  }

  // 灌木 / 草丛 / 蕨 / 野花 / 石头 / 树桩
  function bush(h, seed) {
    var w = Math.round(h * 1.5), o = canvas(w, h), x = o.x, cx = w >> 1, r = rand(seed);
    shadow(x, cx, h - 1, w * .42, 2);
    for (var i = 0; i < 3; i++) {
      var bx = cx + Math.round((i - 1) * w * .25);
      leafyCrown(x, bx, h - h * .45, Math.round(w * .25), Math.round(h * .44), seed + i * 31);
    }
    return o.c;
  }
  function grassTuft(h, seed) {
    var w = Math.round(h * 1.6), o = canvas(w, h), x = o.x, r = rand(seed);
    for (var i = 0; i < 7; i++) {
      var gx = 1 + ((r() * (w - 3)) | 0), gh = 2 + ((r() * (h - 2)) | 0);
      px(x, P.ink2, gx, h - gh, 1, gh);
      px(x, r() < .5 ? P.tuftDark : P.tuftLight, gx, h - gh - 1, 1, gh);
    }
    return o.c;
  }
  function rock(h, seed) {
    var w = Math.round(h * 1.5), o = canvas(w, h), x = o.x, cx = w >> 1, r = rand(seed);
    shadow(x, cx, h - 1, w * .42, 2);
    ellipse(x, P.ink, cx, h * .62, w * .42, h * .4);
    ellipse(x, P.stoneDark, cx, h * .58, w * .38, h * .35);
    ellipse(x, P.stone, cx - 1, h * .55, w * .28, h * .25);
    px(x, P.stoneLight, cx - Math.round(w * .15), h * .38, 3, 1);
    return o.c;
  }
  function stump(h) {
    var w = Math.max(10, Math.round(h * 1.2)), o = canvas(w, h), x = o.x, cx = w >> 1;
    shadow(x, cx, h - 1, w * .45, 2);
    px(x, P.ink, cx - w * .38, h * .45, w * .76, h * .55);
    px(x, P.wood, cx - w * .34, h * .45, w * .68, h * .52);
    px(x, P.woodDark, cx + w * .18, h * .45, w * .14, h * .52);
    ellipse(x, P.ink, cx, h * .45, w * .38, h * .18);
    ellipse(x, P.gold, cx, h * .45, w * .33, h * .14);
    ellipse(x, P.woodDark, cx, h * .45, w * .18, h * .08);
    return o.c;
  }

  // 像素建筑：屋顶 + 立面 + 木梁 + 门窗 + 1px 暗描边；高度由 SCALE.world 派生
  function building(h, roof, seed, kind) {
    var w = Math.round(h * (kind === 'hall' ? 1.5 : kind === 'church' ? 1.1 : 1.25));
    var o = canvas(w, h + 4), x = o.x;
    var r = rand(seed), baseY = h + 3, wallH = Math.round(h * .52), roofH = Math.round(h * .36);
    var bx = Math.round(w * .08), bw = w - bx * 2, by = baseY - wallH;
    shadow(x, w >> 1, baseY - 1, w * .5, 3);
    // 石基
    px(x, P.ink, bx - 1, baseY - 3, bw + 2, 4);
    px(x, P.stoneDark, bx, baseY - 3, bw, 3);
    // 墙体
    px(x, P.ink, bx - 1, by - 1, bw + 2, wallH);
    px(x, P.stoneLight, bx, by, bw, wallH - 2);
    // 木柱与横梁
    px(x, P.woodDark, bx, by, 2, wallH - 2);
    px(x, P.woodDark, bx + bw - 2, by, 2, wallH - 2);
    px(x, P.woodDark, bx, by + Math.round(wallH * .72), bw, 2);
    // 门
    var dw = Math.max(5, Math.round(bw * .2)), dx = (w - dw) >> 1;
    px(x, P.ink, dx - 1, baseY - Math.round(wallH * .72) - 1, dw + 2, Math.round(wallH * .72));
    px(x, P.wood, dx, baseY - Math.round(wallH * .72), dw, Math.round(wallH * .72) - 2);
    px(x, P.goldLight, dx + dw - 2, baseY - Math.round(wallH * .42), 1, 1);
    // 窗
    var wy = by + Math.round(wallH * .22);
    [[bx + 4, Math.max(3, Math.round(dw * .7))], [bx + bw - 4 - Math.max(3, Math.round(dw * .7)), Math.max(3, Math.round(dw * .7))]].forEach(function (q) {
      px(x, P.ink, q[0] - 1, wy - 1, q[1] + 2, Math.max(4, Math.round(wallH * .3) + 2));
      px(x, P.water, q[0], wy, q[1], Math.max(3, Math.round(wallH * .3)));
      px(x, P.waterLight, q[0], wy, q[1], 1);
    });
    // 屋顶：人字坡 + 像素瓦纹 + 翘檐
    var ry = by - roofH + 2, topW = Math.round(bw * (kind === 'church' ? .35 : .55));
    for (var row = 0; row < roofH; row++) {
      var half = Math.round(topW / 2 + (bw / 2 - topW / 2) * (row / roofH)) + (row > roofH - 3 ? 3 : 0);
      var sx = (w >> 1) - half;
      px(x, P.ink, sx - 1, ry + row, half * 2 + 2, 1);
      px(x, (row % 3 === 0) ? roof : (r() < .25 ? P.ink2 : roof), sx, ry + row, half * 2, 1);
      if (row % 4 === 1) px(x, P.paper, sx + 2 + ((r() * Math.max(1, half * 2 - 4)) | 0), ry + row, 2, 1);
    }
    px(x, P.ink, (w >> 1) - Math.round(topW / 2), ry - 2, topW + 2, 3);
    px(x, roof, (w >> 1) - Math.round(topW / 2) + 1, ry - 1, topW, 2);
    // 屋脊装饰
    px(x, P.goldLight, (w >> 1) - 1, ry - 3, 3, 2);
    if (kind === 'church') {
      px(x, P.ink, (w >> 1) - 3, ry - 11, 7, 9);
      px(x, P.gold, (w >> 1) - 2, ry - 10, 5, 7);
      px(x, P.red, (w >> 1), ry - 15, 1, 5);
    }
    return o.c;
  }

  // 像素小人：总高 = SCALE.world.human（16px）
  function human(h, shirt, hat, dir) {
    var w = Math.round(h * .78), o = canvas(w, h + 2), x = o.x, cx = w >> 1;
    var head = Math.max(4, Math.round(h * .3)), bodyH = Math.round(h * .4), legH = Math.max(2, h - head - bodyH);
    shadow(x, cx, h, Math.round(w * .32), 2);
    // 腿
    px(x, P.ink, cx - 3, h - legH, 3, legH); px(x, P.ink, cx + 1, h - legH, 3, legH);
    px(x, P.ink2, cx - 2, h - legH, 2, legH); px(x, P.ink2, cx + 1, h - legH, 2, legH);
    // 身
    px(x, P.ink, cx - Math.round(w * .28) - 1, h - legH - bodyH - 1, Math.round(w * .56) + 2, bodyH + 1);
    px(x, shirt, cx - Math.round(w * .28), h - legH - bodyH, Math.round(w * .56), bodyH);
    px(x, P.ink2, cx - Math.round(w * .28), h - legH - 2, Math.round(w * .56), 1);
    // 头
    var hy = h - legH - bodyH - head;
    px(x, P.ink, cx - (head >> 1) - 1, hy - 1, head + 2, head + 2);
    px(x, '#FFD9B3', cx - (head >> 1), hy, head, head);
    if (dir !== 'up') {
      px(x, P.ink, cx - 2, hy + Math.round(head * .45), 1, 1);
      px(x, P.ink, cx + 2, hy + Math.round(head * .45), 1, 1);
    }
    // 头发 / 斗笠
    if (hat) {
      px(x, P.ink, cx - head, hy - 2, head * 2 + 2, 3);
      px(x, hat, cx - head + 1, hy - 1, head * 2, 2);
      px(x, P.ink, cx - (head >> 1), hy - 4, head, 3);
      px(x, hat, cx - (head >> 1) + 1, hy - 3, head - 2, 2);
    } else {
      px(x, P.ink2, cx - (head >> 1), hy, head, 2);
      px(x, P.ink2, cx - (head >> 1), hy, 1, Math.round(head * .6));
    }
    return o.c;
  }

  // 摊位 / 城门 / 传送门 / 池塘
  function stall(h, color) {
    var w = Math.round(h * 1.4), o = canvas(w, h + 2), x = o.x, cx = w >> 1;
    shadow(x, cx, h, w * .46, 2);
    px(x, P.ink, 1, h * .5, w - 2, h * .5);
    px(x, P.wood, 2, h * .5, w - 4, h * .5 - 2);
    for (var i = 0; i < 4; i++) px(x, P.woodLight, 3 + i * Math.round((w - 6) / 4), h * .52, 1, h * .46);
    // 棚顶条纹
    var ry = Math.round(h * .1), rh = Math.round(h * .42);
    px(x, P.ink, 0, ry - 1, w, rh + 2);
    for (var sx = 1; sx < w - 1; sx += 5) px(x, ((sx / 5) | 0) % 2 ? color : P.paper, sx, ry, Math.min(5, w - 1 - sx), rh);
    px(x, P.ink2, 0, ry + rh, w, 1);
    return o.c;
  }
  function gate(h) {
    var w = Math.round(h * 1.2), o = canvas(w, h + 4), x = o.x, cx = w >> 1;
    var arch = Math.round(h * .4);
    px(x, P.ink, 1, h - arch, w - 2, arch + 2);
    px(x, P.stoneDark, 2, h - arch, w - 4, arch);
    px(x, P.ink, cx - arch * .55, h - arch * .85, arch * 1.1, arch * .85);
    px(x, P.woodDark, cx - arch * .45, h - arch * .78, arch * .9, arch * .78);
    // 城楼
    px(x, P.ink, 0, h * .28, w, h * .32);
    px(x, P.stoneLight, 1, h * .29, w - 2, h * .3);
    px(x, P.ink, -1, h * .14, w + 2, h * .16);
    px(x, P.redDark, 0, h * .15, w, h * .14);
    px(x, P.red, 1, h * .15, w - 2, h * .05);
    px(x, P.goldLight, cx - 2, h * .23, 5, 3);
    return o.c;
  }

  // 矮石城墙段：带垛口与石缝，非房屋造型
  function wallSeg(h, seed) {
    var w = 24, o = canvas(w, h), x = o.x, r = rand(seed || 1);
    var wallH = Math.max(10, Math.round(h * .6));
    var top = h - wallH;
    px(x, P.ink, 0, top, w, wallH);
    px(x, P.stoneDark, 1, top + 1, w - 2, wallH - 2);
    px(x, P.stone, 2, top + 2, w - 4, wallH - 5);
    // 垛口
    for (var i = 0; i < 3; i++) {
      var bx = 1 + i * 8;
      px(x, P.ink, bx - 1, top - 4, 7, 5);
      px(x, P.stoneLight, bx, top - 3, 5, 4);
    }
    // 砖缝
    for (var row = 0; row < 3; row++) {
      var yy = top + 4 + row * 4;
      px(x, P.stoneDark, 0, yy, w, 1);
      px(x, P.stoneDark, 4 + ((row % 2) * 8), yy - 3, 1, 3);
      px(x, P.stoneDark, 16 - ((row % 2) * 8), yy - 3, 1, 3);
    }
    px(x, P.stoneLight, 3, top + 3, 4, 1);
    px(x, P.grassDark, 12 + ((r() * 6) | 0), h - 2, 2, 1);
    return o.c;
  }

  // 养虫记主题道具：竹编虫舍 / 蜂箱 / 晒虫匾 / 捕虫网架 / 养虫缸 / 桑树 / 石灯柱
  // 全部沿用色板、1px 墨黑描边与点状分层叶簇画法，高度由 SCALE.world 派生
  function themeSprite(key, h) {
    var ck = 'theme:' + key + ':' + Math.round(h);
    if (cache[ck]) return cache[ck];
    var w = Math.max(10, Math.round(h * .95)), o = canvas(w, h), x = o.x, cx = w >> 1;
    shadow(x, cx, h - 1, w * .38, 2);
    if (key === 'bugHouse') {
      var bw = Math.round(w * .7), bx = cx - (bw >> 1), by = Math.round(h * .42), bh = h - by - 2;
      px(x, P.ink, bx - 1, by, bw + 2, bh);
      px(x, P.wood, bx, by, bw, bh);
      px(x, P.gold, bx + 2, by + 2, bw - 4, Math.round(bh * .58));
      for (var i = 0; i < 4; i++) px(x, P.stoneDark, bx + 3 + i * 3, by + 2, 1, Math.round(bh * .58));
      px(x, P.woodDark, bx, by + Math.round(bh * .62), bw, 1);
      px(x, P.ink, bx - 3, by - 6, bw + 6, 7);
      px(x, P.teal, bx - 2, by - 5, bw + 4, 5);
      px(x, P.tealDark, bx - 2, by - 1, bw + 4, 1);
      px(x, P.ink, bx + bw - 1, by + 3, 5, 7);
      px(x, P.goldLight, bx + bw, by + 4, 3, 5);
    } else if (key === 'beehive') {
      var hw = Math.round(w * .64), hx = cx - (hw >> 1), top = Math.max(2, Math.round(h * .16));
      for (var t = 0; t < 3; t++) {
        var ty = top + Math.round((h - top - 2) * t / 3), th = Math.round((h - top - 2) / 3);
        px(x, P.ink, hx - 1, ty, hw + 2, th);
        px(x, P.wood, hx, ty + 1, hw, th - 1);
        px(x, P.woodLight, hx + 1, ty + 1, hw - 2, 1);
        px(x, P.woodDark, hx, ty + th - 1, hw, 1);
      }
      px(x, P.ink, hx - 2, top - 3, hw + 4, 4);
      px(x, P.stone, hx - 1, top - 2, hw + 2, 2);
      px(x, P.ink, cx - 2, h - 4, 4, 3);
      px(x, P.goldLight, hx - 4, top + 2, 2, 2); px(x, P.goldLight, hx + hw + 2, top + 5, 2, 2);
    } else if (key === 'dryingTray') {
      var legH = Math.round(h * .55);
      px(x, P.ink, cx - Math.round(w * .28), legH - 2, 2, h - legH);
      px(x, P.ink, cx + Math.round(w * .28) - 2, legH - 2, 2, h - legH);
      px(x, P.woodDark, cx - Math.round(w * .28), legH - 2, 2, h - legH);
      px(x, P.woodDark, cx + Math.round(w * .28) - 2, legH - 2, 2, h - legH);
      ellipse(x, P.ink, cx, legH - 2, w * .44, Math.max(3, h * .17));
      ellipse(x, P.woodDark, cx, legH - 3, w * .40, Math.max(2, h * .14));
      ellipse(x, P.gold, cx, legH - 3, w * .34, Math.max(2, h * .11));
      for (i = 0; i < 5; i++) px(x, P.autumnOrange, cx - Math.round(w * .22) + i * 3, legH - 4 + (i % 2), 2, 1);
    } else if (key === 'netRack') {
      var poleY = Math.round(h * .14), footY = h - 2;
      px(x, P.ink, cx - 4, poleY, 3, footY - poleY);
      px(x, P.wood, cx - 3, poleY, 2, footY - poleY);
      px(x, P.ink, cx + 7, poleY + 3, 3, footY - poleY - 3);
      px(x, P.wood, cx + 8, poleY + 3, 2, footY - poleY - 3);
      px(x, P.ink, cx - 5, poleY, 16, 2);
      px(x, P.woodLight, cx - 4, poleY, 14, 1);
      // 纱网兜
      px(x, P.ink, cx - 1, poleY + 1, 9, 2); px(x, P.ink, cx + 1, poleY + 3, 6, 5);
      px(x, P.paper, cx, poleY + 2, 7, 1); px(x, P.paper, cx + 2, poleY + 4, 4, 3);
      px(x, P.goldLight, cx + 3, poleY + 5, 2, 1);
    } else if (key === 'bugJar') {
      var jw = Math.round(w * .58), jx = cx - (jw >> 1), jy = Math.round(h * .34);
      px(x, P.ink, jx - 1, jy, jw + 2, h - jy - 1);
      px(x, P.redDark, jx, jy, jw, h - jy - 2);
      px(x, P.red, jx + 1, jy + 1, Math.max(2, jw - 3), 2);
      px(x, P.ink, jx - 2, jy - 3, jw + 4, 4);
      px(x, P.gold, jx - 1, jy - 2, jw + 2, 2);
      px(x, P.glow, cx - 2, jy + Math.round((h - jy) * .45), 2, 2);
    } else if (key === 'mulberry') {
      var tw = Math.max(3, Math.round(h * .12));
      px(x, P.ink, cx - (tw >> 1) - 1, Math.round(h * .48), tw + 2, Math.round(h * .52));
      px(x, P.wood, cx - (tw >> 1), Math.round(h * .48), tw, Math.round(h * .52));
      leafyCrown(x, cx, Math.round(h * .36), Math.round(w * .42), Math.round(h * .32), 771);
      px(x, P.redDark, cx - 5, Math.round(h * .42), 2, 2);
      px(x, P.red, cx + 4, Math.round(h * .34), 2, 2);
      px(x, P.redDark, cx + 1, Math.round(h * .5), 2, 2);
    } else if (key === 'lanternPost') {
      var py = Math.round(h * .2);
      px(x, P.ink, cx - 3, py, 5, h - py - 1);
      px(x, P.stone, cx - 2, py, 3, h - py - 2);
      px(x, P.stoneDark, cx - 2, h - 5, 3, 1);
      px(x, P.ink, cx - 3, py - 1, 11, 3);
      px(x, P.woodDark, cx - 2, py, 9, 1);
      px(x, P.ink, cx + 4, py + 2, 6, 9);
      px(x, P.red, cx + 5, py + 3, 4, 7);
      px(x, P.glow, cx + 6, py + 4, 2, 4);
      px(x, P.redDark, cx + 5, py + 9, 4, 1);
    }
    return (cache[ck] = o.c);
  }

  function sprite(key, h, seed, extra) {
    var k = key + ':' + Math.round(h) + ':' + (seed || 0) + ':' + (extra || '');
    if (cache[k]) return cache[k];
    var c;
    switch (key) {
      case 'treeRound': c = treeRound(h, seed || 1, false); break;
      case 'osmanthus': c = treeRound(h, seed || 1, true); break;
      case 'treeGold':   c = treeRound(h, seed || 1, false, AUTUMN_PALETTES.gold); break;
      case 'treeOrange': c = treeRound(h, seed || 1, false, AUTUMN_PALETTES.orange); break;
      case 'treeRed':    c = treeRound(h, seed || 1, false, AUTUMN_PALETTES.red); break;
      case 'treePine':  c = treePine(h, seed || 1); break;
      case 'bamboo':    c = bamboo(h, seed || 1); break;
      case 'bush':      c = bush(h || SC.world.bush, seed || 1); break;
      case 'grassTuft': c = grassTuft(h || SC.world.grassTuft, seed || 1); break;
      case 'rock':      c = rock(h || SC.world.rock, seed || 1); break;
      case 'stump':     c = stump(h || SC.world.rock * 1.2); break;
      case 'human':     c = human(h || SC.world.human, extra || '#D9533F', null, 'down'); break;
      case 'stall':     c = stall(h || SC.world.house * .55, extra || P.red); break;
      case 'gate':      c = gate(h || SC.world.house * 1.3); break;
      case 'wallSeg':   c = wallSeg(h || SC.world.human * 1.2, seed || 1); break;
      case 'building':  c = building(h || SC.world.house, extra || P.redDark, seed || 1, 'house'); break;
      case 'hall':      c = building(h || SC.world.hall, extra || P.tealDark, seed || 1, 'hall'); break;
      case 'church':    c = building(h || SC.world.church, extra || P.redDark, seed || 1, 'church'); break;
      default: c = grassTuft(SC.world.grassTuft, 1);
    }
    cache[k] = c;
    return c;
  }

  global.PIXEL2D = { P: P, tiles: tiles, sprite: sprite, rand: rand,
                     canvas: canvas, px: px, outline: outline, ellipse: ellipse, shadow: shadow,
                     leafyCrown: leafyCrown, human: human,
                     fillZonedGround: fillZonedGround, zoneTile: zoneTile,
                     patternOf: patternOf, AUTUMN_PALETTES: AUTUMN_PALETTES,
                     themeSprite: themeSprite };
})(window);
