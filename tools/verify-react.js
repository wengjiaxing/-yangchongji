const puppeteer=require('puppeteer-core');
const URL_BASE='http://127.0.0.1:8770/index.html?quick=1';

// 在单个页面内跑 N 次"看到进绿区→延迟 R 后真实点击"试验，不重复加载
async function trials(b, reactParam, R, N){
 const p=await b.newPage(); await p.setViewport({width:1280,height:900});
 p.setDefaultNavigationTimeout(60000);
 await p.goto(URL_BASE+(reactParam!==null?'&react='+reactParam:''),{waitUntil:'domcontentloaded'});
 await p.evaluate(()=>{
   const KEY='yangchongji_rpg_v2';
   const raw=JSON.parse(localStorage.getItem(KEY)||'{}');
   raw.items=raw.items||{}; raw.items.perfect=0; raw.items.net=999;
   localStorage.setItem(KEY,JSON.stringify(raw));
 });
 await p.reload({waitUntil:'domcontentloaded'});
 await new Promise(r=>setTimeout(r,3500));
 const results=await p.evaluate(({R,N})=>{
   return new Promise(resolve=>{
     const r=window.__rpg, track=document.getElementById('rpgCapTrack');
     const out=[];
     function open3Star(){
       for(let i=0;i<200;i++){ r.spawnBoss(); if(r.debugBosses().some(x=>x.star===3&&!x.dead))break; }
       r.killAll();
       const ds=r.debugDrops(), idx=ds.findIndex(x=>x.star===3);
       if(idx>=0) r.captureAt(idx);
       return !!r.debugCap();
     }
     function oneTrial(){
       return new Promise(res=>{
         if(!open3Star()){res({hit:false,err:'open fail'});return;}
         let enterT=null, fired=false;
         const t0=performance.now();
         function frame(ts){
           const d=r.debugCap();
           if(!d){res({hit:false,err:'cap closed'});return;}
           const inGreen=d.drawPos>=d.zoneX&&d.drawPos<=d.zoneX+d.zone;
           if(enterT===null&&inGreen)enterT=ts;
           if(!fired&&enterT!==null&&ts-enterT>=R){
             fired=true;
             const beforeHits=d.hits;
             track.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1}));
             const nd=r.debugCap();
             const hit = nd ? (nd.hits>beforeHits) : (r.getState().captures>0);
             res({hit,delay:Math.round(ts-enterT),posAtClick:+d.drawPos.toFixed(3),zoneX:+d.zoneX.toFixed(3)});
             return;
           }
           if(ts-t0>7000){res({hit:false,err:'timeout'});return;}
           requestAnimationFrame(frame);
         }
         requestAnimationFrame(frame);
       });
     }
     (async()=>{
       for(let i=0;i<N;i++){ out.push(await oneTrial()); }
       resolve(out);
     })();
   });
 },{R,N});
 await p.close();
 return results;
}

(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
 for(const R of [280,380,450,550]){
   const N=8;
   const before=await trials(b,0,R,N);
   const after=await trials(b,null,R,N);
   const bh=before.filter(x=>x.hit).length, ah=after.filter(x=>x.hit).length;
   console.log(`反应延迟R=${R}ms | 修复前 ${bh}/${N} | 修复后 ${ah}/${N}`);
 }
 await b.close();
})();
