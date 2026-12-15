const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await p.evaluate(() => localStorage.clear());
  await p.reload({ waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 3000));
  const near = async id => p.evaluate(async nid => {
    const n = window.__rpg.debugCityNpcs().find(x => x.id === nid);
    window.__scene3d.setPlayerPos(n.x, n.z - 24);
    await new Promise(r => setTimeout(r, 450));
    return !!n;
  }, id);
  const click = async sel => { await p.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); }, sel); await new Promise(r => setTimeout(r, 250)); };

  await near('sect');
  await p.screenshot({ path: '.shots/city-sect-npc.png' });
  await click('#rpgStoreNpcBtn');
  await click('#rpgSect [data-sjoin="qingyun"]');
  await p.screenshot({ path: '.shots/sect-tasks.png' });
  await click('#rpgSect .rpg-px');

  await near('weapon');
  await click('#rpgStoreNpcBtn');
  await p.screenshot({ path: '.shots/weapon-store.png' });

  console.log('screenshots: city-sect-npc / sect-tasks / weapon-store');
  await b.close();
})();
