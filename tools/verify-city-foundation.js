const puppeteer = require('puppeteer-core');
let pass = 0, fail = 0;
function ok(c, m) { if (c) { pass++; console.log('  PASS ' + m); } else { fail++; console.log('  FAIL ' + m); } }
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 900 });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 2200));
  const d = await p.evaluate(() => {
    const S = window.__scene3d, W = window.SCALE.world;
    const rect = document.getElementById('scene').getBoundingClientRect();
    const scale = rect.width / (window.__scene2 && window.__scene2.cam ? window.__scene2.cam.w : 340);
    const hs = S.houses3d.map(h => ({ zone: h.userData.cityZone || '?', h: h.userData.worldH, px: h.canvas.height * scale }));
    const zoneCounts = {};
    hs.forEach(h => { zoneCounts[h.zone] = (zoneCounts[h.zone] || 0) + 1; });
    const heights = hs.map(h => h.h);
    return { zones: S.cityZones.map(z => z.id), count: hs.length, zoneCounts,
             minH: Math.min(...heights), maxH: Math.max(...heights), heroPx: W.human * scale, scale };
  });
  console.log('=== 2D 顶视主城地基契约 ===');
  ok(d.zones.length === 7, '7 个功能区: ' + d.zones.join(','));
  ok(d.count >= 25, '建筑按分区生成 ' + d.count + ' 栋');
  ['homes', 'buildings', 'landmark', 'sect'].forEach(z => ok(d.zoneCounts[z] > 0, z + ' 有建筑'));
  ok(d.maxH <= 16 * 8, '建筑高度不超过主角 8 倍（最高 ' + d.maxH.toFixed(1) + ' / 人 16）');
  ok(d.minH >= 32 && d.maxH <= 64.1, '所有建筑高度落在 32~64 世界单位（民居 40 / 大殿 44 / 钟楼 64）');
  ok(errs.length === 0, '零页面错误');
  console.log('结果: ' + pass + ' PASS / ' + fail + ' FAIL');
  await p.screenshot({ path: '.shots/city-foundation.png' });
  await b.close();
  process.exit(fail ? 1 : 0);
})();
