const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844 });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 2500));
  await p.evaluate(() => window.__rpg.enterDungeon('tian'));
  await new Promise(r => setTimeout(r, 400));
  // 跳到BOSS波
  await p.evaluate(() => window.__rpg.debugGotoWave(2));
  await new Promise(r => setTimeout(r, 500));
  await p.screenshot({ path: 'tools/wave-boss.png' });
  const info = await p.evaluate(() => ({ wave: window.__rpg.debugWave(), bosses: window.__rpg.debugBosses() }));
  console.log(JSON.stringify(info, null, 2));
  await b.close();
})();
