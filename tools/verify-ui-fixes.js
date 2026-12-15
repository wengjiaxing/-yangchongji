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
  const click = async sel => { await p.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); }, sel); await new Promise(r => setTimeout(r, 250)); };
  const shown = async id => p.evaluate(i => { const e = document.getElementById(i); return e && !e.classList.contains('hidden'); }, id);

  console.log('=== 1. 底部功能栏 7 项，图鉴/繁殖已收起 ===');
  const bar = await p.evaluate(() => Array.from(document.querySelectorAll('#rpgFnBar [data-fn]')).map(b => b.getAttribute('data-fn')));
  console.log('按钮:', bar.join(','));
  ok(bar.length === 7 && bar.includes('pet') && bar.includes('store') && !bar.includes('codex') && !bar.includes('breed'), '功能栏 7 项（含店面），无独立图鉴/繁殖');

  console.log('=== 2. 幻兽二级菜单 幻兽/图鉴/繁殖 ===');
  await click('[data-fn="pet"]');
  ok(await shown('rpgPetMenu'), '点幻兽弹出二级菜单');
  const pmItems = await p.evaluate(() => Array.from(document.querySelectorAll('#rpgPetMenu [data-pm]')).map(b => b.getAttribute('data-pm')));
  ok(pmItems.join(',') === 'pet,codex,breed', '二级菜单含 幻兽/图鉴/繁殖');

  console.log('=== 3. 图鉴面板可开可关，不切走主场景 ===');
  await click('#rpgPetMenu [data-pm="codex"]');
  ok(await shown('rpgCodex'), '图鉴面板打开');
  ok(!(await shown('rpgPetMenu')), '二级菜单选择后自动收起');
  const codexCells = await p.evaluate(() => document.querySelectorAll('#rpgCodex .cx-cell').length);
  ok(codexCells === 36, '图鉴显示 36 虫种（' + codexCells + '）');
  const mainVisible = await p.evaluate(() => { const e = document.getElementById('tab-collect'); return e && !e.classList.contains('hidden'); });
  ok(mainVisible, '主场景 section 仍可见（未 switchTab 切走）');
  await click('#rpgCodex .rpg-px');
  ok(!(await shown('rpgCodex')), '点 × 关闭图鉴');

  console.log('=== 4. 各面板都有可点的 × 关闭按钮 ===');
  for (const [fn, panel] of [['shop','rpgShop'], ['bag','rpgBag'], ['hero','rpgHero'], ['dungeon','rpgDungeon']]) {
    await click('[data-fn="' + fn + '"]');
    // 人物面板已改为幻兽同款双窗口，关闭按钮是 .wt-x；其余侧栏仍用 .rpg-px
    const xSel = await p.evaluate(id => {
      const e = document.getElementById(id);
      if (!e) return null;
      if (e.querySelector('.wt-x')) return '#' + id + ' .wt-x';
      if (e.querySelector('.rpg-px')) return '#' + id + ' .rpg-px';
      return null;
    }, panel);
    ok(!!xSel, panel + ' 有关闭按钮');
    if (xSel) await click(xSel);
    ok(!(await shown(panel)), panel + ' 点 × 后关闭');
    if (panel === 'rpgHero') ok(!(await shown('rpgHeroMask')), '人物面板关闭时遮罩同步隐藏');
  }
  // 繁殖面板
  await click('[data-fn="pet"]');
  await click('#rpgPetMenu [data-pm="breed"]');
  ok(await shown('rpgBreed'), '繁殖面板打开');
  ok(await p.evaluate(() => !!document.querySelector('#rpgBreed .rpg-px')), '繁殖面板有关闭按钮');
  await click('#rpgBreed .rpg-px');
  ok(!(await shown('rpgBreed')), '繁殖面板点 × 关闭');

  console.log('=== 5. 独立副本地图：切层显隐 + 主题色 ===');
  const before = await p.evaluate(() => ({
    scene: window.__rpg.getDungeonScene(),
    mainVisible: window.__scene3d ? window.__scene3d.scene.children.some(c => c.type === 'Group' && c.visible && c.children.length > 10) : null
  }));
  console.log('进入前副本场景:', before.scene);
  const enter = await p.evaluate(() => {
    window.__rpg.enterDungeon('shui');
    return { cur: window.__rpg.getDungeon(), scene: window.__rpg.getDungeonScene(), cls: document.getElementById('scene').className };
  });
  ok(enter.cur === 'shui', '进入水乡副本状态正确');
  ok(enter.scene === 'shui', '场景引擎切换到独立副本地图 shui');
  ok(/in-dungeon/.test(enter.cls), '场景带 in-dungeon 标记（隐藏主世界采集点/NPC）');
  const ThemeCheck = await p.evaluate(() => {
    const s = window.__scene3d.scene;
    const bg = s.background.getHex();
    return { bg: bg.toString(16) };
  });
  console.log('副本天空色:', ThemeCheck.bg);
  // 检查独立地图 group 存在
  const dgGroups = await p.evaluate(() => {
    const s = window.__scene3d.scene;
    // dungeonWorld 是 scene 下的一个 Group，其中包含 3 个子 group
    const groups = s.children.filter(c => c.type === 'Group');
    return groups.map(g => ({ children: g.children.length, visible: g.visible }));
  });
  console.log('场景 Group:', JSON.stringify(dgGroups));

  // 面板进入副本后应全部关闭
  const anyPanel = await p.evaluate(() => ['rpgPanel','rpgShop','rpgBag','rpgHero','rpgBreed','rpgDungeon','rpgCodex'].some(id => { const e = document.getElementById(id); return e && !e.classList.contains('hidden'); }));
  ok(!anyPanel, '进副本后所有面板自动关闭');

  const exit = await p.evaluate(() => { window.__rpg.exitDungeon(); return { cur: window.__rpg.getDungeon(), scene: window.__rpg.getDungeonScene(), cls: document.getElementById('scene').className }; });
  ok(exit.cur === null && exit.scene === null, '退出副本，场景回到主世界');
  ok(!/in-dungeon/.test(exit.cls), '退出后移除 in-dungeon 标记');

  console.log('=== 6. 好友弹窗（不再 switchTab 切走主场景）===');
  await p.evaluate(() => { if (window.__rpg.closeAllPanels) window.__rpg.closeAllPanels(); });
  await click('[data-fn="social"]');
  ok(await shown('rpgSocial'), '好友按钮打开弹窗');
  const mainVisible2 = await p.evaluate(() => { const e = document.getElementById('tab-collect'); return e && !e.classList.contains('hidden'); });
  ok(mainVisible2, '好友弹窗下主场景仍可见');
  await click('#rpgSocial .rpg-px');
  ok(!(await shown('rpgSocial')), '好友弹窗可关闭');

  ok(errs.length === 0, '零页面错误（' + errs.length + '）');
  if (errs.length) console.log(errs.slice(0, 5));
  console.log('---\n通过 ' + pass + ' / 失败 ' + fail);
  await b.close();
  process.exit(fail === 0 ? 0 : 1);
})();
