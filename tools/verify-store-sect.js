const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width: 1280, height: 900 });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await p.evaluate(() => localStorage.clear());
  await p.reload({ waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 3000));

  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m); } };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const shown = async id => p.evaluate(i => { const e = document.getElementById(i); return e && !e.classList.contains('hidden'); }, id);
  const click = async sel => { await p.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); }, sel); await wait(220); };
  const gotoNpc = async id => p.evaluate(async nid => {
    const npc = window.__rpg.debugCityNpcs().find(n => n.id === nid);
    if (!npc) return null;
    window.__scene3d.setPlayerPos(npc.x, npc.z);
    await new Promise(r => setTimeout(r, 350));
    const btn = document.getElementById('rpgStoreNpcBtn');
    return { npc, btn: !!btn && btn.style.display !== 'none', text: btn ? btn.textContent : '' };
  }, id);
  const closePanel = async id => { if (await shown(id)) { const sel = '#' + id + ' .rpg-px'; if (await p.$(sel)) await click(sel); } };

  console.log('=== 1. 底部功能栏恢复商城/任务，店面仍只在 NPC ===');
  const bar = await p.evaluate(() => Array.from(document.querySelectorAll('#rpgFnBar [data-fn]')).map(b => b.getAttribute('data-fn')));
  console.log('按钮:', bar.join(','));
  ok(bar.join(',') === 'shop,hero,pet,bag,task,dungeon,social', '底部 7 项含 shop/task，无 store');
  ok(await p.evaluate(() => { const e = document.querySelector('[data-fn="shop"]'); return e && e.textContent.includes('商城'); }), '商城按钮文案正确');
  ok(await p.evaluate(() => { const e = document.querySelector('[data-fn="task"]'); return e && e.textContent.includes('任务'); }), '任务按钮文案正确');
  ok(await p.evaluate(() => { const e = document.getElementById('rpgShopEntry'); return e && e.style.display === 'none'; }), '旧商店悬浮入口仍隐藏');
  await click('[data-fn="shop"]');
  ok(await shown('rpgShop'), '底部「商城」按钮打开杂货铺');
  ok((await p.evaluate(() => document.getElementById('rpgShop').textContent)).includes('杂货铺'), '商城入口打开的是货郎杂货铺');
  await click('#rpgShop .rpg-px');
  await click('[data-fn="task"]');
  ok(await shown('rpgSect') && await shown('rpgSectMask'), '底部「任务」按钮打开师门任务并带遮罩');
  await click('#rpgSect .rpg-px');

  console.log('=== 2. 城中独立 NPC ===');
  const npcs = await p.evaluate(() => window.__rpg.debugCityNpcs());
  ok(npcs.length === 5, '城中有 5 位功能 NPC（实际 ' + npcs.length + '）');
  ok(['general', 'weapon', 'cloth', 'jewelry', 'sect'].every(k => npcs.some(n => n.id === k)), '杂货/武器/服装/饰品/师门 NPC 齐全');
  ok(npcs.every(n => n.npc && n.name), '每位 NPC 都有名字与店招');

  console.log('=== 3. 每家装备店独立打开，无综合页/页签 ===');
  for (const [id, label, mustHave] of [
    ['weapon', '武器店', '武器'],
    ['cloth', '服装店', '头盔'],
    ['jewelry', '饰品店', '手镯']
  ]) {
    const near = await gotoNpc(id);
    ok(near && near.btn, '靠近 ' + near.npc.npc + ' 出现对话按钮（' + (near && near.text) + '）');
    await click('#rpgStoreNpcBtn');
    const ui = await p.evaluate(() => {
      const el = document.getElementById('rpgStore');
      return { shown: !el.classList.contains('hidden'), text: el.textContent, tabs: el.querySelectorAll('[data-stab]').length,
               learn: el.querySelectorAll('[data-learn]').length, forge: el.querySelectorAll('[data-forge]').length };
    });
    ok(ui.shown, label + ' 面板由 NPC 对话打开');
    ok(ui.text.includes(label), label + ' 面板标题正确');
    ok(ui.tabs === 0, label + ' 没有综合页签');
    ok(ui.text.includes(mustHave) && ui.learn >= 1, label + ' 只显示本店商品与专精');
    await closePanel('rpgStore');
  }

  console.log('=== 4. 杂货铺由专属 NPC 打开 ===');
  const nearGeneral = await gotoNpc('general');
  ok(nearGeneral && nearGeneral.btn, '靠近货郎阿福出现对话按钮');
  await click('#rpgStoreNpcBtn');
  ok(await shown('rpgShop'), '杂货铺面板打开');
  ok((await p.evaluate(() => document.getElementById('rpgShop').textContent)).includes('杂货铺'), '杂货铺标题正确');
  await closePanel('rpgShop');

  console.log('=== 5. 师门：拜师 + 每日 20 任务 ===');
  const nearSect = await gotoNpc('sect');
  ok(nearSect && nearSect.btn, '靠近接引长老出现对话按钮');
  await click('#rpgStoreNpcBtn');
  ok(await shown('rpgSect') && await shown('rpgSectMask'), '师门弹窗与遮罩同显');
  ok((await p.evaluate(() => document.querySelectorAll('#rpgSect [data-sjoin]').length)) === 3, '三个师门可选');
  await click('#rpgSect [data-sjoin="wanshou"]');
  const sect0 = await p.evaluate(() => window.__rpg.debugSectState());
  ok(sect0.id === 'wanshou' && sect0.total === 20, '拜入万兽宗并得到 20 个每日任务（' + sect0.total + '）');
  const types = Array.from(new Set(sect0.tasks.map(t => t.type)));
  ok(types.length >= 4, '师门任务包含多种玩法（' + types.join(',') + '）');
  ok((await p.evaluate(() => document.querySelectorAll('#rpgSect [data-sclaim]').length)) === 0, '未完成时没有可交付按钮');

  console.log('=== 6. 师门任务奖励角色 + 幻兽大量经验 ===');
  await p.evaluate(() => {
    const types = Array.from(new Set(window.__rpg.debugSectState().tasks.map(t => t.type)));
    types.forEach(t => window.__rpg.debugSectProgress(t, 30));
  });
  const before = await p.evaluate(() => ({ pl: window.__rpg.debugPlayer().level, pets: window.__rpg.getState().pets.map(x => x.level) }));
  const claimed = await p.evaluate(() => window.__rpg.debugSectClaimReady());
  const after = await p.evaluate(() => ({ pl: window.__rpg.debugPlayer().level, pets: window.__rpg.getState().pets.map(x => x.level), sect: window.__rpg.debugSectState() }));
  ok(claimed === 20, '一键交付完成 20 个师门任务（' + claimed + '）');
  ok(after.sect.claimed === 20, '任务状态全部标记为已交付');
  ok(after.pl > before.pl, '角色等级提升（' + before.pl + ' → ' + after.pl + '）');
  ok(after.pets.some((lv, i) => lv > before.pets[i]), '幻兽等级提升（' + before.pets[0] + ' → ' + after.pets[0] + '）');
  await click('#rpgSect .rpg-px');
  ok(!(await shown('rpgSect')) && !(await shown('rpgSectMask')), '师门弹窗与遮罩同关');

  console.log('=== 7. 等级区间与出征限制 ===');
  const rules = await p.evaluate(() => window.__rpg.debugLevelRules());
  ok(rules.petMax === 150 && rules.playerMax === 225, '角色满级 225 = 幻兽满级 150 × 1.5');
  ok(rules.overlevelLimit === 10, '幻兽高于角色 10 级不能出征');
  const over = await p.evaluate(() => {
    const pl = window.__rpg.debugPlayer().level;
    const pet = window.__rpg.getState().pets[0];
    return window.__rpg.debugSetPetLevel(pet.uid, pl + 11);
  });
  ok(over && over.active === false, '高于角色 11 级的幻兽自动下阵');
  const under = await p.evaluate(() => {
    const pl = window.__rpg.debugPlayer().level;
    const pet = window.__rpg.getState().pets[0];
    return window.__rpg.debugSetPetLevel(pet.uid, Math.min(150, pl + 5));
  });
  ok(under && under.level <= rules.playerMax / 1.5, '幻兽仍在自身满级区间内');

  ok(errs.length === 0, '零页面错误（' + errs.length + '）' + (errs.length ? ': ' + errs[0] : ''));
  console.log('\n结果: ' + pass + ' PASS / ' + fail + ' FAIL');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
