const puppeteer=require('puppeteer-core');
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
 const p=await b.newPage(); await p.setViewport({width:1280,height:900});
 await p.goto('http://127.0.0.1:8770/index.html?quick=1',{waitUntil:'networkidle2'});
 await p.evaluate(()=>{
   const KEY='yangchongji_save_v4';
   const s=JSON.parse(localStorage.getItem(KEY)||'{}');
   s.timeBase=Date.now()-(600/8)*1000; s.weather='sun'; s.weatherEnd=0;
   localStorage.setItem(KEY,JSON.stringify(s));
 });
 await p.reload({waitUntil:'networkidle2'});
 await new Promise(r=>setTimeout(r,2200));
 const audit=await p.evaluate(()=>{
   const S=window.__scene3d, cam=S.camera;
   const v=new THREE.Vector3();
   // 屏幕高度：投影物体顶部和底部
   function screenH(mesh){
     const g=mesh.geometry; if(!g||!g.parameters) return null;
     const h=g.parameters.height||0, w=g.parameters.width||0;
     const worldH=mesh.userData.h||h;
     const pos=mesh.position;
     const pTop=v.clone().set(pos.x,pos.y+worldH/2,pos.z).project(cam);
     const pBot=v.clone().set(pos.x,pos.y-worldH/2,pos.z).project(cam);
     const r=document.getElementById('scene').getBoundingClientRect();
     return {worldH:+worldH.toFixed(1), screenPx:+((Math.abs(pTop.y-pBot.y)/2)*r.height).toFixed(1)};
   }
   const houses=S.billboards.filter(m=>m.userData.ghHouse).map(m=>({
     type:m.userData.houseType, tex:(m.material.map&&m.material.map.image)?(m.material.map.image.width+'x'+m.material.map.image.height):'?',
     ...screenH(m), worldPos:[+m.position.x.toFixed(0),+m.position.z.toFixed(0)]
   }));
   const nature=S.billboards.filter(m=>m.userData.natureKey==='osmanthus').slice(0,4).map(m=>({key:m.userData.natureKey,...screenH(m)}));
   const hero=screenH(S.hero);
   return {hero, housesCount:houses.length, houses, nature, SCALE:window.SCALE?{human:SCALE.human,house:SCALE.house,tree:SCALE.tree}:null};
 });
 console.log(JSON.stringify(audit,null,2));
 await b.close();
})();
