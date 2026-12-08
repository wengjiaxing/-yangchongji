const puppeteer=require('puppeteer-core');const path=require('path');
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE='file:///'+path.resolve(__dirname,'../index.html').replace(/\\/g,'/');
(async()=>{
const b=await puppeteer.launch({executablePath:EDGE,headless:'new',args:['--no-sandbox','--disable-gpu'],defaultViewport:{width:430,height:900}});
const p=await b.newPage();
p.on('pageerror',e=>console.log('ERR',e.message));
p.on('console',m=>console.log('LOG',m.type(),m.text()));
await p.evaluateOnNewDocument(()=>{localStorage.setItem('yangchongji_save_v4',JSON.stringify({region:'shui',coin:999,codex:{},timeBase:Date.now(),weather:'sun',weatherEnd:Date.now()+86400000,farm:[{id:null,level:1,at:0},{id:null,level:1,at:0}],slots:2,newIds:[],unlocked:{chitang:true,guanmu:true}}));});
await p.goto(FILE,{waitUntil:'load'});
await new Promise(r=>setTimeout(r,1000));
console.log(await p.evaluate(()=>({
  canvas: !!document.getElementById('mapCanvas'),
  cw: document.getElementById('mapCanvas')?.width,
  pins: document.querySelectorAll('.pin').length,
  cam: {x:cam.x,y:cam.y,w:cam.w,h:cam.h},
  chipHasOnclick: !!document.querySelector('.areaChip')?.onclick,
  applyCamFn: String(window.applyCam).slice(0,60),
  openSpotFn: String(window.openSpot).slice(0,60)
})));
await p.evaluate(()=>{document.querySelector('.areaChip[data-area="town"]').click();});
await new Promise(r=>setTimeout(r,600));
console.log('after click', await p.evaluate(()=>({x:cam.x,y:cam.y})));
console.log('openSpot test', await p.evaluate(()=>{ try{ openSpot('caiyuan'); return document.getElementById('spotView').className; }catch(e){ return 'ERR '+e.message; } }));
await new Promise(r=>setTimeout(r,600));
console.log('sv canvas', await p.evaluate(()=>({c:!!document.getElementById('svCanvas'), w:document.getElementById('svCanvas')?.width})));
await b.close();})();
