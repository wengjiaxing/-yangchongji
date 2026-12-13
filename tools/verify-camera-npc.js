/* 验证：白天镜头拉高不发白 + NPC 钉在世界坐标 */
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
  // 白天：gameHour=12 → (now-timeBase)/1000*8 = 720 → timeBase = now-90000
  await p.evaluateOnNewDocument(()=>{
    localStorage.setItem('yangchongji_save_v4', JSON.stringify({
      region:'shui',coin:999,codex:{},timeBase:Date.now()-90000,
      weather:'sun',weatherEnd:Date.now()+86400000,
      farm:[],slots:2,newIds:[],unlocked:{}
    }));
  });
  await p.goto(FILE,{waitUntil:'load'});
  await new Promise(r=>setTimeout(r,1000));

  const hour = await p.evaluate(()=>+gameHour().toFixed(1));
  console.log('GAME HOUR', hour, hour>=5&&hour<19 ? '(DAY)':'(NIGHT!)');

  // 读取画布中心区域平均颜色（判断发白）
  async function centerColor(){
    return await p.evaluate(()=>{
      const c=document.querySelector('#scene canvas');
      const t=document.createElement('canvas'); t.width=40;t.height=40;
      const x=t.getContext('2d');
      x.drawImage(c, c.width/2-120, c.height/2-60, 240,120, 0,0,40,40);
      const d=x.getImageData(0,0,40,40).data;
      let r=0,g=0,bl=0,n=0;
      for(let i=0;i<d.length;i+=4){ r+=d[i];g+=d[i+1];bl+=d[i+2];n++; }
      return [Math.round(r/n),Math.round(g/n),Math.round(bl/n)];
    });
  }
  const fogInfo = ()=>p.evaluate(()=>{
    const s=window.__scene3d,f=s.scene.fog;
    return {camW:Math.round(cam.w), camDist:Math.round(cam.w*0.82),
      fogNear:Math.round(f.near), fogFar:Math.round(f.far), night:scene.classList.contains('isNight')};
  });

  const f0=await fogInfo(), c0=await centerColor();
  console.log('NORMAL', JSON.stringify(f0), 'centerRGB', c0);
  await p.screenshot({path:'.shots/cam-day-normal.png'});

  for(let i=0;i<6;i++){ await p.evaluate(()=>zoomBy(1.16)); await new Promise(r=>setTimeout(r,70)); }
  const f1=await fogInfo(), c1=await centerColor();
  console.log('ZOOMED', JSON.stringify(f1), 'centerRGB', c1);
  await p.screenshot({path:'.shots/cam-day-high.png'});

  // 发白判定：拉高后中心仍应是绿/土色（G 或 R 明显低于 B 不成立；白=三者都高且接近）
  function isWhitey(c){ const [r,g,bl]=c; return Math.min(r,g,bl)>190 && (Math.max(r,g,bl)-Math.min(r,g,bl))<40; }
  console.log('WHITEY normal=',isWhitey(c0),' zoomed=',isWhitey(c1));

  // NPC：DOM 位置 vs 3D 投影（覆盖后应一致），拖动后仍钉住
  const npcCheck = ()=>p.evaluate(()=>{
    const s=window.__scene3d, cam3=s.camera, r=scene.getBoundingClientRect();
    return ['npc1','npc2','npc3'].map((id,i)=>{
      const el=document.getElementById(id), n=NPCS[i];
      const v=new THREE.Vector3(n.x,18,n.y).project(cam3);
      const wantX=Math.round((v.x*.5+.5)*r.width), wantY=Math.round((-v.y*.5+.5)*r.height);
      const domX=Math.round(parseFloat(el.style.left)||0), domY=Math.round(parseFloat(el.style.top)||0);
      return {id,dom:[domX,domY],want:[wantX,wantY],dx:Math.abs(domX-wantX),dy:Math.abs(domY-wantY),display:el.style.display};
    });
  });
  // 回到正常缩放再看 NPC
  for(let i=0;i<6;i++){ await p.evaluate(()=>zoomBy(0.86)); await new Promise(r=>setTimeout(r,50)); }
  await new Promise(r=>setTimeout(r,150));
  console.log('NPC INIT', JSON.stringify(await npcCheck()));
  await p.evaluate(()=>panTo(470*1,772*1,false)); await new Promise(r=>setTimeout(r,250));
  console.log('NPC PAN ', JSON.stringify(await npcCheck()));
  console.log('ERRORS', errs.length, errs.join('|'));
  await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
