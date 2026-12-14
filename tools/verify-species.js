const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 3500));
  const info = await p.evaluate(() => {
    const cfg = window.CONFIG && window.CONFIG.species;
    const api = window.__rpg;
    // 从幻兽面板间接读 SPECIES：debugBosses 会列候选虫种
    let speciesCount = null, ids = [];
    if (api && typeof api.debugInfo === 'function') {
      const d = api.debugInfo();
      speciesCount = d.speciesCount; ids = d.speciesIds || [];
    }
    return {
      configBridged: !!cfg, configCount: cfg ? cfg.length : 0,
      speciesCount, idsSample: ids.slice(0, 5), errors: []
    };
  });
  console.log(JSON.stringify(info, null, 2));
  console.log('pageerrors:', errs.length, errs.slice(0, 3));
  await b.close();
  const ok = info.configBridged && info.configCount === 36 && errs.length === 0;
  console.log(ok ? 'PASS: 36虫种桥接生效、零页面错误' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
