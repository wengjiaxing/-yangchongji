const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await new Promise(r=>setTimeout(r,2500));
  const click = async s => { await p.evaluate(x=>{const e=document.querySelector(x); if(e)e.click();},s); await new Promise(r=>setTimeout(r,250)); };
  await click('[data-fn="pet"]'); await click('#rpgPetMenu [data-pm="pet"]');
  await p.screenshot({ path: 'tools/sex-panel.png' });
  await click('#rpgPanel [data-detail]');
  await p.screenshot({ path: 'tools/sex-detail.png' });
  console.log('saved tools/sex-panel.png tools/sex-detail.png');
  await b.close();
})();
