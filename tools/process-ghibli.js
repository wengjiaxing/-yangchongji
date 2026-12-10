// 把吉卜力风 AI 图抠成透明底 billboard。
// 关键：从四条边泛洪，只抹掉与边缘连通的白色/近白区域。
// 角色围裙是米白但在人物内部、不与边缘连通，会被正确保留。
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const RAW = path.resolve(__dirname, '../assets/ghibli/raw');
const OUT = path.resolve(__dirname, '../assets/ghibli');

const MAP = [
  ['Studio_Ghibli_background_paint_2026-12-10T08-13-53.png', 'house', 512],
  ['Studio_Ghibli_animation_charac_2026-12-10T08-14-09.png', 'hero', 256],
  ['Studio_Ghibli_background_paint_2026-12-10T08-14-22.png', 'tree', 512]
];

(async () => {
  const browser = await puppeteer.launch({
    executablePath: EDGE, headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage();
  await page.goto('about:blank');

  for (const [src, name, maxDim] of MAP) {
    const file = path.join(RAW, src);
    if (!fs.existsSync(file)) { console.log('MISS', src); continue; }
    const b64 = fs.readFileSync(file).toString('base64');
    const out = await page.evaluate(async (b64, maxDim) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + b64;
      await img.decode();
      const W = img.width, H = img.height;
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, W, H);
      const p = d.data;

      // 白色判定：RGB 都高且彼此接近（近白，允许轻微暖/冷偏色）
      function isWhite(i) {
        const r = p[i], g = p[i + 1], b = p[i + 2];
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        return mn >= 224 && (mx - mn) <= 22;
      }
      // 从边缘泛洪：只有与画面边缘连通的白色才置透明
      const seen = new Uint8Array(W * H);
      const stack = [];
      function push(xx, yy) {
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) return;
        const k = yy * W + xx;
        if (seen[k]) return;
        seen[k] = 1;
        if (!isWhite(k * 4)) return;
        p[k * 4 + 3] = 0;
        stack.push(k);
      }
      for (let xx = 0; xx < W; xx++) { push(xx, 0); push(xx, H - 1); }
      for (let yy = 0; yy < H; yy++) { push(0, yy); push(W - 1, yy); }
      while (stack.length) {
        const k = stack.pop();
        const xx = k % W, yy = (k / W) | 0;
        push(xx - 1, yy); push(xx + 1, yy); push(xx, yy - 1); push(xx, yy + 1);
      }

      // 非连通白色（围裙、建筑墙面）保留为半透明边缘羽化：
      // 与已抠掉区域相邻的近白像素，按距离衰减 alpha，避免锯齿白边
      // 简单做法：对所有仍不透明的近白像素，若其 3 格内有透明像素则降 alpha
      for (let yy = 1; yy < H - 1; yy++) {
        for (let xx = 1; xx < W - 1; xx++) {
          const k = yy * W + xx;
          if (p[k * 4 + 3] === 0 || !isWhite(k * 4)) continue;
          let nearTrans = false;
          for (let dy = -3; dy <= 3 && !nearTrans; dy++) {
            for (let dx = -3; dx <= 3; dx++) {
              const nk = (yy + dy) * W + (xx + dx);
              if (p[nk * 4 + 3] === 0) { nearTrans = true; break; }
            }
          }
          if (nearTrans) p[k * 4 + 3] = Math.round(p[k * 4 + 3] * 0.35);
        }
      }
      x.putImageData(d, 0, 0);

      // 裁到非透明边界
      let x0 = W, y0 = H, x1 = 0, y1 = 0, found = false;
      for (let yy = 0; yy < H; yy++) {
        for (let xx = 0; xx < W; xx++) {
          if (p[(yy * W + xx) * 4 + 3] > 10) {
            found = true;
            if (xx < x0) x0 = xx;
            if (xx > x1) x1 = xx;
            if (yy < y0) y0 = yy;
            if (yy > y1) y1 = yy;
          }
        }
      }
      if (!found) return { error: 'all transparent' };
      const pad = 4;
      x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
      x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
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
    }, b64, maxDim);

    if (out.error) { console.log('FAIL', name, out.error); continue; }
    const buf = Buffer.from(out.data.split(',')[1], 'base64');
    fs.writeFileSync(path.join(OUT, name + '.png'), buf);
    console.log(name + '.png', out.w + 'x' + out.h, buf.length + 'B', 'crop', out.crop.join(','));
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
