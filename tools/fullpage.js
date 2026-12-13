const puppeteer=require('puppeteer-core');const path=require('path');
(async()=>{
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox'],defaultViewport:{width:430,height:1000}});
const p=await b.newPage();
await p.evaluateOnNewDocument(()=>localStorage.setItem('yangchongji_save_v4',JSON.stringify({region:'shui',coin:328,codex:{yudai:true,fendie:true},timeBase:Date.now()-(12*60/8)*1000,weather:'sun',weatherEnd:Date.now()+86400000,farm:[{id:'yudai',level:1,at:Date.now()-60000},{id:null,level:1,at:0}],slots:2,newIds:['yudai'],unlocked:{chitang:true}})));
await p.goto('file:///'+path.resolve(__dirname,'../index.html').replace(/\\/g,'/'),{waitUntil:'load'});
await new Promise(r=>setTimeout(r,1000));
await p.screenshot({path:path.resolve(__dirname,'../.shots/full.png'),fullPage:true});
const h=await p.evaluate(()=>document.body.scrollHeight);
console.log('page height',h);
await b.close();})();
