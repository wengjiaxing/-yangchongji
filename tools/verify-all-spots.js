const puppeteer = require('puppeteer-core');
const path = require('path');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE = 'file:///' + path.resolve('index.html').replace(/\\/g, '/');

(async () => {
  const b = await puppeteer.launch({ executablePath: EDGE, headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files'], defaultViewport: { width: 430, height: 900 } });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('yangchongji_save_v4', JSON.stringify({
      region: 'shui', coin: 999, codex: {}, timeBase: Date.now(), weather: 'sun',
      weatherEnd: 0, farm: [], slots: 2, newIds: [], unlocked: { chitang: true, guanmu: true }
    }));
  });
  await p.goto(FILE, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 1200));

  const spots = [
    ['caiyuan', 35, 22], ['daotian', 10, 43], ['laoqiang', 15, 17.5],
    ['chitang', 32, 44], ['guanmu', 55, 10]
  ];
  const results = [];
  for (const [id, tx, ty] of spots) {
    await p.evaluate((x, y) => { document.getElementById('spotView').classList.remove('show'); panTo(x * 16, y * 16, false); }, tx, ty);
    await new Promise(r => setTimeout(r, 300));
    const pin = await p.evaluate((sid) => {
      const el = document.querySelector('.pin[data-s="' + sid + '"]');
      if (!el) return { display: 'MISSING' };
      const r = el.getBoundingClientRect();
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const top = document.elementFromPoint(cx, cy);
      return { display: el.style.display, x: Math.round(cx), y: Math.round(cy),
               hitPin: !!(top && top.closest && top.closest('.pin')) };
    }, id);
    if (pin.display !== 'none' && pin.x > 0 && pin.y > 0) {
      await p.mouse.click(pin.x, pin.y);
      await new Promise(r => setTimeout(r, 350));
    }
    const shown = await p.evaluate(() => ({ show: document.getElementById('spotView').classList.contains('show'), title: document.getElementById('svTitle').textContent }));
    results.push({ id, display: pin.display, hitPin: pin.hitPin, entered: shown.show, title: shown.title });
  }
  console.log('=== ALL SPOTS ===');
  console.log(JSON.stringify(results, null, 2));

  // 角色移动 + 热点跟随：拖动后热点屏幕坐标应变化
  await p.evaluate(() => panTo(35 * 16, 22 * 16, false));
  await new Promise(r => setTimeout(r, 300));
  const posBefore = await p.evaluate(() => {
    const e = document.querySelector('.pin[data-s="caiyuan"]'); const r = e.getBoundingClientRect();
    return { px: Math.round(r.x + r.width / 2), py: Math.round(r.y + r.height / 2), hx: Math.round(__scene3d.hero.position.x), hz: Math.round(__scene3d.hero.position.z) };
  });
  await p.mouse.move(215, 500); await p.mouse.down();
  await p.mouse.move(140, 440, { steps: 8 });
  await new Promise(r => setTimeout(r, 150));
  const posDuring = await p.evaluate(() => {
    const e = document.querySelector('.pin[data-s="caiyuan"]'); const r = e.getBoundingClientRect();
    return { px: Math.round(r.x + r.width / 2), py: Math.round(r.y + r.height / 2), hx: Math.round(__scene3d.hero.position.x), hz: Math.round(__scene3d.hero.position.z), grabbing: scene.classList.contains('grabbing') };
  });
  await p.mouse.up();
  console.log('=== MOVE FOLLOW ===');
  console.log('before', posBefore);
  console.log('during', posDuring);
  console.log('pageErrors', errs);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
