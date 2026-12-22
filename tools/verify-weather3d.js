/* 验证 2D 顶视像素引擎的天气与昼夜：雨丝、雾、夜间遮罩由统一门面驱动 */
const puppeteer = require('puppeteer-core');
let pass = 0, fail = 0;
function ok(c, m) { if (c) { pass++; console.log('  PASS ' + m); } else { fail++; console.log('  FAIL ' + m); } }
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const p = await b.newPage(); await p.setViewport({ width: 430, height: 900 });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('yangchongji_save_v4', JSON.stringify({
      region: 'shui', coin: 999, codex: {}, timeBase: Date.now() - 90000,
      weather: 'sun', weatherEnd: Date.now() + 86400000, farm: [], slots: 2, newIds: [], unlocked: {}
    }));
  });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 1200));
  const state = () => p.evaluate(() => ({
    ...window.__game.weather(),
    nightClass: document.getElementById('scene').classList.contains('isNight')
  }));
  const setW = async w => {
    await p.evaluate(x => { S.weather = x; S.weatherEnd = Date.now() + 86400000; }, w);
    await new Promise(r => setTimeout(r, 250));
  };
  const sun = await state();
  ok(sun.kind === 'sun' && sun.rain === 0 && sun.night === 0, '晴天无雨无夜色 ' + JSON.stringify(sun));

  await setW('rain');
  const rain = await state();
  ok(rain.rain === 1, '雨天门面读数生效 ' + JSON.stringify(rain));

  await setW('fog');
  const fog = await state();
  ok(fog.fog === 1 && fog.rain === 0, '雾天读数生效且不与雨天叠加');

  await setW('sun');
  const sun2 = await state();
  ok(sun2.rain === 0 && sun2.fog === 0, '切回晴天天气复位');

  await p.evaluate(() => { S.timeBase = Date.now() - (22 * 60 / CONFIG.timeScale) * 1000; S.weather = 'night'; renderScene(); });
  await new Promise(r => setTimeout(r, 400));
  const night = await state();
  ok(night.night === 1 && night.nightClass, '夜间门面与场景 class 同步 ' + JSON.stringify(night));

  ok(errs.length === 0, '零页面错误');
  console.log('结果: ' + pass + ' PASS / ' + fail + ' FAIL');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
