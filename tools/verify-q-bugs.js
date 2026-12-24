// Q 版代表虫精灵库与场景接入契约（12 只精灵 / 36 虫种映射）
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const rpgSrc = fs.readFileSync('rpg.js', 'utf8');
let pass = 0, fail = 0;
function ok(c, m) { if (c) { pass++; console.log('  PASS ' + m); } else { fail++; console.log('  FAIL ' + m); } }
const BATCH2 = ['yudai', 'piaochong', 'tanglang', 'qiejia', 'tianniu', 'daohuang'];

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const p = await b.newPage(); await p.setViewport({ width: 430, height: 900 });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('yangchongji_save_v4', JSON.stringify({
      region: 'shui', coin: 999, codex: {}, timeBase: Date.now() - 90000,
      weather: 'sun', weatherEnd: Date.now() + 86400000, farm: [], slots: 2, newIds: [], unlocked: {}
    }));
  });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.Q_BUG_SPRITES && window.__rpg && window.__rpg.debugBosses,
    { timeout: 20000 });
  await new Promise(r => setTimeout(r, 1800));

  const d = await p.evaluate(() => {
    const QB = window.Q_BUG_SPRITES;
    const sprites = QB.keys.map(k => {
      const c = QB.get(k), a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let opaque = 0;
      for (let i = 3; i < a.length; i += 4) if (a[i] > 0) opaque++;
      return { k, w: c.width, h: c.height, opaque };
    });
    const missed = CONFIG.species.filter(s => !QB.get(QB.keyOf(s))).map(s => s.id);
    const used = new Set(CONFIG.species.map(s => QB.keyOf(s)));
    const exact = CONFIG.species.filter(s => QB.keys.includes(s.id)).map(s => s.id);
    const boss = window.__rpg.debugBosses().filter(x => !x.dead);
    return { sprites, missed, used: Array.from(used), exact,
      species: CONFIG.species.length, boss: boss.length, boss0: boss[0] || null };
  });

  console.log('=== 1. Q 版代表虫精灵 ===');
  ok(d.sprites.length === 12, '12 只代表虫精灵（首批 6 + 2b 扩产 6）');
  ok(d.sprites.every(x => x.w <= 32 && x.h <= 32 && x.opaque > 60), '全部 ≤32px 且非空');
  console.log('  ' + d.sprites.map(x => x.k + ':' + x.w + 'x' + x.h).join(' '));

  console.log('=== 2. 全虫种映射 ===');
  ok(d.missed.length === 0, d.species + ' 种虫全部命中像素精灵（无 emoji 回退，漏 ' + d.missed.length + '）');
  ok(BATCH2.every(k => d.exact.includes(k)), '2b 六只精确虫种 id 命中专属精灵（不共用代表虫）');
  ok(d.used.length >= 10, '36 种虫实际使用 ' + d.used.length + ' 种不同精灵（形态多样性 ≥10）');

  console.log('=== 3. 场景接入 ===');
  ok(rpgSrc.includes('QB.get(QB.keyOf(sp))') && !rpgSrc.includes('makeBugTexture(sp.emoji'),
     'makeBugTexture 改走 Q 版虫精灵，不再用 emoji 绘制');
  ok(d.boss > 0, '野外 BOSS / 野怪已生成 ' + d.boss + ' 只');

  if (d.boss0) {
    await p.evaluate((g) => window.__scene3d.snapCamTo(g.x, g.z), d.boss0);
    await new Promise(r => setTimeout(r, 500));
    await p.screenshot({ path: '.shots/q-bugs-ingame.png' });
    const pt = await p.evaluate((g) => window.__scene3d.worldToScreen(g.x, g.z), d.boss0);
    await p.screenshot({ path: '.shots/q-bugs-close.png',
      clip: { x: Math.max(0, Math.round(pt.x - 60)), y: Math.max(0, Math.round(pt.y - 60)), width: 120, height: 120 } });
    console.log('  .shots/q-bugs-ingame.png / .shots/q-bugs-close.png');
  }
  ok(errs.length === 0, '零页面错误' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log('结果: ' + pass + ' PASS / ' + fail + ' FAIL');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
