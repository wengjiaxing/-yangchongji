// 地图美术改造实机截图：广场 / 师门 / 河岸 / 夜景
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width: 1440, height: 900 });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await p.evaluate(() => localStorage.clear());
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.evaluate(() => {
    const KEY = 'yangchongji_save_v4';
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    s.timeBase = Date.now() - (600 / 8) * 1000;
    s.weather = 'sun'; s.weatherEnd = 0;
    localStorage.setItem(KEY, JSON.stringify(s));
  });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 2400));

  const shot = async (x, z, zoom, file) => {
    await p.evaluate((cx, cz, zm) => {
      window.__scene3d.snapCamTo(cx, cz);
      if (zm !== 1) window.zoomBy(zm);
    }, x, z, zoom);
    await new Promise(r => setTimeout(r, 450));
    await p.screenshot({ path: '.shots/' + file });
  };
  const PX = v => 416 + (v - 900) * 0.4, PZ = v => 416 + (v - 665) * 0.4;
  const plaza = [PX(900), PZ(680)];
  await shot(plaza[0], plaza[1], 1.15, 'art-plaza.png');
  await shot(plaza[0], PZ(344), 1.15, 'art-sect.png');
  await shot(PX(420), PZ(1090), 1.15, 'art-river.png');
  await shot(PX(1335), PZ(380), 1.15, 'art-pond.png');

  // 夜间灯火
  await p.evaluate(() => {
    const KEY = 'yangchongji_save_v4';
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    s.timeBase = Date.now() - (1300 / 8) * 1000;
    s.weather = 'sun'; s.weatherEnd = 0;
    localStorage.setItem(KEY, JSON.stringify(s));
  });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 2400));
  await shot(plaza[0], plaza[1], 1.15, 'art-night.png');

  const counters = await p.evaluate(() => {
    const S = window.__scene3d;
    const themes = {}, nature = {};
    S.decor.concat(S.billboards, S.houses3d).forEach(e => {
      if (e.userData.themeKey) themes[e.userData.themeKey] = (themes[e.userData.themeKey] || 0) + 1;
      if (e.userData.natureKey) nature[e.userData.natureKey] = (nature[e.userData.natureKey] || 0) + 1;
    });
    return { themes, nature, tiles: Object.keys(window.PIXEL2D.tiles), statics: S.decor.length + S.billboards.length };
  });
  console.log('counters:', JSON.stringify(counters));
  console.log('page errors:', errs.length, errs.slice(0, 3));
  await b.close();
})();
