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
  await new Promise(r => setTimeout(r, 2500));
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('✅ ' + m); } else { fail++; console.log('❌ ' + m); } };

  console.log('=== 1. 幻兽掉队瞬移 ===');
  const teleR = await p.evaluate(() => window.__rpg.debugPetTeleportR);
  ok(teleR > 0, '瞬移阈值已暴露（' + teleR + '）');
  // 先确保有出战宠
  const petCount = await p.evaluate(() => window.__rpg.debugPets().length);
  ok(petCount > 0, '有出战宠（' + petCount + '）');
  // 把玩家瞬移到远处（进副本触发 snap），记录宠物与新玩家的距离
  await p.evaluate(() => window.__rpg.enterDungeon('shui'));
  await new Promise(r => setTimeout(r, 400));
  const near = await p.evaluate(() => {
    const pp = window.__scene3d.getPlayer();
    return window.__rpg.debugPets().map(pet => Math.hypot(pet.x - pp.x, pet.z - pp.z));
  });
  ok(near.length > 0 && near.every(d => d < teleR), '进副本后所有宠瞬移到玩家身边（距离 ' + near.map(d=>Math.round(d)).join(',') + '）');

  console.log('=== 2. 副本分级怪物与数量 ===');
  const w0 = await p.evaluate(() => window.__rpg.debugWave());
  ok(w0.dungeon === 'shui' && w0.wave === 0 && w0.totalWaves === 3, '进入 shui 第1波，共3波（' + JSON.stringify(w0) + '）');
  const b0 = await p.evaluate(() => window.__rpg.debugBosses());
  ok(b0.length > 0 && b0.every(x => x.wave === 0), '第1波怪物数量有限（' + b0.length + ' 只），全部属 wave0');
  ok(b0.some(x => x.tier === 'minion'), '有普通小怪');
  ok(b0.some(x => x.tier === 'elite'), '有精英怪');
  ok(!b0.some(x => x.tier === 'boss'), '第1波没有BOSS');
  ok(b0.every(x => x.capturable === false), '第1波小怪和精英都不可捕捉');
  // 期望第1波编成 minion4+elite1 = 5
  ok(b0.filter(x=>x.tier==='minion').length === 4 && b0.filter(x=>x.tier==='elite').length === 1, '第1波编成=4小怪+1精英');

  console.log('=== 3. 小怪死亡不出宝宝 ===');
  const beforeDrops = await p.evaluate(() => window.__rpg.debugDrops().length);
  // 用测试钩子：强制把一只小怪打死。通过 debugKillWave 模拟（若无则注入伤害循环）
  const killed = await p.evaluate(() => {
    // 借调试接口拿小怪，直接通过多次 grantExp 无关；这里用 hidden hook debugKillTier
    if (typeof window.__rpg.debugKillTier === 'function') return window.__rpg.debugKillTier('minion');
    return null;
  });
  ok(killed === true || killed === 1, '调试钩子击杀一只小怪');
  await new Promise(r => setTimeout(r, 200));
  const afterDrops = await p.evaluate(() => window.__rpg.debugDrops().length);
  ok(afterDrops <= beforeDrops, '击杀小怪后没有新增可捕捉幻兽（' + beforeDrops + '→' + afterDrops + '）');

  console.log('=== 4. 清波推进（数量有限，不无限刷新） ===');
  // 清掉当前波全部怪
  await p.evaluate(() => window.__rpg.debugClearWave && window.__rpg.debugClearWave());
  await new Promise(r => setTimeout(r, 2800));
  const w1 = await p.evaluate(() => window.__rpg.debugWave());
  ok(w1.wave >= 1, '清完第1波后推进到第' + (w1.wave+1) + '波（' + JSON.stringify(w1) + '）');
  const b1 = await p.evaluate(() => window.__rpg.debugBosses());
  ok(b1.every(x => x.wave >= 1), '新刷怪物属后续波次，旧波怪物已移除（不无限刷新）');

  console.log('=== 5. 最后一波BOSS可捕捉 ===');
  // 直接跳到最后一波
  await p.evaluate(() => window.__rpg.debugGotoWave && window.__rpg.debugGotoWave(2));
  await new Promise(r => setTimeout(r, 300));
  const b2 = await p.evaluate(() => window.__rpg.debugBosses());
  ok(b2.some(x => x.tier === 'boss'), '最后一波有BOSS');
  const boss = b2.find(x => x.tier === 'boss');
  ok(boss && boss.capturable === true, 'BOSS 标记为可捕捉');
  const mini = b2.find(x => x.tier === 'minion');
  ok(mini && mini.capturable === false, '同波小怪仍不可捕捉');

  console.log('=== 6. 无页面错误 ===');
  ok(errs.length === 0, '零页面错误' + (errs.length ? '（' + errs.join('|') + '）' : ''));

  console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
