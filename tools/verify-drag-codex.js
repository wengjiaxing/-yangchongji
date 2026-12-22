/* 验证：
   1) 3D 场景拖拽"内容跟手"——任意镜头方位下，手指按下的那个地面点，
      拖动后应仍停在手指正下方（误差 < 25px）。修复前：左右拖斜着走、
      转镜头后反向，且灵敏度约 2.7 倍；修复后按相机姿态做 1:1 地面反投影。
   2) 图鉴"新"角标——点击图鉴卡片本体即清除角标与 newIds（修复前：只有精准
      点到右上角那个极小标签才会消失）。 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE = 'file:///' + path.resolve('index.html').replace(/\\/g, '/');

(async () => {
  const b = await puppeteer.launch({
    executablePath: EDGE, headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files'],
    defaultViewport: { width: 430, height: 900 }
  });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('yangchongji_save_v4', JSON.stringify({
      region: 'shui', coin: 999, codex: {}, timeBase: Date.now() - 90000,
      weather: 'sun', weatherEnd: Date.now() + 86400000,
      farm: [], slots: 2, newIds: [], unlocked: {}
    }));
  });
  await p.goto(FILE, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 1200));

  let pass = true;

  // 场景内空白起点（client 坐标），避开热点/UI
  const findSafe = () => p.evaluate(() => {
    const r = scene.getBoundingClientRect();
    for (let fy = .35; fy <= .72; fy += .09) {
      for (let fx = .2; fx <= .8; fx += .1) {
        const x = r.left + r.width * fx, y = r.top + r.height * fy;
        const el = document.elementFromPoint(x, y);
        if (el && (el.tagName === 'CANVAS' || el.id === 'scene')) return { x, y };
      }
    }
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });

  // client 屏幕点 → 地面(y=0)世界点（用当前相机）
  const groundWorld = (x, y) => p.evaluate((cx, cy) => {
    const s = window.__scene3d;
    if (s.screenToWorld) return s.screenToWorld(cx, cy);
    const r = scene.getBoundingClientRect();
    s.camera.updateMatrixWorld(true);
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2((cx - r.left) / r.width * 2 - 1,
      -((cy - r.top) / r.height) * 2 + 1), s.camera);
    const out = new THREE.Vector3();
    return rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), out)
      ? { x: out.x, z: out.z } : null;
  }, x, y);

  // 地面世界点 → client 屏幕点（用当前相机）
  const projWorld = g => p.evaluate(g => {
    const s = window.__scene3d;
    if (s.worldToScreen) return s.worldToScreen(g.x, g.z);
    const r = scene.getBoundingClientRect();
    s.camera.updateMatrixWorld(true);
    const v = new THREE.Vector3(g.x, 0, g.z).project(s.camera);
    return { x: r.left + (v.x * .5 + .5) * r.width, y: r.top + (-v.y * .5 + .5) * r.height };
  }, g);

  async function dragFrom(pt, dx, dy) {
    await p.mouse.move(pt.x, pt.y);
    await p.mouse.down({ button: 'left' });
    await p.mouse.move(pt.x + dx, pt.y + dy, { steps: 6 });
    await p.mouse.up({ button: 'left' });
    await new Promise(r => setTimeout(r, 130));
  }

  // 把地图缩到最小（cam.w=maxW），验证焦点不再被 clamp 锁死
  async function zoomMin() {
    await p.evaluate(() => { cam.w = cam.maxW; fitCam(); panTo(AREAS.village.x, AREAS.village.y, false); });
    await new Promise(r => setTimeout(r, 150));
  }
  async function checkDrag(name, az, dx, dy) {
    await p.evaluate(a => window.__scene3d.setAzimuth(a), az);
    await new Promise(r => setTimeout(r, 80));
    const pt = await findSafe();
    const g0 = await groundWorld(pt.x, pt.y);
    await dragFrom(pt, dx, dy);
    const now = g0 ? await projWorld(g0) : null;
    const errX = now ? now.x - (pt.x + dx) : 999;
    const errY = now ? now.y - (pt.y + dy) : 999;
    const ok = Math.abs(errX) < 25 && Math.abs(errY) < 25;
    console.log(`${name} 拖(${dx},${dy})  落点误差=(${errX.toFixed(1)},${errY.toFixed(1)})  ${ok ? 'PASS' : 'FAIL'}`);
    if (!ok) pass = false;
  }

  console.log('=== 1. 拖拽跟手（默认缩放）===');
  const cases = [
    { name: '默认45°', az: Math.PI / 4, dx: 90, dy: 0 },
    { name: '镜头0°  ', az: 0, dx: 90, dy: 0 },
    { name: '镜头180°', az: Math.PI, dx: 90, dy: 0 },
    { name: '镜头-60°', az: -Math.PI / 3, dx: 90, dy: 0 },
    { name: '垂直下拖', az: Math.PI / 4, dx: 0, dy: 80 }
  ];
  for (const c of cases) {
    await p.evaluate(() => panTo(AREAS.village.x, AREAS.village.y, false));
    await new Promise(r => setTimeout(r, 100));
    await checkDrag(c.name, c.az, c.dx, c.dy);
  }

  console.log('=== 1b. 缩到最小（焦点不再是 [0,WORLD-cam.w]，应仍跟手）===');
  const zs = await zoomMin().then(() => p.evaluate(() => {
    const s = window.__scene3d;
    return { w: +cam.w.toFixed(1), h: +cam.h.toFixed(1), fx: +(cam.x + cam.w / 2).toFixed(1),
      fz: +(cam.y + cam.h / 2).toFixed(1) };
  }));
  console.log('  缩放状态', JSON.stringify(zs));
  await checkDrag('最小-右拖', Math.PI / 4, 90, 0);
  await checkDrag('最小-下拖', Math.PI / 4, 0, 80);

  console.log('=== 2. 图鉴「新」角标 ===');
  await p.evaluate(() => {
    const id = CONFIG.species[0].id;
    S.codex[id] = { score: 12, cond: 'common', at: Date.now(), self: true };
    S.newIds = [id];
    save();
    switchTab('codex');
  });
  await new Promise(r => setTimeout(r, 200));
  const before = await p.evaluate(() => {
    const id = CONFIG.species[0].id, cell = document.querySelector(`.codexCell[data-id="${id}"]`);
    return { id, hasTag: !!cell.querySelector('.newTag'), hasFresh: cell.classList.contains('fresh') };
  });
  await p.click(`.codexCell[data-id="${before.id}"]`); // 点卡片中心，不是右上角小标签
  await new Promise(r => setTimeout(r, 150));
  const after = await p.evaluate(id => {
    const cell = document.querySelector(`.codexCell[data-id="${id}"]`);
    return { hasTag: !!cell.querySelector('.newTag'), inNewIds: S.newIds.includes(id) };
  }, before.id);
  const codexOk = before.hasTag && !after.hasTag && !after.inNewIds;
  console.log('点卡片本体:', JSON.stringify(before), '->', JSON.stringify(after), codexOk ? 'PASS' : 'FAIL');
  if (!codexOk) pass = false;

  console.log('ERRORS', errs.length, errs.join('|'));
  console.log(pass ? '=== ALL PASS ===' : '=== SOME FAILED ===');
  await b.close();
  if (!pass || errs.length) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
