// Q 版自然精灵（第 3 批）与引擎接入契约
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
  await p.waitForFunction(() => window.Q_NATURE_SPRITES && window.__scene3d, { timeout: 20000 });
  await new Promise(r => setTimeout(r, 2200));

  const d = await p.evaluate(() => {
    const Q = window.Q_NATURE_SPRITES, S = window.__scene3d, W = window.SCALE.world;
    const sprites = Q.keys.map(k => {
      const c = Q.get(k), a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let opaque = 0, blue = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (a[i + 3] > 0) opaque++;
        if (a[i + 3] > 0 && a[i + 2] > 150 && a[i + 2] > a[i] + 60 && a[i + 2] >= a[i + 1] + 10) blue++;
      }
      return { k, w: c.width, h: c.height, opaque, blue };
    });
    const qTrees = S.billboards.filter(e => e.userData.qKey);
    const qProps = S.decor.filter(e => e.userData.qKey);
    const treesByKey = qTrees.reduce((m, e) => (m[e.userData.qKey] = (m[e.userData.qKey] || 0) + 1, m), {});
    const propsByKey = qProps.reduce((m, e) => (m[e.userData.qKey] = (m[e.userData.qKey] || 0) + 1, m), {});
    const badH = sprites.filter(s => Math.abs(s.h - Q.heights[s.k]) > 1);
    return { sprites, W, qTrees: qTrees.length, qProps: qProps.length,
      treesByKey, propsByKey, badH, pond: { x: window.__scene3d.cityPlan.px(1335), z: window.__scene3d.cityPlan.pz(380) } };
  });

  console.log('=== 1. Q 版自然精灵库 ===');
  ok(d.sprites.length === 15, '15 张精灵（9 地面小物件 + 4 树木变体 + 石岸 / 荷叶）');
  ok(d.sprites.every(s => s.opaque > 10), '全部精灵非空且有效');
  ok(d.badH.length === 0, '高度全部对齐 SCALE.world 世界单位（异常 ' + d.badH.length + '）');
  ok(d.sprites.filter(s => s.k === 'stoneBank' || s.k === 'lotus').every(s => s.blue === 0),
     '石岸与荷叶已扣掉生成图自带亮蓝水面，可叠加真实水面');

  console.log('=== 2. 引擎散布接入 ===');
  ok(d.qTrees > 30, 'Q 版树木变体已散布 ' + d.qTrees + ' 棵');
  ok(['treeRound2', 'osmanthus2', 'treePine2', 'bamboo2'].every(k => d.treesByKey[k] > 0),
     '四类树木变体全部出现: ' + JSON.stringify(d.treesByKey));
  ok(d.qProps > 50, 'Q 版地面小物件已散布 ' + d.qProps + ' 件');
  ok(['leaves', 'mushroom', 'reed', 'gravel', 'ridge', 'wildflower'].every(k => d.propsByKey[k] > 0),
     '6 类新增小物件全部出现: ' + JSON.stringify(d.propsByKey));

  console.log('=== 3. 实机画面 ===');
  await p.screenshot({ path: '.shots/q-nature-overview.png' });
  await p.evaluate((pt) => window.panTo(pt.x, pt.z), d.pond);
  await new Promise(r => setTimeout(r, 400));
  await p.screenshot({ path: '.shots/q-nature-pond.png' });
  console.log('  .shots/q-nature-overview.png / .shots/q-nature-pond.png');
  ok(errs.length === 0, '零页面错误' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log('结果: ' + pass + ' PASS / ' + fail + ' FAIL');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
