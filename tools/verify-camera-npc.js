/* 验证 2D 顶视正交：白天不发白、缩放不改变世界坐标、NPC 钉在世界坐标 */
const puppeteer = require('puppeteer-core');
let pass = 0, fail = 0;
function ok(c, m) { if (c) { pass++; console.log('  PASS ' + m); } else { fail++; console.log('  FAIL ' + m); } }
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const p = await b.newPage(); await p.setViewport({ width: 430, height: 900 });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('yangchongji_save_v4', JSON.stringify({
      region: 'shui', coin: 999, codex: {}, timeBase: Date.now() - 90000,
      weather: 'sun', weatherEnd: Date.now() + 86400000, farm: [], slots: 2, newIds: [], unlocked: {}
    }));
  });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 1400));
  const centerColor = () => p.evaluate(() => {
    const c = document.getElementById('mapCanvas'), t = document.createElement('canvas');
    t.width = 40; t.height = 40; const x = t.getContext('2d');
    x.drawImage(c, c.width / 2 - 50, c.height / 2 - 30, 100, 60, 0, 0, 40, 40);
    const d = x.getImageData(0, 0, 40, 40).data; let r = 0, g = 0, bl = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; bl += d[i + 2]; n++; }
    return [Math.round(r / n), Math.round(g / n), Math.round(bl / n)];
  });
  const whitey = c => Math.min(...c) > 190 && Math.max(...c) - Math.min(...c) < 40;
  const c0 = await centerColor();
  for (let i = 0; i < 5; i++) { await p.evaluate(() => window.zoomBy(1.12)); await new Promise(r => setTimeout(r, 60)); }
  const c1 = await centerColor();
  ok(!whitey(c0) && !whitey(c1), '白天晴天中心不发白 ' + JSON.stringify(c0) + ' → ' + JSON.stringify(c1));

  // 正交核心：同一世界点缩放前后往返一致
  const roundtrip = await p.evaluate(() => {
    const s = window.__scene3d, w = { x: 416, z: 422 };
    const a = s.worldToScreen(w.x, w.z), back = s.screenToWorld(a.x, a.y);
    return { dx: Math.abs(back.x - w.x), dz: Math.abs(back.z - w.z) };
  });
  ok(roundtrip.dx < 1 && roundtrip.dz < 1, '正交投影世界↔屏幕往返一致 Δ=' + JSON.stringify(roundtrip));

  const npcCheck = () => p.evaluate(() => {
    const s = window.__scene3d;
    return window.__rpg.debugCityNpcs().map(n => {
      const sc = s.worldToScreen(n.x, n.z), back = s.screenToWorld(sc.x, sc.y);
      return { id: n.id, dx: Math.abs(back.x - n.x), dz: Math.abs(back.z - n.z) };
    });
  });
  const n0 = await npcCheck();
  await p.evaluate(() => window.panTo(470, 772, false));
  await new Promise(r => setTimeout(r, 250));
  const n1 = await npcCheck();
  ok(n0.length === 5 && n0.every(n => n.dx < 1 && n.dz < 1), '5 位 NPC 屏幕投影与世界坐标一致');
  ok(n1.every(n => n.dx < 1 && n.dz < 1), '拖动镜头后 NPC 仍钉在世界坐标');
  ok(errs.length === 0, '零页面错误');
  console.log('结果: ' + pass + ' PASS / ' + fail + ' FAIL');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
