/* 新增功能回归测试：加点UI / 体力 / 装备 / 神秘商店 */
const fs = require('fs');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync('index.html', 'utf8');
const errors = [];
const dom = new JSDOM(html, {
  url: 'http://localhost/?quick=1',
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  beforeParse(window) {
    window.confirm = () => true;
    window.HTMLElement.prototype.scrollIntoView = () => {};
    // 用最小 stub 顶替 3D 场景，避免 Three.js WebGL 在 jsdom 里初始化失败阻塞 RPG
    const threeObj = new Proxy({}, { get(t, p) {
      if (p === 'position' || p === 'rotation' || p === 'scale') return { set(){}, x:0, y:0, z:0, copy(){} };
      if (p === 'material' || p === 'geometry') return {};
      if (p === 'children' || p === 'userData') return {};
      if (p === 'traverse') return () => {};
      return () => {};
    }});
    const sceneStub = new Proxy({}, {
      get(t, p) {
        if (p === 'scene' || p === 'camera' || p === 'player' || p === 'renderer') return threeObj;
        if (p === 'getPlayer') return () => ({ x: 0, z: 0 });
        if (p === 'add' || p === 'remove' || p === 'addEntity') return () => {};
        return () => threeObj;
      }
    });
    let scene3dVal = sceneStub;
    Object.defineProperty(window, '__scene3d', {
      configurable: true, get: () => scene3dVal, set: (v) => { if (!v || typeof v !== 'object' || !v.scene) scene3dVal = sceneStub; }
    });
    const gradient = { addColorStop(){} };
    const generic = () => new Proxy(function(){}, {
      get(t, prop) {
        if (prop === 'then') return undefined;
        if (prop === Symbol.toPrimitive || prop === 'valueOf') return () => 0;
        return generic();
      },
      apply() { return generic(); }
    });
    window.HTMLCanvasElement.prototype.getContext = function (type) {
      const canvasEl = this;
      if (type === '2d') return new Proxy({
        createLinearGradient(){return gradient}, createRadialGradient(){return gradient},
        createPattern(){return {}}, measureText(){return{width:0}},
        getImageData(){return{data:[]}}, putImageData(){},
        canvas: canvasEl
      }, {
        get(t, p) { if (p in t) return t[p]; return () => {}; },
        set() { return true; }
      });
      // WebGL：万能 Proxy + 关键方法真实返回值
      const special = {
        getParameter(p) {
          // MAX_TEXTURE_SIZE / MAX_VERTEX_TEXTURE_IMAGE_UNITS 等返回大数
          if (p === 3379 || p === 34930 || p === 35660 || p === 35661 || p === 36347) return 8192;
          if (p === 7938) return 'WebGL 1.0';       // VERSION
          if (p === 35724) return 'WebGL GLSL ES 1.0'; // SHADING_LANGUAGE_VERSION
          return 4;
        },
        getShaderPrecisionFormat() { return { rangeMin: 127, rangeMax: 127, precision: 23 }; },
        getExtension() { return { loseContext(){}, restoreContext(){} }; },
        getProgramParameter() { return true; },
        getShaderParameter() { return true; },
        getProgramInfoLog() { return ''; },
        getShaderInfoLog() { return ''; },
        createShader() { return {}; }, createProgram() { return {}; },
        getUniformLocation() { return {}; }, getAttribLocation() { return 0; },
        getActiveUniform() { return { name: 'u', size: 1, type: 0 }; },
        getActiveAttrib() { return { name: 'a', size: 1, type: 0 }; },
        createVertexArrayOES() { return {}; }, bindVertexArrayOES() {},
        isContextLost() { return false; }
      };
      return new Proxy({}, {
        get(t, prop) {
          if (prop === 'canvas') return canvasEl;
          if (prop in special) return special[prop];
          if (typeof prop === 'string' && /^[A-Z0-9_]+$/.test(prop)) return 0; // 常量
          return generic();
        }
      });
    };
  }
});
const w = dom.window, d = w.document;
w.addEventListener('error', e => errors.push(e.message));
const $ = id => d.getElementById(id);
const ok = (cond, msg) => { console.log((cond ? '✅' : '❌') + ' ' + msg); if (!cond) process.exitCode = 1; };
const click = el => el && el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));

setTimeout(() => {
  try {
    // 进入游戏
    const card = d.querySelector('.regionCard');
    if (card) click(card);
    ok($('mainScreen') && !$('mainScreen').classList.contains('hidden'), '进入主界面');

    // 主界面：天气切换按钮移除、保留天气徽标
    ok(!$('changeWeather'), '换天气按钮已移除');
    ok(!!$('weatherBadge'), '天气徽标保留');

    // 通过调试钩子拿到 RPG 接口
    const R = w.__rpg;
    ok(!!R, 'RPG 调试接口可用');
    if (!R) { dump(); return; }

    // 打开幻兽详情（底部幻兽 → 二级菜单「幻兽」→ 幻兽栏 → 属性）
    click(d.querySelector('#rpgFnBar [data-fn="pet"]'));
    click(d.querySelector('#rpgPetMenu [data-pm="pet"]'));
    const petName = d.querySelector('#rpgPanel .rpg-name[data-detail]');
    if (petName) click(petName);
    ok($('rpgDetail') && !$('rpgDetail').classList.contains('hidden'), '打开幻兽详情面板');

    // 加点 UI：无预览按钮、有确定加点、预览文字为绿色
    ok(!$('rpgPreviewBtn'), '预览按钮已移除');
    ok(!!$('rpgAllocConfirm'), '确定加点按钮存在');
    const acts = d.querySelector('.rpg-acts');
    ok(acts && w.getComputedStyle(acts).flexDirection === 'column', '加点按钮纵向排列');

    // 新：加点公式验证（回归梦幻官方：力量只加伤害不加血；魔力加魔法+灵力；法防=灵力；种族式转化率）
    if (R.debugStat) {
      const ZERO = { body:0, magic:0, strength:0, stamina:0, agile:0 };
      const base = R.debugStat(30, 3, 'cai_shui', Object.assign({}, ZERO)); // 水生=魔法型
      const strX = R.debugStat(30, 3, 'cai_shui', Object.assign({}, ZERO, { strength: 10 }));
      const magX = R.debugStat(30, 3, 'cai_shui', Object.assign({}, ZERO, { magic: 10 }));
      const bodyX = R.debugStat(30, 3, 'cai_shui', Object.assign({}, ZERO, { body: 10 }));
      ok(strX.atk > base.atk, '力量↑ → 伤害↑（' + base.atk + '→' + strX.atk + '）');
      ok(strX.maxHp === base.maxHp, '力量↑ → 气血不变（梦幻力量不加血）：' + base.maxHp + '=' + strX.maxHp);
      ok(magX.spi > base.spi, '魔力↑ → 灵力↑（' + base.spi + '→' + magX.spi + '）');
      ok(magX.mp > base.mp, '魔力↑ → 魔法值↑（' + base.mp + '→' + magX.mp + '）');
      ok(magX.fdef === magX.spi, '法防 = 灵力（1灵力=1法伤+1法防）：' + magX.fdef + '=' + magX.spi);
      ok(bodyX.maxHp > base.maxHp, '体质↑ → 气血↑（' + base.maxHp + '→' + bodyX.maxHp + '）');
      ok(strX.mp === base.mp, '力量↑ → 魔法不变（力量不加蓝）：' + base.mp + '=' + strX.mp);
      // 种族式转化率：同样 10 点力量，物理型(leap/蟋蟀)伤害增幅 > 魔法型(水生)
      const physBase = R.debugStat(30, 3, 'xishuai', Object.assign({}, ZERO));
      const physStr = R.debugStat(30, 3, 'xishuai', Object.assign({}, ZERO, { strength: 10 }));
      const magicAtkGain = strX.atk - base.atk, physAtkGain = physStr.atk - physBase.atk;
      ok(physAtkGain > magicAtkGain, '种族式：物理型伤害转化率 > 魔法型（' + physAtkGain + ' > ' + magicAtkGain + '）');
      // 灵力系数全类型一致：同样 10 点魔力，物理型与魔法型灵力增幅相同
      const physMag = R.debugStat(30, 3, 'xishuai', Object.assign({}, ZERO, { magic: 10 }));
      const magicSpiGain = magX.spi - base.spi, physSpiGain = physMag.spi - physBase.spi;
      ok(magicSpiGain === physSpiGain, '灵力系数全类型一致（魔法型' + magicSpiGain + ' = 物理型' + physSpiGain + '）');
      ok(base.type === 'magic' && physBase.type === 'physical', '类型识别：水生=魔法型 / 蟋蟀=物理型');
    }

    // 新：幻兽类型标签 + 五行角标 + 法防真实数值
    ok(!!d.querySelector('.pv-type'), '头像有幻兽类型角标（魔法/物理/防御）');
    const wx = d.querySelector('.pv-wuxing');
    ok(wx && ['金','木','水','火','土','光','暗'].includes(wx.textContent.trim()), '头像有五行角标');
    ok(!$('rpgRightWin').textContent.includes('五行'), '资质区已去掉五行行');
    ok(!d.querySelector('.rpg-qline .qn')?.textContent.includes('五行'), '资质条无五行项');

    // 三个装备格存在；初始空槽显示问号
    const slots = d.querySelectorAll('[data-eqslot]');
    ok(slots.length === 3, '三个装备格（力量/防御/速度）存在');
    ok(!!d.querySelector('.rpg-eqslot.empty .eq-q'), '初始空装备格显示问号');
    // 点力量装备格 → 背包式装备框打开（5×3 网格 + 槽位tab + 翻页，无打造按钮）
    click(d.querySelector('[data-eqslot="str"]'));
    ok($('rpgEqPanel') && !$('rpgEqPanel').classList.contains('hidden'), '点装备格打开装备背包框');
    ok(d.querySelectorAll('#rpgEqPanel [data-eqtab]').length === 3, '装备框有3个槽位tab');
    ok(d.querySelectorAll('#rpgEqPanel .eq-grid-cell').length === 15, '装备框是5×3共15格');
    ok(!!d.querySelector('#rpgEqPanel .eq-pager'), '装备框有翻页控件');
    ok(d.querySelectorAll('[data-forge]').length === 0, '装备格内不再有打造按钮');
    // 切到防御 tab，选中态跟随，且面板保持打开（不误关闭）
    click(d.querySelector('[data-eqtab="def"]'));
    ok(d.querySelector('[data-eqtab="def"]').classList.contains('on'), '点防御tab切换高亮');
    ok(!$('rpgEqPanel').classList.contains('hidden'), '切tab后面板保持打开(不误关闭)');

    // 穿脱完整流程：造一件力量装 → 点格子进详情 → 穿上 → 面板不关闭且已装备 → 脱下
    if (R.debugMakeGear) {
      R.debugMakeGear('str', 1);
      click(d.querySelector('[data-eqtab="str"]'));
      const gearCell = d.querySelector('#rpgEqPanel .eq-grid-cell[data-eqdetail]');
      ok(!!gearCell, '装备网格里有可点的装备格');
      click(gearCell);
      ok(!!$('eqWearBtn'), '点装备进详情，出现「穿上」按钮');
      click($('eqWearBtn'));
      ok(!$('rpgEqPanel').classList.contains('hidden'), '点穿上后装备面板保持打开(不误关闭)');
      const st1 = R.getState();
      const wornPet = st1.pets.find(p => (p.equips && p.equips.str));
      ok(!!wornPet, '穿戴成功：幻兽 str 槽位已有装备');
      // 已穿戴后详情应显示「脱下」
      click(d.querySelector('#rpgEqPanel .eq-grid-cell[data-eqdetail]'));
      if ($('eqUnequipBtn')) {
        click($('eqUnequipBtn'));
        const st2 = R.getState();
        const stillWorn = st2.pets.find(p => (p.equips && p.equips.str));
        ok(!stillWorn, '脱下成功：幻兽 str 槽位已清空');
        ok(!$('rpgEqPanel').classList.contains('hidden'), '脱下后装备面板保持打开');
      }
    }
    click($('rpgEqClose'));
    ok($('rpgEqPanel').classList.contains('hidden'), '点×关闭装备面板');

    // 打造入口在背包面板
    click(d.querySelector('#rpgFnBar [data-fn="bag"]'));
    ok($('rpgBag') && !$('rpgBag').classList.contains('hidden'), '打开背包面板');
    ok(!!$('rpgForgeEntry'), '背包有装备打造入口');

    // 新：背包顶部 4 个标签 + 分页
    ok(d.querySelectorAll('#rpgBag [data-bagtab]').length === 4, '背包有 4 个标签(全部/物品/装备/材料)');
    ok(!!d.querySelector('#rpgBag [data-bagtab="all"].on'), '默认选中「全部」标签');
    ok(!!d.querySelector('#rpgBag .rpg-bag-pager [data-bagpage]'), '背包有翻页控件');
    // 自动排列整合：不产生虚线空格，所有格子都有实际物品
    ok(d.querySelectorAll('#rpgBag .rpg-cell.empty').length === 0, '背包无虚线空格(自动排列整合)');
    const allCells = d.querySelectorAll('#rpgBag [data-btype]');
    ok(allCells.length > 0 && Array.from(allCells).every(c => c.classList.contains('has')), '「全部」页每格都有物品，无空位');
    // 切到「材料」标签 → 注入材料后按品阶独立成格，仍无空格
    click(d.querySelector('#rpgBag [data-bagtab="mat"]'));
    if (R.debugGiveEquip) {
      R.debugGiveEquip('book', 1, 3); R.debugGiveEquip('mat', 1, 6); R.debugGiveEquip('mat', 3, 2);
      ok(!!d.querySelector('#rpgBag [data-bkey="book1"]'), '有一阶装备书独立格');
      ok(!!d.querySelector('#rpgBag [data-bkey="mat1"]'), '有一阶材料独立格');
      ok(d.querySelectorAll('#rpgBag [data-btype]').length === 3, '材料页只显示实际持有的3种，无空位');
      ok(d.querySelectorAll('#rpgBag .rpg-cell.empty').length === 0, '材料页也无空格');
    }
    // 切回全部
    click(d.querySelector('#rpgBag [data-bagtab="all"]'));

    click($('rpgForgeEntry'));
    ok($('rpgForgePanel') && !$('rpgForgePanel').classList.contains('hidden'), '背包打开打造面板');
    ok(d.querySelectorAll('#rpgForgePanel [data-forge]').length === 7, '打造面板有 7 个品阶');
    ok(d.querySelectorAll('#rpgForgePanel [data-fslot]').length === 3, '打造面板有 3 个槽位选择');
    ok($('rpgForgePanel').textContent.includes('/1') && $('rpgForgePanel').textContent.includes('体力'), '打造面板显示拥有/需求数量与体力');
    click($('rpgForgeClose'));

    // 道具详情独立浮框：点技能书弹浮框，不是 toast
    const bookCell = d.querySelector('#rpgBag [data-btype="item"][data-bkey="book"]');
    click(bookCell);
    ok($('rpgItemTip') && !$('rpgItemTip').classList.contains('hidden'), '点技能书弹独立详情浮框');
    ok($('rpgItemTipBody').textContent.includes('技能书'), '浮框显示技能书详情');
    click($('rpgItemTipClose'));
    ok($('rpgItemTip').classList.contains('hidden'), '浮框可关闭');

    // 打开商店 → 神秘商店存在且有 4 件商品、倒计时
    click(d.querySelector('#rpgFnBar [data-fn="shop"]'));
    ok($('rpgShop') && !$('rpgShop').classList.contains('hidden'), '打开商店面板');
    ok(!!d.querySelector('.rpg-mystery'), '神秘商店区块存在');
    ok(d.querySelectorAll('[data-mbuy]').length === 4, '神秘商店 4 件商品');
    ok(!!$('rpgMysteryCd'), '神秘商店刷新倒计时存在');

    // 体力药在普通商店
    ok(!!d.querySelector('[data-buy="energy"]'), '商店售卖体力药');

    // 人物面板显示体力
    click(d.querySelector('#rpgFnBar [data-fn="hero"]'));
    const heroTxt = $('rpgHero').textContent;
    ok(heroTxt.includes('体力') && heroTxt.includes('100/100'), '人物面板显示体力 100/100');

    dump();
  } catch (e) {
    console.log('❌ 测试异常: ' + e.stack);
    process.exitCode = 1;
    dump();
  }
  function dump() {
    // 过滤 jsdom 无法模拟 WebGL 的已知噪音，只看与业务代码相关的错误
    const noise = /createVertexArrayOES|applyMatrix4|flatShading|highp not supported|reading '3'/;
    const real = errors.filter(e => !noise.test(e));
    console.log('\n业务相关运行时错误数: ' + real.length + '（已过滤 ' + (errors.length - real.length) + ' 条 WebGL stub 噪音）');
    real.slice(0, 10).forEach(e => console.log('  ⚠ ' + e));
    if (real.length) process.exitCode = 1;
    process.exit(process.exitCode || 0);
  }
}, 800);
