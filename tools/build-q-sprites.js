// Q 版角色表切图 → 去底裁边 → 16px 高对齐 SCALE.world.human → 内嵌 RGBA 精灵库
// 用法: node tools/build-q-sprites.js
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const BASE = path.resolve(__dirname, '..');
const SAMPLE = path.join(BASE, 'assets', 'pixel-style-samples');
const OUT_DIR = path.join(SAMPLE, 'q-sprites');
const JS_OUT = path.join(BASE, 'assets', 'characters', 'q-npc-sprites.js');
const CELL = 16; // = SCALE.world.human

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files']
  });
  const page = await browser.newPage();
  const tmpHtml = path.join(SAMPLE, '_q_sprites.html');
  fs.writeFileSync(tmpHtml, '<!doctype html><body style="margin:0"></body>');
  await page.goto('file:///' + tmpHtml.replace(/\\/g, '/'), { waitUntil: 'load' });

  const result = await page.evaluate(async (cell, castUrl, backUrl) => {
    function load(url) {
      return new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = rej;
        im.src = url;
      });
    }
    function canvas(w, h) {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      return c;
    }
    // 去纯底：白底(角色表) / 黑底(主角背面)
    function cut(img, mode) {
      const c = canvas(img.naturalWidth, img.naturalHeight);
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
      for (let i = 0; i < p.length; i += 4) {
        if (p[i + 3] < 60) { p[i + 3] = 0; continue; }
        const r = p[i], g = p[i + 1], b = p[i + 2];
        const min = Math.min(r, g, b), max = Math.max(r, g, b);
        const chroma = max - min;
        let bg = false;
        if (mode === 'white') bg = (min > 222 && chroma < 36);
        else if (mode === 'black') bg = (max < 42);
        if (bg) p[i + 3] = 0;
        else p[i + 3] = 255;
      }
      x.putImageData(d, 0, 0);
      return c;
    }
    function boundsOf(c) {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
      for (let y = 0; y < c.height; y++) {
        for (let xx = 0; xx < c.width; xx++) {
          if (d[(y * c.width + xx) * 4 + 3] > 0) {
            if (xx < x0) x0 = xx;
            if (xx > x1) x1 = xx;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      }
      return x1 < 0 ? null : { x0, y0, x1, y1 };
    }
    function crop(c, b) {
      const o = canvas(b.x1 - b.x0 + 1, b.y1 - b.y0 + 1);
      o.getContext('2d').drawImage(c, b.x0, b.y0, o.width, o.height, 0, 0, o.width, o.height);
      return o;
    }
    // 按列投影找 6 个独立人物簇
    function columns(c) {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      const cols = new Uint8Array(c.width);
      for (let xx = 0; xx < c.width; xx++) {
        let n = 0;
        for (let y = 0; y < c.height; y++) {
          if (d[(y * c.width + xx) * 4 + 3] > 0 && ++n > 2) { cols[xx] = 1; break; }
        }
      }
      const segs = [];
      let s = -1, gap = 0;
      for (let xx = 0; xx < c.width; xx++) {
        if (cols[xx]) {
          if (s < 0) s = xx;
          gap = 0;
        } else if (s >= 0) {
          gap++;
          if (gap > 12) { segs.push([s, xx - gap]); s = -1; gap = 0; }
        }
      }
      if (s >= 0) segs.push([s, c.width - 1]);
      return segs.filter(g => g[1] - g[0] > 40).sort((a, b) => a[0] - b[0]);
    }
    // 缩放到 cell 高，脚底贴底，硬边像素
    function toCell(c) {
      const h = cell, w = Math.max(8, Math.round(c.width * cell / c.height));
      const o = canvas(w, h);
      const x = o.getContext('2d');
      x.imageSmoothingEnabled = true;
      x.imageSmoothingQuality = 'high';
      x.drawImage(c, 0, 0, w, h);
      // 二值化 alpha，消除抗锯齿半透明
      const d = x.getImageData(0, 0, w, h), p = d.data;
      for (let i = 0; i < p.length; i += 4) p[i + 3] = p[i + 3] > 120 ? 255 : 0;
      x.putImageData(d, 0, 0);
      return o;
    }
    function rgbaOf(c) {
      return btoa(String.fromCharCode.apply(null, c.getContext('2d').getImageData(0, 0, c.width, c.height).data));
    }

    const cast = cut(await load(castUrl), 'white');
    const back = cut(await load(backUrl), 'alpha');
    const segs = columns(cast);
    const names = ['heroFront', 'general', 'weapon', 'cloth', 'jewelry', 'sect'];
    const out = {}, hiRes = {}, smalls = {};
    segs.slice(0, 6).forEach((g, i) => {
      const band = canvas(g[1] - g[0] + 1, cast.height);
      band.getContext('2d').drawImage(cast, g[0], 0, band.width, cast.height, 0, 0, band.width, cast.height);
      const b = boundsOf(band);
      const full = crop(band, b);
      const sm = toCell(full);
      out[names[i]] = { w: sm.width, h: sm.height, rgba: rgbaOf(sm) };
      hiRes[names[i]] = full.toDataURL('image/png');
      smalls[names[i]] = sm;
    });
    const bb = boundsOf(back);
    const backFull = bb ? crop(back, bb) : back;
    const backSm = toCell(backFull);
    out.heroBack = { w: backSm.width, h: backSm.height, rgba: rgbaOf(backSm) };
    hiRes.heroBack = backFull.toDataURL('image/png');
    smalls.heroBack = backSm;
    const order = names.concat(['heroBack']), sc = 8, gap = 8;
    let pw = gap;
    order.forEach(k => { pw += smalls[k].width * sc + gap; });
    const pv = canvas(pw, cell * sc + gap * 2), px = pv.getContext('2d');
    px.imageSmoothingEnabled = false;
    px.fillStyle = '#E8E0CC'; px.fillRect(0, 0, pv.width, pv.height);
    let cx = gap;
    order.forEach(k => { px.drawImage(smalls[k], cx, gap, smalls[k].width * sc, cell * sc); cx += smalls[k].width * sc + gap; });
    return { segs, out, hiRes, preview: pv.toDataURL('image/png') };
  }, CELL,
    encodeURIComponent('Q版角色表.png'),
    encodeURIComponent('Q版主角背面.png'));

  if (Object.keys(result.out).length !== 7) {
    console.error('切分数量异常:', result.segs.length, Object.keys(result.out));
    process.exit(1);
  }
  for (const [k, url] of Object.entries(result.hiRes)) {
    fs.writeFileSync(path.join(OUT_DIR, k + '.png'), Buffer.from(url.split(',')[1], 'base64'));
  }
  fs.writeFileSync(path.join(BASE, '.shots', 'q-sprites-preview.png'), Buffer.from(result.preview.split(',')[1], 'base64'));
  const js = '/* Q版像素角色精灵：由 Q版角色表 / Q版主角背面 切图去底按 SCALE.world.human=16 生成，请勿手改；运行 node tools/build-q-sprites.js 重建 */\n' +
    'window.Q_NPC_SPRITES = (function () {\n' +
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
    '  function mirror(src, flip) {\n' +
    '    if (!src) return null;\n' +
    '    var c = document.createElement("canvas"); c.width = src.width; c.height = src.height;\n' +
    '    var x = c.getContext("2d");\n' +
    '    if (flip) { x.translate(c.width, 0); x.scale(-1, 1); }\n' +
    '    x.drawImage(src, 0, 0);\n' +
    '    return c;\n' +
    '  }\n' +
    '  return { cell: ' + CELL + ', keys: Object.keys(D), get: get, mirror: mirror };\n' +
    '})();\n';
  fs.writeFileSync(JS_OUT, js, 'utf8');
  console.log('切分列段:', JSON.stringify(result.segs));
  console.log('精灵尺寸:', Object.entries(result.out).map(([k, v]) => k + '=' + v.w + 'x' + v.h).join(', '));
  console.log('写入:', JS_OUT, '(' + js.length + ' bytes), 高清透明 PNG →', OUT_DIR);
  await browser.close();
  try { fs.unlinkSync(tmpHtml); } catch (e) {}
})().catch(e => { console.error(e); process.exit(1); });
