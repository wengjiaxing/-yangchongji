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
  await page.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'networkidle2' });
  await page.evaluate(() => {
    const KEY = 'yangchongji_save_v4';
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    s.timeBase = Date.now() - (600 / 8) * 1000;
    s.weather = 'sun'; s.weatherEnd = 0;
    localStorage.setItem(KEY, JSON.stringify(s));
  });
  await page.reload({ waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 2200));

  const base = await page.evaluate(() => {
    const S = window.__scene3d;
    const houses = S.billboards.filter(m => m.userData.ghHouse);
    const sample = houses.find(m => m.userData.cityZone === 'residential') || houses[0];
    const decorKeys = {};
    S.decor.forEach(m => { decorKeys[m.userData.decorKey] = (decorKeys[m.userData.decorKey] || 0) + 1; });
    const maps = houses.slice(0, 8).map(m => ({
      w: m.material.map.image.width, h: m.material.map.image.height,
      nearest: m.material.map.magFilter === THREE.NearestFilter && m.material.map.minFilter === THREE.NearestFilter
    }));
    return {
      houseCount: houses.length, sampleIdx: S.billboards.indexOf(sample),
      decorCount: S.decor.length, decorKeys, maps,
      pitch: +(S.pitch * 180 / Math.PI).toFixed(1)
    };
  });

  const rotations = [];
  for (const deg of [0, 45, 90, 180, 270]) {
    await page.evaluate(d => window.__scene3d.setAzimuth(d * Math.PI / 180), deg);
    await new Promise(r => setTimeout(r, 180));
    const m = await page.evaluate(idx => {
      const S = window.__scene3d, b = S.billboards[idx], cam = S.camera;
      const rect = document.getElementById('scene').getBoundingClientRect();
      b.updateMatrixWorld(true);
      const g = b.geometry, w = g.parameters.width, h = g.parameters.height;
      const v = new THREE.Vector3();
      const pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]
        .map(([x, y]) => b.localToWorld(v.clone().set(x, y, 0)).project(cam))
        .map(p => ({ x: (p.x + 1) / 2 * rect.width, y: (1 - p.y) / 2 * rect.height }));
      const width = Math.max(...pts.map(p => p.x)) - Math.min(...pts.map(p => p.x));
      const height = Math.max(...pts.map(p => p.y)) - Math.min(...pts.map(p => p.y));
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(b.quaternion);
      const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
      const allAligned = S.billboards.every(o => {
        const u = new THREE.Vector3(0, 1, 0).applyQuaternion(o.quaternion);
        return u.dot(camUp) > .999;
      });
      return {
        deg: Math.round(S.getAzimuth() * 180 / Math.PI), width: +width.toFixed(1), height: +height.toFixed(1),
        ratio: +(width / height).toFixed(3),
        align: +up.dot(camUp).toFixed(4), allAligned
      };
    }, base.sampleIdx);
    rotations.push(m);
    if (deg === 0 || deg === 90) {
      await page.screenshot({ path: 'C:/Users/Administrator/WorkBuddy/2026-12-07-18-30-02/.shots/pixel-buildings-' + deg + '.png' });
    }
  }

  const checks = [];
  const check = (name, ok, detail) => checks.push({ name, ok, detail });
  check('建筑已换像素贴图 32px', base.maps.length > 0 && base.maps.every(m => m.w === 32 && m.h >= 48),
    JSON.stringify(base.maps.slice(0, 3)));
  check('像素贴图 Nearest 过滤', base.maps.every(m => m.nearest), '8 栋抽样');
  check('草丛面片已生成', base.decorCount >= 150 && base.decorKeys.grassTuft > 0 && base.decorKeys.flower > 0 && base.decorKeys.bush > 0,
    '共 ' + base.decorCount + '：' + JSON.stringify(base.decorKeys));
  check('俯角提高到 38 度', Math.abs(base.pitch - 38) < .5, base.pitch + '°');
  const ratios = rotations.map(r => r.ratio);
  const spread = (Math.max(...ratios) - Math.min(...ratios)) / Math.min(...ratios);
  check('旋转时长宽比稳定（无梯形畸变）', spread < .06,
    '宽高比 ' + ratios.join(' / ') + '，波动 ' + (spread * 100).toFixed(1) + '%');
  check('所有面片整体朝向相机', rotations.every(r => r.align > .999 && r.allAligned),
    rotations.map(r => r.align).join(' / '));
  check('零页面错误', errors.length === 0, errors.join(' | '));

  console.log(JSON.stringify({ checks, base, rotations }, null, 2));
  await browser.close();
  if (checks.some(c => !c.ok)) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
