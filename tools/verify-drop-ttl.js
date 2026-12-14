const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 3000));
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('✅ ' + m); } else { fail++; console.log('❌ ' + m); } };

  const r = await p.evaluate(() => {
    const api = window.__rpg;
    api.spawnBoss(); api.spawnBoss();
    api.killAll();
    const drops = api.debugDropTTL ? api.debugDropTTL() : [];
    return { count: drops.length, hasExpire: drops.every(d => typeof d.expireAt === 'number'), sample: drops[0] };
  });
  console.log('掉落:', JSON.stringify(r));
  ok(r.count > 0, 'BOSS 击杀产生待捕捉幻兽（' + r.count + '）');
  ok(r.hasExpire, '每个掉落都有 expireAt 时间戳');
  ok(r.sample && (r.sample.expireAt - Date.now()) > 4 * 60000, 'TTL 约 5 分钟');

  // 强制过期，等一帧看是否清空
  await p.evaluate(() => window.__rpg.debugExpireDrops());
  await new Promise(r2 => setTimeout(r2, 600));
  const after = await p.evaluate(() => window.__rpg.debugDropTTL().length);
  ok(after === 0, '过期后幻兽自动消失（剩余 ' + after + '）');

  ok(errs.length === 0, '零页面错误（' + errs.length + '）');
  console.log(`---\n通过 ${pass} / 失败 ${fail}`);
  await b.close();
  process.exit(fail === 0 ? 0 : 1);
})();
