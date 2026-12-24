const puppeteer = require('puppeteer-core');
const fs = require('fs');
const artSrc = fs.readFileSync('assets/pixel2d-art.js', 'utf8');
let pass = 0, fail = 0;
function ok(c, m) { if (c) { pass++; console.log('  PASS ' + m); } else { fail++; console.log('  FAIL ' + m); } }
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width: 1280, height: 900 });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 2200));
  const d = await p.evaluate(() => {
    const A = window.PIXEL2D, P = A.P, T = A.tiles;
    const main = k => {
      const c = T[k]; if (!c) return null;
      const q = c.getContext('2d').getImageData(0, 0, 1, 1).data;
      return '#' + [q[0], q[1], q[2]].map(v => v.toString(16).padStart(2, '0')).join('');
    };
    return { names: Object.keys(T), sizes: Object.keys(T).map(k => [T[k].width, T[k].height]),
             colorCount: Object.keys(P).length, grass: main('grass'), stone: main('stone'), water: main('water'),
             tilePx: window.SCALE.tile.px,
             pixelated: document.getElementById('mapCanvas').style.imageRendering === 'pixelated' };
  });
  console.log('=== 2D 顶视像素 tile 契约 ===');
  ok(d.names.length >= 6 && ['grass', 'stone', 'plaza', 'dirt', 'farm', 'water'].every(k => d.names.includes(k)),
     '6 种基础 tile 齐备: ' + d.names.join(','));
  ok(d.sizes.every(s => s[0] === d.tilePx && s[1] === d.tilePx), '全部 tile 为 ' + d.tilePx + '×' + d.tilePx + ' 硬边像素');
  ok(d.colorCount <= 44, '统一色板 24 基础 + 秋叶/秋草/温润水色扩展，封顶 44（当前 ' + d.colorCount + '）');
  ok(d.grass.toLowerCase() === '#e8a81c', '草地主色为秋日金黄 ' + d.grass);
  ok(d.stone.toLowerCase() === '#d8c9a6', '道路为暖石板 ' + d.stone);
  ok(d.water.toLowerCase() === '#3a8fb2', '水面为温润青蓝 ' + d.water);
  ok(d.pixelated, '画布启用像素化缩放（image-rendering: pixelated）');
  ok(!artSrc.includes('THREE.'), '美术库零 Three.js 依赖');
  ok(errs.length === 0, '零页面错误');
  console.log('结果: ' + pass + ' PASS / ' + fail + ' FAIL');
  await p.screenshot({ path: '.shots/pixel-tiles.png' });
  await b.close();
  process.exit(fail ? 1 : 0);
})();
