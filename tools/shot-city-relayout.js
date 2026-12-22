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
  await new Promise(r => setTimeout(r, 2600));

  const info = await p.evaluate(() => {
    const C = window.__scene3d.cityPlan;
    return { plaza: C.plaza, wall: C.wall, npcs: window.__rpg.debugCityNpcs() };
  });
  console.log('plan:', JSON.stringify(info.plaza), JSON.stringify(info.wall));
  console.log('npcs:', info.npcs.map(n => n.id + '=' + Math.round(n.x) + ',' + Math.round(n.z)).join(' | '));

  // 全景：拉远镜头 + 居中城廓
  const overview = async (az, file) => {
    await p.evaluate((a, cx, cz) => {
      window.zoomBy(1.6);
      window.__scene3d.setAzimuth(a);
      window.__scene3d.setPlayerPos(cx, cz);
      window.__scene3d.snapCamTo(cx, cz);
    }, az, info.plaza[0], info.plaza[1]);
    await new Promise(r => setTimeout(r, 500));
    await p.screenshot({ path: '.shots/' + file });
  };
  await overview(Math.PI / 4, 'city-relayout-overview.png');
  await overview(Math.PI / 2, 'city-relayout-rot90.png');

  // 商业街近景：靠近武器店 NPC
  const wp = info.npcs.find(n => n.id === 'weapon');
  await p.evaluate((x, z) => {
    window.zoomBy(1 / 1.6);
    window.__scene3d.setAzimuth(Math.PI / 4);
    window.__scene3d.setPlayerPos(x, z);
    window.__scene3d.snapCamTo(x, z);
  }, wp.x, wp.z);
  await new Promise(r => setTimeout(r, 500));
  await p.screenshot({ path: '.shots/city-relayout-shops.png' });

  // 夜景
  await p.evaluate((cx, cz) => {
    const s = JSON.parse(localStorage.getItem('yangchongji_save_v4') || '{}');
    s.timeBase = Date.now() - (1300 / 8) * 1000;
    s.weather = 'sun'; s.weatherEnd = 0;
    localStorage.setItem('yangchongji_save_v4', JSON.stringify(s));
    window.__scene3d.setPlayerPos(cx, cz);
    window.__scene3d.snapCamTo(cx, cz);
  }, info.plaza[0], info.plaza[1]);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 2400));
  await p.evaluate((cx, cz) => {
    window.zoomBy(1.6);
    window.__scene3d.snapCamTo(cx, cz);
  }, info.plaza[0], info.plaza[1]);
  await new Promise(r => setTimeout(r, 400));
  await p.screenshot({ path: '.shots/city-relayout-night.png' });

  console.log('page errors:', errs.length, errs.slice(0, 3));
  await b.close();
})();
