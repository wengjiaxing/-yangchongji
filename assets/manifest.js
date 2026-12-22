/* =========================================================================
   assets/manifest.js — 运行时加载与单文件内联的唯一清单
   index.multifile.html 的 document.write 与 build-standalone.py 的 JS_FILES
   都读取本文件，避免两处顺序不一致导致「多文件能跑、单文件白屏」。
   ========================================================================= */
window.__BUILD_MANIFEST__ = [
  'assets/vendor/three/three.min.js',
  'assets/SCALE.js',
  'assets/characters/characters.js',
  'assets/characters/hero-pixels.js',
  'assets/characters/hero-views.js',
  'scene3d.js',
  'rpg.js'
];
