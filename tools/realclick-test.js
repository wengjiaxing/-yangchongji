// 用真实鼠标事件（不是合成 click）验证场景热点能否点击
const puppeteer = require('puppeteer-core');
const path = require('path');

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE = 'file:///' + path.resolve(__dirname, '../index.html').replace(/\\/g, '/');

(async () => {
  const browser = await puppeteer.launch({
    executablePath: EDGE,
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--window-size=430,1100'],
    defaultViewport: { width: 430, height: 1100 }
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('yangchongji_save_v4', JSON.stringify({
      region: 'shui', coin: 999, codex: {}, timeBase: Date.now(),
      weather: 'sun', weatherEnd: Date.now() + 86400000,
      farm: [{ id: null, level: 1, at: 0 }, { id: null, level: 1, at: 0 }],
      slots: 2, newIds: [], unlocked: { chitang: true, guanmu: true }
    }));
  });

  await page.goto(FILE, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 800));

  const log = [];
  // 依次点 5 个热点，用真实鼠标
  const ids = await page.$$eval('.spotHot', els => els.map(e => e.getAttribute('data-s')));
  log.push('热点数量: ' + ids.length + ' → ' + ids.join(','));

  for (const id of ids) {
    // 先把镜头移过去（开放式地图上热点可能不在当前视野）
    await page.evaluate((sid) => {
      const sp = CONFIG.spots.find(s => s.id === sid);
      panTo(sp.pos.x, sp.pos.y, false);
    }, id);
    await new Promise(r => setTimeout(r, 200));
    const box = await page.evaluate((sid) => {
      const g = document.querySelector(`.spotHot[data-s="${sid}"]`);
      if (!g) return null;
      const r = g.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, id);
    if (!box) { log.push(`${id}: 找不到`); continue; }
    await page.mouse.move(box.x, box.y);
    await page.mouse.down();
    await new Promise(r => setTimeout(r, 60));
    await page.mouse.up();
    await new Promise(r => setTimeout(r, 260));
    const st = await page.evaluate(() => {
      const v = document.getElementById('spotView');
      return {
        shown: v.classList.contains('show'),
        display: getComputedStyle(v).display,
        title: document.getElementById('svTitle').textContent.trim(),
        body: document.getElementById('svBodyBg') ? 'hasBg' : 'noBg'
      };
    });
    log.push(`${id}: ${st.shown ? '✅打开' : '❌没反应'} [${st.title}] display=${st.display}`);
    // 关闭，测下一个
    await page.evaluate(() => closeSpot());
    await new Promise(r => setTimeout(r, 120));
  }

  // 测试拖拽（等会儿地图改造后要用）
  const dragInfo = await page.evaluate(() => {
    const svg = document.getElementById('isoScene');
    return { vb: svg.getAttribute('viewBox'), w: svg.getBoundingClientRect().width };
  });
  log.push('viewBox=' + dragInfo.vb + ' 宽度=' + Math.round(dragInfo.w));

  // 测试拖拽：先把镜头放到地图中间，再按住拖
  await page.evaluate(() => panTo(760, 500, false));
  await new Promise(r => setTimeout(r, 200));
  const before = await page.evaluate(() => document.getElementById('isoScene').getAttribute('viewBox'));
  const sc = await page.evaluate(() => {
    const r = document.getElementById('scene').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.move(sc.x, sc.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(sc.x - i * 14, sc.y - i * 8);
  await page.mouse.up();
  await new Promise(r => setTimeout(r, 250));
  const after = await page.evaluate(() => ({
    vb: document.getElementById('isoScene').getAttribute('viewBox'),
    open: document.getElementById('spotView').classList.contains('show')
  }));
  log.push('拖拽: ' + (before !== after.vb ? '✅镜头已移动' : '❌没动') + '，误触特写=' + after.open);

  console.log(log.join('\n'));
  console.log('运行期错误: ' + (errors.length ? errors.join(' | ') : '无'));
  await browser.close();
})();
