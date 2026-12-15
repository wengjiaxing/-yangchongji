const puppeteer = require('puppeteer-core');

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.evaluate(() => {
    const KEY = 'yangchongji_save_v4';
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    s.timeBase = Date.now() - (600 / 8) * 1000;
    s.weather = 'sun'; s.weatherEnd = 0;
    localStorage.setItem(KEY, JSON.stringify(s));
  });
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
  await new Promise(r => setTimeout(r, 2200));

  const base = await page.evaluate(() => {
    const S = window.__scene3d;
    const decorKeys = {};
    S.decor.forEach(m => { decorKeys[m.userData.decorKey] = (decorKeys[m.userData.decorKey] || 0) + 1; });
    return {
      houseCount: S.houses3d.length,
      houseMeshes: S.houses3d.map(g => g.children.filter(o => o.isMesh).length),
      ghHouseBillboards: S.billboards.filter(m => m.userData.ghHouse).length,
      decorCount: S.decor.length, decorKeys,
      pitch: +(S.pitch * 180 / Math.PI).toFixed(1)
    };
  });

  const rotations = [];
  for (const deg of [0, 45, 90, 180, 270]) {
    await page.evaluate(d => window.__scene3d.setAzimuth(d * Math.PI / 180), deg);
    await new Promise(r => setTimeout(r, 180));
    const m = await page.evaluate(() => {
      const S = window.__scene3d, cam = S.camera;
      const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
      const decorAligned = S.decor.every(o => {
        const u = new THREE.Vector3(0, 1, 0).applyQuaternion(o.quaternion);
        return u.dot(camUp) > .999;
      });
      const houseQuat = S.houses3d[0].quaternion;
      return {
        deg: Math.round(S.getAzimuth() * 180 / Math.PI),
        decorAligned,
        houseQuat: [houseQuat.x, houseQuat.y, houseQuat.z, houseQuat.w].map(v => +v.toFixed(4))
      };
    });
    rotations.push(m);
    if (deg === 0 || deg === 90) {
      await page.screenshot({ path: 'C:/Users/Administrator/WorkBuddy/2026-12-07-18-30-02/.shots/pixel-buildings-' + deg + '.png' });
    }
  }

  const checks = [];
  const check = (name, ok, detail) => checks.push({ name, ok, detail });
  check('建筑已改为真 3D', base.houseCount >= 25 && base.houseMeshes.every(n => n >= 8),
    base.houseCount + ' 栋，每栋 ' + Math.min(...base.houseMeshes) + '~' + Math.max(...base.houseMeshes) + ' 个网格');
  check('建筑不再走面片跟随镜头', base.ghHouseBillboards === 0, '面片中的建筑数=' + base.ghHouseBillboards);
  check('草丛/野花/灌木面片保留', base.decorCount >= 150 && base.decorKeys.grassTuft > 0 && base.decorKeys.flower > 0 && base.decorKeys.bush > 0,
    '共 ' + base.decorCount + '：' + JSON.stringify(base.decorKeys));
  check('装饰面片跟随镜头', rotations.every(r => r.decorAligned), rotations.map(r => r.decorAligned).join(' / '));
  const q0 = JSON.stringify(rotations[0].houseQuat);
  check('3D 建筑不随镜头翻转', rotations.every(r => JSON.stringify(r.houseQuat) === q0),
    rotations.map(r => r.houseQuat.join(',')).join(' | '));
  check('俯角保持 38 度', Math.abs(base.pitch - 38) < .5, base.pitch + '°');
  check('零页面错误', errors.length === 0, errors.join(' | '));

  console.log(JSON.stringify({ checks, base, rotations }, null, 2));
  await browser.close();
  if (checks.some(c => !c.ok)) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
