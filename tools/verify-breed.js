const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width: 390, height: 844 });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 3000));
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('✅ ' + m); } else { fail++; console.log('❌ ' + m); } };

  // 清存档重来
  await p.evaluate(() => { localStorage.removeItem('yangchongji_rpg_v2'); });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 3000));

  const r = await p.evaluate(() => {
    const api = window.__rpg;
    if (!api || !api.debugBreedPair) return { error: 'no rpg api' };
    const before = api.getState().pets.length;
    const pair = api.debugBreedPair('cai_shui', 3);
    api.debugBreed(pair.male, pair.female);
    const eggs = api.getEggs();
    const afterBreed = api.getState().pets.length;
    api.debugHatchNow();
    const eggsReady = api.getEggs();
    // 逐枚孵化
    eggsReady.forEach(e => {
      // 用面板孵化按钮走真实路径
    });
    return { before, afterBreed, eggCount: eggs.length, eggSample: eggs[0], pair };
  });
  console.log('中间:', JSON.stringify(r));
  ok(!r.error, 'rpg 调试接口就绪');
  ok(r.eggCount >= 1 && r.eggCount <= 3, '交配产蛋 1~3 枚（实际 ' + r.eggCount + '）');
  ok(r.eggSample && r.eggSample.sid === 'cai_shui' && r.eggSample.star === 3, '蛋继承父母虫种与星级');

  // 通过面板点击孵化（走真实 UI 路径）
  const hatchResult = await p.evaluate(() => {
    const api = window.__rpg;
    // 打开繁殖面板（繁殖已收进幻兽二级菜单）
    document.querySelector('[data-fn="pet"]').click();
    document.querySelector('#rpgPetMenu [data-pm="breed"]').click();
    const eggs = api.getEggs();
    const before = api.getState().pets.length;
    // 点第一个可孵化的按钮
    const btn = document.querySelector('#rpgBreed [data-hatch]:not([disabled])');
    if (btn) btn.click();
    return { before, after: api.getState().pets.length, eggsLeft: api.getEggs().length, clicked: !!btn };
  });
  console.log('孵化:', JSON.stringify(hatchResult));
  ok(hatchResult.clicked, '面板有可点击的孵化按钮');
  ok(hatchResult.after === hatchResult.before + 1, '孵化后幻兽 +1');
  ok(hatchResult.eggsLeft < r.eggCount, '孵化后蛋减少');

  // 验证性别：捕捉/新幻兽都有 M/F
  const sexes = await p.evaluate(() => window.__rpg.getState().pets.map(x => x.sex));
  ok(sexes.every(s => s === 'M' || s === 'F'), '所有幻兽都有公母性别');

  console.log('pageerrors:', errs.length, errs.slice(0, 2));
  ok(errs.length === 0, '零页面错误');
  console.log(`---\n通过 ${pass} / 失败 ${fail}`);
  await b.close();
  process.exit(fail === 0 ? 0 : 1);
})();
