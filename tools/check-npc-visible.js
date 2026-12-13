const puppeteer = require('puppeteer-core');
const path = require('path');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE = 'file:///'+path.resolve('index.html').replace(/\\/g,'/');
(async()=>{
  const b = await puppeteer.launch({executablePath:EDGE,headless:'new',
    args:['--no-sandbox','--disable-gpu','--allow-file-access-from-files'],
    defaultViewport:{width:430,height:900}});
  const p = await b.newPage();
  await p.evaluateOnNewDocument(()=>{
    localStorage.setItem('yangchongji_save_v4', JSON.stringify({
      region:'shui',coin:999,codex:{},timeBase:Date.now()-90000,
      weather:'sun',weatherEnd:Date.now()+86400000,
      farm:[],slots:2,newIds:[],unlocked:{}
    }));
  });
  await p.goto(FILE,{waitUntil:'load'});
  await new Promise(r=>setTimeout(r,1000));
  // panTo 设置相机焦点，直接对准 NPC 群坐标 (468~564, 720~820)
  await p.evaluate(()=>panTo(500,770,false));
  await new Promise(r=>setTimeout(r,600));
  const st = await p.evaluate(()=>{
    const e3=window.__scene3d;
    return {
      camPos:[Math.round(e3.camera.position.x),Math.round(e3.camera.position.z)],
      npc:['npc1','npc2','npc3'].map((id,i)=>{
        const el=document.getElementById(id), n=NPCS[i];
        return {id,world:[Math.round(n.x),Math.round(n.y)],
          d:el.style.display,l:Math.round(parseFloat(el.style.left)||0),t:Math.round(parseFloat(el.style.top)||0)};
      })
    };
  });
  console.log(JSON.stringify(st));
  await p.screenshot({path:'.shots/npc-visible.png'});
  await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
