/* =========================================================================
   assets/manifest.js — 运行时加载与单文件内联的唯一清单
   index.multifile.html 的 document.write 与 build-standalone.py 的 JS_FILES
   都读取本文件，避免两处顺序不一致导致「多文件能跑、单文件白屏」。
   默认引擎：scene2d-pixel.js（正交顶视 2D 像素）；THREE 2D 垫片供 rpg.js 复用。
   ========================================================================= */
window.__BUILD_MANIFEST__ = [
  'assets/SCALE.js',
  'assets/three2d-shim.js',
  'assets/pixel2d-art.js',
  'assets/city-plan-data.js',
  'assets/characters/characters.js',
  'assets/characters/hero-pixels.js',
  'assets/characters/hero-views.js',
  'assets/characters/q-npc-sprites.js',
  'assets/characters/q-bug-sprites.js',
  'assets/characters/q-nature-sprites.js',
  'assets/characters/q-building-sprites.js',
  'scene2d-pixel.js',
  'rpg.js'
];
