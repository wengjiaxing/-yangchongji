const puppeteer = require('puppeteer-core');
const path = require('path');
(async () => {
  const mode = process.argv[2] === 'detail' ? 'detail' : 'full';
  const stem = mode === 'detail' ? 'city-plan-v1-detail' : 'city-plan-v1';
  const vp = mode === 'detail' ? { width: 1680, height: 1080 } : { width: 1800, height: 1300 };
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--allow-file-access-from-files']
  });
  const p = await b.newPage();
  await p.setViewport({ width: vp.width, height: vp.height, deviceScaleFactor: 1 });
  const file = path.resolve(stem + '.svg').replace(/\\/g, '/');
  await p.goto('file:///' + file, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 400));
  await p.screenshot({ path: stem + '.png', fullPage: false });
  await b.close();
  console.log(stem + '.png');
})();
