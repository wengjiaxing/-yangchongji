/* E2 双端回归：主包约束 + 无 DOM 微信运行时 + 浏览器 Canvas 全链路 */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');

const ROOT = path.resolve(__dirname, '..');
const WX = path.join(ROOT, 'wx-game');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const KEY = 'yangchongji_v4_full_proto';
const WHITELIST = new Set(['.png', '.jpg', '.jpeg', '.gif', '.svg', '.js', '.json', '.mp3', '.wav', '.ttf', '.fnt', '.gz']);

let pass = 0, fail = 0;
function check(id, ok, detail) {
  if (ok) { pass++; console.log('PASS', id, detail || ''); }
  else { fail++; console.log('FAIL', id, detail || ''); }
}

function walk(dir, rel = '') {
  let out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (r === 'index.html' || r.startsWith('browser-only')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out = out.concat(walk(full, r));
    else out.push({ rel: r, bytes: fs.statSync(full).size, ext: path.extname(e.name).toLowerCase() });
  }
  return out;
}

/* 1. 主包字节与白名单（分包目录按 game.json 排除） */
const gameJson = JSON.parse(fs.readFileSync(path.join(WX, 'game.json'), 'utf8'));
const draft = JSON.parse(fs.readFileSync(path.join(WX, 'assets/wx/game.subpackages.draft.json'), 'utf8'));
const subRoots = gameJson.subpackages.map(s => s.root.replace(/\/$/, ''));
const allFiles = walk(WX);
const mainFiles = allFiles.filter(f => !subRoots.some(r => f.rel.startsWith(r + '/')));
const mainBytes = mainFiles.reduce((a, f) => a + f.bytes, 0);
const subFiles = allFiles.filter(f => !mainFiles.includes(f));
check('E02-REQ-01/main_bytes', mainBytes <= 1.5 * 1024 * 1024, `${mainBytes} B (${(mainBytes / 1024 / 1024).toFixed(2)} MB)`);
check('E02-REQ-01/subpackages', JSON.stringify(gameJson.subpackages) === JSON.stringify(draft.subpackages), subRoots.join(', '));
check('E02-REQ-08/whitelist', allFiles.every(f => WHITELIST.has(f.ext)), `${allFiles.length} files, 0 WebP`);
check('E02-REQ-08/no_webp', !allFiles.some(f => f.ext === '.webp'), '0 WebP');

/* 2. 无 DOM 微信运行时烟测：在 Node 中仅注入 wx 与最小 Canvas2D */
function testWxRuntime() {
  const store = {};
  const noop = () => {};
  const fakeCtx = new Proxy({}, {
    get(t, k) {
      if (k === 'createLinearGradient') return () => ({ addColorStop: noop });
      if (k === 'measureText') return s => ({ width: String(s).length * 12 });
      return noop;
    },
    set() { return true; }
  });
  const fakeCanvas = { width: 0, height: 0, getContext: () => fakeCtx };
  const wx = {
    getStorageSync: k => store[k] || '',
    setStorageSync: (k, v) => { store[k] = v; },
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3 }),
    createImage: () => ({ set src(v) { setTimeout(() => this.onload && this.onload(), 0); }, width: 1536, height: 2688 }),
    getFileSystemManager: () => ({ readFileSync: () => { throw new Error('subpackage not loaded'); } }),
    onTouchStart: h => { wx._start = h; }, onTouchMove: h => { wx._move = h; }, onTouchEnd: h => { wx._end = h; },
    createCanvas: () => fakeCanvas
  };
  global.wx = wx;
  global.GameGlobal = global;
  global.requestAnimationFrame = noop;
  delete global.window;
  delete global.document;
  const mods = {
    rules: require(path.join(WX, 'src/core/rules.js')),
    state: require(path.join(WX, 'src/core/state.js')),
    UI: require(path.join(WX, 'src/ui/canvas.js')),
    Sprites: require(path.join(WX, 'src/ui/sprites.js')),
    Game: require(path.join(WX, 'src/ui/game.js'))
  };
  const facade = require(path.join(WX, 'src/platform/index.js'));
  const Boot = require(path.join(WX, 'src/ui/bootstrap.js'));
  const game = Boot.boot(facade, mods, fakeCanvas);
  game.frame(0.016, Date.now());
  check('E02-REQ-03/no_dom_wx', typeof global.document === 'undefined' && !!game && facade.name === 'wx', 'wx runtime booted without document/window');
  check('E02-REQ-03/canvas_cap', fakeCanvas.width <= 1365 && fakeCanvas.height <= 1365, `${fakeCanvas.width}×${fakeCanvas.height}`);
  mods.state.save(facade, game.getState());
  check('E02-REQ-02/storage_key', Object.keys(store).includes(KEY) && typeof store[KEY] === 'string', 'facade mapped to wx storage');
  const saved = JSON.parse(store[KEY] || '{}');
  check('E02-REQ-02/save_shape', saved.yard && saved.baits && saved.quests, 'save JSON structure intact');
  check('E02-REQ-05/placeholder', game.sprites.bugs === null && game.sprites.props === null, 'subpackage absent → placeholder path');
  /* 模拟真实跨帧触摸：onTouchStart → 渲染新帧 → onTouchEnd，验证 map() 与稳定命中键 */
  const fit = Math.min(390 / 430, 844 / 860), oy = (844 - 860 * fit) / 2;
  const tx = 215 * fit, ty = 601 * fit + oy;
  wx._start({ changedTouches: [{ clientX: tx, clientY: ty }] });
  game.frame(0.016, Date.now() + 32);
  wx._end({ changedTouches: [{ clientX: tx, clientY: ty }] });
  check('E02-REQ-03/cross_frame_touch', game.debug.isTutorialOn() === false && game.getState().tutorial === true,
    'wx touch start/end across frames hit tutorial button');
}
testWxRuntime();

/* 3. 浏览器 Canvas 全链路 */
(async () => {
  const browser = await puppeteer.launch({
    executablePath: EDGE, headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files'],
    defaultViewport: { width: 430, height: 932 }
  });
  const p = await browser.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  const FILE = 'file:///' + path.join(WX, 'index.html').replace(/\\/g, '/');
  await p.goto(FILE, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 700));

  const layout = await p.evaluate(() => {
    const fit = Math.min(innerWidth / 430, innerHeight / 860);
    return { fit, ox: (innerWidth - 430 * fit) / 2, oy: (innerHeight - 860 * fit) / 2 };
  });
  async function click(lx, ly) {
    await p.mouse.click(layout.ox + lx * layout.fit, layout.oy + ly * layout.fit);
    await new Promise(r => setTimeout(r, 120));
  }
  async function state() {
    return p.evaluate(() => {
      const S = window.YCJ_App.getState();
      return { coin: S.coin, dew: S.dew, rep: S.rep, bait: S.baits[S.bait], yard: S.yard.length, caught: Object.keys(S.caught).length,
        tutorial: window.YCJ_App.debug.isTutorialOn(), tab: window.YCJ_App.debug.getTab(),
        modal: window.YCJ_App.debug.getModal() ? window.YCJ_App.debug.getModal().type : null,
        nets: window.YCJ_App.debug.getPlay().nets, active: window.YCJ_App.debug.getPlay().active,
        sprites: !!(window.YCJ_App.sprites.bugs && window.YCJ_App.sprites.props),
        save: localStorage.getItem('yangchongji_v4_full_proto')
      };
    });
  }
  async function snap(name) {
    await new Promise(r => setTimeout(r, 150));
    await p.screenshot({ path: path.join(ROOT, '.shots', name) });
  }

  const s0 = await state();
  check('E02-REQ-04/sprites_loaded', s0.sprites, 'browser atlas + atlas-map loaded');
  check('E02-REQ-07/tutorial', s0.tutorial === true, 'tutorial on first launch');
  await snap('wx-shell-tutorial.png');

  await click(215, 601); /* 开始第一局 */
  const s1 = await state();
  check('E02-REQ-07/tutorial_closed', s1.tutorial === false, 'tutorial dismissed');
  check('E02-REQ-02/save_key', !!s1.save && JSON.parse(s1.save).tutorial === true, KEY);

  await click(215, 766); /* 开始这一局（5 网） */
  const s2 = await state();
  check('E02-REQ-07/round_start', s2.active === true && s2.nets === 5 && s2.bait === 2, 'bait consumed, 5 nets');

  /* 把虫固定在场景中央后点击落点，验证抓捕判定与结果弹窗 */
  await p.evaluate(() => {
    const pl = window.YCJ_App.debug.getPlay();
    pl.field.left = 50; pl.field.y = 44; pl.field.speed = 0;
    pl.t0 = Date.now();
  });
  await click(215, 466);
  const s3 = await state();
  check('E02-REQ-07/catch_modal', s3.modal === 'catch', 'catch result modal shown');
  await snap('wx-shell-catch.png');

  await click(109, 576); /* 收进虫院 */
  const s4 = await state();
  check('E02-REQ-06/yard_and_codex', s4.yard === 1 && s4.caught === 1 && s4.nets === 4, 'bug stored in yard+codex, net used');

  /* 虫院：双倍露水与收获 */
  await click(129, 833);
  const s5 = await state();
  check('E02-REQ-06/yard_tab', s5.tab === 'yard', 'yard tab active');
  await p.evaluate(() => { window.YCJ_App.getState().dew = 20; });
  await click(312, 278); /* 看视频双倍（浏览器模拟广告） */
  const s6 = await state();
  check('E02-REQ-04/simulated_ad', s6.dew >= 40, 'browser simulated rewarded ad doubled dew');
  await click(121, 278); /* 收下露水 */
  const s7 = await state();
  check('E02-REQ-06/harvest', s7.dew < s6.dew - 10 && s7.coin > s4.coin, 'dew converted to coins; ' + s6.dew + '→' + s7.dew.toFixed(1) + ', coin ' + s4.coin + '→' + s7.coin);
  await snap('wx-shell-yard.png');

  /* 虫会 / 委托 / 虫谱 */
  await click(215, 833);
  check('E02-REQ-06/show_tab', (await state()).tab === 'show', 'show tab');
  await click(301, 833);
  check('E02-REQ-06/quest_tab', (await state()).tab === 'quest', 'quest tab');
  await click(387, 833);
  check('E02-REQ-06/codex_tab', (await state()).tab === 'codex', 'codex tab');
  await snap('wx-shell-codex.png');
  await click(43, 833);
  check('E02-REQ-06/catch_tab', (await state()).tab === 'catch', 'back to catch tab');

  /* 跨帧鼠标按下/抬起：真实用户点击必跨多个 rAF 帧 */
  const coinBefore = (await state()).coin;
  const xTab = layout.ox + 129 * layout.fit, yTab = layout.oy + 833 * layout.fit;
  await p.mouse.move(xTab, yTab);
  await p.mouse.down();
  await new Promise(r => setTimeout(r, 140));
  await p.mouse.up();
  await new Promise(r => setTimeout(r, 120));
  check('E02-REQ-07/cross_frame_click', (await state()).tab === 'yard', 'down/up separated by multiple frames');
  await click(43, 833);

  /* 重载存档一致性 */
  const before = await state();
  await p.reload({ waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 500));
  const after = await state();
  check('E02-REQ-02/reload_persist', after.yard === before.yard && after.caught === before.caught && after.coin === before.coin, 'save persisted over reload');
  check('E02-REQ-08/no_page_errors', errors.length === 0, errors.join(' | ') || '0 errors');

  /* 与 v4 原型冻结规则逐项对照 */
  const proto = fs.readFileSync(path.join(ROOT, 'prototype-full.html'), 'utf8');
  const rawMatch = proto.match(/var RAW=\[([\s\S]*?)\];/);
  const raw = eval('[' + rawMatch[1] + ']');
  const rules = require(path.join(WX, 'src/core/rules.js'));
  check('E02-REQ-06/36_species', rules.CODEX.length === 36 && JSON.stringify(raw) === JSON.stringify(rules.CODEX.map(c => [c.name, c.weather, c.star])), '36 species identical to prototype');
  check('E02-REQ-06/5_spots', rules.SPOTS.length === 5 && rules.SPOTS.map(s => s.way).join(',') === '网捕,灯诱,听声,摇枝,开卵', '5 spots × 5 methods');
  for (const name of ['NETS', 'BAITS', 'ZONES']) {
    const m = proto.match(new RegExp('var ' + name + '=\\[([\\s\\S]*?)\\];'));
    const expected = eval('[' + m[1] + ']');
    check('E02-REQ-06/' + name, JSON.stringify(rules[name]) === JSON.stringify(expected), name + ' identical to prototype');
  }
  const base = JSON.parse(fs.readFileSync(path.join(WX, 'assets/wx/main/manifest.json'), 'utf8'));
  const bugMap = JSON.parse(fs.readFileSync(path.join(WX, 'assets/wx/subpackages/art-bugs/atlas-map.json'), 'utf8'));
  const propMap = JSON.parse(fs.readFileSync(path.join(WX, 'assets/wx/subpackages/art-props/atlas-map.json'), 'utf8'));
  const bugItems = Object.keys(bugMap.items), propItems = Object.keys(propMap.items);
  const inBounds = m => Object.values(m.items).every(it => it.x >= 0 && it.y >= 0 && it.x + it.w <= m.cols * m.cell && it.y + it.h <= m.rows * m.cell);
  check('E02-REQ-05/atlas_coords', bugItems.length === 36 && propItems.length === 18 && inBounds(bugMap) && inBounds(propMap) && base.main_bytes <= 1.5 * 1024 * 1024,
    '36 bugs + 18 props crop coordinates in bounds');

  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
