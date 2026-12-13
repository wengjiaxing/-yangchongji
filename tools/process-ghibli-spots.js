// 处理吉卜力子场景插画：裁掉右下角"AI生成"水印，缩放对齐原版 1100x655。
// 水印在底部约 12% 区域，裁掉后比例接近原版，轻微拉伸可忽略（background-size:cover）。
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const RAW = path.resolve(__dirname, '../assets/ghibli/raw');
const OUT = path.resolve(__dirname, '../assets/ghibli/spots');
const W = 1100, H = 655;

// 源图 -> 目标场景 id
const MAP = [
  ['Studio_Ghibli_background_paint_2026-12-10T08-34-25.png', 'caiyuan'],
  ['Studio_Ghibli_background_paint_2026-12-10T08-34-46.png', 'daotian'],
  ['Studio_Ghibli_background_paint_2026-12-10T08-35-13.png', 'laoqiang'],
  ['Studio_Ghibli_background_paint_2026-12-10T08-35-33.png', 'chitang'],
  ['Studio_Ghibli_background_paint_2026-12-10T08-35-51.png', 'guanmu']
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await puppeteer.launch({ executablePath: EDGE, headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.goto('about:blank');
  for (const [src, name] of MAP) {
    const file = path.join(RAW, src);
    if (!fs.existsSync(file)) { console.log('MISS', src); continue; }
    const b64 = fs.readFileSync(file).toString('base64');
    const out = await p.evaluate(async (b64, W, H) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      // 裁掉底部 12% 去水印
      const ch = Math.round(img.height * 0.88);
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
      x.drawImage(img, 0, 0, img.width, ch, 0, 0, W, H);
      return c.toDataURL('image/jpeg', 0.88);
    }, b64, W, H);
    const buf = Buffer.from(out.split(',')[1], 'base64');
    fs.writeFileSync(path.join(OUT, name + '.jpg'), buf);
    console.log(name + '.jpg', buf.length + 'B');
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
