const puppeteer=require('puppeteer-core');const path=require('path');
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE='file:///'+path.resolve(__dirname,'../index.html').replace(/\\/g,'/');
const OUT=path.resolve(__dirname,'../.shots');
const log=(k,v)=>console.log((v?'✅':'❌')+' '+k);
(async()=>{
const b=await puppeteer.launch({executablePath:EDGE,headless:'new',args:['--no-sandbox','--disable-gpu'],defaultViewport:{width:430,height:932}});
const p=await b.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(e.message));
await p.evaluateOnNewDocument(()=>{localStorage.setItem('yangchongji_save_v4',JSON.stringify({region:'shui',coin:999,codex:{},timeBase:Date.now()-(11*60/8)*1000,weather:'sun',weatherEnd:Date.now()+86400000,farm:[{id:null,level:1,at:0},{id:null,level:1,at:0}],slots:2,newIds:[],unlocked:{chitang:true,guanmu:true}}));});
await p.goto(FILE,{waitUntil:'load'}); await new Promise(r=>setTimeout(r,1000));

// 1. 四个区域按钮
for(const area of ['town','farm','wild','bamboo','village']){
  const before=await p.evaluate(()=>cam.x+cam.y);
  const el=await p.$(`.areaChip[data-area="${area}"]`); const bb=await el.boundingBox();
  await p.mouse.click(bb.x+bb.width/2,bb.y+bb.height/2);
  await new Promise(r=>setTimeout(r,700));
  const after=await p.evaluate(()=>cam.x+cam.y);
  log('区域按钮 '+area, Math.abs(after-before)>15);
}
// 2. 缩放
const z0=await p.evaluate(()=>cam.w);
await p.click('#zoomIn'); await new Promise(r=>setTimeout(r,300));
const z1=await p.evaluate(()=>cam.w);
log('放大按钮', z1<z0-5);
await p.click('#zoomOut'); await new Promise(r=>setTimeout(r,300));
// 3. 拖拽
await p.evaluate(()=>panTo(AREAS.village.x,AREAS.village.y,false)); await new Promise(r=>setTimeout(r,300));
const c0=await p.evaluate(()=>({x:cam.x,y:cam.y}));
await p.mouse.move(215,300); await p.mouse.down();
await p.mouse.move(150,240,{steps:8}); await p.mouse.up();
await new Promise(r=>setTimeout(r,300));
const c1=await p.evaluate(()=>({x:cam.x,y:cam.y}));
log('拖拽地图', Math.abs(c1.x-c0.x)>20);
// 4. 每个采集点
for(const id of ['caiyuan','daotian','laoqiang','chitang','guanmu']){
  await p.evaluate((id)=>{const sp=CONFIG.spots.find(x=>x.id===id); panTo(sp.pos.x,sp.pos.y,false);},id);
  await new Promise(r=>setTimeout(r,400));
  const pin=await p.$(`.pin[data-s="${id}"]`);
  if(!pin){log('pin存在 '+id,false);continue;}
  const bb=await pin.boundingBox();
  if(!bb){log('pin可见 '+id,false);continue;}
  await p.mouse.click(bb.x+bb.width/2,bb.y+bb.height/2);
  await new Promise(r=>setTimeout(r,600));
  const ok=await p.evaluate(()=>document.getElementById('spotView').classList.contains('show'));
  log('打开采集点 '+id, ok);
  await p.evaluate(()=>closeSpot()); await new Promise(r=>setTimeout(r,300));
}
// 截图：镇 / 夜 / 子场景
await p.evaluate(()=>panTo(AREAS.town.x,AREAS.town.y,false)); await new Promise(r=>setTimeout(r,500));
await (await p.$('#scene')).screenshot({path:path.join(OUT,'final-town.png')});
await p.evaluate(()=>panTo(AREAS.farm.x,AREAS.farm.y,false)); await new Promise(r=>setTimeout(r,500));
await (await p.$('#scene')).screenshot({path:path.join(OUT,'final-farm.png')});
await p.evaluate(()=>panTo(AREAS.bamboo.x,AREAS.bamboo.y,false)); await new Promise(r=>setTimeout(r,500));
await (await p.$('#scene')).screenshot({path:path.join(OUT,'final-bamboo.png')});
await p.evaluate(()=>openSpot('chitang')); await new Promise(r=>setTimeout(r,900));
await (await p.$('#scene')).screenshot({path:path.join(OUT,'final-spot-chitang.png')});
console.log('运行期错误:', errs.length, errs.slice(0,3));
await b.close();})();
