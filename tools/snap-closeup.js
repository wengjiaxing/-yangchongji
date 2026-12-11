const puppeteer=require('puppeteer-core');
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
 const p=await b.newPage(); await p.setViewport({width:1280,height:900});
 p.setDefaultNavigationTimeout(60000);
 await p.goto('http://127.0.0.1:8770/index.html?quick=1',{waitUntil:'domcontentloaded'});
 await p.evaluate(()=>{
   const KEY='yangchongji_save_v4';
   const s=JSON.parse(localStorage.getItem(KEY)||'{}');
   s.timeBase=Date.now()-(600/8)*1000; s.weather='sun'; s.weatherEnd=0;
   localStorage.setItem(KEY,JSON.stringify(s));
 });
 await p.reload({waitUntil:'domcontentloaded'});
 await new Promise(r=>setTimeout(r,3500));
 // 放大镜头（cam.w 调小）聚焦村庄建筑
 await p.evaluate(()=>{ if(window.fitCam) window.fitCam(180); });
 await new Promise(r=>setTimeout(r,600));
 const el=await p.$('#scene');
 await el.screenshot({path:'closeup-scene.png'});
 await b.close();
})();
