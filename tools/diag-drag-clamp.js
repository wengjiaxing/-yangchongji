/* 诊断：地图缩到最小时，clampCam 是否把焦点锁死导致拖不动 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE = 'file:///' + path.resolve('index.html').replace(/\\/g, '/');

(async () => {
  const b = await puppeteer.launch({ executablePath: EDGE, headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files'],
    defaultViewport: { width: 430, height: 900 } });
  const p = await b.newPage();
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('yangchongji_save_v4', JSON.stringify({
      region: 'shui', coin: 999, codex: {}, timeBase: Date.now() - 90000,
      weather: 'sun', weatherEnd: Date.now() + 86400000,
      farm: [], slots: 2, newIds: [], unlocked: {}
    }));
  });
  await p.goto(FILE, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 1000));

  const info = () => p.evaluate(() => {
    const r = scene.getBoundingClientRect();
    return { w: +cam.w.toFixed(1), h: +cam.h.toFixed(1), x: +cam.x.toFixed(1), y: +cam.y.toFixed(1),
      fx: +(cam.x + cam.w / 2).toFixed(1), fz: +(cam.y + cam.h / 2).toFixed(1),
      xLimit: +(WORLD.w - cam.w).toFixed(1), yLimit: +(WORLD.h - cam.h).toFixed(1),
      world: [WORLD.w, WORLD.h], canvas: [+r.width.toFixed(1), +r.height.toFixed(1)] };
  });
  async function drag(dx, dy) {
    const pt = await p.evaluate(() => {
      const r = scene.getBoundingClientRect();
      for (let fy = .35; fy <= .72; fy += .09) for (let fx = .2; fx <= .8; fx += .1) {
        const x = r.left + r.width * fx, y = r.top + r.height * fy, el = document.elementFromPoint(x, y);
        if (el && (el.tagName === 'CANVAS' || el.id === 'scene')) return { x, y };
      }
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await p.mouse.move(pt.x, pt.y); await p.mouse.down({ button: 'left' });
    await p.mouse.move(pt.x + dx, pt.y + dy, { steps: 6 }); await p.mouse.up({ button: 'left' });
    await new Promise(r => setTimeout(r, 130));
  }

  for (const label of ['默认', '缩到最小']) {
    if (label === '缩到最小') {
      await p.evaluate(() => { cam.w = cam.maxW; fitCam(); panTo(AREAS.village.x, AREAS.village.y, false); });
      await new Promise(r => setTimeout(r, 150));
    }
    console.log('\n===', label, '===');
    console.log('BEFORE', JSON.stringify(await info()));
    await drag(90, 0);
    console.log('右拖90', JSON.stringify(await info()));
    await drag(-90, 0);
    await drag(0, 80);
    console.log('下拖80', JSON.stringify(await info()));
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
