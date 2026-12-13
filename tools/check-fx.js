const puppeteer=require('puppeteer-core');const path=require('path');
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE='file:///'+path.resolve(__dirname,'../index.html').replace(/\\/g,'/');
(async()=>{
const b=await puppeteer.launch({executablePath:EDGE,headless:'new',args:['--no-sandbox','--disable-gpu'],defaultViewport:{width:430,height:932}});
const p=await b.newPage();
p.on('pageerror',e=>console.log('ERR',e.message));
await p.evaluateOnNewDocument(()=>{localStorage.setItem('yangchongji_save_v4',JSON.stringify({region:'shui',coin:999,codex:{},timeBase:Date.now(),weather:'sun',weatherEnd:Date.now()+86400000,farm:[{id:null,level:1,at:0},{id:null,level:1,at:0}],slots:2,newIds:[],unlocked:{chitang:true,guanmu:true}}));});
await p.goto(FILE,{waitUntil:'load'});await new Promise(r=>setTimeout(r,1000));
const r=await p.evaluate(()=>{
  const id=CONFIG.species[0].id;
  const fx=document.getElementById('acquireFx');
  const out={};
  // 首次发现：即使 newIds 为空，也应播放
  lastRevealedId=id; lastRevealedWasNew=true;
  document.getElementById('revealOk').click();
  out.first=fx.classList.contains('show');
  // 模拟玩家没点角标，newIds 里仍留着这只虫
  S.newIds=[id];
  hideAcquireFx(false);
  // 第二次获得同一只：不应再播
  lastRevealedId=id; lastRevealedWasNew=false;
  document.getElementById('revealOk').click();
  out.repeat=fx.classList.contains('show');
  out.tab=[...document.querySelectorAll('.tab.on')].map(x=>x.dataset.t)[0];
  out.newIdsStillThere=S.newIds.includes(id);
  return out;
});
console.log(JSON.stringify(r));
console.log((r.first && !r.repeat && r.tab==='codex')?'✅ 首次播放 / 重复不播':'❌ 逻辑异常');
await b.close();})();
