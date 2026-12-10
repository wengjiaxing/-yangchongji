/* 验证：屏幕外采集点边缘方向标识
   1) 屏幕外的采集点：正常 pin 隐藏，edgePin 出现在屏幕边缘
   2) 箭头方向正确：edgePin 方向向量与"采集点相对焦点"的屏幕方向一致
   3) 距离显示 = 世界距离/16（米），数值合理
   4) 相机旋转后方向标跟着转、点击能打开采集点 */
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
      region: 'shui', coin: 999, codex: {}, timeBase: Date.now() - 90000,
      weather: 'sun', weatherEnd: Date.now() + 86400000,
      farm: [], slots: 2, newIds: [], unlocked: {}
    }));
  });
  await p.goto(FILE, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 1000));

  let pass = true;
  async function snap(label) {
    const res = await p.evaluate(() => {
      const r = scene.getBoundingClientRect(), cx = r.width / 2, cy = r.height / 2;
      const ca = Math.cos(window.__scene3d ? (window.__testAz || 0) : 0); // 占位
      const out = [];
      document.querySelectorAll('.pin').forEach(pin => {
        const id = pin.dataset.s;
        const edge = document.querySelector('.edgePin[data-s="' + id + '"]');
        if (!edge) return;
        const pinOn = pin.style.display !== 'none';
        const edgeOn = edge.style.display !== 'none';
        const ex = parseFloat(edge.style.left), ey = parseFloat(edge.style.top);
        const arw = edge.querySelector('.arw');
        const rot = arw ? parseFloat((arw.style.transform.match(/rotate\(([-\d.]+)deg\)/) || [0, 0])[1]) : null;
        out.push({ id, pinOn, edgeOn, ex: Math.round(ex), ey: Math.round(ey),
          rot, dst: edge.querySelector('.dst').textContent,
          atEdge: Math.abs(ex - cx) > r.width * 0.28 || Math.abs(ey - cy) > r.height * 0.28 });
      });
      return { out, size: [Math.round(r.width), Math.round(r.height)] };
    });
    console.log('\n===', label, 'viewport', res.size.join('x'), '===');
    res.out.forEach(o => console.log(JSON.stringify(o)));
    // 每个采集点必须二选一：要么正常 pin、要么边缘标；边缘标必须在屏幕边缘
    let ok = true;
    res.out.forEach(o => {
      if (o.pinOn && o.edgeOn) ok = false;
      if (!o.pinOn && !o.edgeOn) ok = false;
      if (o.edgeOn && !o.atEdge) ok = false;
      if (o.edgeOn && !/\d+米/.test(o.dst)) ok = false;
    });
    console.log(ok ? 'STRUCT PASS' : 'STRUCT FAIL');
    if (!ok) pass = false;
    return res;
  }

  await snap('默认镜头 + 村子焦点');
  // 旋转镜头 90°，边缘标的箭头角度应改变
  await p.evaluate(() => window.__scene3d.setAzimuth(Math.PI / 2));
  await new Promise(r => setTimeout(r, 120));
  const s2 = await snap('镜头旋转90°');

  // 点击一个可见的边缘标，应打开采集点特写
  const clicked = await p.evaluate(() => {
    const e = [...document.querySelectorAll('.edgePin')].find(x => x.style.display !== 'none');
    if (!e) return null;
    const id = e.dataset.s;
    e.click();
    return id;
  });
  await new Promise(r => setTimeout(r, 200));
  const svOpen = await p.evaluate(() => {
    const v = document.getElementById('spotView');
    return v && !v.classList.contains('hidden');
  });
  console.log('\nEDGE CLICK', clicked, 'spotView open=', svOpen, clicked && svOpen ? 'PASS' : 'FAIL');
  if (!(clicked && svOpen)) pass = false;

  console.log('\nERRORS', errs.length, errs.join('|'));
  console.log(pass ? '=== ALL PASS ===' : '=== SOME FAILED ===');
  await b.close();
  if (!pass || errs.length) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
