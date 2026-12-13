const puppeteer=require('puppeteer-core'),fs=require('fs'),path=require('path');
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE='file:///'+path.resolve(__dirname,'../index.html').replace(/\\/g,'/');
(async()=>{
const b=await puppeteer.launch({executablePath:EDGE,headless:'new',args:['--no-sandbox','--disable-gpu'],defaultViewport:{width:430,height:900}});
const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{localStorage.setItem('yangchongji_save_v4',JSON.stringify({region:'shui',coin:999,codex:{},timeBase:Date.now()-(11*60/8)*1000,weather:'sun',weatherEnd:Date.now()+86400000,farm:[{id:null,level:1,at:0},{id:null,level:1,at:0}],slots:2,newIds:[],unlocked:{chitang:true,guanmu:true}}));});
await p.goto(FILE,{waitUntil:'load'});
await new Promise(r=>setTimeout(r,900));
await p.evaluate(()=>{cam.w=200;fitCam();panTo(34*16,50*16,false);});
await new Promise(r=>setTimeout(r,400));
const data=await p.evaluate(()=>document.getElementById('mapCanvas').toDataURL('image/png'));
fs.writeFileSync(path.resolve(__dirname,'../.shots/raw.png'),Buffer.from(data.split(',')[1],'base64'));
console.log('saved');
await b.close();})();
