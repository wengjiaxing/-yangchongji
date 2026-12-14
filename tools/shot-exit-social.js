const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 2500));
  const click = async sel => { await p.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); }, sel); await new Promise(r => setTimeout(r, 300)); };
  // 副本内退出按钮
  await p.evaluate(() => window.__rpg.enterDungeon('shui'));
  await new Promise(r => setTimeout(r, 500));
  await p.screenshot({ path: 'tools/dg-exit-btn.png' });
  // 好友弹窗
  await p.evaluate(() => window.__rpg.exitDungeon());
  await new Promise(r => setTimeout(r, 300));
  await click('[data-fn="social"]');
  await p.screenshot({ path: 'tools/social-modal.png' });
  console.log('saved tools/dg-exit-btn.png tools/social-modal.png');
  await b.close();
})();
