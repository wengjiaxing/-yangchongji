const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width: 390, height: 844 });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 3000));
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('✅ ' + m); } else { fail++; console.log('❌ ' + m); } };

  const dgs = await p.evaluate(() => window.__rpg.debugDungeons());
  console.log('副本:', JSON.stringify(dgs));
  ok(dgs.length === 3, '三大区域副本存在');
  ok(['shui', 'shan', 'tian'].every(r => dgs.some(d => d.region === r)), '水乡/山林/田野齐全');

  // 打开副本面板
  await p.evaluate(() => document.querySelector('[data-fn="dungeon"]').click());
  await new Promise(r => setTimeout(r, 300));
  const panel = await p.evaluate(() => {
    const box = document.getElementById('rpgDungeon');
    return { visible: box && !box.classList.contains('hidden'), cards: box ? box.querySelectorAll('.dg-card').length : 0, text: box ? box.textContent.slice(0, 60) : '' };
  });
  ok(panel.visible && panel.cards === 3, '副本面板显示 3 张卡片');

  // 进入水乡副本
  const enter = await p.evaluate(() => {
    window.__rpg.enterDungeon('shui');
    return { cur: window.__rpg.getDungeon(), runs: window.__rpg.getState().dungeonRuns };
  });
  ok(enter.cur === 'shui', '进入水乡副本，状态正确');
  ok(enter.runs && enter.runs.shui === 1, '进入次数记录 +1');

  // 验证虫种池：副本小怪/精英不可捕捉，需跳到BOSS波击杀BOSS才会掉落宝宝
  const pool = await p.evaluate(() => {
    window.__rpg.debugGotoWave(2);            // 最后一波含 BOSS（可捕捉）
    window.__rpg.debugKillTier('boss');       // 击杀 BOSS 产生可捕捉幻兽
    const drops = window.__rpg.debugDropTTL ? window.__rpg.debugDropTTL() : [];
    return drops.map(d => d.sid);
  });
  // shui/all 虫种 id 集合
  const shuiAll = new Set(['cai_shui','jin_shui','ting_shui','yudai','yinghuo','biwei','dou','shuimin','longshi','fuyou','lachan','lvchi','qiejia','hongzhu','jinbu','kurye','tianniu','zhujie','koutou','zaodou','ganju','piaochong','tanglang','daohuang','caie','qixing']);
  ok(pool.length > 0 && pool.every(s => shuiAll.has(s)), '副本内虫种按水乡池刷新（' + pool.join(',') + '）');

  // 返回主城
  const exit = await p.evaluate(() => { window.__rpg.exitDungeon(); return window.__rpg.getDungeon(); });
  ok(exit === null, '返回主城，副本状态清空');

  ok(errs.length === 0, '零页面错误（' + errs.length + '）');
  if (errs.length) console.log(errs.slice(0, 3));
  console.log(`---\n通过 ${pass} / 失败 ${fail}`);
  await b.close();
  process.exit(fail === 0 ? 0 : 1);
})();
