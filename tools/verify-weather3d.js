/* 验证：天气做进 3D 场景
   1) 雨天：3D 雨粒子可见、有透明度，DOM 雨层被隐藏
   2) 雾天：fog 距离被拉近、雾色偏灰、DOM 雾层隐藏
   3) 夜间：3D 星空可见；晴天：雨/星都隐藏
   4) 天气切换平滑（几帧内过渡，不突变），运行时 0 错误 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE = 'file:///' + path.resolve('index.html').replace(/\\/g, '/');

(async () => {
  const b = await puppeteer.launch({ executablePath: EDGE, headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files'],
    defaultViewport: { width: 430, height: 900 } });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('yangchongji_save_v4', JSON.stringify({
      region: 'shui', coin: 999, codex: {}, timeBase: Date.now() - 90000, // 白天 ~12点
      weather: 'sun', weatherEnd: Date.now() + 86400000,
      farm: [], slots: 2, newIds: [], unlocked: {}
    }));
  });
  await p.goto(FILE, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 900));

  let pass = true;
  const state = () => p.evaluate(() => {
    const sc = window.__scene3d.scene, cam3 = window.__scene3d.camera;
    const rain = sc.children.find(o => o.type === 'Points' && o.material.size === 11);
    const star = cam3.children.find(o => o.type === 'Points') || sc.children.find(o => o.type === 'Points' && o.material.size < 11);
    return {
      weather: S.weather, night: scene.classList.contains('isNight'),
      rainVis: !!rain && rain.visible, rainOpacity: rain ? +rain.material.opacity.toFixed(2) : -1,
      starVis: !!star && star.visible, starOpacity: star ? +star.material.opacity.toFixed(2) : -1,
      fogNear: Math.round(sc.fog.near), fogFar: Math.round(sc.fog.far),
      fogColor: '#' + sc.fog.color.getHexString(),
      domRainHidden: document.getElementById('rainFx').classList.contains('hidden'),
      domFogHidden: document.getElementById('fogFx').classList.contains('hidden'),
      domStarsNone: document.getElementById('stars').style.display === 'none'
    };
  });
  const setWeather = async w => {
    await p.evaluate(x => { S.weather = x; S.weatherEnd = Date.now() + 86400000; }, w);
    await new Promise(r => setTimeout(r, 1100)); // 等平滑过渡完成
  };

  console.log('SUN  ', JSON.stringify(await state()));
  await setWeather('rain');
  const rain = await state();
  console.log('RAIN ', JSON.stringify(rain));
  const rainOk = rain.rainVis && rain.rainOpacity > .5 && rain.domRainHidden;
  if (!rainOk) pass = false;

  await setWeather('fog');
  const fog = await state();
  console.log('FOG  ', JSON.stringify(fog));
  // 雾天 fogNear 应明显小于晴天(~399)
  const fogOk = fog.fogNear < 250 && fog.domFogHidden;
  if (!fogOk) pass = false;

  await setWeather('sun');
  const sun = await state();
  console.log('SUN2 ', JSON.stringify(sun));
  const sunOk = !sun.rainVis && !sun.starVis && sun.rainOpacity < .05;
  if (!sunOk) pass = false;

  // 夜间星空：把时间推到晚上（weather=night）
  await p.evaluate(() => { S.timeBase = Date.now() - (22 * 60 / CONFIG.timeScale) * 1000; S.weather = 'night'; S.weatherEnd = Date.now() + 86400000; });
  await new Promise(r => setTimeout(r, 1300));
  const night = await state();
  console.log('NIGHT', JSON.stringify(night));
  const nightOk = night.night && night.starVis && night.starOpacity > .3;
  if (!nightOk) pass = false;

  // 平滑过渡：从 night 切到 sun，中途采样opacity应在 0~1 之间（非瞬间跳变）
  await p.evaluate(() => { S.timeBase = Date.now() - (12 * 60 / CONFIG.timeScale) * 1000; S.weather = 'sun'; });
  await new Promise(r => setTimeout(r, 150));
  const mid = await state();
  console.log('MID  ', JSON.stringify(mid));
  const smoothOk = mid.starOpacity > .05 && mid.starOpacity < .85;
  if (!smoothOk) pass = false;

  console.log('\nchecks:', { rainOk, fogOk, sunOk, nightOk, smoothOk });
  console.log('ERRORS', errs.length, errs.join('|'));
  console.log(pass && !errs.length ? '=== ALL PASS ===' : '=== SOME FAILED ===');
  await b.close();
  if (!pass || errs.length) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
