const puppeteer = require('puppeteer-core');
let pass = 0, fail = 0;
function ok(c, m) { if (c) { pass++; console.log('  ✅ ' + m); } else { fail++; console.log('  ❌ ' + m); } }
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 2500));
  const click = async s => { await p.evaluate(x => { const e = document.querySelector(x); if (e) e.click(); }, s); await new Promise(r => setTimeout(r, 220)); };

  console.log('=== 1. 幻兽栏每只幻兽头像展示图带性别符号 ===');
  await click('[data-fn="pet"]'); await click('#rpgPetMenu [data-pm="pet"]');
  const panel = await p.evaluate(() => {
    const pets = Array.from(document.querySelectorAll('#rpgPanel .rpg-pet'));
    return pets.map(el => {
      const av = el.querySelector('.rpg-pet-avatar');
      const pin = el.querySelector('.rpg-pet-avatar .rpg-sex-pin');
      return {
        hasAvatar: !!av,
        avatarText: av ? av.textContent.trim() : '',
        sym: pin ? pin.textContent.trim() : '',
        cls: pin ? (pin.classList.contains('m') ? 'm' : pin.classList.contains('f') ? 'f' : '') : '',
        name: (el.querySelector('.rpg-name') || {}).textContent || ''
      };
    });
  });
  ok(panel.length > 0, '幻兽栏有幻兽条目 (' + panel.length + '只)');
  ok(panel.every(x => x.hasAvatar), '每只都有头像展示图');
  ok(panel.every(x => x.sym === '♂' || x.sym === '♀'), '每只头像上都有 ♂/♀ 符号');
  ok(panel.every(x => (x.sym === '♂' && x.cls === 'm') || (x.sym === '♀' && x.cls === 'f')), '符号与配色一致(♂蓝/♀粉)');
  console.log('     样例: ' + panel.slice(0, 3).map(x => x.name + x.sym).join(' '));

  console.log('=== 2. 属性面板大展示图带性别符号 ===');
  await click('#rpgPanel [data-detail]');
  const detail = await p.evaluate(() => {
    const pv = document.querySelector('#rpgDetail .rpg-petview');
    const sx = pv ? pv.querySelector('.pv-sex') : null;
    return {
      hasDetail: !!(document.querySelector('#rpgDetail') && !document.querySelector('#rpgDetail').classList.contains('hidden')),
      hasPortrait: !!(pv && pv.querySelector('.pv-portrait')),
      sym: sx ? sx.textContent.trim() : '',
      cls: sx ? (sx.classList.contains('m') ? 'm' : sx.classList.contains('f') ? 'f' : '') : ''
    };
  });
  ok(detail.hasDetail, '属性面板已打开');
  ok(detail.hasPortrait, '展示图(portrait)存在');
  ok(detail.sym === '♂' || detail.sym === '♀', '展示图上有 ♂/♀ 符号 (' + detail.sym + ')');
  ok(detail.cls === 'm' || detail.cls === 'f', '展示图性别符号带公母配色(' + detail.cls + ')');

  console.log('=== 3. 切换幻兽后展示图性别符号跟着变 ===');
  const before = await p.evaluate(() => { const s = document.querySelector('#rpgDetail .pv-sex'); return s ? s.textContent.trim() : ''; });
  await click('#rpgDetail .pl-item[data-pet]:nth-child(2)');
  const after = await p.evaluate(() => { const s = document.querySelector('#rpgDetail .pv-sex'); return s ? s.textContent.trim() : ''; });
  ok(before === '♂' || before === '♀', '切换前符号有效(' + before + ')');
  ok(after === '♂' || after === '♀', '切换后符号仍有效(' + after + ')');

  console.log('=== 4. 无页面错误 ===');
  ok(errs.length === 0, '无页面错误' + (errs.length ? ': ' + errs.join(' | ') : ''));

  console.log('\n结果: ' + pass + ' 通过 / ' + fail + ' 失败');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
