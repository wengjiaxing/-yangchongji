const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--use-gl=swiftshader']
  });
  const p = await b.newPage();
  await p.setViewport({ width: 430, height: 860, deviceScaleFactor: 1 });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 4000));
  const out = 'C:/Users/Administrator/WorkBuddy/2026-12-07-18-30-02/tools';
  // 主世界
  await p.screenshot({ path: out + '/dg-main.png' });
  console.log('shot main');
  // 水乡副本（无面板遮挡）
  await p.evaluate(() => window.__rpg.enterDungeon('shui'));
  await new Promise(r => setTimeout(r, 1800));
  await p.screenshot({ path: out + '/dg-shui.png' });
  console.log('shot shui');
  // 山林
  await p.evaluate(() => { window.__rpg.exitDungeon(); window.__rpg.enterDungeon('shan'); });
  await new Promise(r => setTimeout(r, 1500));
  await p.screenshot({ path: out + '/dg-shan.png' });
  console.log('shot shan');
  // 田野
  await p.evaluate(() => { window.__rpg.exitDungeon(); window.__rpg.enterDungeon('tian'); });
  await new Promise(r => setTimeout(r, 1500));
  await p.screenshot({ path: out + '/dg-tian.png' });
  console.log('shot tian');
  await b.close();
})();
