// 验证吉卜力版：默认即为吉卜力、?ghibli=0 回退像素版、天气切换不破坏云层逻辑。
const puppeteer = require('puppeteer-core');
const path = require('path');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FILE = 'file:///'+path.resolve('index.html').replace(/\\/g,'/');
const SAVE = () => localStorage.setItem('yangchongji_save_v4', JSON.stringify({
  region:'shui', coin:999, codex:{}, timeBase:Date.now()-90000,
  weather:'sun', weatherEnd:Date.now()+86400000, farm:[], slots:2, newIds:[], unlocked:{}
}));

(async () => {
  const b = await puppeteer.launch({ executablePath: EDGE, headless:'new',
    args:['--no-sandbox','--disable-gpu','--allow-file-access-from-files'],
    defaultViewport:{width:430,height:900} });
  let pass = true;
  const log = (name, ok, extra) => { console.log(name, ok?'PASS':'FAIL', extra||''); if(!ok) pass=false; };

  async function open(qs) {
    const p = await b.newPage();
    const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
    await p.evaluateOnNewDocument(SAVE);
    await p.goto(FILE+(qs||''),{waitUntil:'load'});
    await new Promise(r=>setTimeout(r,1500));
    return {p,errs};
  }

  // 1. 样板模式：角色替换、建筑/树贴图标记
  {
    const {p,errs}=await open('?ghibli=1');
    const s=await p.evaluate(()=>{
      const sc=window.__scene3d;
      return { heroGh:!!(sc&&sc.hero&&sc.hero.userData.ghibli),
        houses:(sc&&sc.billboards||[]).filter(m=>m.userData&&m.userData.ghHouse).length,
        mapMat:(sc&&sc.billboards||[]).some(m=>m.userData&&m.userData.ghHouse&&m.material.map&&m.material.map.image&&m.material.map.image.width>200) };
    });
    log('样板: 角色水彩化', s.heroGh);
    log('样板: 建筑贴图已替换', s.mapMat, 'houses='+s.houses);
    log('样板: 0 运行错误', errs.length===0, errs.join('|'));

    // 夜间云层应淡出
    await p.evaluate(()=>{S.timeBase=Date.now()-(22*60/CONFIG.timeScale)*1000;S.weather='night';});
    await new Promise(r=>setTimeout(r,1200));
    const night=await p.evaluate(()=>{
      const sc=window.__scene3d;
      const sky=(sc&&sc.camera?sc.camera.children:[]).find(o=>o.geometry&&o.geometry.type==='PlaneGeometry'&&o.position.z===-900);
      return { nightClass:document.getElementById('scene').classList.contains('isNight'), skyVisible:sky?sky.visible:null };
    });
    log('样板夜间: 云层淡出', night.nightClass && night.skyVisible===false, JSON.stringify(night));
    await p.close();
  }

  // 1b. 三视角：back/front/side 的帧像素应互不相同（真视角，不是单图镜像）
  {
    const {p,errs} = await open('?ghibli=1');
    await new Promise(r=>setTimeout(r,600));   // 等三张视角图异步加载完
    const s = await p.evaluate(() => {
      const sc = window.__scene3d;
      const df = sc.dirFrames;
      // 取每个方向首帧的 canvas 像素签名（缩放采样后比较）
      function sig(canvas) {
        const t = document.createElement('canvas'); t.width=12; t.height=18;
        const x = t.getContext('2d'); x.drawImage(canvas,0,0,12,18);
        const d = x.getImageData(0,0,12,18).data;
        let h=0; for(let i=0;i<d.length;i+=4) h=(h*31 + d[i]+d[i+1]*3+d[i+2]*7+d[i+3]*11)>>>0;
        return h;
      }
      const keys = ['front','back','right'];
      const sigs = {};
      keys.forEach(k => { sigs[k] = df[k] && df[k][0] ? sig(df[k][0].image||df[k][0]) : null; });
      const counts = {}; keys.forEach(k => counts[k] = df[k] ? df[k].length : 0);
      return { sigs, counts, heroGh: !!(sc.hero && sc.hero.userData.ghibli) };
    });
    const {front,back,right} = s.sigs;
    log('三视角: front≠back（真背面）', front!==null && back!==null && front!==back, JSON.stringify(s.sigs));
    log('三视角: front≠right（真侧面）', front!==null && right!==null && front!==right);
    log('三视角: back≠right', back!==null && right!==null && back!==right);
    log('三视角: 各方向有行走帧', s.counts.front>=2 && s.counts.back>=2 && s.counts.right>=2, JSON.stringify(s.counts));
    log('三视角: 角色仍水彩化', s.heroGh);
    log('三视角: 0 运行错误', errs.length===0, errs.join('|'));
    await p.close();
  }

  // 1c. 子场景插画 + 建筑变体
  {
    const {p,errs} = await open('?ghibli=1');
    await new Promise(r=>setTimeout(r,700));
    const s = await p.evaluate(() => {
      const sc=window.__scene3d;
      // 建筑贴图种类（4 变体应有 >1 种不同 image src/width 组合）
      const hs=(sc&&sc.billboards||[]).filter(m=>m.userData&&m.userData.ghHouse&&m.material.map&&m.material.map.image);
      const texIds={};
      hs.forEach(m=>{const im=m.material.map.image;const key=im.width+'x'+im.height;texIds[key]=(texIds[key]||0)+1;});
      // 打开一个子场景，读背景图路径
      const sp=CONFIG.spots[0];
      openSpot(sp.id);
      const bg=getComputedStyle(document.getElementById('svArt')).backgroundImage;
      closeSpot();
      return { texKinds:Object.keys(texIds).length, texIds, spotArt:sp.art, bg };
    });
    log('子场景: 插画指向吉卜力目录', s.spotArt.includes('ghibli/spots'), s.spotArt);
    log('子场景: 背景图已应用', s.bg.includes('ghibli/spots'), s.bg.slice(0,90));
    log('建筑: 出现多种变体', s.texKinds>=2, JSON.stringify(s.texIds));
    log('建筑/场景: 0 运行错误', errs.length===0, errs.join('|'));
    await p.close();
  }

  // 2. 回退版 ?ghibli=0：角色未替换、仍是像素版（默认已改为吉卜力版）
  {
    const {p,errs}=await open('?ghibli=0');
    const s=await p.evaluate(()=>{
      const sc=window.__scene3d;
      return { heroGh:!!(sc&&sc.hero&&sc.hero.userData.ghibli) };
    });
    log('回退版: 角色未被替换', s.heroGh===false);
    const d = await p.evaluate(() => ({ spotArt: CONFIG.spots[0].art }));
    log('回退版: 子场景仍是原插画', d.spotArt.includes('assets/spots/') && !d.spotArt.includes('ghibli'), d.spotArt);
    log('回退版: 0 运行错误', errs.length===0, errs.join('|'));
    await p.close();
  }

  await b.close();
  console.log('=== '+(pass?'ALL PASS':'HAS FAIL')+' ===');
  process.exit(pass?0:1);
})().catch(e=>{console.error(e);process.exit(1)});
