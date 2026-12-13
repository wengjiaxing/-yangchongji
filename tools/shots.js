// 生成场景截图，用于目视检查
const puppeteer = require('puppeteer-core');
const path = require('path');

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE = 'file:///' + path.resolve(__dirname, '../index.html').replace(/\\/g, '/');
const OUT = path.resolve(__dirname, '../.shots');

(async () => {
  const browser = await puppeteer.launch({
    executablePath: EDGE, headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--window-size=430,1200'],
    defaultViewport: { width: 430, height: 1200 }
  });
  const page = await browser.newPage();
  page.on('pageerror', e => console.log('ERR:', e.message));
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('yangchongji_save_v4', JSON.stringify({
      region: 'shui', coin: 999, codex: {}, timeBase: Date.now() - (12 * 60 / 8) * 1000,
      weather: 'sun', weatherEnd: Date.now() + 86400000,
      farm: [{ id: null, level: 1, at: 0 }, { id: null, level: 1, at: 0 }],
      slots: 2, newIds: [], unlocked: { chitang: true, guanmu: true }
    }));
  });
  await page.goto(FILE, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 900));

  const shot = async (name) => {
    const el = await page.$('#scene');
    await el.screenshot({ path: path.join(OUT, name + '.png') });
    console.log('shot', name);
  };

  for (const [area, name] of [['village', 'village'], ['town', 'town'], ['wild', 'wild']]) {
    await page.evaluate((a) => { panTo(AREAS[a].x, AREAS[a].y, false); }, area);
    await new Promise(r => setTimeout(r, 300));
    await shot(name);
  }

  // 子场景
  await page.evaluate(() => openSpot('caiyuan'));
  await new Promise(r => setTimeout(r, 700));
  await shot('spot-caiyuan');
  await page.evaluate(() => { closeSpot(); openSpot('chitang'); });
  await new Promise(r => setTimeout(r, 700));
  await shot('spot-chitang');

  // 夜景
  await page.evaluate(() => {
    closeSpot();
    S.timeBase = Date.now() - ((22 * 60) / 8) * 1000;
    S.weather = 'night'; save(); renderScene();
    panTo(AREAS.village.x, AREAS.village.y, false);
  });
  await new Promise(r => setTimeout(r, 900));
  await shot('night');

  await browser.close();
})();
