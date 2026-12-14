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
  const click = async sel => { await p.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); }, sel); await new Promise(r => setTimeout(r, 200)); };
  const shown = async id => p.evaluate(i => { const e = document.getElementById(i); return e && !e.classList.contains('hidden'); }, id);

  console.log('=== 1. 幻兽公母显示 ===');
  await click('[data-fn="pet"]');
  await click('#rpgPetMenu [data-pm="pet"]');
  const sexInfo = await p.evaluate(() => {
    const badges = Array.from(document.querySelectorAll('#rpgPanel .rpg-sex'));
    const hint = document.querySelector('#rpgPanel .rpg-mini');
    return {
      count: badges.length,
      glyphs: badges.map(b => b.textContent.trim()),
      classes: badges.map(b => b.className),
      hasHint: (document.querySelector('#rpgPanel').textContent || '').includes('♂公 ♀母')
    };
  });
  ok(sexInfo.count >= 5, '幻兽栏每只幻兽都有性别徽标（' + sexInfo.count + '）');
  ok(sexInfo.glyphs.every(g => g === '♂' || g === '♀'), '性别徽标只包含 ♂/♀');
  ok(sexInfo.classes.some(c => c.includes(' m')) && sexInfo.classes.some(c => c.includes(' f')), '公母徽标样式区分（蓝公/粉母）');
  ok(sexInfo.hasHint, '幻兽栏有 ♂公 ♀母 图例说明');

  console.log('=== 2. 幻兽排列规则统一 ===');
  const sortCheck = await p.evaluate(() => {
    const pets = window.__rpg.getState().pets;
    const ordered = window.__rpg.getOrderedPetUids ? window.__rpg.getOrderedPetUids() : null;
    // 按 UI 顺序读取每行的名字和 uid（data-detail 在名字节点上）
    const uiUids = Array.from(document.querySelectorAll('#rpgPanel .rpg-name[data-detail]')).map(e => +e.getAttribute('data-detail'));
    const map = {}; pets.forEach(x => map[x.uid] = x);
    const expect = pets.slice().sort((a, b) => {
      if (!!a.active !== !!b.active) return a.active ? -1 : 1;
      if ((a.star || 1) !== (b.star || 1)) return (b.star || 1) - (a.star || 1);
      if ((a.level || 1) !== (b.level || 1)) return (b.level || 1) - (a.level || 1);
      return (a.uid || 0) - (b.uid || 0);
    }).map(x => x.uid);
    return { uiUids, expect };
  });
  ok(JSON.stringify(sortCheck.uiUids) === JSON.stringify(sortCheck.expect),
     '幻兽栏顺序 = 出战→星级→等级→获得（UI ' + sortCheck.uiUids.join(',') + ' / 期望 ' + sortCheck.expect.join(',') + '）');

  console.log('=== 3. 图鉴弹窗：可开可关（×/遮罩/ESC） ===');
  await click('[data-fn="pet"]');
  await click('#rpgPetMenu [data-pm="codex"]');
  ok(await shown('rpgCodex'), '图鉴弹窗打开');
  ok(await shown('rpgCodexMask'), '图鉴遮罩同步显示');
  const cells = await p.evaluate(() => document.querySelectorAll('#rpgCodex .cx-cell').length);
  ok(cells === 36, '图鉴显示 36 虫种（' + cells + '）');
  const mainVisible = await p.evaluate(() => { const e = document.getElementById('tab-collect'); return e && !e.classList.contains('hidden'); });
  ok(mainVisible, '主场景未被 switchTab 切走');
  await click('#rpgCodex .rpg-px');
  ok(!(await shown('rpgCodex')) && !(await shown('rpgCodexMask')), '点 × 关闭图鉴弹窗 + 遮罩');
  // 遮罩关闭
  await click('[data-fn="pet"]'); await click('#rpgPetMenu [data-pm="codex"]');
  await click('#rpgCodexMask');
  ok(!(await shown('rpgCodex')), '点遮罩关闭图鉴弹窗');
  // 底部关闭按钮
  await click('[data-fn="pet"]'); await click('#rpgPetMenu [data-pm="codex"]');
  await click('#rpgCodexDone');
  ok(!(await shown('rpgCodex')), '点「关闭」按钮关图鉴');
  // ESC
  await click('[data-fn="pet"]'); await click('#rpgPetMenu [data-pm="codex"]');
  await p.keyboard.press('Escape'); await new Promise(r => setTimeout(r, 200));
  ok(!(await shown('rpgCodex')), 'ESC 关闭图鉴弹窗');

  console.log('=== 4. 幻兽栏内图鉴入口也走弹窗 ===');
  await click('[data-fn="pet"]'); await click('#rpgPetMenu [data-pm="pet"]');
  await click('#rpgPanel [data-open-codex]');
  ok(await shown('rpgCodex') && await shown('rpgCodexMask'), '幻兽栏「图鉴」链接打开弹窗');
  ok(!(await shown('rpgPanel')), '打开图鉴时关闭幻兽栏（互斥）');
  await click('#rpgCodex .rpg-px');

  console.log('=== 5. 收集宝宝激活图鉴 ===');
  const before = await p.evaluate(() => ({
    codex: Object.keys(window.__codex.get()).length,
    pets: window.__rpg.getState().pets.length
  }));
  // 用已有幻兽 sid 验证：清掉图鉴记录后重新渲染应自动补回
  const activated = await p.evaluate(() => {
    const sid = window.__rpg.getState().pets[0].sid;
    const had = !!window.__codex.get()[sid];
    if (had) { delete window.__codex.get()[sid]; }
    window.__rpg.openCodex();
    const cellGot = document.querySelector('#rpgCodex .cx-cell.got');
    const hasNow = !!window.__codex.get()[sid];
    return { sid, had, hasNow, cellGot: !!cellGot };
  });
  ok(activated.hasNow, '渲染图鉴时按已拥有幻兽自动激活图鉴记录（' + activated.sid + '）');
  ok(activated.cellGot, '已收集虫种显示为点亮格子');
  await click('#rpgCodex .rpg-px');

  ok(errs.length === 0, '零页面错误（' + errs.length + '）');
  if (errs.length) console.log(errs.slice(0, 5));
  console.log('---\n通过 ' + pass + ' / 失败 ' + fail);
  await b.close();
  process.exit(fail === 0 ? 0 : 1);
})();
