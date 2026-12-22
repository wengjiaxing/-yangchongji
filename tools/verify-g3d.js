/* [RETIRED] 3D GLB 样板已随默认引擎切换为正交顶视 2D 像素而退役。
   相关质量守护由 verify-pixel-tiles / verify-pixel-buildings / verify-scale-contract 覆盖。 */
console.log('[SKIP] verify-g3d: 3D GLB 样板已退役（默认 2D 顶视像素引擎）');
process.exit(0);
// 验证 3D 样板：?g3d=1 加载 GLB、替换面片、应用地表纹理、走路动画。
const puppeteer = require('puppeteer-core');
const path = require('path');
const FILE = 'file:///' + path.resolve('index.html').replace(/\\/g, '/') + '?g3d=1';

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files'],
    defaultViewport: { width: 430, height: 900 }
  });
  const p = await b.newPage();
  const errs = [], logs = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.text().indexOf('[g3d]') >= 0) logs.push(m.text()); });
  await p.evaluateOnNewDocument(() => localStorage.setItem('yangchongji_save_v4', JSON.stringify({
    region: 'shui', coin: 999, codex: {}, timeBase: Date.now() - 90000,
    weather: 'sun', weatherEnd: Date.now() + 86400000, farm: [], slots: 2, newIds: [], unlocked: {}
  })));
  await p.goto(FILE, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 12000)); // 等 GLB 加载

  const state = await p.evaluate(() => {
    const g = window.__g3d || {};
    const S = window.__scene3d || {};
    return {
      hero: !!(g.hero && g.hero.root),
      heroVisible: S.hero ? S.hero.visible : null,
      house: !!g.house,
      billboardHidden: S.billboards && S.billboards[0] ? !S.billboards[0].visible : null,
      groundTex: !!g.groundTex,
      gltfLoader: !!(window.THREE && THREE.GLTFLoader)
    };
  });
  console.log('logs:', logs.join(' | '));
  console.log('state:', JSON.stringify(state));
  console.log('errors:', errs.length, errs.join(' | '));
  await p.screenshot({ path: '.shots/g3d-demo.png' });
  console.log('截图: .shots/g3d-demo.png');
  const ok = state.gltfLoader && state.hero && state.house && state.groundTex && errs.length === 0;
  console.log(ok ? '=== ALL PASS ===' : '=== HAS FAIL ===');
  await b.close();
  process.exit(ok ? 0 : 1);
})();
