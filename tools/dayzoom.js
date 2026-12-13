const puppeteer=require('puppeteer-core');const path=require('path');
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE='file:///'+path.resolve(__dirname,'../index.html').replace(/\\/g,'/');
(async()=>{
const b=await puppeteer.launch({executablePath:EDGE,headless:'new',args:['--no-sandbox','--disable-gpu'],defaultViewport:{width:430,height:900,deviceScaleFactor:2}});
const p=await b.newPage();
p.on('pageerror',e=>console.log('ERR',e.message));
await p.evaluateOnNewDocument(()=>{localStorage.setItem('yangchongji_save_v4',JSON.stringify({region:'shui',coin:999,codex:{},timeBase:Date.now()-(11*60/8)*1000,weather:'sun',weatherEnd:Date.now()+86400000,farm:[{id:null,level:1,at:0},{id:null,level:1,at:0}],slots:2,newIds:[],unlocked:{chitang:true,guanmu:true}}));});
await p.goto(FILE,{waitUntil:'load'});
await new Promise(r=>setTimeout(r,900));
const args=process.argv.slice(2);
await p.evaluate((tx,ty,w)=>{cam.w=w;fitCam();panTo(tx*16,ty*16,false);},Number(args[0]||26),Number(args[1]||22),Number(args[2]||150));
await new Promise(r=>setTimeout(r,500));
const el=await p.$('#scene');await el.screenshot({path:path.resolve(__dirname,'../.shots/dayzoom.png')});
await b.close();console.log('ok');})();
