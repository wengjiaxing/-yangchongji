const puppeteer = require('puppeteer-core');
const path = require('path');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE = 'file:///' + path.resolve('index.html').replace(/\\/g, '/');

const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({ executablePath: EDGE, headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files'], defaultViewport: { width: 430, height: 900 } });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('yangchongji_save_v4', JSON.stringify({
      region: 'shui', coin: 999, codex: {}, timeBase: Date.now(), weather: 'sun', weatherEnd: 0,
      farm: [], slots: 2, newIds: [], unlocked: { chitang: true, guanmu: true }
    }));
  });
  await p.goto(FILE, { waitUntil: 'load' });
  await sleep(1200);

  // 0) 8方向数据是否载入
  const init = await p.evaluate(() => ({
    hasViews: !!window.HERO_VIEWS,
    dirKeys: window.__scene3d ? window.__scene3d.dirKeys : null,
    dirFrameCount: window.__scene3d ? Object.keys(window.__scene3d.dirFrames).length : 0,
    player: window.__scene3d ? window.__scene3d.getPlayer() : null,
    cam: { x: +cam.x.toFixed(1), y: +cam.y.toFixed(1) }
  }));
  console.log('=== INIT ===', JSON.stringify(init));

  // 1) 点击地面（空白区）→ 角色是否朝目标移动
  const before = await p.evaluate(() => ({ ...__scene3d.getPlayer(), cx: cam.x, cy: cam.y }));
  const targetScreen = { x: 250, y: 400 }; // 场景内空白点
  await p.mouse.click(targetScreen.x, targetScreen.y);
  await sleep(120);
  const afterClick = await p.evaluate(() => ({ ...__scene3d.getPlayer(), hasTarget: !!window.__scene3d.getPlayer().walking }));
  await sleep(900);
  const afterWalk = await p.evaluate(() => ({ ...__scene3d.getPlayer(), cx: +cam.x.toFixed(1), cy: +cam.y.toFixed(1) }));
  console.log('=== CLICK MOVE ===');
  console.log('before   ', JSON.stringify(before));
  console.log('afterClick', JSON.stringify(afterClick));
  console.log('afterWalk ', JSON.stringify(afterWalk));

  // 2) 拖动只动镜头，角色不动
  const bBefore = await p.evaluate(() => ({ ...__scene3d.getPlayer(), cx: cam.x, cy: cam.y }));
  await sleep(500); // 等停止
  await p.mouse.move(300, 500); await p.mouse.down();
  await p.mouse.move(220, 440, { steps: 8 });
  await sleep(100);
  const bDuring = await p.evaluate(() => ({ ...__scene3d.getPlayer(), cx: +cam.x.toFixed(1), cy: +cam.y.toFixed(1), grabbing: scene.classList.contains('grabbing') }));
  await p.mouse.up();
  console.log('=== DRAG (camera only) ===');
  console.log('before', JSON.stringify(bBefore));
  console.log('during', JSON.stringify(bDuring));

  // 3) 8方向朝向：用 moveTo 强制朝各方向走，采样 heroDir
  const dirs = await p.evaluate(async () => {
    const s = window.__scene3d;
    const pl = s.getPlayer();
    const res = [];
    // 相对角色四个世界方向
    const pts = [[pl.x, pl.z + 200], [pl.x + 200, pl.z], [pl.x, pl.z - 200], [pl.x - 200, pl.z]];
    for (const [tx, tz] of pts) {
      s.moveTo(tx, tz);
      await new Promise(r => setTimeout(r, 200));
      res.push(s.getPlayer().dir);
      s.moveTo(pl.x, pl.z); // 归位
      await new Promise(r => setTimeout(r, 100));
    }
    return res;
  });
  console.log('=== 8DIR sample (world N/E/S/W) ===', JSON.stringify(dirs));

  // 4) 热点仍能进子场景
  await p.evaluate(() => panTo(35 * 16, 22 * 16, false));
  await sleep(350);
  const pin = await p.evaluate(() => {
    const el = document.querySelector('.pin[data-s="caiyuan"]'); const r = el.getBoundingClientRect();
    return { display: el.style.display, x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  });
  if (pin.display !== 'none' && pin.x > 0) {
    await p.mouse.click(pin.x, pin.y);
    await sleep(400);
  }
  const spot = await p.evaluate(() => ({ show: spotView.classList.contains('show'), title: svTitle.textContent }));
  console.log('=== SPOT ===', JSON.stringify({ pin, spot }));

  await p.screenshot({ path: '.shots/walk8-click.png' });
  console.log('=== PAGE ERRORS ===', JSON.stringify(errs));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
