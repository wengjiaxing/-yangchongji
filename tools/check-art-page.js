const puppeteer=require('puppeteer-core'),path=require('path');
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE='file:///'+path.resolve(__dirname,'../ART_DIRECTION.html').replace(/\\/g,'/');
(async()=>{
const b=await puppeteer.launch({executablePath:EDGE,headless:'new',args:['--no-sandbox','--disable-gpu'],defaultViewport:{width:1200,height:1000}});
const p=await b.newPage();
p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto(FILE,{waitUntil:'load'});await new Promise(r=>setTimeout(r,900));
console.log(await p.evaluate(()=>[...document.images].map(i=>({src:i.src.split('/').pop(),ok:i.complete&&i.naturalWidth>0,w:i.naturalWidth}))));
await p.screenshot({path:path.resolve(__dirname,'../.shots/art-direction.png'),fullPage:true});
await b.close();})();
