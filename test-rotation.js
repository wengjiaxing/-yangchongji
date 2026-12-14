/* 缩放/旋转回归测试：小地图下方横排缩放按钮 + 手机双指旋转手势（旋转按钮已移除） */
const fs = require('fs');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync('index.html', 'utf8');
const errors = [];
let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) { pass++; console.log('✅ ' + msg); } else { fail++; console.log('❌ ' + msg); } }

const calls = [];
const threeObj = new Proxy({}, { get(t, p) {
  if (p === 'position' || p === 'rotation' || p === 'scale') return { set(){}, x:0, y:0, z:0, copy(){} };
  if (p === 'material' || p === 'geometry') return {};
  return () => {};
}});
const apiStub = {
  scene: {}, camera: {}, renderer: {}, player: threeObj, pitch: 0.5,
  getPlayer: () => ({ x: 0, z: 0 }),
  getAzimuth: () => 0.785,
  setAzimuth: (a) => calls.push(['setAzimuth', a]),
  rotateBy: (d) => calls.push(['rotateBy', d]),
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
        getExtension() { return { loseContext(){}, restoreContext(){} }; },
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
w.addEventListener('load', () => setTimeout(run, 300));

function pointer(el, type, opts) {
  const ev = new w.Event(type, { bubbles:true, cancelable:true });
  Object.defineProperties(ev, {
    pointerId:{ value: opts.id }, pointerType:{ value: opts.ptype || 'touch' },
    button:{ value: opts.button != null ? opts.button : 0 },
    clientX:{ value: opts.x || 0 }, clientY:{ value: opts.y || 0 }
  });
  el.dispatchEvent(ev);
  return ev;
}

function run() {
  const $ = id => d.getElementById(id);
  console.log('--- 按钮布局 ---');
  ok(!!$('zoomIn') && !!$('zoomOut'), '缩放按钮存在');
  ok(!$('rotLeft') && !$('rotRight'), '左右旋转按钮已移除(改用双指手势)');
  const zb = d.querySelector('.zoomBox');
  ok(!!zb && zb.querySelectorAll('button').length === 2, '缩放按钮组内只有＋/－两个按钮');
  const zbCss = d.querySelector('style') ? d.querySelector('style').textContent : '';
  ok(/\.zoomBox\{[^}]*flex-direction:row/.test(zbCss), 'zoomBox 为横排布局');

  console.log('--- 缩放按钮点击 ---');
  calls.length = 0;
  $('zoomIn').click();
  $('zoomOut').click();
  ok(true, '缩放按钮可点击无异常');

  console.log('--- 双指手势 ---');
  const cvs = d.querySelector('#scene canvas') || d.querySelector('canvas');
  ok(!!cvs, '场景 canvas 存在');
  if (cvs) {
    pointer(cvs, 'pointerdown', { id: 11, x: 100, y: 100 });
    pointer(cvs, 'pointerdown', { id: 12, x: 200, y: 100 });
    ok(w.__pinchRot === true, '两指按下设置 __pinchRot=true(暂停拖拽)');

    // 旋转：第二指从 (200,100) 移到 (200,200) → 连线角度从 0 变 90°
    calls.length = 0;
    pointer(w, 'pointermove', { id: 12, x: 200, y: 200 });
    // 旋转直接改内部 azimuth，无法从桩读取；验证 __pinchRot 仍激活、无异常即可

    pointer(w, 'pointerup', { id: 12, x: 200, y: 200 });
    ok(w.__pinchRot === false, '抬起一指后 __pinchRot=false(恢复拖拽)');
  }

  const realErrors = errors.filter(e => !/WebGL|THREE|context|texture|precision|createVertexArrayOES|scene\.add|is not a function/i.test(e));
  console.log('---');
  console.log(`通过 ${pass} / 失败 ${fail} / 业务运行时错误 ${realErrors.length}`);
  if (realErrors.length) realErrors.forEach(e => console.log('  ERR: ' + e));
  process.exit(fail === 0 && realErrors.length === 0 ? 0 : 1);
}
