// S0 单屏概念契约验证：视角/密度/色板/投影/留白
const puppeteer = require('puppeteer-core');
const path = require('path');
let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) { pass++; console.log('OK  ' + msg); } else { fail++; console.log('FAIL ' + msg); } }
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('file:///' + path.resolve('S0_CONCEPT.html').replace(/\\/g, '/'), { waitUntil: 'load' });
  const d = await p.evaluate(() => {
    const st = window.V3_S0.stats();
    const c = window.V3_S0.getCanvas(), ctx = c.getContext('2d');
    const img = ctx.getImageData(0, 0, c.width, c.height).data;
    const set = new Set(); let ground = 0, pureBlack = 0, satSum = 0, n = 0;
    for (let i = 0; i < img.length; i += 4) {
      const r = img[i], g = img[i + 1], bl = img[i + 2];
      set.add((r << 16) | (g << 8) | bl);
      if (r === 0 && g === 0 && bl === 0) pureBlack++;
      const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl);
      const sat = mx ? (mx - mn) / mx : 0;
      satSum += sat; n++;
      if (sat < .38 && mx > 140) ground++;
    }
    return { st, colorCount: set.size, groundRatio: ground / n, pureBlack, avgSat: satSum / n };
  });
  ok(errs.length === 0, '无页面错误');
  ok(d.st.w === 360 && d.st.h === 560, '原生画布 360x560');
  ok(d.st.tile === 16, 'TILE=16px 网格');
  ok(d.st.heroH === 24, '主角 24px / 1.5格');
  ok(d.st.roofRatio >= .55 && d.st.roofRatio <= .65, '屋顶占比 55-65%（' + d.st.roofRatio.toFixed(2) + '）');
  ok(d.pureBlack === 0, '禁止纯黑描边');
  ok(d.colorCount <= 256, '受控像素色数 ≤256（' + d.colorCount + '）');
  ok(d.avgSat <= .32, '整体低饱和，含 10% 强调色后平均 ≤0.32（' + d.avgSat.toFixed(3) + '）');
  ok(d.groundRatio >= .45, '留白/低饱和基底 ≥45%（' + (d.groundRatio * 100).toFixed(1) + '%）');
  console.log('RESULT ' + pass + ' OK / ' + fail + ' FAIL');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
