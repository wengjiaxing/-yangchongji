// 地图美术构成升级契约：分区地面 / 秋色树 / 路缘与河岸 / 养虫主题道具 / 温润水色
const puppeteer = require('puppeteer-core');
let pass = 0, fail = 0;
function ok(c, m) { if (c) { pass++; console.log('  PASS ' + m); } else { fail++; console.log('  FAIL ' + m); } }
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu']
  });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width: 1280, height: 900 });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__scene3d && window.PIXEL2D, { timeout: 20000 });
  await new Promise(r => setTimeout(r, 2200));
  const d = await p.evaluate(() => {
    const A = window.PIXEL2D, S = window.__scene3d;
    const all = S.decor.concat(S.billboards, S.houses3d);
    const nature = {}, theme = {};
    all.forEach(e => {
      if (e.userData.natureKey) nature[e.userData.natureKey] = (nature[e.userData.natureKey] || 0) + 1;
      if (e.userData.themeKey) theme[e.userData.themeKey] = (theme[e.userData.themeKey] || 0) + 1;
    });
    const ep = document.querySelector('.edgePin');
    return {
      tiles: Object.keys(A.tiles), nature, theme,
      water: A.P.water, colors: Object.keys(A.P).length,
      autumn: [A.P.autumnGold, A.P.autumnOrange, A.P.autumnRed, A.P.autumnRust, A.P.autumnHi],
      tuftWarm: A.P.tuftDark !== A.P.grassDark && A.P.tuftLight !== A.P.grassLight,
      edgeBg: ep ? getComputedStyle(ep).backgroundColor : '',
      statics: all.length
    };
  });
  console.log('=== 地图美术构成升级契约 ===');
  ok(['grass', 'grassGold', 'grassDry', 'grassMoss', 'dirtPath'].every(k => d.tiles.includes(k)),
     '大尺度分区地面变体齐备: ' + d.tiles.join(','));
  ok(d.autumn.every(Boolean) && d.autumn.length === 5, '秋叶色板 5 色齐备');
  ok(d.tuftWarm, '草簇改用秋草暖色，不再与金黄底互补打架');
  ok(d.water.toLowerCase() === '#3a8fb2', '河水降饱和为温润青蓝 ' + d.water);
  ok(d.colors <= 44, '色板总量受控（当前 ' + d.colors + '，封顶 44）');
  ok(['treeGold', 'treeOrange', 'treeRed'].every(k => (d.nature[k] || 0) > 0),
     '秋色树三类均已入园: ' + ['treeGold', 'treeOrange', 'treeRed'].map(k => k + '=' + d.nature[k]).join(' '));
  ok(Object.keys(d.theme).length >= 6 && Object.values(d.theme).reduce((a, b) => a + b, 0) >= 12,
     '养虫主题道具 ≥6 类 / ≥12 件: ' + JSON.stringify(d.theme));
  ok(d.edgeBg.includes('244, 239, 227'), '边缘距离标签改为暖纸墨边像素风 ' + d.edgeBg);
  ok(errs.length === 0, '零页面错误');
  console.log('结果: ' + pass + ' PASS / ' + fail + ' FAIL');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
