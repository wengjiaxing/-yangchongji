// Q 版角色精灵接入契约：7 张精灵、4 方向走路帧、5 位店面 NPC 对位与实机截图
const puppeteer = require('puppeteer-core');

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  PASS ' + msg); }
  else { fail++; console.log('  FAIL ' + msg); }
}

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width: 1280, height: 900 });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__scene3d && window.__rpg && window.Q_NPC_SPRITES,
    { timeout: 20000 });
  await new Promise(r => setTimeout(r, 2400));

  const d = await p.evaluate(() => {
    const Q = window.Q_NPC_SPRITES, s = window.__scene3d;
    const sprites = Q.keys.map(k => {
      const c = Q.get(k), data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let opaque = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 0) opaque++;
      return { k, w: c.width, h: c.height, opaque };
    });
    const df = s.dirFrames;
    const hash = c => {
      const t = document.createElement('canvas'); t.width = c.width; t.height = c.height;
      const x = t.getContext('2d'); x.drawImage(c, 0, 0);
      const a = x.getImageData(0, 0, t.width, t.height).data;
      let h = 0; for (let i = 0; i < a.length; i += 37) h = (h * 31 + a[i]) | 0; return h;
    };
    return {
      sprites,
      frames: Object.keys(df).map(k => ({ k, h: hash(df[k].image), w: df[k].image.width, hgt: df[k].image.height })),
      npcs: window.__rpg.debugCityNpcs()
    };
  });

  console.log('=== 1. Q 版精灵库 ===');
  ok(d.sprites.length === 7, '7 张 Q 版精灵（主角正/背 + 5 NPC）');
  ok(d.sprites.every(x => x.h === 16 && x.opaque > 20), '全部高 16px = SCALE.world.human，且非空');
  console.log('  ' + d.sprites.map(x => x.k + ':' + x.w + 'x' + x.h).join(' '));

  console.log('=== 2. 主角四方向帧 ===');
  const dirOf = k => d.frames.find(f => f.k === k);
  ok(['up', 'down', 'left', 'right'].every(k => dirOf(k) && dirOf(k).w > 0),
     'up/down/left/right 四方向精灵均存在');
  ok(new Set(['up', 'down', 'left', 'right'].map(k => dirOf(k) && dirOf(k).h)).size === 4,
     '四方向画面各不相同（hash 互异）');

  console.log('=== 3. 5 位店面 NPC 对位 ===');
  const keys = new Set(d.sprites.map(x => x.k));
  ok(d.npcs.length === 5 && d.npcs.every(n => keys.has(n.id)),
     '5 位店面 NPC 均命中专属 Q 版精灵：' + d.npcs.map(n => n.id).join(','));

  console.log('=== 4. 实机截图 ===');
  const general = d.npcs.find(n => n.id === 'general');
  await p.evaluate((g) => {
    window.__scene3d.setPlayerPos(g.x - 24, g.z + 18);
    window.__scene3d.snapCamTo(g.x, g.z + 8);
  }, general);
  await new Promise(r => setTimeout(r, 600));
  await p.screenshot({ path: '.shots/q-sprites-ingame.png' });
  const pt = await p.evaluate((g) => window.__scene3d.worldToScreen(g.x, g.z + 8), general);
  const clip = { x: Math.max(0, Math.round(pt.x - 70)), y: Math.max(0, Math.round(pt.y - 70)), width: 140, height: 140 };
  await p.screenshot({ path: '.shots/q-sprites-close.png', clip });
  console.log('  .shots/q-sprites-ingame.png / .shots/q-sprites-close.png');
  ok(errs.length === 0, '零页面错误' + (errs.length ? ': ' + errs.join(' | ') : ''));

  console.log('结果: ' + pass + ' PASS / ' + fail + ' FAIL');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
