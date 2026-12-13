// 从现有吉卜力配色程序化生成水彩草地纹理（不消耗生图额度）。
// 用 puppeteer canvas 叠加多层柔和噪声 + 笔触斑块，输出可平铺纹理 PNG。
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const OUT = path.resolve('assets/g3d/ground-watercolor.png');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--no-sandbox', '--disable-gpu']
  });
  const p = await b.newPage();
  const dataUrl = await p.evaluate(() => {
    const S = 1024;
    const c = document.createElement('canvas'); c.width = c.height = S;
    const x = c.getContext('2d');
    // 底色：吉卜力暖绿
    x.fillStyle = '#a9c98a'; x.fillRect(0, 0, S, S);
    // 多层柔和色斑（水彩晕染）
    const cols = ['#b9d69c', '#9cc07e', '#c4dcaa', '#8fb572', '#d0e3b8'];
    for (let i = 0; i < 260; i++) {
      const cx = Math.random() * S, cy = Math.random() * S;
      const r = 30 + Math.random() * 130;
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      const col = cols[i % cols.length];
      g.addColorStop(0, col + '70'); g.addColorStop(1, col + '00');
      x.fillStyle = g;
      x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
    }
    // 细颗粒笔触
    for (let i = 0; i < 5000; i++) {
      x.fillStyle = Math.random() < .5 ? '#7ea05f18' : '#e3f0cf18';
      x.fillRect(Math.random() * S, Math.random() * S, 2 + Math.random() * 4, 1 + Math.random() * 2);
    }
    return c.toDataURL('image/png');
  });
  fs.writeFileSync(OUT, Buffer.from(dataUrl.split(',')[1], 'base64'));
  console.log('纹理已生成:', OUT, fs.statSync(OUT).size, 'bytes');
  await b.close();
})();
