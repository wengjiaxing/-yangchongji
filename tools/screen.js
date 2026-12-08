const puppeteer=require('puppeteer-core');const path=require('path');
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE='file:///'+path.resolve(__dirname,'../index.html').replace(/\\/g,'/');
(async()=>{
const b=await puppeteer.launch({executablePath:EDGE,headless:'new',args:['--no-sandbox','--disable-gpu'],defaultViewport:{width:430,height:932}});
const p=await b.newPage();
p.on('pageerror',e=>console.log('ERR',e.message));
await p.evaluateOnNewDocument(()=>{localStorage.setItem('yangchongji_save_v4',JSON.stringify({region:'shui',coin:328,codex:{},timeBase:Date.now()-(12*60/8)*1000,weather:'sun',weatherEnd:Date.now()+86400000,farm:[{id:null,level:1,at:0},{id:null,level:1,at:0}],slots:2,newIds:[],unlocked:{chitang:true,guanmu:true}}));});
await p.goto(FILE,{waitUntil:'load'});await new Promise(r=>setTimeout(r,1300));
const m=await p.evaluate(()=>({
  bodyScroll:document.body.scrollHeight, win:innerHeight,
  docScroll:document.documentElement.scrollHeight,
  scene:document.getElementById('scene').getBoundingClientRect().toJSON(),
  tabs:document.getElementById('tabs').getBoundingClientRect().toJSON(),
  timeline:document.querySelector('.timeline').getBoundingClientRect().toJSON()
}));
console.log(JSON.stringify(m,null,1));
await p.screenshot({path:path.resolve(__dirname,'../.shots/screen-main.png')});
await p.click('#drawerBtn');await new Promise(r=>setTimeout(r,450));
await p.screenshot({path:path.resolve(__dirname,'../.shots/screen-drawer.png')});
await b.close();})();
