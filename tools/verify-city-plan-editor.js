// 验证主城规划编辑器：分层、拖拽、图层开关、世界坐标、撤销/重做、导出烘焙
const puppeteer = require('puppeteer-core');
const path = require('path');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--allow-file-access-from-files']
  });
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 900 });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('file:///' + path.resolve('city-plan-editor.html').replace(/\\/g, '/'), { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 300));

  const base = await p.evaluate(() => ({
    layers: document.querySelectorAll('#layerList .layer').length,
    objects: document.querySelectorAll('#planSvg [data-id]').length,
    text: document.querySelectorAll('#planSvg text').length,
    visiblePins: getComputedStyle(document.getElementById('layer-pins')).display,
    weaponWorld: window.__cityPlan.world('shop-weapon'),
    npcWorld: window.__cityPlan.world('npc-weapon')
  }));
  console.log('图层:', base.layers, '可编辑对象:', base.objects, '文字节点:', base.text);
  console.log('采集点层默认隐藏:', base.visiblePins === 'none');
  console.log('武器店世界坐标:', base.weaponWorld, '铁匠老周世界坐标:', base.npcWorld);
  const okWorld = Math.abs(base.weaponWorld.x - 250) < 0.1 && Math.abs(base.weaponWorld.z - 380.4) < 0.1;
  const okNpc = Math.abs(base.npcWorld.x - 250) < 0.1 && Math.abs(base.npcWorld.z - 410) < 0.1;

  // 真实指针拖拽武器店
  const g = await p.$('#obj-shop-weapon');
  const box = await g.boundingBox();
  const sx = box.x + box.width / 2, sy = box.y + box.height / 2;
  await p.mouse.move(sx, sy);
  await p.mouse.down();
  await p.mouse.move(sx + 40, sy + 20, { steps: 6 });
  await p.mouse.up();
  const afterDrag = await p.evaluate(() => {
    const o = window.__cityPlan.getPlan().objects.find(x => x.id === 'shop-weapon');
    return { dx: o.dx, dy: o.dy, transform: document.getElementById('obj-shop-weapon').getAttribute('transform'),
             sel: document.getElementById('selBox') !== null };
  });
  console.log('拖拽结果:', afterDrag);
  const okDrag = afterDrag.dx > 0 && afterDrag.dy > 0 && afterDrag.sel;

  // 撤销 / 重做（针对刚才的拖拽）
  await p.evaluate(() => window.__cityPlan.undo());
  const afterUndo = await p.evaluate(() => window.__cityPlan.getPlan().objects.find(x => x.id === 'shop-weapon').dx);
  await p.evaluate(() => window.__cityPlan.redo());
  const afterRedo = await p.evaluate(() => window.__cityPlan.getPlan().objects.find(x => x.id === 'shop-weapon').dx);
  console.log('撤销/重做:', afterUndo, afterRedo);
  const okUndo = (afterUndo || 0) === 0 && afterRedo === afterDrag.dx;

  // 图层开关（含 SVG display 属性覆盖）
  const pinsOn = await p.evaluate(() => window.__cityPlan.toggleLayer('pins'));
  const pinsVis = await p.evaluate(() => getComputedStyle(document.getElementById('layer-pins')).display);
  console.log('采集点层打开:', pinsOn, pinsVis !== 'none');
  const okLayer = pinsOn && pinsVis !== 'none';

  // 导出烘焙坐标
  const baked = await p.evaluate(() => window.__cityPlan.baked().objects.find(x => x.id === 'shop-weapon'));
  console.log('烘焙坐标:', baked.x, baked.y, 'dx=', baked.dx);
  const okBaked = baked.x === 400 + afterDrag.dx && baked.y === 520 + afterDrag.dy && baked.dx === undefined;

  const pass = base.layers === 14 && base.objects === 60 && base.text === 0 && okWorld && okNpc &&
               okDrag && okLayer && okUndo && okBaked && errs.length === 0;
  console.log('页面错误:', errs.length, errs.join(' | '));
  console.log(pass ? 'ALL PASS' : 'HAS FAIL');
  await b.close();
  process.exit(pass ? 0 : 1);
})();
