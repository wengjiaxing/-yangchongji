// 测量树/草堆在玩家逐步靠近时的屏幕投影高度，找出补偿反转的临界距离
const puppeteer = require('puppeteer-core');
(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await new Promise(r => setTimeout(r, 3000));

  const measure = (d0) => page.evaluate(async (dist) => {
    const S = window.__scene3d, cam = S.camera, rect = document.getElementById('mapCanvas3d').getBoundingClientRect();
    const t = S.billboards.find(b => b.userData.natureKey === 'osmanthus');
    const dd = S.decor.find(b => b.userData.decorKey === 'grassTuft');
    const pxH = (m) => {
      const half = (m.userData.h * m.scale.y) / 2;
      const top = m.position.clone(); top.y += half; top.project(cam);
      const bot = m.position.clone(); bot.y -= half; bot.project(cam);
      return Math.abs(top.y - bot.y) / 2 * rect.height;
    };
    S.moveTo(t.userData.ax, t.userData.az - dist);
    await new Promise(r => setTimeout(r, 2400));
    return {
      dist,
      treePx: +pxH(t).toFixed(1), treeScale: +t.scale.y.toFixed(3),
      decorPx: +pxH(dd).toFixed(1), decorScale: +dd.scale.y.toFixed(3),
      treeDepth: +(() => { const v = t.position.clone().sub(cam.position); return v.dot(cam.getWorldDirection(new THREE.Vector3())); })().toFixed(0),
      camDist: +cam.position.distanceTo(S.hero.position).toFixed(0)
    };
  }, d0);

  const rows = [];
  for (const d of [0, 15, 30, 60, 120, 250, 500]) rows.push(await measure(d));
  console.log(JSON.stringify(rows, null, 2));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
