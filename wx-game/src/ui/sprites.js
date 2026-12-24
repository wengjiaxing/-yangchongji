/* 图集精灵与首屏背景 — 按 E1 atlas-map.json 坐标裁切，分包未就绪时显示占位 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.YCJ_Sprites = factory();
})(typeof GameGlobal !== 'undefined' ? GameGlobal : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  var BUG_MAP = 'assets/wx/subpackages/art-bugs/atlas-map.json';
  var BUG_PNG = 'assets/wx/subpackages/art-bugs/bugs-atlas.png';
  var PROP_MAP = 'assets/wx/subpackages/art-props/atlas-map.json';
  var PROP_PNG = 'assets/wx/subpackages/art-props/props-atlas.png';
  var BG_PATH = 'assets/wx/main/courtyard.jpg';

  function Sprites() {
    this.bg = null;
    this.bugs = null;
    this.props = null;
    this.manifest = null;
  }

  Sprites.prototype.load = function (facade) {
    var self = this;
    return Promise.all([
      facade.assets.loadImage(BG_PATH).then(function (img) { self.bg = img; }).catch(function () {}),
      facade.assets.readJSON('assets/wx/main/manifest.json').then(function (m) { self.manifest = m; }).catch(function () {}),
      facade.assets.readJSON(BUG_MAP).then(function (map) {
        return facade.assets.loadImage(BUG_PNG).then(function (img) { self.bugs = { map: map, img: img }; });
      }).catch(function () {}),
      facade.assets.readJSON(PROP_MAP).then(function (map) {
        return facade.assets.loadImage(PROP_PNG).then(function (img) { self.props = { map: map, img: img }; });
      }).catch(function () {})
    ]);
  };

  Sprites.prototype.drawBackground = function (ctx, W, H) {
    if (this.bg && this.bg.width) {
      var iw = this.bg.width, ih = this.bg.height;
      var s = Math.max(W / iw, H / ih);
      var dw = iw * s, dh = ih * s;
      ctx.drawImage(this.bg, (W - dw) * 0.5, (H - dh) * 0.42, dw, dh);
    } else {
      ctx.fillStyle = '#EAE2CE';
      ctx.fillRect(0, 0, W, H);
    }
    ctx.fillStyle = 'rgba(246,240,226,0.64)';
    ctx.fillRect(0, 0, W, H);
  };

  function offset(s, x, y) {
    var u = s.ui;
    return { x: x + (u ? u.tx : 0), y: y + (u ? u.ty : 0) };
  }

  Sprites.prototype.drawBug = function (ctx, id, x, y, w, h, grade, name) {
    var p = offset(this, x, y); x = p.x; y = p.y;
    var atlas = this.bugs;
    var item = atlas && atlas.map && atlas.map.items[String(id)];
    ctx.save();
    if (grade >= 4) { ctx.shadowColor = 'rgba(214,160,66,0.9)'; ctx.shadowBlur = 7; }
    else { ctx.shadowColor = 'rgba(59,48,40,0.2)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 3; }
    if (item && atlas.img) {
      ctx.drawImage(atlas.img, item.x, item.y, item.w, item.h, x, y, w, h);
    } else {
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#EDE4CF';
      ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#456047';
      ctx.font = Math.round(w * 0.4) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText((name || '虫').slice(0, 1), x + w / 2, y + h / 2);
    }
    ctx.restore();
  };

  Sprites.prototype.drawProp = function (ctx, key, x, y, w, h, o) {
    var p = offset(this, x, y); x = p.x; y = p.y;
    o = o || {};
    var atlas = this.props;
    var item = atlas && atlas.map && atlas.map.items[key];
    ctx.save();
    if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
    if (o.flipX) { ctx.translate(x + w, y); ctx.scale(-1, 1); x = 0; y = 0; }
    if (o.shadow) { ctx.shadowColor = 'rgba(59,48,40,0.16)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 3; }
    if (item && atlas.img) {
      ctx.drawImage(atlas.img, item.x, item.y, item.w, item.h, x, y, w, h);
    } else {
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#E7EFE3';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#5E7A5B';
      ctx.font = '10px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(key, x + w / 2, y + h / 2);
    }
    ctx.restore();
  };

  return Sprites;
});
