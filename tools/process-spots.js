// 裁掉 AI 生成图右下角的水印，并压缩成适合网页的 JPEG
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const DIR = path.resolve(__dirname, '../assets/spots');
const MAP = [
  ['Cute_isometric_cartoon_game_ba_2026-12-08T05-59-24.png', 'caiyuan'],
  ['Cute_isometric_cartoon_game_ba_2026-12-08T05-59-54.png', 'daotian'],
  ['Cute_isometric_cartoon_game_ba_2026-12-08T06-00-17.png', 'laoqiang'],
  ['Cute_isometric_cartoon_game_ba_2026-12-08T06-00-41.png', 'chitang'],
  ['Cute_isometric_cartoon_game_ba_2026-12-08T06-01-08.png', 'guanmu']
];
const CROP_BOTTOM = 110;   // 去掉水印区
const OUT_W = 1100;

(async () => {
  const browser = await puppeteer.launch({
    executablePath: EDGE, headless: 'new',
    args: ['--no-sandbox', '--allow-file-access-from-files']
  });
  const page = await browser.newPage();
  await page.goto('file:///' + path.resolve(__dirname,'blank.html').replace(/\\/g,'/'));

  for (const [src, name] of MAP) {
    const abs = path.join(DIR, src).replace(/\\/g, '/');
    const b64 = await page.evaluate(async (url, cropBottom, outW) => {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
      const sw = img.naturalWidth, sh = img.naturalHeight - cropBottom;
      const scale = outW / sw;
      const c = document.createElement('canvas');
      c.width = outW; c.height = Math.round(sh * scale);
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, sw, sh, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.86).split(',')[1];
    }, 'file:///' + abs, CROP_BOTTOM, OUT_W);
    const out = path.join(DIR, name + '.jpg');
    fs.writeFileSync(out, Buffer.from(b64, 'base64'));
    console.log(name + '.jpg', (fs.statSync(out).size / 1024).toFixed(0) + ' KB');
  }
  await browser.close();
})();
