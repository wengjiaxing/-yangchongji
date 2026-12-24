/* =========================================================================
   scene2d-pixel.js — 《养虫记》正交顶视 2D 像素引擎（默认渲染层）
   -------------------------------------------------------------------------
   范式：与 assets/pixel-style-samples/reference.png 一致——纯正交、横平竖直
   方格、零近大远小、16-bit 硬边像素、层叠树冠、Y 排序遮挡。
   布局真源：assets/city-plan-data.js (window.__CITY_PLAN__)，与规划编辑器同源。
   尺寸真源：assets/SCALE.js (1 人高 = 16 世界单位 = 地图 1 格)。
   桥接约定：对外提供与 scene3d.js 等价的 __scene3d / __game.scene 能力接口，
   rpg.js 通过 THREE 2D 垫片注入的幻兽 / BOSS / 掉落 / NPC 均可原样渲染。
   ========================================================================= */
(function () {
  'use strict';
  var SC = window.SCALE, ART = window.PIXEL2D;
  if (!SC || !ART) throw new Error('scene2d-pixel requires SCALE.js and pixel2d-art.js');
  var P = ART.P, T = SC.UNIT, W = SC.world, VAR = SC.variance;
  var PLAN_S = 0.4;
  function PX(px) { return 26 * T + (px - 900) * PLAN_S; }
  function PZ(py) { return 26 * T + (py - 665) * PLAN_S; }
  var MW = 88, MH = 60, WPX = MW * T, HPX = MH * T;
  var PLAZA_C = [PX(900), PZ(680)], PLAZA_R = 236 * PLAN_S;
  var WALL_L = PX(270), WALL_R = PX(1530), WALL_T = PZ(240), WALL_B = PZ(1090);
  var GATE_HALF = 92 * PLAN_S;
  var RIVER_Y = PZ(1150), POND = { x: PX(1335), z: PZ(380), rx: 42, ry: 26 };
  // 起伏河岸：用叠加低频正弦做像素阶梯，取代原来的直线蓝色矩形带
  function riverTop(x) { return RIVER_Y - 20 + Math.round(Math.sin(x * .025) * 3 + Math.sin(x * .071 + 1.2) * 2); }
  function riverBot(x) { return RIVER_Y + 20 + Math.round(Math.sin(x * .021 + 2.1) * 3 + Math.sin(x * .063) * 2); }
  function inWater(wx, wz) {
    if (wz > riverTop(wx) && wz < riverBot(wx)) return true;
    var dx = (wx - POND.x) / POND.rx, dy = (wz - POND.z) / POND.ry;
    return dx * dx + dy * dy < 1;
  }
  var CITY_ZONES = [
    { id: 'plaza', name: '中心广场', x: PLAZA_C[0], z: PLAZA_C[1], r: PLAZA_R, shape: 'circle', tile: 'plaza' },
    { id: 'sect', name: '师门院落', x: PX(690), z: PZ(268), w: 420 * PLAN_S, d: 186 * PLAN_S },
    { id: 'commercial', name: '商业街', x: PX(900), z: PZ(710), w: 1120 * PLAN_S, d: 460 * PLAN_S },
    { id: 'residential', name: '住宅区', x: PX(460), z: PZ(370), w: 280 * PLAN_S, d: 160 * PLAN_S },
    { id: 'workshop', name: '工坊区', x: PX(900), z: PZ(977), w: 520 * PLAN_S, d: 130 * PLAN_S },
    { id: 'park', name: '园林水景', x: PX(1335), z: PZ(380), w: 270 * PLAN_S, d: 160 * PLAN_S },
    { id: 'gate', name: '南门出生', x: PX(900), z: PZ(1045), w: 280 * PLAN_S, d: 90 * PLAN_S }
  ];
  var PIN_POS = {
    caiyuan: { x: PX(160), z: PZ(1120) }, daotian: { x: PX(120), z: PZ(1200) },
    laoqiang: { x: PX(300), z: PZ(300) }, chitang: { x: PX(1360), z: PZ(390) },
    guanmu: { x: PX(1660), z: PZ(380) }
  };
  var DG_THEMES = {
    shui: { name: '荷塘秘境', center: { x: 22 * T, z: 43 * T }, half: { x: 18 * T, z: 16 * T }, tile: 'water', kind: 'water' },
    shan: { name: '幽篁竹海', center: { x: 44 * T, z: 16 * T }, half: { x: 18 * T, z: 16 * T }, tile: 'grass', kind: 'bamboo' },
    tian: { name: '金穗麦田', center: { x: 66 * T, z: 43 * T }, half: { x: 18 * T, z: 16 * T }, tile: 'farm', kind: 'field' }
  };

  var sceneEl = document.getElementById('scene');
  if (!sceneEl) return;
  var isoEl = document.getElementById('isoScene'); if (isoEl) isoEl.style.display = 'none';

  /* ---------------- 画布 ---------------- */
  var cvs = document.createElement('canvas');
  cvs.id = 'mapCanvas';
  cvs.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:2;display:block;touch-action:none;image-rendering:pixelated';
  var anchor = document.getElementById('nightMask');
  sceneEl.insertBefore(cvs, anchor || null);
  var ctx = cvs.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  /* ---------------- 采集点 HTML 层（与 3D 版同 DOM 契约） ---------------- */
  var pinStyle = document.createElement('style');
  pinStyle.textContent = [
    '#hotLayer{position:absolute;inset:0;z-index:7;pointer-events:none}',
    '.pin{position:absolute;transform:translate(-50%,-100%);pointer-events:auto;cursor:pointer;',
    '  display:flex;flex-direction:column;align-items:center;gap:3px;user-select:none;transition:transform .12s}',
    '.pin:active{transform:translate(-50%,-100%) scale(.92)}',
    '.pin .dot{width:30px;height:30px;border-radius:4px;background:#F4EFE3;border:2px solid #2F2A28;position:relative;',
    '  display:flex;align-items:center;justify-content:center;font-size:16px;line-height:1;',
    '  box-shadow:2px 2px 0 rgba(47,42,40,.28)}',
    '.pin .dot::before{content:"";position:absolute;inset:-4px;border-radius:6px;',
    '  border:2px solid rgba(244,239,227,.7);animation:pinPulse 2.4s ease-out infinite}',
    '.pin b{font-size:9px;font-weight:800;color:#2F2A28;background:#F4EFE3;border:1px solid #2F2A28;',
    '  padding:1px 7px;border-radius:2px;white-space:nowrap;box-shadow:2px 2px 0 rgba(47,42,40,.2)}',
    '.pin.locked{opacity:.72}',
    '@keyframes pinPulse{0%{transform:scale(.86);opacity:.9}70%{transform:scale(1.28);opacity:0}100%{opacity:0}}',
    '.scene.isNight .pin b{background:rgba(38,52,42,.92);color:#e8f2e2}',
    '.edgePin{position:absolute;transform:translate(-50%,-50%);pointer-events:auto;cursor:pointer;',
    '  display:flex;align-items:center;gap:4px;user-select:none;z-index:8;opacity:.8;',
    '  padding:2px 7px 2px 5px;border-radius:3px;background:rgba(244,239,227,.82);border:1px solid #4A4038;',
    '  box-shadow:2px 2px 0 rgba(47,42,40,.16);-webkit-tap-highlight-color:transparent}',
    '.edgePin:hover,.edgePin:active{opacity:1;background:#F4EFE3}',
    '.edgePin .arw{font-size:11px;line-height:1;color:#9E3F35;display:block}',
    '.edgePin .ic{font-size:12px;line-height:1}',
    '.edgePin .nm{font-size:9px;font-weight:800;color:#2F2A28;white-space:nowrap}',
    '.edgePin .dst{font-size:9px;color:#6b5a3e}',
    '.scene.in-dungeon #hotLayer{display:none}',
    '.scene.in-dungeon .areaNav{display:none}'
  ].join('');
  document.head.appendChild(pinStyle);
  var hotLayer = document.createElement('div');
  hotLayer.id = 'hotLayer';
  var pinEls = {}, edgeEls = {};
  (function buildPinLayer() {
    var cfg = window.CONFIG && window.CONFIG.spots ? window.CONFIG.spots : [];
    cfg.forEach(function (sp) {
      var el = document.createElement('div');
      el.className = 'pin'; el.setAttribute('data-s', sp.id);
      el.innerHTML = '<div class="dot">' + sp.emoji + '</div><b>' + sp.name + '</b>';
      el.onclick = function (e) { e.stopPropagation(); if (window.openSpot) window.openSpot(sp.id); };
      hotLayer.appendChild(el); pinEls[sp.id] = el;
      var ee = document.createElement('div');
      ee.className = 'edgePin'; ee.setAttribute('data-s', sp.id);
      ee.innerHTML = '<span class="arw">➤</span><span class="ic">' + sp.emoji + '</span><span class="nm">' + sp.name + '</span><span class="dst"></span>';
      ee.onclick = function (e) { e.stopPropagation(); if (window.openSpot) window.openSpot(sp.id); };
      hotLayer.appendChild(ee); edgeEls[sp.id] = ee;
    });
    sceneEl.appendChild(hotLayer);
  })();

  var cam = { x: WPX / 2 - 170, y: HPX / 2 - 120, w: 340, h: 240, minW: 220, maxW: 760 };
  var player = { x: WPX / 2, z: HPX / 2, dir: 'down', walking: false };
  var moveTarget = null, stick = { x: 0, y: 0, active: false }, drag = null;
  var dungeonActive = null, time = 0, lastTs = 0;
  var wxNow = { rain: 0, fog: 0, night: 0 };

  /* ---------------- 兼容数据视图（供比例契约与验证脚本） ---------------- */
  var billboards = [], houses3d = [], decor = [], bugs = [], extraNodes = [];
  var fakeScene = {
    children: [],
    background: { value: 0xE8A81C, getHex: function () { return this.value; } },
    fog: { color: { getHex: function () { return fakeScene.background.value; } }, near: 0, far: 0 },
    add: function (g) { if (g && fakeScene.children.indexOf(g) < 0) fakeScene.children.push(g); },
    remove: function (g) { var i = fakeScene.children.indexOf(g); if (i >= 0) fakeScene.children.splice(i, 1); },
    traverse: function (fn) {
      fn(fakeScene);
      for (var i = 0; i < extraNodes.length; i++) extraNodes[i].traverse(fn);
    }
  };

  function mkEntry(canvas, x, z, worldH, meta) {
    var e = {
      canvas: canvas, x: x, z: z,
      position: {
        x: x, y: 0, z: z,
        set: function (a, b, c) { this.x = e.x = a; this.y = b || 0; this.z = e.z = c; return this; }
      },
      userData: Object.assign({ worldH: worldH, planeH: worldH }, meta || {})
    };
    return e;
  }
  function anchorOf(o) {
    var dx = o.dx || 0, dy = o.dy || 0;
    if (o.type === 'road') return { x: (o.x1 + o.x2) / 2 + dx, y: (o.y1 + o.y2) / 2 + dy };
    return { x: o.x + (o.w ? o.w / 2 : 0) + dx, y: o.y + (o.h ? o.h / 2 : 0) + dy };
  }
  // Q 版自然精灵（第 3 批）与按 SCALE.world 等比缩放
  function qn(key) {
    var Q = window.Q_NATURE_SPRITES;
    return (Q && Q.get) ? Q.get(key) : null;
  }
  function scaleToH(c, targetH) {
    if (!c) return null;
    if (Math.abs(c.height - targetH) < .5) return c;
    var o = ART.canvas(Math.max(2, Math.round(c.width * targetH / c.height)), Math.max(2, Math.round(targetH)));
    o.x.imageSmoothingEnabled = false;
    o.x.drawImage(c, 0, 0, o.c.width, o.c.height);
    return o.c;
  }
  // Q 版轻国风建筑精灵（第 4 批）
  function qb(key) {
    var B = window.Q_BUILDING_SPRITES;
    return (B && B.get) ? B.get(key) : null;
  }
  function bldKeyOf(q) {
    var id = (q && q.id) || '', label = (q && q.label) || '';
    if (/workshop|weapon/i.test(id + label)) return 'workshop';
    if (/cloth|jewel/i.test(id + label)) return 'boutique';
    if (/shop|inn|mystery/i.test(id + label)) return 'shop';
    return 'home';
  }

  /* ---------------- tile 平铺辅助 ---------------- */
  function fillTileRect(x, name, a, b, w, h) {
    var pat = x.createPattern(ART.tiles[name], 'repeat');
    x.fillStyle = pat;
    x.fillRect(Math.round(a), Math.round(b), Math.round(w), Math.round(h));
  }

  /* ---------------- 主城静态地面（预渲染一次，视口裁剪绘制） ---------------- */
  function buildMainBg(plan) {
    var o = ART.canvas(WPX, HPX), x = o.x;
    var objs = (plan && plan.objects) || [];
    // 大尺度分区秋草：低频色块 + 近水苔痕，取代单 tile 平铺麻子感
    ART.fillZonedGround(x, WPX, HPX, {
      waterNear: function (wx, wz) {
        return Math.abs(wz - RIVER_Y) < 44 ||
          (Math.abs(wx - POND.x) < POND.rx + 30 && Math.abs(wz - POND.z) < POND.ry + 26);
      }
    });

    function curbRect(ax, ay, bw, bh) {
      var curb = 2, verge = 4;
      ART.px(x, P.goldDark, ax - verge, ay - verge, bw + verge * 2, bh + verge * 2);
      ART.px(x, P.stoneDark, ax - curb, ay - curb, bw + curb * 2, bh + curb * 2);
      ART.px(x, P.stoneLight, ax - curb + 1, ay - curb + 1, bw + curb * 2 - 2, 1);
    }
    function paveOnly(ax, ay, bw, bh, horiz, tileName) {
      fillTileRect(x, tileName || 'stone', ax, ay, bw, bh);
      if (horiz) {
        for (var cx = ax + 4; cx < ax + bw - 4; cx += 16) {
          ART.px(x, P.stoneDark, cx, ay - 1, 1, 2);
          ART.px(x, P.stoneDark, cx + 8, ay + bh - 1, 1, 2);
        }
      } else {
        for (var cy = ay + 4; cy < ay + bh - 4; cy += 16) {
          ART.px(x, P.stoneDark, ax - 1, cy, 2, 1);
          ART.px(x, P.stoneDark, ax + bw - 1, cy + 8, 2, 1);
        }
      }
    }
    // 先画全部道路的路缘，再统一铺石砖，避免十字路口出现边框横穿主路
    var roads = objs.filter(function (q) { return q.type === 'road'; }).map(function (q) {
      var x1 = PX(q.x1 + (q.dx || 0)), y1 = PZ(q.y1 + (q.dy || 0));
      var x2 = PX(q.x2 + (q.dx || 0)), y2 = PZ(q.y2 + (q.dy || 0));
      var ww = q.w * PLAN_S;
      var ax = Math.min(x1, x2), ay = Math.min(y1, y2);
      var bw = Math.abs(x2 - x1), bh = Math.abs(y2 - y1);
      return bw > bh ? { ax: ax, ay: ay - ww / 2, bw: bw, bh: ww, horiz: true }
                     : { ax: ax - ww / 2, ay: ay, bw: ww, bh: bh, horiz: false };
    });
    roads.forEach(function (rd) { curbRect(rd.ax, rd.ay, rd.bw, rd.bh); });
    roads.forEach(function (rd) { paveOnly(rd.ax, rd.ay, rd.bw, rd.bh, rd.horiz, 'stone'); });
    // 师门庭院
    objs.filter(function (q) { return q.type === 'sect_yard'; }).forEach(function (q) {
      var a = anchorOf(q), w = q.w * PLAN_S, h = q.h * PLAN_S;
      curbRect(PX(a.x) - w / 2, PZ(a.y) - h / 2, w, h);
      paveOnly(PX(a.x) - w / 2, PZ(a.y) - h / 2, w, h, true, 'plaza');
    });
    // 中央圆形广场：草沿 + 石缘 + 同心地纹，填掉大片空白石砖
    ART.ellipse(x, P.goldDark, PLAZA_C[0], PLAZA_C[1], PLAZA_R + 6, PLAZA_R + 6);
    ART.ellipse(x, P.stoneDark, PLAZA_C[0], PLAZA_C[1], PLAZA_R + 2, PLAZA_R + 2);
    x.save();
    ART.ellipse(x, P.stoneLight, PLAZA_C[0], PLAZA_C[1], PLAZA_R, PLAZA_R);
    x.clip();
    fillTileRect(x, 'plaza', PLAZA_C[0] - PLAZA_R, PLAZA_C[1] - PLAZA_R, PLAZA_R * 2, PLAZA_R * 2);
    x.restore();
    x.save();
    x.strokeStyle = P.stoneDark; x.lineWidth = 2;
    x.beginPath(); x.ellipse(PLAZA_C[0], PLAZA_C[1], PLAZA_R * .78, PLAZA_R * .78, 0, 0, 6.2832); x.stroke();
    x.strokeStyle = P.stoneLight; x.lineWidth = 2;
    x.beginPath(); x.ellipse(PLAZA_C[0], PLAZA_C[1], PLAZA_R * .74, PLAZA_R * .74, 0, 0, 6.2832); x.stroke();
    x.strokeStyle = P.stoneDark; x.lineWidth = 1;
    x.beginPath(); x.ellipse(PLAZA_C[0], PLAZA_C[1], PLAZA_R * .46, PLAZA_R * .46, 0, 0, 6.2832); x.stroke();
    for (var k = 0; k < 8; k++) {
      var ang = k * 6.2832 / 8;
      x.beginPath();
      x.moveTo(PLAZA_C[0] + Math.cos(ang) * PLAZA_R * .48, PLAZA_C[1] + Math.sin(ang) * PLAZA_R * .48);
      x.lineTo(PLAZA_C[0] + Math.cos(ang) * PLAZA_R * .74, PLAZA_C[1] + Math.sin(ang) * PLAZA_R * .74);
      x.stroke();
    }
    x.restore();
    // 西南农田：田埂木框与垄沟
    var fx = PX(80), fy = PZ(1070), fw = 120 * PLAN_S, fh = 180 * PLAN_S;
    ART.px(x, P.woodDark, fx - 2, fy - 2, fw + 4, fh + 4);
    fillTileRect(x, 'farm', fx, fy, fw, fh);
    for (var fy2 = fy + 12; fy2 < fy + fh - 4; fy2 += 20) ART.px(x, P.woodDark, fx, fy2, fw, 1);
    // 东北园林池塘：暖石岸 + 浅滩 + 温润水色 + 深水
    ART.ellipse(x, P.goldDark, POND.x, POND.z, POND.rx + 8, POND.ry + 6);
    ART.ellipse(x, P.stoneDark, POND.x, POND.z, POND.rx + 4, POND.ry + 3);
    ART.ellipse(x, P.stone, POND.x, POND.z, POND.rx + 2, POND.ry + 2);
    ART.ellipse(x, P.waterLight, POND.x, POND.z, POND.rx, POND.ry);
    ART.ellipse(x, P.water, POND.x, POND.z, POND.rx - 3, POND.ry - 3);
    ART.ellipse(x, P.waterDeep, POND.x, POND.z + 2, POND.rx * .68, POND.ry * .58);
    ART.px(x, P.glow, POND.x - 14, POND.z - 8, 6, 1);
    ART.px(x, P.glow, POND.x + 10, POND.z - 11, 5, 1);
    ART.px(x, P.waterLight, POND.x - 6, POND.z + 9, 7, 1);
    // Q 版石岸与荷叶浮萍（已扣水底，叠在真实水面上，不参与 Y 排序遮挡）
    var bank = qn('stoneBank'), lotus = qn('lotus');
    if (bank) {
      for (var bi = 0; bi < 8; bi++) {
        var bang = bi * 6.2832 / 8 + .3;
        x.drawImage(bank, Math.round(POND.x + Math.cos(bang) * (POND.rx + 1) - bank.width / 2),
          Math.round(POND.z + Math.sin(bang) * (POND.ry + 1) - bank.height / 2), bank.width, bank.height);
      }
    }
    if (lotus) {
      [[-16, -4], [12, 6], [-4, 10], [22, -8]].forEach(function (p) {
        x.drawImage(lotus, Math.round(POND.x + p[0] - lotus.width / 2),
          Math.round(POND.z + p[1] - lotus.height / 2), lotus.width, lotus.height);
      });
    }
    // 南侧河流：起伏自然岸线 + 泥沙浅滩 + 浅水 / 主水 / 深水带
    var bridgeX = PX(900);
    for (var wx = 0; wx < WPX; wx += 2) {
      var yt = riverTop(wx), yb = riverBot(wx);
      ART.px(x, P.goldDark, wx, yt - 4, 2, yb - yt + 8);
      ART.px(x, P.stoneDark, wx, yt - 2, 2, yb - yt + 4);
      ART.px(x, P.waterLight, wx, yt, 2, yb - yt);
      ART.px(x, P.water, wx, yt + 2, 2, Math.max(2, yb - yt - 4));
      var deepTop = yt + 6 + Math.round(Math.sin(wx * .04) * 2);
      ART.px(x, P.waterDeep, wx, deepTop, 2, Math.max(2, yb - deepTop - 5));
    }
    // 石桥：引桥石阶 + 两侧石栏杆
    var bTop = riverTop(bridgeX), bBot = riverBot(bridgeX);
    ART.px(x, P.stoneDark, bridgeX - 26, bTop - 8, 52, bBot - bTop + 16);
    ART.px(x, P.stone, bridgeX - 24, bTop - 7, 48, bBot - bTop + 14);
    fillTileRect(x, 'plaza', bridgeX - 22, bTop - 6, 44, bBot - bTop + 12);
    for (var sy = bTop - 6; sy <= bBot + 6; sy += 8) {
      ART.px(x, P.stoneDark, bridgeX - 25, sy, 4, 4);
      ART.px(x, P.stoneLight, bridgeX - 24, sy, 2, 2);
      ART.px(x, P.stoneDark, bridgeX + 21, sy, 4, 4);
      ART.px(x, P.stoneLight, bridgeX + 22, sy, 2, 2);
    }
    ART.px(x, P.woodDark, bridgeX - 25, bTop - 7, 4, bBot - bTop + 14);
    ART.px(x, P.woodDark, bridgeX + 21, bTop - 7, 4, bBot - bTop + 14);
    // 确定性暖色地面点缀：降密度、避水避路，不再有刺眼红绿点
    var r = ART.rand(20261222);
    for (var i = 0; i < 280; i++) {
      var gx = (r() * WPX) | 0, gy = (r() * HPX) | 0;
      if (inWater(gx, gy)) continue;
      var t = r();
      if (t < .48) {
        ART.px(x, P.tuftDark, gx, gy, 2, 1); ART.px(x, P.tuftLight, gx, gy - 1);
      } else if (t < .72) {
        ART.px(x, P.goldLight, gx, gy, 2, 1);
      } else if (t < .88) {
        ART.px(x, P.autumnOrange, gx, gy);
      } else {
        ART.px(x, P.stoneDark, gx, gy, 2, 1); ART.px(x, P.stoneLight, gx, gy - 1);
      }
    }
    return o.c;
  }

  /* ---------------- 主城静态 Y 排序实体 ---------------- */
  function buildMainStatics(plan) {
    var list = [], objs = (plan && plan.objects) || [];
    var r = ART.rand(20261223);
    billboards = []; houses3d = []; decor = [];

    function add(canvas, wx, wz, h, arr, meta) {
      var e = mkEntry(canvas, wx, wz, h, meta);
      list.push(e); arr.push(e);
    }
    // 城墙与城门（矮石墙段，留出城门缺口）
    var wallH = W.human * 1.2;
    for (var gx = WALL_L; gx <= WALL_R; gx += 24) {
      if (Math.abs(gx - PX(900)) < GATE_HALF) continue;
      var wallSp = qb('wallSeg') || ART.sprite('wallSeg', wallH, 11);
      add(wallSp, gx, WALL_T, wallH, decor, { decorKey: 'wall', cityZone: 'wall', qSprite: 'wallSeg' });
      add(wallSp, gx, WALL_B, wallH, decor, { decorKey: 'wall', cityZone: 'wall', qSprite: 'wallSeg' });
    }
    for (var gz = WALL_T; gz <= WALL_B; gz += 24) {
      if (Math.abs(gz - PZ(665)) < GATE_HALF) continue;
      var wallSp2 = qb('wallSeg') || ART.sprite('wallSeg', wallH, 11);
      add(wallSp2, WALL_L, gz, wallH, decor, { decorKey: 'wall', cityZone: 'wall', qSprite: 'wallSeg' });
      add(wallSp2, WALL_R, gz, wallH, decor, { decorKey: 'wall', cityZone: 'wall', qSprite: 'wallSeg' });
    }
    objs.filter(function (q) { return q.type === 'gate'; }).forEach(function (q, i) {
      var a = anchorOf(q), h = W.house * 1.4;
      add(qb('cityGate') || ART.sprite('gate', h), PX(a.x), PZ(a.y), h, decor, { decorKey: 'gate', cityZone: 'gate', id: q.id, qSprite: 'cityGate' });
    });
    // 建筑 / 师门殿 / 住宅 / 摊位（NPC 由 rpg.js 通过桥绘制，此处跳过 npcs 层）
    objs.forEach(function (q, idx) {
      if (q.layer === 'npcs') return;
      var a = anchorOf(q), wx = PX(a.x), wz = PZ(a.y), h, sp;
      if (q.type === 'building' || q.type === 'home') {
        h = W.house * (1 + (idx % 3) * VAR.houseStep);
        var bk = bldKeyOf(q);
        sp = scaleToH(qb(bk), h) || ART.sprite('building', h, idx + 1, q.roof || P.redDark);
        add(sp, wx, wz, h, houses3d, { cityZone: q.layer, id: q.id, label: q.label, qSprite: bk });
      } else if (q.type === 'hall') {
        h = W.hall;
        sp = scaleToH(qb('sectHall'), h) || ART.sprite('hall', h, idx + 1, q.roof || P.tealDark);
        add(sp, wx, wz, h, houses3d, { cityZone: 'sect', id: q.id, label: q.label, qSprite: 'sectHall' });
      } else if (q.type === 'stall') {
        h = W.house * .55;
        sp = scaleToH(qb('stall'), h) || ART.sprite('stall', h, 1, q.col || P.red);
        add(sp, wx, wz, h, decor, { decorKey: 'stall', cityZone: 'stalls', id: q.id, qSprite: 'stall' });
      } else if (q.type === 'portal') {
        // 传送门地面光环（2D 顶视圆环）
        var pr = T * 2.4, pc = ART.canvas(pr * 2, pr * 2), px = pc.x;
        ART.ellipse(px, q.col || P.water, pr, pr, pr - 2, pr * .48);
        ART.ellipse(px, q.accent || P.waterLight, pr, pr, pr * .64, pr * .3);
        add(pc.c, wx, wz, 0, decor, { decorKey: 'portal', id: q.id });
      }
    });
    // 钟楼地标
    add(qb('clockTower') || ART.sprite('church', W.church, 99, P.redDark), 72 * T, 24 * T, W.church, houses3d, { cityZone: 'landmark', qSprite: 'clockTower' });

    // 中央广场四柱亭
    var pav = ART.canvas(46, 46), pv = pav.x;
    ART.shadow(pv, 23, 30, 18, 6);
    for (var k = 0; k < 4; k++) { ART.px(pv, P.ink, 7 + (k % 2) * 28, 12 + ((k / 2) | 0) * 16, 4, 22); ART.px(pv, P.redDark, 8 + (k % 2) * 28, 13 + ((k / 2) | 0) * 16, 2, 20); }
    ART.px(pv, P.ink, 2, 8, 42, 10); ART.px(pv, P.tealDark, 3, 9, 40, 8); ART.px(pv, P.goldLight, 21, 4, 4, 5);
    add(qb('pavilion') || pav.c, PLAZA_C[0], PLAZA_C[1], W.hall, houses3d, { cityZone: 'plaza', qSprite: 'pavilion' });

    // 地形关联分区散布：近水芦苇 / 近路矮草 / 野外秋色树林，制造疏密节奏
    var roadRects = objs.filter(function (q) { return q.type === 'road'; }).map(function (q) {
      var x1 = PX(q.x1 + (q.dx || 0)), y1 = PZ(q.y1 + (q.dy || 0));
      var x2 = PX(q.x2 + (q.dx || 0)), y2 = PZ(q.y2 + (q.dy || 0));
      var ww = q.w * PLAN_S;
      return Math.abs(x2 - x1) > Math.abs(y2 - y1)
        ? { x: Math.min(x1, x2), y: Math.min(y1, y2) - ww / 2, w: Math.abs(x2 - x1), h: ww }
        : { x: Math.min(x1, x2) - ww / 2, y: Math.min(y1, y2), w: ww, h: Math.abs(y2 - y1) };
    });
    function nearRoad(x, z, pad) {
      pad = pad || 12;
      for (var k = 0; k < roadRects.length; k++) {
        var rd = roadRects[k];
        if (x > rd.x - pad && x < rd.x + rd.w + pad && z > rd.y - pad && z < rd.y + rd.h + pad) return true;
      }
      return false;
    }
    function blocked(x, z) {
      if (inWater(x, z)) return true;
      if (Math.abs(z - RIVER_Y) < 25) return true;
      if (Math.abs(x - PLAZA_C[0]) < PLAZA_R + 8 && Math.abs(z - PLAZA_C[1]) < PLAZA_R + 8) return true;
      if (Math.abs(x - PX(900)) < 32 && z > WALL_T && z < WALL_B) return true;
      if (Math.abs(z - PZ(680)) < 32 && x > WALL_L && x < WALL_R) return true;
      if (Math.abs(x - PX(1335)) < 52 && Math.abs(z - PZ(380)) < 36) return true; // 池塘
      if (x > PX(60) && x < PX(210) && z > PZ(1060) && z < PZ(1260)) return true;  // 农田
      for (var i = 0; i < list.length; i++) {
        var b = list[i];
        if (Math.abs(b.x - x) < 26 && Math.abs(b.z - z) < 24) return true;
      }
      return false;
    }
    function nearNpc(x, z) {
      return objs.some(function (q) {
        if (q.type !== 'npc') return false;
        var a = anchorOf(q);
        return Math.abs(PX(a.x) - x) < 26 && Math.abs(PZ(a.y) - z) < 26;
      });
    }
    // 秋色树与绿树共用同一套点状分层画法；qKey 非空时优先用第 3 批 Q 版精灵
    var nature = [
      ['treeRound',  W.tree,        'treeRound',  'treeRound2'],
      ['treeGold',   W.tree,        'treeGold',   null],
      ['treeOrange', W.tree * 1.02, 'treeOrange', null],
      ['treeRed',    W.tree * .96,  'treeRed',    null],
      ['osmanthus',  W.tree * 1.04, 'osmanthus',  'osmanthus2'],
      ['bamboo',     W.bamboo,      'bamboo',     'bamboo2'],
      ['treePine',   W.tree * .92,  'treePine',   'treePine2']
    ];
    var extras = [['leaves', W.grassTuft], ['mushroom', W.flower], ['reed', W.bush],
                  ['gravel', W.flower], ['ridge', W.rock], ['wildflower', W.flower]];
    for (var i = 0; i < 640; i++) {
      var nx = 20 + r() * (WPX - 40), nz = 20 + r() * (HPX - 40);
      if (blocked(nx, nz) || nearNpc(nx, nz)) continue;
      var waterside = Math.abs(nz - RIVER_Y) < 46 ||
        (Math.abs(nx - POND.x) < POND.rx + 32 && Math.abs(nz - POND.z) < POND.ry + 28);
      var roadside = nearRoad(nx, nz, 12);
      var pick = r(), sp, h;
      if (waterside) {
        if (pick < .55 && (sp = qn('reed'))) add(sp, nx, nz, W.bush, decor, { decorKey: 'reed', qKey: 'reed' });
        else if (pick < .85 && (sp = qn('grassTuft2'))) add(sp, nx, nz, W.grassTuft, decor, { decorKey: 'grassTuft', qKey: 'grassTuft2' });
        else if ((sp = qn('rock2'))) add(sp, nx, nz, W.rock, decor, { decorKey: 'rock', qKey: 'rock2' });
        continue;
      }
      if (roadside) {
        // 路肩只放低矮物，保持视线通透与道路可读性
        if (pick < .50 && (sp = qn('grassTuft2'))) add(sp, nx, nz, W.grassTuft, decor, { decorKey: 'grassTuft', qKey: 'grassTuft2' });
        else if (pick < .74 && (sp = qn('wildflower'))) add(sp, nx, nz, W.flower, decor, { decorKey: 'wildflower', qKey: 'wildflower' });
        else if (pick < .90 && (sp = qn('leaves'))) add(sp, nx, nz, W.grassTuft, decor, { decorKey: 'leaves', qKey: 'leaves' });
        else if ((sp = qn('gravel'))) add(sp, nx, nz, W.flower, decor, { decorKey: 'gravel', qKey: 'gravel' });
        continue;
      }
      if (pick < .34) {
        var ni = (r() * nature.length) | 0, nh = nature[ni][1] * (1 + ((r() * 3) | 0) * VAR.treeStep);
        var qTree = nature[ni][3] && r() < .65 ? scaleToH(qn(nature[ni][3]), nh) : null;
        add(qTree || ART.sprite(nature[ni][0], nh, i + 7), nx, nz, nh, billboards,
          { natureKey: nature[ni][2], qKey: qTree ? nature[ni][3] : null });
      } else if (pick < .44) {
        var bh = W.bush * (1 + r() * VAR.bushRand);
        add(ART.sprite('bush', bh, i + 3), nx, nz, bh, billboards, { natureKey: 'bush' });
      } else if (pick < .66) {
        var gh = W.grassTuft * (1 + r() * VAR.grassTuftRand);
        sp = scaleToH(qn('grassTuft2'), gh);
        if (sp) add(sp, nx, nz, gh, decor, { decorKey: 'grassTuft', qKey: 'grassTuft2' });
      } else if (pick < .80) {
        var rh = W.rock * (1 + ((r() * 3) | 0) * VAR.rockStep);
        sp = scaleToH(qn('rock2'), rh);
        if (sp) add(sp, nx, nz, rh, decor, { decorKey: 'rock', qKey: 'rock2' });
      } else if (pick < .88) {
        var sh = W.rock * 1.2;
        sp = scaleToH(qn('stump'), sh);
        if (sp) add(sp, nx, nz, sh, decor, { decorKey: 'stump', qKey: 'stump' });
      } else {
        var ex = extras[(r() * extras.length) | 0], qe = qn(ex[0]);
        if (qe) add(qe, nx, nz, ex[1], decor, { decorKey: ex[0], qKey: ex[0] });
      }
    }
    // 河岸芦苇与岸石：沿起伏岸线成带，不随机撒进水里
    var reedSp = qn('reed'), bankRock = qn('rock2');
    for (var rx = 28; rx < WPX - 28; rx += 24) {
      if (Math.abs(rx - PX(900)) < 34) continue; // 石桥引桥留白
      var side = r() < .5 ? -1 : 1;
      var rz = side < 0 ? riverTop(rx) - 2 : riverBot(rx) + 1;
      if (reedSp) add(reedSp, rx + (r() * 8 - 4), rz, W.bush, decor, { decorKey: 'reed', qKey: 'reed' });
      if (r() < .38 && bankRock) add(bankRock, rx + 11, side < 0 ? riverTop(rx) - 5 : riverBot(rx) + 4, W.rock, decor, { decorKey: 'rock', qKey: 'rock2' });
    }
    // 《养虫记》主题道具：桑田虫舍、蜂箱、晒虫匾、捕虫网架、养虫缸、石灯柱
    var THEME_H = {
      bugHouse: W.house * .55, beehive: W.human * .8, dryingTray: W.human * .6,
      netRack: W.human * 1.1, bugJar: W.human * .45, mulberry: W.tree * .7,
      lanternPost: W.human * 1.2
    };
    var TH = [
      ['mulberry', PX(140), PZ(1040)], ['mulberry', PX(230), PZ(1040)], ['mulberry', PX(190), PZ(1000)],
      ['bugHouse', PX(165), PZ(975)], ['bugJar', PX(250), PZ(1025)], ['netRack', PX(110), PZ(995)],
      ['beehive', PX(1180), PZ(1020)], ['beehive', PX(1240), PZ(1030)], ['bugHouse', PX(1290), PZ(1000)],
      ['dryingTray', PX(1140), PZ(960)], ['dryingTray', PX(1340), PZ(950)],
      ['bugJar', POND.x - POND.rx - 12, POND.z + 8], ['netRack', POND.x + POND.rx + 14, POND.z - 6],
      ['lanternPost', PLAZA_C[0] - PLAZA_R - 10, PLAZA_C[1] - PLAZA_R - 10],
      ['lanternPost', PLAZA_C[0] + PLAZA_R + 10, PLAZA_C[1] - PLAZA_R - 10],
      ['lanternPost', PLAZA_C[0] - PLAZA_R - 10, PLAZA_C[1] + PLAZA_R + 10],
      ['lanternPost', PLAZA_C[0] + PLAZA_R + 10, PLAZA_C[1] + PLAZA_R + 10],
      ['lanternPost', PX(640), PZ(780)], ['lanternPost', PX(1160), PZ(780)],
      ['lanternPost', PX(620), PZ(1040)], ['lanternPost', PX(1180), PZ(1040)]
    ];
    // 道具比树木小，采用更贴合的避让半径，避免被大范围留白规则全部挡掉
    function blockedProp(x, z) {
      if (inWater(x, z) || Math.abs(z - RIVER_Y) < 16) return true;
      if (nearRoad(x, z, 4)) return true;
      if (Math.hypot(x - PLAZA_C[0], z - PLAZA_C[1]) < PLAZA_R + 4) return true;
      for (var i = 0; i < houses3d.length; i++) {
        var b = houses3d[i];
        if (Math.abs(b.x - x) < 18 && Math.abs(b.z - z) < 16) return true;
      }
      return false;
    }
    TH.forEach(function (t) {
      if (blockedProp(t[1], t[2])) return;
      var h = THEME_H[t[0]];
      add(ART.themeSprite(t[0], h), t[1], t[2], h, decor, { decorKey: t[0], themeKey: t[0] });
    });

    // 飞虫（比例契约同源：SCALE.world.bug）
    bugs = [];
    for (i = 0; i < 14; i++) {
      var bx = 40 + r() * (WPX - 80), bz = 40 + r() * (HPX - 80);
      var bc = ART.canvas(10, 10), bx2 = bc.x;
      ART.px(bx2, P.ink, 1, 4, 8, 2); ART.px(bx2, P.goldLight, 3, 3, 4, 4);
      var be = mkEntry(bc.c, bx, bz, W.bug, { natureKey: 'bug', wx: bx, wz: bz, phase: r() * 6.28 });
      bugs.push(be); decor.push(be);
    }
    return list;
  }

  /* ---------------- 副本地图（三张独立顶视像素场景） ---------------- */
  var dungeonCache = {};
  function buildDungeon(id) {
    if (dungeonCache[id]) return dungeonCache[id];
    var th = DG_THEMES[id], Wd = th.half.x * 2, Hd = th.half.z * 2;
    var o = ART.canvas(Wd, Hd), x = o.x, r = ART.rand(id.charCodeAt(0) * 131 + 7);
    fillTileRect(x, th.tile, 0, 0, Wd, Hd);
    var list = [];
    // 边界矮墙
    ART.px(x, P.stoneDark, 0, 0, Wd, 4); ART.px(x, P.stoneDark, 0, Hd - 4, Wd, 4);
    ART.px(x, P.stoneDark, 0, 0, 4, Hd); ART.px(x, P.stoneDark, Wd - 4, 0, 4, Hd);
    for (var i = 0; i < 160; i++) {
      var nx = 8 + r() * (Wd - 16), nz = 8 + r() * (Hd - 16);
      if (Math.abs(nx - th.half.x) < 60 && Math.abs(nz - th.half.z) < 60) continue;
      var t = r(), sp = null, h = W.tree;
      if (th.kind === 'water' && t < .35) {
        ART.ellipse(x, P.waterLight, nx, nz, 12, 7); ART.ellipse(x, P.water, nx, nz, 10, 5);
        continue;
      }
      if (th.kind === 'bamboo') { sp = ART.sprite('bamboo', W.bamboo, i + 1); h = W.bamboo; }
      else if (th.kind === 'field') { sp = ART.sprite(t < .4 ? 'stump' : 'grassTuft', W.grassTuft * 1.4, i + 1); h = W.grassTuft * 1.4; }
      else { sp = ART.sprite(t < .5 ? 'treeRound' : 'bush', W.tree * .9, i + 1); h = W.tree * .9; }
      list.push(mkEntry(sp, (th.center.x - th.half.x) + nx, (th.center.z - th.half.z) + nz, h, { natureKey: 'dungeon' }));
    }
    list.sort(function (a, b) { return a.z - b.z; });
    return (dungeonCache[id] = { bg: o.c, list: list, x0: th.center.x - th.half.x, z0: th.center.z - th.half.z, w: Wd, h: Hd, theme: th });
  }

  /* ---------------- 构建主城 ---------------- */
  var mainBg = null, mainStatics = [];
  function rebuildMain() {
    var plan = window.__CITY_PLAN__;
    mainBg = buildMainBg(plan);
    mainStatics = buildMainStatics(plan);
    mainStatics.sort(function (a, b) { return a.z - b.z; });
  }
  rebuildMain();

  /* ---------------- 主角精灵（按方向与走路帧） ---------------- */
  var heroCache = {};
  function heroSprite(dir, frame) {
    var k = dir + ':' + frame;
    if (heroCache[k]) return heroCache[k];
    var Q = window.Q_NPC_SPRITES, c;
    if (Q && Q.get) {
      // Q 版主角：正面取角色表，背面取背面图，左右用互为镜像的正面/背面近似
      if (dir === 'left') c = Q.mirror(Q.get('heroFront'), true);
      else if (dir === 'right') c = Q.mirror(Q.get('heroBack'), true);
      else c = Q.get(dir === 'up' || dir === 'back' ? 'heroBack' : 'heroFront');
    } else c = ART.human(W.human, '#D9533F', null, dir);
    if (frame) {
      // 走路帧：脚部错开 1px
      var o = ART.canvas(c.width, c.height + 1), x = o.x;
      x.drawImage(c, 0, 1);
      ART.px(x, P.ink2, (c.width >> 1) - 3, c.height, 2, 1);
      c = o.c;
    }
    return (heroCache[k] = c);
  }

  /* ---------------- 尺寸与相机 ---------------- */
  function sizeCanvas() {
    var r = sceneEl.getBoundingClientRect();
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    cvs.width = Math.max(1, Math.round(r.width * dpr));
    cvs.height = Math.max(1, Math.round(r.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    cam.h = cam.w * (r.height / Math.max(1, r.width));
    if (cam.h > HPX) cam.h = HPX;
  }
  function clampCam() {
    var dg = dungeonActive ? DG_THEMES[dungeonActive] : null;
    var Wv = dg ? dg.half.x * 2 : WPX;
    var Hv = dg ? dg.half.z * 2 : HPX;
    cam.x = Math.max(0, Math.min(Math.max(0, Wv - cam.w), cam.x));
    cam.y = Math.max(0, Math.min(Math.max(0, Hv - cam.h), cam.y));
  }
  var compatCamera = {
    near: 0.5, far: 1400, fov: 0, isOrthographicCamera: true,
    position: { x: 0, y: 0, z: 0, set: function (a, b, c) { this.x = a; this.y = b; this.z = c; return this; } },
    updateMatrixWorld: function () {}, lookAt: function () {}
  };
  function applyCam() {
    clampCam();
    compatCamera.position.set(cam.x + cam.w / 2, 500, cam.y + cam.h / 2);
    renderWorld(); positionPins();
  }
  function fitCam() { sizeCanvas(); clampCam(); applyCam(); }
  function zoomBy(mul) {
    cam.w = Math.max(cam.minW, Math.min(cam.maxW, cam.w * mul));
    sizeCanvas(); applyCam();
  }
  function screenScale() {
    var r = sceneEl.getBoundingClientRect();
    return (r.width || 1) / cam.w;
  }
  function toScreen(wx, wz, height) {
    var s = screenScale();
    return { x: (wx - cam.x) * s, y: (wz - cam.y - (height || 0)) * s };
  }
  function projectNDC(wx, height, wz) {
    var s = screenScale(), p = toScreen(wx, wz, height);
    var r = sceneEl.getBoundingClientRect();
    return { x: (p.x / (r.width || 1)) * 2 - 1, y: 1 - (p.y / (r.height || 1)) * 2, z: 0 };
  }

  /* ---------------- 绘制 shim 节点（rpg.js 的幻兽 / BOSS / NPC / 光圈） ---------------- */
  function hexColor(c) {
    if (c && typeof c === 'object' && c.value !== undefined) c = c.value;
    if (!c && c !== 0) return null;
    if (typeof c === 'string') return c;
    return '#' + ('000000' + (c >>> 0).toString(16)).slice(-6);
  }
  function collectShim(node, out, ox, oy, oz) {
    if (!node || node.visible === false) return;
    var wx = ox + (node.position ? node.position.x : 0);
    var wy = oy + (node.position ? node.position.y : 0);
    var wz = oz + (node.position ? node.position.z : 0);
    // 店面 NPC：识别 rpg.js 的 humanH 标记，整体改用像素小人绘制
    if (node.userData && node.userData.humanH) {
      var col = null, signImg = null, ringR = 0;
      (node.children || []).forEach(function (c) {
        if (!c.geometry || !c.material) return;
        if (c.geometry.type === 'CylinderGeometry') col = hexColor(c.material.color);
        if (c.geometry.type === 'PlaneGeometry' && c.material.map) signImg = c.material.map.image;
        if (c.geometry.type === 'RingGeometry') ringR = c.geometry.args[1] || 0;
      });
      out.push({ kind: 'npc', x: wx, y: wy, z: wz, color: col || P.red,
                 sign: signImg, ringR: ringR, h: node.userData.humanH, npcId: node.userData.npcId });
      return;
    }
    if (node.geometry && node.material) out.push({ node: node, x: wx, y: wy, z: wz });
    var ch = node.children || [];
    for (var i = 0; i < ch.length; i++) collectShim(ch[i], out, wx, wy, wz);
  }
  function drawNpc(it, ctx, s) {
    var sx = (it.x - cam.x) * s, sy = (it.z - cam.y) * s;
    if (it.ringR) {
      ctx.save(); ctx.globalAlpha = .3; ctx.strokeStyle = it.color; ctx.lineWidth = Math.max(1, 1.5 * s);
      ctx.beginPath(); ctx.ellipse(sx, sy, it.ringR * .78 * s, it.ringR * .34 * s, 0, 0, 6.2832); ctx.stroke();
      ctx.restore();
    }
    var Q = window.Q_NPC_SPRITES;
    var body = (Q && Q.get && Q.get(it.npcId)) ? Q.get(it.npcId) :
      ART.human(it.h || W.human, it.color || P.red, P.ink2, 'down');
    var bw = Math.round(body.width * s), bh = Math.round(body.height * s);
    ctx.drawImage(body, Math.round(sx - bw / 2), Math.round(sy - bh), bw, bh);
    if (it.sign) {
      var ss = Math.round((SC.npc.signSize * (it.h || W.human)) * s);
      var syy = Math.round(sy - (SC.npc.signY * (it.h || W.human)) * s - ss / 2);
      ctx.drawImage(it.sign, Math.round(sx - ss / 2), syy, ss, ss);
    }
  }
  function drawShim(item, x, s) {
    var n = item.node, g = n.geometry, m = n.material;
    var col = hexColor(m.color) || P.ink, alpha = m.transparent ? (m.opacity !== undefined ? m.opacity : 1) : 1;
    x.save(); x.globalAlpha = alpha;
    if (g.type === 'RingGeometry') {
      var ro = (g.args[1] || 8) * s, ri = (g.args[0] || 6) * s;
      x.strokeStyle = col; x.lineWidth = Math.max(1, (ro - ri));
      x.beginPath(); x.ellipse(item.x * s - cam.x * s, item.z * s - cam.y * s, ro, ro * .46, 0, 0, 6.2832); x.stroke();
    } else if (g.type === 'PlaneGeometry' && m.map && m.map.image) {
      var w = (g.args[0] || 16) * s, h = (g.args[1] || 16) * s;
      x.drawImage(m.map.image, Math.round(item.x * s - cam.x * s - w / 2), Math.round(item.z * s - cam.y * s - item.y * s - h / 2), Math.round(w), Math.round(h));
    } else if (g.type === 'CylinderGeometry') {
      var cw = (g.args[1] || 5) * 2 * s, chh = (g.args[2] || 8) * s;
      var sx = item.x * s - cam.x * s, sy = item.z * s - cam.y * s - item.y * s;
      ART.px(x, P.ink, sx - cw / 2 - 1, sy - chh, cw + 2, chh);
      ART.px(x, col, sx - cw / 2, sy - chh, cw, chh);
    } else if (g.type === 'SphereGeometry') {
      var sr = (g.args[0] || 3) * s;
      var sx = item.x * s - cam.x * s, sy = item.z * s - cam.y * s - item.y * s;
      ART.ellipse(x, P.ink, sx, sy, sr + 1, sr + 1); ART.ellipse(x, col, sx, sy, sr, sr);
    } else if (g.type === 'ConeGeometry') {
      var cr = (g.args[0] || 6) * s, ch = (g.args[1] || 5) * s;
      var sx = item.x * s - cam.x * s, sy = item.z * s - cam.y * s - item.y * s;
      x.fillStyle = P.ink; x.beginPath(); x.moveTo(sx - cr - 1, sy); x.lineTo(sx, sy - ch - 1); x.lineTo(sx + cr + 1, sy); x.fill();
      x.fillStyle = col; x.beginPath(); x.moveTo(sx - cr, sy); x.lineTo(sx, sy - ch); x.lineTo(sx + cr, sy); x.fill();
    }
    x.restore();
  }

  /* ---------------- 水面流动 / 接触阴影 / 夜间灯火 ---------------- */
  function drawWaterMotion(s) {
    var i, wx, wy, sx, sy, span;
    ctx.save(); ctx.globalAlpha = .55;
    for (i = 0; i < 22; i++) {
      wx = (i * 97 + time * 18) % WPX;
      span = Math.max(4, riverBot(wx) - riverTop(wx) - 8);
      wy = riverTop(wx) + 4 + ((i * 23) % span);
      sx = Math.round((wx - cam.x) * s); sy = Math.round((wy - cam.y) * s);
      ART.px(ctx, P.waterLight, sx, sy, Math.max(3, Math.round((5 + (i % 4) * 2) * s)), Math.max(1, Math.round(s)));
      if (i % 3 === 0) ART.px(ctx, P.glow, sx + Math.round(2 * s), sy - Math.round(s), Math.max(1, Math.round(s)), Math.max(1, Math.round(s)));
    }
    for (i = 0; i < 6; i++) {
      var a = i * 1.047 + time * .25;
      wx = POND.x + Math.cos(a) * POND.rx * .55;
      wy = POND.z + Math.sin(a) * POND.ry * .55;
      sx = Math.round((wx - cam.x) * s); sy = Math.round((wy - cam.y) * s);
      ART.px(ctx, P.waterLight, sx, sy, Math.max(3, Math.round(5 * s)), Math.max(1, Math.round(s)));
    }
    ctx.restore();
  }
  // 统一左上 45° 主光：所有实体共用同一方向的硬边接触影，消除「贴纸浮空感」
  function contactShadow(cx, cy, w, s, strength) {
    var rx = Math.max(2, w * .34) * s, ry = Math.max(1.2, Math.min(5, w * .08)) * s;
    ctx.save(); ctx.globalAlpha = strength === undefined ? .22 : strength;
    ctx.fillStyle = P.ink;
    ctx.beginPath(); ctx.ellipse(cx + rx * .32, cy + ry * .28, rx, ry, 0, 0, 6.2832); ctx.fill();
    ctx.restore();
  }
  function drawNightLights(s) {
    var lights = houses3d.concat(decor.filter(function (e) {
      var dk = e.userData.decorKey;
      return dk === 'stall' || dk === 'gate' || dk === 'lanternPost';
    }));
    for (var i = 0; i < lights.length; i++) {
      var e = lights[i], h = e.userData.worldH || 0;
      if (h < 4) continue;
      var lyPos = e.userData.decorKey === 'lanternPost' ? h * .82 : h * .5;
      var lx = Math.round((e.x - cam.x) * s), ly = Math.round((e.z - lyPos - cam.y) * s);
      if (lx < -20 || lx > ctx.canvas.width + 20 || ly < -20 || ly > ctx.canvas.height + 20) continue;
      ctx.save(); ctx.globalAlpha = .16 * wxNow.night; ctx.fillStyle = P.glow;
      ctx.beginPath(); ctx.ellipse(lx, ly, 11 * s, 9 * s, 0, 0, 6.2832); ctx.fill(); ctx.restore();
      ART.px(ctx, P.redDark, lx - Math.round(2 * s), ly - Math.round(3 * s), Math.max(2, Math.round(4 * s)), Math.max(3, Math.round(5 * s)));
      ART.px(ctx, P.glow, lx - Math.round(s), ly - Math.round(2 * s), Math.max(1, Math.round(2 * s)), Math.max(2, Math.round(3 * s)));
    }
    // 入夜萤火虫
    ctx.save();
    for (i = 0; i < 22; i++) {
      var fx = 40 + ((i * 173 + Math.sin(time * .5 + i) * 26) % (WPX - 80));
      var fz = 40 + ((i * 251 + Math.cos(time * .4 + i * 1.7) * 22) % (HPX - 80));
      var sx = Math.round((fx - cam.x) * s), sy = Math.round((fz - cam.y) * s);
      ctx.globalAlpha = (.35 + .55 * Math.abs(Math.sin(time * 1.8 + i))) * wxNow.night;
      ART.px(ctx, P.glow, sx, sy, Math.max(1, Math.round(2 * s)), Math.max(1, Math.round(2 * s)));
    }
    ctx.restore();
  }

  /* ---------------- 主绘制 ---------------- */
  function renderWorld() {
    var r = sceneEl.getBoundingClientRect();
    var vw = r.width || 1, vh = r.height || 1, s = screenScale();
    ctx.clearRect(0, 0, vw, vh);
    ctx.imageSmoothingEnabled = false;
    var dg = dungeonActive ? buildDungeon(dungeonActive) : null;
    var list = [], items = [];

    if (dg) {
      ctx.drawImage(dg.bg, Math.round(-cam.x * s), Math.round(-cam.y * s), Math.round(dg.w * s), Math.round(dg.h * s));
      list = dg.list;
    } else if (mainBg) {
      ctx.drawImage(mainBg, Math.round(-cam.x * s), Math.round(-cam.y * s), Math.round(WPX * s), Math.round(HPX * s));
      drawWaterMotion(s);
      list = mainStatics;
    }
    // 采集点光环
    if (!dg) {
      Object.keys(PIN_POS).forEach(function (id) {
        var p = PIN_POS[id];
        ctx.save(); ctx.globalAlpha = .55;
        ctx.strokeStyle = P.glow; ctx.lineWidth = Math.max(1, 2 * s);
        ctx.beginPath(); ctx.ellipse((p.x - cam.x) * s, (p.z - cam.y) * s, 22 * s, 10 * s, 0, 0, 6.2832); ctx.stroke();
        ctx.restore();
      });
    }
    // 玩家与 shim 动态节点
    var pSprite = heroSprite(player.dir, player.walking && ((time * 6) | 0) % 2);
    items.push({ kind: 'hero', z: player.z, canvas: pSprite, x: player.x, h: W.human });
    collectShim(fakeScene, items, 0, 0, 0);
    for (var i = 0; i < extraNodes.length; i++) collectShim(extraNodes[i], items, 0, 0, 0);
    // 飞虫（漂浮）
    bugs.forEach(function (b) {
      var bx = b.userData.wx + Math.sin(time * 1.4 + b.userData.phase) * 14;
      var bz = b.userData.wz + Math.cos(time * 1.1 + b.userData.phase) * 10;
      items.push({ kind: 'bug', z: bz, canvas: b.canvas, x: bx, h: W.bug });
    });
    // Y 排序：静态自然物、建筑、玩家、动态实体同队列，保证正确遮挡
    var all = [], n;
    for (i = 0; i < list.length; i++) {
      n = list[i];
      if (n.x < cam.x - 80 || n.x > cam.x + cam.w + 80 || n.z < cam.y - 90 || n.z > cam.y + cam.h + 90) continue;
      all.push({ z: n.z, kind: 'entry', ref: n });
    }
    for (i = 0; i < items.length; i++) all.push(items[i]);
    all.sort(function (a, b) { return a.z - b.z; });

    for (i = 0; i < all.length; i++) {
      var it = all[i];
      if (it.kind === 'entry') {
        var e = it.ref, c = e.canvas;
        if (e.userData.worldH > 1 && e.userData.decorKey !== 'portal')
          contactShadow((e.x - cam.x) * s, (e.z - cam.y) * s, c.width, s);
        var dx = Math.round((e.x - cam.x) * s - c.width * s / 2);
        var dy = Math.round((e.z - cam.y) * s - c.height * s);
        ctx.drawImage(c, dx, dy, Math.round(c.width * s), Math.round(c.height * s));
      } else if (it.kind === 'npc') {
        contactShadow((it.x - cam.x) * s, (it.z - cam.y) * s, (it.h || 12) * .9, s, .18);
        drawNpc(it, ctx, s);
      } else if (it.canvas) {
        if (it.kind !== 'bug') contactShadow((it.x - cam.x) * s, (it.z - cam.y) * s, (it.h || 12) * .8, s, .2);
        var hw = Math.round(it.canvas.width * s), hh = Math.round(it.canvas.height * s);
        ctx.drawImage(it.canvas, Math.round((it.x - cam.x) * s - hw / 2), Math.round((it.z - cam.y) * s - hh), hw, hh);
      } else if (it.node) {
        drawShim(it, ctx, s);
      }
    }
    // 夜色与雨（灯火在夜色之上绘制，夜晚从「调暗」变成「入夜」）
    if (wxNow.night > 0) {
      ctx.fillStyle = 'rgba(24,34,60,' + (0.42 * wxNow.night) + ')';
      ctx.fillRect(0, 0, vw, vh);
      drawNightLights(s);
    }
    if (wxNow.rain > 0) {
      ctx.strokeStyle = 'rgba(180,220,255,' + (0.45 * wxNow.rain) + ')';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (i = 0; i < 60; i++) {
        var rx = (i * 73 + time * 260) % vw, ry = (i * 131 + time * 380) % vh;
        ctx.moveTo(rx, ry); ctx.lineTo(rx - 3, ry + 11);
      }
      ctx.stroke();
    }
  }

  /* ---------------- 采集点屏幕定位（与 index.multifile.html 的 #spotHotspots 对齐） ---------------- */
  function positionPins() {
    var r = sceneEl.getBoundingClientRect();
    Object.keys(PIN_POS).forEach(function (id) {
      var p = PIN_POS[id], sc = toScreen(p.x, p.z, 14);
      var inside = sc.x > 30 && sc.x < r.width - 30 && sc.y > 26 && sc.y < r.height - 16;
      var pe = pinEls[id], ee = edgeEls[id];
      if (pe) { pe.style.display = (inside && !dungeonActive) ? 'flex' : 'none'; pe.style.left = sc.x + 'px'; pe.style.top = sc.y + 'px'; }
      if (ee) {
        ee.style.display = (!inside && !dungeonActive) ? 'flex' : 'none';
        var ex = Math.max(34, Math.min(r.width - 34, sc.x));
        var ey = Math.max(34, Math.min(r.height - 34, sc.y));
        ee.style.left = ex + 'px'; ee.style.top = ey + 'px';
        var arw = ee.querySelector('.arw'), dst = ee.querySelector('.dst');
        if (arw) arw.style.transform = 'rotate(' + Math.round(Math.atan2(sc.y - ey, sc.x - ex) * 180 / Math.PI) + 'deg)';
        if (dst) dst.textContent = Math.round(Math.hypot(player.x - p.x, player.z - p.z)) + '米';
      }
    });
    var layer = document.getElementById('spotHotspots');
    if (!layer) return;
    var kids = layer.children, i;
    for (i = 0; i < kids.length; i++) {
      (function (el) {
        var id = el.getAttribute('data-s'), p = PIN_POS[id];
        if (!p || dungeonActive) { el.style.display = 'none'; return; }
        var sc = toScreen(p.x, p.z, 14);
        var inside = sc.x > 30 && sc.x < r.width - 30 && sc.y > 26 && sc.y < r.height - 16;
        if (el.classList.contains('edgePin')) {
          el.style.display = inside ? 'none' : 'flex';
          if (!inside) {
            var cx = Math.max(34, Math.min(r.width - 34, sc.x));
            var cy = Math.max(34, Math.min(r.height - 34, sc.y));
            el.setAttribute('transform', 'translate(' + Math.round(cx) + ',' + Math.round(cy) + ')');
          }
        } else {
          el.style.display = inside ? 'flex' : 'none';
          el.setAttribute('transform', 'translate(' + Math.round(sc.x) + ',' + Math.round(sc.y) + ')');
        }
      })(kids[i]);
    }
  }

  /* ---------------- 输入：点击移动 / 拖拽 / 缩放 ---------------- */
  function worldAt(clientX, clientY) {
    var r = sceneEl.getBoundingClientRect(), s = screenScale();
    return { x: cam.x + (clientX - r.left) / s, z: cam.y + (clientY - r.top) / s };
  }
  function suppressClick() { return !!(window.__game && window.__game.input && window.__game.input.isClickSuppressed()); }
  sceneEl.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    var p = worldAt(e.clientX, e.clientY);
    drag = { sx: e.clientX, sy: e.clientY, camX: cam.x, camY: cam.y, moved: 0, id: e.pointerId };
  });
  sceneEl.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
    if (drag.moved > 8) {
      var s = screenScale();
      cam.x = drag.camX - dx / s; cam.y = drag.camY - dy / s;
      clampCam(); renderWorld(); positionPins();
    }
  });
  sceneEl.addEventListener('pointerup', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var wasDrag = drag.moved > 8;
    drag = null;
    if (wasDrag) {
      if (window.__game && window.__game.input) window.__game.input.suppressClick(220);
      return;
    }
    if (suppressClick()) return;
    var p = worldAt(e.clientX, e.clientY);
    moveTarget = { x: p.x, z: p.z };
    stick.active = false; stick.x = stick.y = 0;
  });
  sceneEl.addEventListener('pointercancel', function () { drag = null; });
  sceneEl.addEventListener('wheel', function (e) { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.12 : .89); }, { passive: false });

  /* ---------------- 主循环 ---------------- */
  function loop(ts) {
    var dt = Math.min(.05, ((ts || 0) - lastTs) / 1000 || .016);
    lastTs = ts || 0; time += dt;
    // 天气读数
    if (window.__game && window.__game.weather) {
      var w = window.__game.weather();
      wxNow.rain = w.rain || 0; wxNow.fog = w.fog || 0; wxNow.night = w.night || 0;
    }
    var speed = SC.move.stickSpeed * dt;
    if (stick.active) {
      var vx = stick.x, vy = stick.y;   // 保留摇杆幅度：轻推慢、满推快
      player.x += vx * speed; player.z -= vy * speed;
      player.walking = true;
      player.dir = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 'right' : 'left') : (vy > 0 ? 'up' : 'down');
      moveTarget = null;
    } else if (moveTarget) {
      var dx = moveTarget.x - player.x, dz = moveTarget.z - player.z;
      var dist = Math.hypot(dx, dz);
      if (dist < 2) { player.x = moveTarget.x; player.z = moveTarget.z; moveTarget = null; player.walking = false; }
      else {
        var step = Math.min(dist, speed * 1.15);
        player.x += dx / dist * step; player.z += dz / dist * step;
        player.walking = true;
        player.dir = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'right' : 'left') : (dz > 0 ? 'down' : 'up');
      }
    } else player.walking = false;
    player.x = Math.max(2, Math.min(WPX - 2, player.x));
    player.z = Math.max(2, Math.min(HPX - 2, player.z));
    // 镜头仅在玩家实际移动时跟随；拖拽平移后保持视角，不再被拉回玩家
    if (moveTarget || stick.active) {
      var f = 1 - Math.pow(.001, dt);
      var tx = player.x - cam.w / 2, ty = player.z - cam.h / 2;
      cam.x += (tx - cam.x) * f * .5; cam.y += (ty - cam.y) * f * .5;
    }
    clampCam();
    renderWorld(); positionPins();
    if (typeof updateNPCPositions === 'function') updateNPCPositions();
    requestAnimationFrame(loop);
  }

  /* ---------------- 副本切换 ---------------- */
  function enterDungeonScene(id) {
    if (!DG_THEMES[id]) return;
    dungeonActive = id;
    var th = DG_THEMES[id];
    fakeScene.background.value = id === 'shui' ? 0x8FD6E8 : id === 'shan' ? 0xB0CDA2 : 0xE8DCAA;
    buildDungeon(id);
    sceneEl.classList.add('in-dungeon');
    cam.w = 300; sizeCanvas();
    cam.x = th.center.x - cam.w / 2; cam.y = th.center.z - cam.h / 2;
    clampCam(); applyCam();
    return th.center;
  }
  function exitDungeonScene() {
    dungeonActive = null;
    sceneEl.classList.remove('in-dungeon');
    fakeScene.background.value = 0xE8A81C;
    cam.w = 340; sizeCanvas();
    cam.x = player.x - cam.w / 2; cam.y = player.z - cam.h / 2;
    clampCam(); applyCam();
  }

  /* ---------------- 对外桥（与 scene3d.js 等价） ---------------- */
  var api = {
    engine: 'scene2d-pixel',
    addEntity: function (g) { if (!g) return; fakeScene.add(g); if (extraNodes.indexOf(g) < 0) extraNodes.push(g); },
    removeEntity: function (g) { if (!g) return; fakeScene.remove(g); var i = extraNodes.indexOf(g); if (i >= 0) extraNodes.splice(i, 1); },
    projectToScreen: projectNDC,
    faceCamera: function () { /* 正交顶视无需朝向相机 */ },
    scene: fakeScene,
    camera: compatCamera,
    renderer: { domElement: cvs },
    hero: { get position() { return { x: player.x, y: 0, z: player.z }; } },
    style: { sky: '#E8A81C' },
    billboards: billboards, bugs: bugs, decor: decor, houses3d: houses3d,
    cityZones: CITY_ZONES,
    cityPlan: { scale: PLAN_S, px: PX, pz: PZ, plaza: PLAZA_C, plazaR: PLAZA_R,
                wall: { l: WALL_L, r: WALL_R, t: WALL_T, b: WALL_B }, gateHalf: GATE_HALF },
    get pitch() { return 90; },
    scaleContract: function () {
      return {
        unit: T, pitchDeg: 90, fov: 0, spriteCos: 1, tilePx: SC.tile.px, tileWorld: SC.tile.world,
        hero: { worldH: W.human, planeH: W.human },
        world: W, variance: VAR, plinth: 0, npc: SC.npc, engine: 'scene2d-pixel',
        houses: houses3d.map(function (g) { return { h: g.userData.worldH, zone: g.userData.cityZone }; }),
        billboards: billboards.map(function (b) { return { key: b.userData.natureKey || '', worldH: b.userData.worldH, planeH: b.userData.planeH }; }),
        bugs: bugs.map(function (b) { return { worldH: b.userData.worldH, planeH: b.userData.planeH }; })
      };
    },
    getPlayer: function () { return { x: player.x, z: player.z, dir: player.dir, walking: !!moveTarget || stick.active }; },
    moveTo: function (x, z) { moveTarget = { x: x, z: z }; },
    setPlayerPos: function (x, z) { player.x = x; player.z = z; moveTarget = null; stick.active = false; stick.x = stick.y = 0; },
    setStick: function (x, y) {
      stick.x = Math.max(-1, Math.min(1, x || 0)); stick.y = Math.max(-1, Math.min(1, y || 0));
      stick.active = Math.hypot(stick.x, stick.y) > .12;
      if (!stick.active) stick.x = stick.y = 0; else moveTarget = null;
    },
    stopStick: function () { stick.x = stick.y = 0; stick.active = false; },
    dirKeys: ['up', 'right', 'down', 'left'],
    dirFrames: {
      back: { image: heroSprite('up', 0) }, front: { image: heroSprite('down', 0) },
      left: { image: heroSprite('left', 0) }, right: { image: heroSprite('right', 0) },
      up: { image: heroSprite('up', 0) }, down: { image: heroSprite('down', 0) }
    },
    // 顶视正交固定横平竖直：旋转能力保留空实现，避免调用方报错
    rotateBy: function () {}, setAzimuth: function () {}, getAzimuth: function () { return 0; },
    beginDrag: function () {}, dragTo: function () { return false; }, endDrag: function () {},
    enterDungeonScene: enterDungeonScene, exitDungeonScene: exitDungeonScene,
    getDungeonScene: function () { return dungeonActive; },
    getDungeonCenter: function (id) { var th = DG_THEMES[id]; return th ? { x: th.center.x, z: th.center.z } : null; },
    snapCamTo: function (x, z) { cam.x = x - cam.w / 2; cam.y = z - cam.h / 2; clampCam(); applyCam(); },
    zoomBy: zoomBy, fitCam: fitCam, applyCam: applyCam, clampCam: clampCam,
    screenToWorld: function (cx, cy) { var r = sceneEl.getBoundingClientRect(), s = screenScale(); return { x: cam.x + (cx - r.left) / s, z: cam.y + (cy - r.top) / s }; },
    worldToScreen: function (wx, wz) { var p = toScreen(wx, wz, 0), r = sceneEl.getBoundingClientRect(); return { x: p.x + r.left, y: p.y + r.top }; },
    rebuild: function () { rebuildMain(); applyCam(); }
  };
  // 覆盖宿主内嵌的旧 SVG 镜头函数，保证全局入口统一走 2D 像素引擎
  window.applyCam = applyCam;
  window.fitCam = fitCam;
  window.clampCam = clampCam;
  window.zoomBy = zoomBy;
  window.panTo = function (wx, wy) { cam.x = wx - cam.w / 2; cam.y = wy - cam.h / 2; applyCam(); };
  window.__scene3d = api;
  window.__scene2 = { cam: cam, WPX: WPX, HPX: HPX, is3D: false, render: renderWorld, iso: null };
  if (window.__game) {
    var gs = {
      engine: 'scene2d-pixel',
      actor: { getPlayer: api.getPlayer, moveTo: api.moveTo, setPlayerPos: api.setPlayerPos, setStick: api.setStick, stopStick: api.stopStick },
      view: { rotateBy: api.rotateBy, setAzimuth: api.setAzimuth, getAzimuth: api.getAzimuth,
              snapCamTo: api.snapCamTo, beginDrag: api.beginDrag, dragTo: api.dragTo, endDrag: api.endDrag,
              worldSize: { w: WPX, h: HPX }, zoomBy: zoomBy },
      dungeon: { enter: enterDungeonScene, exit: exitDungeonScene, get: api.getDungeonScene, center: api.getDungeonCenter },
      entity: { add: api.addEntity, remove: api.removeEntity, project: api.projectToScreen, face: api.faceCamera }
    };
    ['getPlayer', 'moveTo', 'setPlayerPos', 'setStick', 'stopStick',
     'enterDungeonScene', 'exitDungeonScene', 'getDungeonScene', 'getDungeonCenter',
     'snapCamTo', 'beginDrag', 'dragTo', 'endDrag',
     'addEntity', 'removeEntity', 'projectToScreen', 'faceCamera'].forEach(function (k) { gs[k] = api[k]; });
    window.__game.scene = gs;
  }

  /* ---------------- 启动 ---------------- */
  function boot() {
    sizeCanvas();
    cam.x = player.x - cam.w / 2; cam.y = player.z - cam.h / 2;
    fitCam();
    window.addEventListener('resize', fitCam);
    requestAnimationFrame(loop);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
