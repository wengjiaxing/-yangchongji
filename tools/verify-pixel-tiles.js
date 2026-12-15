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
    const P = S.pixel;
    const zoneMeshes = [];
    S.scene.traverse(o => { if (o.userData && o.userData.cityZone && !o.userData.ghHouse && S.houses3d.indexOf(o) < 0) zoneMeshes.push(o); });
    return {
      paletteCount: Object.keys(P.palette).length,
      paletteKeys: Object.keys(P.palette),
      tileKeys: Object.keys(P.tex),
      filters: Object.keys(P.tex).map(k => ({
        k,
        mag: P.tex[k].magFilter === THREE.NearestFilter,
        min: P.tex[k].minFilter === THREE.NearestFilter,
        mip: P.tex[k].generateMipmaps === false
      })),
      zoneMeshCount: zoneMeshes.length,
      zoneMapped: zoneMeshes.filter(m => m.material && m.material.map).length,
      zoneTint: zoneMeshes.filter(m => m.material && m.material.transparent && m.material.depthWrite === false).length,
      cssPixelated: document.getElementById('mapCanvas3d').style.imageRendering === 'pixelated',
      zones: S.cityZones.map(z => z.id + ':' + (z.tile || ('tint#' + z.color.toString(16))))
    };
  });

  const checks = [];
  const check = (name, ok, detail) => checks.push({ name, ok, detail });
  check('统一色板 24 色', data.paletteCount === 24, data.paletteCount + ' 色');
  check('7 种像素 tile 齐全', ['grass','stone','plaza','dirt','farm','water','boundary'].every(k => data.tileKeys.includes(k)), data.tileKeys.join(','));
  check('全部 tile 使用 Nearest 过滤', data.filters.every(f => f.mag && f.min && f.mip), JSON.stringify(data.filters.filter(f => !(f.mag && f.min && f.mip))));
  check('广场石板 + 淡色功能区', data.zoneMeshCount === 7 && data.zoneMapped === 1 && data.zoneTint === 6,
    '贴图区=' + data.zoneMapped + '，淡色区=' + data.zoneTint + '，总=' + data.zoneMeshCount);
  check('画布启用像素化缩放', data.cssPixelated, String(data.cssPixelated));
  check('零页面错误', errors.length === 0, errors.join(' | '));

  console.log(JSON.stringify({ checks, zones: data.zones, paletteKeys: data.paletteKeys }, null, 2));
  await page.screenshot({ path: 'C:/Users/Administrator/WorkBuddy/2026-12-07-18-30-02/.shots/pixel-tiles.png' });
  await browser.close();
  if (checks.some(c => !c.ok)) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
