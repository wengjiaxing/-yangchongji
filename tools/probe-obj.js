const puppeteer=require('puppeteer-core'),path=require('path');
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE='file:///'+path.resolve(__dirname,'../index.html').replace(/\\/g,'/');
(async()=>{
const b=await puppeteer.launch({executablePath:EDGE,headless:'new',args:['--no-sandbox','--disable-gpu'],defaultViewport:{width:430,height:932}});
const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{localStorage.setItem('yangchongji_save_v4',JSON.stringify({region:'shui',coin:999,codex:{},timeBase:Date.now(),weather:'sun',weatherEnd:Date.now()+86400000,farm:[{id:null,level:1,at:0},{id:null,level:1,at:0}],slots:2,newIds:[],unlocked:{chitang:true,guanmu:true}}));});
await p.goto(FILE,{waitUntil:'load'});await new Promise(r=>setTimeout(r,900));
console.log(await p.evaluate(()=>{
 const s=window.__scene2;
 return s.OBJS.filter(o=>o.x>=24*16&&o.x<=30*16&&o.y>=16*16&&o.y<=24*16)
   .map(o=>({x:Math.round(o.x/16*10)/10,y:Math.round(o.y/16*10)/10,fn:String(o.fn).slice(0,70)})).slice(0,40);
}));
await b.close();})();
