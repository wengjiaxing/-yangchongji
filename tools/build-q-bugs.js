// Q 版代表虫 2×3 图 → 去白底裁边 → 32px 内精灵 → 内嵌 RGBA 虫精灵库
// 支持多批素材合并；用法: node tools/build-q-bugs.js
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const BASE = path.resolve(__dirname, '..');
const SAMPLE = path.join(BASE, 'assets', 'pixel-style-samples');
const OUT_DIR = path.join(SAMPLE, 'q-bugs');
const JS_OUT = path.join(BASE, 'assets', 'characters', 'q-bug-sprites.js');
const BATCHES = [
  { file: 'Q版代表虫6只.png',   keys: ['cai_shui', 'jin_shan', 'ting_shui', 'dujiao', 'yinghuo', 'xishuai'] },
  { file: 'Q版代表虫6只_2.png', keys: ['yudai', 'piaochong', 'tanglang', 'qiejia', 'tianniu', 'daohuang'] }
];

const EXTRACT = async (keys, src) => {
  function canvas(w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  }
  const im = new Image();
  await new Promise((res, rej) => { im.onload = res; im.onerror = rej; im.src = src; });
  const W = im.naturalWidth, H = im.naturalHeight;
  const full = canvas(W, H), fx = full.getContext('2d');
  fx.drawImage(im, 0, 0);
  const fd = fx.getImageData(0, 0, W, H), fp = fd.data;
  for (let i = 0; i < fp.length; i += 4) {
    if (fp[i + 3] < 60) { fp[i + 3] = 0; continue; }
    const min = Math.min(fp[i], fp[i + 1], fp[i + 2]);
    const chroma = Math.max(fp[i], fp[i + 1], fp[i + 2]) - min;
    fp[i + 3] = (min > 222 && chroma < 36) ? 0 : 255;
  }
  fx.putImageData(fd, 0, 0);

  function bounds(c, x0, y0, x1, y1) {
    const d = c.getContext('2d').getImageData(x0, y0, x1 - x0, y1 - y0).data;
    const w = x1 - x0;
    let ax = x1, ay = y1, bx = -1, by = -1;
    for (let y = 0; y < y1 - y0; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] > 0) {
          const gx = x0 + x, gy = y0 + y;
          if (gx < ax) ax = gx; if (gx > bx) bx = gx;
          if (gy < ay) ay = gy; if (gy > by) by = gy;
        }
      }
    }
    return bx < 0 ? null : { x0: ax, y0: ay, x1: bx + 1, y1: by + 1 };
  }
  function rgbaOf(c) {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let s = '';
    for (let i = 0; i < d.length; i += 4096) s += String.fromCharCode.apply(null, d.subarray(i, i + 4096));
    return btoa(s);
  }
  const out = {}, hiRes = {}, smalls = {};
  const cw = W / 3, ch = H / 2;
  keys.forEach((k, idx) => {
    const col = idx % 3, row = (idx / 3) | 0;
    const b = bounds(full, Math.floor(col * cw), Math.floor(row * ch), Math.floor((col + 1) * cw), Math.floor((row + 1) * ch));
    if (!b) throw new Error('empty cell ' + k);
    const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
    const hi = canvas(bw, bh);
    hi.getContext('2d').drawImage(full, b.x0, b.y0, bw, bh, 0, 0, bw, bh);
    const max = 32, sc = Math.min(max / bw, max / bh);
    const sw = Math.max(8, Math.round(bw * sc)), sh = Math.max(8, Math.round(bh * sc));
    const sm = canvas(sw, sh), sx = sm.getContext('2d');
    sx.imageSmoothingEnabled = true; sx.imageSmoothingQuality = 'high';
    sx.drawImage(hi, 0, 0, sw, sh);
    const d = sx.getImageData(0, 0, sw, sh), p = d.data;
    for (let i = 0; i < p.length; i += 4) p[i + 3] = p[i + 3] > 120 ? 255 : 0;
    sx.putImageData(d, 0, 0);
      out[k] = { w: sw, h: sh, rgba: rgbaOf(sm) };
      hiRes[k] = hi.toDataURL('image/png');
      smalls[k] = sm.toDataURL('image/png');
    });
  return { out, hiRes, smalls };
};

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files']
  });
  const page = await browser.newPage();
  const tmpHtml = path.join(SAMPLE, '_q_bugs.html');
  fs.writeFileSync(tmpHtml, '<!doctype html><body style="margin:0"></body>');
  await page.goto('file:///' + tmpHtml.replace(/\\/g, '/'), { waitUntil: 'load' });

  const allKeys = [], allOut = {}, allHiRes = {}, allSmalls = {};
  for (const batch of BATCHES) {
    const r = await page.evaluate(EXTRACT, batch.keys, encodeURIComponent(batch.file));
    batch.keys.forEach(k => {
      allKeys.push(k); allOut[k] = r.out[k]; allHiRes[k] = r.hiRes[k]; allSmalls[k] = r.smalls[k];
    });
  }
  const preview = await page.evaluate(async (keys, urls) => {
    const imgs = {};
    for (const k of keys) {
      const im = new Image();
      await new Promise((res, rej) => { im.onload = res; im.onerror = rej; im.src = urls[k]; });
      imgs[k] = im;
    }
    const scale = 6, gap = 10, cols = 6, rows = Math.ceil(keys.length / cols);
    const cw = Math.max(...keys.map(k => imgs[k].naturalWidth)) * scale;
    const pw = gap + cols * (cw + gap), ph = gap + rows * (32 * scale + gap);
    const c = document.createElement('canvas'); c.width = pw; c.height = ph;
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    x.fillStyle = '#F4EFE3'; x.fillRect(0, 0, pw, ph);
    keys.forEach((k, i) => {
      const col = i % cols, row = (i / cols) | 0;
      x.drawImage(imgs[k], gap + col * (cw + gap), gap + row * (32 * scale + gap),
        imgs[k].naturalWidth * scale, imgs[k].naturalHeight * scale);
    });
    return c.toDataURL('image/png');
  }, allKeys, allSmalls);

  for (const [k, url] of Object.entries(allHiRes)) {
    fs.writeFileSync(path.join(OUT_DIR, k + '.png'), Buffer.from(url.split(',')[1], 'base64'));
  }
  fs.writeFileSync(path.join(BASE, '.shots', 'q-bugs-sprites-preview.png'), Buffer.from(preview.split(',')[1], 'base64'));

  const js = '/* Q版代表虫精灵：由 Q版代表虫6只.png 与 Q版代表虫6只_2.png 切图去底生成，星级光环仍由引擎叠加；运行 node tools/build-q-bugs.js 重建 */\n' +
    'window.Q_BUG_SPRITES = (function () {\n' +
    '  var D = ' + JSON.stringify(allOut) + ';\n' +
    '  var cache = {};\n' +
    '  function get(key) {\n' +
    '    if (cache[key]) return cache[key];\n' +
    '    var s = D[key]; if (!s) return null;\n' +
    '    var bin = atob(s.rgba), d = new Uint8ClampedArray(bin.length);\n' +
    '    for (var i = 0; i < bin.length; i++) d[i] = bin.charCodeAt(i);\n' +
    '    var c = document.createElement("canvas"); c.width = s.w; c.height = s.h;\n' +
    '    c.getContext("2d").putImageData(new ImageData(d, s.w, s.h), 0, 0);\n' +
    '    return (cache[key] = c);\n' +
    '  }\n' +
    '  // 12 只精确虫种 id 优先；其余按翅型/甲型/直翅型映射到最贴近的代表虫，避免任何场景 emoji 残留\n' +
    '  function keyOf(sp) {\n' +
    '    if (!sp) return "cai_shui";\n' +
    '    var id = sp.id || "", shape = sp.shape || "";\n' +
    '    if (D[id]) return id;\n' +
    '    if (shape === "butterfly" || shape === "moth") {\n' +
    '      if (sp.rarity >= 3) return "yudai";\n' +
    '      return sp.rarity === 2 ? "jin_shan" : "cai_shui";\n' +
    '    }\n' +
    '    if (shape === "dragonfly" || shape === "mayfly") return "ting_shui";\n' +
    '    if (shape === "beetle" || shape === "bug") {\n' +
    '      if (id === "lachan" || id === "koutou") return "piaochong";\n' +
    '      if (id === "longshi" || id === "jinbu") return "dujiao";\n' +
    '      if (id === "shuimin" || id === "zhujie") return "tianniu";\n' +
    '      return "qiejia";\n' +
    '    }\n' +
    '    if (shape === "mantis") return "tanglang";\n' +
    '    if (shape === "grasshopper") return "daohuang";\n' +
    '    return "xishuai";\n' +
    '  }\n' +
    '  return { keys: Object.keys(D), get: get, keyOf: keyOf };\n' +
    '})();\n';
  fs.writeFileSync(JS_OUT, js, 'utf8');
  console.log('精灵尺寸:', allKeys.map(k => k + '=' + allOut[k].w + 'x' + allOut[k].h).join(', '));
  console.log('写入:', JS_OUT, '(' + js.length + ' bytes), 高清透明 PNG →', OUT_DIR);
  await browser.close();
  try { fs.unlinkSync(tmpHtml); } catch (e) {}
})().catch(e => { console.error(e); process.exit(1); });
