// 处理吉卜力角色三视角（正面/背面/侧面）成透明底、统一高度、脚底对齐。
// 三张来自 AI 生成（白底+角落"AI生成"水印），处理要点：
// 1) 边缘泛洪抠白底；2) 只保留最大连通域（清掉角落水印/噪点）；
// 3) 裁到非透明边界；4) 统一缩放到固定高度，脚底对齐到 canvas 底部。
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const RAW = path.resolve(__dirname, '../assets/ghibli/raw');
const OUT = path.resolve(__dirname, '../assets/ghibli/views');
const H_TARGET = 260;   // 统一高度（像素），脚底对齐

const MAP = [
  ['The_SAME_character_shown_in_th_2026-12-10T08-27-04.png', 'back'],
  ['The_SAME_character_shown_in_th_2026-12-10T08-27-55.png', 'side']
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: EDGE, headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage();
  await page.goto('about:blank');

  async function processFile(file) {
    const b64 = fs.readFileSync(file).toString('base64');
    return await page.evaluate(async (b64, H_TARGET) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + b64;
      await img.decode();
      const W = img.width, H = img.height;
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, W, H), p = d.data;

      function isWhite(i) {
        const r = p[i], g = p[i+1], b = p[i+2];
        const mx = Math.max(r,g,b), mn = Math.min(r,g,b);
        return mn >= 224 && (mx - mn) <= 22;
      }
      // 1) 边缘泛洪抠白
      const seen = new Uint8Array(W*H), stack = [];
      function push(xx, yy) {
        if (xx<0||yy<0||xx>=W||yy>=H) return;
        const k = yy*W+xx;
        if (seen[k]) return;
        seen[k] = 1;
        if (!isWhite(k*4)) return;
        p[k*4+3] = 0; stack.push(k);
      }
      for (let xx=0;xx<W;xx++){ push(xx,0); push(xx,H-1); }
      for (let yy=0;yy<H;yy++){ push(0,yy); push(W-1,yy); }
      while (stack.length) {
        const k = stack.pop(), xx = k%W, yy = (k/W)|0;
        push(xx-1,yy); push(xx+1,yy); push(xx,yy-1); push(xx,yy+1);
      }

      // 2) 连通域标记，只保留最大块（角色本体），清掉角落水印等小块
      const lab = new Int32Array(W*H).fill(-1);
      let comps = [];
      for (let k=0;k<W*H;k++) {
        if (lab[k]!==-1 || p[k*4+3]<=10) continue;
        const id = comps.length, q = [k]; lab[k] = id;
        let cnt=0, minx=W, maxx=0, miny=H, maxy=0;
        while (q.length) {
          const v = q.pop(), vx=v%W, vy=(v/W)|0; cnt++;
          if (vx<minx)minx=vx; if(vx>maxx)maxx=vx;
          if (vy<miny)miny=vy; if(vy>maxy)maxy=vy;
          const nb=[vx>0?v-1:-1, vx<W-1?v+1:-1, vy>0?v-W:-1, vy<H-1?v+W:-1];
          for (const n of nb) if(n>=0 && lab[n]===-1 && p[n*4+3]>10){ lab[n]=id; q.push(n); }
        }
        comps.push({cnt,minx,maxx,miny,maxy});
      }
      if (!comps.length) return {error:'all transparent'};
      let big=0; for(let i=1;i<comps.length;i++) if(comps[i].cnt>comps[big].cnt) big=i;
      for (let k=0;k<W*H;k++) if(lab[k]!==big) p[k*4+3]=0;

      // 边缘近白羽化（与正面处理一致，避免白边）
      for (let yy=1;yy<H-1;yy++) for (let xx=1;xx<W-1;xx++) {
        const k=yy*W+xx;
        if(p[k*4+3]===0 || !isWhite(k*4)) continue;
        let near=false;
        for(let dy=-3;dy<=3&&!near;dy++) for(let dx=-3;dx<=3;dx++){
          if(p[(yy+dy)*W+(xx+dx)*4+3]===0){ near=true; break; }
        }
        if(near) p[k*4+3]=Math.round(p[k*4+3]*0.35);
      }
      x.putImageData(d,0,0);

      // 3) 裁到非透明边界
      const b=comps[big];
      const pad=4;
      let x0=Math.max(0,b.minx-pad), y0=Math.max(0,b.miny-pad);
      let x1=Math.min(W-1,b.maxx+pad), y1=Math.min(H-1,b.maxy+pad);
      const cw=x1-x0+1, ch=y1-y0+1;
      // 4) 统一高度，脚底对齐（裁边底=脚底，缩放后贴 canvas 底部）
      const sc = H_TARGET/ch;
      const oc = document.createElement('canvas');
      oc.width=Math.max(1,Math.round(cw*sc)); oc.height=H_TARGET;
      const ox=oc.getContext('2d'); ox.imageSmoothingQuality='high';
      ox.drawImage(c,x0,y0,cw,ch,0,0,oc.width,oc.height);
      return {data:oc.toDataURL('image/png'),w:oc.width,h:oc.height,crop:[x0,y0,cw,ch]};
    }, b64, H_TARGET);
  }

  for (const [src, name] of MAP) {
    const file = path.join(RAW, src);
    if (!fs.existsSync(file)) { console.log('MISS', src); continue; }
    const out = await processFile(file);
    if (out.error) { console.log('FAIL', name, out.error); continue; }
    const buf = Buffer.from(out.data.split(',')[1], 'base64');
    fs.writeFileSync(path.join(OUT, name + '.png'), buf);
    console.log(name + '.png', out.w + 'x' + out.h, buf.length + 'B', 'crop', out.crop.join(','));
  }

  // 正面：复用已抠好的 hero.png，统一到相同高度、脚底对齐
  const frontFile = path.resolve(__dirname, '../assets/ghibli/hero.png');
  const fout = await page.evaluate(async (b64, H_TARGET) => {
    const img=new Image(); img.src='data:image/png;base64,'+b64; await img.decode();
    const sc=H_TARGET/img.height;
    const c=document.createElement('canvas'); c.width=Math.round(img.width*sc); c.height=H_TARGET;
    const x=c.getContext('2d'); x.imageSmoothingQuality='high';
    x.drawImage(img,0,0,c.width,c.height);
    return {data:c.toDataURL('image/png'),w:c.width,h:c.height};
  }, fs.readFileSync(frontFile).toString('base64'), H_TARGET);
  const fbuf=Buffer.from(fout.data.split(',')[1],'base64');
  fs.writeFileSync(path.join(OUT,'front.png'),fbuf);
  console.log('front.png',fout.w+'x'+fout.h,fbuf.length+'B');

  await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
