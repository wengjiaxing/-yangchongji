const puppeteer=require('puppeteer-core');
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
 const p=await b.newPage(); await p.setViewport({width:1280,height:900});
 const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
 p.setDefaultNavigationTimeout(60000);
 await p.evaluateOnNewDocument(()=>{
   localStorage.setItem('yangchongji_save_v4',JSON.stringify({
     region:'shui',coin:1000,codex:{},timeBase:Date.now(),weather:'sun',weatherEnd:0,
     farm:[],slots:2,newIds:[],unlocked:{chitang:true,guanmu:true}
   }));
   const KEY='yangchongji_rpg_v2';
   const raw=JSON.parse(localStorage.getItem(KEY)||'{}');
   raw.items=raw.items||{}; raw.items.net=7; raw.items.book=3; raw.items.perfect=2;
   localStorage.setItem(KEY,JSON.stringify(raw));
 });
 await p.goto('http://127.0.0.1:8770/index.html?quick=1',{waitUntil:'domcontentloaded'});
 await new Promise(r=>setTimeout(r,4000));
 // 1) 三个入口都在
 const entries=await p.evaluate(()=>({
   baby:!!document.getElementById('rpgEntry'),
   shop:!!document.getElementById('rpgShopEntry'),
   bag:!!document.getElementById('rpgBagEntry'),
   bagPanel:!!document.getElementById('rpgBag')
 }));
 console.log('三入口:',JSON.stringify(entries));
 // 2) 点背包 → 显示，内容含道具数量
 await p.click('[data-fn="bag"]');
 const bag=await p.evaluate(()=>{
   const el=document.getElementById('rpgBag');
   return {shown:!el.classList.contains('hidden'),text:el.innerText.replace(/\s+/g,' ').trim()};
 });
 console.log('背包面板显示:',bag.shown);
 console.log('背包内容:',bag.text);
 // 3) 互斥：点人物后背包应关闭（商店已不在底部，改用人物面板验证互斥）
 await p.click('[data-fn="hero"]');
 const mutex=await p.evaluate(()=>({
   bagHidden:document.getElementById('rpgBag').classList.contains('hidden'),
   heroShown:!document.getElementById('rpgHero').classList.contains('hidden'),
   babyHidden:document.getElementById('rpgPanel').classList.contains('hidden')
 }));
 console.log('互斥切换:',JSON.stringify(mutex),'→ 正确:',mutex.bagHidden&&mutex.heroShown&&mutex.babyHidden);
 // 4) 买道具后背包数量同步
 await p.evaluate(()=>window.__rpg.buyItem('book'));
 const sync=await p.evaluate(()=>{
   window.__rpg.renderBag();
   const el=document.getElementById('rpgBag');
   return {net:window.__rpg.getState().items.net,book:window.__rpg.getState().items.book,text:el.innerText.replace(/\s+/g,' ')};
 });
 console.log('买技能书后背包:',JSON.stringify(sync));
 await p.click('[data-fn="bag"]');
 await p.screenshot({path:'tools/bag-view.png'});
 console.log('pageerror:',errs.length,errs.slice(0,3));
 await b.close();
})();
