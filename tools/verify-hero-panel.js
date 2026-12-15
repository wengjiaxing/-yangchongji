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

  console.log('=== 1. 人物面板沿用幻兽双窗口布局 ===');
  await click('#rpgHeroEntry');
  ok(await shown('rpgHero'), '人物面板可打开');
  ok(await shown('rpgHeroMask'), '人物面板带遮罩（与幻兽面板一致）');
  const layout = await p.evaluate(() => {
    const h = document.getElementById('rpgHero');
    const left = h.querySelector('.rpg-win.left'), right = h.querySelector('.rpg-win.right');
    return {
      leftTitle: left && left.querySelector('.rpg-wintitle').textContent.trim(),
      rightTitle: right && right.querySelector('.rpg-wintitle').textContent.trim(),
      hasCols: !!h.querySelector('.rpg-cols'),
      hasPot: h.textContent.includes('潜能'),
      hasConfirm: !!document.getElementById('rpgHeroAllocConfirm'),
      slots: h.querySelectorAll('[data-pslot]').length,
      rightSlots: right ? right.querySelectorAll('[data-pslot]').length : 0,
      allocButtons: h.querySelectorAll('[data-halloc]').length
    };
  });
  ok(layout.leftTitle.includes('人物属性'), '左窗口标题为人物属性（' + layout.leftTitle + '）');
  ok(layout.rightTitle.includes('人物装备'), '右窗口标题为人物装备（' + layout.rightTitle + '）');
  ok(layout.hasCols && layout.hasPot && layout.hasConfirm, '左窗含数值/五维/潜能/确定加点，对齐幻兽面板');
  ok(layout.allocButtons === 10, '五维各有 +/− 按钮（实际 ' + layout.allocButtons + '）');
  ok(layout.slots === 8 && layout.rightSlots === 8, '右窗常驻 8 格人物装备（实际 ' + layout.slots + '/' + layout.rightSlots + '）');

  console.log('=== 2. 加点草稿：预览不落存档，确定后生效 ===');
  const before = await p.evaluate(() => window.__rpg.debugPlayer().alloc.strength);
  await click('[data-halloc="strength:1"]');
  const draft = await p.evaluate(() => ({
    stored: window.__rpg.debugPlayer().alloc.strength,
    preview: document.getElementById('rpgHero').textContent.includes('+3→'),
    confirmEnabled: !document.getElementById('rpgHeroAllocConfirm').disabled
  }));
  ok(draft.stored === before, '+ 只改草稿，不写存档（' + before + '→' + draft.stored + '）');
  ok(draft.preview, '面板显示 +3→终值 加点预览');
  ok(draft.confirmEnabled, '草稿有变更时「确定加点」可点');
  await click('#rpgHeroAllocConfirm');
  const after = await p.evaluate(() => ({
    stored: window.__rpg.debugPlayer().alloc.strength,
    confirmDisabled: document.getElementById('rpgHeroAllocConfirm').disabled
  }));
  ok(after.stored === before + 1, '确定加点后正式生效（' + before + '→' + after.stored + '）');
  ok(after.confirmDisabled, '确认后按钮回到「已生效」禁用态');

  console.log('=== 3. 关闭丢弃未确认草稿，遮罩与面板同步 ===');
  const magicBefore = await p.evaluate(() => window.__rpg.debugPlayer().alloc.magic);
  await click('[data-halloc="magic:1"]');
  await click('#rpgHeroX');
  ok(!(await shown('rpgHero')) && !(await shown('rpgHeroMask')), '× 同时关闭面板与遮罩');
  await click('#rpgHeroEntry');
  const magicAfter = await p.evaluate(() => window.__rpg.debugPlayer().alloc.magic);
  ok(magicAfter === magicBefore, '未确认草稿关闭后丢弃（' + magicBefore + '→' + magicAfter + '）');
  const reopened = await p.evaluate(() => document.getElementById('rpgHeroAllocConfirm').disabled);
  ok(reopened, '重开面板没有待确认加点');
  await wait(1800);   // 等 toast 消失，避免遮住装备格
  await p.screenshot({ path: '.shots/hero-panel.png', fullPage: false });

  console.log('=== 4. 窄屏仍可见双窗口与8格 ===');
  await p.setViewport({ width: 420, height: 900 });
  await wait(400);
  const mobile = await p.evaluate(() => {
    const h = document.getElementById('rpgHero');
    const r = h.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), slots: h.querySelectorAll('[data-pslot]').length };
  });
  ok(mobile.w > 300 && mobile.h > 200 && mobile.slots === 8,
    '420px 宽下面板尺寸正常 ' + JSON.stringify(mobile));
  await p.screenshot({ path: '.shots/hero-panel-mobile.png', fullPage: false });

  ok(errs.length === 0, '零页面运行错误（' + errs.length + '）' + (errs.length ? ': ' + errs[0] : ''));
  console.log('\n结果: ' + pass + ' PASS / ' + fail + ' FAIL');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
