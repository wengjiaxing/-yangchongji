/* 验证 THREE 2D 垫片 Color 契约，并复现野外 BOSS 重生时 material.color.set() 路径 */
const puppeteer = require('puppeteer-core');
let pass = 0, fail = 0;
function ok(c, m) { if (c) { pass++; console.log('  PASS ' + m); } else { fail++; console.log('  FAIL ' + m); } }
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const p = await b.newPage(); await p.setViewport({ width: 430, height: 900 });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('yangchongji_save_v4', JSON.stringify({
      region: 'shui', coin: 999, codex: {}, timeBase: Date.now() - 90000,
      weather: 'sun', weatherEnd: Date.now() + 86400000, farm: [], slots: 2, newIds: [], unlocked: {}
    }));
  });
  await p.goto('http://127.0.0.1:8770/index.html?quick=1', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 1200));

  const api = await p.evaluate(() => {
    const T = window.THREE;
    const m = new T.MeshBasicMaterial({ color: '#4caf50' });
    const lm = new T.MeshLambertMaterial({ color: 0x2196f3 });
    const c = new T.Color('#ff9800');
    const before = m.color.getStyle();
    m.color.set('#9c27b0');
    const afterStr = m.color.getStyle();
    lm.color.set(0xffc107);
    const afterNum = lm.color.getHex();
    c.setHex(0x4caf50);
    return {
      isColor: m.color instanceof T.Color && lm.color instanceof T.Color,
      before, afterStr, afterNum, hex: c.getHex(),
      hasSetHex: typeof c.setHex === 'function',
      hasGetStyle: typeof c.getStyle === 'function',
      cloneOk: m.color.clone().getStyle() === afterStr
    };
  });
  ok(api.isColor, 'Material.color 为 THREE.Color 实例');
  ok(api.before === '#4caf50' && api.afterStr === '#9c27b0', 'color.set(字符串) 生效 ' + api.before + ' -> ' + api.afterStr);
  ok(api.afterNum === 0xffc107, 'color.set(数字) 生效 ' + api.afterNum.toString(16));
  ok(api.hasSetHex && api.hasGetStyle && api.hex === 0x4caf50 && api.cloneOk, 'Color.setHex/getHex/getStyle/clone 契约完整');

  const boss0 = await p.evaluate(() => window.__rpg.debugBosses().filter(x => x.tier === 'wild' && !x.dead).length);
  ok(boss0 > 0, '野外 BOSS 已生成 ' + boss0 + ' 只');

  await p.evaluate(() => window.__rpg.killAll());
  await new Promise(r => setTimeout(r, 19500));
  const boss1 = await p.evaluate(() => window.__rpg.debugBosses().filter(x => x.tier === 'wild' && !x.dead).length);
  ok(boss1 > 0, '18 秒后野外 BOSS 重生 ' + boss1 + ' 只（已执行 material.color.set）');
  ok(errs.length === 0, '零页面错误' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log('结果: ' + pass + ' PASS / ' + fail + ' FAIL');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
