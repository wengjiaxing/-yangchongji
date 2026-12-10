// 验证三项玩法打磨：品相 / 进化线索 / 换虫结算
const puppeteer = require('puppeteer-core');
const path = require('path');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE = 'file:///' + path.resolve(__dirname, '../index.html').replace(/\\/g, '/');

const SAVE = {
  region: 'shui', coin: 1000,
  codex: { cai_shui: { score: 20, cond: 'fine', at: Date.now(), self: true } },
  timeBase: Date.now(), weather: 'sun', weatherEnd: Date.now() + 86400000,
  farm: [{ id: 'cai_shui', level: 3, at: Date.now() - 60000 }],
  slots: 2, newIds: [], unlocked: { chitang: true, guanmu: true }
};

(async () => {
  const b = await puppeteer.launch({
    executablePath: EDGE, headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files'],
    defaultViewport: { width: 430, height: 932 }
  });
  const p = await b.newPage();
  let errors = 0;
  p.on('pageerror', e => { errors++; console.log('ERR', e.message); });
  await p.evaluateOnNewDocument(s => {
    localStorage.setItem('yangchongji_save_v4', JSON.stringify(s));
  }, SAVE);
  await p.goto(FILE, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 1200));

  // --- 1. 品相影响评分与售价 ---
  const priceCheck = await p.evaluate(() => ({
    fine: unitPrice('cai_shui'),
    base: CONFIG.economy.sellPrice[1],
    cond: (S.codex.cai_shui || {}).cond,
    score: scoreOf(spById('cai_shui'), 'fine'),
    plain: scoreOf(spById('cai_shui'), 'common')
  }));
  console.log('品相/售价:', JSON.stringify(priceCheck));
  console.log('  上品售价应为 base×1.35 =', Math.round(priceCheck.base * 1.35), '→', priceCheck.fine === Math.round(priceCheck.base * 1.35) ? 'PASS' : 'FAIL');
  console.log('  上品分数应高于普通 →', priceCheck.score > priceCheck.plain ? 'PASS' : 'FAIL');

  // --- 2. 换虫结算：坑内已成熟，换虫应加钱 ---
  const before = await p.evaluate(() => ({ coin: S.coin, cap: slotCapacity(S.farm[0].level), unit: unitPrice('cai_shui') }));
  await p.evaluate(() => { switchTab('market'); });
  await new Promise(r => setTimeout(r, 300));
  await p.click('[data-chg="0"]');
  await new Promise(r => setTimeout(r, 300));
  await p.click('.pickCell[data-id="cai_shui"]');
  await new Promise(r => setTimeout(r, 400));
  const after = await p.evaluate(() => ({ coin: S.coin, at: S.farm[0].at }));
  const expected = before.coin + before.cap * before.unit;
  console.log('换虫结算: before', before.coin, 'after', after.coin, 'expected', expected,
    '→', after.coin === expected ? 'PASS' : 'FAIL');

  // --- 3. 进化线索：走一次完整养成，看揭晓卡是否显示线索 ---
  await p.evaluate(() => {
    S.pending = { spot: 'caiyuan', leafVotes: { bai: 3 }, target: 'cai_shui', stage: 0, acts: {}, selectedLeaf: 'bai' };
    save(); switchTab('raise');
  });
  await new Promise(r => setTimeout(r, 200));
  // 快速推到成虫：灯照3 滴水2 → 喂食3 → 保湿2
  for (const key of ['light','light','light','water','water','feed','feed','feed','moist','moist']) {
    await p.evaluate(k => doAct(k), key);
    await new Promise(r => setTimeout(r, 60));
  }
  await p.evaluate(() => doReveal());
  await new Promise(r => setTimeout(r, 200));
  const reveal = await p.evaluate(() => ({
    meta: document.getElementById('revealMeta').innerHTML,
    rec: S.codex[lastRevealedId]
  }));
  const hasHint = /🔍/.test(reveal.meta) && /爱|偏爱|口味|叶子/.test(reveal.meta);
  const hasCond = /品相/.test(reveal.meta);
  console.log('揭晓卡线索:', hasHint ? 'PASS' : 'FAIL', '| 品相显示:', hasCond ? 'PASS' : 'FAIL');
  console.log('  线索内容:', (reveal.meta.match(/🔍[^<]*/) || [''])[0]);
  console.log('  记录品相:', reveal.rec && reveal.rec.cond, '| 记录线索:', reveal.rec && !!reveal.rec.hint);

  // --- 4. 老存档兼容：直接调 normalizeSave，避免 reload 被注入脚本覆盖 ---
  const legacy = await p.evaluate(() => normalizeSave({
    region: 'shui', coin: 500, codex: { ting_shui: { score: 20, at: Date.now(), self: true } },
    farm: [], slots: 2, newIds: [], unlocked: {}, timeBase: Date.now(), weather: 'sun'
  }).codex.ting_shui);
  console.log('老存档补品相:', JSON.stringify(legacy), '→', legacy.cond === 'common' ? 'PASS' : 'FAIL');

  console.log('运行时错误:', errors, errors === 0 ? 'PASS' : 'FAIL');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
