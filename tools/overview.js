const puppeteer=require('puppeteer-core');const path=require('path');
(async()=>{
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox'],defaultViewport:{width:900,height:760}});
const p=await b.newPage();
await p.evaluateOnNewDocument(()=>localStorage.setItem('yangchongji_save_v4',JSON.stringify({region:'shui',coin:999,codex:{},timeBase:Date.now()-(12*60/8)*1000,weather:'sun',weatherEnd:Date.now()+86400000,farm:[{id:null,level:1,at:0},{id:null,level:1,at:0}],slots:2,newIds:[],unlocked:{chitang:true,guanmu:true}})));
await p.goto('file:///'+path.resolve(__dirname,'../index.html').replace(/\\/g,'/'),{waitUntil:'load'});
await new Promise(r=>setTimeout(r,900));
await p.evaluate(()=>{ cam.w=1350; fitCam(); cam.x=(WORLD.w-cam.w)/2; cam.y=(WORLD.h-cam.h)/2; clampCam(); applyCam(); });
await new Promise(r=>setTimeout(r,400));
const el=await p.$('#scene');
await el.screenshot({path:path.resolve(__dirname,'../.shots/overview.png')});
console.log('ok');
await b.close();})();
