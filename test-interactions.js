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

// 8) 日月轨迹：夜晚跨零点不能瞬移，且月亮比太阳低
const p2359 = JSON.parse(run("JSON.stringify(skyPos(23.99))"));
const p0001 = JSON.parse(run("JSON.stringify(skyPos(0.01))"));
const pNoon = JSON.parse(run("JSON.stringify(skyPos(12))"));
const pEve  = JSON.parse(run("JSON.stringify(skyPos(18.1))"));
const pDawn = JSON.parse(run("JSON.stringify(skyPos(5.9))"));
ok(Math.abs(p2359.x - p0001.x) < 1, '23:59 与 00:01 月亮位置连续（不再瞬移）');
ok(pNoon.sun === true && Math.abs(pNoon.x - 50) < 1, '正午太阳在天空正中');
ok(pEve.sun === false && pEve.x < 5, '18 点后月亮从东侧（左）升起');
ok(pDawn.sun === false && pDawn.x > 95, '天亮前月亮落到西侧（右）');
ok(pNoon.y < pEve.y, '月亮弧线比太阳低（不会升到正中天）');

// 9) 场景：大地图图元数量、雨滴
const groundCount = d.querySelectorAll('#ground *').length;
const objCount = d.querySelectorAll('#objects *').length;
ok(groundCount > 80, '地面层有地形/道路/水面（' + groundCount + ' 个图元）');
ok(objCount > 300, '物件层有建筑/植被/道具（' + objCount + ' 个图元）');
ok(d.getElementById('isoScene').getAttribute('viewBox') !== null, '大地图使用 viewBox 镜头（可拖拽）');
ok(d.querySelectorAll('#rainFx i').length >= 60, '雨滴是一颗颗元素（' + d.querySelectorAll('#rainFx i').length + ' 颗）');

// 10) 集市升级结算：成熟的一批自动卖掉 + 重新计时
run("S.coin=1000; S.farm[0]={id:'yudai',level:1,at:Date.now()-99999}; renderMarket();");
d.querySelector('[data-up="0"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
const after1 = JSON.parse(run("JSON.stringify({coin:S.coin,lv:S.farm[0].level,at:S.farm[0].at})"));
// 升级花 20；Lv1 容量 2 只 × 稀有度3 单价 60 = 120
ok(after1.lv === 2, '升级后坑位等级 +1');
ok(after1.coin === 1000 - 20 + 120, '成熟的一批自动卖掉（1000-20+120=' + after1.coin + '）');
ok(Date.now() - after1.at < 3000, '升级后重新开始计时');

// 11) 升级时没长完的一批直接清零、不给钱
run("S.coin=1000; S.farm[0]={id:'yudai',level:2,at:Date.now()}; renderMarket();");
d.querySelector('[data-up="0"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
const after2 = JSON.parse(run("JSON.stringify({coin:S.coin,lv:S.farm[0].level,at:S.farm[0].at})"));
ok(after2.lv === 3 && after2.coin === 1000 - 40, '没长完的升级只扣升级费（1000-40=' + after2.coin + '）');
ok(Date.now() - after2.at < 3000, '没长完的也重新计时（进度清零）');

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
