// 把 4 张视角 PNG 转成内嵌 RGBA（含水平镜像），写入 hero-views.js
// 8 方向映射：以「相机视角」定义——front=朝镜头，back=背对镜头，left/right=屏幕左右
//   front, front-right, right, back-right, back, back-left, left, front-left
// 素材：front(正面) side(左侧) back45(右后斜) back(背面)
// 镜像补齐：right = side 镜像；back-left = back45 镜像；
//           front-right/front-left 用 side/镜像 + front 之间的斜向近似（用 side 代用）
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const DIR = path.resolve('assets/characters/views');

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage();
  await page.goto('about:blank');

  const names = ['front', 'side', 'back45', 'back'];
  const raw = {};
  for (const name of names) {
    const b64 = fs.readFileSync(path.join(DIR, name + '.png')).toString('base64');
    raw[name] = await page.evaluate(async (b64) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height);
      const bin = []; const arr = d.data;
      for (let i = 0; i < arr.length; i++) bin.push(String.fromCharCode(arr[i]));
      return { w: c.width, h: c.height, rgba: btoa(bin.join('')) };
    }, b64);
    console.log(name, raw[name].w + 'x' + raw[name].h, raw[name].rgba.length + 'B64');
  }
  await browser.close();

  // 8 方向：每项指向基础视角 + 是否镜像
  // 角度约定（相机空间，azimuth=0 时相机在 +Z 正后方看 -Z）：
  //   dir 0 = 朝相机前方(front)；角度以「角色朝向相对相机」衡量
  const DIRS = [
    { key: 'front',     base: 'front',  mirror: false }, // 0  正对镜头
    { key: 'frontR',    base: 'side',   mirror: true  }, // 1  右前斜
    { key: 'right',     base: 'side',   mirror: true  }, // 2  正右
    { key: 'backR',     base: 'back45', mirror: false }, // 3  右后斜
    { key: 'back',      base: 'back',   mirror: false }, // 4  背对镜头
    { key: 'backL',     base: 'back45', mirror: true  }, // 5  左后斜
    { key: 'left',      base: 'side',   mirror: false }, // 6  正左
    { key: 'frontL',    base: 'side',   mirror: false }  // 7  左前斜
  ];

  // 镜像在浏览器里做（Canvas scale -1），保持像素格式一致
  const browser2 = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu']
  });
  const page2 = await browser2.newPage();
  await page2.goto('about:blank');
  const out = {};
  for (const dinfo of DIRS) {
    const src = raw[dinfo.base];
    const rgba = dinfo.mirror
      ? await page2.evaluate(async (rgba, w, h) => {
          const bin = atob(rgba); const arr = new Uint8ClampedArray(bin.length);
          for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          const c = document.createElement('canvas'); c.width = w; c.height = h;
          const x = c.getContext('2d');
          x.putImageData(new ImageData(arr, w, h), 0, 0);
          const c2 = document.createElement('canvas'); c2.width = w; c2.height = h;
          const x2 = c2.getContext('2d');
          x2.translate(w, 0); x2.scale(-1, 1); x2.drawImage(c, 0, 0);
          const d2 = x2.getImageData(0, 0, w, h).data;
          const bin2 = []; for (let i = 0; i < d2.length; i++) bin2.push(String.fromCharCode(d2[i]));
          return btoa(bin2.join(''));
        }, src.rgba, src.w, src.h)
      : src.rgba;
    out[dinfo.key] = { w: src.w, h: src.h, rgba: rgba };
  }
  await browser2.close();

  const js = '/* 角色 8 方向内嵌像素（96→112x150 RGBA，同步加载） */\n' +
    'window.HERO_VIEWS = ' + JSON.stringify(out) + ';\n';
  fs.writeFileSync(path.join(DIR, '..', 'hero-views.js'), js);
  console.log('hero-views.js', js.length + 'B', 'keys', Object.keys(out).join(','));
})().catch(e => { console.error(e); process.exit(1); });
