/* 诊断：镜头拉高发白 + NPC 跟着 UI 飘 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE = 'file:///'+path.resolve('index.html').replace(/\\/g,'/');

(async()=>{
  const b = await puppeteer.launch({executablePath:EDGE, headless:'new',
    args:['--no-sandbox','--disable-gpu','--allow-file-access-from-files'],
    defaultViewport:{width:430,height:900}});
  const p = await b.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.evaluateOnNewDocument(()=>{
    localStorage.setItem('yangchongji_save_v4', JSON.stringify({
      region:'shui',coin:999,codex:{},timeBase:Date.now(),
      weather:'sun',weatherEnd:Date.now()+86400000,
      farm:[],slots:2,newIds:[],unlocked:{}
    }));
  });
  await p.goto(FILE,{waitUntil:'load'});
  await new Promise(r=>setTimeout(r,1000));

  // 初始态
  const s0 = await p.evaluate(()=>{
    const s=window.__scene3d, f=s.scene.fog;
    return {camW:+cam.w.toFixed(1), fogNear:f?f.near:null, fogFar:f?f.far:null,
      camPos:[Math.round(s.camera.position.x),Math.round(s.camera.position.y),Math.round(s.camera.position.z)]};
  });
  console.log('INIT',JSON.stringify(s0));
  await p.screenshot({path:'.shots/cam-normal.png'});

  // 拉高：连续 zoomOut
  for(let i=0;i<6;i++){ await p.evaluate(()=>zoomBy(1.16)); await new Promise(r=>setTimeout(r,80)); }
  const s1 = await p.evaluate(()=>{
    const s=window.__scene3d, f=s.scene.fog;
    return {camW:+cam.w.toFixed(1), fogNear:f?f.near:null, fogFar:f?f.far:null,
      camPos:[Math.round(s.camera.position.x),Math.round(s.camera.position.y),Math.round(s.camera.position.z)]};
  });
  console.log('ZOOMED',JSON.stringify(s1));
  await p.screenshot({path:'.shots/cam-high.png'});

  // NPC：DOM 实际位置 vs 3D 投影应有位置
  const npc = await p.evaluate(()=>{
    const s=window.__scene3d, cam3=s.camera, r=scene.getBoundingClientRect();
    const out=[];
    ['npc1','npc2','npc3'].forEach((id,i)=>{
      const el=document.getElementById(id), n=NPCS[i];
      const _v=new THREE.Vector3(n.x,14,n.y).project(cam3);
      const wantX=Math.round((_v.x*.5+.5)*r.width), wantY=Math.round((-_v.y*.5+.5)*r.height);
      out.push({id, display:el.style.display,
        dom:[Math.round(parseFloat(el.style.left)||0),Math.round(parseFloat(el.style.top)||0)],
        want:[wantX,wantY], dz:+_v.z.toFixed(3),
        world:[Math.round(n.x),Math.round(n.y)]});
    });
    return out;
  });
  console.log('NPC',JSON.stringify(npc,null,1));
  console.log('ERRORS',errs.length,errs.join('|'));
  await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
