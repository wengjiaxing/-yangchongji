/* 微信小游戏平台门面 — storage / ad / systemInfo / loader / input */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.YCJ_PlatformWX = factory();
})(typeof GameGlobal !== 'undefined' ? GameGlobal : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';
  var wx = typeof wx !== 'undefined' ? wx : (typeof GameGlobal !== 'undefined' ? GameGlobal.wx : null);

  function getWindowInfo() {
    if (wx.getWindowInfo) return wx.getWindowInfo();
    return wx.getSystemInfoSync();
  }

  function readJSON(path) {
    return new Promise(function (resolve, reject) {
      try {
        var fs = wx.getFileSystemManager();
        var text = fs.readFileSync(path, 'utf8');
        resolve(typeof text === 'string' ? JSON.parse(text) : text);
      } catch (e) { reject(e); }
    });
  }

  function loadImage(path) {
    return new Promise(function (resolve, reject) {
      try {
        var img = wx.createImage();
        img.onload = function () { resolve(img); };
        img.onerror = function (e) { reject(new Error('image load failed: ' + path)); };
        img.src = path;
      } catch (e) { reject(e); }
    });
  }

  function toLogical(e, map) {
    var t = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]);
    if (!t) return null;
    return map(t.clientX, t.clientY);
  }

  return {
    name: 'wx',
    storage: {
      get: function (key) { try { return wx.getStorageSync(key) || null; } catch (e) { return null; } },
      set: function (key, val) { wx.setStorageSync(key, val); }
    },
    system: { getWindowInfo: getWindowInfo },
    assets: {
      readJSON: readJSON,
      loadImage: loadImage,
      /* E2 非目标：不触发 wx.loadSubpackage / wx.preDownloadSubpackage；E3 接入分包加载 */
      ensureSubpackage: function () { return Promise.resolve(false); }
    },
    ad: {
      /* E2 非目标：广告位 adUnitId 未提供；E3 接入激励视频并严格按 res.isEnded 结算 */
      showRewarded: function () { return Promise.resolve(false); }
    },
    input: {
      bind: function (handlers, map) {
        wx.onTouchStart(function (e) { var p = toLogical(e, map); if (p) handlers.down(p.x, p.y); });
        wx.onTouchMove(function (e) { var p = toLogical(e, map); if (p) handlers.move(p.x, p.y); });
        wx.onTouchEnd(function (e) { var p = toLogical(e, map); if (p) handlers.up(p.x, p.y); });
      }
    }
  };
});
