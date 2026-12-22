/* =====================================================================
   scene3d.js — 2.5D 场景引擎（3D 地面 + Billboard 建筑 + 2D 虫子）
   ---------------------------------------------------------------------
   设计原则（来自 PokeBonk 实机分析）：
   1) 3D 地面负责纵深，Billboard 面片建筑负责美术，2D 精灵负责角色/虫。
   2) 第三人称：玩家角色为镜头焦点，镜头锁定在其背后 30° 俯角，只允许水平旋转 + 缩放。
   3) 风格=一组参数（STYLE），换风格只改数字，不重做素材。
   4) 完全兼容 index.html 的窗口接口：applyCam/fitCam/panTo/clampCam/
      buildAll/renderHotspots/__scene2，玩法代码零改动。
   ===================================================================== */
(function () {
  'use strict';
  var sceneEl = document.getElementById('scene');
  if (!sceneEl || typeof THREE === 'undefined') return;

  /* ---------- 风格参数（对齐 STYLE_SAMPLES 的 ② 治愈田园） ---------- */
  var STYLE = {
    sky: 0xd8eef2, fog: 0xd8eef2,
    hemiSky: 0xf0fbfd, hemiGnd: 0x9db885, hemi: 0.62,
    sun: 0xfff4e2, sunI: 0.8, fill: 0.28, sunPos: [14, 30, 16],
    grass: 0x9fc884, grass2: 0x92bd79, grass3: 0xb0d397, path: 0xead9b6,
    wall: ['#faf0dc', '#f7e2c8', '#f0ebd8'], timber: '#a07a52', timber2: '#b18d63',
    roof: ['#c9805e', '#d99a6a', '#b8825e'], stone: '#c4bbab',
    leaves: [0x82b56e, 0x96c886, 0x6fa25d], trunk: 0x8d7054,
    flower: ['#ef9a9a', '#f5d685', '#c8a8d8'], water: 0x8ccfdc,
    nightSky: 0x121a30, nightFog: 0x1a2440
  };

  /* ---------- 吉卜力样板模式（?ghibli=1）----------
     仅切换配色 + 素材，玩法/坐标/接口完全不变；默认版零影响。
     风格核心在配色：水彩蓝天空、暖绿草地、柔和阳光。 */
  var GHIBLI = new URLSearchParams(location.search).get('ghibli') !== '0';
  if (GHIBLI) {
    Object.assign(STYLE, {
      sky: 0xcfe4e0, fog: 0xd6e6dc,
      hemiSky: 0xfdf6e6, hemiGnd: 0xa8bd8e, hemi: 0.65,
      sun: 0xfff0d0, sunI: 0.8, fill: 0.28,
      grass: 0xa9c98a, grass2: 0x9cc07e, grass3: 0xbcd69c, path: 0xe8d8b4,
      water: 0x8fc9c9,
      nightSky: 0x1a2440, nightFog: 0x243150
    });
  }
  var GHIBLI_TEXTURES = {};

  /* ---------- 世界尺寸：唯一真源 SCALE.js ----------
     T = SCALE.UNIT = 16：1 人高 = 1 格 = 16 世界单位。
     所有实体高度取自 SCALE.world，面片统一经 SCALE.spriteHeight() 换算，
     素材统一经 cropAlpha() 按可见主体归一化，禁止任何写死尺寸或兜底数字。 */
  var SC = window.SCALE;
  if (!SC || !SC.spriteHeight) throw new Error('[scene3d] assets/SCALE.js 未加载');
  var T = SC.UNIT, MW = 88, MH = 60, WPX = MW * T, HPX = MH * T;
  var W = SC.world, VAR = SC.variance, PLINTH = SC.plinth;
  var MOVE = SC.move;
  var PITCH = SC.camera.pitchDeg * Math.PI / 180;
  var spriteH = SC.spriteHeight;
  // 裁掉 PNG 透明留白，返回可见主体画布与真实宽高比；脚底/主体直接贴地，杜绝留白导致的比例漂移
  function cropAlpha(img, thr) {
    var c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    var x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0);
    var d = x.getImageData(0, 0, c.width, c.height).data;
    var t = thr == null ? 16 : thr;
    var minX = c.width, minY = c.height, maxX = -1, maxY = -1;
    for (var y = 0; y < c.height; y++) {
      for (var xx = 0; xx < c.width; xx++) {
        if (d[(y * c.width + xx) * 4 + 3] > t) {
          if (xx < minX) minX = xx;
          if (xx > maxX) maxX = xx;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX) return { image: c, aspect: c.width / c.height };
    var cw = maxX - minX + 1, ch = maxY - minY + 1;
    var out = document.createElement('canvas'); out.width = cw; out.height = ch;
    out.getContext('2d').drawImage(c, minX, minY, cw, ch, 0, 0, cw, ch);
    return { image: out, aspect: cw / ch };
  }
  WORLD.w = WPX; WORLD.h = HPX;
  cam.w = 340; cam.minW = 220; cam.maxW = 900;

  /* ---------- 画布插入 ---------- */
  var svgEl = document.getElementById('isoScene');
  if (svgEl) svgEl.style.display = 'none';
  var oldCanvas = document.getElementById('mapCanvas');
  if (oldCanvas) oldCanvas.style.display = 'none';

  var renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  var cvs = renderer.domElement;
  cvs.id = 'mapCanvas3d';
  cvs.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:2;display:block;touch-action:none;image-rendering:pixelated';
  var anchor = document.getElementById('nightMask');
  sceneEl.insertBefore(cvs, anchor || null);

  /* ---------- 采集点热点样式 ----------
     这些样式原本由 scene2.js 动态注入；3D 模式下 scene2.js 不加载，
     必须在这里补齐，否则 .pin 退化为 static 普通 div，被 canvas 盖住且无法点击。 */
  var pinStyle = document.createElement('style');
  pinStyle.id = 'scene3d-pin-style';
  pinStyle.textContent = [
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
    /* 屏幕外采集点：贴在屏幕边缘的方向指示（箭头指向 + 距离） */
    '.edgePin{position:absolute;transform:translate(-50%,-50%);pointer-events:auto;cursor:pointer;',
    '  display:flex;align-items:center;gap:5px;user-select:none;z-index:8;',
    '  padding:3px 9px 3px 7px;border-radius:15px;background:rgba(255,255,255,.92);',
    '  box-shadow:0 2px 9px rgba(20,40,25,.3);-webkit-tap-highlight-color:transparent}',
    '.edgePin .arw{font-size:13px;line-height:1;color:#e07b39;display:block;',
    '  transition:transform .14s linear}',
    '.edgePin .ic{font-size:15px;line-height:1}',
    '.edgePin .nm{font-size:10px;font-weight:800;color:#26361f;white-space:nowrap}',
    '.edgePin .dst{font-size:9px;font-weight:700;color:#7d8c72;white-space:nowrap}',
    '.edgePin.locked{opacity:.7}',
    '.scene.isNight .edgePin{background:rgba(38,52,42,.92)}',
    '.scene.isNight .edgePin .nm{color:#e8f2e2}',
    '.scene.isNight .edgePin .dst{color:#9db19a}',
    /* 副本内隐藏主世界的采集点与 NPC，避免独立地图被主场景元素污染 */
    '.scene.in-dungeon #hotLayer{display:none}',
    '.scene.in-dungeon .areaNav{display:none}',
    '.scene.in-dungeon .npcLayer,.scene.in-dungeon [data-npc]{display:none}'
  ].join('');
  document.head.appendChild(pinStyle);

  var scene = new THREE.Scene();
  scene.background = new THREE.Color(STYLE.sky);
  scene.fog = new THREE.Fog(STYLE.fog, 420, 1050);
  // 主世界层：把主地图的地面/建筑/装饰统一挂到这里。
  // 进副本时整层隐藏，露出下面独立搭建的副本地图，做到"不复用主场景"。
  var mainWorld = new THREE.Group();
  scene.add(mainWorld);
  // 副本地图层：三张独立地图各自一个 Group，按需显隐。
  var dungeonWorld = new THREE.Group();
  dungeonWorld.visible = false;
  scene.add(dungeonWorld);
  var dungeonMaps = {};      // id -> {group, theme}
  var dungeonActive = null; // 当前副本 id，null=主世界
  var dungeonTheme = null;  // 副本天空/雾配色，供 applySkyTone 覆盖
  var camera = new THREE.PerspectiveCamera(SC.camera.fov, 1, 0.5, 1400);

  /* ---------- 灯光 ---------- */
  var hemi = new THREE.HemisphereLight(STYLE.hemiSky, STYLE.hemiGnd, STYLE.hemi);
  scene.add(hemi);
  var sun = new THREE.DirectionalLight(STYLE.sun, STYLE.sunI);
  sun.position.set(STYLE.sunPos[0], STYLE.sunPos[1], STYLE.sunPos[2]);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -80; sun.shadow.camera.right = 80;
  sun.shadow.camera.top = 60; sun.shadow.camera.bottom = -60;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 200;
  sun.shadow.bias = -0.0008;
  scene.add(sun);
  var fill = new THREE.DirectionalLight(0xbcd8ff, STYLE.fill);
  fill.position.set(-30, 20, -40); scene.add(fill);

  /* ---------- 场景内天气：3D 雨丝 / 星空 / 雾 ----------
     旧版天气是 index.html 的 DOM 层（rainFx/fogFx/stars），盖在画布上很"贴纸"。
     这里用真正的 3D 粒子跟随相机焦点：雨在镜头前的一片体积里下落，星在高空穹顶，
     雾走 scene.fog 的距离/颜色。DOM 层由 updateWeatherVisual 隐藏，避免重复叠加。 */
  function dotTexture(draw, size) {
    var c = document.createElement('canvas'); c.width = c.height = size || 64;
    var g = c.getContext('2d'); draw(g, c.width);
    var tex = new THREE.CanvasTexture(c); tex.needsUpdate = true; return tex;
  }
  // 雨滴纹理：竖向拉长的亮线
  var rainTex = dotTexture(function (g, s) {
    var grd = g.createLinearGradient(0, 0, 0, s);
    grd.addColorStop(0, 'rgba(210,235,255,0)');
    grd.addColorStop(.5, 'rgba(210,235,255,.95)');
    grd.addColorStop(1, 'rgba(210,235,255,0)');
    g.fillStyle = grd; g.fillRect(s * .42, 0, s * .16, s);
  });
  var RAIN_N = 320, RAIN_R = 260, RAIN_H = 220;
  var rainPos = new Float32Array(RAIN_N * 3), rainSpd = new Float32Array(RAIN_N);
  for (var ri = 0; ri < RAIN_N; ri++) {
    rainPos[ri * 3] = (Math.random() - .5) * RAIN_R * 2;
    rainPos[ri * 3 + 1] = Math.random() * RAIN_H;
    rainPos[ri * 3 + 2] = (Math.random() - .5) * RAIN_R * 2;
    rainSpd[ri] = 150 + Math.random() * 110;
  }
  var rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  var rainMat = new THREE.PointsMaterial({ color: 0xdcefff, size: 11, map: rainTex,
    transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: true,
    blending: THREE.AdditiveBlending });
  var rainPts = new THREE.Points(rainGeo, rainMat);
  rainPts.visible = false; rainPts.frustumCulled = false; scene.add(rainPts);
  // 星空：挂在相机上、位于视线前方偏上的一层点。
  // 相机俯视 30°，高空世界穹顶的星会落在画面外，所以做成相机子对象，
  // 放在相机局部 z=-600 前方的一块"天空板"上，转镜头时始终在天空区域。
  var STAR_N = 180, starPos = new Float32Array(STAR_N * 3);
  for (var si = 0; si < STAR_N; si++) {
    starPos[si * 3] = (Math.random() - .5) * 900;      // 相机局部 X（左右展开）
    starPos[si * 3 + 1] = 90 + Math.random() * 260;    // 相机局部 Y（视线偏上）
    starPos[si * 3 + 2] = -620 - Math.random() * 80;   // 相机局部 Z（前方）
  }
  var starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  var starTex = dotTexture(function (g, s) {
    var grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(.35, 'rgba(255,250,225,.8)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, s, s);
  });
  var starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 5.5, map: starTex,
    transparent: true, opacity: 0, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending });
  var stars3d = new THREE.Points(starGeo, starMat);
  stars3d.visible = false; stars3d.frustumCulled = false; stars3d.renderOrder = 8;
  camera.add(stars3d); scene.add(camera); // 挂到相机：始终在视野天空区

  /* 吉卜力天空面片：挂相机、位于星空之后，白天晴天显示水彩云层。
     不碰 scene.background 的颜色逻辑，昼夜/雨雾由现有逻辑盖住即可。 */
  var ghibliSky = null;
  if (GHIBLI) {
    var gsky = new THREE.Mesh(
      new THREE.PlaneGeometry(2600, 1500),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1,
        depthWrite: false, depthTest: true, fog: false })
    );
    gsky.position.set(0, 120, -900);   // 下沉：让云图底部暖色带落到地平线以下，避免接缝
    gsky.visible = false;
    gsky.frustumCulled = false;
    camera.add(gsky);
    ghibliSky = gsky;
  }
  // 天气当前状态（平滑过渡用）
  var wxNow = { rain: 0, fog: 0, star: 0 };

  function lam(c, o) { return new THREE.MeshLambertMaterial(Object.assign({ color: c, flatShading: true }, o || {})); }
  var M = {
    grass: lam(STYLE.grass), grass2: lam(STYLE.grass2), grass3: lam(STYLE.grass3),
    path: lam(STYLE.path), stone: lam(STYLE.stone),
    trunk: lam(STYLE.trunk), l0: lam(STYLE.leaves[0]), l1: lam(STYLE.leaves[1]), l2: lam(STYLE.leaves[2]),
    water: lam(STYLE.water, { transparent: true, opacity: 0.9 }),
    f0: lam(STYLE.flower[0]), f1: lam(STYLE.flower[1]), f2: lam(STYLE.flower[2]),
    soil: lam(0x9a8060), crop: lam(0x9ec46a)
  };

  /* ---------- 现代像素 + 轻国风：统一色板与 16px tile ----------
     24 色封顶，所有像素素材共用；tile 规格由 SCALE.tile 唯一定义。 */
  var PIXEL = {
    tilePx: SC.tile.px,
    tileWorld: SC.tile.world,
    palette: { // 秋日像素色板：对齐 assets/pixel-style-samples 原创试样，24 色封顶
      ink: '#2F2A28', ink2: '#4A4038', paper: '#F4EFE3', glow: '#FFF6DB',
      stone: '#D8C9A6', stoneDark: '#A89470',
      wood: '#8A4B18', woodDark: '#5C2F10',
      red: '#D9533F', redDark: '#9E3F35',
      grass: '#DC9312', grassDark: '#156B34', grassLight: '#4EC83B',
      water: '#0D8ED6', waterLight: '#6FE0EA',
      gold: '#E0BE72', goldDark: '#B8802A', night: '#2C3A4E',
      stoneLight: '#F0E4C8', woodLight: '#B87333', redLight: '#E08B76',
      grassMid: '#BA7510', waterDeep: '#0A5FA8', goldLight: '#F0BD3A'
    },
    tex: {}
  };
  function pixelRand(seed) {
    var s = seed >>> 0;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }
  function makeTile(draw) {
    var c = document.createElement('canvas');
    c.width = c.height = PIXEL.tilePx;
    var ctx = c.getContext('2d');
    draw(ctx, PIXEL.palette, pixelRand(20261215));
    var tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  function tileMat(name, rx, ry) {
    var t = PIXEL.tex[name].clone();
    t.needsUpdate = true;
    t.repeat.set(Math.max(1, rx || 1), Math.max(1, ry || 1));
    return new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide });
  }
  PIXEL.tex.grass = makeTile(function (x, p, r) {
    x.fillStyle = p.grass; x.fillRect(0, 0, 16, 16);
    var i, px, py;
    // 金黄秋草颗粒噪点
    for (i = 0; i < 18; i++) {
      px = (r() * 16) | 0; py = (r() * 16) | 0;
      x.fillStyle = r() < .55 ? p.grassMid : p.goldLight;
      x.fillRect(px, py, 1, 1);
    }
    // 绿草簇：深绿底 + 亮绿高光，避开最外 1px 保证平铺无缝
    for (i = 0; i < 4; i++) {
      px = 2 + ((r() * 11) | 0); py = 3 + ((r() * 10) | 0);
      x.fillStyle = p.grassDark; x.fillRect(px, py, 2, 2); x.fillRect(px + 1, py - 1, 1, 1);
      x.fillStyle = p.grassLight; x.fillRect(px, py - 1, 1, 1);
    }
    // 小花 / 落叶 / 小石子
    x.fillStyle = p.red; x.fillRect(4, 12, 1, 1);
    x.fillStyle = p.paper; x.fillRect(11, 5, 1, 1);
    x.fillStyle = p.goldLight; x.fillRect(8, 13, 2, 1);
    x.fillStyle = p.stoneDark; x.fillRect(13, 11, 1, 1);
  });
  PIXEL.tex.stone = makeTile(function (x, p, r) {
    x.fillStyle = p.stone; x.fillRect(0, 0, 16, 16);
    // 暖石板缝：边界缝只画在 y=15 / x=15，平铺后恰为 1px
    x.fillStyle = p.stoneDark;
    x.fillRect(0, 7, 16, 1); x.fillRect(0, 15, 16, 1);
    x.fillRect(7, 0, 1, 7); x.fillRect(3, 8, 1, 7);
    x.fillRect(12, 8, 1, 7); x.fillRect(15, 0, 1, 16);
    x.fillStyle = p.stoneLight; x.fillRect(1, 1, 5, 1); x.fillRect(9, 9, 3, 1);
    x.fillStyle = p.paper; x.fillRect(2, 2, 2, 1);
    x.fillStyle = p.grassDark; x.fillRect(6, 7, 1, 1); x.fillRect(12, 15, 1, 1);
    x.fillStyle = p.goldLight; x.fillRect(9, 3, 1, 1);
    var i; for (i = 0; i < 4; i++) { x.fillStyle = p.stoneDark; x.fillRect(2 + ((r() * 11) | 0), 2 + ((r() * 11) | 0), 1, 1); }
  });
  PIXEL.tex.plaza = makeTile(function (x, p) {
    x.fillStyle = p.stone; x.fillRect(0, 0, 16, 16);
    x.fillStyle = p.stoneDark;
    x.fillRect(0, 5, 16, 1); x.fillRect(0, 11, 16, 1); x.fillRect(0, 15, 16, 1);
    x.fillRect(7, 0, 1, 5); x.fillRect(3, 6, 1, 5);
    x.fillRect(11, 6, 1, 5); x.fillRect(7, 12, 1, 3); x.fillRect(15, 0, 1, 16);
    x.fillStyle = p.stoneLight; x.fillRect(1, 1, 2, 1); x.fillRect(9, 7, 2, 1); x.fillRect(4, 12, 2, 1);
    x.fillStyle = p.goldLight; x.fillRect(13, 3, 1, 1);
  });
  PIXEL.tex.dirt = makeTile(function (x, p, r) {
    x.fillStyle = p.goldDark; x.fillRect(0, 0, 16, 16);
    var i, px, py;
    for (i = 0; i < 22; i++) {
      px = (r() * 16) | 0; py = (r() * 16) | 0;
      x.fillStyle = r() < .5 ? p.wood : (r() < .5 ? p.woodDark : p.goldLight);
      x.fillRect(px, py, 1, 1);
    }
    x.fillStyle = p.stoneDark; x.fillRect(4, 9, 2, 1); x.fillRect(12, 3, 1, 1);
    x.fillStyle = p.grassDark; x.fillRect(9, 13, 1, 2);
  });
  PIXEL.tex.farm = makeTile(function (x, p, r) {
    x.fillStyle = p.woodDark; x.fillRect(0, 0, 16, 16);
    var i, px;
    for (i = 0; i < 4; i++) {
      px = i * 4 + 1;
      x.fillStyle = p.goldDark; x.fillRect(px, 0, 2, 16);
      x.fillStyle = p.wood; x.fillRect(px, 1, 1, 3); x.fillRect(px + 1, 9, 1, 3);
      x.fillStyle = p.grassDark; x.fillRect(px, 4, 1, 2); x.fillRect(px + 1, 12, 1, 2);
      x.fillStyle = p.grassLight; x.fillRect(px, 3, 1, 1);
    }
    for (i = 0; i < 4; i++) { x.fillStyle = p.stoneDark; x.fillRect((r() * 16) | 0, (r() * 16) | 0, 1, 1); }
  });
  PIXEL.tex.water = makeTile(function (x, p, r) {
    x.fillStyle = p.water; x.fillRect(0, 0, 16, 16);
    x.fillStyle = p.waterDeep; x.fillRect(0, 13, 6, 1); x.fillRect(10, 2, 5, 1);
    x.fillStyle = p.waterLight;
    x.fillRect(1, 3, 5, 1); x.fillRect(9, 6, 5, 1); x.fillRect(4, 11, 6, 1);
    x.fillStyle = p.glow; x.fillRect(12, 2, 1, 1); x.fillRect(6, 9, 1, 1);
    var i; for (i = 0; i < 2; i++) { x.fillStyle = p.night; x.fillRect((r() * 16) | 0, (r() * 16) | 0, 1, 1); }
  });
  PIXEL.tex.boundary = makeTile(function (x, p) {
    x.fillStyle = p.ink2; x.fillRect(0, 0, 16, 16);
    x.fillStyle = p.ink;
    x.fillRect(0, 0, 1, 16); x.fillRect(8, 0, 1, 16);
    x.fillRect(2, 2, 2, 2); x.fillRect(10, 8, 2, 2);
    x.fillStyle = p.stoneDark; x.fillRect(5, 5, 2, 1); x.fillRect(12, 13, 2, 1);
  });

  /* ---------- 像素精灵：建筑门面 + 草丛/野花/灌木 ----------
     全部使用同一套 24 色板与整数像素绘制，NearestFilter，严禁抗锯齿糊边。 */
  function makePixelSprite(w, h, draw, seed) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    draw(ctx, PIXEL.palette, pixelRand(seed || 20261215));
    var tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  PIXEL.sprite = {};

  // 住宅：白墙灰瓦 + 木梁 + 花箱
  PIXEL.sprite.house0 = makePixelSprite(32, 48, function (x, p) {
    x.fillStyle = p.ink;
    x.beginPath(); x.moveTo(2, 21); x.lineTo(16, 6); x.lineTo(30, 21); x.lineTo(30, 23); x.lineTo(2, 23); x.closePath(); x.fill();
    x.fillStyle = p.stoneDark;
    x.beginPath(); x.moveTo(4, 20); x.lineTo(16, 9); x.lineTo(28, 20); x.closePath(); x.fill();
    x.fillStyle = p.stoneLight;
    x.fillRect(6, 18, 3, 1); x.fillRect(11, 14, 3, 1); x.fillRect(18, 14, 3, 1); x.fillRect(23, 18, 3, 1);
    x.fillStyle = p.ink; x.fillRect(6, 22, 20, 23);
    x.fillStyle = p.paper; x.fillRect(8, 23, 16, 21);
    x.fillStyle = p.woodDark; x.fillRect(7, 23, 2, 21); x.fillRect(23, 23, 2, 21); x.fillRect(7, 32, 18, 2);
    x.fillStyle = p.water; x.fillRect(10, 25, 5, 5); x.fillRect(18, 25, 5, 5);
    x.fillStyle = p.ink2; x.fillRect(10, 25, 5, 1); x.fillRect(18, 25, 5, 1);
    x.fillStyle = p.woodLight; x.fillRect(9, 30, 7, 1); x.fillRect(17, 30, 7, 1);
    x.fillStyle = p.red; x.fillRect(10, 31, 5, 1); x.fillRect(18, 31, 5, 1);
    x.fillStyle = p.gold; x.fillRect(11, 30, 1, 1); x.fillRect(20, 30, 1, 1);
    x.fillStyle = p.wood; x.fillRect(14, 36, 5, 8);
    x.fillStyle = p.ink; x.fillRect(14, 36, 5, 1); x.fillRect(14, 36, 1, 8);
    x.fillStyle = p.gold; x.fillRect(17, 40, 1, 1);
    x.fillStyle = p.stone; x.fillRect(6, 45, 20, 3);
    x.fillStyle = p.stoneDark; x.fillRect(6, 47, 20, 1);
  }, 101);

  // 工坊：木墙朱红屋顶 + 烟囱 + 工具招牌
  PIXEL.sprite.house1 = makePixelSprite(32, 48, function (x, p) {
    x.fillStyle = p.ink; x.fillRect(22, 7, 6, 16);
    x.fillStyle = p.redDark; x.fillRect(23, 8, 4, 14);
    x.fillStyle = p.ink;
    x.beginPath(); x.moveTo(2, 21); x.lineTo(16, 8); x.lineTo(30, 21); x.lineTo(30, 23); x.lineTo(2, 23); x.closePath(); x.fill();
    x.fillStyle = p.red;
    x.beginPath(); x.moveTo(4, 20); x.lineTo(16, 10); x.lineTo(28, 20); x.closePath(); x.fill();
    x.fillStyle = p.redLight; x.fillRect(7, 18, 3, 1); x.fillRect(12, 14, 3, 1); x.fillRect(19, 15, 3, 1);
    x.fillStyle = p.ink; x.fillRect(6, 22, 20, 23);
    x.fillStyle = p.wood; x.fillRect(8, 23, 16, 21);
    x.fillStyle = p.woodDark; x.fillRect(8, 23, 2, 21); x.fillRect(22, 23, 2, 21); x.fillRect(8, 33, 16, 2);
    x.fillStyle = p.gold; x.fillRect(10, 24, 8, 4);
    x.fillStyle = p.ink; x.fillRect(11, 25, 2, 2); x.fillRect(15, 25, 2, 2);
    x.fillStyle = p.water; x.fillRect(10, 27, 8, 5);
    x.fillStyle = p.ink2; x.fillRect(13, 27, 1, 5); x.fillRect(10, 29, 8, 1);
    x.fillStyle = p.woodDark; x.fillRect(19, 36, 5, 8);
    x.fillStyle = p.gold; x.fillRect(21, 40, 1, 1);
    x.fillStyle = p.stone; x.fillRect(6, 45, 20, 3);
    x.fillStyle = p.stoneDark; x.fillRect(6, 47, 20, 1);
  }, 202);

  // 商铺：朱红柱子 + 布棚 + 招牌
  PIXEL.sprite.house2 = makePixelSprite(32, 48, function (x, p) {
    x.fillStyle = p.ink;
    x.beginPath(); x.moveTo(2, 21); x.lineTo(16, 7); x.lineTo(30, 21); x.lineTo(30, 23); x.lineTo(2, 23); x.closePath(); x.fill();
    x.fillStyle = p.redDark;
    x.beginPath(); x.moveTo(4, 20); x.lineTo(16, 9); x.lineTo(28, 20); x.closePath(); x.fill();
    x.fillStyle = p.ink; x.fillRect(6, 22, 20, 23);
    x.fillStyle = p.paper; x.fillRect(8, 23, 16, 21);
    x.fillStyle = p.red; x.fillRect(8, 23, 3, 21); x.fillRect(21, 23, 3, 21);
    x.fillStyle = p.ink; x.fillRect(9, 20, 14, 5);
    x.fillStyle = p.gold; x.fillRect(11, 21, 2, 3); x.fillRect(15, 21, 2, 3); x.fillRect(19, 21, 2, 3);
    x.fillStyle = p.redLight; x.fillRect(8, 28, 16, 2);
    x.fillStyle = p.paper; x.fillRect(11, 28, 3, 2); x.fillRect(18, 28, 3, 2);
    x.fillStyle = p.water; x.fillRect(11, 31, 4, 4); x.fillRect(18, 31, 4, 4);
    x.fillStyle = p.wood; x.fillRect(14, 37, 5, 7);
    x.fillStyle = p.gold; x.fillRect(17, 40, 1, 1);
    x.fillStyle = p.stone; x.fillRect(6, 45, 20, 3);
    x.fillStyle = p.stoneDark; x.fillRect(6, 47, 20, 1);
  }, 303);

  // 地标钟楼：青灰砖塔 + 金钟面 + 朱红尖顶
  PIXEL.sprite.landmark = makePixelSprite(32, 56, function (x, p) {
    x.fillStyle = p.ink;
    x.beginPath(); x.moveTo(4, 21); x.lineTo(16, 3); x.lineTo(28, 21); x.closePath(); x.fill();
    x.fillStyle = p.red;
    x.beginPath(); x.moveTo(6, 20); x.lineTo(16, 6); x.lineTo(26, 20); x.closePath(); x.fill();
    x.fillStyle = p.redLight; x.fillRect(12, 11, 2, 5);
    x.fillStyle = p.gold; x.fillRect(15, 2, 2, 4);
    x.fillStyle = p.ink; x.fillRect(8, 20, 16, 33);
    x.fillStyle = p.stone; x.fillRect(10, 21, 12, 31);
    x.fillStyle = p.stoneDark; x.fillRect(10, 21, 1, 31); x.fillRect(21, 21, 1, 31); x.fillRect(10, 40, 12, 1);
    x.fillStyle = p.gold; x.fillRect(12, 24, 8, 8);
    x.fillStyle = p.paper; x.fillRect(13, 25, 6, 6);
    x.fillStyle = p.ink; x.fillRect(15, 26, 1, 3); x.fillRect(16, 28, 3, 1);
    x.fillStyle = p.water; x.fillRect(13, 34, 6, 5);
    x.fillStyle = p.gold; x.fillRect(14, 35, 4, 3);
    x.fillStyle = p.wood; x.fillRect(13, 44, 6, 9);
    x.fillStyle = p.stoneDark; x.fillRect(8, 53, 16, 3);
  }, 404);

  // 地面装饰面片：草丛 / 野花 / 灌木
  PIXEL.sprite.grassTuft = makePixelSprite(16, 16, function (x, p, r) {
    var i, px;
    for (i = 0; i < 7; i++) {
      px = 2 + ((r() * 12) | 0);
      x.fillStyle = p.grassDark; x.fillRect(px, 8 + ((r() * 4) | 0), 1, 6);
      x.fillStyle = p.grassLight; x.fillRect(px, 7 + ((r() * 4) | 0), 1, 2);
    }
  }, 505);
  PIXEL.sprite.flower = makePixelSprite(16, 16, function (x, p) {
    x.fillStyle = p.grassDark; x.fillRect(7, 8, 1, 7); x.fillRect(5, 11, 2, 1); x.fillRect(8, 10, 2, 1);
    x.fillStyle = p.red; x.fillRect(6, 4, 2, 2); x.fillRect(8, 3, 2, 2); x.fillRect(6, 6, 2, 1); x.fillRect(9, 6, 2, 1);
    x.fillStyle = p.gold; x.fillRect(7, 5, 2, 2);
    x.fillStyle = p.paper; x.fillRect(8, 4, 1, 1);
  }, 606);
  PIXEL.sprite.bush = makePixelSprite(16, 16, function (x, p) {
    x.fillStyle = p.ink2; x.fillRect(4, 8, 8, 6); x.fillRect(5, 6, 6, 2);
    x.fillStyle = p.grassDark; x.fillRect(5, 8, 6, 5); x.fillRect(6, 6, 4, 2);
    x.fillStyle = p.grassMid; x.fillRect(6, 7, 3, 3); x.fillRect(9, 9, 2, 2);
    x.fillStyle = p.grassLight; x.fillRect(6, 7, 2, 1);
    x.fillStyle = p.gold; x.fillRect(8, 9, 1, 1); x.fillRect(11, 11, 1, 1);
  }, 707);

  /* ---------- 3D 地面 ---------- */
  var gGeo = new THREE.PlaneGeometry(WPX, HPX, 60, 44);
  gGeo.rotateX(-Math.PI / 2);
  var gp = gGeo.attributes.position;
  for (var i = 0; i < gp.count; i++) {
    var x = gp.getX(i), z = gp.getZ(i);
    var y = Math.sin(x * 0.012) * Math.cos(z * 0.014) * 3.2 + Math.sin(x * 0.004 + z * 0.007) * 2.4;
    // 村镇核心区压平
    var d = Math.sqrt(Math.pow(x - WPX / 2, 2) + Math.pow(z - HPX / 2, 2));
    if (d < 260) y *= 0.12;
    gp.setY(i, y);
  }
  gGeo.computeVertexNormals();
  var ground = new THREE.Mesh(gGeo, tileMat('grass', WPX / PIXEL.tileWorld, HPX / PIXEL.tileWorld));
  ground.position.set(WPX / 2, 0, HPX / 2);
  ground.receiveShadow = true;
  mainWorld.add(ground);

  // 旧水彩草地色块已移除：地面统一由 16px 像素 tile 的色板噪声承担。

  /* ---------- 主城规划：city-plan-v1 无文字示意图 → 3D 世界坐标 ----------
     规划图 1800×1300，城中心 (900,665) 映射到 3D 水乡主城中心 (26T,26T)，
     统一比例 0.4 世界单位/像素；城墙、四门、路网、广场、师门、四家店铺、
     工坊、住宅、河流与桥、NPC 点位全部按同一坐标系落位，不再散点乱摆。 */
  function pc(k) { return parseInt(PIXEL.palette[k].slice(1), 16); }
  function boxPart(g, w, h, d, color, x, y, z) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(color));
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
    return m;
  }
  var PLAN_S = 0.4;
  function PX(px) { return 26 * T + (px - 900) * PLAN_S; }
  function PZ(py) { return 26 * T + (py - 665) * PLAN_S; }
  var PLAZA_C = [PX(900), PZ(680)], PLAZA_R = 236 * PLAN_S;
  var WALL_L = PX(270), WALL_R = PX(1530), WALL_T = PZ(240), WALL_B = PZ(1090);
  var GATE_HALF = 92 * PLAN_S;

  var CITY_ZONES = [
    { id: 'plaza',       name: '中心广场', x: PLAZA_C[0], z: PLAZA_C[1], r: PLAZA_R, shape: 'circle', tile: 'plaza' },
    { id: 'sect',        name: '师门院落', x: PX(900),  z: PZ(361),  w: 420 * PLAN_S, d: 186 * PLAN_S, color: 0xD8C9A8 },
    { id: 'commercial',  name: '商业街',   x: PX(900),  z: PZ(710),  w: 1120 * PLAN_S, d: 460 * PLAN_S, color: 0xE3DCCB },
    { id: 'residential', name: '住宅区',   x: PX(460),  z: PZ(370),  w: 280 * PLAN_S, d: 160 * PLAN_S, color: 0xA8C08A },
    { id: 'workshop',    name: '工坊区',   x: PX(900),  z: PZ(977),  w: 520 * PLAN_S, d: 130 * PLAN_S, color: 0xC69A4E },
    { id: 'park',        name: '园林水景', x: PX(1335), z: PZ(380),  w: 270 * PLAN_S, d: 160 * PLAN_S, color: 0x9FC49A },
    { id: 'gate',        name: '南门出生', x: PX(900),  z: PZ(1045), w: 280 * PLAN_S, d: 90 * PLAN_S,  color: 0xD8C49A }
  ];
  CITY_ZONES.forEach(function (z) {
    var geo, mat, y;
    if (z.tile) {
      // 中心广场是唯一硬质铺装：圆形石板，避免矩形与四周重叠。
      geo = new THREE.CircleGeometry(z.r, 48);
      mat = tileMat(z.tile, z.r * 2 / PIXEL.tileWorld, z.r * 2 / PIXEL.tileWorld);
      y = 1.06;
    } else {
      // 其余功能区只用低透明色块淡淡标识，草地纹理仍透出；不写深度避免与相邻区 z-fighting。
      geo = new THREE.PlaneGeometry(z.w, z.d);
      mat = new THREE.MeshBasicMaterial({
        color: z.color, transparent: true, opacity: .16,
        depthWrite: false, side: THREE.DoubleSide
      });
      y = 1.02;
    }
    var m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(z.x, y, z.z);
    m.receiveShadow = true;
    m.userData.cityZone = z.id;
    mainWorld.add(m);
  });
  // 广场外圈压边，让中心在俯视下读得出来
  var plazaRing = new THREE.Mesh(
    new THREE.RingGeometry(PLAZA_R, PLAZA_R + 10, 48),
    new THREE.MeshBasicMaterial({ color: 0xA79B89, side: THREE.DoubleSide })
  );
  plazaRing.rotation.x = -Math.PI / 2;
  plazaRing.position.set(PLAZA_C[0], 1.08, PLAZA_C[1]);
  mainWorld.add(plazaRing);
  // 中央亭：石台 + 四柱 + 重檐，取代旧喷泉，与规划图中心地标一致
  var fountain = new THREE.Group();
  boxPart(fountain, 30, 2.6, 30, pc('stoneDark'), 0, 1.3, 0);
  boxPart(fountain, 25, 1.2, 25, pc('stone'), 0, 3.2, 0);
  [[-9, -9], [9, -9], [-9, 9], [9, 9]].forEach(function (q) {
    boxPart(fountain, 2.6, 20, 2.6, pc('red'), q[0], 13.5, q[1]);
  });
  var roof1 = boxPart(fountain, 38, 3, 38, pc('redDark'), 0, 24.5, 0); roof1.rotation.y = Math.PI / 4;
  boxPart(fountain, 26, 2.4, 26, pc('woodDark'), 0, 27.5, 0);
  var roof2 = boxPart(fountain, 28, 2.8, 28, pc('red'), 0, 30.5, 0); roof2.rotation.y = Math.PI / 4;
  boxPart(fountain, 3, 4, 3, pc('gold'), 0, 33.5, 0);
  fountain.position.set(PLAZA_C[0], 0, PLAZA_C[1]);
  mainWorld.add(fountain);

  /* ---------- 城墙与四门：按规划图矩形城廓 ---------- */
  function wallSeg(x1, z1, x2, z2, h, thick, col) {
    var len = Math.hypot(x2 - x1, z2 - z1), ang = Math.atan2(z2 - z1, x2 - x1);
    var g = new THREE.Group();
    var body = new THREE.Mesh(new THREE.BoxGeometry(len, h, thick), lam(col));
    body.position.set((x1 + x2) / 2, h / 2, (z2 + z1) / 2);
    body.rotation.y = -ang; body.castShadow = true; body.receiveShadow = true; g.add(body);
    var cap = new THREE.Mesh(new THREE.BoxGeometry(len, 2, thick + 2), lam(pc('stone')));
    cap.position.set((x1 + x2) / 2, h + 1, (z2 + z1) / 2);
    cap.rotation.y = -ang; g.add(cap);
    var n = Math.max(1, Math.floor(len / 22));
    for (var i = 0; i < n; i++) {
      var t = (i + .5) / n;
      var cx = x1 + (x2 - x1) * t, cz = z1 + (z2 - z1) * t;
      var merlon = new THREE.Mesh(new THREE.BoxGeometry(9, 4, thick), lam(pc('stone')));
      merlon.position.set(cx, h + 4, cz); merlon.rotation.y = -ang; g.add(merlon);
    }
    mainWorld.add(g);
    return g;
  }
  function tower(x, z) {
    var g = new THREE.Group(); g.position.set(x, 0, z);
    boxPart(g, 24, 22, 24, pc('stone'), 0, 11, 0);
    boxPart(g, 28, 3, 28, pc('redDark'), 0, 23, 0);
    var roof = new THREE.Mesh(new THREE.ConeGeometry(21, 12, 4), lam(pc('red')));
    roof.position.y = 30; roof.rotation.y = Math.PI / 4; roof.castShadow = true; g.add(roof);
    mainWorld.add(g);
  }
  function gatehouse(x, z, vertical) {
    var g = new THREE.Group(); g.position.set(x, 0, z);
    var w = vertical ? 22 : GATE_HALF * 2 + 20, d = vertical ? GATE_HALF * 2 + 20 : 22;
    boxPart(g, w, 18, d, pc('stone'), 0, 9, 0);
    boxPart(g, w * .5, 10, d * .5, pc('woodDark'), 0, 13, 0);
    var rw = vertical ? 30 : GATE_HALF * 2 + 28, rd = vertical ? GATE_HALF * 2 + 28 : 30;
    boxPart(g, rw, 3.5, rd, pc('redDark'), 0, 20, 0);
    var roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(rw, rd) * .48, 10, 4), lam(pc('red')));
    roof.position.y = 26; roof.rotation.y = Math.PI / 4; roof.castShadow = true; g.add(roof);
    mainWorld.add(g);
  }
  var WH = 16, WT = 8;
  wallSeg(WALL_L, WALL_T, PX(900) - GATE_HALF, WALL_T, WH, WT, pc('stone'));
  wallSeg(PX(900) + GATE_HALF, WALL_T, WALL_R, WALL_T, WH, WT, pc('stone'));
  wallSeg(WALL_L, WALL_B, PX(900) - GATE_HALF, WALL_B, WH, WT, pc('stone'));
  wallSeg(PX(900) + GATE_HALF, WALL_B, WALL_R, WALL_B, WH, WT, pc('stone'));
  wallSeg(WALL_L, WALL_T, WALL_L, PZ(665) - GATE_HALF, WH, WT, pc('stone'));
  wallSeg(WALL_L, PZ(665) + GATE_HALF, WALL_L, WALL_B, WH, WT, pc('stone'));
  wallSeg(WALL_R, WALL_T, WALL_R, PZ(665) - GATE_HALF, WH, WT, pc('stone'));
  wallSeg(WALL_R, PZ(665) + GATE_HALF, WALL_R, WALL_B, WH, WT, pc('stone'));
  [[WALL_L, WALL_T], [WALL_R, WALL_T], [WALL_L, WALL_B], [WALL_R, WALL_B]].forEach(function (p) { tower(p[0], p[1]); });
  gatehouse(PX(900), WALL_T, false); gatehouse(PX(900), WALL_B, false);
  gatehouse(WALL_L, PZ(665), true);  gatehouse(WALL_R, PZ(665), true);

  /* ---------- 石板路：平面 ribbon + 16px 像素石板 tile ---------- */
  var ROAD_LINES = [];   // 供地面装饰避让：{points, half}
  function road(points, width) {
    ROAD_LINES.push({ points: points, half: width / 2 + 6 });
    var curve = new THREE.CatmullRomCurve3(points.map(function (p) { return new THREE.Vector3(p[0], 1.2, p[1]); }));
    var len = curve.getLength();
    var n = Math.max(8, Math.floor(len / (width * 0.5)));
    var pos = [], uv = [], idx = [], total = 0, prev = curve.getPoint(0);
    var half = width / 2;
    for (var i = 0; i <= n; i++) {
      var p = curve.getPoint(i / n);
      var p0 = curve.getPoint(Math.max(0, (i - 1) / n));
      var p1 = curve.getPoint(Math.min(1, (i + 1) / n));
      total += p.distanceTo(prev); prev = p;
      var dx = p1.x - p0.x, dz = p1.z - p0.z;
      var m = Math.max(1e-4, Math.sqrt(dx * dx + dz * dz));
      var nx = -dz / m * half, nz = dx / m * half;
      pos.push(p.x + nx, 1.2, p.z + nz, p.x - nx, 1.2, p.z - nz);
      uv.push(total / PIXEL.tileWorld, 0, total / PIXEL.tileWorld, 1);
      if (i < n) { var a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    var msh = new THREE.Mesh(geo, tileMat('stone', 1, 1));
    msh.receiveShadow = true;
    mainWorld.add(msh);
  }
  // 城内十字主街 + 四条次级街 + 商铺门前联络小径
  road([[PX(270), PZ(680)], [PX(1530), PZ(680)]], 128 * PLAN_S);
  road([[PX(900), PZ(240)], [PX(900), PZ(1090)]], 128 * PLAN_S);
  road([[PX(350), PZ(470)], [PX(1450), PZ(470)]], 58 * PLAN_S);
  road([[PX(350), PZ(885)], [PX(1450), PZ(885)]], 58 * PLAN_S);
  road([[PX(560), PZ(300)], [PX(560), PZ(1030)]], 58 * PLAN_S);
  road([[PX(1240), PZ(300)], [PX(1240), PZ(1030)]], 58 * PLAN_S);
  [[[485, 630], [560, 680]], [[1255, 630], [1240, 680]],
   [[485, 885], [560, 885]], [[1255, 885], [1240, 885]]].forEach(function (seg) {
    road([[PX(seg[0][0]), PZ(seg[0][1])], [PX(seg[1][0]), PZ(seg[1][1])]], 26 * PLAN_S);
  });
  // 城外道路：东门→镇上、南门→田野、西门→竹林/农田传送门、东门→野外传送门
  road([[WALL_R, PZ(665)], [63 * T, 29 * T]], 16);
  road([[PX(900), PZ(1150)], [44 * T, 48 * T]], 16);
  road([[WALL_L, PZ(470)], [PX(170), PZ(470)]], 14);
  road([[WALL_L, PZ(940)], [PX(170), PZ(940)]], 14);
  road([[WALL_R, PZ(470)], [PX(1610), PZ(470)]], 14);
  var ringRoad = [];
  for (var ri = 0; ri <= 24; ri++) {
    var ra = ri / 24 * Math.PI * 2;
    ringRoad.push([PLAZA_C[0] + (PLAZA_R + 6) * Math.cos(ra), PLAZA_C[1] + (PLAZA_R + 6) * Math.sin(ra)]);
  }
  road(ringRoad, 8);

  /* ---------- 街灯 / 摊位 / 花坛：按规划图点位精修 ---------- */
  function streetLamp(x, z) {
    var g = new THREE.Group(); g.position.set(x, 0, z);
    boxPart(g, 2, 14, 2, pc('woodDark'), 0, 7, 0);
    boxPart(g, 4.5, 4.5, 4.5, pc('gold'), 0, 16, 0);
    boxPart(g, 6, 1.6, 6, pc('redDark'), 0, 19, 0);
    mainWorld.add(g);
  }
  for (var lx = 340; lx <= 1460; lx += 104) {
    if (Math.abs(lx - 900) < 230) continue;
    streetLamp(PX(lx), PZ(610));
    streetLamp(PX(lx), PZ(750));
  }
  function marketStall(x, z, col) {
    var g = new THREE.Group(); g.position.set(x, 0, z);
    boxPart(g, 22, 8, 12, pc('wood'), 0, 4, 0);
    boxPart(g, 26, 2, 16, col, 0, 10, 0);
    [-8, 0, 8].forEach(function (k) { boxPart(g, 5, 2.2, 14, pc('paper'), k, 11.2, 0); });
    [-1, 1].forEach(function (s) { boxPart(g, 1.6, 10, 1.6, pc('woodDark'), s * 10, 5, 6); });
    mainWorld.add(g);
  }
  [[560, 745, 'red'], [590, 745, 'gold'], [670, 745, 'grassLight'],
   [1070, 745, 'night'], [1080, 745, 'water']].forEach(function (s) {
    marketStall(PX(s[0]), PZ(s[1]), pc(s[2]));
  });
  [[700, 480], [1100, 480], [700, 880], [1100, 880]].forEach(function (p) {
    var g = new THREE.Group(); g.position.set(PX(p[0]), 0, PZ(p[1]));
    boxPart(g, 30, 2, 18, pc('stone'), 0, 1.2, 0);
    boxPart(g, 26, 1, 14, pc('grassLight'), 0, 2.4, 0);
    [-9, -3, 3, 9].forEach(function (dx, i) {
      boxPart(g, 3, 2, 3, pc(['red', 'gold', 'paper', 'waterLight'][i]), dx, 3.6, (i % 2 ? 3 : -3));
    });
    mainWorld.add(g);
  });

  /* ---------- 固定建筑：统一色板的程序化 3D 几何体 ----------
     固定物（建筑）走真 3D，旋转镜头自然正确，不再需要面片朝向补偿；
     草丛/野花/灌木与树等大批量复用素材继续走面片，统一跟随镜头。 */
  var houses3d = [];
  function make3DHouse(type, h, seed) {
    var g = new THREE.Group();
    var wallC = [pc('paper'), pc('wood'), pc('paper')][type % 3];
    var roofC = [pc('stoneDark'), pc('red'), pc('redDark')][type % 3];
    var trimC = [pc('woodDark'), pc('woodDark'), pc('red')][type % 3];
    var baseY = PLINTH, bodyH = Math.max(1, h - baseY);
    var w = h * .62, d = h * .52, wallH = bodyH * .6, roofH = bodyH * .4;
    boxPart(g, w * 1.12, 2.5, d * 1.12, pc('stoneDark'), 0, 1.25, 0);
    boxPart(g, w, wallH, d, wallC, 0, baseY + wallH / 2, 0);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) {
      boxPart(g, h * .06, wallH, h * .06, trimC, q[0] * w * .46, baseY + wallH / 2, q[1] * d * .46);
    });
    var roofY = baseY + wallH + roofH * .42, slopeW = w * .68;
    var s1 = boxPart(g, slopeW, h * .055, d * 1.16, roofC, -w * .24, roofY, 0); s1.rotation.z = .52;
    var s2 = boxPart(g, slopeW, h * .055, d * 1.16, roofC, w * .24, roofY, 0); s2.rotation.z = -.52;
    boxPart(g, h * .06, h * .06, d * 1.2, pc('ink2'), 0, baseY + wallH + roofH * .84, 0);
    boxPart(g, w * .18, h * .24, h * .04, pc('wood'), 0, baseY + h * .12, d * .51);
    boxPart(g, h * .02, h * .02, h * .05, pc('gold'), w * .05, baseY + h * .12, d * .53);
    [-1, 1].forEach(function (sign) {
      boxPart(g, w * .16, w * .16, h * .04, pc('water'), -w * .26, baseY + wallH * .62, sign * d * .51);
      boxPart(g, w * .16, w * .16, h * .04, pc('water'), w * .26, baseY + wallH * .62, sign * d * .51);
      boxPart(g, h * .04, w * .16, w * .16, pc('water'), sign * w * .51, baseY + wallH * .62, 0);
    });
    if (type % 3 === 0) {
      [-1, 1].forEach(function (sign) {
        boxPart(g, w * .2, h * .04, h * .06, pc('red'), sign * w * .26, baseY + wallH * .45, d * .54);
      });
    } else if (type % 3 === 1) {
      boxPart(g, h * .1, h * .22, h * .1, pc('stone'), w * .26, baseY + wallH + roofH * .5, -d * .2);
      boxPart(g, w * .22, h * .05, h * .05, pc('gold'), 0, baseY + wallH * .82, d * .54);
    } else {
      [-1, 1].forEach(function (sign) {
        boxPart(g, h * .06, wallH, h * .06, pc('red'), sign * w * .44, baseY + wallH / 2, d * .52);
      });
      boxPart(g, w * .6, h * .05, d * .18, pc('redLight'), 0, baseY + wallH * .9, d * .56);
    }
    g.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  function make3DLandmark(h) {
    var g = new THREE.Group();
    var baseY = PLINTH, bodyH = Math.max(1, h - baseY);
    var w = h * .42, wallH = bodyH * .7, coneH = bodyH * .3;
    boxPart(g, w * 1.2, baseY, w * 1.2, pc('stoneDark'), 0, baseY / 2, 0);
    boxPart(g, w, wallH, w, pc('stone'), 0, baseY + wallH / 2, 0);
    var clockY = baseY + wallH * .68;
    boxPart(g, w * .5, w * .5, h * .05, pc('gold'), 0, clockY, w * .52);
    boxPart(g, w * .34, w * .34, h * .06, pc('paper'), 0, clockY, w * .55);
    boxPart(g, h * .03, w * .18, h * .07, pc('ink'), 0, clockY + w * .03, w * .57);
    boxPart(g, w * .16, h * .03, h * .07, pc('ink'), w * .08, clockY, w * .57);
    var cone = new THREE.Mesh(new THREE.ConeGeometry(w * .85, coneH, 4), lam(pc('red')));
    cone.position.y = baseY + wallH + coneH / 2;
    cone.rotation.y = Math.PI / 4;
    cone.castShadow = true;
    g.add(cone);
    boxPart(g, h * .2, h * .26, h * .04, pc('wood'), 0, baseY + h * .13, w * .52);
    g.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  function add3DHouse(x, z, type, h, zone, seed) {
    var g = type === 3 ? make3DLandmark(h) : make3DHouse(type, h, seed);
    g.position.set(x, 0, z);
    g.userData.houseType = type;
    g.userData.cityZone = zone;
    g.userData.landmark = type === 3;
    g.userData.h = h;
    mainWorld.add(g);
    houses3d.push(g);
    return g;
  }

  var billboards = [];   // 只放大批量复用、需要跟随镜头的面片（草丛/野花/灌木/树/自然素材）

  // 村镇建筑布局：完全按 city-plan-v1 规划图点位落位，不再随机散点。
  // H(规划图px, 规划图py, 建筑类型, 功能区) → 世界坐标
  function H(px, py, type, zone) { return [PX(px), PZ(py), type, zone]; }
  var CITY_HOUSES = {
    village: {
      commercial: [
        H(485, 576, 1, 'commercial'),   // 武器店
        H(1255, 576, 2, 'commercial'),  // 服装店
        H(1255, 846, 2, 'commercial'),  // 饰品店
        H(485, 846, 0, 'commercial'),   // 杂货铺
        H(664, 957, 1, 'commercial'),   // 神秘小店
        H(1085, 978, 0, 'commercial')   // 客栈 / 出生点
      ],
      residential: [
        H(340, 300, 0, 'residential'), H(430, 300, 1, 'residential'), H(520, 300, 2, 'residential'),
        H(340, 370, 1, 'residential'), H(430, 370, 2, 'residential'), H(520, 370, 0, 'residential'),
        H(1300, 760, 1, 'residential'), H(1390, 760, 0, 'residential'),
        H(1300, 835, 2, 'residential'), H(1390, 835, 1, 'residential'),
        H(1300, 910, 0, 'residential'), H(1390, 910, 2, 'residential'),
        H(330, 960, 1, 'residential'), H(425, 960, 0, 'residential')
      ],
      workshop: [
        H(706, 973, 1, 'workshop'), H(826, 973, 2, 'workshop'), H(946, 973, 1, 'workshop')
      ]
    },
    town: {
      residential: [[58*T,25*T,1],[62*T,25*T,2],[67*T,26*T,0]],
      commercial:  [[59*T,32*T,2],[65*T,32*T,1]],
      workshop:    [[69*T,30*T,0]]
    },
    field: {
      residential: [[9*T,45*T,1],[16*T,51*T,0]]
    },
    outskirts: {
      wild:   [[14*T,13*T,1],[19*T,8*T,0]],
      bamboo: [[62*T,11*T,2],[70*T,17*T,0]]
    }
  };
  var HOUSES = [];
  Object.keys(CITY_HOUSES).forEach(function (region) {
    var blocks = CITY_HOUSES[region];
    Object.keys(blocks).forEach(function (zone) {
      blocks[zone].forEach(function (h) { HOUSES.push([h[0], h[1], h[2], zone]); });
    });
  });
  HOUSES.forEach(function (h, i) {
    var isLandmark = h[2] === 3;
    var height = isLandmark ? W.church : W.house * (1 + (i % 3) * VAR.houseStep);
    add3DHouse(h[0], h[1], h[2], height, h[3], i);
  });
  // 镇上钟楼地标
  add3DHouse(72 * T, 24 * T, 3, W.church, 'landmark', 99);

  /* ---------- 师门院落：石铺庭院 + 矮墙 + 三殿（青云/万兽/百花） ---------- */
  function make3DHall(roofC, h) {
    var g = new THREE.Group();
    var base = PLINTH, bodyH = Math.max(1, h - base);
    var w = h * .95, d = h * .72, wallH = bodyH * .58, roofH = bodyH * .42;
    boxPart(g, w * 1.14, base, d * 1.14, pc('stoneDark'), 0, base / 2, 0);
    boxPart(g, w, wallH, d, pc('stoneLight'), 0, base + wallH / 2, 0);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) {
      boxPart(g, h * .07, wallH, h * .07, pc('red'), q[0] * w * .46, base + wallH / 2, q[1] * d * .46);
    });
    var ry = base + wallH + roofH * .42, sw = w * .68;
    var s1 = boxPart(g, sw, h * .06, d * 1.18, roofC, -w * .24, ry, 0); s1.rotation.z = .46;
    var s2 = boxPart(g, sw, h * .06, d * 1.18, roofC, w * .24, ry, 0); s2.rotation.z = -.46;
    boxPart(g, h * .06, h * .06, d * 1.22, pc('ink2'), 0, base + wallH + roofH * .84, 0);
    boxPart(g, w * .22, h * .26, h * .04, pc('wood'), 0, base + h * .13, d * .51);
    boxPart(g, w * .3, h * .05, d * .16, pc('gold'), 0, base + wallH * .88, d * .56);
    [-1, 1].forEach(function (s) {
      boxPart(g, w * .15, w * .15, h * .04, pc('water'), s * w * .3, base + wallH * .6, d * .51);
    });
    return g;
  }
  var sectYard = new THREE.Mesh(new THREE.PlaneGeometry(420 * PLAN_S, 186 * PLAN_S), tileMat('stone', 8, 4));
  sectYard.rotation.x = -Math.PI / 2; sectYard.position.set(PX(900), 1.04, PZ(361)); mainWorld.add(sectYard);
  wallSeg(PX(690), PZ(268), PX(1110), PZ(268), 10, 5, pc('stone'));
  wallSeg(PX(690), PZ(268), PX(690), PZ(454), 10, 5, pc('stone'));
  wallSeg(PX(1110), PZ(268), PX(1110), PZ(454), 10, 5, pc('stone'));
  wallSeg(PX(690), PZ(454), PX(900) - 13, PZ(454), 10, 5, pc('stone'));
  wallSeg(PX(900) + 13, PZ(454), PX(1110), PZ(454), 10, 5, pc('stone'));
  [[780, 'waterLight'], [900, 'grassLight'], [1000, 'redLight']].forEach(function (s, i) {
    var hall = make3DHall(pc(s[1]), W.hall);
    hall.position.set(PX(s[0]), 0, PZ(344));
    hall.userData.cityZone = 'landmark'; hall.userData.landmark = true; hall.userData.h = W.hall;
    mainWorld.add(hall); houses3d.push(hall);
  });

  /* ---------- 地面装饰面片：草丛 / 野花 / 灌木 ----------
     地面 tile 只负责底色纹理，真正的草丛/野花/灌木用像素精灵面片表达，
     按确定性随机散布，避开道路、广场、非草地功能区、建筑与池塘。 */
  function distToSeg(px, pz, ax, az, bx, bz) {
    var dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    var t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
    var qx = ax + t * dx, qz = az + t * dz;
    return Math.sqrt((px - qx) * (px - qx) + (pz - qz) * (pz - qz));
  }
  function decorBlocked(x, z) {
    var i, j, ln;
    for (i = 0; i < ROAD_LINES.length; i++) {
      ln = ROAD_LINES[i];
      for (j = 0; j < ln.points.length - 1; j++) {
        if (distToSeg(x, z, ln.points[j][0], ln.points[j][1], ln.points[j + 1][0], ln.points[j + 1][1]) < ln.half) return true;
      }
    }
    for (i = 0; i < CITY_ZONES.length; i++) {
      var z0 = CITY_ZONES[i];
      // 淡色标识区不再铺满地面，草丛可以正常长出；只有圆形广场仍要避让。
      if (z0.shape === 'circle') {
        if (Math.sqrt((x - z0.x) * (x - z0.x) + (z - z0.z) * (z - z0.z)) < z0.r) return true;
      }
    }
    for (i = 0; i < HOUSES.length; i++) {
      if (Math.abs(x - HOUSES[i][0]) < 1.5 * T && Math.abs(z - HOUSES[i][1]) < 1.5 * T) return true;
    }
    // 师门石院、园林水池、南侧河流与城墙带不长草丛
    if (x > PX(690) && x < PX(1110) && z > PZ(268) && z < PZ(454)) return true;
    if (Math.pow((x - PX(1360)) / 40, 2) + Math.pow((z - PZ(390)) / 24, 2) < 1) return true;
    if (x > PX(280) && x < PX(1520) && Math.abs(z - PZ(1150)) < 24) return true;
    if (Math.abs(x - WALL_L) < 8 || Math.abs(x - WALL_R) < 8 ||
        Math.abs(z - WALL_T) < 8 || Math.abs(z - WALL_B) < 8) return true;
    return false;
  }
  var decor = [];
  var decorRand = pixelRand(20261216);
  var decorGeom = new THREE.PlaneGeometry(1, 1);
  var decorMats = {
    grassTuft: new THREE.MeshLambertMaterial({ map: PIXEL.sprite.grassTuft, transparent: true, alphaTest: .4, side: THREE.DoubleSide }),
    flower: new THREE.MeshLambertMaterial({ map: PIXEL.sprite.flower, transparent: true, alphaTest: .4, side: THREE.DoubleSide }),
    bush: new THREE.MeshLambertMaterial({ map: PIXEL.sprite.bush, transparent: true, alphaTest: .4, side: THREE.DoubleSide })
  };
  var decorAspect = {};
  Object.keys(decorMats).forEach(function (k) {
    decorAspect[k] = cropAlpha(PIXEL.sprite[k].image, 8).aspect;
  });
  var DECOR_TARGET = 360, tries = 0;
  while (decor.length < DECOR_TARGET && tries++ < 8000) {
    var dx = 8 + decorRand() * (WPX - 16), dz = 8 + decorRand() * (HPX - 16);
    if (decorBlocked(dx, dz)) continue;
    var roll = decorRand();
    var key = roll < .6 ? 'grassTuft' : (roll < .88 ? 'flower' : 'bush');
    var worldH = W[key] * (1 + decorRand() * VAR[key + 'Rand']);
    var planeH = spriteH(worldH), aspect = decorAspect[key];
    var dm = new THREE.Mesh(decorGeom, decorMats[key]);
    dm.scale.set(planeH * aspect, planeH, 1);
    dm.userData.decor = true;
    dm.userData.decorKey = key;
    dm.userData.worldH = worldH;
    dm.userData.h = planeH;
    dm.userData.ax = dx; dm.userData.az = dz;
    dm.userData.baseScale = { x: planeH * aspect, y: planeH };
    dm.userData.baseOffset = 0;
    mainWorld.add(dm); decor.push(dm); billboards.push(dm);
  }

  /* ---------- 3D 树 / 灌木 ---------- */
  function tree(wx, wz, s, t) {
    var g = new THREE.Group(); g.position.set(wx, 0, wz); g.scale.setScalar(s);
    var tr = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4, 26, 6), M.trunk);
    tr.position.y = 13; tr.castShadow = true; g.add(tr);
    var lm = [M.l0, M.l1, M.l2][t % 3];
    [[0, 36, 0, 18], [12, 32, 6, 14], [-11, 33, -5, 15], [2, 47, -4, 14]].forEach(function (b) {
      var l = new THREE.Mesh(new THREE.IcosahedronGeometry(b[3], 0), lm);
      l.position.set(b[0], b[1], b[2]); l.castShadow = true; g.add(l);
    });
    mainWorld.add(g);
  }
  // 桂花树点位：按规划图行道树、园林与野外林地分布，城内不再乱长树
  var TREES = [
    [PX(350),PZ(470)],[PX(1450),PZ(470)],[PX(350),PZ(885)],[PX(1450),PZ(885)],
    [PX(1270),PZ(340)],[PX(1450),PZ(340)],[PX(1265),PZ(440)],[PX(1455),PZ(445)],
    [PX(1360),PZ(320)],[PX(300),PZ(300)],[PX(560),PZ(400)],[PX(1240),PZ(600)],
    [PX(560),PZ(800)],[PX(170),PZ(1150)],[PX(1480),PZ(1180)],[PX(1200),PZ(1180)],
    [PX(1610),PZ(300)],[PX(1720),PZ(340)],[PX(1630),PZ(430)],[PX(1710),PZ(540)]
  ];
  // 低模树/灌木已由下方 AI 绘本风 billboard 取代，不再创建 3D 硬几何，避免风格割裂。
  // TREES 数组保留为桂花树的摆放坐标。
  if (!GHIBLI) {  // 吉卜力模式去掉低模草点球，避免与水彩树风格冲突
    for (var i = 0; i < 8; i++) {
      var px = Math.random() * WPX, pz = Math.random() * HPX;
      // 保留极少量近地草点做地面过渡，其余交给 AI 素材
      if (i % 2 === 0) {
        var b = new THREE.Mesh(new THREE.IcosahedronGeometry(3 + Math.random() * 4, 0), M.l2);
        b.position.set(px, 3, pz); b.castShadow = true; mainWorld.add(b);
      }
    }
  }

  /* ---------- 竹林 ----------
     低模竹竿已全部由 AI 透明底竹子 billboard 取代（见下方 placeNature），不再创建。 */

  /* ---------- AI 生成自然素材（透明底 billboard） ----------
     参考视频号里 Pure Nature 2 : Asian Valley 的竹林/山谷/田园氛围，
     用本项目自生成的 4 张透明底素材重做，授权干净、风格统一。
     加载完必须 needsUpdate，否则 Three.js 不会把像素上传到 GPU（之前角色踩过这个坑）。 */
  var NATURE_KEYS = ['bamboo', 'osmanthus', 'ferns', 'rocks'];
  var natureLoaded = {};
  var natureAspect = {};
  var naturePlaced = false;
  function natureBillboard(key, wx, wz, worldH) {
    var tex = natureLoaded[key];
    if (!tex) return;
    var planeH = spriteH(worldH), aspect = natureAspect[key] || 1;
    var m = new THREE.Mesh(
      new THREE.PlaneGeometry(planeH * aspect, planeH),
      new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: .08, side: THREE.DoubleSide })
    );
    m.position.set(wx, planeH / 2, wz);
    m.userData.nature = true;
    m.userData.natureKey = key;
    m.userData.worldH = worldH;
    m.userData.h = planeH;
    // 固定世界锚点：faceSprite 每帧按锚点重算位置，若用当前 position 当锚点会逐帧累加 camUp*half，面片会持续上升飞离地面。
    m.userData.ax = wx; m.userData.az = wz;
    m.userData.baseOffset = 0;    // 自然素材底边贴地
    mainWorld.add(m);
    billboards.push(m);   // 复用建筑 billboard 的绕 Y 转向相机逻辑
  }
  // 点到线段距离：用于让蕨类/岩石避开石板路
  function distToSeg(px, pz, ax, az, bx, bz) {
    var dx = bx - ax, dz = bz - az;
    var t = ((px - ax) * dx + (pz - az) * dz) / Math.max(1, dx * dx + dz * dz);
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
  }
  var ROADS = [
    [[PX(270), PZ(680)], [PX(1530), PZ(680)]],
    [[PX(900), PZ(240)], [PX(900), PZ(1090)]],
    [[PX(350), PZ(470)], [PX(1450), PZ(470)]],
    [[PX(350), PZ(885)], [PX(1450), PZ(885)]],
    [[PX(560), PZ(300)], [PX(560), PZ(1030)]],
    [[PX(1240), PZ(300)], [PX(1240), PZ(1030)]],
    [[WALL_R, PZ(665)], [63 * T, 29 * T]]
  ];
  function onRoad(x, z, pad) {
    for (var r = 0; r < ROADS.length; r++) {
      var seg = ROADS[r];
      for (var i = 0; i < seg.length - 1; i++) {
        if (distToSeg(x, z, seg[i][0], seg[i][1], seg[i+1][0], seg[i+1][1]) < pad) return true;
      }
    }
    return false;
  }
  function placeNature() {
    if (naturePlaced) return;
    for (var i = 0; i < NATURE_KEYS.length; i++) if (!natureLoaded[NATURE_KEYS[i]]) return;
    naturePlaced = true;
    // 竹林：城外西侧（规划图 x60~240, y280~690）
    for (var i = 0; i < 22; i++) {
      natureBillboard('bamboo', PX(60 + Math.random() * 180), PZ(280 + Math.random() * 410),
        W.bamboo * (1 + Math.random() * VAR.bambooRand));
    }
    // 桂花树：按规划图的行道树/园林/野外林地坐标
    TREES.forEach(function (p, i) {
      natureBillboard('osmanthus', p[0], p[1], W.tree * (1 + (i % 4) * VAR.treeStep));
    });
    // 蕨丛：城外草地，避开石板路
    for (var i = 0, tries = 0; i < 46 && tries < 500; tries++) {
      var fx = Math.random() * WPX, fz = Math.random() * HPX;
      if (fx > WALL_L && fx < WALL_R && fz > WALL_T && fz < WALL_B) continue;
      if (onRoad(fx, fz, 26)) continue;
      natureBillboard('ferns', fx, fz, W.fern * (1 + Math.random() * VAR.fernRand)); i++;
    }
    // 岩石：园林水池边、田埂、竹林口
    [[1360, 420], [1420, 340], [160, 1000], [220, 980], [220, 480],
     [150, 620], [1620, 540], [170, 340]].forEach(function (p, i) {
      natureBillboard('rocks', PX(p[0]), PZ(p[1]), W.rock * (1 + (i % 3) * VAR.rockStep));
    });
  }
  NATURE_KEYS.forEach(function (key) {
    var img = new Image();
    img.onload = function () {
      var cr = cropAlpha(img, 20);
      var tex = new THREE.Texture(cr.image);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;   // 关键：上传像素到 GPU
      natureLoaded[key] = tex;
      natureAspect[key] = cr.aspect;
      placeNature();
      renderWorld();
    };
    img.onerror = function () { console.warn('[nature] asset failed: ' + key); };
    img.src = 'assets/nature/' + key + '.png';
  });

  /* ---------- 吉卜力素材异步加载（仅样板模式） ---------- */
  var ghibliReady = [];
  if (GHIBLI) {
    // 天空云层：单独加载，贴到相机面片
    var skyImg = new Image();
    skyImg.onload = function () {
      var st = new THREE.Texture(skyImg);
      st.colorSpace = THREE.SRGBColorSpace;
      st.needsUpdate = true;
      if (ghibliSky) {
        ghibliSky.material.map = st;
        ghibliSky.material.needsUpdate = true;
      }
    };
    skyImg.onerror = function () { console.warn('[ghibli] sky failed'); };
    skyImg.src = 'assets/ghibli/sky.jpg';

    ['house', 'hero', 'tree'].forEach(function (key) {
      var img = new Image();
      img.onload = function () {
        var tex = new THREE.Texture(img);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        GHIBLI_TEXTURES[key] = tex;
        applyGhibliTextures();
        renderWorld();
      };
      img.onerror = function () { console.warn('[ghibli] asset failed: ' + key); };
      img.src = 'assets/ghibli/' + key + '.png';
      ghibliReady.push(key);
    });
    // 建筑变体：3 种不同造型，按 houseType 分配（type0 用原 house）
    ['house1', 'house2', 'house3'].forEach(function (key) {
      var img = new Image();
      img.onload = function () {
        var tex = new THREE.Texture(img);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        GHIBLI_TEXTURES[key] = tex;
        applyGhibliTextures();
        renderWorld();
      };
      img.onerror = function () { console.warn('[ghibli] house variant failed: ' + key); };
      img.src = 'assets/ghibli/houses/' + key + '.png';
    });
    // 角色三视角（真实背面/侧面），加载齐后重建 8 方向帧
    ['front', 'back', 'side'].forEach(function (view) {
      var img = new Image();
      img.onload = function () {
        var tex = new THREE.Texture(img);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        GH_VIEWS[view] = tex;
        if (GH_VIEWS.front && GH_VIEWS.back && GH_VIEWS.side) rebuildGhibliHero();
      };
      img.onerror = function () { console.warn('[ghibli] hero view failed: ' + view); };
      img.src = 'assets/ghibli/views/' + view + '.png';
    });
  }

  /* ---------- 园林水池 / 南侧河流与桥 / 城外农田 ---------- */
  var pond = new THREE.Mesh(new THREE.CircleGeometry(84 * PLAN_S, 32), tileMat('water', 4, 4));
  pond.rotation.x = -Math.PI / 2; pond.scale.y = .52;
  pond.position.set(PX(1360), 1.5, PZ(390));
  mainWorld.add(pond);
  var pondRing = new THREE.Mesh(new THREE.RingGeometry(84 * PLAN_S, 96 * PLAN_S, 32), tileMat('stone', 5, 1));
  pondRing.rotation.x = -Math.PI / 2; pondRing.scale.y = .52;
  pondRing.position.set(PX(1360), 1.6, PZ(390));
  mainWorld.add(pondRing);
  // 南侧河流（规划图 y≈1150, x280~1520）
  var riverW = (1520 - 280) * PLAN_S, riverD = 84 * PLAN_S;
  var riverBed = new THREE.Mesh(new THREE.PlaneGeometry(riverW + 8, riverD + 8), tileMat('stone', 20, 2));
  riverBed.rotation.x = -Math.PI / 2; riverBed.position.set(PX(900), 1.35, PZ(1150)); mainWorld.add(riverBed);
  var river = new THREE.Mesh(new THREE.PlaneGeometry(riverW, riverD), tileMat('water', 20, 2));
  river.rotation.x = -Math.PI / 2; river.position.set(PX(900), 1.45, PZ(1150)); mainWorld.add(river);
  // 南门木桥
  var bridge = new THREE.Group(); bridge.position.set(PX(900), 0, PZ(1150));
  boxPart(bridge, 108 * PLAN_S, 3, 82 * PLAN_S, pc('wood'), 0, 2.2, 0);
  for (var bi = -3; bi <= 3; bi++) {
    boxPart(bridge, 108 * PLAN_S + 1, .6, 1.2, pc('woodDark'), 0, 3.9, bi * 4.2);
  }
  [-1, 1].forEach(function (s) {
    boxPart(bridge, 108 * PLAN_S, 4, 2, pc('woodDark'), 0, 5, s * 16);
  });
  mainWorld.add(bridge);
  // 城外西南农田（规划图 x60~260, y1010~1240）
  for (var fr = 0; fr < 5; fr++) {
    for (var fc = 0; fc < 4; fc++) {
      var fx = PX(72 + fc * 46), fz = PZ(1022 + fr * 43);
      var bed = new THREE.Mesh(new THREE.BoxGeometry(40 * PLAN_S, 1.6, 36 * PLAN_S), tileMat('dirt', 2, 2));
      bed.position.set(fx, 1.4, fz); mainWorld.add(bed);
      var crop = new THREE.Mesh(new THREE.BoxGeometry(34 * PLAN_S, 1.2, 26 * PLAN_S), tileMat('farm', 2, 2));
      crop.position.set(fx, 2.6, fz); mainWorld.add(crop);
    }
  }
  // 出生点旗标（南门内侧）
  var spawnFlag = new THREE.Group(); spawnFlag.position.set(PX(900), 0, PZ(1024));
  boxPart(spawnFlag, 1.8, 18, 1.8, pc('woodDark'), 0, 9, 0);
  boxPart(spawnFlag, 10, 6, 1.2, pc('waterLight'), 5, 15, 0);
  boxPart(spawnFlag, 14, 1.2, 14, pc('gold'), 0, 1.2, 0);
  mainWorld.add(spawnFlag);

  /* ---------- 2D 虫子精灵（billboard，场景里飞） ---------- */
  function bugTexture(kind) {
    var c = document.createElement('canvas'); c.width = 64; c.height = 64;
    var x = c.getContext('2d');
    if (kind === 0) { // 蝴蝶
      x.fillStyle = '#e98fb0'; x.beginPath(); x.ellipse(22, 30, 12, 16, -.4, 0, Math.PI * 2); x.ellipse(42, 30, 12, 16, .4, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#f7d1e0'; x.beginPath(); x.ellipse(22, 30, 5, 8, -.4, 0, Math.PI * 2); x.ellipse(42, 30, 5, 8, .4, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#4a3b32'; x.fillRect(30, 22, 4, 24);
    } else if (kind === 1) { // 瓢虫
      x.fillStyle = '#e2574e'; x.beginPath(); x.arc(32, 34, 18, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#33251f'; x.fillRect(30, 18, 4, 32); x.beginPath(); x.arc(32, 18, 7, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#33251f'; [[24,32],[40,32],[26,44],[38,44]].forEach(function(p){x.beginPath();x.arc(p[0],p[1],3,0,Math.PI*2);x.fill();});
    } else { // 蜻蜓
      x.strokeStyle = '#5aa8c8'; x.lineWidth = 3;
      [[10,20],[10,44],[54,20],[54,44]].forEach(function(p){x.beginPath();x.moveTo(32,32);x.lineTo(p[0],p[1]);x.stroke();});
      x.fillStyle = '#6fc4d8'; x.beginPath(); x.ellipse(32, 34, 5, 18, 0, 0, Math.PI * 2); x.fill();
    }
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  var bugs = [];
  for (var i = 0; i < 14; i++) {
    var kind = i % 3;
    var bugTex = bugTexture(kind);
    var bugH = spriteH(W.bug), bugAspect = cropAlpha(bugTex.image, 16).aspect;
    var m = new THREE.Mesh(new THREE.PlaneGeometry(bugH * bugAspect, bugH),
      new THREE.MeshLambertMaterial({ map: bugTex, transparent: true, alphaTest: .3, side: THREE.DoubleSide }));
    m.userData.worldH = W.bug; m.userData.h = bugH;
    var home = { x: (10 + Math.random() * 68) * T, z: (8 + Math.random() * 46) * T };
    m.position.set(home.x, 16 + Math.random() * 14, home.z);
    mainWorld.add(m);
    bugs.push({ mesh: m, home: home, phase: Math.random() * Math.PI * 2, sp: .4 + Math.random() * .5 });
  }

  /* ---------- 玩家角色：第三人称采虫少年（背影精灵） ---------- */
  function heroTexture() {
    var c = document.createElement('canvas'); c.width = 96; c.height = 128;
    var x = c.getContext('2d');
    // 腿
    x.fillStyle = '#465989'; x.fillRect(32, 94, 13, 26); x.fillRect(52, 94, 13, 26);
    x.fillStyle = '#5a3d28'; x.fillRect(29, 117, 17, 9); x.fillRect(51, 117, 17, 9);
    // 手臂
    x.fillStyle = '#5f97c8'; x.fillRect(19, 62, 9, 30); x.fillRect(69, 62, 9, 30);
    // 身体（背影外套）
    x.fillStyle = '#6fa8d6';
    x.beginPath(); x.moveTo(25, 58); x.lineTo(71, 58); x.lineTo(75, 98); x.lineTo(21, 98); x.closePath(); x.fill();
    // 竹篓（背在身上）
    x.fillStyle = '#bd935e'; x.fillRect(32, 66, 32, 28);
    x.strokeStyle = '#8a6638'; x.lineWidth = 2;
    for (var i = 0; i < 4; i++) { x.beginPath(); x.moveTo(32, 66 + i * 7); x.lineTo(64, 66 + i * 7); x.stroke(); }
    for (var j = 0; j < 3; j++) { x.beginPath(); x.moveTo(32 + j * 8, 66); x.lineTo(32 + j * 8, 94); x.stroke(); }
    // 头 + 后脑头发
    x.fillStyle = '#f2cba2'; x.beginPath(); x.arc(48, 42, 15, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#4a3526'; x.beginPath(); x.arc(48, 39, 15, Math.PI, Math.PI * 2); x.fill();
    // 草帽（从后看）
    x.fillStyle = '#e6c67f'; x.beginPath(); x.ellipse(48, 31, 30, 9, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#d8b36d'; x.beginPath(); x.ellipse(48, 25, 17, 12, 0, Math.PI, Math.PI * 2); x.fill();
    x.fillStyle = '#a8824a'; x.fillRect(30, 30, 36, 3);
    // 捕虫网（右手举起）
    x.strokeStyle = '#8a6638'; x.lineWidth = 3; x.beginPath(); x.moveTo(75, 86); x.lineTo(88, 40); x.stroke();
    x.strokeStyle = '#cfe0e6'; x.lineWidth = 2; x.beginPath(); x.arc(88, 32, 10, 0, Math.PI * 2); x.stroke();
    // 若配置了内嵌像素数据（AI 角色图），同步绘制覆盖简笔画——不走异步 Image，保证可靠显示
    var HP = window.HERO_PIXELS;
    if (HP && HP.rgba) {
      try {
        var bin = atob(HP.rgba);
        var arr = new Uint8ClampedArray(bin.length);
        for (var k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
        x.clearRect(0, 0, c.width, c.height);
        x.putImageData(new ImageData(arr, HP.w, HP.h), 0, 0);
      } catch (e) { /* 数据异常则保留简笔画 */ }
    }
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  /* ---------- 角色：8 方向精灵 + 每方向 4 帧走路 ----------
     方向以「相对相机」定义，index:
       0 front(朝镜头) 1 frontR 2 right 3 backR 4 back(背对)
       5 backL 6 left 7 frontL
     每方向用内嵌 RGBA 同步解码成 canvas，程序化做抬腿帧，可靠显示。 */
  var DIR_KEYS = ['front', 'frontR', 'right', 'backR', 'back', 'backL', 'left', 'frontL'];

  function rgbaToCanvas(entry) {
    var c = document.createElement('canvas');
    c.width = entry.w; c.height = entry.h;
    var x = c.getContext('2d', { willReadFrequently: true });
    try {
      var bin = atob(entry.rgba), arr = new Uint8ClampedArray(bin.length);
      for (var k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
      x.putImageData(new ImageData(arr, entry.w, entry.h), 0, 0);
    } catch (e) { }
    return c;
  }

  // 4 帧：0 站立 / 1 左步 / 2 站立 / 3 右步（下半身压缩 + 左右错位模拟迈步）
  function makeWalkFrames(base) {
    var W = base.width, H = base.height;
    var legY = Math.round(H * 0.74), legH = H - legY;
    var frames = [];
    for (var f = 0; f < 4; f++) {
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      var x = cv.getContext('2d');
      if (f === 0 || f === 2) {
        x.drawImage(base, 0, 0);
      } else {
        x.drawImage(base, 0, 0, W, legY, 0, 0, W, legY);
        var newH = Math.max(4, legH - Math.round(legH * 0.22));
        var off = f === 1 ? 3 : -3;
        x.drawImage(base, 0, legY, W, legH, off, legY, W, newH);
      }
      var t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      frames.push(t);
    }
    return frames;
  }

  var heroDirFrames = {};
  var VIEWS = window.HERO_VIEWS;
  DIR_KEYS.forEach(function (k) {
    if (VIEWS && VIEWS[k]) heroDirFrames[k] = makeWalkFrames(rgbaToCanvas(VIEWS[k]));
  });
  // 回退：没有多视角数据时，用旧背影像素铺满 8 方向
  if (!Object.keys(heroDirFrames).length) {
    var fb = document.createElement('canvas'); fb.width = 96; fb.height = 128;
    var fx = fb.getContext('2d', { willReadFrequently: true });
    var HP = window.HERO_PIXELS;
    if (HP && HP.rgba) {
      try {
        var bin = atob(HP.rgba), arr = new Uint8ClampedArray(bin.length);
        for (var k2 = 0; k2 < bin.length; k2++) arr[k2] = bin.charCodeAt(k2);
        fx.putImageData(new ImageData(arr, HP.w, HP.h), 0, 0);
      } catch (e) { }
    }
    var fbFrames = makeWalkFrames(fb);
    DIR_KEYS.forEach(function (k) { heroDirFrames[k] = fbFrames; });
  }

  /* ---------- 吉卜力素材替换（加载完调用） ---------- */
  // 8 方向用三张真实视角图（front/back/side）映射，斜向靠镜像补齐：
  //   front=正面  frontR/frontL=正面镜像  right=右侧面  left=右侧面镜像
  //   back=背面   backR/backL=背面镜像
  // 三张图已统一高度、脚底对齐，切换方向不会忽高忽低。
  var GH_VIEWS = { front: null, back: null, side: null };
  function ghibliHeroBuild() {
    var refs = ['front', 'back', 'side'].map(function (v) { return GH_VIEWS[v]; }).filter(Boolean);
    if (!refs.length && GHIBLI_TEXTURES.hero) refs = [GHIBLI_TEXTURES.hero];
    if (!refs.length) return null;
    // 先按可见主体裁透明边，再以三视角中最大可见高度统一基准，保证同高、脚底对齐、不拉伸
    var crops = refs.map(function (t) { return cropAlpha(t.image, 20); });
    var maxH = Math.max.apply(null, crops.map(function (c) { return c.image.height; }));
    var maxW = Math.max.apply(null, crops.map(function (c) { return c.image.width; }));
    var H0 = 200, k = H0 / maxH;
    var W0 = Math.max(1, Math.round(maxW * k));
    function makeSrc(img, mirror) {
      var cr = cropAlpha(img, 20);
      var w = Math.max(1, Math.round(cr.image.width * k));
      var h = Math.max(1, Math.round(cr.image.height * k));
      var c = document.createElement('canvas');
      c.width = W0; c.height = H0;
      var x = c.getContext('2d', { willReadFrequently: true });
      var dx = Math.round((W0 - w) / 2), dy = H0 - h;
      x.save();
      if (mirror) { x.translate(W0, 0); x.scale(-1, 1); dx = W0 - dx - w; }
      x.drawImage(cr.image, dx, dy, w, h);
      x.restore();
      return c;
    }
    var full = GH_VIEWS.front && GH_VIEWS.back && GH_VIEWS.side;
    var SRC;
    if (full) {
      var f = GH_VIEWS.front.image, b = GH_VIEWS.back.image, s = GH_VIEWS.side.image;
      SRC = {
        front: makeSrc(f, false), frontR: makeSrc(f, true),  frontL: makeSrc(f, false),
        right: makeSrc(s, false), left:   makeSrc(s, true),
        back:  makeSrc(b, false), backR:  makeSrc(b, true),  backL: makeSrc(b, false)
      };
    } else {
      // 三视角未齐：单图回退（背面方向做镜像），保证加载过程中也有角色
      var img = refs[0].image, fb = {};
      DIR_KEYS.forEach(function (key) { fb[key] = makeSrc(img, /^back/.test(key)); });
      SRC = fb;
    }
    var frames = {};
    DIR_KEYS.forEach(function (key) { frames[key] = makeWalkFrames(SRC[key]); });
    return { frames: frames, aspect: W0 / H0 };
  }
  function rebuildGhibliHero() {
    if (!GHIBLI) return;
    var built = ghibliHeroBuild();
    if (!built) return;
    DIR_KEYS.forEach(function (k) { heroDirFrames[k] = built.frames[k]; });
    var ch = spriteH(W.human);
    hero.geometry.dispose();
    hero.geometry = new THREE.PlaneGeometry(ch * built.aspect, ch);
    hero.material.map = heroDirFrames[DIR_KEYS[heroDir]][0];
    hero.material.alphaTest = .05;
    hero.material.needsUpdate = true;
    hero.userData.ghibli = true;
    hero.userData.worldH = W.human;
    hero.userData.h = ch;
    HERO_H = ch; HERO_ANKLE = ch / 2;
  }
  var ghibliTreeCrop = null;
  function applyGhibliTextures() {
    if (!GHIBLI) return;
    // 建筑已统一走程序化 3D 几何体，不再被水彩贴图覆盖；其余树/角色维持原逻辑。
    // 桂花树：tree.png 替换，按可见主体归一化，高度仍严格取 SCALE.world.tree
    var tTex = GHIBLI_TEXTURES.tree;
    if (tTex) {
      if (!ghibliTreeCrop) {
        var cr = cropAlpha(tTex.image, 20);
        ghibliTreeCrop = { tex: new THREE.Texture(cr.image), aspect: cr.aspect };
        ghibliTreeCrop.tex.colorSpace = THREE.SRGBColorSpace;
        ghibliTreeCrop.tex.needsUpdate = true;
      }
      billboards.forEach(function (m) {
        if (m.userData.natureKey !== 'osmanthus') return;
        var planeH = spriteH(m.userData.worldH);
        m.geometry.dispose();
        m.geometry = new THREE.PlaneGeometry(planeH * ghibliTreeCrop.aspect, planeH);
        m.userData.h = planeH;
        m.material.map = ghibliTreeCrop.tex;
        m.material.alphaTest = .12;
        m.material.needsUpdate = true;
      });
    }
    // 角色：先按已有视角建帧（单图回退），三视角齐后会自动再升级
    if (GHIBLI_TEXTURES.hero || GH_VIEWS.front) rebuildGhibliHero();
  }

  var HERO_H = spriteH(W.human);
  var hero0 = heroDirFrames.back && heroDirFrames.back[0];
  var heroAspect0 = hero0 && hero0.image ? hero0.image.width / hero0.image.height : 1;
  var hero = new THREE.Mesh(new THREE.PlaneGeometry(HERO_H * heroAspect0, HERO_H),
    new THREE.MeshBasicMaterial({ map: hero0, transparent: true, alphaTest: .02, side: THREE.DoubleSide }));
  hero.renderOrder = 5;
  hero.userData.worldH = W.human;
  hero.userData.h = HERO_H;
  scene.add(hero);
  var HERO_ANKLE = HERO_H / 2;   // 贴图中心离地高度 = 半身高，保证脚踩地
  var player = { x: WPX / 2, z: HPX / 2 };
  var moveTarget = null;         // 点击地面目标 {x,z}
  var heroDir = 4;               // 默认背对镜头
  var walkPhase = 0;

  /* ---------- 虚拟摇杆（触屏移动角色） ---------- */
  // stick 为归一化方向 {x,y}：x 右为正，y 上为正（推上=往画面深处走，相对镜头）。
  var stick = { x: 0, y: 0, active: false };
  function stickAxis() {
    if (!stick.active) return { x: 0, z: 0, mag: 0 };
    // 与点击移动共用一套「相对镜头」方向基：
    //   镜头前方(往画面里) = (-sin az, -cos az)；镜头右 = (cos az, -sin az)
    var fx = -Math.sin(azimuth), fz = -Math.cos(azimuth);
    var rx = Math.cos(azimuth), rz = -Math.sin(azimuth);
    var dx = fx * stick.y + rx * stick.x;
    var dz = fz * stick.y + rz * stick.x;
    var len = Math.sqrt(dx * dx + dz * dz) || 1;
    var mag = Math.min(1, Math.sqrt(stick.x * stick.x + stick.y * stick.y)); // 轻推慢走
    return { x: dx / len, z: dz / len, mag: mag };
  }
  function resetStick() { stick.x = stick.y = 0; stick.active = false; }

  // 按世界移动方向(dx,dz)算出相对镜头的 8 方向 index
  function faceMove(dx, dz) {
    var moveAng = Math.atan2(dx, dz);   // 朝向角：以 +Z 为 0
    var delta = moveAng - azimuth;      // 相对「朝向相机」方向的夹角
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    heroDir = ((Math.round(delta / (Math.PI / 4)) % 8) + 8) % 8;
  }
  // 镜头焦点平滑跟随角色（点击移动 / 摇杆共用）
  function followPlayer() {
    var fx = cam.x + cam.w / 2, fz = cam.y + cam.h / 2;
    var lerpX = fx + (player.x - fx) * 0.08;
    var lerpZ = fz + (player.z - fz) * 0.08;
    cam.x = lerpX - cam.w / 2; cam.y = lerpZ - cam.h / 2;
    clampCam();
    updateCamera();
  }

  /* ---------- 采集点 PIN 位置（与旧版一致） ---------- */
  var PIN_POS = {
    caiyuan: { x: PX(160), y: PZ(1120) },   // 城外西南农田
    daotian: { x: PX(120), y: PZ(1200) },   // 农田南侧
    laoqiang: { x: PX(300), y: PZ(300) },   // 西北城墙根
    chitang: { x: PX(1360), y: PZ(390) },   // 东北园林水池
    guanmu: { x: PX(1660), y: PZ(380) }     // 城外东侧野外林地
  };
  // 采集点地面光环
  var pinRings = [];
  Object.keys(PIN_POS).forEach(function (id) {
    var p = PIN_POS[id];
    var ring = new THREE.Mesh(new THREE.RingGeometry(20, 26, 20),
      new THREE.MeshBasicMaterial({ color: 0xfff3c8, transparent: true, opacity: .55, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, 2, p.y);
    mainWorld.add(ring); pinRings.push(ring);
  });

  /* ---------- 独立副本地图（用户明确要求：不复用主场景地图） ----------
     三张副本各自有独立的地面、边界与装饰，进副本时 mainWorld 整层隐藏，
     只显示当前副本地图 + 玩家 + 战斗实体，视觉上就是另一张图。
     所有几何体程序化生成，不依赖外部素材，单文件版可直接运行。 */
  var DG_THEMES = {
    shui: { name: '荷塘秘境', center: { x: 22 * T, z: 43 * T }, half: { x: 18 * T, z: 16 * T },
            ground: 0x6fae9b, wall: 0x4d8172, sky: 0xbfdcd2, fog: 0xa9ccc2, accent: 0x8fd6e8, kind: 'water' },
    shan: { name: '幽篁竹海', center: { x: 44 * T, z: 16 * T }, half: { x: 18 * T, z: 16 * T },
            ground: 0x6d9a5f, wall: 0x4a7040, sky: 0xc4ddb4, fog: 0xb0cda2, accent: 0xa5d68a, kind: 'bamboo' },
    tian: { name: '金穗麦田', center: { x: 66 * T, z: 43 * T }, half: { x: 18 * T, z: 16 * T },
            ground: 0xc9b268, wall: 0x9c8342, sky: 0xf0e2b8, fog: 0xe8dcae, accent: 0xffd95e, kind: 'field' }
  };

  function buildDungeonMap(id, th) {
    var g = new THREE.Group(); g.visible = false;
    var W = th.half.x * 2, H = th.half.z * 2;
    // 独立地面：轻微起伏，主题色
    var geo = new THREE.PlaneGeometry(W, H, 20, 16); geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position;
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, Math.sin(x * .02) * Math.cos(z * .018) * 2.2);
    }
    geo.computeVertexNormals();
    var floor = new THREE.Mesh(geo, lam(th.ground)); floor.receiveShadow = true; g.add(floor);
    // 四周矮墙：明确副本边界，防止走出地图观感
    var wallMat = lam(th.wall);
    var wt = 2.2 * T, wh = 8 * T * 0.5;
    [[0, -H / 2, W + wt, wt], [0, H / 2, W + wt, wt], [-W / 2, 0, wt, H], [W / 2, 0, wt, H]].forEach(function (w) {
      var box = new THREE.Mesh(new THREE.BoxGeometry(w[2], wh * 2, w[3]), wallMat);
      box.position.set(w[0], wh, w[1]); box.castShadow = true; box.receiveShadow = true; g.add(box);
    });
    // 主题装饰
    if (th.kind === 'water') {
      // 荷叶水面 + 芦苇 + 荷花
      var water = new THREE.Mesh(new THREE.CircleGeometry(11 * T, 28),
        lam(0x5fa9c4, { transparent: true, opacity: .82 }));
      water.rotation.x = -Math.PI / 2; water.position.set(-7 * T, 1.2, -4 * T); g.add(water);
      for (var a = 0; a < 16; a++) {
        var ang = a / 16 * Math.PI * 2, rr = (5 + Math.random() * 5) * T;
        var pad = new THREE.Mesh(new THREE.CircleGeometry((.9 + Math.random() * .7) * T, 12), lam(0x69a86a));
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(-7 * T + Math.cos(ang) * rr, 1.6, -4 * T + Math.sin(ang) * rr); g.add(pad);
      }
      for (var b = 0; b < 10; b++) {
        var reed = new THREE.Mesh(new THREE.CylinderGeometry(.12 * T, .2 * T, (3 + Math.random() * 3) * T, 5), lam(0x7ba85c));
        reed.position.set((Math.random() - .5) * W * .8, 2 * T, (Math.random() - .5) * H * .8); g.add(reed);
      }
    } else if (th.kind === 'bamboo') {
      // 竹林：成簇竹竿 + 竹叶球（避开中心出生点，控制高度不遮挡视角）
      for (var c = 0; c < 22; c++) {
        var bx = (Math.random() - .5) * W * .82, bz = (Math.random() - .5) * H * .82;
        if (Math.abs(bx) < 6 * T && Math.abs(bz) < 6 * T) continue;   // 中心留空给玩家
        var bh = (2.2 + Math.random() * 2) * T;
        var stalk = new THREE.Mesh(new THREE.CylinderGeometry(.22 * T, .3 * T, bh, 6), lam(0x6f9c4a));
        stalk.position.set(bx, bh / 2, bz); g.add(stalk);
        var crown = new THREE.Mesh(new THREE.IcosahedronGeometry((.8 + Math.random() * .5) * T, 0), lam(0x86b862));
        crown.position.set(bx, bh, bz); g.add(crown);
      }
    } else {
      // 麦田：成行麦穗 + 草垛（中心留空，高度压低）
      for (var r = 0; r < 6; r++) {
        for (var s = 0; s < 8; s++) {
          var wx = (-7 + s * 1.9) * T, wz = (-5.5 + r * 2.2) * T;
          if (Math.abs(wx) < 5 * T && Math.abs(wz) < 5 * T) continue;
          var wheat = new THREE.Mesh(new THREE.ConeGeometry(.4 * T, (1.1 + Math.random() * .6) * T, 5), lam(0xe0c25c));
          wheat.position.set(wx, .7 * T, wz); g.add(wheat);
        }
      }
      for (var h = 0; h < 3; h++) {
        var hay = new THREE.Mesh(new THREE.ConeGeometry(1.4 * T, 2 * T, 8), lam(0xb9984a));
        hay.position.set((h % 2 ? 1 : -1) * 11 * T, 1 * T, (h < 2 ? -1 : 1) * 9 * T); g.add(hay);
      }
    }
    // 回城传送门：副本内显眼光环（提示可返回主城）
    var portal = new THREE.Mesh(new THREE.RingGeometry(2.6 * T, 3.2 * T, 24),
      new THREE.MeshBasicMaterial({ color: th.accent, transparent: true, opacity: .75, side: THREE.DoubleSide }));
    portal.rotation.x = -Math.PI / 2; portal.position.set(0, 2, 0); g.add(portal);
    g.position.set(th.center.x, 0, th.center.z);
    dungeonWorld.add(g);
    dungeonMaps[id] = { group: g, theme: th, portal: portal };
  }

  // 进出副本：切换整层显隐，玩家瞬移到对应副本地图中心
  function enterDungeonScene(id) {
    var dm = dungeonMaps[id]; if (!dm) return null;
    dungeonActive = id;
    mainWorld.visible = false;
    Object.keys(dungeonMaps).forEach(function (k) { dungeonMaps[k].group.visible = (k === id); });
    dungeonWorld.visible = true;
    dungeonTheme = { sky: dm.theme.sky, fog: dm.theme.fog };
    applySkyTone();
    var c = dm.theme.center;
    player.x = c.x; player.z = c.z;
    moveTarget = null; resetStick();
    hero.position.set(player.x, HERO_ANKLE, player.z);
    // 镜头焦点立即对准副本中心（否则停在原主城位置，只看到地图一角）
    cam.x = c.x - cam.w / 2; cam.y = c.z - cam.h / 2;
    sceneEl.classList.add('in-dungeon');
    clampCam(); applyCam();
    return { x: c.x, z: c.z };
  }
  function exitDungeonScene() {
    dungeonActive = null; dungeonTheme = null;
    dungeonWorld.visible = false;
    Object.keys(dungeonMaps).forEach(function (k) { dungeonMaps[k].group.visible = false; });
    mainWorld.visible = true;
    sceneEl.classList.remove('in-dungeon');
    applySkyTone();
  }
  // 玩家坐标夹取：副本内限制在当前地图墙内，主世界用全图范围
  function clampPlayerXZ() {
    if (dungeonActive && dungeonMaps[dungeonActive]) {
      var c = dungeonMaps[dungeonActive].theme.center, h = dungeonMaps[dungeonActive].theme.half;
      player.x = Math.max(c.x - h.x + 2 * T, Math.min(c.x + h.x - 2 * T, player.x));
      player.z = Math.max(c.z - h.z + 2 * T, Math.min(c.z + h.z - 2 * T, player.z));
    } else {
      player.x = Math.max(0, Math.min(WPX, player.x));
      player.z = Math.max(0, Math.min(HPX, player.z));
    }
  }

  /* ---------- 摄像机：第三人称跟随（镜头在角色背后） ---------- */
  // PITCH / fov 由 SCALE.camera 唯一定义，面片高度由 SCALE.spriteHeight() 换算
  var azimuth = Math.PI / 4;         // 镜头绕角色的水平方位，可旋转
  var camDist = 300;                 // 由 cam.w 换算
  var target = new THREE.Vector3(WPX / 2, 0, HPX / 2);

  /* ---------- 面片朝向：整体对齐相机成像平面 ----------
     传入的 h 是已由 SCALE.spriteHeight(worldH) 换算的平面长度（沿 camera.up），
     与真 3D 建筑的世界 Y 高度在屏幕投影上完全等价；底边按相机 up 推回世界锚点。 */
  var _camUp = new THREE.Vector3();
  function faceSprite(obj, x, z, h, baseOffset, extraY) {
    _camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
    var half = h / 2;
    obj.quaternion.copy(camera.quaternion);
    obj.position.set(
      x + _camUp.x * half,
      (baseOffset || 0) + _camUp.y * half + (extraY || 0),
      z + _camUp.z * half
    );
  }

  function updateCamera() {
    // 镜头焦点 = 全局 cam 视口中心（拖动/导航只改这里，角色不跟着滑）。
    // 角色 player 是独立世界坐标；点击移动时由 loop 把 cam 焦点平滑跟随过去。
    var fx = cam.x + cam.w / 2, fz = cam.y + cam.h / 2;

    var d = cam.w * 0.82;
    camDist = d;
    // 雾距离跟随相机：焦点附近始终清晰，只有远处才渐隐入天空。
    // 固定雾距在第三人称缩放下会失效——拉高后整片地面落进雾区被刷白。
    // 雾天(wxFogFog→1)把雾大幅拉近，营造能见度下降的场景氛围。
    scene.fog.near = d + 120 - d * .85 * wxNow.fog;
    scene.fog.far = (Math.min(d + 900, 1360)) - d * .55 * wxNow.fog;
    camera.position.set(
      fx + d * Math.cos(PITCH) * Math.sin(azimuth),
      d * Math.sin(PITCH) + 9,
      fz + d * Math.cos(PITCH) * Math.cos(azimuth)
    );
    // 看向焦点前方一点 → 焦点落在画面偏下，前方视野更开阔（第三人称构图）
    var ahead = cam.w * 0.3;
    var look = new THREE.Vector3(
      fx - Math.sin(azimuth) * ahead,
      12,
      fz - Math.cos(azimuth) * ahead
    );
    camera.lookAt(look);
    // 角色也整体朝向相机：不被俯角压扁，旋转时始终保持直立屏幕观感。
    faceSprite(hero, player.x, player.z, HERO_H, 0);
  }

  /* ---------- 面片缩放：自然透视，不做视深补偿 ----------
     历史坑：曾对 billboard 加 s = d/ref 视深补偿，想让屏幕尺寸恒定。但补偿与透视叠加后被
     clamp 扭曲，出现「远的树被放大、近的树被缩小」的反向拉扯（实测近处 scale 1.55、远处 0.73），
     玩家走近树反而变小、走远反而变大，非常反直觉。
     现在房子已是真 3D、主角也不补偿；剩下的 billboard 全是树/草/竹子等自然植被，
     本就该遵循近大远小的自然透视。这里只恢复基准尺寸并让面片朝向相机，不做任何深度缩放。 */
  var _camFwd = new THREE.Vector3(), _camTmp = new THREE.Vector3();
  function viewDepth(x, y, z) {
    _camTmp.set(x, y, z).sub(camera.position);
    return Math.max(1, _camTmp.dot(_camFwd));
  }
  function updateBillboardScale() {
    camera.getWorldDirection(_camFwd);
    for (var i = 0; i < billboards.length; i++) {
      var b = billboards[i];
      if (!b.visible || !b.parent || !b.parent.visible) continue;
      var bs = b.userData.baseScale || { x: 1, y: 1 };
      b.scale.set(bs.x, bs.y, 1);
      faceSprite(b,
        b.userData.ax == null ? b.position.x : b.userData.ax,
        b.userData.az == null ? b.position.z : b.userData.az,
        b.userData.h, b.userData.baseOffset || 0);
    }
  }

  function sizeCanvas() {
    var r = sceneEl.getBoundingClientRect();
    if (!r.width) return;
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix();
  }

  /* ---------- 覆盖 index.html 的场景接口 ---------- */
  function renderWorld() {
    if (!sceneEl.classList.contains('hidden')) renderer.render(scene, camera);
  }
  function applyCam() {
    cam.h = cam.w * (sceneEl.clientHeight / Math.max(1, sceneEl.clientWidth));
    if (cam.h > HPX) cam.h = HPX;
    updateCamera();
    renderWorld();
    positionPins();
    if (typeof updateNPCPositions === 'function') updateNPCPositions();
  }
  function fitCam() {
    sizeCanvas();
    cam.h = cam.w * (sceneEl.clientHeight / Math.max(1, sceneEl.clientWidth));
    if (cam.h > HPX) cam.h = HPX;
    clampCam();
    applyCam();
  }
  function clampCam() {
    // 3D 透视相机下 cam.x/cam.y 是相机焦点偏移（fx=cam.x+cam.w/2, fz=cam.y+cam.h/2），
    // 不是 2D 视口左上角。旧的 [0, WORLD-cam.w] 约束在缩到最小时把 cam.h 顶满世界高度、
    // yLimit=0，焦点被锁死 → 怎么拖都不动（用户反馈）。
    // 改按焦点约束：焦点不得越出世界；并按相机实际可见半径留边，避免看到世界外空白。
    var aspect = (sceneEl.clientWidth && sceneEl.clientHeight)
      ? sceneEl.clientWidth / sceneEl.clientHeight : 1;
    var visHalfH = cam.w * 0.82 * Math.tan(SC.camera.fov * Math.PI / 360);
    var visHalfW = visHalfH * aspect;
    var mx = Math.min(visHalfW * 0.5, WPX / 2 - 1);
    var mz = Math.min(visHalfH * 0.5, HPX / 2 - 1);
    var fx = Math.max(mx, Math.min(WPX - mx, cam.x + cam.w / 2));
    var fz = Math.max(mz, Math.min(HPX - mz, cam.y + cam.h / 2));
    cam.x = fx - cam.w / 2;
    cam.y = fz - cam.h / 2;
  }
  window.applyCam = applyCam;
  window.fitCam = fitCam;
  window.clampCam = clampCam;
  window.buildAll = function () { fitCam(); panTo(AREAS.village.x, AREAS.village.y, false); };

  /* ---------- 采集点 DOM 层（复用旧版样式与点击） ---------- */
  var pinLayer = document.getElementById('hotLayer') || document.createElement('div');
  pinLayer.id = 'hotLayer';
  if (!pinLayer.parentNode) sceneEl.appendChild(pinLayer);
  function buildPins() {
    var html = '';
    CONFIG.spots.forEach(function (sp) {
      var lk = (typeof spotLocked === 'function') && spotLocked(sp);
      // 正常热点（屏幕内）
      html += '<div class="pin' + (lk ? ' locked' : '') + '" data-s="' + sp.id + '">' +
        '<div class="dot">' + (lk ? '🔒' : sp.emoji) + '</div><b>' + sp.name + '</b></div>';
      // 边缘方向标（屏幕外），默认隐藏，由 positionPins 决定显隐
      html += '<div class="edgePin' + (lk ? ' locked' : '') + '" data-s="' + sp.id + '" style="display:none">' +
        '<span class="arw">➤</span><span class="ic">' + (lk ? '🔒' : sp.emoji) + '</span>' +
        '<span class="nm">' + sp.name + '</span><span class="dst"></span></div>';
    });
    pinLayer.innerHTML = html;
    Array.prototype.forEach.call(pinLayer.children, function (el) {
      el.addEventListener('pointerdown', function (e) { e.stopPropagation(); }, true);
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        if (window.__game.input.isClickSuppressed()) return;
        openSpot(el.getAttribute('data-s'));
      });
    });
    positionPins();
  }
  var _v = new THREE.Vector3();
  var _cv = new THREE.Vector3(); // 采集点→相机空间（方向标用）
  // 边缘方向标的离屏距离阈值：超过此距离(世界单位)不再显示，避免箭头铺满屏幕边缘
  var EDGE_MAX_DIST = 1100;
  function positionPins() {
    var r = sceneEl.getBoundingClientRect();
    if (!r.width) return;
    // 相机空间换算依赖 matrixWorldInverse 为最新（lookAt/移动后需显式刷新）
    camera.updateMatrixWorld();
    // 方向标原点用相机实际位置（第三人称相机在角色后上方），不是玩家脚下的镜头焦点。
    // 镜头焦点随角色平滑跟随，若以它为原点，箭头会「围着角色转」；
    // 以相机视点为原点，箭头才反映「从当前镜头看出去，采集点在画面哪个方向」。
    var originX = camera.position.x, originZ = camera.position.z;
    var ca = Math.cos(azimuth), sa = Math.sin(azimuth);
    var pad = 34; // 边缘留白，避免标识贴边被裁
    var children = pinLayer.children, n = children.length, i;
    for (i = 0; i < n; i++) {
      (function (el) {
        var id = el.getAttribute('data-s'), p = PIN_POS[id];
        if (!p) { el.style.display = 'none'; return; }
        var isEdge = el.classList.contains('edgePin');
        _v.set(p.x, 14, p.y).project(camera);
        var sx = (_v.x * .5 + .5) * r.width, sy = (-_v.y * .5 + .5) * r.height;
        var inside = _v.z < 1 && sx > 30 && sx < r.width - 30 && sy > 26 && sy < r.height - 16;
        if (!isEdge) {
          el.style.display = inside ? 'flex' : 'none';
          el.style.left = sx + 'px'; el.style.top = sy + 'px';
          return;
        }
        if (inside) { el.style.display = 'none'; return; }
        // 屏幕外：把采集点变换到相机空间，直接用相机坐标算屏幕方向 —— 真正的"以镜头为准"。
        // 相机空间中 +x=屏幕右、+y=屏幕上、-z=视线正前方，天然含俯角/瞄准偏移，转镜头自动对齐。
        // 不用 project 后的 NDC：点在相机后方时 w<0 会让 NDC 翻转、箭头反向。
        _cv.set(p.x, 14, p.y).applyMatrix4(camera.matrixWorldInverse);
        // 相机空间 +y=屏幕上，而屏幕坐标 y 向下，故取负号
        var dirX = _cv.x, dirY = -_cv.y;
        // 距离仍按地面水平距离显示（相机悬在空中，算斜距会让米数虚高）
        var dx = p.x - originX, dz = p.y - originZ;
        var dist = Math.sqrt(dx * dx + dz * dz);
        if (dist > EDGE_MAX_DIST) { el.style.display = 'none'; return; }
        var L = Math.sqrt(dirX * dirX + dirY * dirY) || 1;
        dirX /= L; dirY /= L;
        // 从屏幕中心朝该方向，求与内缩矩形边界的交点
        var halfW = Math.max(40, r.width / 2 - pad), halfH = Math.max(40, r.height / 2 - pad);
        var tx = Math.abs(dirX) > 1e-4 ? halfW / Math.abs(dirX) : Infinity;
        var ty = Math.abs(dirY) > 1e-4 ? halfH / Math.abs(dirY) : Infinity;
        var t = Math.min(tx, ty);
        var ex = r.width / 2 + dirX * t, ey = r.height / 2 + dirY * t;
        el.style.display = 'flex';
        // 标签以中心定位，需按自身宽高内缩，避免左右/上下边缘被裁掉一半
        var hw = el.offsetWidth / 2, hh = el.offsetHeight / 2;
        ex = Math.max(hw + 4, Math.min(r.width - hw - 4, ex));
        ey = Math.max(hh + 4, Math.min(r.height - hh - 4, ey));
        el.style.left = ex + 'px'; el.style.top = ey + 'px';
        var arw = el.querySelector('.arw');
        if (arw) arw.style.transform = 'rotate(' + (Math.atan2(dirY, dirX) * 180 / Math.PI).toFixed(1) + 'deg)';
        var dst = el.querySelector('.dst');
        if (dst) dst.textContent = Math.round(dist / T) + '米'; // 1格(T)=1米
      })(children[i]);
    }
  }
  window.renderHotspots = buildPins;

  /* ---------- 覆盖 NPC 定位：3D 透视投影，钉在世界坐标上 ----------
     index.html 的 updateNPCPositions() 用旧 2D 正交公式 (n.x-cam.x)*k，
     在第三人称透视相机下完全错位（拖动时像跟着 UI 飘）。
     这里改用与采集点同一套 camera.project，让像素小人真正站在地图位置上。 */
  var _npcV = new THREE.Vector3();
  var NPC_ANCHOR_Y = W.human;   // NPC 脚底锚点抬升 = 1 人高，从唯一标准取
  // NPC 透视缩放基准深度：默认镜头(cam.w=340)下相机到焦点约 280，取整数便于换算
  var NPC_BASE_DEPTH = 280;
  window.updateNPCPositions = function () {
    if (typeof NPCS === 'undefined') return;
    var r = sceneEl.getBoundingClientRect();
    if (!r.width) return;
    var ids = ['npc1', 'npc2', 'npc3'];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]), n = NPCS[i];
      if (!el) continue;
      if (!n) { el.style.display = 'none'; continue; }
      // 像素小人站在地面，脚底锚点取世界 (x, 0, y)，整体抬高半身
      _npcV.set(n.x, NPC_ANCHOR_Y, n.y).project(camera);
      var sx = (_npcV.x * .5 + .5) * r.width, sy = (-_npcV.y * .5 + .5) * r.height;
      var vis = _npcV.z < 1 && sx > -60 && sx < r.width + 60 && sy > -60 && sy < r.height + 40;
      el.style.display = vis ? 'block' : 'none';
      if (!vis) continue;
      // 透视缩放：与场景 3D 物体一致地近大远小。
      // 旧公式 camDist/水平距离 在拉高镜头时 camDist 变大、水平距离几乎不变 → NPC 反而变大。
      // 改用相机到 NPC 的真实视线深度（应用相机逆矩阵后的 -z），拉高远则深度大、缩放小。
      _npcV.set(n.x, NPC_ANCHOR_Y, n.y).applyMatrix4(camera.matrixWorldInverse);
      var viewDepth = Math.max(1, -_npcV.z);
      var sc = Math.max(.42, Math.min(1.9, NPC_BASE_DEPTH / viewDepth));
      el.style.transformOrigin = 'left bottom';
      el.style.left = sx + 'px';
      el.style.top = sy + 'px';
      el.style.transform = 'scale(' + sc.toFixed(3) + ')';
    }
  };

  /* ---------- 交互：拖拽平移（复用 index.html）、右键旋转、双指旋转+捏合、滚轮缩放 ---------- */
  cvs.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  var clickStart = null;
  // 手机端双指手势：两指连线角度变化 → 旋转视角；距离变化 → 缩放。
  // 触屏没有鼠标右键，这是最自然的旋转方式；旋转按钮作为补充。
  var touches = {};            // pointerId -> {x,y}，仅记录触屏
  var pinch = null;            // {ang, dist}，双指基准
  function touchCount() { return Object.keys(touches).length; }
  function pinchInfo() {
    var ids = Object.keys(touches), a = touches[ids[0]], b = touches[ids[1]];
    return { ang: Math.atan2(b.y - a.y, b.x - a.x),
             dist: Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)) };
  }
  function endPinch() {
    if (!pinch) return;
    pinch = null;
    window.__game.input.setPinchRotating(false);
    clickStart = null;           // 双指抬起后不当作点击移动角色
    window.__game.input.suppressClick(250);
  }
  cvs.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'mouse' && e.button !== 2) {
      touches[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (touchCount() >= 2) {
        var pi = pinchInfo();
        pinch = { ang: pi.ang, dist: pi.dist };
        window.__game.input.setPinchRotating(true);     // 通知 #scene 暂停单指拖拽平移
        clickStart = null;
        try { cvs.setPointerCapture(e.pointerId); } catch (_) {}
        return;
      }
    }
    if (e.button === 2) {
      // 右键：旋转视角，阻止冒泡到 #scene 的拖拽平移
      e.stopPropagation();
      cvs.dataset.rot = '1'; cvs.dataset.rx = e.clientX;
      clickStart = null;
    } else {
      // 左键 / 触屏 / 触控笔：都先记为"可能的点击"，抬起时按位移区分点击 vs 拖动。
      // 触屏 pointerdown 的 button 通常是 0，但个别内核给 -1，不能再排除，否则手机上点不动。
      clickStart = { x: e.clientX, y: e.clientY, t: Date.now(), touch: e.pointerType !== 'mouse' };
    }
  });
  window.addEventListener('pointermove', function (e) {
    // 双指进行中：角度差旋转、距离比缩放，吞掉本次移动。
    if (pinch && touches[e.pointerId]) {
      touches[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (touchCount() >= 2) {
        var pi = pinchInfo();
        var dAng = pi.ang - pinch.ang;
        // 只处理有意义的旋转，避免手指微抖导致画面乱转
        if (Math.abs(dAng) > 0.002) {
          azimuth += dAng;
          pinch.ang = pi.ang;
        }
        // 捏合缩放：距离比换算到 cam.w 的缩放因子
        if (pinch.dist > 12 && pi.dist > 12 && typeof zoomBy === 'function') {
          var factor = pinch.dist / pi.dist;
          if (Math.abs(factor - 1) > 0.005) { zoomBy(factor); pinch.dist = pi.dist; }
        }
        updateCamera(); renderWorld(); positionPins();
        return;
      }
    }
    if (cvs.dataset.rot !== '1') return;
    azimuth -= (e.clientX - (+cvs.dataset.rx)) * .005;
    cvs.dataset.rx = e.clientX;
    updateCamera(); renderWorld(); positionPins();
  });
  function onPointerEnd(e) {
    if (e.pointerType !== 'mouse' && touches[e.pointerId]) delete touches[e.pointerId];
    if (pinch && touchCount() < 2) endPinch();
  }
  window.addEventListener('pointerup', function (e) {
    onPointerEnd(e);
    cvs.dataset.rot = '';
    if (!clickStart) return;
    // 触屏 pointerup 的 button 常为 -1，不能再用 button!==0 丢弃；右键在 pointerdown 已排除。
    var wasTouch = !!clickStart.touch;
    var dx = e.clientX - clickStart.x, dy = e.clientY - clickStart.y;
    var moved = Math.sqrt(dx * dx + dy * dy);
    var elapsed = Date.now() - clickStart.t;
    clickStart = null;
    // 手指抖动/点击耗时天然比鼠标大，触屏放宽阈值：位移 20px、时长 900ms 内都算点击。
    var moveLimit = wasTouch ? 20 : 8, timeLimit = wasTouch ? 900 : 500;
    if (moved > moveLimit || elapsed > timeLimit) return;   // 视为拖动/长按
    if (window.__game.input.isClickSuppressed()) return;
    if (sceneEl.classList.contains('hidden')) return;
    groundClick(e.clientX, e.clientY);
  });
  window.addEventListener('pointercancel', function (e) {
    onPointerEnd(e);
    cvs.dataset.rot = '';
  });
  // 屏幕点 → 地面世界坐标（射线与 y=0 平面求交）
  var raycaster = new THREE.Raycaster();
  var groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  var ndc = new THREE.Vector2(), hitPt = new THREE.Vector3();
  function groundClick(clientX, clientY) {
    var r = cvs.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    if (!raycaster.ray.intersectPlane(groundPlane, hitPt)) return;
    hitPt.x = Math.max(0, Math.min(WPX, hitPt.x));
    hitPt.z = Math.max(0, Math.min(HPX, hitPt.z));
    moveTarget = { x: hitPt.x, z: hitPt.z };
    showMoveMark(hitPt.x, hitPt.z);
  }
  /* ---------- 拖拽平移：冻结相机姿态做 1:1 地面投影 ----------
     屏幕像素→世界平面的映射由相机姿态决定，cam.w 与透视比例并不相等
     （旧代码用 k=cam.w/r.width 直接减，导致拖一下地图飞出 2.7 倍）。
     按下时冻结相机世界矩阵与起点地面坐标，移动时把当前手指投到同一平面，
     世界差即焦点应移动的量。方向天然跟手（含旋转后），比例精确 1:1。 */
  var dragFrozen = null, savedMatrix = new THREE.Matrix4();
  function groundAt(clientX, clientY, frozenMat) {
    var r = cvs.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    if (frozenMat) {
      savedMatrix.copy(camera.matrixWorld);
      camera.matrixWorld.copy(frozenMat);
      raycaster.setFromCamera(ndc, camera);
      camera.matrixWorld.copy(savedMatrix);
    } else {
      raycaster.setFromCamera(ndc, camera);
    }
    return raycaster.ray.intersectPlane(groundPlane, hitPt) ? { x: hitPt.x, z: hitPt.z } : null;
  }
  // 点击落点的小光标（3D 地面圆环，短暂显示）
  var moveMark = new THREE.Mesh(new THREE.RingGeometry(7, 12, 20),
    new THREE.MeshBasicMaterial({ color: 0xfff3c8, transparent: true, opacity: .9, side: THREE.DoubleSide, depthTest: false }));
  moveMark.rotation.x = -Math.PI / 2; moveMark.visible = false; moveMark.renderOrder = 9;
  scene.add(moveMark);
  var moveMarkUntil = 0;
  function showMoveMark(x, z) {
    moveMark.position.set(x, 3, z); moveMark.visible = true;
    moveMarkUntil = performance.now() + 700;
  }
  cvs.addEventListener('wheel', function (e) {
    if (e.ctrlKey) return; // 交给 index.html 的 ctrl+滚轮
    e.preventDefault();
    zoomBy(e.deltaY > 0 ? 1.08 : .93);
  }, { passive: false });

  /* ---------- 昼夜 ---------- */
  var lastNight = null;
  function updateDayNight() {
    var night = sceneEl.classList.contains('isNight');
    if (night === lastNight) return;
    lastNight = night;
    applySkyTone();
    renderWorld();
  }
  // 根据当前天气+昼夜重算天空/雾色/灯光基调（天气因子每帧变化时也会调用）
  function applySkyTone() {
    var night = sceneEl.classList.contains('isNight');
    var w = (typeof S !== 'undefined' && S.weather) ? S.weather : 'sun';
    var fogTint = wxNow.fog, rainTint = wxNow.rain;
    var sky = new THREE.Color(night ? STYLE.nightSky : STYLE.sky);
    var fogC = new THREE.Color(night ? STYLE.nightFog : STYLE.fog);
    // 副本内用独立地图的天空/雾色（夜间略压暗），与主世界区分开
    if (dungeonTheme) {
      sky = new THREE.Color(dungeonTheme.sky); fogC = new THREE.Color(dungeonTheme.fog);
      if (night) { sky.multiplyScalar(.82); fogC.multiplyScalar(.82); }  // 副本轻微压暗，保持主题色可辨
    }
    // 雾天：灰白偏冷，能见度低；雨天：偏冷蓝灰
    if (fogTint > 0) { sky.lerp(new THREE.Color(0xc9d3d4), fogTint * .7); fogC.lerp(new THREE.Color(0xcbd5d6), fogTint * .85); }
    if (rainTint > 0) { sky.lerp(new THREE.Color(0x93a6b8), rainTint * .5); fogC.lerp(new THREE.Color(0x9fb0bd), rainTint * .5); }
    scene.background.copy(sky);
    scene.fog.color.copy(fogC);
    var baseHemi = night ? 0.42 : STYLE.hemi, baseSun = night ? 0.35 : STYLE.sunI, baseFill = night ? 0.25 : STYLE.fill;
    var dim = 1 - fogTint * .35 - rainTint * .3;         // 雨雾天压暗直射光
    hemi.intensity = baseHemi * (1 - fogTint * .1);
    sun.intensity = baseSun * dim;
    fill.intensity = baseFill * (1 + fogTint * .25);      // 雾天补一点散射光，避免死黑
    updateCamera(); // 让雾距离跟随最新因子
  }

  /* ---------- 场景内天气驱动（每帧） ---------- */
  var weatherClock = 0;
  function updateWeatherVisual(dt) {
    var night = sceneEl.classList.contains('isNight');
    var w = (typeof S !== 'undefined' && S.weather) ? S.weather : 'sun';
    var tRain = (w === 'rain') ? 1 : 0;
    var tFog = (w === 'fog') ? 1 : 0;
    var tStar = (night && (w === 'night' || w === 'fog' || w === 'rain')) ? 1 : (night ? .55 : 0);
    // 平滑插值（约 0.6s 过渡）
    var k = Math.min(1, dt * 2.6);
    var prevRain = wxNow.rain, prevFog = wxNow.fog;
    wxNow.rain += (tRain - wxNow.rain) * k;
    wxNow.fog += (tFog - wxNow.fog) * k;
    wxNow.star += (tStar - wxNow.star) * k;
    // 因子有变化 → 重算天空/雾色（updateCamera 已在其中）
    if (Math.abs(prevRain - wxNow.rain) > .002 || Math.abs(prevFog - wxNow.fog) > .002) applySkyTone();

    // 3D 雨：位置相对相机焦点，雨滴下落，循环回顶部
    rainMat.opacity = wxNow.rain * .85;
    rainPts.visible = wxNow.rain > .02;
    if (rainPts.visible) {
      weatherClock += dt;
      var arr = rainGeo.attributes.position.array;
      var fx = cam.x + cam.w / 2, fz = cam.y + cam.h / 2;
      for (var i = 0; i < RAIN_N; i++) {
        var y = arr[i * 3 + 1] - rainSpd[i] * dt;
        if (y < 0) { y += RAIN_H; arr[i * 3] = (Math.random() - .5) * RAIN_R * 2; arr[i * 3 + 2] = (Math.random() - .5) * RAIN_R * 2; }
        arr[i * 3 + 1] = y;
      }
      rainGeo.attributes.position.needsUpdate = true;
      rainPts.position.set(fx, 0, fz);
    }
    // 星空：绕焦点缓慢旋转，夜间淡入
    starMat.opacity = wxNow.star * .9;
    stars3d.visible = wxNow.star > .02;
    if (stars3d.visible) stars3d.rotation.z += dt * .004; // 相机局部坐标，只做极缓慢的整体漂移
    // 吉卜力天空：白天晴朗显示云层；夜/雨/雾天靠现有纯色背景，云层淡出
    if (ghibliSky && ghibliSky.material.map) {
      var nightNow = sceneEl.classList.contains('isNight');
      var skyAlpha = nightNow ? 0 : Math.max(0, 1 - wxNow.rain * 1.4 - wxNow.fog * 1.4);
      ghibliSky.material.opacity = skyAlpha;
      ghibliSky.visible = skyAlpha > .02;
    }
    // 隐藏旧 DOM 天气层，避免盖在 3D 场景上造成"贴纸感"（保留天气徽章/HUD）
    var fx1 = document.getElementById('rainFx'), fx2 = document.getElementById('fogFx'), fx3 = document.getElementById('stars'), fx4 = document.getElementById('sunIcon');
    if (fx1) fx1.classList.add('hidden');
    if (fx2) fx2.classList.add('hidden');
    if (fx3) fx3.style.display = 'none';
    if (fx4) fx4.style.display = 'none';
  }

  /* ---------- 主循环 ---------- */
  var clock = new THREE.Clock();
  var lastFrameMs = performance.now();
  function loop() {
    requestAnimationFrame(loop);
    if (sceneEl.classList.contains('hidden')) return;
    var t = clock.getElapsedTime();
    var nowMs = performance.now();
    var dt = Math.min(.05, (nowMs - lastFrameMs) / 1000); // 限幅，防止切后台回来跳变
    lastFrameMs = nowMs;
    updateDayNight();
    updateWeatherVisual(dt);
    // 移动：虚拟摇杆优先（打断点击目标），否则走点击地面目标。两者都让镜头焦点跟随角色。
    var walking = false;
    var sa = stickAxis();
    if (sa.mag > 0.01) {
      moveTarget = null;                          // 摇杆接管，取消点击目标
      var sspeed = MOVE.stickSpeed * dt * sa.mag; // 满推速度从 SCALE.move 读，轻推按比例变慢
      player.x += sa.x * sspeed;
      player.z += sa.z * sspeed;
      clampPlayerXZ();                            // 副本内不越过独立地图边界
      faceMove(sa.x, sa.z);                       // 按行进方向切 8 方向
      walking = true;
      followPlayer();
    } else if (moveTarget) {
      var ddx = moveTarget.x - player.x, ddz = moveTarget.z - player.z;
      var dist = Math.sqrt(ddx * ddx + ddz * ddz);
      var step = MOVE.clickStep; // 每帧世界单位，从 SCALE.move 读（距离短、走得慢）
      if (dist <= step) {
        player.x = moveTarget.x; player.z = moveTarget.z;
        moveTarget = null;
        if (typeof window.onHeroArrive === 'function') window.onHeroArrive(player.x, player.z);
      } else {
        var nx = ddx / dist, nz = ddz / dist;
        player.x += nx * step; player.z += nz * step;
        clampPlayerXZ();              // 副本内不越过独立地图边界
        faceMove(nx, nz);             // 按行进方向切 8 方向
        walking = true;
        followPlayer();               // 镜头焦点跟随角色（保持第三人称构图）
      }
    }
    // 行走动画：按当前方向的 4 帧迈步 + 身体起伏；静止用站立帧 + 呼吸
    var frames = heroDirFrames[DIR_KEYS[heroDir]] || heroDirFrames.back;
    var bob, tilt;
    if (walking) {
      walkPhase += 0.28;
      var fi = Math.floor(walkPhase) % 4;
      hero.material.map = frames[fi];
      bob = Math.abs(Math.sin(walkPhase * Math.PI)) * 3.2;
      tilt = Math.sin(walkPhase * Math.PI) * 0.07;
    } else {
      walkPhase = 0;
      hero.material.map = frames[0];
      bob = Math.sin(t * 1.6) * 0.5;
      tilt = 0;
    }
    faceSprite(hero, player.x, player.z, HERO_H, 0, bob);
    if (tilt) hero.rotateZ(tilt);
    // 点击落点光标：短暂显示后淡出
    if (moveMark.visible) {
      var left = moveMarkUntil - performance.now();
      if (left <= 0) moveMark.visible = false;
      else moveMark.material.opacity = Math.min(.9, left / 500);
    }
    // 所有面片整体朝向相机（含俯仰），并按视深补偿屏幕比例
    updateBillboardScale();
    // 虫子飞动
    for (var i = 0; i < bugs.length; i++) {
      var bg = bugs[i], m = bg.mesh;
      m.position.x = bg.home.x + Math.sin(t * bg.sp + bg.phase) * 26;
      m.position.z = bg.home.z + Math.cos(t * bg.sp * .8 + bg.phase) * 20;
      m.position.y = 15 + Math.sin(t * 2 + bg.phase) * 4;
      m.rotation.y = Math.atan2(camera.position.x - m.position.x, camera.position.z - m.position.z);
    }
    // 采集点光环呼吸
    for (var i = 0; i < pinRings.length; i++) {
      pinRings[i].material.opacity = .4 + Math.sin(t * 2 + i) * .16;
    }
    pond.material.opacity = .86 + Math.sin(t * 1.2) * .04;
    renderer.render(scene, camera);
    positionPins();
    if (typeof updateNPCPositions === 'function') updateNPCPositions();
  }

  /* ---------- 启动 ---------- */
  function boot() {
    // 应用采集点坐标到 CONFIG（与旧版一致）
    CONFIG.spots.forEach(function (sp) {
      if (PIN_POS[sp.id]) sp.pos = { x: PIN_POS[sp.id].x, y: PIN_POS[sp.id].y };
    });
    AREAS.village = { x: 26 * T, y: 26 * T, name: '村子' };
    AREAS.town = { x: 63 * T, y: 29 * T, name: '镇上' };
    AREAS.wild = { x: PX(1660), y: PZ(470), name: '野外' };
    AREAS.bamboo = { x: PX(150), y: PZ(470), name: '竹林' };
    AREAS.farm = { x: PX(160), y: PZ(1120), name: '农田' };
    buildPins();
    // 预建三张独立副本地图（隐藏状态，进副本才显示）
    Object.keys(DG_THEMES).forEach(function (id) { buildDungeonMap(id, DG_THEMES[id]); });
    fitCam();
    panTo(AREAS.village.x, AREAS.village.y, false);
    // 角色初始站在镜头焦点（村子），背对镜头
    player.x = cam.x + cam.w / 2;
    player.z = cam.y + cam.h / 2;
    hero.position.set(player.x, HERO_ANKLE, player.z);
    updateCamera();
    window.addEventListener('resize', fitCam);
    loop();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.__scene3d = {
    // ---- 场景能力接口：L2 玩法层只经此操作实体与投影，不直接持有 THREE 内部对象 ----
    addEntity: function (g) { if (g) scene.add(g); },
    removeEntity: function (g) { if (g) scene.remove(g); },
    projectToScreen: function (wx, wy, wz) { return new THREE.Vector3(wx, wy, wz).project(camera); },
    faceCamera: function (mesh) {
      if (!mesh) return;
      var gp = mesh.parent ? mesh.parent.position : mesh.position;
      mesh.rotation.y = Math.atan2(camera.position.x - gp.x, camera.position.z - gp.z);
    },
    // 兼容别名（供既有验证脚本与调试工具）：新代码请勿直接读写
    scene: scene, camera: camera, renderer: renderer,
    setAzimuth: function (a) { azimuth = a; updateCamera(); renderWorld(); positionPins(); },
    // 相对旋转视角：手机端旋转按钮 / 双指手势调用（delta 为弧度）
    getAzimuth: function () { return azimuth; },
    rotateBy: function (delta) { azimuth += delta; updateCamera(); renderWorld(); positionPins(); },
    style: STYLE, billboards: billboards, bugs: bugs, decor: decor, houses3d: houses3d,
    cityZones: CITY_ZONES, cityHouses: HOUSES, pixel: PIXEL,
    cityPlan: { scale: PLAN_S, px: PX, pz: PZ, plaza: PLAZA_C, plazaR: PLAZA_R,
                wall: { l: WALL_L, r: WALL_R, t: WALL_T, b: WALL_B }, gateHalf: GATE_HALF },
    hero: hero, get pitch() { return PITCH; },
    setPitch: function () { console.warn('[scene3d] 俯角由 SCALE.camera.pitchDeg 唯一锁定'); },
    // 比例契约实时读数：供 verify-scale-contract.js 校验全场景是否同源
    scaleContract: function () {
      return {
        unit: T, pitchDeg: SC.camera.pitchDeg, fov: SC.camera.fov,
        spriteCos: SC.spriteCos, tilePx: PIXEL.tilePx, tileWorld: PIXEL.tileWorld,
        hero: { worldH: hero.userData.worldH, planeH: hero.userData.h },
        world: W, variance: VAR, plinth: PLINTH, npc: SC.npc,
        houses: houses3d.map(function (g) { return { h: g.userData.h, zone: g.userData.cityZone }; }),
        billboards: billboards.map(function (b) {
          return { key: b.userData.natureKey || b.userData.decorKey || '',
                   worldH: b.userData.worldH, planeH: b.userData.h };
        }),
        bugs: bugs.map(function (b) { return { worldH: b.mesh.userData.worldH, planeH: b.mesh.userData.h }; })
      };
    },
    // 供测试/外部驱动角色
    getPlayer: function () { return { x: player.x, z: player.z, dir: heroDir, walking: !!moveTarget || stick.active }; },
    moveTo: function (x, z) { moveTarget = { x: x, z: z }; },
    // 测试/传送用：直接落到世界坐标，避免长距离寻路等待
    setPlayerPos: function (x, z) { player.x = x; player.z = z; moveTarget = null; resetStick(); },
    // 虚拟摇杆：x 右为正、y 上为正，均归一化到 [-1,1]；传 0,0 或 stop 停止
    setStick: function (x, y) {
      stick.x = Math.max(-1, Math.min(1, x || 0));
      stick.y = Math.max(-1, Math.min(1, y || 0));
      stick.active = (Math.sqrt(stick.x * stick.x + stick.y * stick.y) > 0.12);
      if (!stick.active) { stick.x = stick.y = 0; }
      else { moveTarget = null; }                 // 摇杆真正接管时才取消点击目标
    },
    stopStick: resetStick,
    dirKeys: DIR_KEYS,
    dirFrames: heroDirFrames,
    // 拖拽平移：按下时冻结相机姿态 + 起点地面坐标；移动时按同一姿态反投影，
    // 世界差即焦点位移。方向天然跟手（含镜头旋转后），比例 1:1。
    beginDrag: function (cx, cy) {
      camera.updateMatrixWorld(true);
      var p0 = groundAt(cx, cy, camera.matrixWorld);
      dragFrozen = { mat: camera.matrixWorld.clone(), p0: p0, camX: cam.x, camY: cam.y };
    },
    dragTo: function (cx, cy) {
      if (!dragFrozen) return false;          // 不是本引擎的拖拽会话
      if (!dragFrozen.p0) return true;         // 起点无法投到地面：吞掉，不回退到旧算法
      var p1 = groundAt(cx, cy, dragFrozen.mat);
      if (!p1) return true;                    // 该点射线与地面平行：保持上一帧
      cam.x = dragFrozen.camX + (dragFrozen.p0.x - p1.x);
      cam.y = dragFrozen.camY + (dragFrozen.p0.z - p1.z);
      clampCam(); applyCam();
      return true;
    },
    endDrag: function () { dragFrozen = null; },
    // 独立副本地图：切换整层显隐 + 主题天空，供 rpg.js 调用
    enterDungeonScene: enterDungeonScene,
    exitDungeonScene: exitDungeonScene,
    getDungeonScene: function () { return dungeonActive; },
    getDungeonCenter: function (id) { var dm = dungeonMaps[id]; return dm ? { x: dm.theme.center.x, z: dm.theme.center.z } : null; },
    // 退出副本回主城时把镜头焦点立即对准落点
    snapCamTo: function (x, z) { cam.x = x - cam.w / 2; cam.y = z - cam.h / 2; clampCam(); applyCam(); }
  };
  // 注册能力分组到统一门面（L2 只依赖本门面，不触碰 scene/camera）
  if (window.__game) {
    var api3d = window.__scene3d;
    var gs = {
      actor: {
        getPlayer: api3d.getPlayer, moveTo: api3d.moveTo,
        setPlayerPos: api3d.setPlayerPos, setStick: api3d.setStick, stopStick: api3d.stopStick
      },
      view: {
        rotateBy: api3d.rotateBy, setAzimuth: api3d.setAzimuth, getAzimuth: api3d.getAzimuth,
        snapCamTo: api3d.snapCamTo, beginDrag: api3d.beginDrag, dragTo: api3d.dragTo, endDrag: api3d.endDrag,
        worldSize: { w: WPX, h: HPX }
      },
      dungeon: {
        enter: enterDungeonScene, exit: exitDungeonScene,
        get: api3d.getDungeonScene, center: api3d.getDungeonCenter
      },
      entity: {
        add: api3d.addEntity, remove: api3d.removeEntity,
        project: api3d.projectToScreen, face: api3d.faceCamera
      }
    };
    // 扁平白名单：只暴露能力方法，不含 scene/camera 等 Three.js 内部对象
    ['getPlayer', 'moveTo', 'setPlayerPos', 'setStick', 'stopStick',
     'enterDungeonScene', 'exitDungeonScene', 'getDungeonScene', 'getDungeonCenter',
     'snapCamTo', 'beginDrag', 'dragTo', 'endDrag',
     'addEntity', 'removeEntity', 'projectToScreen', 'faceCamera'].forEach(function (k) {
      gs[k] = api3d[k];
    });
    window.__game.scene = gs;
  }
  // 供旧代码探测
  window.__scene2 = { cam: cam, WPX: WPX, HPX: HPX, is3D: true };
})();
