const puppeteer = require('puppeteer-core');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));

  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m); } };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const click = async sel => {
    await p.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); }, sel);
    await wait(180);
  };
  const shown = async id => p.evaluate(i => {
    const e = document.getElementById(i);
    return !!e && !e.classList.contains('hidden');
  }, id);

  await p.setViewport({ width: 900, height: 720 });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await p.evaluate(() => localStorage.clear());
  await p.reload({ waitUntil: 'domcontentloaded' });
  await wait(2500);
  await p.evaluate(() => window.__rpg.debugAddPlayerExp(100000));

  console.log('=== 1. 人物面板三栏布局（左装备 / 中展示 / 右属性） ===');
  await click('#rpgHeroEntry');
  ok(await shown('rpgHero'), '人物面板可打开');
  ok(await shown('rpgHeroMask'), '人物面板带遮罩');
  const layout = await p.evaluate(() => {
    const h = document.getElementById('rpgHero');
    const rail = h.querySelector('.rpg-hero-equip');
    const stage = h.querySelector('.rpg-hero-stage');
    const info = h.querySelector('.rpg-hero-info');
    const rect = e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), w: Math.round(r.width) }; };
    return {
      topTabs: Array.from(h.querySelectorAll('.rpg-hero-tabs button')).map(b => b.textContent.trim()),
      hasRail: !!rail, hasStage: !!stage, hasInfo: !!info,
      rail: rail ? rect(rail) : null,
      stage: stage ? rect(stage) : null,
      info: info ? rect(info) : null,
      hasScore: !!h.querySelector('.rpg-hero-score'),
      hasStats: !!h.querySelector('.rpg-hero-statlist'),
      hasAlloc: !!h.querySelector('.rpg-hero-alloc'),
      hasConfirm: !!document.getElementById('rpgHeroAllocConfirm'),
      slots: rail ? rail.querySelectorAll('[data-pslot]').length : 0,
      allocButtons: h.querySelectorAll('[data-halloc]').length,
      portrait: stage ? stage.textContent.includes('乡下养虫少年') : false
    };
  });
  ok(layout.topTabs.join('/') === '个人信息/个人展示/装备背包', '顶部三页签与参考图一致（' + layout.topTabs.join('/') + '）');
  ok(layout.hasRail && layout.hasStage && layout.hasInfo, '三栏容器齐全');
  ok(layout.rail.x < layout.stage.x && layout.stage.x < layout.info.x,
    '左装备→中展示→右属性横向排列 ' + JSON.stringify({ rail: layout.rail.x, stage: layout.stage.x, info: layout.info.x }));
  ok(layout.slots === 8, '左栏竖排 8 格装备（实际 ' + layout.slots + '）');
  ok(layout.portrait, '中栏展示角色立绘与名称');
  ok(layout.hasScore && layout.hasStats && layout.hasAlloc && layout.hasConfirm, '右栏含评分/属性列表/五维加点/确定按钮');
  ok(layout.allocButtons === 10, '五维各有 +/− 按钮（实际 ' + layout.allocButtons + '）');

  console.log('=== 2. 加点草稿：预览不落存档，确定后生效 ===');
  const before = await p.evaluate(() => window.__rpg.debugPlayer().alloc.strength);
  await click('[data-halloc="strength:1"]');
  const draft = await p.evaluate(() => ({
    stored: window.__rpg.debugPlayer().alloc.strength,
    preview: document.getElementById('rpgHero').textContent.includes('+3→'),
    confirmEnabled: !document.getElementById('rpgHeroAllocConfirm').disabled
  }));
  ok(draft.stored === before, '+ 只改草稿，不写存档（' + before + '→' + draft.stored + '）');
  ok(draft.preview, '属性列表显示 +3→终值 加点预览');
  ok(draft.confirmEnabled, '草稿有变更时「确定加点」可点');
  await click('#rpgHeroAllocConfirm');
  const after = await p.evaluate(() => ({
    stored: window.__rpg.debugPlayer().alloc.strength,
    confirmDisabled: document.getElementById('rpgHeroAllocConfirm').disabled
  }));
  ok(after.stored === before + 1, '确定加点后正式生效（' + before + '→' + after.stored + '）');
  ok(after.confirmDisabled, '确认后按钮回到禁用态');

  console.log('=== 3. 装备背包页签与关闭丢弃草稿 ===');
  await click('[data-hsub="equip"]');
  const bag = await p.evaluate(() => {
    const h = document.getElementById('rpgHero');
    return { box: !!h.querySelector('.rpg-hero-bagbox'), text: h.textContent.includes('玩家装备背包'), slots: h.querySelectorAll('[data-pslot]').length };
  });
  ok(bag.box && bag.text && bag.slots === 8, '装备背包页签显示背包且左栏8格仍在');
  await click('[data-hsub="info"]');
  const magicBefore = await p.evaluate(() => window.__rpg.debugPlayer().alloc.magic);
  await click('[data-halloc="magic:1"]');
  await click('#rpgHeroX');
  ok(!(await shown('rpgHero')) && !(await shown('rpgHeroMask')), '× 同时关闭面板与遮罩');
  await click('#rpgHeroEntry');
  const magicAfter = await p.evaluate(() => window.__rpg.debugPlayer().alloc.magic);
  ok(magicAfter === magicBefore, '未确认草稿关闭后丢弃（' + magicBefore + '→' + magicAfter + '）');
  const reopened = await p.evaluate(() => document.getElementById('rpgHeroAllocConfirm').disabled);
  ok(reopened, '重开面板没有待确认加点');
  await wait(1800);   // 等 toast 消失，避免遮住面板
  await p.screenshot({ path: '.shots/hero-panel.png', fullPage: false });

  console.log('=== 4. 窄屏仍可见三栏与8格 ===');
  await p.setViewport({ width: 420, height: 900 });
  await wait(400);
  const mobile = await p.evaluate(() => {
    const h = document.getElementById('rpgHero');
    const r = h.getBoundingClientRect();
    const rail = h.querySelector('.rpg-hero-equip');
    const rr = rail.getBoundingClientRect();
    const stage = h.querySelector('.rpg-hero-stage').getBoundingClientRect();
    return {
      w: Math.round(r.width), h: Math.round(r.height),
      slots: h.querySelectorAll('[data-pslot]').length,
      stacked: rr.bottom <= stage.top + 2
    };
  });
  ok(mobile.w > 300 && mobile.h > 200 && mobile.slots === 8,
    '420px 宽下面板尺寸正常 ' + JSON.stringify(mobile));
  ok(mobile.stacked, '窄屏下装备栏在角色展示上方纵向堆叠');
  await p.screenshot({ path: '.shots/hero-panel-mobile.png', fullPage: false });

  ok(errs.length === 0, '零页面运行错误（' + errs.length + '）' + (errs.length ? ': ' + errs[0] : ''));
  console.log('\n结果: ' + pass + ' PASS / ' + fail + ' FAIL');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
