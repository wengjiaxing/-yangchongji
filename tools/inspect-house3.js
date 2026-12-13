// 采样 house3.png 边角残留像素，确认清理阈值
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const F = path.resolve(__dirname, '../assets/ghibli/houses/house3.png');

(async () => {
  const b = await puppeteer.launch({ executablePath: EDGE, headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.goto('about:blank');
  const b64 = fs.readFileSync(F).toString('base64');
  const out = await p.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const W = img.width, H = img.height;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, W, H), px = d.data;
    // 统计非透明像素中"近白/近米色"的分布
    const samples = [];
    const corners = [[2,2],[W-3,2],[2,H-3],[W-3,H-3],[(W/2)|0,H-3],[(W/2)|0,2],
      [Math.round(W*0.1),Math.round(H*0.9)],[Math.round(W*0.9),Math.round(H*0.9)]];
    for (const [xx,yy] of corners) {
      const i=(yy*W+xx)*4;
      samples.push({x:xx,y:yy,r:px[i],g:px[i+1],b:px[i+2],a:px[i+3]});
    }
    // 半透明/浅色非透明像素数量
    let lightOpaque=0, anyOpaque=0, semiTransparent=0;
    for (let k=0;k<W*H;k++){
      const i=k*4, a=px[i+3];
      if (a>10) { anyOpaque++; if (a<245) semiTransparent++;
        if (px[i]>200&&px[i+1]>195&&px[i+2]>185) lightOpaque++; }
    }
    return {W,H,samples,anyOpaque,lightOpaque,semiTransparent};
  }, b64);
  console.log(JSON.stringify(out, null, 2));
  await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
