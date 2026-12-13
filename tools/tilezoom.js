const puppeteer=require('puppeteer-core'),path=require('path'),fs=require('fs');
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const SRC='data:image/png;base64,'+fs.readFileSync(path.resolve(__dirname,'../assets/vendor/kenney-tiny-town/Tilemap/tilemap_packed.png')).toString('base64');
const a=Number(process.argv[2]||4), b=Number(process.argv[3]||35), sc=Number(process.argv[4]||8);
(async()=>{
const brow=await puppeteer.launch({executablePath:EDGE,headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await brow.newPage();
const cells=[]; for(let i=a;i<=b;i++) cells.push({i,cx:i%12,cy:Math.floor(i/12)});
const cols=12, cw=16*sc;
await p.setViewport({width:cols*cw, height:(Math.floor(b/12)-Math.floor(a/12)+1)*cw});
await p.setContent(`<body style="margin:0;background:#333"><div style="position:relative;width:${cols*cw}px;height:${(Math.floor(b/12)-Math.floor(a/12)+1)*cw}px">
${cells.map(o=>`<div style="position:absolute;left:${o.cx*cw}px;top:${(o.cy-Math.floor(a/12))*cw}px;width:${cw}px;height:${cw}px;overflow:hidden">
<img src="${SRC}" style="image-rendering:pixelated;position:absolute;left:${-o.cx*16*sc}px;top:${-o.cy*16*sc}px;width:${192*sc}px;height:${176*sc}px">
<span style="position:relative;font:${Math.round(sc*1.6)}px monospace;color:#ff0;background:#000a;padding:0 4px">${o.i}</span></div>`).join('')}
</div></body>`);
await new Promise(r=>setTimeout(r,500));
const out=path.resolve(__dirname,'../.shots/tilezoom-'+a+'-'+b+'.png');
await p.screenshot({path:out}); console.log(out); await brow.close();})();
