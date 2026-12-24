/* Canvas 2D 轻量 UI 套件：圆角卡片、文本、按钮、裁剪滚动、命中测试 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.YCJ_UI = factory();
})(typeof GameGlobal !== 'undefined' ? GameGlobal : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  var C = {
    ink: '#3B3028', sub: '#6E6254', paper: '#F6F0E2', paper2: '#EDE4CF',
    sage: '#5E7A5B', sageD: '#456047', sageL: '#E7EFE3', gold: '#C6923A',
    goldL: '#F8EEDC', red: '#B85B46', blue: '#5C7696', line: '#D9CEB8',
    card: 'rgba(252,249,241,0.95)', white: '#FFFFFF'
  };

  function UI(ctx, W, H) {
    this.ctx = ctx;
    this.W = W;
    this.H = H;
    this.regions = [];
    this.scrolls = {};
    this.scrollMeta = {};
    this.tx = 0;
    this.ty = 0;
    this.clip = null;
    this.downRegion = null;
    this.scrollDrag = null;
    this.dragging = false;
    this.hover = null;
  }

  UI.prototype.begin = function () {
    this.regions = [];
    this.scrollMeta = {};
    this.tx = 0; this.ty = 0; this.clip = null;
  };

  UI.prototype.roundRect = function (x, y, w, h, r) {
    var c = this.ctx;
    r = Math.min(r || 0, w / 2, h / 2);
    c.beginPath();
    if (r <= 0) { c.rect(x, y, w, h); return; }
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  };

  UI.prototype.rect = function (x, y, w, h, o) {
    o = o || {};
    x += this.tx; y += this.ty;
    var c = this.ctx;
    c.save();
    if (o.shadow) { c.shadowColor = o.shadowColor || 'rgba(59,48,40,0.09)'; c.shadowBlur = o.shadow; c.shadowOffsetY = o.shadowY || 3; }
    this.roundRect(x, y, w, h, o.radius || 0);
    if (o.fill) { c.fillStyle = o.fill; c.fill(); }
    c.restore();
    if (o.stroke) {
      c.save();
      this.roundRect(x, y, w, h, o.radius || 0);
      c.strokeStyle = o.stroke; c.lineWidth = o.lineWidth || 1; c.stroke();
      c.restore();
    }
  };

  UI.prototype.font = function (size, weight) {
    return (weight ? weight + ' ' : '') + size + 'px "PingFang SC","Microsoft YaHei",sans-serif';
  };

  UI.prototype.text = function (str, x, y, o) {
    o = o || {};
    x += this.tx; y += this.ty;
    var c = this.ctx;
    var size = o.size || 13;
    c.save();
    c.font = this.font(size, o.weight);
    c.fillStyle = o.color || C.ink;
    c.textAlign = o.align || 'left';
    c.textBaseline = o.baseline || 'top';
    if (o.maxWidth) c.fillText(String(str), x, y, o.maxWidth);
    else c.fillText(String(str), x, y);
    c.restore();
  };

  UI.prototype.measure = function (str, size, weight) {
    var c = this.ctx;
    c.save(); c.font = this.font(size || 13, weight);
    var w = c.measureText(String(str)).width;
    c.restore();
    return w;
  };

  UI.prototype.wrap = function (str, maxW, size, weight) {
    var lines = [], cur = '';
    String(str).split('\n').forEach(function (para) {
      cur = '';
      for (var i = 0; i < para.length; i++) {
        var t = cur + para[i];
        if (this.measure(t, size, weight) > maxW && cur) { lines.push(cur); cur = para[i]; }
        else cur = t;
      }
      lines.push(cur);
    }, this);
    return lines;
  };

  UI.prototype.paragraph = function (str, x, y, maxW, o) {
    o = o || {};
    var lines = this.wrap(str, maxW, o.size, o.weight);
    var lh = o.lineHeight || (o.size || 13) * 1.5;
    lines.forEach(function (ln, i) { this.text(ln, x, y + i * lh, o); }, this);
    return lines.length * lh;
  };

  UI.prototype.hit = function (x, y, w, h, onTap, tag, id) {
    var ax = x + this.tx, ay = y + this.ty;
    if (this.clip) {
      var cx = Math.max(ax, this.clip.x), cy = Math.max(ay, this.clip.y);
      var cw = Math.min(ax + w, this.clip.x + this.clip.w) - cx;
      var ch = Math.min(ay + h, this.clip.y + this.clip.h) - cy;
      if (cw <= 0 || ch <= 0) return;
      ax = cx; ay = cy; w = cw; h = ch;
    }
    var key = id || ((tag || '') + '@' + Math.round(ax) + ',' + Math.round(ay) + ',' + Math.round(w) + ',' + Math.round(h));
    this.regions.push({ x: ax, y: ay, w: w, h: h, onTap: onTap, tag: tag || '', key: key });
  };

  UI.prototype.button = function (o) {
    var bg = o.bg !== undefined ? o.bg : C.card;
    var stroke = o.stroke !== undefined ? o.stroke : C.line;
    var color = o.color || C.ink;
    var size = o.size || 12;
    var weight = o.weight || (o.primary ? '600' : 'normal');
    this.rect(o.x, o.y, o.w, o.h, {
      fill: bg, stroke: stroke, radius: o.radius !== undefined ? o.radius : 9,
      shadow: o.shadow || 0, shadowColor: o.shadowColor
    });
    this.text(o.label, o.x + o.w / 2, o.y + o.h / 2, {
      size: size, color: color, align: 'center', baseline: 'middle', weight: weight, maxWidth: o.w - 10
    });
    if (o.onTap && !o.disabled) this.hit(o.x, o.y, o.w, o.h, o.onTap, o.tag || ('button:' + o.label), o.id);
  };

  UI.prototype.scroll = function (key, x, y, w, h, drawFn) {
    var s = this.scrolls[key] || 0;
    var ax = x + this.tx, ay = y + this.ty;
    var prevTy = this.ty, prevClip = this.clip;
    var c = this.ctx;
    this.regions.push({ x: ax, y: ay, w: w, h: h, scrollKey: key, isScroll: true });
    c.save();
    c.beginPath(); c.rect(ax, ay, w, h); c.clip();
    this.clip = { x: ax, y: ay, w: w, h: h };
    this.ty = ay - s;
    drawFn();
    var contentH = this.scrollMeta[key] || 0;
    var max = Math.max(0, contentH - h);
    if (s > max) { this.scrolls[key] = max; s = max; this.ty = ay - s; }
    c.restore();
    this.ty = prevTy; this.clip = prevClip;
  };

  /* bottom 为滚动内容坐标系内的底部纵坐标（未叠加滚动偏移），每帧重置避免列表缩短后残留空白 */
  UI.prototype.markContentBottom = function (key, bottom) {
    this.scrollMeta[key] = bottom;
  };

  UI.prototype.topAt = function (x, y) {
    for (var i = this.regions.length - 1; i >= 0; i--) {
      var r = this.regions[i];
      if (!r.isScroll && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
    }
    return null;
  };

  UI.prototype.scrollAt = function (x, y) {
    for (var i = this.regions.length - 1; i >= 0; i--) {
      var r = this.regions[i];
      if (r.isScroll && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
    }
    return null;
  };

  UI.prototype.down = function (x, y) {
    this.downRegion = this.topAt(x, y);
    this.downKey = this.downRegion ? this.downRegion.key : null;
    this.scrollDrag = this.scrollAt(x, y);
    this.dragStart = { x: x, y: y, scroll: this.scrollDrag ? (this.scrolls[this.scrollDrag.scrollKey] || 0) : 0 };
    this.dragging = false;
  };

  UI.prototype.move = function (x, y) {
    this.hover = { x: x, y: y };
    if (this.scrollDrag && this.dragStart) {
      var dy = this.dragStart.y - y;
      if (Math.abs(dy) > 6 || Math.abs(x - this.dragStart.x) > 6) this.dragging = true;
      if (this.dragging) {
        var key = this.scrollDrag.scrollKey;
        var max = Math.max(0, (this.scrollMeta[key] || 0) - this.scrollDrag.h);
        this.scrolls[key] = Math.max(0, Math.min(max, this.dragStart.scroll + dy));
      }
    }
  };

  UI.prototype.up = function (x, y) {
    var r = this.topAt(x, y);
    if (!this.dragging && this.downKey && r && r.key === this.downKey && r.onTap &&
      x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      r.onTap(x, y);
    }
    this.downRegion = null;
    this.downKey = null;
    this.scrollDrag = null;
    this.dragging = false;
  };

  UI.C = C;
  return UI;
});
