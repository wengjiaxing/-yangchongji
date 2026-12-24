/* 双端启动器：画布缩放（长边 ≤1365）、输入映射、精灵加载与主循环 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.YCJ_Boot = factory();
})(typeof GameGlobal !== 'undefined' ? GameGlobal : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  function boot(facade, mods, canvas) {
    var ctx = canvas.getContext('2d');
    var W = mods.Game.W, H = mods.Game.H;
    var transform = { k: 1, fit: 1, ox: 0, oy: 0 };

    function layout() {
      var win = facade.system.getWindowInfo();
      var sw = win.windowWidth || W, sh = win.windowHeight || H, dpr = win.pixelRatio || 1;
      var k = Math.min(dpr, 1365 / Math.max(sw, sh));
      canvas.width = Math.max(1, Math.round(sw * k));
      canvas.height = Math.max(1, Math.round(sh * k));
      var fit = Math.min(sw / W, sh / H);
      transform = { k: k, fit: fit, ox: (sw - W * fit) / 2, oy: (sh - H * fit) / 2 };
      applyTransform();
    }
    function applyTransform() {
      var t = transform;
      ctx.setTransform(t.k * t.fit, 0, 0, t.k * t.fit, t.k * t.ox, t.k * t.oy);
    }
    function map(x, y) {
      return { x: (x - transform.ox) / transform.fit, y: (y - transform.oy) / transform.fit };
    }

    layout();
    var game = mods.Game.create(facade, mods.rules, mods.state, mods.UI, mods.Sprites, canvas, ctx);
    var G = typeof GameGlobal !== 'undefined' ? GameGlobal : (typeof window !== 'undefined' ? window : globalThis);
    G.YCJ_App = game;
    facade.input.bind({
      down: function (x, y) { game.ui.down(x, y); },
      move: function (x, y) { game.ui.move(x, y); },
      up: function (x, y) { game.ui.up(x, y); }
    }, map, canvas);

    var last = Date.now();
    function loop(now) {
      var dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      applyTransform();
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#E9E2D2';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
      game.frame(dt, now);
      requestAnimationFrame(loop);
    }

    game.sprites.load(facade).then(function () {
      requestAnimationFrame(loop);
    });
    return game;
  }

  return { boot: boot };
});
