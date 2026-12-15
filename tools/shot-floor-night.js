// 复现用户反馈场景：夜晚 + 旋转视角，核对地板铺装是否干净
const puppeteer = require('puppeteer-core');
(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('yangchongji_save_v4') || '{}');
    s.timeBase = Date.now(); s.weather = 'night'; s.weatherEnd = 0;
    localStorage.setItem('yangchongji_save_v4', JSON.stringify(s));
  });
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
  await new Promise(r => setTimeout(r, 2600));
  await page.evaluate(() => window.__scene3d.setAzimuth(Math.PI / 4 + 0.6));
  await new Promise(r => setTimeout(r, 400));
  await page.screenshot({ path: 'C:/Users/Administrator/WorkBuddy/2026-12-07-18-30-02/.shots/floor-night.png' });
  console.log('saved floor-night.png');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
