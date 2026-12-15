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

  const data = await page.evaluate(() => {
    const S = window.__scene3d;
    const cam = S.camera;
    const v = new THREE.Vector3();
    const rect = document.getElementById('scene').getBoundingClientRect();
    function screenH(mesh) {
      const g = mesh.geometry;
      const h = (g && g.parameters && g.parameters.height) || mesh.userData.h || 0;
      const s = mesh.scale.y || 1;
      mesh.updateMatrixWorld(true);
      const top = mesh.localToWorld(v.clone().set(0, h / 2, 0)).project(cam);
      const bot = mesh.localToWorld(v.clone().set(0, -h / 2, 0)).project(cam);
      return {
        worldH: +h.toFixed(1), scale: +s.toFixed(3),
        px: +(Math.abs(top.y - bot.y) / 2 * rect.height).toFixed(1),
        rawPx: +(Math.abs(top.y - bot.y) / 2 * rect.height / s).toFixed(1),
        ndc: { x: +top.x.toFixed(3), y: +top.y.toFixed(3), z: +top.z.toFixed(3) },
        inView: top.z > 0 && top.z < 1 && Math.abs(top.x) < 1.2 && Math.abs(top.y) < 1.3
      };
    }
    function screenBox(obj) {
      const box = new THREE.Box3().setFromObject(obj);
      const h = box.max.y - box.min.y;
      const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
      const top = v.clone().set(cx, box.max.y, cz).project(cam);
      const bot = v.clone().set(cx, box.min.y, cz).project(cam);
      return {
        worldH: +h.toFixed(1), scale: 1,
        px: +(Math.abs(top.y - bot.y) / 2 * rect.height).toFixed(1),
        rawPx: +(Math.abs(top.y - bot.y) / 2 * rect.height).toFixed(1),
        ndc: { x: +top.x.toFixed(3), y: +top.y.toFixed(3), z: +top.z.toFixed(3) },
        inView: top.z > 0 && top.z < 1 && Math.abs(top.x) < 1.2 && Math.abs(top.y) < 1.3
      };
    }
    const houses = S.houses3d.map(m => ({
      zone: m.userData.cityZone || '?', landmark: !!m.userData.landmark, ...screenBox(m)
    }));
    return {
      zones: S.cityZones.map(z => ({ id: z.id, name: z.name })),
      houses,
      hero: screenH(S.hero),
      scaleSample: houses.map(h => h.scale)
    };
  });

  const visible = data.houses.filter(h => h.inView);
  const px = visible.map(h => h.px);
  const raw = visible.map(h => h.rawPx);
  const ratio = Math.max(...px) / Math.min(...px);
  const rawRatio = Math.max(...raw) / Math.min(...raw);
  const zoneCounts = {};
  data.houses.forEach(h => { zoneCounts[h.zone] = (zoneCounts[h.zone] || 0) + 1; });

  const checks = [];
  const check = (name, ok, detail) => { checks.push({ name, ok, detail }); };
  check('功能区数量 7', data.zones.length === 7, data.zones.map(z => z.id).join(','));
  check('建筑按分区生成', data.houses.length >= 20, JSON.stringify(zoneCounts));
  ['residential', 'commercial', 'workshop', 'landmark'].forEach(z => {
    check(z + ' 有建筑', (zoneCounts[z] || 0) > 0, zoneCounts[z] || 0);
  });
  check('3D 建筑投影高度可读', px.length >= 3 && ratio < 12,
    '可见房 ' + px.length + ' 栋，最大/最小=' + ratio.toFixed(1) + '（真 3D 近大远小属正常透视）');
  check('近处房子不再超过主角 8 倍', px.length >= 3 && Math.max(...px) < data.hero.px * 8,
    '最大房高=' + Math.max(...px) + 'px，主角=' + data.hero.px + 'px');
  check('零页面错误', errors.length === 0, errors.join(' | '));

  console.log(JSON.stringify({ checks, hero: data.hero, ratio: +ratio.toFixed(1), rawRatio: +rawRatio.toFixed(1), zones: data.zones, zoneCounts, visible: visible.map(h => ({ zone: h.zone, scale: h.scale, px: h.px, rawPx: h.rawPx, ndc: h.ndc })) }, null, 2));
  await page.screenshot({ path: 'C:/Users/Administrator/WorkBuddy/2026-12-07-18-30-02/.shots/city-foundation.png' });
  await browser.close();
  if (checks.some(c => !c.ok)) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
