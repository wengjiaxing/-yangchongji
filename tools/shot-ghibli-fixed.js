// 截图验证：吉卜力模式下建筑背景块是否消失
const puppeteer = require('puppeteer-core');
const path = require('path');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE = 'file:///' + path.resolve('index.html').replace(/\\/g, '/');

(async () => {
  const b = await puppeteer.launch({ executablePath: EDGE, headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files'],
    defaultViewport: { width: 430, height: 900 } });
  const p = await b.newPage();
  await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument(() => localStorage.setItem('yangchongji_save_v4', JSON.stringify({
    region: 'shui', coin: 999, codex: {}, timeBase: Date.now() - 90000,
    weather: 'sun', weatherEnd: Date.now() + 86400000, farm: [], slots: 2, newIds: [], unlocked: {}
  })));
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(FILE + '?ghibli=1', { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 1800));
  const el = await p.$('#scene');
  await el.screenshot({ path: path.resolve(__dirname, '../.shots/ghibli-houses-fixed.png') });
  console.log('截图完成', errs.length ? 'ERR:' + errs.join('|') : '0 运行错误');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
