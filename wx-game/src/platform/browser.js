/* 浏览器回退门面 — localStorage + 模拟广告，供同源回归与预览 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.YCJ_PlatformBrowser = factory();
})(typeof GameGlobal !== 'undefined' ? GameGlobal : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  function readJSON(path) {
    if (typeof window !== 'undefined' && window.YCJ_JSON && window.YCJ_JSON[path]) {
      return Promise.resolve(window.YCJ_JSON[path]);
    }
    return fetch(path).then(function (r) {
      if (!r.ok) throw new Error('fetch failed: ' + path);
      return r.json();
    });
  }

  function loadImage(path) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('image load failed: ' + path)); };
      img.src = path;
    });
  }

  return {
    name: 'browser',
    storage: {
      get: function (key) { try { return localStorage.getItem(key); } catch (e) { return null; } },
      set: function (key, val) { try { localStorage.setItem(key, val); } catch (e) {} }
    },
    system: {
      getWindowInfo: function () {
        return { windowWidth: window.innerWidth, windowHeight: window.innerHeight, pixelRatio: window.devicePixelRatio || 1 };
      }
    },
    assets: {
      readJSON: readJSON,
      loadImage: loadImage,
      ensureSubpackage: function () { return Promise.resolve(true); }
    },
    ad: {
      showRewarded: function () { return Promise.resolve(true); }
    },
    input: {
      bind: function (handlers, map, canvas) {
        function point(ev) {
          var r = canvas.getBoundingClientRect();
          var cx = ev.touches ? ev.touches[0].clientX : ev.clientX;
          var cy = ev.touches ? ev.touches[0].clientY : ev.clientY;
          return map(cx - r.left, cy - r.top);
        }
        canvas.addEventListener('touchstart', function (ev) {
          ev.preventDefault(); var p = point(ev); handlers.down(p.x, p.y);
        }, { passive: false });
        canvas.addEventListener('touchmove', function (ev) {
          ev.preventDefault(); var p = point(ev); handlers.move(p.x, p.y);
        }, { passive: false });
        canvas.addEventListener('touchend', function (ev) {
          ev.preventDefault(); var p = point(ev); handlers.up(p.x, p.y);
        }, { passive: false });
        canvas.addEventListener('mousedown', function (ev) { var p = point(ev); handlers.down(p.x, p.y); });
        canvas.addEventListener('mousemove', function (ev) { var p = point(ev); handlers.move(p.x, p.y); });
        window.addEventListener('mouseup', function (ev) { var p = point(ev); handlers.up(p.x, p.y); });
      }
    }
  };
});
