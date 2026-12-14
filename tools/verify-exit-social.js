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
  const disp = async id => p.evaluate(i => { const e = document.getElementById(i); return e && getComputedStyle(e).display !== 'none'; }, id);

  console.log('=== 1. 副本内常驻退出按钮 ===');
  ok(!(await disp('rpgExitDungeon')), '主城时不显示退出按钮');
  await p.evaluate(() => window.__rpg.enterDungeon('shui'));
  await new Promise(r => setTimeout(r, 350));
  ok(await disp('rpgExitDungeon'), '进副本后场景常驻退出按钮显示');
  const exitTxt = await p.evaluate(() => document.getElementById('rpgExitDungeon').textContent);
  ok(exitTxt.includes('退出副本'), '退出按钮文案含「退出副本」（' + exitTxt + '）');
  const dgScene = await p.evaluate(() => window.__rpg.getDungeonScene());
  ok(dgScene === 'shui', '当前在 shui 独立副本');
  // 直接点场景里的退出按钮（不打开副本面板）
  await click('#rpgExitDungeon');
  await new Promise(r => setTimeout(r, 350));
  const after = await p.evaluate(() => ({ d: window.__rpg.getDungeon(), s: window.__rpg.getDungeonScene() }));
  ok(after.d === null && after.s === null, '点退出按钮回到主世界');
  ok(!(await disp('rpgExitDungeon')), '回主城后退出按钮隐藏');

  console.log('=== 2. 好友改为弹窗 ===');
  await click('[data-fn="social"]');
  ok(await shown('rpgSocial'), '点好友按钮打开好友弹窗');
  ok(await shown('rpgSocialMask'), '好友遮罩同步显示');
  const mainVisible = await p.evaluate(() => { const e = document.getElementById('tab-collect'); return e && !e.classList.contains('hidden'); });
  ok(mainVisible, '主场景未被 switchTab 切走');
  const friendCount = await p.evaluate(() => document.querySelectorAll('#rpgSocial [data-give]').length);
  ok(friendCount === 3, '好友弹窗列出 3 位好友（' + friendCount + '）');
  const rankCount = await p.evaluate(() => document.querySelectorAll('#rpgSocial .rk').length);
  ok(rankCount === 6, '排行榜含我 + 5 NPC（' + rankCount + '）');
  // 关闭四路
  await click('#rpgSocial .rpg-px');
  ok(!(await shown('rpgSocial')) && !(await shown('rpgSocialMask')), '点 × 关闭好友弹窗');
  await click('[data-fn="social"]'); await click('#rpgSocialMask');
  ok(!(await shown('rpgSocial')), '点遮罩关闭好友弹窗');
  await click('[data-fn="social"]'); await click('#rpgSocialDone');
  ok(!(await shown('rpgSocial')), '点「关闭」按钮关好友弹窗');
  await click('[data-fn="social"]'); await p.keyboard.press('Escape'); await new Promise(r => setTimeout(r, 200));
  ok(!(await shown('rpgSocial')), 'ESC 关闭好友弹窗');

  console.log('=== 3. 好友索要可用 + 互斥 ===');
  await click('[data-fn="shop"]');
  await click('[data-fn="social"]');
  ok(!(await shown('rpgShop')), '打开好友弹窗时关闭商店面板（互斥）');
  const before = await p.evaluate(() => Object.keys(window.__codex.get()).length);
  await click('#rpgSocial [data-give="0"]');
  const afterCodex = await p.evaluate(() => Object.keys(window.__codex.get()).length);
  ok(afterCodex > before, '点索要后图鉴新增记录（' + before + '→' + afterCodex + '）');
  await click('#rpgSocial .rpg-px');

  ok(errs.length === 0, '零页面错误（' + errs.length + '）');
  if (errs.length) console.log(errs.slice(0, 5));
  console.log('---\n通过 ' + pass + ' / 失败 ' + fail);
  await b.close();
  process.exit(fail === 0 ? 0 : 1);
})();
