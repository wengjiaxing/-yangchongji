// Q 版地面小物件与树木水体变体 → 去白底裁边 → 按 SCALE.world 缩放到世界单位 → 内嵌 RGBA 精灵库
// 用法: node tools/build-q-nature.js
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const BASE = path.resolve(__dirname, '..');
const SAMPLE = path.join(BASE, 'assets', 'pixel-style-samples');
const OUT_DIR = path.join(SAMPLE, 'q-nature');
const JS_OUT = path.join(BASE, 'assets', 'characters', 'q-nature-sprites.js');
const BATCHES = [
  { file: 'Q版地面小物件9件.png', cols: 3, rows: 3,
    keys: ['rock2', 'stump', 'leaves', 'grassTuft2', 'mushroom', 'reed', 'gravel', 'ridge', 'wildflower'] },
  { file: 'Q版树木与水体变体6件.png', cols: 3, rows: 2,
    keys: ['treeRound2', 'osmanthus2', 'treePine2', 'bamboo2', 'stoneBank', 'lotus'] }
];
// 与 SCALE.world 同源的世界高度（1 canvas px = 1 世界单位）
const H = {
  rock2: 8, stump: 9.6, leaves: 4.8, grassTuft2: 4.8, mushroom: 6.4,
  reed: 9.6, gravel: 6.4, ridge: 8, wildflower: 6.4,
  treeRound2: 44, osmanthus2: 45.76, treePine2: 40.48, bamboo2: 48,
  stoneBank: 8, lotus: 9.6
};
const WATER_KEYS = { stoneBank: 1, lotus: 1 };

const EXTRACT = async (cfg) => {
  const { keys, cols, rows, src, heights, waterKeys } = cfg;
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  const im = new Image();
  await new Promise((res, rej) => { im.onload = res; im.onerror = rej; im.src = src; });
  const W = im.naturalWidth, Hh = im.naturalHeight;
  const full = canvas(W, Hh), fx = full.getContext('2d');
  fx.drawImage(im, 0, 0);
  const fd = fx.getImageData(0, 0, W, Hh), fp = fd.data;
  for (let i = 0; i < fp.length; i += 4) {
    if (fp[i + 3] < 60) { fp[i + 3] = 0; continue; }
    const r = fp[i], g = fp[i + 1], b = fp[i + 2];
    const min = Math.min(r, g, b), chroma = Math.max(r, g, b) - min;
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
  const cw = W / cols, ch = Hh / rows;
  keys.forEach((k, idx) => {
    const col = idx % cols, row = (idx / cols) | 0;
    const b = bounds(full, Math.floor(col * cw), Math.floor(row * ch),
      Math.floor((col + 1) * cw), Math.floor((row + 1) * ch));
    if (!b) throw new Error('empty cell ' + k);
    const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
    const hi = canvas(bw, bh);
    hi.getContext('2d').drawImage(full, b.x0, b.y0, bw, bh, 0, 0, bw, bh);
    // 石岸与荷叶：扣掉生成图自带的亮蓝水面，仅保留石块/荷叶/芦苇，以便叠加到引擎真实水面上
    if (waterKeys[k]) {
      const hd = hi.getContext('2d').getImageData(0, 0, bw, bh), p = hd.data;
      for (let i = 0; i < p.length; i += 4) {
        const r = p[i], g = p[i + 1], bl = p[i + 2];
        if (bl > 150 && bl > r + 60 && g > 110 && bl >= g + 10) p[i + 3] = 0;
      }
      hi.getContext('2d').putImageData(hd, 0, 0);
    }
    const targetH = heights[k];
    const sc = targetH / bh;
    const sw = Math.max(4, Math.round(bw * sc)), sh = Math.max(4, Math.round(targetH));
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
  const tmpHtml = path.join(SAMPLE, '_q_nature.html');
  fs.writeFileSync(tmpHtml, '<!doctype html><body style="margin:0"></body>');
  await page.goto('file:///' + tmpHtml.replace(/\\/g, '/'), { waitUntil: 'load' });

  const allKeys = [], allOut = {}, allHiRes = {}, allSmalls = {};
  for (const batch of BATCHES) {
    const r = await page.evaluate(EXTRACT, {
      keys: batch.keys, cols: batch.cols, rows: batch.rows,
      src: encodeURIComponent(batch.file), heights: H, waterKeys: WATER_KEYS
    });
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
    const props = keys.slice(0, 9), trees = keys.slice(9);
    const scale = 5, gap = 12, cell = 48 * scale;
    function rowOf(list, cols) {
      const cw = cols * (cell + gap) + gap, chh = cell + gap * 2;
      const c = document.createElement('canvas'); c.width = cw; c.height = chh;
      const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
      x.fillStyle = '#F4EFE3'; x.fillRect(0, 0, cw, chh);
      list.forEach((k, i) => {
        const im = imgs[k];
        x.drawImage(im, gap + i * (cell + gap) + (cell - im.naturalWidth * scale) / 2,
          gap + cell - im.naturalHeight * scale, im.naturalWidth * scale, im.naturalHeight * scale);
      });
      return c;
    }
    const r1 = rowOf(props, 9), r2 = rowOf(trees, 6);
    const c = document.createElement('canvas'); c.width = Math.max(r1.width, r2.width); c.height = r1.height + r2.height;
    const x = c.getContext('2d'); x.fillStyle = '#F4EFE3'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(r1, 0, 0); x.drawImage(r2, 0, r1.height);
    return c.toDataURL('image/png');
  }, allKeys, allSmalls);

  for (const [k, url] of Object.entries(allHiRes)) {
    fs.writeFileSync(path.join(OUT_DIR, k + '.png'), Buffer.from(url.split(',')[1], 'base64'));
  }
  fs.writeFileSync(path.join(BASE, '.shots', 'q-nature-sprites-preview.png'), Buffer.from(preview.split(',')[1], 'base64'));

  const js = '/* Q版自然精灵：由 Q版地面小物件9件.png 与 Q版树木与水体变体6件.png 切图去底生成，尺寸按 SCALE.world 世界单位；运行 node tools/build-q-nature.js 重建 */\n' +
    'window.Q_NATURE_SPRITES = (function () {\n' +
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
    '  return { keys: Object.keys(D), get: get, heights: ' + JSON.stringify(H) + ' };\n' +
    '})();\n';
  fs.writeFileSync(JS_OUT, js, 'utf8');
  console.log('精灵尺寸:', allKeys.map(k => k + '=' + allOut[k].w + 'x' + allOut[k].h).join(', '));
  console.log('写入:', JS_OUT, '(' + js.length + ' bytes), 高清透明 PNG →', OUT_DIR);
  await browser.close();
  try { fs.unlinkSync(tmpHtml); } catch (e) {}
})().catch(e => { console.error(e); process.exit(1); });
