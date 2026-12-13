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
const args=process.argv.slice(2);
const tx=Number(args[0]||24), ty=Number(args[1]||23), w=Number(args[2]||170);
await p.evaluate((tx,ty,w)=>{cam.w=w;fitCam();panTo(tx*16,ty*16,false);},tx,ty,w);
await new Promise(r=>setTimeout(r,500));
const el=await p.$('#scene');await el.screenshot({path:path.resolve(__dirname,'../.shots/zoom.png')});
await b.close();console.log('done');})();
