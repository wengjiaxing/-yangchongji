// 验证所有面片（自然素材/装饰）锚点稳定，不再逐帧上飘；并截图保留现场。
const puppeteer = require('puppeteer-core');

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await new Promise(r => setTimeout(r, 3500)); // 等 nature 图片异步加载 + placeNature

  const sample = () => page.evaluate(() => {
    const S = window.__scene3d, cam = S.camera;
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    return {
      camUpY: up.y,
      billboards: S.billboards.map(b => ({
        key: b.userData.natureKey || b.userData.decorKey || '?',
        isDecor: !!b.userData.decor,
        hasAx: b.userData.ax != null && b.userData.az != null,
        ax: b.userData.ax, az: b.userData.az,
        x: b.position.x, y: b.position.y, z: b.position.z,
        h: b.userData.h, sy: b.scale.y, baseOffset: b.userData.baseOffset || 0
      }))
    };
  });

  const first = await sample();
  await new Promise(r => setTimeout(r, 1500));
  const second = await sample();

  // 相机静止时锚点与缩放都应固定；逐帧累加会让 y 单调增长。
  let drifting = 0, missingAnchor = 0, badHeight = 0;
  const driftExamples = [], badExamples = [];
  const byKey = {};
  first.billboards.forEach((a, i) => {
    const b = second.billboards[i];
    byKey[a.key] = (byKey[a.key] || 0) + 1;
    if (!a.hasAx) missingAnchor++;
    const dy = Math.abs(b.y - a.y);
    const dx = Math.hypot(b.x - a.x, b.z - a.z);
    if (dy > 0.6 || dx > 0.6) {
      drifting++;
      if (driftExamples.length < 8) driftExamples.push({ key: a.key, dx: +dx.toFixed(1), dy: +dy.toFixed(1) });
    }
    // 面片中心高度应等于 camUpY * 视觉半高（贴地）。
    // decor 几何体是 1×1 单位面片，scale.y 已是实际高度；nature 用 h×aspect 几何体，实际高度 = h*scale.y。
    const visualH = a.isDecor ? b.sy : a.h * b.sy;
    const expected = a.baseOffset + second.camUpY * visualH / 2;
    if (Math.abs(a.y - expected) > 1.2) {
      badHeight++;
      if (badExamples.length < 8) badExamples.push({ key: a.key, actual: +a.y.toFixed(1), expected: +expected.toFixed(1) });
    }
  });

  await page.screenshot({ path: 'C:/Users/Administrator/WorkBuddy/2026-12-07-18-30-02/.shots/nature-anchors.png' });

  const checks = [];
  const check = (name, ok, detail) => checks.push({ name, ok, detail });
  check('所有面片具备固定世界锚点', missingAnchor === 0, '缺失锚点 ' + missingAnchor + ' 个');
  check('面片位置不再逐帧漂移', drifting === 0, '漂移 ' + drifting + ' 个 ' + JSON.stringify(driftExamples));
  check('面片底边贴地', badHeight === 0, '高度异常 ' + badHeight + ' 个 ' + JSON.stringify(badExamples));
  check('自然素材已加载', (byKey.osmanthus || 0) > 10 && (byKey.bamboo || 0) > 10, JSON.stringify(byKey));
  check('零页面错误', errors.length === 0, errors.join(' | '));

  console.log(JSON.stringify({ checks, byKey, total: first.billboards.length, camUpY: first.camUpY }, null, 2));
  await browser.close();
  process.exit(checks.every(c => c.ok) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
