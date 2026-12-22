// 像素风试样：去纯白底 + 裁透明边 + 缩放到面片可用尺寸
// 用法: node tools/cut-pixel-samples.js
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const DIR = path.resolve(__dirname, '..', 'assets', 'pixel-style-samples');
const ITEMS = [
  { src: '圆冠树.png', out: '圆冠树_cut.png', max: 512 },
  { src: '蓝池塘.png', out: '蓝池塘_cut.png', max: 512 },
];

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files'],
  });
  const page = await browser.newPage();
  const tmp = path.join(DIR, '_cut.html');
  for (const it of ITEMS) {
    fs.writeFileSync(tmp, '<!doctype html><body style="margin:0"><img id="im" src="' + encodeURI(it.src) + '"></body>');
    await page.goto('file:///' + tmp.replace(/\\/g, '/'), { waitUntil: 'load' });
    const dataUrl = await page.evaluate((max) => {
      const img = document.getElementById('im');
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height);
      const p = d.data;
      // 纯白背景 -> 透明；边缘抗锯齿像素按与白色的距离给 alpha
      for (let i = 0; i < p.length; i += 4) {
        const r = p[i], g = p[i + 1], b = p[i + 2];
        const min = Math.min(r, g, b);
        const chroma = Math.max(r, g, b) - min;
        if (min > 224 && chroma < 32) {
          p[i + 3] = 0;
        } else if (min > 200 && chroma < 45) {
          const a = Math.max(0, Math.min(255, Math.round((224 - min) * 10)));
          p[i + 3] = Math.min(p[i + 3], a);
        }
      }
      ctx.putImageData(d, 0, 0);
      // 裁掉全透明边
      let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
      for (let y = 0; y < c.height; y++) {
        for (let x = 0; x < c.width; x++) {
          if (p[(y * c.width + x) * 4 + 3] > 8) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      }
      const w = x1 - x0 + 1, h = y1 - y0 + 1;
      const out = document.createElement('canvas');
      const scale = Math.min(1, max / Math.max(w, h));
      out.width = Math.round(w * scale);
      out.height = Math.round(h * scale);
      const octx = out.getContext('2d');
      octx.imageSmoothingEnabled = false;
      octx.drawImage(c, x0, y0, w, h, 0, 0, out.width, out.height);
      return { url: out.toDataURL('image/png'), w: out.width, h: out.height, crop: [x0, y0, w, h] };
    }, it.max);
    fs.writeFileSync(path.join(DIR, it.out), Buffer.from(dataUrl.url.split(',')[1], 'base64'));
    console.log(it.out, dataUrl.w + 'x' + dataUrl.h, 'crop=' + dataUrl.crop.join(','));
  }
  if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  await browser.close();
})();
