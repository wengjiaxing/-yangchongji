/* 养虫记 v4 Canvas 2D 运行时 — 依据 ADR-001 替换 DOM/CSS 界面层，玩法规则全部来自 YCJ_Rules */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.YCJ_Game = factory();
})(typeof GameGlobal !== 'undefined' ? GameGlobal : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  var W = 430, H = 860, TABS_Y = 806, TABS_H = 54;

  function create(facade, rules, stateMod, UI, Sprites, canvas, ctx) {
    var ui = new UI(ctx, W, H);
    var sprites = new Sprites();
    sprites.ui = ui;
    var C = UI.C;
    var S = stateMod.load(facade);
    var activeTab = 'catch';
    var tutorialOn = !S.tutorial;
    var modal = null;
    var toastText = '', toastUntil = 0;
    var breedSel = [];
    var showResult = '';
    var dewAcc = 0;
    var nowMs = Date.now();

    var play = {
      active: false, nets: 5, combo: 0, go: false,
      startAction: null, startLabel: '开始这一局（5 网）', startDisabled: false,
      status: '选好网具与诱饵，点「开始这一局」',
      onArena: null, bugs: [], rocks: [], timers: [], t0: 0,
      field: { left: 40, dir: 1, speed: 40, y: 44 },
      bamboo: { bug: null, x: 50, y: -12, falling: false }
    };

    function toast(t) { toastText = t; toastUntil = Date.now() + 1900; }
    function setStatus(t, go) { play.status = t; play.go = !!go; }
    function schedule(fn, ms) {
      var id = setTimeout(function () {
        play.timers = play.timers.filter(function (x) { return x !== id; });
        fn();
      }, ms);
      play.timers.push(id);
      return id;
    }
    function clearTimers() {
      play.timers.forEach(function (id) { clearTimeout(id); });
      play.timers = [];
    }
    function closeModal() { modal = null; }
    function openModal(m) { modal = m; }
    function save() { stateMod.save(facade, S); }

    function stopPlay() {
      clearTimers();
      play.active = false; play.onArena = null; play.bugs = []; play.rocks = [];
      play.startAction = startRound;
      play.startLabel = '开始这一局（5 网）';
      play.startDisabled = false;
      play.go = false;
    }

    function useNet() {
      play.nets--;
      save();
      play.startLabel = S.weather + ' · 剩 ' + play.nets + ' 网';
      if (play.nets <= 0 && !play.active) schedule(function () { toast('这一局的网用完了，可重新开始'); }, 300);
    }

    function setupSpot() {
      var sp = rules.spotById(S.spot);
      play.status = '选好网具与诱饵，点「开始这一局」';
      play.go = false;
      stopPlay();
    }

    function startRound() {
      if (S.baits[S.bait] <= 0) { toast('诱饵用完了，点诱饵栏「+补」补货'); return; }
      S.baits[S.bait]--;
      save();
      play.nets = 5; play.combo = 0; play.active = true;
      play.startDisabled = true; play.startLabel = '进行中…';
      nextRound();
    }

    function nextRound() {
      if (play.nets <= 0) { stopPlay(); setStatus('这一局 5 网用完，点「重新开始」再来', false); return; }
      if (S.spot === 'field') startFieldRound();
      else if (S.spot === 'stream') startStreamRound();
      else if (S.spot === 'oldhouse') startOldRound();
      else if (S.spot === 'bamboo') startBambooRound();
      else startMarketRound();
    }

    /* 1. 桑田：预判移动抛网 */
    function startFieldRound() {
      play.active = true; play.bugs = []; play.rocks = [];
      var bug = rules.newBug(S);
      play.field.left = 12 + Math.random() * 55;
      play.field.dir = Math.random() < 0.5 ? 1 : -1;
      play.field.speed = 32 + Math.random() * 26;
      play.field.y = 44;
      play.t0 = nowMs;
      play.field.bug = bug;
      setStatus('虫在移动！点它将要跳到的位置抛网', false);
      play.onArena = function (px, py) {
        if (!play.active) return;
        var cx = play.field.left, cy = play.field.y;
        useNet();
        var d = Math.hypot(px - cx, (py - cy) * 1.9);
        if (d < 13) {
          play.combo++; stopPlay();
          var b = bug;
          if (play.combo >= 2) b.grade = Math.min(6, b.grade + 1);
          showCatch(b);
        } else {
          play.combo = 0;
          setStatus('网落空了，差一点！再预判一下方向', false);
          schedule(function () { if (play.nets > 0 && play.active) startFieldRound(); }, 450);
        }
      };
    }

    /* 2. 溪边：灯诱连击 */
    function spawnMoth(delay) {
      schedule(function () {
        if (!play.active) return;
        var bug = rules.newBug(S), a = Math.random() * 6.28, rad = 42;
        play.bugs.push({ bug: bug, x: 50 + Math.cos(a) * rad, y: 46 + Math.sin(a) * rad * 0.6 });
      }, delay);
    }
    function startStreamRound() {
      play.active = true; play.bugs = []; play.rocks = []; play.combo = 0;
      play.onArena = null;
      setStatus('点「点灯」引虫，再连续点住飞来的虫', false);
      play.startLabel = '点灯引虫';
      play.startDisabled = false;
      play.startAction = function () {
        if (!play.active) return;
        play.startDisabled = true; play.startLabel = '正在灯诱…';
        spawnMoth(0); spawnMoth(650); spawnMoth(1300);
        setStatus('虫飞来了！快点虫，连击可提品级', true);
      };
    }

    /* 3. 老屋：听声翻石 */
    function startOldRound() {
      play.active = true; play.bugs = []; play.combo = 0;
      play.onArena = null;
      var idx = Math.floor(Math.random() * 5), bug = rules.newBug(S);
      play.rocks = [];
      for (var i = 0; i < 5; i++) play.rocks.push({ i: i, x: 6 + i * 19, y: 38 + (i % 2) * 16, lift: false });
      play.oldhouse = { idx: idx, bug: bug, t0: nowMs };
      setStatus('听哪块石头下面在叫（波纹最亮），翻它！', false);
    }

    /* 4. 竹丛：摇枝接虫 */
    function startBambooRound() {
      play.active = true; play.bugs = []; play.rocks = []; play.combo = 0;
      play.onArena = null;
      play.bamboo = { bug: null, x: 50, y: -12, falling: false };
      setStatus('点「摇竹」抖下虫，趁落地前点住它', false);
      play.startLabel = '摇竹';
      play.startDisabled = false;
      play.startAction = function () {
        play.startDisabled = true; play.startLabel = '虫掉下来了！';
        play.bamboo.bug = rules.newBug(S);
        play.bamboo.x = 25 + Math.random() * 50;
        play.bamboo.y = -12;
        play.bamboo.falling = true;
        setStatus('快接住！点住下落的虫', true);
      };
    }

    /* 5. 夜市：开卵 / 换虫 */
    function startMarketRound() {
      play.active = false; play.bugs = []; play.rocks = []; play.onArena = null;
      setStatus('花 15 铜钱开一枚虫卵，或用 30 铜钱换地域限定虫', false);
      play.startLabel = '开虫卵（15 铜钱）';
      play.startDisabled = false;
      play.startAction = function () {
        if (S.coin < 15) { toast('铜钱不够'); return; }
        S.coin -= 15; save(); useNet();
        var g = Math.min(rules.NETS[S.net].cap, Math.floor(Math.random() * 4) + 1);
        showCatch(rules.newBug(S, g));
      };
    }

    function showCatch(bug, extra) {
      if (extra) extra(bug);
      S.caught[bug.id] = Math.max(S.caught[bug.id] || 0, bug.grade);
      save();
      var isNew = Object.keys(S.caught).length === 1;
      var sub = isNew ? '第一次抓到，已记进虫谱' : (play.combo >= 2 ? ('连击 ×' + play.combo + '，品级加成') : '这一网没白出');
      var price = rules.priceOf(bug);
      openModal({
        type: 'catch', bug: bug, sub: sub, price: price,
        buttons: [
          { label: '收进虫院', bg: C.sageD, color: C.white, stroke: C.sageD, weight: '600', onTap: function () {
            closeModal(); S.yard.unshift(bug); if (S.yard.length > 10) S.yard.length = 10;
            if (bug.cat === '蝶') rules.addQuest(S, 'catchButterfly', 1);
            save(); rules.checkQuests(S, toast); toast(bug.name + ' 住进虫院了'); nextRound();
          } },
          { label: '放生（+声望）', onTap: function () {
            closeModal(); S.rep += 1; rules.addQuest(S, 'release', 1);
            save(); rules.checkQuests(S, toast); toast('放生积德，声望 +1'); nextRound();
          } },
          { label: '卖出', onTap: function () {
            closeModal(); S.coin += price; save(); toast('卖出 ' + bug.name + '，铜钱 +' + price); nextRound();
          } },
          { label: '先放一放', full: true, onTap: function () { closeModal(); nextRound(); } }
        ]
      });
    }

    function tick(dt, now) {
      nowMs = now;
      dewAcc += dt;
      if (dewAcc >= 1) {
        dewAcc -= 1;
        if (S.yard.length) { S.dew += rules.dewRateOf(S) / 2; save(); }
        stateMod.weatherTick(S, rules.WEATHERS, facade);
      }
      if (!play.active) return;
      if (S.spot === 'field') {
        var f = play.field;
        f.left += f.dir * f.speed * dt;
        if (f.left < 6) { f.left = 6; f.dir = 1; }
        if (f.left > 84) { f.left = 84; f.dir = -1; }
        if (Math.sin((now - play.t0) / 520) > 0.965) { f.left += f.dir * 7; f.dir = -f.dir; }
        f.y = 44 + Math.sin((now - play.t0) / 400) * 10;
      } else if (S.spot === 'stream') {
        play.bugs.forEach(function (it) {
          it.x += (50 - it.x) * dt * 0.85;
          it.y += (46 - it.y) * dt * 0.85;
        });
      } else if (S.spot === 'bamboo' && play.bamboo.falling) {
        play.bamboo.y += 2.6 * dt * 60;
        if (play.bamboo.y > 82) {
          useNet(); play.combo = 0; stopPlay();
          setStatus('漏掉了，虫钻进落叶里…', false);
          schedule(function () { if (play.nets > 0) nextRound(); }, 700);
        }
      }
    }

    /* ============ 绘制：抓虫主界面 ============ */
    function drawHUD() {
      ui.rect(14, 12, 326, 32, { fill: C.card, stroke: C.line, radius: 16, shadow: 4 });
      ui.text('铜钱 ' + Math.floor(S.coin), 26, 28, { size: 12, baseline: 'middle' });
      ui.text('露水 ' + Math.floor(S.dew), 128, 28, { size: 12, baseline: 'middle' });
      ui.text('声望 ' + S.rep, 230, 28, { size: 12, baseline: 'middle' });
      ui.button({ x: 356, y: 12, w: 30, h: 30, label: '?', radius: 15, size: 12, onTap: function () { tutorialOn = true; } });
    }

    function drawSpotBar() {
      var w = (402 - 4 * 5) / 5, x0 = 14, y = 238;
      rules.SPOTS.forEach(function (sp, i) {
        var ok = rules.unlocked(S, sp), on = S.spot === sp.id;
        var bg = on ? C.sageD : (ok ? C.card : '#EFE9DC');
        var color = on ? C.white : C.sub;
        ui.rect(x0 + i * (w + 5), y, w, 40, { fill: bg, stroke: C.line, radius: 10 });
        ui.text(sp.name, x0 + i * (w + 5) + w / 2, y + 7, { size: 11, color: color, align: 'center', weight: on ? '600' : 'normal' });
        ui.text(ok ? sp.way : sp.need, x0 + i * (w + 5) + w / 2, y + 22, { size: 9, color: color, align: 'center' });
        ui.hit(x0 + i * (w + 5), y, w, 40, function () {
          if (!ok) { toast('未解锁：需要' + sp.need); return; }
          S.spot = sp.id; save(); stopPlay(); setupSpot();
        }, 'spot', 'spot:' + sp.id);
      });
    }

    var ARENA = { x: 26, y: 366, w: 378, h: 225 };

    function arenaDeco(spot) {
      var m = {
        field: [[1, -10, 211, 118], [8, 280, 213, 106], [1, 290, 4, 58, 0.6]],
        stream: [[2, -12, 207, 136], [9, 262, 211, 124]],
        oldhouse: [[3, -12, 207, 92], [1, 278, 211, 92]],
        bamboo: [[4, -6, -8, 88], [4, 296, -8, 88, 0.9, true], [1, -8, 211, 96]],
        market: [[5, -6, 211, 112], [6, 310, 219, 60, 0.9]]
      }[spot] || [];
      m.forEach(function (d) {
        var px = ARENA.x + d[1], py = ARENA.y + d[2], sz = d[3];
        sprites.drawProp(ctx, 'p' + d[0], px, py, sz, sz, { alpha: d[4], flipX: d[5] });
      });
      sprites.drawProp(ctx, 'p7', ARENA.x + 320, ARENA.y + 6, 52, 52, { alpha: 0.72 });
    }

    function drawArena() {
      var a = ARENA, c = ctx;
      c.save();
      ui.roundRect(a.x, a.y, a.w, a.h, 12);
      var g = c.createLinearGradient(0, a.y, 0, a.y + a.h);
      g.addColorStop(0, '#F7F5E9'); g.addColorStop(0.72, '#E9EEDC'); g.addColorStop(1, '#DDE6CE');
      c.fillStyle = g; c.fill(); c.clip();
      c.strokeStyle = '#D9DFC9'; c.lineWidth = 1; c.stroke();
      arenaDeco(S.spot);

      if (S.spot === 'stream' && play.active) {
        sprites.drawProp(ctx, 'p6', a.x + a.w / 2 - 28, a.y + a.h * 0.46 - 28, 56, 56, { shadow: true });
        c.save(); c.shadowColor = 'rgba(198,146,58,0.55)'; c.shadowBlur = 30;
        c.strokeStyle = 'rgba(248,238,220,0.01)'; c.strokeRect(a.x + a.w / 2, a.y + a.h * 0.46, 1, 1);
        c.restore();
      }

      if (S.spot === 'field' && play.active && ui.hover && play.onArena) {
        var hx = (ui.hover.x - a.x) / a.w * 100, hy = (ui.hover.y - a.y) / a.h * 100;
        if (hx >= 0 && hx <= 100 && hy >= 0 && hy <= 100) {
          c.save(); c.setLineDash([4, 4]); c.strokeStyle = C.gold; c.lineWidth = 2;
          c.beginPath(); c.arc(ui.hover.x, ui.hover.y, 26, 0, 6.2832); c.stroke(); c.restore();
        }
      }

      /* 背景点击区域（先注册，精灵与按钮后注册以覆盖） */
      ui.hit(a.x, a.y, a.w, a.h, function (x, y) {
        if (!play.active || !play.onArena) return;
        play.onArena((x - a.x) / a.w * 100, (y - a.y) / a.h * 100);
      }, 'arena');

      if (S.spot === 'field' && play.active && play.field.bug) {
        var bx = a.x + play.field.left / 100 * a.w - 27;
        var by = a.y + play.field.y / 100 * a.h - 27;
        sprites.drawBug(ctx, play.field.bug.id, bx, by, 54, 54, play.field.bug.grade, play.field.bug.name);
      } else if (S.spot === 'stream' && play.active) {
        play.bugs.forEach(function (it) {
          var bx = a.x + it.x / 100 * a.w - 27, by = a.y + it.y / 100 * a.h - 27;
          sprites.drawBug(ctx, it.bug.id, bx, by, 54, 54, it.bug.grade, it.bug.name);
          ui.hit(bx, by, 54, 54, function () {
            if (!play.active) return;
            useNet(); play.combo++;
            var b = it.bug;
            if (play.combo >= 2) b.grade = Math.min(6, b.grade + 1);
            play.bugs = play.bugs.filter(function (z) { return z !== it; });
            stopPlay(); showCatch(b);
          }, 'moth', 'moth:' + it.bug.uid);
        });
      } else if (S.spot === 'oldhouse' && play.active) {
        var pulse = Math.floor((nowMs - play.oldhouse.t0) / 210);
        var activeNow = Math.floor(pulse / 2) % 2 === 0;
        play.rocks.forEach(function (r) {
          var rx = a.x + r.x / 100 * a.w - 35, ry = a.y + r.y / 100 * a.h - 35;
          var glow = r.i === play.oldhouse.idx && activeNow && !r.lift;
          if (glow) { ctx.shadowColor = 'rgba(198,146,58,0.95)'; ctx.shadowBlur = 10; }
          sprites.drawProp(ctx, 'p3', rx, ry, 70, 70, { alpha: r.lift ? 0.6 : 1, shadow: true });
          ctx.shadowBlur = 0;
          ui.hit(rx, ry, 70, 70, function () {
            if (!play.active) return;
            var k = r.i;
            useNet();
            if (k === play.oldhouse.idx) { play.combo++; stopPlay(); showCatch(play.oldhouse.bug); }
            else { r.lift = true; setStatus('空的，声音来自别处…', false);
              schedule(function () { if (play.nets > 0 && play.active) startOldRound(); }, 650); }
          }, 'rock', 'rock:' + r.i);
        });
      } else if (S.spot === 'bamboo' && play.bamboo.falling && play.bamboo.bug) {
        var bx = a.x + play.bamboo.x / 100 * a.w - 27, by = a.y + play.bamboo.y / 100 * a.h - 27;
        sprites.drawBug(ctx, play.bamboo.bug.id, bx, by, 54, 54, play.bamboo.bug.grade, play.bamboo.bug.name);
        ui.hit(bx, by, 54, 54, function () {
          if (!play.active || !play.bamboo.falling) return;
          useNet(); play.combo++; stopPlay(); showCatch(play.bamboo.bug);
        }, 'catchBug', 'catchBug:' + play.bamboo.bug.uid);
      } else if (S.spot === 'market') {
        ui.button({
          x: a.x + 19, y: a.y + a.h - 44, w: a.w - 38, h: 32,
          label: '与虫友换地域虫（30 铜钱）', bg: C.gold, color: C.white, stroke: C.gold, size: 12,
          onTap: function () {
            if (S.coin < 30) { toast('铜钱不够'); return; }
            if (play.nets <= 0) { toast('本局网数已用完'); return; }
            S.coin -= 30; useNet();
            var region = rules.CODEX.filter(function (c) { return c.name.indexOf('型') >= 0; });
            var sp = region[Math.floor(Math.random() * region.length)];
            showCatch(rules.makeBugFromCodex(sp, Math.min(rules.NETS[S.net].cap, 2 + Math.floor(Math.random() * 3))));
          }
        });
      }
      c.restore();
    }

    function drawPlayCard() {
      var sp = rules.spotById(S.spot);
      ui.rect(14, 286, 402, 390, { fill: C.card, stroke: C.line, radius: 14, shadow: 8 });
      ui.text(sp.name + ' · ' + sp.way, 26, 296, { size: 14, weight: '600' });
      ui.text(S.weather + ' · 剩 ' + play.nets + ' 网', 404, 298, { size: 11, color: C.sub, align: 'right' });
      ui.rect(26, 324, 378, 34, { fill: C.sageL, radius: 8 });
      ui.text(sp.hint, 34, 333, { size: 12, color: C.sageD, maxWidth: 362 });
      drawArena();
      ui.text(play.status, 215, 600, { size: 13, color: play.go ? C.sageD : C.ink, align: 'center', weight: '600', maxWidth: 374 });
    }

    function drawGearRow() {
      ui.rect(14, 684, 198, 52, { fill: C.card, stroke: C.line, radius: 10 });
      ui.rect(218, 684, 198, 52, { fill: C.card, stroke: C.line, radius: 10 });
      ui.text('网具', 22, 690, { size: 11, color: C.sageD, weight: '600' });
      ui.text('诱饵', 226, 690, { size: 11, color: C.sageD, weight: '600' });
      var nw = (182 - 8) / 3, bw = 36;
      rules.NETS.forEach(function (n, i) {
        var lock = S.net < n.id, on = S.net === n.id;
        ui.button({
          x: 22 + i * (nw + 4), y: 708, w: nw, h: 22, label: n.name, size: 10, radius: 6,
          bg: on ? C.sage : C.white, color: on ? C.white : C.sub, stroke: on ? C.sage : C.line,
          onTap: function () {
            if (S.net < n.id) {
              if (S.coin < n.cost) { toast('铜钱不够，需 ' + n.cost); return; }
              S.coin -= n.cost; S.net = n.id; toast('换上' + n.name + '，可捕至' + rules.GRADES[n.cap]);
            } else S.net = n.id;
            save();
          }
        });
      });
      rules.BAITS.forEach(function (b, i) {
        var on = S.bait === i;
        ui.button({
          x: 226 + i * (bw + 4), y: 708, w: bw, h: 22, label: b.name + ' ' + S.baits[i], size: 9.5, radius: 6,
          bg: on ? C.sage : C.white, color: on ? C.white : C.sub, stroke: on ? C.sage : C.line,
          onTap: function () { S.bait = i; save(); }
        });
      });
      ui.button({
        x: 226 + 4 * (bw + 4), y: 708, w: 24, h: 22, label: '+补', size: 9, radius: 6,
        color: C.gold, onTap: function () {
          if (S.coin < 10) { toast('铜钱不够，补货需 10 铜钱'); return; }
          S.coin -= 10; S.baits[S.bait] += 3; save(); toast('补了 3 个' + rules.BAITS[S.bait].name);
        }
      });
    }

    function drawCatch() {
      drawHUD();
      drawSpotBar();
      drawPlayCard();
      drawGearRow();
      ui.button({
        x: 14, y: 744, w: 402, h: 44, label: play.startLabel, size: 15, radius: 12,
        bg: C.sageD, color: C.white, stroke: C.sageD, weight: '600', disabled: play.startDisabled,
        onTap: function () { if (play.startAction) play.startAction(); }
      });
    }

    /* ============ 绘制：底部 Tab ============ */
    function drawTabs() {
      ui.rect(0, TABS_Y, W, TABS_H, { fill: C.card, stroke: C.line, lineWidth: 1 });
      var tabs = [['catch', '抓虫'], ['yard', '虫院'], ['show', '虫会'], ['quest', '委托'], ['codex', '虫谱']];
      var tw = W / 5;
      tabs.forEach(function (t, i) {
        var on = activeTab === t[0];
        if (on) ui.rect(i * tw + 4, TABS_Y + 7, tw - 8, 36, { fill: C.sageL, radius: 8 });
        ui.text(t[1], i * tw + tw / 2, TABS_Y + 25, {
          size: 11, align: 'center', baseline: 'middle', color: on ? C.sageD : C.sub, weight: on ? '600' : 'normal'
        });
        ui.hit(i * tw, TABS_Y, tw, TABS_H, function () {
          activeTab = t[0]; stopPlay(); if (t[0] === 'catch') setupSpot();
        }, 'tab', 'tab:' + t[0]);
      });
    }

    /* ============ 绘制：面板通用 ============ */
    var PANEL_TITLES = { yard: '我的虫院', show: '虫会评比', quest: '街坊委托', codex: '虫谱图鉴' };
    function drawPanelHeader(title) {
      ui.rect(0, 0, W, TABS_Y, { fill: C.paper });
      ui.text(title, 16, 18, { size: 17, weight: '600' });
      ui.button({ x: 326, y: 14, w: 88, h: 30, label: '返回抓虫', size: 12, onTap: function () {
        activeTab = 'catch'; stopPlay(); setupSpot();
      } });
    }
    function introBox(y, text) {
      var lines = ui.wrap(text, 378, 11.5), h = 18 + lines.length * 19;
      ui.rect(16, y, 398, h, { fill: C.sageL, stroke: '#CFDDC8', radius: 10 });
      ui.paragraph(text, 26, y + 9, 378, { size: 11.5, color: C.sageD, lineHeight: 19 });
      return y + h + 12;
    }
    function badge(x, y, label, gold) {
      var w = ui.measure(label, 10, '600') + 16;
      ui.rect(x, y, w, 18, { fill: gold ? C.goldL : C.sageL, radius: 9 });
      ui.text(label, x + w / 2, y + 9, { size: 10, color: gold ? '#8A601D' : C.sageD, align: 'center', baseline: 'middle', weight: '600' });
      return w;
    }

    /* ============ 虫院 ============ */
    function drawYard() {
      drawPanelHeader('我的虫院');
      ui.scroll('panel-yard', 0, 58, W, TABS_Y - 58, function () {
        var y = 6;
        var strip = ['f7', 'f1', 'f5', 'f8'];
        strip.forEach(function (k, i) { sprites.drawProp(ctx, k, 97 + i * 60, y, 56, 56, { shadow: true }); });
        y += 62;
        y = introBox(y, '虫子按「桑舍／水舍／夜舍」分区住，环境对口产露水更多。喂不同饲料走不同成长；两只虫还能配育出更高品级的下一代。');

        var rate = rules.dewRateOf(S);
        ui.rect(16, y, 398, 106, { fill: C.card, stroke: C.line, radius: 12, shadow: 4 });
        sprites.drawProp(ctx, 'f8', 28, y + 14, 52, 52);
        ui.text('露水', 90, y + 18, { size: 14, weight: '600' });
        ui.text('每秒约 ' + rate.toFixed(1) + ' 露水（放对分区产量 ×2.3）', 90, y + 40, { size: 11, color: C.sub, maxWidth: 250 });
        ui.text(Math.floor(S.dew), 398, y + 26, { size: 20, color: C.sageD, align: 'right', weight: '600' });
        ui.button({ x: 28, y: y + 70, w: 186, h: 28, label: '收下露水（换铜钱）', bg: C.sageD, color: C.white, stroke: C.sageD, size: 11,
          onTap: function () {
            var v = Math.floor(S.dew);
            if (v < 1) { toast('还没攒到露水'); return; }
            S.dew -= v; S.coin += Math.floor(v / 2); save(); toast('收下 ' + v + ' 露水，换 ' + Math.floor(v / 2) + ' 铜钱');
          } });
        ui.button({ x: 222, y: y + 70, w: 180, h: 28, label: '看视频双倍', bg: C.gold, color: C.white, stroke: C.gold, size: 11,
          onTap: function () {
            facade.ad.showRewarded('dew_double').then(function (ok) {
              if (!ok) { toast('广告暂未就绪，可稍后重试'); return; }
              var v = Math.floor(S.dew);
              if (v < 1) { toast('先让虫子攒一点露水'); return; }
              S.dew += v; save(); toast('演示广告：露水双倍 +' + v);
            });
          } });
        y += 118;

        ui.rect(16, y, 398, 116, { fill: C.card, stroke: C.line, radius: 12, shadow: 4 });
        sprites.drawProp(ctx, 'f9', 28, y + 12, 52, 52);
        ui.text('配育孵化', 90, y + 14, { size: 14, weight: '600' });
        ui.paragraph('勾选两只虫 → 产蛋 → 孵化，子代可能比父母高 1 档；双亲放归山林。', 90, y + 34, 306, { size: 11, color: C.sub, lineHeight: 16 });
        var pick = breedSel.length ? ('已选 ' + breedSel.map(function (u) {
          var it = S.yard.filter(function (x) { return x.uid === u; })[0]; return it ? it.name : '';
        }).join(' + ')) : '尚未选择（点虫右侧「配育」）';
        ui.text(pick, 28, y + 66, { size: 11, color: C.sub, maxWidth: 370 });
        ui.button({ x: 28, y: y + 82, w: 110, h: 26, label: '开始配育', bg: C.sageD, color: C.white, stroke: C.sageD, size: 11,
          disabled: breedSel.length !== 2 || !!S.egg,
          onTap: function () {
            if (breedSel.length !== 2) return;
            var a = S.yard.filter(function (x) { return x.uid === breedSel[0]; })[0];
            var b = S.yard.filter(function (x) { return x.uid === breedSel[1]; })[0];
            if (!a || !b) return;
            var base = Math.max(a.grade, b.grade), up = Math.random() < 0.45 ? 1 : 0;
            S.egg = { id: Math.random() < 0.5 ? a.id : b.id, grade: Math.min(6, base + up), from: a.name + ' + ' + b.name };
            S.yard = S.yard.filter(function (x) { return x.uid !== a.uid && x.uid !== b.uid; });
            breedSel = []; save(); toast('双亲放归山林，虫蛋已入巢，点「孵化虫蛋」');
          } });
        if (S.egg) ui.button({ x: 146, y: y + 82, w: 110, h: 26, label: '孵化虫蛋', bg: C.gold, color: C.white, stroke: C.gold, size: 11,
          onTap: function () {
            if (!S.egg) return;
            var e = S.egg, sp = rules.CODEX[e.id - 1];
            var bug = rules.makeBugFromCodex(sp, e.grade);
            S.yard.unshift(bug); S.caught[sp.id] = Math.max(S.caught[sp.id] || 0, e.grade); S.egg = null; save();
            openModal({ type: 'hatch', bug: bug, from: e.from, buttons: [{ label: '收进虫院', full: true, bg: C.sageD, color: C.white, stroke: C.sageD, weight: '600', onTap: closeModal }] });
          } });
        y += 128;

        var zoneFurn = { mulberry: 1, water: 3, night: 5 };
        rules.ZONES.forEach(function (z) {
          var list = S.yard.filter(function (it) { return it.zone === z.id; });
          var boxTop = y;
          ui.rect(16, boxTop, 398, 46, { fill: C.card, stroke: C.line, radius: 12, shadow: 3 });
          sprites.drawProp(ctx, 'f' + zoneFurn[z.id], 28, boxTop + 8, 30, 30);
          ui.text(z.name, 66, boxTop + 14, { size: 13, weight: '600' });
          ui.text(z.hint + ' · ' + list.length + ' 只', 398, boxTop + 16, { size: 11, color: C.sub, align: 'right' });
          y += 52;
          if (!list.length) {
            ui.rect(16, y, 398, 28, { fill: C.card, stroke: C.line, radius: 9 });
            ui.text('空着，把' + z.hint.replace('舒适', '') + '的虫放进来', 28, y + 7, { size: 11, color: C.sub });
            y += 34;
          }
          list.forEach(function (it) {
            var sp = rules.CODEX[it.id - 1];
            var food = ['桑叶', '蜜露', '小虫'][it.food || 0];
            var r = ((1 + it.grade * 0.5) * (sp.zone === it.zone ? 1.4 : 0.6)).toFixed(1);
            var rowH = 76;
            ui.rect(16, y, 398, rowH, { fill: C.card, stroke: C.line, radius: 10 });
            ui.rect(24, y + 10, 40, 40, { fill: C.paper2, radius: 20 });
            sprites.drawBug(ctx, it.id, 26, y + 12, 36, 36, it.grade, it.name);
            ui.text(it.name, 72, y + 10, { size: 13, weight: '600', maxWidth: 155 });
            badge(72 + Math.min(ui.measure(it.name, 13, '600'), 155) + 6, y + 11, rules.GRADES[it.grade]);
            sprites.drawProp(ctx, 'f' + [2, 4, 6][it.food || 0], 72, y + 36, 18, 18);
            ui.text(food + '喂养 · 每秒 +' + r + ' 露水', 94, y + 39, { size: 10, color: C.sub, maxWidth: 190 });
            /* 右列 2×2 四键 */
            ui.button({ x: 282, y: y + 8, w: 60, h: 28, label: '换区', size: 10, radius: 7, onTap: function () {
              var i = rules.ZONES.findIndex(function (zz) { return zz.id === it.zone; });
              it.zone = rules.ZONES[(i + 1) % rules.ZONES.length].id; save();
              toast(it.name + ' 搬到' + rules.zoneById(it.zone).name);
            } });
            ui.button({ x: 346, y: y + 8, w: 60, h: 28, label: '换饲料', size: 10, radius: 7, onTap: function () {
              it.food = ((it.food || 0) + 1) % 3; save(); toast(it.name + ' 改喂' + ['桑叶', '蜜露', '小虫'][it.food]);
            } });
            ui.button({ x: 282, y: y + 40, w: 60, h: 28, label: '卖', size: 10, radius: 7, onTap: function () {
              var i = S.yard.findIndex(function (x) { return x.uid === it.uid; }); if (i < 0) return;
              var p = rules.priceOf(it); S.coin += p; S.yard.splice(i, 1);
              breedSel = breedSel.filter(function (u) { return u !== it.uid; }); save();
              toast('卖出 ' + it.name + '，铜钱 +' + p);
            } });
            var sel = breedSel.indexOf(it.uid) >= 0;
            ui.button({ x: 346, y: y + 40, w: 60, h: 28, label: sel ? '已选' : '配育', size: 10, radius: 7,
              bg: sel ? C.sageD : C.card, color: sel ? C.white : C.ink, stroke: sel ? C.sageD : C.line,
              onTap: function () {
                var k = breedSel.indexOf(it.uid);
                if (k >= 0) breedSel.splice(k, 1);
                else { if (breedSel.length >= 2) breedSel.shift(); breedSel.push(it.uid); }
              } });
            y += rowH + 8;
          });
          y += 6;
        });
        ui.markContentBottom('panel-yard', y + 20);
      });
    }

    /* ============ 虫会 ============ */
    function drawShow() {
      drawPanelHeader('虫会评比');
      ui.scroll('panel-show', 0, 58, W, TABS_Y - 58, function () {
        var y = 6;
        y = introBox(y, '不打架，按品相（品级）＋ 稀有（星数）＋ 天气地域加成打分，三局两胜。排「初展／中展／压轴」有讲究，赢了得铜钱和声望，还能解锁新地点。');
        ui.rect(16, y, 398, 260, { fill: C.card, stroke: C.line, radius: 12, shadow: 4 });
        ui.text('本周虫会 · 乡野初展', 28, y + 12, { size: 14, weight: '600' });
        ui.text('今日天气：' + S.weather + '（同天气虫 +9 分，分区对口 +6 分）', 28, y + 34, { size: 11, color: C.sub });
        var ly = y + 56;
        [0, 1, 2].forEach(function (i) {
          var u = S.lineup[i], it = u ? S.yard.filter(function (x) { return x.uid === u; })[0] : null;
          ui.text(['初展', '中展', '压轴'][i], 28, ly + 8, { size: 11, color: C.sub });
          if (it) {
            ui.text(it.name + ' ' + rules.GRADES[it.grade], 110, ly + 6, { size: 12, weight: '600' });
            ui.text(rules.scoreOf(S, it) + ' 分', 402, ly + 7, { size: 11, color: C.sageD, align: 'right' });
          } else ui.text('空位', 110, ly + 7, { size: 11, color: C.sub });
          ly += 34;
        });
        ui.button({ x: 28, y: y + 164, w: 374, h: 34, label: '带入这 3 只参评', bg: C.sageD, color: C.white, stroke: C.sageD, size: 13,
          disabled: S.lineup.length !== 3,
          onTap: function () {
            var mine = S.lineup.map(function (u) { return S.yard.filter(function (x) { return x.uid === u; })[0]; }).filter(Boolean);
            if (mine.length !== 3) return;
            var base = 25 + S.showWin * 12;
            var opp = [base, base + 7, base + 15].map(function (v, i) { return v + (i % 2 ? 3 : 0); });
            var res = '', win = 0;
            for (var i = 0; i < 3; i++) {
              var ms = rules.scoreOf(S, mine[i]), os = opp[i] + (i === 2 ? 5 : 0), ok = ms >= os;
              if (ok) win++;
              res += ['初展', '中展', '压轴'][i] + ' · ' + mine[i].name + '  ' + ms + ' : ' + os + (ok ? ' 胜' : ' 负') + '\n';
            }
            var coin = win >= 2 ? 35 + win * 10 : 8, rep = win >= 2 ? 2 : 0;
            S.coin += coin; S.rep += rep; if (win >= 2) { S.showWin++; rules.addQuest(S, 'showWin', 1); }
            save(); rules.checkQuests(S, toast);
            showResult = (win >= 2 ? '评比获胜！' : '差一点，再养养虫') + ' 铜钱 +' + coin + (rep ? ' · 声望 +' + rep : '') +
              (S.showWin === 1 ? '\n已解锁「竹丛 · 摇枝接虫」！' : '') + '\n' + res;
          } });
        if (showResult) ui.paragraph(showResult, 28, y + 206, 374, { size: 11, color: C.sageD, lineHeight: 16 });
        y += 272;

        ui.rect(16, y, 398, 56, { fill: C.card, stroke: C.line, radius: 12 });
        ui.text('可从虫院选虫入列', 28, y + 10, { size: 13, weight: '600' });
        ui.text('点「入列」依次填入初展、中展、压轴；再点已入列的虫可移除。', 28, y + 30, { size: 10, color: C.sub });
        y += 66;
        if (!S.yard.length) {
          ui.rect(16, y, 398, 32, { fill: C.card, stroke: C.line, radius: 9 });
          ui.text('虫院还没有虫，先去抓几只', 28, y + 8, { size: 11, color: C.sub });
          y += 38;
        } else S.yard.forEach(function (it) {
          var on = S.lineup.indexOf(it.uid) >= 0;
          ui.rect(16, y, 398, 40, { fill: C.card, stroke: '#EAE2D2', radius: 8 });
          ui.text(it.name + '  ' + rules.GRADES[it.grade] + '  ' + rules.scoreOf(S, it) + '分', 28, y + 12, { size: 12 });
          ui.button({ x: 336, y: y + 6, w: 66, h: 28, label: on ? '移出' : '入列', size: 11,
            bg: on ? C.sageD : C.card, color: on ? C.white : C.ink, stroke: on ? C.sageD : C.line,
            onTap: function () {
              var k = S.lineup.indexOf(it.uid);
              if (k >= 0) S.lineup.splice(k, 1);
              else { if (S.lineup.length >= 3) S.lineup.shift(); S.lineup.push(it.uid); }
              save();
            } });
          y += 46;
        });
        ui.markContentBottom('panel-show', y + 20);
      });
    }

    /* ============ 委托 ============ */
    function drawQuests() {
      drawPanelHeader('街坊委托');
      ui.scroll('panel-quest', 0, 58, W, TABS_Y - 58, function () {
        var y = 6;
        y = introBox(y, '茶楼、药铺、绣娘会定期要特定虫子，按需求去对应地点抓，交付换铜钱和声望。');
        S.quests.forEach(function (q, i) {
          var can = q.p >= q.g;
          ui.rect(16, y, 398, 92, { fill: C.card, stroke: C.line, radius: 12, shadow: 4 });
          ui.text(q.n, 28, y + 12, { size: 13, weight: '600', maxWidth: 260 });
          badge(340, y + 11, Math.min(q.p, q.g) + '/' + q.g, can);
          ui.text('奖励：铜钱 ' + q.coin + ' · 声望 ' + q.rep, 28, y + 36, { size: 11, color: C.sub });
          ui.button({ x: 28, y: y + 58, w: 110, h: 26, label: can ? '交付领奖' : '进行中', size: 11,
            bg: can ? C.sageD : C.card, color: can ? C.white : C.sub, stroke: can ? C.sageD : C.line,
            disabled: !can,
            onTap: function () {
              if (q.p < q.g) return;
              S.coin += q.coin; S.rep += q.rep; S.questDone++;
              q.p = 0; q.ready = false; save();
              toast('交付成功！铜钱 +' + q.coin + '，声望 +' + q.rep + (S.questDone === 1 ? '，解锁「老屋 · 听声翻石」' : ''));
            } });
          y += 102;
        });
        ui.rect(16, y, 398, 74, { fill: C.card, stroke: C.line, radius: 12 });
        ui.text('交易摊 · 补货', 28, y + 10, { size: 13, weight: '600' });
        ui.text('诱饵每次出发消耗 1 个，10 铜钱补 3 个', 28, y + 30, { size: 11, color: C.sub });
        rules.BAITS.forEach(function (b, i) {
          ui.button({ x: 28 + i * 126, y: y + 48, w: 118, h: 22, label: b.name + ' +3', size: 10,
            onTap: function () {
              if (S.coin < 10) { toast('铜钱不够'); return; }
              S.coin -= 10; S.baits[i] += 3; save(); toast('补了 3 个' + b.name);
            } });
        });
        ui.markContentBottom('panel-quest', y + 90);
      });
    }

    /* ============ 虫谱 ============ */
    function drawCodex() {
      drawPanelHeader('虫谱图鉴');
      ui.scroll('panel-codex', 0, 58, W, TABS_Y - 58, function () {
        var y = 6;
        y = introBox(y, '36 种虫 × 7 档品级，灰色的是还没抓到的，提示它的偏好天气与地点。');
        ui.text('已发现 ' + Object.keys(S.caught).length + ' / 36 种', 16, y, { size: 12, color: C.sub });
        y += 22;
        var cw = (398 - 14) / 3, ch = 92;
        rules.CODEX.forEach(function (c, i) {
          var col = i % 3, row = Math.floor(i / 3);
          var x = 16 + col * (cw + 7), cy = y + row * (ch + 7);
          var g = S.caught[c.id];
          ui.rect(x, cy, cw, ch, { fill: C.card, stroke: g !== undefined ? C.sage : C.line, radius: 9 });
          if (g !== undefined) badge(x + cw / 2 - 24, cy + 5, rules.GRADES[g], true);
          else ui.text('未发现', x + cw / 2, cy + 8, { size: 10, color: C.sub, align: 'center' });
          var bx = x + cw / 2 - 19;
          ctx.save();
          if (g === undefined) ctx.globalAlpha = 0.25;
          sprites.drawBug(ctx, c.id, bx, cy + 24, 38, 38, 0, c.name);
          ctx.restore();
          ui.text(g !== undefined ? c.name : '？？？', x + cw / 2, cy + 65, { size: 10.5, color: g !== undefined ? C.ink : C.sub, align: 'center', maxWidth: cw - 8 });
          if (g === undefined) ui.text(c.weather + ' · ' + rules.spotById(c.spot).name, x + cw / 2, cy + 80, { size: 9, color: C.sub, align: 'center' });
        });
        ui.markContentBottom('panel-codex', y + Math.ceil(36 / 3) * (ch + 7) + 20);
      });
    }

    /* ============ 引导与弹窗 ============ */
    function drawOverlayBlock() {
      ui.rect(0, 0, W, H, { fill: 'rgba(59,48,40,0.5)' });
      ui.hit(0, 0, W, H, function () {}, 'overlay');
    }
    function drawTutorial() {
      drawOverlayBlock();
      var ch = 424, cy = (H - ch) / 2;
      ui.rect(40, cy, 350, ch, { fill: C.paper, stroke: C.line, radius: 18, shadow: 24, shadowColor: 'rgba(59,48,40,0.3)' });
      ui.text('欢迎来到《养虫记》', 60, cy + 20, { size: 20, weight: '600' });
      ui.text('这不是点一下就完事的游戏', 60, cy + 50, { size: 15, color: C.sageD, weight: '600' });
      var steps = [
        ['5 个地方 5 种抓法', '：预判抛网、灯诱连击、听声翻石、摇枝接虫、开卵换虫。'],
        ['每次出门有取舍', '：选网具、带诱饵、一局只有 5 网；抓到不满意的可以放生换声望。'],
        ['养虫、参评、接委托', '：回虫院分区喂养配育，挑 3 只去虫会评比赢声望，解锁新地点。']
      ];
      var sy = cy + 88;
      steps.forEach(function (s, i) {
        ui.rect(60, sy, 20, 20, { fill: C.sageD, radius: 10 });
        ui.text(String(i + 1), 70, sy + 10, { size: 11, color: C.white, align: 'center', baseline: 'middle', weight: '600' });
        ui.paragraph(s[0] + s[1], 88, sy, 282, { size: 12.5, lineHeight: 20 });
        sy += 78;
      });
      ui.button({ x: 60, y: cy + ch - 62, w: 310, h: 42, label: '开始第一局', bg: C.sageD, color: C.white, stroke: C.sageD, size: 14,
        weight: '600', onTap: function () { tutorialOn = false; S.tutorial = true; save(); } });
    }

    function drawModal() {
      drawOverlayBlock();
      var m = modal, ch = m.type === 'catch' ? 402 : 330, cy = (H - ch) / 2;
      ui.rect(40, cy, 350, ch, { fill: C.paper, stroke: C.line, radius: 18, shadow: 24, shadowColor: 'rgba(59,48,40,0.3)' });
      var bug = m.bug, y = cy + 20;
      ui.text(m.type === 'catch' ? '抓到啦！' : '孵出来啦！', 60, y, { size: 20, weight: '600' }); y += 30;
      ui.text(m.type === 'catch' ? m.sub : (m.from + ' 的后代'), 60, y, { size: 11, color: C.sub, maxWidth: 310 }); y += 20;
      ui.rect(137, y, 156, 156, { fill: C.paper2, radius: 78 });
      sprites.drawBug(ctx, bug.id, 141, y + 4, 148, 148, bug.grade, bug.name);
      y += 166;
      badge(60, y, rules.GRADES[bug.grade], true);
      ui.text(bug.name, 60, y + 24, { size: 20, weight: '600', maxWidth: 310 }); y += 52;
      for (var i = 0; i < 7; i++) {
        ui.rect(60 + i * 14, y, 8, 8, { fill: i <= bug.grade ? C.gold : C.line, radius: 4 });
      }
      y += 16;
      ui.text('稀有度 ' + '★'.repeat(bug.star) + ' · 适合 ' + rules.zoneById(bug.zone).name, 60, y, { size: 11, color: C.sub, maxWidth: 310 });
      y += 26;
      if (m.type === 'catch') {
        var bw = (310 - 14) / 3;
        m.buttons.slice(0, 3).forEach(function (b, i) {
          ui.button({ x: 60 + i * (bw + 7), y: y, w: bw, h: 34, label: b.label, size: 11, radius: 9,
            bg: b.bg || C.card, color: b.color || C.ink, stroke: b.stroke || C.line, weight: b.weight || 'normal', onTap: b.onTap });
        });
        ui.button({ x: 60, y: y + 42, w: 310, h: 30, label: m.buttons[3].label, size: 11, radius: 9, onTap: m.buttons[3].onTap });
      } else {
        var b0 = m.buttons[0];
        ui.button({ x: 60, y: y, w: 310, h: 36, label: b0.label, size: 12, bg: b0.bg, color: b0.color, stroke: b0.stroke, weight: b0.weight, onTap: b0.onTap });
      }
    }

    function drawToast() {
      if (!toastText || Date.now() > toastUntil) return;
      var w = Math.min(390, ui.measure(toastText, 12) + 30);
      ui.rect((W - w) / 2, 746, w, 32, { fill: C.ink, radius: 16 });
      ui.text(toastText, W / 2, 762, { size: 12, color: C.paper, align: 'center', baseline: 'middle', maxWidth: w - 24 });
    }

    function frame(dt, now) {
      tick(dt, now);
      ui.begin();
      ctx.clearRect(0, 0, W, H);
      sprites.drawBackground(ctx, W, H);
      if (activeTab === 'catch') drawCatch();
      else if (activeTab === 'yard') drawYard();
      else if (activeTab === 'show') drawShow();
      else if (activeTab === 'quest') drawQuests();
      else if (activeTab === 'codex') drawCodex();
      drawTabs();
      if (tutorialOn) drawTutorial();
      else if (modal) drawModal();
      drawToast();
    }

    setupSpot();

    return {
      ui: ui, sprites: sprites, frame: frame,
      getState: function () { return S; },
      /* 回归测试钩子：仅读取/驱动与双端一致的公开状态，不绕过规则 */
      debug: {
        getTab: function () { return activeTab; },
        setTab: function (t) { activeTab = t; stopPlay(); if (t === 'catch') setupSpot(); },
        closeTutorial: function () { tutorialOn = false; S.tutorial = true; save(); },
        isTutorialOn: function () { return tutorialOn; },
        getModal: function () { return modal; },
        getPlay: function () { return play; }
      }
    };
  }

  return { create: create, W: W, H: H };
});
