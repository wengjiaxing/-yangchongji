const puppeteer=require('puppeteer-core');const path=require('path');
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE='file:///'+path.resolve(__dirname,'../index.html').replace(/\\/g,'/');
(async()=>{
const b=await puppeteer.launch({executablePath:EDGE,headless:'new',args:['--no-sandbox','--disable-gpu'],defaultViewport:{width:430,height:900}});
const p=await b.newPage();
p.on('pageerror',e=>console.log('ERR',e.message));
await p.evaluateOnNewDocument(()=>{localStorage.setItem('yangchongji_save_v4',JSON.stringify({region:'shui',coin:999,codex:{},timeBase:Date.now(),weather:'sun',weatherEnd:Date.now()+86400000,farm:[{id:null,level:1,at:0},{id:null,level:1,at:0}],slots:2,newIds:[],unlocked:{chitang:true,guanmu:true}}));});
await p.goto(FILE,{waitUntil:'load'});
await new Promise(r=>setTimeout(r,900));
await p.evaluate(()=>{panTo(AREAS.village.x,AREAS.village.y,false);});
await new Promise(r=>setTimeout(r,500));
const info=await p.evaluate(()=>{
  const el=document.querySelector('.pin[data-s="caiyuan"]');
  const r=el.getBoundingClientRect();
  const cx=r.x+r.width/2, cy=r.y+r.height/2;
  const top=document.elementFromPoint(cx,cy);
  return {rect:{x:r.x,y:r.y,w:r.width,h:r.height},display:getComputedStyle(el).display,
    topEl: top? top.className+'|'+top.tagName : 'none',
    sceneRect: document.getElementById('scene').getBoundingClientRect().toJSON()};
});
console.log(info);
const box=await (await p.$('.pin[data-s="caiyuan"]')).boundingBox();
await p.mouse.click(box.x+box.width/2, box.y+box.height/2);
await new Promise(r=>setTimeout(r,800));
console.log('after', await p.evaluate(()=>({show:document.getElementById('spotView').className, tab:document.querySelector('.tab.active')?.dataset.t})));
await b.close();})();
