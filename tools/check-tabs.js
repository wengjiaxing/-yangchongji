const puppeteer=require('puppeteer-core');const path=require('path');
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE='file:///'+path.resolve(__dirname,'../index.html').replace(/\\/g,'/');
(async()=>{
const b=await puppeteer.launch({executablePath:EDGE,headless:'new',args:['--no-sandbox','--disable-gpu'],defaultViewport:{width:430,height:932}});
const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{localStorage.setItem('yangchongji_save_v4',JSON.stringify({region:'shui',coin:999,codex:{},timeBase:Date.now(),weather:'sun',weatherEnd:Date.now()+86400000,farm:[{id:null,level:1,at:0},{id:null,level:1,at:0}],slots:2,newIds:[],unlocked:{chitang:true,guanmu:true}}));});
await p.goto(FILE,{waitUntil:'load'});await new Promise(r=>setTimeout(r,1000));
for(const t of ['collect','raise','codex','market','social']){
  await p.evaluate(t=>switchTab(t),t); await new Promise(r=>setTimeout(r,250));
  const m=await p.evaluate(t=>{const s=document.getElementById('tab-'+t);return{
    page:document.documentElement.scrollHeight, win:innerHeight,
    secClient:s.clientHeight, secScroll:s.scrollHeight,
    bodyOverflow:getComputedStyle(document.body).overflow};},t);
  console.log(t, JSON.stringify(m), m.page===m.win?'✅单屏':'❌页面溢出');
  if(t==='codex') await p.screenshot({path:path.resolve(__dirname,'../.shots/screen-codex.png')});
}
await b.close();})();
