const puppeteer = require('puppeteer-core');
const path = require('path');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE = 'file:///' + path.resolve('index.html').replace(/\\/g, '/');

(async () => {
  const b = await puppeteer.launch({ executablePath: EDGE, headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files'], defaultViewport: { width: 430, height: 900 } });
  const p = await b.newPage();
  p.on('pageerror', e => console.log('PAGEERR', e.message));
  p.on('console', m => { if (m.type() === 'error') console.log('CONSOLEERR', m.text()); });
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('yangchongji_save_v4', JSON.stringify({
      region: 'shui', coin: 999, codex: {}, timeBase: Date.now(), weather: 'sun',
      weatherEnd: Date.now() + 86400000, farm: [{ id: null, level: 1, at: 0 }, { id: null, level: 1, at: 0 }],
      slots: 2, newIds: [], unlocked: { chitang: true, guanmu: true }
    }));
  });
  await p.goto(FILE, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 1200));

  const diag = await p.evaluate(() => {
    const layer = document.getElementById('hotLayer');
    const pin = document.querySelector('.pin[data-s="caiyuan"]');
    const cs = pin ? getComputedStyle(pin) : null;
    const ls = layer ? getComputedStyle(layer) : null;
    const s3 = window.__scene3d;
    const hero = s3 ? s3.hero : null;
    return {
      hasScene3d: !!s3,
      pinCount: document.querySelectorAll('.pin').length,
      pinExists: !!pin,
      pinStyle: pin ? { position: cs.position, transform: cs.transform, left: pin.style.left, top: pin.style.top, display: pin.style.display } : null,
      layerStyle: layer ? { position: ls.position, zIndex: ls.zIndex, pointerEvents: ls.pointerEvents, inset: ls.inset } : null,
      styleTagHasPin: (() => { const st = [...document.querySelectorAll('style')].map(s => s.textContent).join(''); return st.includes('.pin{') || st.includes('.pin '); })(),
      cam: window.__scene2 ? { x: window.__scene2.cam.x, y: window.__scene2.cam.y, w: window.__scene2.cam.w } : null,
      heroWorld: hero ? { x: +hero.position.x.toFixed(1), y: +hero.position.y.toFixed(1), z: +hero.position.z.toFixed(1) } : null,
      grabbing: document.getElementById('scene').classList.contains('grabbing'),
      sceneHidden: document.getElementById('scene').classList.contains('hidden')
    };
  });
  console.log('=== DIAG ===');
  console.log(JSON.stringify(diag, null, 2));

  // 拖动地图，看角色是否跟着移动
  const before = await p.evaluate(() => ({ x: cam.x, y: cam.y, hx: __scene3d.hero.position.x, hz: __scene3d.hero.position.z }));
  await p.mouse.move(215, 500);
  await p.mouse.down();
  await p.mouse.move(115, 430, { steps: 10 });
  await new Promise(r => setTimeout(r, 200));
  const during = await p.evaluate(() => ({ x: +cam.x.toFixed(1), y: +cam.y.toFixed(1), hx: +__scene3d.hero.position.x.toFixed(1), hz: +__scene3d.hero.position.z.toFixed(1), grabbing: scene.classList.contains('grabbing') }));
  await p.mouse.up();
  await new Promise(r => setTimeout(r, 200));
  const after = await p.evaluate(() => ({ x: +cam.x.toFixed(1), y: +cam.y.toFixed(1), grabbing: scene.classList.contains('grabbing') }));
  console.log('=== MOVE ===');
  console.log('before', before);
  console.log('during', during);
  console.log('after', after);

  // 热点可点击性
  const pinCheck = await p.evaluate(() => {
    const ids = ['caiyuan', 'daotian', 'laoqiang', 'chitang', 'guanmu'];
    return ids.map(id => {
      const el = document.querySelector('.pin[data-s="' + id + '"]');
      if (!el) return { id, exists: false };
      const r = el.getBoundingClientRect();
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const top = (cx > 0 && cy > 0) ? document.elementFromPoint(cx, cy) : null;
      return { id, display: el.style.display, rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, topEl: top ? (top.className || top.tagName) : 'offscreen' };
    });
  });
  console.log('=== PINS ===');
  console.log(JSON.stringify(pinCheck, null, 2));

  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
