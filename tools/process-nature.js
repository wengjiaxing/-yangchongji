// 把 AI 生成的植被图抠成透明底 billboard：去白底/棋盘格、去水印、裁边、缩放。
// 用 Edge + Canvas 处理像素，无需额外图像库。
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const RAW = path.resolve(__dirname, '../assets/nature/raw');
const OUT = path.resolve(__dirname, '../assets/nature');
const MAX = 384; // billboard 贴图最大边

const MAP = [
  ['A_lush_cluster_of_5_slender_ba_2026-12-10T00-35-24.png', 'bamboo'],
  ['A_single_small_osmanthus_tree__2026-12-10T00-35-42.png', 'osmanthus'],
  ['A_dense_tuft_of_wild_ferns_and_2026-12-10T00-35-54.png', 'ferns'],
  ['A_small_pile_of_rounded_moss_c_2026-12-10T00-36-05.png', 'rocks']
];

(async () => {
  const browser = await puppeteer.launch({
    executablePath: EDGE, headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage();
  await page.goto('about:blank');

  for (const [src, name] of MAP) {
    const file = path.join(RAW, src);
    if (!fs.existsSync(file)) { console.log('MISS', src); continue; }
    const b64 = fs.readFileSync(file).toString('base64');
    const out = await page.evaluate(async (b64, maxDim) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + b64;
      await img.decode();

      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height);
      const p = d.data;

      // 背景是白色或浅灰棋盘格（低饱和 + 高亮），主体是绿/棕/黄（有饱和度）。
      // 按饱和度做软阈值，顺带把半透明白色水印一起抹掉。
      for (let i = 0; i < p.length; i += 4) {
        const r = p[i], g = p[i + 1], b = p[i + 2];
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        const sat = mx - mn;
        let a = 255;
        if (sat < 16) a = 0;
        else if (sat < 34) a = Math.round((sat - 16) / 18 * 255);
        p[i + 3] = a;
      }
      x.putImageData(d, 0, 0);

      // 裁到非透明边界（留 8px 余量）
      let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0, found = false;
      for (let yy = 0; yy < c.height; yy++) {
        for (let xx = 0; xx < c.width; xx++) {
          if (p[(yy * c.width + xx) * 4 + 3] > 12) {
            found = true;
            if (xx < x0) x0 = xx;
            if (xx > x1) x1 = xx;
            if (yy < y0) y0 = yy;
            if (yy > y1) y1 = yy;
          }
        }
      }
      if (!found) return { error: 'all transparent' };
      const pad = 8;
      x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
      x1 = Math.min(c.width - 1, x1 + pad); y1 = Math.min(c.height - 1, y1 + pad);
      const cw = x1 - x0 + 1, ch = y1 - y0 + 1;

      const sc = Math.min(1, maxDim / Math.max(cw, ch));
      const oc = document.createElement('canvas');
      oc.width = Math.max(1, Math.round(cw * sc));
      oc.height = Math.max(1, Math.round(ch * sc));
      const ox = oc.getContext('2d');
      ox.imageSmoothingQuality = 'high';
      ox.drawImage(c, x0, y0, cw, ch, 0, 0, oc.width, oc.height);
      return { data: oc.toDataURL('image/png'), w: oc.width, h: oc.height,
               crop: [x0, y0, cw, ch] };
    }, b64, MAX);

    if (out.error) { console.log('FAIL', name, out.error); continue; }
    const buf = Buffer.from(out.data.split(',')[1], 'base64');
    const dest = path.join(OUT, name + '.png');
    fs.writeFileSync(dest, buf);
    console.log(name + '.png', out.w + 'x' + out.h, buf.length + 'B', 'crop', out.crop.join(','));
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
