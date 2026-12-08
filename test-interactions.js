/* 灰盒原型交互回归测试（jsdom）— 验证三个 bug 修复 */
const fs = require('fs');
const { JSDOM } = require('jsdom');

const html = fs.readFileSync('index.html', 'utf8');
const errors = [];
const dom = new JSDOM(html, {
  url: 'http://localhost/',
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  beforeParse(window) {
    window.confirm = () => false;
    window.HTMLElement.prototype.scrollIntoView = () => {};
  }
});
const w = dom.window;
const d = w.document;
w.addEventListener('error', e => errors.push(e.message));

const $ = id => d.getElementById(id);
const ok = (cond, msg) => { console.log((cond ? '✅' : '❌') + ' ' + msg); if (!cond) process.exitCode = 1; };

// 1) 初始应显示地点选择
ok($('regionScreen') && !$('regionScreen').classList.contains('hidden'), '初始显示地点选择页');

// 2) 选地点进入游戏
const card = d.querySelector('.regionCard');
card.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
ok($('mainScreen') && !$('mainScreen').classList.contains('hidden'), '选地点后进入主界面');

// 3) 点击地图上的菜园热点（点透明热区 hit 圆）
const hot = d.querySelector('.spotHot[data-s="caiyuan"]');
ok(!!hot, '地图菜园热点存在');
const hit = hot.querySelector('.hit');
hit.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
ok($('spotView').classList.contains('show'), '点击菜园热点 → 特写场景出现（bug1）');
ok($('svTitle').textContent.includes('菜园'), '特写场景标题是菜园');

// 4) 返回
$('svBack').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
ok(!$('spotView').classList.contains('show'), '点回村 → 特写关闭');

// 在页面上下文里执行（S/CONFIG 是脚本内的 let/const，只能通过 eval 访问）
const run = code => w.eval(code);

// 5) 造一个"新"物种标记，渲染图鉴
run("S.codex['yudai']=true; S.newIds=['yudai']; renderCodex();");
const cell = d.querySelector('.codexCell[data-id="yudai"]');
ok(cell && cell.classList.contains('fresh'), '新物种图鉴格带 fresh 光效');
const tag = cell.querySelector('.newTag');
ok(!!tag, '新物种有"新"角标');

// 6) 点角标 → 应清除数据并重绘，角标消失（bug2）
tag.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
const cell2 = d.querySelector('.codexCell[data-id="yudai"]');
ok(!cell2.querySelector('.newTag'), '点角标后"新"字消失（bug2）');
ok(run("S.newIds.includes('yudai')") === false, '点角标后数据 newIds 已清除');

// 7) 品质光效配色（bug3）
run("showAcquireFx(CONFIG.species.find(s=>s.id==='yudai'))"); // rarity 3 紫
const fx = $('acquireFx');
ok(fx.classList.contains('q3'), '稀有度3的虫用 q3 品质样式');
ok(fx.style.getPropertyValue('--qx') === '#a855f7', '3星品质色注入为紫色 #a855f7（bug3）');
ok($('acqQuality').textContent.includes('★★★'), '品质文字显示三星');

// 逐档验证颜色表一致
const palette = run("JSON.stringify(QUALITY_COLOR)");
const qc = JSON.parse(palette);
ok(qc['1'] === '#d8dde2' && qc['2'] === '#4a90ff' && qc['3'] === '#a855f7' && qc['4'] === '#ff8a2b',
   '品质配色表 1白/2蓝/3紫/4橙 正确');

// 8) 旧存档兼容：缺 newIds / unlocked 等字段时，渲染不能中断
//    （这正是"场景里点地点没反应"的根因：渲染抛错 → 热点没生成）
const legacy = new JSDOM(html, {
  url: 'http://localhost/',
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  beforeParse(window) {
    window.confirm = () => false;
    window.HTMLElement.prototype.scrollIntoView = () => {};
    window.localStorage.setItem('yangchongji_save_v4', JSON.stringify({
      region: 'shui', coin: 88, codex: {}, weather: 'sun', timeBase: Date.now(), weatherEnd: 0
      // 故意不提供 newIds / unlocked / farm / slots
    }));
  }
});
const lw = legacy.window, ld = lw.document;
ok(!ld.getElementById('mainScreen').classList.contains('hidden'), '旧存档（缺字段）仍能正常进入主界面');
ok(ld.getElementById('spotHotspots').children.length === 5, '旧存档下 5 个场景热点照常生成');
const lring = ld.querySelector('.spotHot[data-s="caiyuan"] .ring');
if (lring) lring.dispatchEvent(new lw.MouseEvent('click', { bubbles: true }));
ok(ld.getElementById('spotView').classList.contains('show'), '旧存档下点击菜园仍能打开特写');
lw.close();

console.log('\n运行期错误数:', errors.length);
if (errors.length) { errors.forEach(e => console.log('  ⚠️', e)); process.exitCode = 1; }
dom.window.close();
