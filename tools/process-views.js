// 角色多视角抠图：浅灰背景泛洪填充 + 去水印 + 统一尺寸/脚底锚点
// 输出 assets/characters/views/*.png（透明底，统一 height，脚底对齐）
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const RAW = path.resolve('assets/characters/views/raw');
const OUT = path.resolve('assets/characters/views');
const CANVAS_W = 112, CANVAS_H = 150; // 统一画布，脚底对齐
const FOOT_Y = 143;                     // 脚底所在行

// mode: sat=饱和度泛洪 / color=颜色距离泛洪(dist为阈值)
const MAP = [
  ['Full_body_character_turnaround_2026-12-10T04-21-15.png', 'front', 'sat', 40],
  ['Full_body_game_character__SIDE_2026-12-10T04-21-44.png', 'side', 'color', 55],
  ['Full_body_game_character__THRE_2026-12-10T04-21-58.png', 'back45', 'color', 48],
  ['Full_body_game_character__BACK_2026-12-10T04-24-31.png', 'back', 'color', 52]
];

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage();
  await page.goto('about:blank');

  for (const [src, name, mode, dist] of MAP) {
    const file = path.join(RAW, src);
    if (!fs.existsSync(file)) { console.log('MISS', src); continue; }
    const b64 = fs.readFileSync(file).toString('base64');
    const out = await page.evaluate(async (b64, CW, CH, FOOT, mode, dist) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + b64;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height);
      const p = d.data, W = c.width, H = c.height;

      let bg = [0,0,0];
      let isBg;
      if (mode === 'sat') {
        // 正面图：浅灰背景。低饱和泛洪。
        isBg = (i) => (Math.max(p[i],p[i+1],p[i+2])-Math.min(p[i],p[i+1],p[i+2])) < 40;
      } else {
        // 侧面/斜背：背景是均匀暖灰，用四角采样 + 颜色距离泛洪。
        const corners = [[3,3],[W-4,3],[3,H-4],[W-4,H-4]].map(([cx,cy])=>{
          const i=(cy*W+cx)*4; return [p[i],p[i+1],p[i+2]];
        });
        bg = [0,1,2].map(k=>Math.round(corners.reduce((s,c)=>s+c[k],0)/4));
        isBg = (i) => {
          const dr=p[i]-bg[0], dg=p[i+1]-bg[1], db=p[i+2]-bg[2];
          return (dr*dr+dg*dg+db*db) < dist*dist;
        };
      }

      // 从四边做泛洪，只抠与背景连通的区域（保留主体内部浅色）
      const visited = new Uint8Array(W*H);
      const stack = [];
      for (let xx=0; xx<W; xx++){ stack.push(xx); stack.push((H-1)*W+xx); }
      for (let yy=0; yy<H; yy++){ stack.push(yy*W); stack.push(yy*W+W-1); }
      while (stack.length){
        const idx = stack.pop();
        if (visited[idx]) continue;
        visited[idx] = 1;
        const i = idx*4;
        if (!isBg(i)) continue;
        p[i+3] = 0;
        const xx = idx % W, yy = (idx / W) | 0;
        if (xx>0) stack.push(idx-1);
        if (xx<W-1) stack.push(idx+1);
        if (yy>0) stack.push(idx-W);
        if (yy<H-1) stack.push(idx+W);
      }
      x.putImageData(d, 0, 0);

      // 找主体非透明边界（含柔化：alpha>10）
      let x0=W,y0=H,x1=0,y1=0,found=false;
      for (let yy=0; yy<H; yy++) for (let xx=0; xx<W; xx++){
        if (p[(yy*W+xx)*4+3] > 10){
          found=true;
          if(xx<x0)x0=xx; if(xx>x1)x1=xx; if(yy<y0)y0=yy; if(yy>y1)y1=yy;
        }
      }
      if (!found) return { error: 'all transparent', bg };

      // 缩放：按高度铺满到 CANVAS_H - 上边距，脚底对齐 FOOT
      const cw=x1-x0+1, ch=y1-y0+1;
      const targetH = FOOT - 6; // 脚底留 6px
      const sc = targetH / ch;
      const dw = Math.round(cw*sc), dh = targetH;
      const dx = Math.round((CW-dw)/2), dy = FOOT - dh;

      const oc = document.createElement('canvas');
      oc.width=CW; oc.height=CH;
      const ox = oc.getContext('2d');
      ox.imageSmoothingQuality='high';
      ox.drawImage(c, x0,y0,cw,ch, dx,dy,dw,dh);
      return { data: oc.toDataURL('image/png'), w:CW, h:CH, bg,
               srcSize:[W,H], crop:[x0,y0,cw,ch], placed:[dx,dy,dw,dh] };
    }, b64, CANVAS_W, CANVAS_H, FOOT_Y, mode, dist);

    if (out.error) { console.log('FAIL', name, JSON.stringify(out)); continue; }
    const buf = Buffer.from(out.data.split(',')[1], 'base64');
    fs.writeFileSync(path.join(OUT, name + '.png'), buf);
    console.log(name + '.png', out.w+'x'+out.h, buf.length+'B', 'bg', out.bg.join(','), 'crop', out.crop.join(','));
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
