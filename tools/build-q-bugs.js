// Q 版代表虫 2×3 图 → 去白底裁边 → 32px 内精灵 → 内嵌 RGBA 虫精灵库
// 用法: node tools/build-q-bugs.js
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const BASE = path.resolve(__dirname, '..');
const SAMPLE = path.join(BASE, 'assets', 'pixel-style-samples');
const OUT_DIR = path.join(SAMPLE, 'q-bugs');
const JS_OUT = path.join(BASE, 'assets', 'characters', 'q-bug-sprites.js');
const KEYS = ['cai_shui', 'jin_shan', 'ting_shui', 'dujiao', 'yinghuo', 'xishuai'];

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

  const result = await page.evaluate(async (keys, src) => {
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
      return btoa(String.fromCharCode.apply(null, c.getContext('2d').getImageData(0, 0, c.width, c.height).data));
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
      smalls[k] = sm;
    });
    const scale = 6, gap = 10;
    let pw = gap, ph = 32 * scale + gap * 2;
    keys.forEach(k => { pw += smalls[k].width * scale + gap; });
    const pv = canvas(pw, ph), px = pv.getContext('2d');
    px.imageSmoothingEnabled = false;
    px.fillStyle = '#F4EFE3'; px.fillRect(0, 0, pw, ph);
    let cx = gap;
    keys.forEach(k => {
      px.drawImage(smalls[k], cx, gap, smalls[k].width * scale, smalls[k].height * scale);
      cx += smalls[k].width * scale + gap;
    });
    return { out, hiRes, preview: pv.toDataURL('image/png') };
  }, KEYS, encodeURIComponent('Q版代表虫6只.png'));

  for (const [k, url] of Object.entries(result.hiRes)) {
    fs.writeFileSync(path.join(OUT_DIR, k + '.png'), Buffer.from(url.split(',')[1], 'base64'));
  }
  fs.writeFileSync(path.join(BASE, '.shots', 'q-bugs-sprites-preview.png'), Buffer.from(result.preview.split(',')[1], 'base64'));

  const js = '/* Q版代表虫精灵：由 Q版代表虫6只.png 切图去底生成，星级光环仍由引擎叠加；运行 node tools/build-q-bugs.js 重建 */\n' +
    'window.Q_BUG_SPRITES = (function () {\n' +
    '  var D = ' + JSON.stringify(result.out) + ';\n' +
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
    '  // 精确虫种 id 优先；其余按形态映射到 6 只代表虫，避免任何场景 emoji 残留\n' +
    '  function keyOf(sp) {\n' +
    '    if (!sp) return "cai_shui";\n' +
    '    var id = sp.id || "", shape = sp.shape || "";\n' +
    '    if (D[id]) return id;\n' +
    '    if (shape === "butterfly" || shape === "moth") return sp.rarity >= 3 ? "jin_shan" : "cai_shui";\n' +
    '    if (shape === "dragonfly") return "ting_shui";\n' +
    '    if (shape === "beetle" || shape === "bug") return "dujiao";\n' +
    '    return "xishuai";\n' +
    '  }\n' +
    '  return { keys: Object.keys(D), get: get, keyOf: keyOf };\n' +
    '})();\n';
  fs.writeFileSync(JS_OUT, js, 'utf8');
  console.log('精灵尺寸:', KEYS.map(k => k + '=' + result.out[k].w + 'x' + result.out[k].h).join(', '));
  console.log('写入:', JS_OUT, '(' + js.length + ' bytes), 高清透明 PNG →', OUT_DIR);
  await browser.close();
  try { fs.unlinkSync(tmpHtml); } catch (e) {}
})().catch(e => { console.error(e); process.exit(1); });
