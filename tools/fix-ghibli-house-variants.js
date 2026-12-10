// 修复吉卜力建筑变体（全部是"房屋上方奇怪背景"的根源）：
//  1) house.png 原图抠成不规则轮廓但内部仍包着蓝天/云/树+水印 → 用干净的 house3（三层小楼）水平镜像替换
//  2) house2.png 原图是完整插画（蓝天/云/树），泛洪去不干净 → 用干净的 house1 做水平镜像 + 暖色调变体替换
//  3) house3.png 做保守的边缘半透明米色清理，避免误伤房屋本体
// 全程只做 canvas 像素处理，不调用图片生成，不消耗额度。
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const GH = path.resolve(__dirname, '../assets/ghibli');
const DIR = path.join(GH, 'houses');

(async () => {
  const b = await puppeteer.launch({ executablePath: EDGE, headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.goto('about:blank');

  const src1 = fs.readFileSync(path.join(DIR, 'house1.png')).toString('base64');
  const src3 = fs.readFileSync(path.join(DIR, 'house3.png')).toString('base64');

  const result = await p.evaluate(async (src1, src3) => {
    const load = async (b64) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); return im; };
    const im1 = await load(src1), im3 = await load(src3);

    const mirror = (im) => {
      const W = im.width, H = im.height;
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.translate(W, 0); x.scale(-1, 1); x.drawImage(im, 0, 0);
      x.setTransform(1, 0, 0, 1, 0, 0);
      return c;
    };

    // ---- house.png (type0, 在 assets/ghibli/): house3 水平镜像 + 冷色调，与 house3 原色区分 ----
    const h0 = mirror(im3);
    {
      const w0 = h0.width, hh = h0.height;
      const x0 = h0.getContext('2d', { willReadFrequently: true });
      const d0 = x0.getImageData(0, 0, w0, hh), p0 = d0.data;
      for (let k = 0; k < w0 * hh; k++) {
        const i = k * 4;
        if (p0[i + 3] < 8) continue;
        p0[i]     = Math.min(255, Math.round(p0[i]     * 0.92));      // 略降红
        p0[i + 1] = Math.min(255, Math.round(p0[i + 1] * 0.96 + 2));
        p0[i + 2] = Math.min(255, Math.round(p0[i + 2] * 1.06 + 6));  // 略升蓝 → 冷灰调
      }
      x0.putImageData(d0, 0, 0);
    }
    const houseMain = h0.toDataURL('image/png');

    // ---- house2: house1 水平镜像 + 暖色调（偏棕黄，模拟不同材质）----
    const c = mirror(im1);
    const W = c.width, H = c.height;
    const x = c.getContext('2d', { willReadFrequently: true });
    const d = x.getImageData(0, 0, W, H), px = d.data;
    for (let k = 0; k < W * H; k++) {
      const i = k * 4;
      if (px[i + 3] < 8) continue;
      px[i]     = Math.min(255, Math.round(px[i]     * 1.06 + 10));
      px[i + 1] = Math.min(255, Math.round(px[i + 1] * 1.00 + 2));
      px[i + 2] = Math.min(255, Math.round(px[i + 2] * 0.80));
    }
    x.putImageData(d, 0, 0);
    const house2 = c.toDataURL('image/png');

    // ---- house3: 保守清理边缘半透明米色像素 ----
    const W3 = im3.width, H3 = im3.height;
    const c3 = document.createElement('canvas'); c3.width = W3; c3.height = H3;
    const x3 = c3.getContext('2d', { willReadFrequently: true });
    x3.drawImage(im3, 0, 0);
    const d3 = x3.getImageData(0, 0, W3, H3), p3 = d3.data;
    let cleaned = 0;
    for (let k = 0; k < W3 * H3; k++) {
      const i = k * 4, a = p3[i + 3];
      if (a <= 8 || a >= 250) continue;
      if (p3[i] > 205 && p3[i + 1] > 198 && p3[i + 2] > 185) { p3[i + 3] = 0; cleaned++; }
    }
    x3.putImageData(d3, 0, 0);
    const house3 = c3.toDataURL('image/png');
    return { houseMain, house2, house3, cleaned };
  }, src1, src3);

  fs.writeFileSync(path.join(GH, 'house.png'), Buffer.from(result.houseMain.split(',')[1], 'base64'));
  fs.writeFileSync(path.join(DIR, 'house2.png'), Buffer.from(result.house2.split(',')[1], 'base64'));
  fs.writeFileSync(path.join(DIR, 'house3.png'), Buffer.from(result.house3.split(',')[1], 'base64'));
  console.log('house.png  <- house3 水平镜像（type0 主建筑）');
  console.log('house2.png <- house1 镜像+暖色调');
  console.log('house3.png 清理半透明米色像素', result.cleaned);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
