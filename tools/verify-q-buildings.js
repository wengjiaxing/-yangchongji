// Q 版轻国风建筑精灵（第 4 批）与引擎接入契约
const puppeteer = require('puppeteer-core');
let pass = 0, fail = 0;
function ok(c, m) { if (c) { pass++; console.log('  PASS ' + m); } else { fail++; console.log('  FAIL ' + m); } }

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu']
  });
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 900 });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.Q_BUILDING_SPRITES && window.__scene3d, { timeout: 20000 });
  await new Promise(r => setTimeout(r, 2200));

  const d = await p.evaluate(() => {
    const B = window.Q_BUILDING_SPRITES, S = window.__scene3d, W = window.SCALE.world;
    const sprites = B.keys.map(k => {
      const c = B.get(k), a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let opaque = 0, blue = 0, teal = 0, red = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (a[i + 3] === 0) continue;
        opaque++;
        const r = a[i], g = a[i + 1], bl = a[i + 2];
        if (bl > 150 && bl > r + 60 && g > 110 && bl >= g + 10) blue++;
        if (g > 110 && bl > 100 && g > r + 35 && bl > r + 35) teal++;
        if (r > 150 && r > g + 55 && r > bl + 55) red++;
      }
      return { k, w: c.width, h: c.height, opaque, blue, teal, red };
    });
    const used = {};
    S.houses3d.concat(S.decor).forEach(e => {
      const k = e.userData.qSprite;
      if (k) used[k] = (used[k] || 0) + 1;
    });
    const qHouses = S.houses3d.filter(e => e.userData.qSprite);
    const badH = sprites.filter(s => Math.abs(s.h - B.heights[s.k]) > 1);
    const allowed = [0, 1, 2].map(i => W.house * (1 + i * window.SCALE.variance.houseStep)).concat([W.hall, W.church]);
    const badScale = S.houses3d.filter(e => !allowed.some(v => Math.abs(e.userData.worldH - v) < .05));
    return { sprites, used, qHouses: qHouses.length, houses: S.houses3d.length,
      badH, badScale: badScale.length,
      plaza: { x: S.cityPlan.px(900), z: S.cityPlan.pz(665) },
      sect: { x: S.cityPlan.px(900), z: S.cityPlan.pz(344) } };
  });

  console.log('=== 1. Q 版建筑精灵库 ===');
  ok(d.sprites.length === 12, '12 张精灵（6 建筑 + 6 城墙/摊位/工坊/牌坊/石桥）');
  ok(d.sprites.every(s => s.opaque > 40), '全部精灵非空且有效');
  ok(d.badH.length === 0, '高度全部对齐 SCALE.world 世界单位（异常 ' + d.badH.length + '）');
  ok(d.sprites.filter(s => s.k === 'stoneBridge').every(s => s.blue === 0), '石桥已扣掉生成图自带亮蓝水面');
  ok(d.sprites.filter(s => ['home', 'shop', 'sectHall', 'clockTower', 'pavilion', 'stall'].includes(s.k))
    .every(s => s.teal > 30 && s.red > 30), '青瓦 + 朱漆轻国风色板统一');

  console.log('=== 2. 引擎接入与比例契约 ===');
  ok(d.qHouses === d.houses && d.houses >= 25, '全部 ' + d.houses + ' 栋建筑均使用 Q 版轻国风精灵');
  ok(d.badScale === 0, '建筑高度仍 100% 来自 SCALE.world 标准表（异常 ' + d.badScale + '）');
  ok(['home', 'shop', 'workshop', 'boutique', 'sectHall', 'clockTower', 'pavilion'].every(k => d.used[k] > 0),
     '七类核心建筑全部命中: ' + JSON.stringify(d.used));
  ok(['wallSeg', 'cityGate', 'stall'].every(k => d.used[k] > 0), '城墙 / 城门 / 摊位同步统一 Q 版');

  console.log('=== 3. 实机画面 ===');
  await p.evaluate(() => {
    S.timeBase = Date.now() - (12 * 60 / CONFIG.timeScale) * 1000;
    S.weather = 'sun';
    if (typeof renderScene === 'function') renderScene();
  });
  await new Promise(r => setTimeout(r, 300));
  await p.evaluate((pt) => window.panTo(pt.x, pt.z), d.plaza);
  await new Promise(r => setTimeout(r, 400));
  await p.screenshot({ path: '.shots/q-buildings-plaza.png' });
  await p.evaluate((pt) => window.panTo(pt.x, pt.z), d.sect);
  await new Promise(r => setTimeout(r, 400));
  await p.screenshot({ path: '.shots/q-buildings-sect.png' });
  console.log('  .shots/q-buildings-plaza.png / .shots/q-buildings-sect.png');
  ok(errs.length === 0, '零页面错误' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log('结果: ' + pass + ' PASS / ' + fail + ' FAIL');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
