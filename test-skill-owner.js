/* 技能归属规则回归测试：主动技能按系别 elem 只能在对应类型幻兽身上 */
const fs = require('fs');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync('index.html', 'utf8');
const errors = [];
let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) { pass++; console.log('✅ ' + msg); } else { fail++; console.log('❌ ' + msg); } }

const threeObj = new Proxy({}, { get(t, p) {
  if (p === 'position' || p === 'rotation' || p === 'scale') return { set(){}, x:0, y:0, z:0, copy(){} };
  if (p === 'material' || p === 'geometry') return {};
  return () => {};
}});
const apiStub = {
  scene: {}, camera: {}, renderer: {}, player: threeObj, pitch: 0.5,
  getPlayer: () => ({ x: 0, z: 0 }),
  getAzimuth: () => 0.785, setAzimuth(){}, rotateBy(){},
  beginDrag(){}, dragTo(){ return true; }, endDrag(){},
  moveTo(){}, setStick(){}, stopStick(){},
};

const dom = new JSDOM(html, {
  url: 'http://localhost/?quick=1',
  runScripts: 'dangerously', pretendToBeVisual: true,
  beforeParse(window) {
    window.confirm = () => true;
    window.HTMLElement.prototype.scrollIntoView = () => {};
    let scene3dVal = apiStub;
    Object.defineProperty(window, '__scene3d', {
      configurable: true, get: () => scene3dVal,
      set: (v) => { if (!v || typeof v !== 'object' || !v.scene) scene3dVal = apiStub; }
    });
    window.__scene2 = { cam: { x:0,y:0,w:400,h:420,minW:300,maxW:760 }, WPX:1408, HPX:960, is3D:true };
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
        getImageData(){return{data:[]}}, putImageData(){}, canvas: canvasEl
      }, { get(t,p){ if(p in t) return t[p]; return ()=>{}; }, set(){ return true; } });
      const special = {
        getParameter(p) {
          if (p === 3379 || p === 34930 || p === 35660 || p === 35661 || p === 36347) return 8192;
          if (p === 7938) return 'WebGL 1.0';
          if (p === 35724) return 'WebGL GLSL ES 1.0';
          return 4;
        },
        getShaderPrecisionFormat() { return { rangeMin: 127, rangeMax: 127, precision: 23 }; },
        getExtension(name) {
          if (name === 'OES_vertex_array_object') return { createVertexArrayOES(){return{};}, bindVertexArrayOES(){}, deleteVertexArrayOES(){}, isVertexArrayOES(){return true;} };
          return { loseContext(){}, restoreContext(){} };
        },
        getProgramParameter() { return true; }, getShaderParameter() { return true; },
        getProgramInfoLog() { return ''; }, getShaderInfoLog() { return ''; },
        createShader() { return {}; }, createProgram() { return {}; },
        getUniformLocation() { return {}; }, getAttribLocation() { return 0; },
        getActiveUniform() { return { name:'u', size:1, type:0 }; },
        getActiveAttrib() { return { name:'a', size:1, type:0 }; },
        createVertexArrayOES() { return {}; }, bindVertexArrayOES() {},
        isContextLost() { return false; }
      };
      return new Proxy({}, {
        get(t, prop) {
          if (prop === 'canvas') return canvasEl;
          if (prop in special) return special[prop];
          if (typeof prop === 'string' && /^[A-Z0-9_]+$/.test(prop)) return 0;
          return generic();
        }
      });
    };
    window.addEventListener('error', e => { errors.push(e.message); });
  }
});

const w = dom.window, d = w.document;
w.addEventListener('load', () => setTimeout(run, 800));

function run() {
  try {
    const R = w.__rpg && w.__rpg.debugSkillRule ? w.__rpg.debugSkillRule() : null;
    ok(!!R, 'debugSkillRule 接口可用');
    if (!R) { console.log('\n通过 ' + pass + ' / 失败 ' + fail); process.exit(1); }

    console.log('\n--- 技能归属类型映射 ---');
    const byId = {}; R.skills.forEach(s => byId[s.id] = s);
    // 被动技能 → 通用 null
    ['strong','agility','armor','vigor','focus'].forEach(id => {
      ok(byId[id] && byId[id].owner === null, '被动技能 ' + id + ' 通用(owner=null)');
    });
    // 按 elem 映射
    ok(byId.shell && byId.shell.owner === 'defense', '岩甲撞(shell) → 防御型');
    ok(byId.wing && byId.wing.owner === 'magic', '翅风(wind) → 魔法型');
    ok(byId.surf && byId.surf.owner === 'magic', '浪涌(water) → 魔法型');
    ok(byId.thunder && byId.thunder.owner === 'magic', '雷击(wind) → 魔法型');
    ok(byId.chirp && byId.chirp.owner === 'physical', '鸣震(leap) → 物理型');
    // 无 elem 按 type
    ok(byId.pounce && byId.pounce.owner === 'physical', '扑击(无elem/物理) → 物理型');
    ok(byId.crush && byId.crush.owner === 'physical', '碾压(无elem/物理) → 物理型');
    ok(byId.glow && byId.glow.owner === 'magic', '闪光(无elem/法术) → 魔法型');

    console.log('\n--- 幻兽系别 / 类型 / 初始技能 ---');
    const pt = {}; R.petTypes.forEach(p => pt[p.sid] = p);
    ok(pt.cai_shui && pt.cai_shui.type === 'magic', '菜粉蝶 → 魔法型');
    ok(pt.ting_shui && pt.ting_shui.type === 'magic', '红蜻蜓 → 魔法型');
    ok(pt.dujiao && pt.dujiao.type === 'defense', '独角仙 → 防御型');
    ok(pt.xishuai && pt.xishuai.type === 'physical', '蟋蟀 → 物理型');
    ok(pt.cai_shui && pt.cai_shui.initial === 'wing', '菜粉蝶初始技能=翅风(魔法型)');
    ok(pt.ting_shui && pt.ting_shui.initial === 'surf', '红蜻蜓初始技能=浪涌(水生魔法)');
    ok(pt.dujiao && pt.dujiao.initial === 'shell', '独角仙初始技能=岩甲撞(防御型)');
    ok(pt.xishuai && pt.xishuai.initial === 'pounce', '蟋蟀初始技能=扑击(物理型)');

    console.log('\n--- canPetLearn 交叉验证 ---');
    // 物理技能只能在物理幻兽
    ok(R.can('xishuai','pounce') === true, '物理型可学 扑击');
    ok(R.can('cai_shui','pounce') === false, '魔法型不可学 扑击(物理主动)');
    ok(R.can('dujiao','pounce') === false, '防御型不可学 扑击(物理主动)');
    // 法术/魔法技能只能在魔法幻兽
    ok(R.can('cai_shui','wing') === true, '魔法型可学 翅风');
    ok(R.can('xishuai','wing') === false, '物理型不可学 翅风(魔法主动)');
    ok(R.can('dujiao','wing') === false, '防御型不可学 翅风(魔法主动)');
    // 防御技能(岩甲撞)只能在防御幻兽
    ok(R.can('dujiao','shell') === true, '防御型可学 岩甲撞');
    ok(R.can('xishuai','shell') === false, '物理型不可学 岩甲撞(防御主动)');
    ok(R.can('cai_shui','shell') === false, '魔法型不可学 岩甲撞(防御主动)');
    // 被动技能任意类型可学
    ['xishuai','cai_shui','dujiao'].forEach(sid => {
      ok(R.can(sid,'armor') === true && R.can(sid,'focus') === true, sid + ' 可学被动(高级防御/凝神)');
    });

    console.log('\n通过 ' + pass + ' / 失败 ' + fail);
    const noise = /createVertexArrayOES|applyMatrix4|flatShading|highp not supported|reading '3'|h\[u\] is not a function|scene\.add is not a function/;
    const real = errors.filter(e => !noise.test(e));
    console.log('业务相关运行时错误数: ' + real.length);
    real.slice(0,8).forEach(e => console.log('  ⚠ ' + e));
    if (fail || real.length) process.exitCode = 1;
    process.exit(process.exitCode || 0);
  } catch (e) {
    console.log('❌ 测试异常: ' + e.stack);
    process.exit(1);
  }
}
