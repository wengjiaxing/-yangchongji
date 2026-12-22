const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width: 1280, height: 900 });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 2600));

  const data = await p.evaluate(() => {
    const S = window.__scene3d, C = S.cityPlan, R = window.__rpg;
    const near = (a, b, tol) => Math.abs(a - b) <= (tol || 2);
    const houses = S.houses3d.map(g => ({ x: g.position.x, z: g.position.z, zone: g.userData.cityZone }));
    const npcs = R.debugCityNpcs();
    const cfg = R.config ? R.config() : {};
    const at = (px, py) => [C.px(px), C.pz(py)];
    const hasHouse = (px, py, tol) => {
      const q = at(px, py);
      return houses.some(h => near(h.x, q[0], tol) && near(h.z, q[1], tol));
    };
    const hasNpc = (id, px, py) => {
      const n = npcs.find(x => x.id === id), q = at(px, py);
      return !!n && near(n.x, q[0], 2) && near(n.z, q[1], 2);
    };
    return {
      scale: C.scale,
      wall: C.wall,
      plaza: C.plaza,
      zones: S.cityZones.map(z => ({ id: z.id, x: z.x, z: z.z, tile: z.tile || null })),
      houseCount: houses.length,
      houses,
      shopHouses: {
        weapon: hasHouse(485, 576, 2),
        cloth: hasHouse(1255, 576, 2),
        jewelry: hasHouse(1255, 846, 2),
        general: hasHouse(485, 846, 2),
        mystery: hasHouse(664, 957, 2),
        inn: hasHouse(1085, 978, 2)
      },
      sectHalls: [[780, 344], [900, 344], [1000, 344]].map(q => hasHouse(q[0], q[1], 2)),
      npcChecks: {
        general: hasNpc('general', 485, 920), weapon: hasNpc('weapon', 485, 650),
        cloth: hasNpc('cloth', 1255, 650), jewelry: hasNpc('jewelry', 1255, 920),
        sect: hasNpc('sect', 900, 472)
      },
      npcs: npcs.map(n => ({ id: n.id, x: n.x, z: n.z })),
      citySafe: cfg.CITIES ? cfg.CITIES[0] : null,
      decor: S.decor.length,
      billboardHouses: S.billboards.filter(m => m.userData.ghHouse).length
    };
  });

  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m); } };
  ok(data.scale === 0.4, '规划图统一映射比例 0.4');
  ok(data.wall.l === 164 && data.wall.r === 668 && data.wall.t === 246 && data.wall.b === 586,
    '城墙四边 = 规划图 x270~1530 / y240~1090');
  ok(Math.abs(data.plaza[0] - 416) < 1 && Math.abs(data.plaza[1] - 422) < 1, '中央广场落在规划中心');
  ok(data.zones.length === 7 && data.zones.filter(z => z.tile).length === 1, '7 个功能区，1 个石板广场 + 6 个淡色区');
  ok(data.houseCount >= 25, '3D 建筑 ' + data.houseCount + ' 栋（≥25）');
  Object.keys(data.shopHouses).forEach(k => ok(data.shopHouses[k], k + ' 按规划图点位落位'));
  ok(data.sectHalls.every(Boolean), '师门三殿按规划图院落落位');
  Object.keys(data.npcChecks).forEach(k => ok(data.npcChecks[k], k + ' NPC 站在对应店铺门前'));
  ok(data.citySafe && Math.abs(data.citySafe.x1 - 164) < 2 && Math.abs(data.citySafe.z2 - 586) < 2,
    '主城安全区覆盖整座规划城廓');
  ok(data.decor >= 150 && data.billboardHouses === 0, '草丛面片保留且建筑仍为真 3D');
  ok(errs.length === 0, '零页面错误（' + errs.length + '）' + (errs.length ? ': ' + errs[0] : ''));
  console.log('\n结果: ' + pass + ' PASS / ' + fail + ' FAIL');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
