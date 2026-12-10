// 处理吉卜力建筑变体：抠掉纯色背景（可能是米黄/白），从四角取样背景色，
// 边缘泛洪只抹与画面连通的背景区域，清掉角落"AI生成"水印，统一高度脚底对齐。
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const RAW = path.resolve(__dirname, '../assets/ghibli/raw');
const OUT = path.resolve(__dirname, '../assets/ghibli/houses');
const H_TARGET = 300;

const MAP = [
  ['Studio_Ghibli_background_paint_2026-12-10T08-37-28.png', 'house1'],
  ['Studio_Ghibli_background_paint_2026-12-10T08-37-54.png', 'house2'],
  ['Studio_Ghibli_background_paint_2026-12-10T08-38-13.png', 'house3']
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
    const out = await p.evaluate(async (b64, H_TARGET) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const W = img.width, H = img.height;
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, W, H), px = d.data;

      // 取四角+四边中点的平均色作为背景色
      const pts = [[2,2],[W-3,2],[2,H-3],[W-3,H-3],[(W/2)|0,2],[(W/2)|0,H-3],[2,(H/2)|0],[W-3,(H/2)|0]];
      let bg = [0,0,0];
      for (const [xx,yy] of pts) { const i=(yy*W+xx)*4; bg[0]+=px[i]; bg[1]+=px[i+1]; bg[2]+=px[i+2]; }
      bg = bg.map(v=>v/pts.length);
      function isBg(i) {
        const dr=px[i]-bg[0], dg=px[i+1]-bg[1], db=px[i+2]-bg[2];
        return Math.sqrt(dr*dr+dg*dg+db*db) < 40;
      }
      // 边缘泛洪
      const seen = new Uint8Array(W*H), stack = [];
      function push(xx,yy) {
        if(xx<0||yy<0||xx>=W||yy>=H) return;
        const k=yy*W+xx; if(seen[k]) return; seen[k]=1;
        if(!isBg(k*4)) return; px[k*4+3]=0; stack.push(k);
      }
      for(let xx=0;xx<W;xx++){push(xx,0);push(xx,H-1);}
      for(let yy=0;yy<H;yy++){push(0,yy);push(W-1,yy);}
      while(stack.length){const k=stack.pop(),xx=k%W,yy=(k/W)|0;push(xx-1,yy);push(xx+1,yy);push(xx,yy-1);push(xx,yy+1);}

      // 连通域：只保留最大块（建筑本体），清掉水印等小块
      const lab = new Int32Array(W*H).fill(-1);
      let comps=[];
      for(let k=0;k<W*H;k++){
        if(lab[k]!==-1||px[k*4+3]<=10) continue;
        const id=comps.length,q=[k];lab[k]=id;
        let cnt=0,minx=W,maxx=0,miny=H,maxy=0;
        while(q.length){
          const v=q.pop(),vx=v%W,vy=(v/W)|0;cnt++;
          if(vx<minx)minx=vx;if(vx>maxx)maxx=vx;if(vy<miny)miny=vy;if(vy>maxy)maxy=vy;
          const nb=[vx>0?v-1:-1,vx<W-1?v+1:-1,vy>0?v-W:-1,vy<H-1?v+W:-1];
          for(const n of nb) if(n>=0&&lab[n]===-1&&px[n*4+3]>10){lab[n]=id;q.push(n);}
        }
        comps.push({cnt,minx,maxx,miny,maxy});
      }
      if(!comps.length) return {error:'all transparent'};
      let big=0;for(let i=1;i<comps.length;i++) if(comps[i].cnt>comps[big].cnt) big=i;
      for(let k=0;k<W*H;k++) if(lab[k]!==big) px[k*4+3]=0;

      // 清角落水印："AI生成/WORK BUDDY"是近白小字，位于四角10%带内。
      // 只处理边缘带内、与背景色接近或近白的像素，避免误伤建筑白墙。
      function nearWhite(i){ return px[i]>=205 && px[i+1]>=205 && px[i+2]>=205; }
      const bx=Math.round(W*0.13), by=Math.round(H*0.12);
      for(let yy=0;yy<H;yy++) for(let xx=0;xx<W;xx++){
        const inCorner = yy<by || yy>=H-by || (xx<bx && yy<H*0.35) || (xx>=W-bx && yy<H*0.35);
        if(!inCorner) continue;
        const i=(yy*W+xx)*4;
        if(px[i+3]===0) continue;
        if(isBg(i) || nearWhite(i)) px[i+3]=0;
      }
      x.putImageData(d,0,0);

      const bb=comps[big],pad=4;
      const x0=Math.max(0,bb.minx-pad),y0=Math.max(0,bb.miny-pad);
      const x1=Math.min(W-1,bb.maxx+pad),y1=Math.min(H-1,bb.maxy+pad);
      const cw=x1-x0+1,ch=y1-y0+1;
      const sc=H_TARGET/ch;
      const oc=document.createElement('canvas');
      oc.width=Math.max(1,Math.round(cw*sc));oc.height=H_TARGET;
      const ox=oc.getContext('2d');ox.imageSmoothingQuality='high';
      ox.drawImage(c,x0,y0,cw,ch,0,0,oc.width,oc.height);
      return {data:oc.toDataURL('image/png'),w:oc.width,h:oc.height};
    }, b64, H_TARGET);
    if (out.error) { console.log('FAIL', name, out.error); continue; }
    const buf = Buffer.from(out.data.split(',')[1], 'base64');
    fs.writeFileSync(path.join(OUT, name + '.png'), buf);
    console.log(name + '.png', out.w + 'x' + out.h, buf.length + 'B');
  }
  await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
