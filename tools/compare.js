const puppeteer=require('puppeteer-core'),path=require('path'),fs=require('fs');
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const dir=path.resolve(__dirname,'../assets/vendor/kenney-tiny-town');
const atlas='data:image/png;base64,'+fs.readFileSync(path.join(dir,'Tilemap/tilemap_packed.png')).toString('base64');
const ids=[0,4,5,16,17,19,28,31,72,74,80,81,82];
(async()=>{
const b=await puppeteer.launch({executablePath:EDGE,headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setViewport({width:900,height:ids.length*110});
const rows=ids.map(id=>{
 const tile=fs.readFileSync(path.join(dir,'Tiles/tile_'+String(id).padStart(4,'0')+'.png')).toString('base64');
 const cx=id%12, cy=Math.floor(id/12);
 return `<div style="height:110px;display:flex;align-items:center;gap:20px;background:#333;color:#fff;font:14px monospace">
 <span style="width:40px">${id}</span>
 <img src="data:image/png;base64,${tile}" style="image-rendering:pixelated;width:96px;height:96px">
 <span>独立PNG</span>
 <div style="width:96px;height:96px;overflow:hidden;position:relative">
   <img src="${atlas}" style="image-rendering:pixelated;width:${192*6}px;height:${176*6}px;position:absolute;left:${-cx*96}px;top:${-cy*96}px">
 </div><span>图集切片</span></div>`;
}).join('');
await p.setContent(`<body style="margin:0">${rows}</body>`);
await new Promise(r=>setTimeout(r,400));
await p.screenshot({path:path.resolve(__dirname,'../.shots/compare.png'),fullPage:true});
console.log('ok');await b.close();})();
