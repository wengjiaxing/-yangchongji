const puppeteer=require('puppeteer-core');const path=require('path');
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE='file:///'+path.resolve(__dirname,'../index.html').replace(/\\/g,'/');
(async()=>{
const b=await puppeteer.launch({executablePath:EDGE,headless:'new',args:['--no-sandbox','--disable-gpu'],defaultViewport:{width:430,height:900}});
const p=await b.newPage();
p.on('pageerror',e=>console.log('ERR',e.message));
await p.evaluateOnNewDocument(()=>{localStorage.setItem('yangchongji_save_v4',JSON.stringify({region:'shui',coin:999,codex:{},timeBase:Date.now()-(11*60/8)*1000,weather:'sun',weatherEnd:Date.now()+86400000,farm:[{id:null,level:1,at:0},{id:null,level:1,at:0}],slots:2,newIds:[],unlocked:{chitang:true,guanmu:true}}));});
await p.goto(FILE,{waitUntil:'load'});
await new Promise(r=>setTimeout(r,900));
console.log(await p.evaluate(()=>{
  const s=window.__scene2, out=[];
  for(let ty=27;ty<=34;ty++){ let row=''; for(let tx=15;tx<=25;tx++) row+=s.getT(tx,ty); out.push(ty+': '+row); }
  return out.join('\n');
}));
await b.close();})();
