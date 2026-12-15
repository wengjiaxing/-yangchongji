const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.setViewport({ width: 420, height: 900, deviceScaleFactor: 2 });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await p.evaluate(() => localStorage.clear());
  await p.reload({ waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 2500));
  const click = async sel => { await p.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); }, sel); await new Promise(r => setTimeout(r, 200)); };

  // 人物面板 - 属性
  await click('[data-fn="hero"]');
  await p.screenshot({ path: '.shots/player-hero-attr.png' });
  // 人物面板 - 装备
  await click('[data-hsub="equip"]');
  await p.screenshot({ path: '.shots/player-hero-equip.png' });
  // 店面
  await click('[data-fn="store"]');
  await p.screenshot({ path: '.shots/player-store.png' });
  console.log('screenshots saved');
  await b.close();
})();
