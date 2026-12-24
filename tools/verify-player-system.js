const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width: 420, height: 900 });
  // 清空存档，保证从干净状态验证
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await p.evaluate(() => { localStorage.clear(); });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 2500));

  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m); } };
  const click = async sel => { await p.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); }, sel); await new Promise(r => setTimeout(r, 180)); };
  const shown = async id => p.evaluate(i => { const e = document.getElementById(i); return e && !e.classList.contains('hidden'); }, id);

  console.log('=== 1. 玩家初始属性与8格装备数据 ===');
  const init = await p.evaluate(() => window.__rpg.debugPlayer());
  ok(init.level === 1, '玩家初始等级 Lv.1（实际 ' + init.level + '）');
  ok(init.maxHp > 0 && init.atk > 0 && init.def > 0 && init.spd > 0, '玩家有气血/攻击/防御/速度属性 ' + JSON.stringify({hp:init.maxHp,atk:init.atk,def:init.def,spd:init.spd}));
  ok(Object.keys(init.equips).length === 8, '玩家有 8 个装备格（实际 ' + Object.keys(init.equips).length + '）');
  ok(['weapon','helmet','armor','pants','boots','bracelet','necklace','earring'].every(k => k in init.equips), '8格名称正确');
  ok(init.tier === 1, 'Lv.1 对应第 1 套装备');

  console.log('=== 2. 玩家升级与属性点 ===');
  const lvl = await p.evaluate(() => {
    const r = window.__rpg.debugAddPlayerExp(100000);
    return { r, pl: window.__rpg.debugPlayer() };
  });
  ok(lvl.pl.level > 1, '获得经验后玩家升级（Lv.' + lvl.pl.level + '）');
  ok(lvl.pl.freePoints >= 5, '升级产生可分配属性点（' + lvl.pl.freePoints + '）');
  const alloc = await p.evaluate(() => {
    const before = window.__rpg.debugPlayer();
    window.__rpg.debugAlloc('strength', 1);
    const after = window.__rpg.debugPlayer();
    return { before, after };
  });
  ok(alloc.after.alloc.strength === alloc.before.alloc.strength + 1, '加力量点生效');
  ok(alloc.after.atk > alloc.before.atk, '加力量后攻击力提升（' + alloc.before.atk + '→' + alloc.after.atk + '）');

  console.log('=== 3. 打造专精 + 8类装备打造 + 穿戴加成 ===');
  // 学三类专精，给足书材
  await p.evaluate(() => {
    ['weapon','cloth','jewelry'].forEach(k => window.__rpg.debugLearnCraft(k, 3, true));
    window.__rpg.debugSetStamina(10000);
    for (let t = 1; t <= 3; t++) window.__rpg.debugGivePlayerMat(t, 20, 40);
  });
  const craft = await p.evaluate(() => window.__rpg.debugPlayer().craft);
  ok(craft.weapon === 3 && craft.cloth === 3 && craft.jewelry === 3, '三类打造专精可学习/升级到 Lv.3 ' + JSON.stringify(craft));
  // 打造8个槽位各一件
  const forged = await p.evaluate(() => {
    const slots = ['weapon','helmet','armor','pants','boots','bracelet','necklace','earring'];
    return slots.map(s => window.__rpg.debugForgePlayer(s, 1));
  });
  ok(forged.length === 8 && forged.every(e => e && e.id && e.slot), '8 类装备都可打造（' + forged.length + ' 件）');
  // 穿戴全部，检查属性提升
  const afterWear = await p.evaluate((ids) => {
    const before = window.__rpg.debugPlayer();
    ids.forEach(id => window.__rpg.debugWearPlayer(id));
    const after = window.__rpg.debugPlayer();
    return { before, after };
  }, forged.map(e => e.id));
  ok(Object.values(afterWear.after.equips).filter(Boolean).length === 8, '8 格都已穿戴');
  ok(afterWear.after.maxHp > afterWear.before.maxHp, '穿戴后气血上限提升（' + afterWear.before.maxHp + '→' + afterWear.after.maxHp + '）');
  ok(afterWear.after.atk >= afterWear.before.atk, '穿戴后攻击不降');

  console.log('=== 4. 三类独立店面 UI + 专精工作台（NPC 对话打开） ===');
  const openGearShop = async id => {
    await p.evaluate(async sid => {
      const n = window.__rpg.debugCityNpcs().find(x => x.id === sid);
      window.__scene3d.setPlayerPos(n.x, n.z);
      await new Promise(r => setTimeout(r, 350));
    }, id);
    await click('#rpgStoreNpcBtn');
  };
  await openGearShop('weapon');
  ok(await shown('rpgStore'), '武器店面板可由铁匠 NPC 打开');
  const storeUI = await p.evaluate(() => {
    const el = document.getElementById('rpgStore');
    return { tabs: el.querySelectorAll('[data-stab]').length, learn: el.querySelectorAll('[data-learn]').length,
             forge: el.querySelectorAll('[data-forge]').length, text: el.textContent };
  });
  ok(storeUI.tabs === 0, '店面没有集成页签（每店独立）');
  ok(storeUI.learn >= 1 && storeUI.forge >= 1, '店面含专精学习按钮与打造台（learn=' + storeUI.learn + ' forge=' + storeUI.forge + '）');
  ok(storeUI.text.includes('武器店') && storeUI.text.includes('打造专精'), '武器店文案正确');
  await click('#rpgStore .rpg-px');
  await openGearShop('cloth');
  const clothUI = await p.evaluate(() => document.getElementById('rpgStore').textContent);
  ok(clothUI.includes('服装店') && clothUI.includes('头盔') && clothUI.includes('裤子') && clothUI.includes('鞋子'), '服装店独立显示头盔/裤子/鞋子');

  console.log('=== 5. 人物面板属性/装备两栏 ===');
  await click('[data-fn="hero"]');
  ok(await shown('rpgHero'), '人物面板可打开');
  const heroAttr = await p.evaluate(() => document.getElementById('rpgHero').textContent);
  ok(heroAttr.includes('攻击') && heroAttr.includes('防御') && heroAttr.includes('五维'), '人物面板显示属性与五维');
  await click('[data-hsub="equip"]');
  const heroEquip = await p.evaluate(() => {
    const el = document.getElementById('rpgHero');
    return { slots: el.querySelectorAll('[data-pslot]').length, text: el.textContent };
  });
  ok(heroEquip.slots === 8, '人物面板装备页有8格（' + heroEquip.slots + '）');
  ok(heroEquip.text.includes('耳环') && heroEquip.text.includes('项链'), '8格含耳环/项链');

  console.log('=== 6. 玩家独立参战 ===');
  const combat = await p.evaluate(() => {
    window.__rpg.debugHealPlayer();
    const before = window.__rpg.debugPlayerFighter();
    const after = window.__rpg.debugHurtPlayer(30);
    return { before, after };
  });
  ok(combat.before && combat.after, '玩家战斗实体存在');
  ok(combat.after.hp < combat.before.hp, '玩家受击掉血（' + combat.before.hp + '→' + combat.after.hp + '）');
  const kill = await p.evaluate(() => {
    window.__rpg.debugHurtPlayer(100000);
    return window.__rpg.debugPlayerFighter();
  });
  ok(kill.down === true, '玩家血量归零进入倒地状态');

  console.log('=== 7. 玩家装备掉落 + 神秘商店 ===');
  const rule = await p.evaluate(() => window.__rpg.debugDropRule());
  ok(rule.length === 10 && rule[0].bookChance > rule[9].bookChance,
    '装备书掉率随套装升高而降低（1套' + rule[0].bookChance + ' → 10套' + rule[9].bookChance + '）');
  ok(rule[0].matChance > rule[9].matChance, '材料掉率随套装升高而降低');
  ok(rule[0].mystBookPrice < rule[9].mystBookPrice, '神秘商店价格随套装升高而升高（' + rule[0].mystBookPrice + ' → ' + rule[9].mystBookPrice + '）');
  // 神秘商店抽样中出现玩家书/材料（kind=pbook/pmat）
  let sawPlayerItem = false;
  for (let i = 0; i < 12 && !sawPlayerItem; i++) {
    const items = await p.evaluate(() => window.__rpg.debugRerollMystery());
    sawPlayerItem = items.some(it => it.kind === 'pbook' || it.kind === 'pmat');
  }
  ok(sawPlayerItem, '神秘商店有概率刷出玩家装备书/材料');
  const myst = await p.evaluate(() => window.__rpg.debugMystery());
  ok(Array.isArray(myst) && myst.length >= 1, '神秘商店有商品（' + (myst ? myst.length : 0) + '）');

  console.log('=== 8. 场景店面NPC ===');
  const npc = await p.evaluate(() => {
    const st = window.__rpg.getState();
    return { hasStoreField: !!(st.player && st.player.craft), btn: !!document.getElementById('rpgStoreNpcBtn') };
  });
  ok(npc.btn, '场景店面进入按钮已挂载');

  console.log('=== 9. 实战：玩家自动攻击 / 怪物反击 ===');
  await p.evaluate(() => window.__rpg.debugHealPlayer());
  const fight = await p.evaluate(async () => {
    const bosses = window.__rpg.debugBosses().filter(b => !b.dead && b.tier === 'wild');
    if (!bosses.length) return { skip: true };
    window.__rpg.debugHealPlayer();
    const p0 = window.__rpg.debugPlayerFighter();
    const sumHp = () => window.__rpg.debugBosses().filter(b => !b.dead).reduce((s, b) => s + b.hp, 0);
    const b0 = sumHp();
    // 野怪可能随机刷在城市安全区内（安全区内停战），逐个靠近候选目标直到触发实战
    let moved = null;
    for (let i = 0; i < Math.min(4, bosses.length); i++) {
      const t = bosses[i];
      window.__scene3d.setPlayerPos(t.x + 8, t.z);
      moved = { x: t.x + 8, z: t.z };
      await new Promise(r => setTimeout(r, 900));
      if (sumHp() < b0) break;
    }
    const p1 = window.__rpg.debugPlayerFighter();
    const b1 = sumHp();
    window.__scene3d.stopStick && window.__scene3d.stopStick();
    return { skip: false, p0, p1, bossHp0: b0, bossHp1: b1, moved };
  });
  if (fight.skip) {
    console.log('SKIP 实战（无野怪可测）');
  } else {
    ok(true, '找到野怪并移动玩家至其位置 ' + JSON.stringify(fight.moved));
    // 玩家打到怪 OR 怪打到玩家（两者应至少发生其一，实际通常都会）
    const bossDamaged = fight.bossHp0 != null && fight.bossHp1 != null && fight.bossHp1 < fight.bossHp0;
    const playerDamaged = fight.p1 && fight.p0 && fight.p1.hp < fight.p0.hp;
    ok(bossDamaged || playerDamaged, '实战发生伤害交互（玩家打怪=' + bossDamaged + ' 怪打玩家=' + playerDamaged + '）');
  }

  ok(errs.length === 0, '零页面运行错误（' + errs.length + '）' + (errs.length ? ': ' + errs[0] : ''));
  console.log('\n结果: ' + pass + ' PASS / ' + fail + ' FAIL');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
