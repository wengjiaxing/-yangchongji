const puppeteer = require('puppeteer-core');
const path = require('path');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE = 'file:///' + path.resolve('index.html').replace(/\\/g, '/');

(async () => {
  const b = await puppeteer.launch({ executablePath: EDGE, headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files'], defaultViewport: { width: 430, height: 900 } });
  const p = await b.newPage();
  p.on('pageerror', e => console.log('PAGEERR', e.message));
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('yangchongji_save_v4', JSON.stringify({
      region: 'shui', coin: 999, codex: {}, timeBase: Date.now(), weather: 'sun',
      weatherEnd: Date.now() + 86400000, farm: [{ id: null, level: 1, at: 0 }, { id: null, level: 1, at: 0 }],
      slots: 2, newIds: [], unlocked: {}
    }));
  });
  await p.goto(FILE, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 1200));

  // 1) 样式是否生效
  const styles = await p.evaluate(() => {
    const layer = document.getElementById('hotLayer');
    const pin = document.querySelector('.pin');
    const ls = getComputedStyle(layer), ps = getComputedStyle(pin);
    return { layer: { position: ls.position, zIndex: ls.zIndex, pointerEvents: ls.pointerEvents },
             pin: { position: ps.position, transform: ps.transform, cursor: ps.cursor } };
  });
  console.log('=== STYLES ===', JSON.stringify(styles));

  // 2) 对准菜园采集点（走门面移动 3D 镜头，旧 panTo 只作用于隐藏 SVG）
  await p.evaluate(() => {
    var v = window.__game && window.__game.scene && window.__game.scene.view;
    if (v && v.snapCamTo) v.snapCamTo(120, 598);
    else panTo(35 * 16, 22 * 16, false);
  });
  await new Promise(r => setTimeout(r, 400));

  const pinCheck = await p.evaluate(() => {
    const el = document.querySelector('.pin[data-s="caiyuan"]');
    const r = el.getBoundingClientRect();
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    const top = document.elementFromPoint(cx, cy);
    return { display: el.style.display, rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
             topEl: top ? (top.className || top.tagName) : 'offscreen',
             hitPin: !!(top && top.closest && top.closest('.pin')) };
  });
  console.log('=== PIN(caiyuan) ===', JSON.stringify(pinCheck));

  // 3) 真实点击热点，检查能否进子场景
  if (pinCheck.display !== 'none' && pinCheck.rect.w > 0) {
    await p.mouse.click(pinCheck.rect.x + pinCheck.rect.w / 2, pinCheck.rect.y + pinCheck.rect.h / 2);
    await new Promise(r => setTimeout(r, 600));
    const view = await p.evaluate(() => ({ show: document.getElementById('spotView').classList.contains('show'), title: document.getElementById('svTitle').textContent }));
    console.log('=== CLICK->SPOT ===', JSON.stringify(view));
  } else {
    console.log('=== CLICK->SPOT === SKIP (pin not visible)');
  }

  // 4) 角色走路帧是否切换
  await p.evaluate(() => document.getElementById('spotView').classList.remove('show'));
  await p.evaluate(() => { const s = window.__scene3d;
    const frames = Array.isArray(s.dirFrames) ? s.dirFrames :
      ((s.dirFrames && s.dirFrames.back) ? [s.dirFrames.back] : (s.heroFrames || []));
    window.__frameHashes = frames.map(t => {
    const c = document.createElement('canvas'); c.width = t.image.width; c.height = t.image.height;
    c.getContext('2d').drawImage(t.image, 0, 0);
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let h = 0; for (let i = 0; i < d.length; i += 400) h = (h * 31 + d[i]) | 0; return h; }); });
  const frames = await p.evaluate(() => window.__frameHashes);
  console.log('=== WALK FRAMES ===', JSON.stringify(frames), 'distinct=', new Set(frames).size);

  await p.screenshot({ path: '.shots/hotspot-fixed.png' });
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
