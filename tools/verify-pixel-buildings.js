const puppeteer = require('puppeteer-core');
let pass = 0, fail = 0;
function ok(c, m) { if (c) { pass++; console.log('  PASS ' + m); } else { fail++; console.log('  FAIL ' + m); } }
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width: 1280, height: 900 });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 2200));
  const d = await p.evaluate(() => {
    const S = window.__scene3d, W = window.SCALE.world, V = window.SCALE.variance;
    const allowed = [0, 1, 2].map(i => W.house * (1 + i * V.houseStep)).concat([W.hall, W.church]);
    const bad = S.houses3d.filter(h => !allowed.some(v => Math.abs(h.userData.worldH - v) < .05));
    const sizes = S.houses3d.map(h => [h.canvas.width, h.canvas.height]);
    return { count: S.houses3d.length, bad: bad.length,
             minW: Math.min(...sizes.map(s => s[0])), maxW: Math.max(...sizes.map(s => s[0])),
             noCanvas: S.houses3d.filter(h => !h.canvas || !h.canvas.width).length,
             pitch: S.pitch,
             planLayers: window.__CITY_PLAN__ ? window.__CITY_PLAN__.layers.length : 0,
             planObjects: window.__CITY_PLAN__ ? window.__CITY_PLAN__.objects.length : 0,
             decorKeys: Object.keys(S.decor.reduce((a, x) => (a[x.userData.decorKey || '?'] = 1, a), {})) };
  });
  console.log('=== 2D 顶视像素建筑契约 ===');
  ok(d.count >= 25, '建筑精灵 ' + d.count + ' 栋（≥25）');
  ok(d.bad === 0, '全部建筑高度来自 SCALE.world 标准表（异常 ' + d.bad + '）');
  ok(d.noCanvas === 0 && d.minW > 10, '每栋建筑都有有效像素画布（宽 ' + d.minW + '~' + d.maxW + '）');
  ok(d.pitch === 90, '正交顶视锁定 90°（无透视、无镜头翻转）');
  ok(d.planLayers === 14 && d.planObjects === 60, '主城规划真源 14 层 / 60 对象');
  ok(d.decorKeys.includes('stall') && d.decorKeys.includes('wall'), '摊位与城墙归入装饰层，不混入建筑契约');
  ok(errs.length === 0, '零页面错误');
  console.log('结果: ' + pass + ' PASS / ' + fail + ' FAIL');
  await p.screenshot({ path: '.shots/pixel-buildings.png' });
  await b.close();
  process.exit(fail ? 1 : 0);
})();
