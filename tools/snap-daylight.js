const puppeteer=require('puppeteer-core');
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
 const p=await b.newPage(); await p.setViewport({width:1280,height:900});
 await p.goto('http://127.0.0.1:8770/index.html?quick=1',{waitUntil:'networkidle2'});
 // 强制时间为白天 10:00：timeBase = now - (600min / 8min-per-sec)*1000
 await p.evaluate(()=>{
   const KEY='yangchongji_save_v4';
   const s=JSON.parse(localStorage.getItem(KEY)||'{}');
   s.timeBase=Date.now()-(600/8)*1000;
   s.weather='sun'; s.weatherEnd=0;
   localStorage.setItem(KEY,JSON.stringify(s));
 });
 await p.reload({waitUntil:'networkidle2'});
 await new Promise(r=>setTimeout(r,2200));
 const info=await p.evaluate(()=>({hour:(window.gameHour?gameHour():'?'), night:(typeof isNight==='function'?isNight():'?')}));
 console.log('time',JSON.stringify(info));
 await p.screenshot({path:'daylight-wide.png'});
 // 拉近：滚轮缩小 cam.w（放大画面），聚焦村庄房子
 await p.evaluate(()=>{ if(window.__scene3d&&window.applyCam){ /* noop */ } });
 await b.close();
})();
