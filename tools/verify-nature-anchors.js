const puppeteer = require('puppeteer-core');
let pass = 0, fail = 0;
function ok(c, m) { if (c) { pass++; console.log('  PASS ' + m); } else { fail++; console.log('  FAIL ' + m); } }
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width: 1280, height: 900 });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 2600));
  const sample = () => p.evaluate(() => {
    const S = window.__scene3d;
    return { billboards: S.billboards.map(b => ({
      key: b.userData.natureKey || '?', x: b.x, z: b.z, h: b.userData.worldH,
      w: b.canvas.width, ch: b.canvas.height
    })) };
  });
  const first = await sample();
  await new Promise(r => setTimeout(r, 1200));
  const second = await sample();
  let drift = 0;
  first.billboards.forEach((a, i) => {
    const c = second.billboards[i];
    if (Math.abs(a.x - c.x) > .01 || Math.abs(a.z - c.z) > .01) drift++;
  });
  const byKey = first.billboards.reduce((m, x) => (m[x.key] = (m[x.key] || 0) + 1, m), {});
  const W = await p.evaluate(() => window.SCALE.world);
  const badH = first.billboards.filter(x => {
    if (x.key === 'treeRound' || x.key === 'osmanthus') return x.h < W.tree - .1 || x.h > W.tree * 1.25;
    if (x.key === 'treePine') return x.h < W.tree * .8 || x.h > W.tree * 1.25;
    if (x.key === 'bamboo') return x.h < W.bamboo - .1 || x.h > W.bamboo * 1.6;
    if (x.key === 'bush') return x.h < W.bush - .1 || x.h > W.bush * 1.2;
    return false;
  });
  console.log('=== 2D 顶视自然物锚点契约 ===');
  ok(first.billboards.length >= 100 && first.billboards.length === second.billboards.length,
     '自然精灵 ' + first.billboards.length + ' 个，数量稳定');
  ok(drift === 0, '全部精灵世界锚点逐帧固定（漂移 ' + drift + '）');
  ok(first.billboards.every(x => x.canvas !== null && x.ch > 0 && x.h > 0), '每个精灵都有有效像素画布与高度');
  ok(badH.length === 0, '全部高度来自 SCALE.world 标准区间（异常 ' + badH.length + '）');
  ok(byKey.treeRound > 10 && byKey.bamboo > 5 && byKey.osmanthus > 5, '圆冠树/竹子/桂花树密林已生成: ' + JSON.stringify(byKey));
  ok(errs.length === 0, '零页面错误');
  console.log('结果: ' + pass + ' PASS / ' + fail + ' FAIL');
  await p.screenshot({ path: '.shots/nature-anchors.png' });
  await b.close();
  process.exit(fail ? 1 : 0);
})();
