// 验证 AI 自然素材是否加载并进入场景，截主场景 + 竹林视角
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE = 'file:///' + path.resolve(__dirname, '../index.html').replace(/\\/g, '/');
const SHOTS = path.resolve(__dirname, '../.shots');
if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });

(async () => {
  const b = await puppeteer.launch({
    executablePath: EDGE, headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files'],
    defaultViewport: { width: 430, height: 932 }
  });
  const p = await b.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  p.on('console', m => {
    const t = m.text();
    if (m.type() === 'error' || t.indexOf('nature') >= 0) console.log('LOG', t);
  });
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('yangchongji_save_v4', JSON.stringify({
      region: 'shui', coin: 328, codex: {},
      timeBase: Date.now() - (12 * 60 / 8) * 1000,
      weather: 'sun', weatherEnd: Date.now() + 86400000,
      farm: [{ id: null, level: 1, at: 0 }, { id: null, level: 1, at: 0 }],
      slots: 2, newIds: [], unlocked: { chitang: true, guanmu: true }
    }));
  });
  await p.goto(FILE, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 2800));

  const m = await p.evaluate(() => {
    const s = window.__scene3d;
    const imgs = ['bamboo', 'osmanthus', 'ferns', 'rocks'].map(k => {
      const img = new Image(); img.src = 'assets/nature/' + k + '.png';
      return k + ':' + img.complete;
    });
    return {
      has3d: !!s,
      billboards: s ? s.billboards.length : 0,
      nature: s ? s.billboards.filter(x => x.userData.nature).length : 0,
      sceneChildren: s ? s.scene.children.length : 0,
      sceneHidden: document.getElementById('scene').classList.contains('hidden'),
      imgs
    };
  });
  console.log(JSON.stringify(m, null, 1));

  await p.screenshot({ path: path.join(SHOTS, 'nature-village.png') });

  // 镜头切到竹林区域
  await p.evaluate(() => {
    if (window.panTo) window.panTo(66 * 16, 14 * 16, false);
    if (window.applyCam) window.applyCam();
  });
  await new Promise(r => setTimeout(r, 800));
  await p.screenshot({ path: path.join(SHOTS, 'nature-bamboo.png') });

  // 镜头切到农田
  await p.evaluate(() => {
    if (window.panTo) window.panTo(12 * 16, 48 * 16, false);
    if (window.applyCam) window.applyCam();
  });
  await new Promise(r => setTimeout(r, 800));
  await p.screenshot({ path: path.join(SHOTS, 'nature-farm.png') });

  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
