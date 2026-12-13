const puppeteer=require('puppeteer-core');const path=require('path');
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE='file:///'+path.resolve(__dirname,'../index.html').replace(/\\/g,'/');
const SRC='data:image/png;base64,'+require('fs').readFileSync(path.resolve(__dirname,'../assets/vendor/kenney-tiny-town/Tilemap/tilemap_packed.png')).toString('base64');
(async()=>{
const b=await puppeteer.launch({executablePath:EDGE,headless:'new',args:['--no-sandbox','--disable-gpu'],defaultViewport:{width:1180,height:1090}});
const p=await b.newPage();
await p.setContent(`<body style="margin:0;background:#222"><div style="display:grid;grid-template-columns:repeat(12,96px);gap:0">
${Array.from({length:132},(_,i)=>`<div style="position:relative;width:96px;height:96px;overflow:hidden"><img src="${SRC}" style="image-rendering:pixelated;width:${192*6}px;height:${176*6}px;position:absolute;left:-${(i%12)*16*6}px;top:-${Math.floor(i/12)*16*6}px"><span style="position:relative;font:10px monospace;color:#ff0;background:#000a">${i}</span></div>`).join('')}
</div></body>`);
await new Promise(r=>setTimeout(r,800));
await p.screenshot({path:path.resolve(__dirname,'../.shots/kenney-atlas.png'),fullPage:true});
console.log('ok');await b.close();})();
