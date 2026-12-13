// 新版场景自检：报错、截图、按钮真实点击
const puppeteer = require('puppeteer-core');
const path = require('path');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE = 'file:///' + path.resolve(__dirname, '../index.html').replace(/\\/g, '/');
const OUT = path.resolve(__dirname, '../.shots');

(async () => {
  const browser = await puppeteer.launch({
    executablePath: EDGE, headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--window-size=430,1100'],
    defaultViewport: { width: 430, height: 1100 }
  });
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text()); });
  page.on('requestfailed', r => errs.push('REQFAIL: ' + r.url().split('/').pop()));

  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('yangchongji_save_v4', JSON.stringify({
      region: 'shui', coin: 999, codex: {}, timeBase: Date.now() - (11 * 60 / 8) * 1000,
      weather: 'sun', weatherEnd: Date.now() + 86400000,
      farm: [{ id: null, level: 1, at: 0 }, { id: null, level: 1, at: 0 }],
      slots: 2, newIds: [],
      unlocked: { chitang: true, guanmu: true }
    }));
  });
  await page.goto(FILE, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 1200));

  const camBefore = await page.evaluate(() => ({ x: cam.x, y: cam.y }));
  // 真实点击「镇上」
  const chip = await page.$('.areaChip[data-area="town"]');
  const box = await chip.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await new Promise(r => setTimeout(r, 800));
  const camAfter = await page.evaluate(() => ({ x: cam.x, y: cam.y }));
  const townOk = Math.abs(camAfter.x - camBefore.x) > 20;

  // 点采集点 pin（先回到村子，让菜园热点在视野内）
  await page.evaluate(() => panTo(AREAS.village.x, AREAS.village.y, false));
  await new Promise(r => setTimeout(r, 400));
  const pin = await page.$('.pin[data-s="caiyuan"]');
  let pinOk = false, pinErr = '';
  if (pin) {
    const pb = await pin.boundingBox();
    await page.mouse.click(pb.x + pb.width / 2, pb.y + pb.height / 2);
    await new Promise(r => setTimeout(r, 700));
    pinOk = await page.evaluate(() => document.getElementById('spotView').classList.contains('show'));
  } else pinErr = 'pin 不存在';

  await page.evaluate(() => { if (typeof closeSpot === 'function') closeSpot(); });
  await new Promise(r => setTimeout(r, 400));

  const shot = async (name) => {
    const el = await page.$('#scene');
    await el.screenshot({ path: path.join(OUT, name + '.png') });
  };
  await page.evaluate(() => { panTo(AREAS.village.x, AREAS.village.y, false); });
  await new Promise(r => setTimeout(r, 400));
  await shot('v2-village');
  await page.evaluate(() => { panTo(AREAS.town.x, AREAS.town.y, false); });
  await new Promise(r => setTimeout(r, 400));
  await shot('v2-town');
  await page.evaluate(() => { panTo(43 * 16, 50 * 16, false); });
  await new Promise(r => setTimeout(r, 400));
  await shot('v2-pond');

  // 子场景截图
  await page.evaluate(() => openSpot('caiyuan'));
  await new Promise(r => setTimeout(r, 900));
  await shot('v2-spot-caiyuan');
  await page.evaluate(() => { closeSpot(); openSpot('chitang'); });
  await new Promise(r => setTimeout(r, 900));
  await shot('v2-spot-chitang');

  console.log(JSON.stringify({ townOk, camBefore, camAfter, pinOk, pinErr, errs }, null, 1));
  await browser.close();
})();
