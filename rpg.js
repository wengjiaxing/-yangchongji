/* =====================================================================
   养虫记 · RPG 一期系统原型（占位素材版）
   ---------------------------------------------------------------------
   完全独立模块：自己的存档 key、自己的 UI、自己的战斗循环。
   只通过 window.__scene3d 读玩家位置、往场景加 Three.js 实体。
   不改动 scene3d.js / index.html 的任何既有逻辑（仅需在 index.html
   末尾引入本文件一次）。

   闭环：野外刷 BOSS → 出战宠跟随 + 自动战斗 → 击败掉宝宝 →
        手动捕捉 → 入宝宝栏 → 技能书打书（梦幻原版随机覆盖）。

   开关：?rpg=0 可整体关闭（出问题时一键回退旧玩法）。
   ===================================================================== */
(function () {
  'use strict';
  var QP = new URLSearchParams(location.search);
  if (QP.get('rpg') === '0') { window.__rpg = { disabled: true }; return; }
  var THREE = window.THREE;

  /* ---------------- 配置 ---------------- */
  var KEY = 'yangchongji_rpg_v1';
  var STAR_COLORS = ['#bdbdbd', '#4caf50', '#2196f3', '#9c27b0', '#ffc107', '#ff9800', '#e040fb'];
  var STAR_NAMES  = ['一星', '二星', '三星', '四星', '五星', '六星', '七星'];
  // 虫种稀有度(1~3) → 高星 BOSS 刷新偏移：越稀有越容易出高星
  var RARITY_BONUS = { 1: 0, 2: 1, 3: 2 };
  var BASE_STAR_W = [40, 28, 16, 9, 4, 2, 1];

  // 虫池（占位：沿用 CONFIG 里的虫种 id/name/shape/region/rarity）
  var SPECIES = [
    { id: 'cai_shui', name: '菜粉蝶', shape: 'butterfly', region: 'shui', rarity: 1 },
    { id: 'jin_shan', name: '金凤蝶', shape: 'butterfly', region: 'shan', rarity: 2 },
    { id: 'ting_shui', name: '红蜻蜓', shape: 'dragonfly', region: 'shui', rarity: 1 },
    { id: 'yudai',    name: '玉带凤蝶', shape: 'butterfly', region: 'shui', rarity: 3 },
    { id: 'yinghuo',  name: '萤火虫', shape: 'beetle', region: 'shui', rarity: 3 },
    { id: 'dujiao',   name: '独角仙', shape: 'beetle', region: 'shan', rarity: 2 },
    { id: 'huhu',     name: '中华虎凤蝶', shape: 'butterfly', region: 'shan', rarity: 3 },
    { id: 'xishuai',  name: '蟋蟀', shape: 'cricket', region: 'tian', rarity: 2 },
    { id: 'biwei',    name: '碧伟蜓', shape: 'dragonfly', region: 'all', rarity: 2 },
    { id: 'qixing',   name: '七星瓢虫', shape: 'bug', region: 'tian', rarity: 1 },
    { id: 'tanglang', name: '螳螂', shape: 'mantis', region: 'tian', rarity: 2 },
    { id: 'meifeng',  name: '美凤蝶', shape: 'butterfly', region: 'tian', rarity: 3 }
  ];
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
  // 地域主场加成
  var HOME_BONUS = { shui: 'water', shan: 'shell', tian: 'leap' };

  // 技能池（10 个，够打书随机覆盖有意义）
  var SKILLS = [
    { id: 'pounce',  name: '扑击',   power: 12, elem: null },
    { id: 'bite',    name: '啃咬',   power: 16, elem: null },
    { id: 'wing',    name: '翅风',   power: 14, elem: 'wind' },
    { id: 'surf',    name: '浪涌',   power: 15, elem: 'water' },
    { id: 'shell',   name: '岩甲撞', power: 15, elem: 'shell' },
    { id: 'chirp',   name: '鸣震',   power: 14, elem: 'leap' },
    { id: 'glow',    name: '闪光',   power: 18, elem: null },
    { id: 'sting',   name: '毒刺',   power: 17, elem: null },
    { id: 'rush',    name: '疾冲',   power: 20, elem: null },
    { id: 'guard',   name: '硬壳',   power: 8,  elem: null }
  ];
  var skillById = function (id) { return SKILLS.find(function (s) { return s.id === id; }) || SKILLS[0]; };

  /* ---------------- 存档 ---------------- */
  function freshSave() {
    return {
      pets: [{ uid: 1, sid: 'cai_shui', name: '菜粉蝶', star: 3,
               skills: ['pounce', 'wing'], level: 1 }],
      active: 1, uidSeq: 2,
      items: { net: 6, book: 3 },
      bossKills: 0, captures: 0
    };
  }
  function loadSave() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY));
      if (!raw || typeof raw !== 'object') return freshSave();
      var d = freshSave();
      raw.pets = Array.isArray(raw.pets) ? raw.pets : d.pets;
      raw.items = Object.assign({}, d.items, raw.items || {});
      raw.uidSeq = raw.uidSeq || 2;
      raw.bossKills = raw.bossKills || 0;
      raw.captures = raw.captures || 0;
      return raw;
    } catch (e) { return freshSave(); }
  }
  var G = loadSave();
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(G)); } catch (e) {} }

  /* ---------------- 工具 ---------------- */
  function $(id) { return document.getElementById(id); }
  function toast(msg) {
    var t = $('rpgToast');
    if (!t) return;
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._t); t._t = setTimeout(function () { t.classList.remove('show'); }, 1800);
  }
  function rollStar(sp) {
    var w = BASE_STAR_W.slice();
    var bonus = RARITY_BONUS[sp.rarity] || 0;
    // 把 bonus 份权重从低星搬到高星
    for (var i = 0; i < bonus; i++) {
      for (var j = 0; j < w.length - 1; j++) { w[j + 1] += Math.ceil(w[j] * 0.25); w[j] = Math.floor(w[j] * 0.7); }
    }
    var total = w.reduce(function (a, b) { return a + b; }, 0);
    var r = Math.random() * total;
    for (var k = 0; k < w.length; k++) { r -= w[k]; if (r <= 0) return k + 1; }
    return 1;
  }
  function petStat(pet) {
    var star = pet.star || 3;
    return {
      maxHp: 60 + star * 22 + (pet.level - 1) * 8,
      atk: 8 + star * 4 + (pet.level - 1) * 2,
      slot: star // 星级 = 技能格数（1~7）
    };
  }
  function dmgOf(pet, skill) {
    var st = petStat(pet);
    var elem = skill.elem || elemOf(pet.sid ? (SPECIES.find(function (s) { return s.id === pet.sid; }) || {}).shape : '');
    var base = st.atk + skill.power;
    var region = (window.S && window.S.region) || 'shui';
    if (HOME_BONUS[region] === elem) base *= 1.3;      // 地域主场
    return Math.round(base * (0.85 + Math.random() * 0.3));
  }

  /* ---------------- 3D 实体 ---------------- */
  var scene = null, camera = null, api = null;
  var pets3d = [], bosses = [], drops = [], floaters = [];
  var T = 16;
  // 野外 BOSS 刷新点（scene3d 世界坐标，避开村子 26T,26T）
  var SPAWNS = [
    { x: 12 * T, z: 10 * T }, { x: 40 * T, z: 12 * T },
    { x: 58 * T, z: 20 * T }, { x: 36 * T, z: 40 * T },
    { x: 66 * T, z: 38 * T }, { x: 18 * T, z: 46 * T }
  ];
  var SAFE = [ { x: 26 * T, z: 26 * T, r: 9 * T }, { x: 68 * T, z: 33 * T, r: 8 * T } ];
  function inSafe(x, z) {
    return SAFE.some(function (s) {
      var dx = x - s.x, dz = z - s.z; return dx * dx + dz * dz < s.r * s.r;
    });
  }
  function makeBugTexture(shape, color) {
    var c = document.createElement('canvas'); c.width = 64; c.height = 64;
    var x = c.getContext('2d');
    x.fillStyle = color;
    if (shape === 'butterfly' || shape === 'moth') {
      x.beginPath(); x.ellipse(22, 30, 12, 16, -.4, 0, 7); x.ellipse(42, 30, 12, 16, .4, 0, 7); x.fill();
      x.fillStyle = 'rgba(255,255,255,.5)'; x.beginPath(); x.ellipse(22, 30, 5, 8, -.4, 0, 7); x.ellipse(42, 30, 5, 8, .4, 0, 7); x.fill();
    } else if (shape === 'dragonfly' || shape === 'mayfly') {
      x.strokeStyle = color; x.lineWidth = 3;
      [[10, 20], [10, 44], [54, 20], [54, 44]].forEach(function (p) { x.beginPath(); x.moveTo(32, 32); x.lineTo(p[0], p[1]); x.stroke(); });
      x.beginPath(); x.ellipse(32, 34, 5, 18, 0, 0, 7); x.fill();
    } else {
      x.beginPath(); x.ellipse(32, 34, 18, 14, 0, 0, 7); x.fill();
      x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(30, 20, 4, 28);
    }
    var t = new THREE.CanvasTexture(c);
    if (t.colorSpace !== undefined) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function makeBugMesh(shape, color, h, star) {
    var g = new THREE.Group();
    var m = new THREE.Mesh(new THREE.PlaneGeometry(h, h),
      new THREE.MeshLambertMaterial({ map: makeBugTexture(shape, color), transparent: true, alphaTest: .25, side: THREE.DoubleSide }));
    m.position.y = h / 2; m.frustumCulled = false;
    g.add(m);
    // 星级光环：地面圆环
    if (star) {
      var ring = new THREE.Mesh(new THREE.RingGeometry(h * 0.45, h * 0.58, 24),
        new THREE.MeshBasicMaterial({ color: STAR_COLORS[star - 1], transparent: true, opacity: .85, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 1; g.add(ring);
    }
    scene.add(g);
    return { group: g, body: m };
  }

  /* ---------------- 刷新 / 战斗 ---------------- */
  function spawnBoss() {
    if (!api) return;
    var sp = SPECIES[Math.floor(Math.random() * SPECIES.length)];
    var star = rollStar(sp);
    // 围绕玩家当前位置刷新，保证在镜头视野内看得到（半径 10~14T，避开脚下）
    var pp = api.getPlayer();
    var ang = Math.random() * Math.PI * 2;
    var dist = (10 + Math.random() * 4) * T;
    var pt = { x: pp.x + Math.cos(ang) * dist, z: pp.z + Math.sin(ang) * dist };
    var elem = elemOf(sp.shape);
    var hp = 55 + star * 30;
    var vis = makeBugMesh(sp.shape, STAR_COLORS[star - 1], 20 + star * 2, star);
    bosses.push({
      sp: sp, star: star, elem: elem, hp: hp, maxHp: hp,
      atk: 5 + star * 3, home: { x: pt.x, z: pt.z },
      x: pt.x, z: pt.z, vis: vis, phase: Math.random() * 6.28,
      dead: false, respawn: 0, hitCd: 0
    });
  }
  function activePet() {
    return G.pets.find(function (p) { return p.uid === G.active; }) || G.pets[0];
  }
  function syncActivePetMesh() {
    var pet = activePet();
    if (!pet) return;
    var sp = SPECIES.find(function (s) { return s.id === pet.sid; }) || SPECIES[0];
    if (pets3d.length === 0) {
      pets3d.push({ uid: pet.uid, vis: makeBugMesh(sp.shape, ELEM_COLOR[elemOf(sp.shape)], 15, pet.star),
                    hp: petStat(pet).maxHp, maxHp: petStat(pet).maxHp, atkCd: 0 });
    } else {
      pets3d[0].uid = pet.uid; pets3d[0].hp = petStat(pet).maxHp; pets3d[0].maxHp = petStat(pet).maxHp;
    }
  }
  function popFloater(x, z, text, color) {
    floaters.push({ x: x, z: z, text: text, color: color, t: 0 });
  }

  var last = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    if (!api || !scene) return;
    var dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts;
    var p = api.getPlayer();
    var px = p.x, pz = p.z;
    var safeNow = inSafe(px, pz);

    // 出战宠跟随玩家（斜后方）
    if (pets3d.length) {
      var pet = pets3d[0];
      var tx = px - Math.sin(0) * 18 - 20, tz = pz + 22;
      pet.vis.group.position.x += (tx - pet.vis.group.position.x) * Math.min(1, dt * 5);
      pet.vis.group.position.z += (tz - pet.vis.group.position.z) * Math.min(1, dt * 5);
      pet.vis.body.rotation.y += dt * 2;
    }

    bosses.forEach(function (b) {
      if (b.dead) {
        b.respawn -= dt;
        if (b.respawn <= 0) {
          b.dead = false; b.hp = b.maxHp;
          b.x = b.home.x; b.z = b.home.z;
          b.star = rollStar(b.sp);
          b.vis.group.visible = true;
          b.vis.group.children[1] && (b.vis.group.children[1].material.color.set(STAR_COLORS[b.star - 1]));
        }
        return;
      }
      var dx = px - b.x, dz = pz - b.z;
      var dist = Math.sqrt(dx * dx + dz * dz);
      b.hitCd -= dt;
      // 城市安全区或玩家太远：归位、停战
      if (safeNow || dist > 34 * T) {
        b.x += (b.home.x - b.x) * Math.min(1, dt * 2);
        b.z += (b.home.z - b.z) * Math.min(1, dt * 2);
        b.vis.group.visible = true;
      } else if (dist < 16 * T) {
        // 进入索敌范围：向玩家靠近
        b.x += dx / dist * dt * 22; b.z += dz / dist * dt * 22;
        // 攻击出战宠（近身）
        if (dist < 4 * T && b.hitCd <= 0 && pets3d.length) {
          b.hitCd = 1.4;
          var dmg = Math.round(b.atk * (0.8 + Math.random() * 0.4));
          pets3d[0].hp -= dmg;
          popFloater(px, pz, '-' + dmg, '#e53935');
          if (pets3d[0].hp <= 0) { pets3d[0].hp = pets3d[0].maxHp; toast('出战宠力竭，回城休整！'); }
        }
      }
      b.vis.group.position.x = b.x;
      b.vis.group.position.z = b.z;
      b.vis.body.position.y = (20 + b.star * 2) / 2 + Math.sin(ts / 300 + b.phase) * 1.5;
      b.vis.body.rotation.y += dt;

      // 出战宠自动反击（在攻击范围内）
      if (!safeNow && pets3d.length && dist < 5 * T && pets3d[0].atkCd <= 0) {
        pets3d[0].atkCd = 1.1;
        var pet = activePet();
        var skill = skillById((pet.skills && pet.skills[0]) || 'pounce');
        // 选一个技能（优先带元素的）
        var elemSkills = (pet.skills || []).map(skillById).filter(function (s) { return s.elem; });
        if (elemSkills.length) skill = elemSkills[Math.floor(Math.random() * elemSkills.length)];
        var d = dmgOf(pet, skill);
        if (BEATS[skill.elem] === b.elem) d = Math.round(d * 1.5);
        b.hp -= d;
        popFloater(b.x, b.z, '-' + d, '#fff');
        if (b.hp <= 0) killBoss(b);
      }
      if (pets3d.length) pets3d[0].atkCd -= dt;
    });

    // 掉落宝宝：玩家靠近可捕捉
    drops.forEach(function (d) {
      d.t += dt;
      d.vis.body.rotation.y += dt * 1.5;
      d.vis.body.position.y = 9 + Math.sin(d.t * 3) * 2;
      var dx = px - d.x, dz = pz - d.z;
      d.near = (dx * dx + dz * dz) < (5 * T) * (5 * T);
    });

    updateBars(ts);
    updateFloaters(ts);
  }
  function killBoss(b) {
    b.dead = true; b.respawn = 18; b.vis.group.visible = false;
    G.bossKills++; persist();
    popFloater(b.x, b.z, '击败！', '#ffd54f');
    // 掉落对应星级宝宝
    var vis = makeBugMesh(b.sp.shape, STAR_COLORS[b.star - 1], 14, b.star);
    vis.group.position.set(b.x + 6, 0, b.z + 6);
    drops.push({ x: b.x + 6, z: b.z + 6, star: b.star, sp: b.sp, vis: vis, t: 0, near: false });
    toast('★'.repeat(b.star) + ' ' + b.sp.name + ' 宝宝出现了！靠近点捕捉');
    renderPanel();
  }

  /* ---------------- 血条 + 飘字（投影到屏幕） ---------------- */
  var fxLayer = null;
  function ensureBar(ent, kind) {
    if (ent.bar || !fxLayer) return;
    var el = document.createElement('div');
    el.className = 'rpg-bar';
    el.style.cssText = 'position:absolute;z-index:33;transform:translate(-50%,-50%);pointer-events:none;width:46px';
    var label = document.createElement('div');
    label.style.cssText = 'font:700 10px/1 sans-serif;text-shadow:0 1px 2px #000;text-align:center;color:#fff;margin-bottom:2px';
    var track = document.createElement('div');
    track.style.cssText = 'height:5px;background:rgba(0,0,0,.5);border-radius:3px;overflow:hidden';
    var fill = document.createElement('div');
    fill.style.cssText = 'height:100%;background:#e53935;width:100%';
    track.appendChild(fill); el.appendChild(label); el.appendChild(track);
    fxLayer.appendChild(el);
    ent.bar = { el: el, fill: fill, label: label };
  }
  function updateBars(ts) {
    if (!fxLayer || !camera) return;
    var W = window.innerWidth, H = window.innerHeight;
    function place(ent, wx, wz, height, name, star, hp, maxHp, color) {
      ensureBar(ent, 'bar');
      if (!ent.bar) return;
      var v = new THREE.Vector3(wx, height, wz).project(camera);
      if (v.z > 1) { ent.bar.el.style.display = 'none'; return; }
      ent.bar.el.style.display = 'block';
      ent.bar.el.style.left = ((v.x * .5 + .5) * W) + 'px';
      ent.bar.el.style.top = ((-v.y * .5 + .5) * H) + 'px';
      ent.bar.fill.style.width = Math.max(0, Math.round(hp / maxHp * 100)) + '%';
      ent.bar.fill.style.background = color;
      ent.bar.label.textContent = (star ? '★'.repeat(star) + ' ' : '') + name;
    }
    bosses.forEach(function (b) {
      if (!b.bar && !b.dead) place(b, b.x, b.z, 26 + b.star * 2, b.sp.name, b.star, b.hp, b.maxHp, '#e53935');
      else if (b.dead && b.bar) { b.bar.el.remove(); b.bar = null; }
      else if (b.bar) place(b, b.x, b.z, 26 + b.star * 2, b.sp.name, b.star, b.hp, b.maxHp, '#e53935');
    });
    if (pets3d.length) {
      var pet = activePet();
      var p3 = pets3d[0];
      place(p3, p3.vis.group.position.x, p3.vis.group.position.z, 24,
            (pet ? pet.name : '出战宠') + '(出战)', pet ? pet.star : 0,
            p3.hp, p3.maxHp, '#4caf50');
    }
  }
  function updateFloaters(ts) {
    if (!fxLayer || !camera) return;
    var W = window.innerWidth, H = window.innerHeight;
    floaters = floaters.filter(function (f) {
      f.t += 0.016;
      if (f.t > 1.1) { if (f.el) f.el.remove(); return false; }
      if (!f.el) {
        f.el = document.createElement('div');
        f.el.className = 'rpg-float';
        f.el.textContent = f.text;
        f.el.style.color = f.color;
        fxLayer.appendChild(f.el);
      }
      var v = new THREE.Vector3(f.x, 30 + f.t * 30, f.z).project(camera);
      f.el.style.left = ((v.x * .5 + .5) * W) + 'px';
      f.el.style.top = ((-v.y * .5 + .5) * H) + 'px';
      f.el.style.opacity = String(Math.max(0, 1 - f.t));
      return true;
    });
  }

  /* ---------------- UI ---------------- */
  function injectCSS() {
    var css = '' +
      '.rpg-btn{position:absolute;z-index:30;font:600 14px/1 var(--font-sans,sans-serif);cursor:pointer;border:0;border-radius:10px;padding:10px 14px;box-shadow:0 3px 10px rgba(0,0,0,.18)}' +
      '.rpg-entry{right:16px;top:96px;background:#ffb02e;color:#5a3a00}' +
      '.rpg-entry:hover{background:#ffc255}' +
      '.rpg-panel{position:absolute;z-index:40;right:16px;top:140px;width:300px;max-height:70vh;overflow:auto;background:var(--card,#fff);color:var(--foreground,#222);border:1px solid var(--border,#ddd);border-radius:14px;padding:14px;box-shadow:0 8px 30px rgba(0,0,0,.25);font:13px/1.5 var(--font-sans,sans-serif)}' +
      '.rpg-panel.hidden{display:none}' +
      '.rpg-panel h3{margin:0 0 8px;font-size:15px;font-weight:600}' +
      '.rpg-pet{border:1px solid var(--border,#ddd);border-radius:10px;padding:8px;margin-bottom:8px}' +
      '.rpg-pet.active{border-color:#ffb02e;background:rgba(255,176,46,.08)}' +
      '.rpg-stars{letter-spacing:1px;font-size:12px}' +
      '.rpg-skill{display:inline-block;background:var(--muted,#f0f0f0);border-radius:6px;padding:2px 6px;margin:3px 3px 0 0;font-size:11px}' +
      '.rpg-mini{font-size:11px;color:var(--muted-foreground,#888)}' +
      '.rpg-act{background:#4caf50;color:#fff;border:0;border-radius:8px;padding:5px 9px;font-size:12px;cursor:pointer;margin-top:5px}' +
      '.rpg-act.gray{background:#bbb}' +
      '.rpg-act.book{background:#9c27b0}' +
      '.rpg-capture{left:50%;bottom:120px;transform:translateX(-50%);background:#e91e63;color:#fff;font-size:15px;padding:12px 22px;display:none}' +
      '.rpg-toast{position:absolute;z-index:50;left:50%;top:70px;transform:translateX(-50%);background:rgba(20,20,20,.85);color:#fff;border-radius:10px;padding:9px 16px;font:13px/1.4 sans-serif;opacity:0;transition:opacity .2s;pointer-events:none;max-width:80vw;text-align:center}' +
      '.rpg-toast.show{opacity:1}' +
      '.rpg-float{position:absolute;z-index:35;font:700 15px/1 sans-serif;text-shadow:0 1px 3px #000;pointer-events:none;transform:translate(-50%,-50%)}';
    var s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
  }
  function buildUI() {
    injectCSS();
    var scene = $('scene') || document.body;
    var entry = document.createElement('button');
    entry.className = 'rpg-btn rpg-entry'; entry.id = 'rpgEntry'; entry.textContent = '🐾 宝宝 ' + G.pets.length;
    entry.onclick = function () { var p = $('rpgPanel'); p.classList.toggle('hidden'); renderPanel(); };
    scene.appendChild(entry);

    var panel = document.createElement('div');
    panel.className = 'rpg-panel hidden'; panel.id = 'rpgPanel';
    scene.appendChild(panel);

    var cap = document.createElement('button');
    cap.className = 'rpg-btn rpg-capture'; cap.id = 'rpgCapture'; cap.textContent = '🕸 捕捉宝宝';
    cap.onclick = doCapture;
    scene.appendChild(cap);

    var toastEl = document.createElement('div');
    toastEl.className = 'rpg-toast'; toastEl.id = 'rpgToast';
    scene.appendChild(toastEl);

    fxLayer = document.createElement('div');
    fxLayer.style.cssText = 'position:absolute;inset:0;z-index:34;pointer-events:none';
    scene.appendChild(fxLayer);
  }
  function renderPanel() {
    var p = $('rpgPanel'); if (!p) return;
    var pet = activePet();
    var head = '<h3>🐾 宝宝栏 <span class="rpg-mini">捕捉网 ' + G.items.net + ' · 技能书 ' + G.items.book + '</span></h3>';
    var list = G.pets.map(function (x) {
      var elem = elemOf((SPECIES.find(function (s) { return s.id === x.sid; }) || {}).shape);
      var st = petStat(x);
      var skills = (x.skills || []).map(function (id) {
        var sk = skillById(id);
        return '<span class="rpg-skill">' + sk.name + (sk.elem ? '·' + ELEM_NAME[sk.elem] : '') + '</span>';
      }).join('');
      return '<div class="rpg-pet ' + (x.uid === G.active ? 'active' : '') + '">' +
        '<div><b>' + x.name + '</b> <span class="rpg-stars">' + '★'.repeat(x.star) + '☆'.repeat(7 - x.star) + '</span> ' +
        '<span class="rpg-mini">' + ELEM_NAME[elem] + ' · Lv.' + x.level + ' · ' + skills.length + '/' + st.slot + '格</span></div>' +
        '<div>' + skills + '</div>' +
        '<button class="rpg-act ' + (x.uid === G.active ? 'gray' : '') + '" data-act="' + x.uid + '">' + (x.uid === G.active ? '出战中' : '出战') + '</button> ' +
        '<button class="rpg-act book" data-book="' + x.uid + '">打书 (-1)</button>' +
        '</div>';
    }).join('');
    p.innerHTML = head + list + '<div class="rpg-mini">击败 ' + G.bossKills + ' 只 BOSS · 捕获 ' + G.captures + ' 只宝宝</div>';
    p.querySelectorAll('[data-act]').forEach(function (b) {
      b.onclick = function () { G.active = +b.getAttribute('data-act'); persist(); syncActivePetMesh(); renderPanel(); toast('已切换出战宠'); };
    });
    p.querySelectorAll('[data-book]').forEach(function (b) {
      b.onclick = function () { doBook(+b.getAttribute('data-book')); };
    });
    var entry = $('rpgEntry'); if (entry) entry.textContent = '🐾 宝宝 ' + G.pets.length;
  }
  function doCapture() {
    var d = drops.find(function (x) { return x.near; });
    if (!d) { toast('先走近宝宝再捕捉'); return; }
    if (G.items.net <= 0) { toast('捕捉网用完了，去商店买！'); return; }
    G.items.net--;
    var chance = Math.max(0.35, 0.9 - d.star * 0.08); // 高星更难抓
    if (Math.random() <= chance) {
      var uid = G.uidSeq++;
      G.pets.push({ uid: uid, sid: d.sp.id, name: d.sp.name, star: d.star,
                    skills: ['pounce'], level: 1 });
      G.captures++;
      scene.remove(d.vis.group); drops.splice(drops.indexOf(d), 1);
      persist(); renderPanel();
      var cap = $('rpgCapture'); if (cap) cap.style.display = 'none';
      toast('✨ 捕捉成功！' + '★'.repeat(d.star) + ' ' + d.sp.name + ' 已入栏');
    } else {
      scene.remove(d.vis.group); drops.splice(drops.indexOf(d), 1);
      persist(); renderPanel();
      var cap2 = $('rpgCapture'); if (cap2) cap2.style.display = 'none';
      toast('捕捉失败…宝宝逃走了');
    }
  }
  function doBook(uid) {
    if (G.items.book <= 0) { toast('技能书用完了'); return; }
    var pet = G.pets.find(function (x) { return x.uid === uid; });
    if (!pet) return;
    G.items.book--;
    var pool = SKILLS.filter(function (s) { return (pet.skills || []).indexOf(s.id) < 0; });
    var pick = (pool.length ? pool : SKILLS)[Math.floor(Math.random() * (pool.length || SKILLS.length))];
    var replaced = null;
    if ((pet.skills || []).length >= petStat(pet).slot) {
      var i = Math.floor(Math.random() * pet.skills.length);
      replaced = skillById(pet.skills[i]).name;
      pet.skills[i] = pick.id; // 梦幻原版：随机覆盖
    } else {
      pet.skills = pet.skills || []; pet.skills.push(pick.id);
    }
    persist(); renderPanel();
    toast(replaced ? ('打书成功！' + replaced + ' 被覆盖 → ' + pick.name) : ('学会新技能：' + pick.name));
  }

  /* ---------------- 启动 ---------------- */
  function start() {
    api = window.__scene3d;
    if (!api) { setTimeout(start, 120); return; }
    scene = api.scene; camera = api.camera;
    buildUI();
    syncActivePetMesh();
    // 初始刷 4 只 BOSS
    for (var i = 0; i < 4; i++) spawnBoss();
    // 补充 BOSS（维持场上 4~6 只）
    setInterval(function () {
      if (!scene) return;
      var alive = bosses.filter(function (b) { return !b.dead; }).length;
      if (alive < 4 && bosses.length < 8) spawnBoss();
    }, 6000);
    // 捕捉按钮显隐
    setInterval(function () {
      var cap = $('rpgCapture'); if (!cap) return;
      var near = drops.some(function (d) { return d.near; });
      cap.style.display = near ? 'block' : 'none';
    }, 200);
    // 主界面隐藏时移除按钮
    setInterval(function () {
      var main = $('mainScreen');
      var vis = main && !main.classList.contains('hidden');
      var e = $('rpgEntry'); if (e) e.style.display = vis ? 'block' : 'none';
      if (!vis) { var p = $('rpgPanel'); if (p) p.classList.add('hidden'); }
    }, 500);
    requestAnimationFrame(loop);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  window.__rpg = {
    getState: function () { return JSON.parse(JSON.stringify(G)); },
    spawnBoss: spawnBoss,
    killAll: function () { bosses.forEach(function (b) { if (!b.dead) killBoss(b); }); },
    addItems: function (n) { G.items.net += n || 5; G.items.book += n || 5; persist(); renderPanel(); },
    // 调试接口：供自动化验证读取实体坐标
    debugDrops: function () { return drops.map(function (d) { return { x: d.x, z: d.z, star: d.star, near: d.near }; }); },
    debugBosses: function () { return bosses.map(function (b) { return { x: b.x, z: b.z, star: b.star, hp: b.hp, dead: b.dead }; }); },
    captureAt: function (i) {
      var d = drops[i || 0]; if (!d) return false;
      var pp = api.getPlayer();
      d.x = pp.x; d.z = pp.z; d.near = true;
      doCapture(); return true;
    }
  };
})();
