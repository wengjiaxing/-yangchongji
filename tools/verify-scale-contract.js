const puppeteer = require('puppeteer-core');
const fs = require('fs');
const src = fs.readFileSync('assets/SCALE.js', 'utf8');
const sceneSrc = fs.readFileSync('scene3d.js', 'utf8');
const rpgSrc = fs.readFileSync('rpg.js', 'utf8');

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  PASS ' + msg); }
  else { fail++; console.log('  FAIL ' + msg); }
}
function near(a, b, tol) { return Math.abs(a - b) <= (tol == null ? 0.05 : tol); }

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width: 1280, height: 900 });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__scene3d && window.__scene3d.scaleContract &&
    window.__rpg && window.__rpg.debugNpcScale, { timeout: 20000 });
  await new Promise(r => setTimeout(r, 2600));

  const data = await p.evaluate(() => ({
    c: window.__scene3d.scaleContract(),
    npcs: window.__rpg.debugNpcScale(),
    hasBillboard: !!window.SCALE.billboard
  }));
  const c = data.c, W = c.world, V = c.variance, k = 1 / c.spriteCos;

  console.log('=== 1. 唯一真源定义 ===');
  ok(!data.hasBillboard && !src.includes('S.billboard'), 'SCALE.js 已删除第二套 billboard 尺寸标准');
  ok(!sceneSrc.includes('BB.') && !sceneSrc.includes('treeMul'), 'scene3d.js 无 billboard 兜底与补偿倍率');
  ok(c.unit === 16 && c.tilePx === 16 && c.tileWorld === 32, 'UNIT=16 / tile 16px=32 世界单位');
  ok(c.pitchDeg === 38 && c.fov === 42 && near(c.spriteCos, Math.cos(38 * Math.PI / 180), 1e-6), '俯角 38° / fov 42° / 换算系数同源');
  ok(W.human === 16 && W.house === 40 && W.hall === 44 && W.church === 64, '人 16 / 民居 40 / 师门殿 44 / 地标 64');
  ok(W.tree === 44 && W.bamboo === 48 && W.fern === 9.6 && W.rock === 8 && W.bug === 6.08, '树 44 / 竹 48 / 蕨 9.6 / 石 8 / 虫 6.08');

  console.log('=== 2. 主角与面片投影等价 ===');
  ok(c.hero.worldH === W.human && near(c.hero.planeH, W.human * k), '主角世界高 16，平面长度 = 16/cos38°');
  const bbBad = c.billboards.filter(x => x.worldH == null || !near(x.planeH, x.worldH * k));
  ok(bbBad.length === 0, '全部 ' + c.billboards.length + ' 个面片满足 planeH = worldH/cos38°（失配 ' + bbBad.length + '）');
  const bugBad = c.bugs.filter(x => x.worldH !== W.bug || !near(x.planeH, W.bug * k));
  ok(c.bugs.length === 14 && bugBad.length === 0, '14 只飞虫全部按 SCALE.world.bug 换算');

  console.log('=== 3. 面片世界高度落在标准区间 ===');
  const ranges = {
    osmanthus: [W.tree, W.tree * (1 + 3 * V.treeStep)],
    bamboo: [W.bamboo, W.bamboo * (1 + V.bambooRand)],
    ferns: [W.fern, W.fern * (1 + V.fernRand)],
    rocks: [W.rock, W.rock * (1 + 2 * V.rockStep)],
    grassTuft: [W.grassTuft, W.grassTuft * (1 + V.grassTuftRand)],
    flower: [W.flower, W.flower * (1 + V.flowerRand)],
    bush: [W.bush, W.bush * (1 + V.bushRand)]
  };
  Object.keys(ranges).forEach(key => {
    const list = c.billboards.filter(x => x.key === key);
    const lo = ranges[key][0], hi = ranges[key][1];
    const bad = list.filter(x => x.worldH < lo - 0.02 || x.worldH > hi + 0.02);
    ok(list.length > 0 && bad.length === 0, key + ' 共 ' + list.length + ' 个，高度 ∈ [' + lo.toFixed(2) + ', ' + hi.toFixed(2) + ']');
  });

  console.log('=== 4. 真 3D 建筑高度 ===');
  const houseAllowed = [0, 1, 2].map(i => W.house * (1 + i * V.houseStep)).concat([W.hall, W.church]);
  const badHouses = c.houses.filter(h => !houseAllowed.some(v => near(h.h, v)));
  ok(c.houses.length >= 39 && badHouses.length === 0, c.houses.length + ' 栋 3D 建筑全部落在标准高度（异常 ' + badHouses.length + '）');

  console.log('=== 5. 店面 NPC 尺寸 ===');
  ok(data.npcs.length === 5, '5 位 NPC');
  const badNpc = data.npcs.filter(n => !near(n.humanH, W.human) || !near(n.signSize, c.npc.signSize * W.human) ||
    !near(n.ringOuterR, c.npc.ringRadius * W.human));
  ok(badNpc.length === 0, 'NPC 身高 16 / 招牌 16 / 光环半径 24 全部同源（异常 ' + badNpc.length + '）');

  console.log('=== 6. 页面与截图 ===');
  ok(errs.length === 0, '零页面错误' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await p.screenshot({ path: '.shots/scale-contract.png' });
  console.log('截图 .shots/scale-contract.png');
  console.log('结果: ' + pass + ' PASS / ' + fail + ' FAIL');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
