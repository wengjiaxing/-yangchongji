/* 回归验证：场景UI可点 / NPC透视缩放 / 方向标旋转方向 */
const puppeteer=require('puppeteer-core');const path=require('path');
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE='file:///'+path.resolve('index.html').replace(/\\/g,'/');
const T=16;
const PIN={caiyuan:{x:35*T,y:22*T},daotian:{x:10*T,y:43*T},laoqiang:{x:15*T,y:17.5*T},chitang:{x:32*T,y:44*T},guanmu:{x:55*T,y:10*T}};
let pass=true;
const ok=(c,m)=>{console.log((c?'PASS':'FAIL')+' '+m);if(!c)pass=false;};

(async()=>{
  const b=await puppeteer.launch({executablePath:EDGE,headless:'new',args:['--no-sandbox','--disable-gpu','--allow-file-access-from-files'],defaultViewport:{width:430,height:900}});
  const p=await b.newPage();const errs=[];
  p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));
  p.on('console',m=>{if(m.type()==='error')errs.push('CONSOLE '+m.text())});
  await p.evaluateOnNewDocument(()=>localStorage.setItem('yangchongji_save_v4',JSON.stringify({region:'shui',coin:999,codex:{},timeBase:Date.now()-90000,weather:'sun',weatherEnd:Date.now()+86400000,farm:[],slots:2,newIds:[],unlocked:{}})));
  await p.goto(FILE,{waitUntil:'load'});await new Promise(r=>setTimeout(r,800));

  console.log('=== 1. 场景内 UI 可点击 ===');
  const w0=await p.evaluate(()=>cam.w);
  await p.click('#zoomIn');await new Promise(r=>setTimeout(r,160));
  const w1=await p.evaluate(()=>cam.w);
  ok(w1<w0,'点 ＋ 缩小视口 '+w0+' -> '+w1);
  await p.click('#zoomOut');await new Promise(r=>setTimeout(r,160));
  const w2=await p.evaluate(()=>cam.w);
  ok(w2>w1,'点 － 放大视口 '+w1+' -> '+w2);
  const wx0=await p.evaluate(()=>S.weather);
  await p.click('#changeWeather');await new Promise(r=>setTimeout(r,160));
  const wx1=await p.evaluate(()=>S.weather);
  ok(wx1!==wx0,'点「换天气」生效 '+wx0+' -> '+wx1);
  await p.click('.tab[data-t="codex"]');await new Promise(r=>setTimeout(r,160));
  ok(await p.evaluate(()=>document.querySelector('.tab.on').dataset.t==='codex'),'点底部 tab 切换正常');
  await p.click('.tab[data-t="collect"]');await new Promise(r=>setTimeout(r,160));

  console.log('=== 2. NPC 透视缩放（拉高变小 / 降低变大）===');
  const npc=await p.evaluate(()=>{
    const s=window.__scene3d,out=[];
    // 把 1 号 NPC 放到镜头焦点，确保始终在视野内
    for(const w of [220,340,600,900]){
      cam.w=w;window.fitCam();
      NPCS[0].x=cam.x+cam.w/2; NPCS[0].y=cam.y+cam.h/2;
      s.setAzimuth(Math.PI/4);
      updateNPCPositions();
      const el=document.getElementById('npc1');
      out.push({w,scale:parseFloat((el.style.transform.match(/[\d.]+/)||[0])[0]),display:el.style.display});
    }
    return out;
  });
  console.log(JSON.stringify(npc));
  ok(npc.every(x=>x.display==='block'),'NPC 在焦点处始终可见');
  ok(npc[0].scale>npc[2].scale && npc[1].scale>npc[3].scale,'镜头拉高(cam.w↑) NPC 变小、降低变大');

  console.log('=== 3. 方向标旋转后指向正确 ===');
  for(const az of [0,Math.PI/2,Math.PI,-Math.PI/3]){
    await p.evaluate(a=>{
      cam.w=520;window.fitCam();
      window.__scene3d.setAzimuth(a);
      panTo(35*16,22*16,false);
    },az);
    await new Promise(r=>setTimeout(r,180));
    const r=await p.evaluate((PIN)=>{
      const sc=document.getElementById('scene').getBoundingClientRect();
      const cx=sc.width/2,cy=sc.height/2;
      const s=window.__scene3d;
      const ca=Math.cos(s.__az||0);
      const out=[];
      document.querySelectorAll('.edgePin').forEach(el=>{
        if(el.style.display==='none')return;
        const id=el.dataset.s,pw=PIN[id];
        const fx=cam.x+cam.w/2,fz=cam.y+cam.h/2;
        const wx=pw.x-fx,wz=pw.y-fz;
        const ex=parseFloat(el.style.left),ey=parseFloat(el.style.top);
        out.push({id,dx:Math.round(ex-cx),dy:Math.round(ey-cy),wx:Math.round(wx),wz:Math.round(wz)});
      });
      return {out};
    },PIN);
    // 用相机方位角算期望屏幕方向（右=cosAz·wx-sinAz·wz，下=sinAz·wx+cosAz·wz）
    const bad=r.out.filter(o=>{
      const sx=o.wx*Math.cos(az)-o.wz*Math.sin(az);
      const sy=o.wx*Math.sin(az)+o.wz*Math.cos(az);
      return (sx*o.dx<0)||(sy*o.dy<0);
    });
    ok(bad.length===0,'az='+az.toFixed(2)+' 方向标指向与实际一致（'+r.out.length+' 个）'+(bad.length?' 错:'+JSON.stringify(bad):''));
  }

  console.log('=== ERRORS ===',errs.length?errs:'none');
  if(errs.length)pass=false;
  await b.close();
  console.log(pass?'ALL PASS':'HAS FAIL');
  if(!pass)process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1)});
