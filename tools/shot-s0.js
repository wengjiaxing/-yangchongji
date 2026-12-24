// S0 单屏概念验证截图
const puppeteer = require('puppeteer-core');
const path = require('path');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width: 900, height: 1300, deviceScaleFactor: 1 });
  const url = 'file:///' + path.resolve('S0_CONCEPT.html').replace(/\\/g, '/');
  await p.goto(url, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 300));
  const stats = await p.evaluate(() => window.V3_S0.stats());
  await p.screenshot({ path: '.shots/s0-concept.png' });
  const el = await p.$('#cv');
  await el.screenshot({ path: '.shots/s0-scene.png' });
  console.log('stats:', JSON.stringify(stats));
  console.log('page errors:', errs.length, errs.slice(0, 3));
  await b.close();
})();
