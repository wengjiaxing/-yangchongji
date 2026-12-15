const puppeteer=require('puppeteer-core');
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
 const p=await b.newPage(); await p.setViewport({width:1280,height:900});
 const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
 p.setDefaultNavigationTimeout(60000);
 // 主存档给固定金币 1000
 await p.evaluateOnNewDocument(()=>{
   localStorage.setItem('yangchongji_save_v4',JSON.stringify({
     region:'shui',coin:1000,codex:{},timeBase:Date.now(),weather:'sun',weatherEnd:0,
     farm:[],slots:2,newIds:[],unlocked:{chitang:true,guanmu:true}
   }));
   const KEY='yangchongji_rpg_v2';
   const raw=JSON.parse(localStorage.getItem(KEY)||'{}');
   raw.items=raw.items||{}; raw.items.net=1; raw.items.book=0; raw.items.perfect=0;
   localStorage.setItem(KEY,JSON.stringify(raw));
 });
 await p.goto('http://127.0.0.1:8770/index.html?quick=1',{waitUntil:'domcontentloaded'});
 await new Promise(r=>setTimeout(r,4000));
 // 1) 入口存在
 const entries=await p.evaluate(()=>({
   shopBtn:!!document.getElementById('rpgShopEntry'),
   shopPanel:!!document.getElementById('rpgShop'),
   wallet:!!window.__wallet,
   coin:window.__rpg.getCoin(),
   cfg:window.__rpg.shopConfig()
 }));
 console.log('入口/配置',JSON.stringify(entries));
 // 2) 走到杂货铺 NPC 并对话，面板显示（商店不再在底部 UI）
 const openGeneral=async()=>{
   await p.evaluate(async()=>{
     const n=window.__rpg.debugCityNpcs().find(x=>x.id==='general');
     window.__scene3d.setPlayerPos(n.x,n.z);
     await new Promise(r=>setTimeout(r,350));
   });
   await p.click('#rpgStoreNpcBtn');
 };
 await openGeneral();
 const shown=await p.evaluate(()=>!document.getElementById('rpgShop').classList.contains('hidden'));
 console.log('NPC 对话后面板显示:',shown);
 // 3) 买捕捉网（20币，+5）
 const before=await p.evaluate(()=>({coin:window.__rpg.getCoin(),net:window.__rpg.getState().items.net}));
 await p.evaluate(()=>window.__rpg.buyItem('net'));
 const afterNet=await p.evaluate(()=>({coin:window.__rpg.getCoin(),net:window.__rpg.getState().items.net,coinDom:document.getElementById('coinVal')&&document.getElementById('coinVal').textContent}));
 console.log('买捕捉网',JSON.stringify(before),'->',JSON.stringify(afterNet));
 // 4) 买必捕符（300币，+1）
 await p.evaluate(()=>window.__rpg.buyItem('perfect'));
 const afterPerfect=await p.evaluate(()=>({coin:window.__rpg.getCoin(),perfect:window.__rpg.getState().items.perfect}));
 console.log('买必捕符',JSON.stringify(afterPerfect));
 // 5) 余额不足测试：把 coin 设为 5，买技能书(50)应失败
 await p.evaluate(()=>{ window.__wallet.add(-window.__wallet.get()); window.__wallet.add(5); });
 const poor=await p.evaluate(()=>{
   const bookBefore=window.__rpg.getState().items.book;
   window.__rpg.buyItem('book');
   return {coin:window.__rpg.getCoin(),bookBefore,bookAfter:window.__rpg.getState().items.book};
 });
 console.log('余额不足买技能书',JSON.stringify(poor),'→ 道具不变:',poor.bookAfter===poor.bookBefore&&poor.coin===5);
 // 6) 页面顶部金币数字同步
 console.log('顶部金币DOM:',await p.evaluate(()=>document.getElementById('coinVal')&&document.getElementById('coinVal').textContent));
 // 截图
 // 对话入口再开一次，确保状态稳定
 await p.evaluate(()=>{ const e=document.getElementById('rpgShop'); if(e && !e.classList.contains('hidden')) e.querySelector('.rpg-px').click(); });
 const isHidden=await p.evaluate(()=>document.getElementById('rpgShop').classList.contains('hidden'));
 if(isHidden) await openGeneral();
 await p.screenshot({path:'tools/shop-view.png'});
 console.log('pageerror:',errs.length,errs.slice(0,3));
 await b.close();
})();
