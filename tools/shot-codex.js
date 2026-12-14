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
  const click = async sel => { await p.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); }, sel); await new Promise(r => setTimeout(r, 250)); };
  // 图鉴弹窗
  await click('[data-fn="pet"]'); await click('#rpgPetMenu [data-pm="codex"]');
  await p.screenshot({ path: 'tools/codex-modal.png' });
  // 幻兽栏（含性别）
  await click('#rpgCodex .rpg-px');
  await click('[data-fn="pet"]'); await click('#rpgPetMenu [data-pm="pet"]');
  await p.screenshot({ path: 'tools/pet-sex-sort.png' });
  console.log('saved tools/codex-modal.png tools/pet-sex-sort.png');
  await b.close();
})();
