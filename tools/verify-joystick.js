// 验证虚拟摇杆：方向相对镜头、力度（轻推慢走）、松手停止、打断点击目标、子场景隐藏、2D不受影响。
// 用真实指针事件在摇杆 DOM 上拖动，覆盖 index.html 绑定 + scene3d.js 消费链路。
const puppeteer = require('puppeteer-core');
const path = require('path');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE = 'file:///' + path.resolve('index.html').replace(/\\/g, '/');

(async () => {
  const b = await puppeteer.launch({ executablePath: EDGE, headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files'],
    defaultViewport: { width: 430, height: 900 } });
  let pass = true;
  const log = (n, ok, x) => { console.log(n, ok ? 'PASS' : 'FAIL', x || ''); if (!ok) pass = false; };
  const wait = ms => new Promise(r => setTimeout(r, ms));

  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.evaluateOnNewDocument(() => localStorage.setItem('yangchongji_save_v4', JSON.stringify({
    region: 'shui', coin: 999, codex: {}, timeBase: Date.now() - 90000,
    weather: 'sun', weatherEnd: Date.now() + 86400000, farm: [], slots: 2, newIds: [], unlocked: {}
  })));
  await p.goto(FILE + '?ghibli=1', { waitUntil: 'load' });
  await wait(900);

  const c = await p.evaluate(() => {
    const r = document.getElementById('joystick').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, vis: getComputedStyle(document.getElementById('joystick')).display };
  });
  log('摇杆可见', c.vis !== 'none', JSON.stringify(c));

  const P = () => p.evaluate(() => window.__scene3d.getPlayer());
  const az = () => p.evaluate(() => window.__scene3d.setAzimuth ? window.__scene3d.getPlayer().dir : 0);
  const R = 30; // 拖动半径（< R=34 上限）

  // 每次推动前：等松手稳定，记录起点，设置镜头方位，然后推
  async function push(dx, dy, ms, azimuth) {
    await p.evaluate(a => { window.__scene3d.stopStick(); window.__scene3d.setAzimuth(a); }, azimuth || 0);
    await wait(120);
    const before = await P();
    await p.mouse.move(c.x, c.y);
    await p.mouse.down();
    await p.mouse.move(c.x + dx, c.y + dy, { steps: 3 });
    await wait(ms);
    const during = await P();
    await p.mouse.up();
    await wait(100);
    return { ddx: during.x - before.x, ddz: during.z - before.z, dir: during.dir, walking: during.walking };
  }

  // azimuth=0：镜头在 +Z 侧。推上(dy<0)=往 -Z（画面深处），推下=+Z，推右=+X，推左=-X
  const up = await push(0, -R, 350, 0);
  log('推上 → 往画面深处(-Z)', up.ddz < -20 && Math.abs(up.ddx) < 5, JSON.stringify(up));
  log('推上朝向=背对镜头(4/up)', up.dir === 4 || up.dir === 'up', 'dir=' + up.dir);
  log('推动时 walking=true', up.walking, '');

  const down = await push(0, R, 350, 0);
  log('推下 → 靠近镜头(+Z)', down.ddz > 20 && Math.abs(down.ddx) < 5, JSON.stringify(down));

  const right = await push(R, 0, 350, 0);
  log('推右 → +X', right.ddx > 20 && Math.abs(right.ddz) < 5, JSON.stringify(right));

  const left = await push(-R, 0, 350, 0);
  log('推左 → -X', left.ddx < -20 && Math.abs(left.ddz) < 5, JSON.stringify(left));

  // 力度：轻推(10px) vs 满推(30px)，同样时间位移应明显更小
  const soft = await push(0, -10, 350, 0);
  const hard = await push(0, -R, 350, 0);
  log('轻推比满推慢', Math.abs(soft.ddz) < Math.abs(hard.ddz) * 0.7,
    `soft=${soft.ddz.toFixed(1)} hard=${hard.ddz.toFixed(1)}`);

  // 2D 顶视正交锁定视角：旋转调用不改变世界方向，推上仍为 -Z
  const rot = await push(0, -R, 350, Math.PI / 2);
  log('顶视锁定视角：旋转后推上方向不变', Math.abs(rot.ddx) < 5 && rot.ddz < -20, JSON.stringify(rot));

  // 松手即停
  await wait(200);
  const s1 = await P(); await wait(300); const s2 = await P();
  log('松手即停', Math.abs(s2.x - s1.x) < 0.5 && Math.abs(s2.z - s1.z) < 0.5 && !s2.walking,
    `Δ=(${(s2.x-s1.x).toFixed(2)},${(s2.z-s1.z).toFixed(2)}) walking=${s2.walking}`);

  // 摇杆打断点击移动：设一个远点击目标，随即推摇杆，目标应被取消（之后角色停下）
  await p.evaluate(() => { window.__scene3d.setAzimuth(0); window.__scene3d.moveTo(1300, 880); });
  await wait(60);
  await p.mouse.move(c.x, c.y); await p.mouse.down();
  await p.mouse.move(c.x + R, c.y, { steps: 2 });
  await wait(200);
  await p.mouse.up();
  await wait(400);
  const q1 = await P(); await wait(300); const q2 = await P();
  log('摇杆打断点击移动', Math.abs(q2.x - q1.x) < 0.5 && Math.abs(q2.z - q1.z) < 0.5,
    `停后 Δ=(${(q2.x-q1.x).toFixed(2)},${(q2.z-q1.z).toFixed(2)})`);

  // 子场景：打开后摇杆隐藏、停止移动，关闭后恢复
  await p.evaluate(() => openSpot(CONFIG.spots[0].id));
  await wait(200);
  const hidden = await p.evaluate(() => getComputedStyle(document.getElementById('joystick')).display);
  log('子场景打开时摇杆隐藏', hidden === 'none', 'display=' + hidden);
  await p.evaluate(() => closeSpot());
  await wait(200);
  const shown = await p.evaluate(() => getComputedStyle(document.getElementById('joystick')).display);
  log('子场景关闭后摇杆恢复', shown !== 'none', 'display=' + shown);

  log('0 运行错误', errs.length === 0, errs.join('|'));
  await p.close();

  // 2D 回退版：不初始化摇杆（无角色系统），也不报错
  {
    const p2 = await b.newPage();
    const errs2 = []; p2.on('pageerror', e => errs2.push(String(e)));
    await p2.evaluateOnNewDocument(() => localStorage.setItem('yangchongji_save_v4', JSON.stringify({
      region: 'shui', coin: 999, codex: {}, timeBase: Date.now() - 90000,
      weather: 'sun', weatherEnd: Date.now() + 86400000, farm: [], slots: 2, newIds: [], unlocked: {}
    })));
    await p2.goto(FILE + '?scene2d=1', { waitUntil: 'load' });
    await wait(700);
    const st = await p2.evaluate(() => ({
      ready: document.getElementById('joystick').dataset.ready || '',
      display: getComputedStyle(document.getElementById('joystick')).display
    }));
    log('2D回退版不初始化摇杆', st.ready === '' && st.display === 'none' && errs2.length === 0,
      JSON.stringify(st) + ' errs=' + errs2.join('|'));
    await p2.close();
  }

  await b.close();
  console.log('=== ' + (pass ? 'ALL PASS' : 'HAS FAIL') + ' ===');
  process.exit(pass ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
