// 生成带不同时间/天气的临时页面，供无头浏览器截图检查
const fs = require('fs');
const base = fs.readFileSync('index.html', 'utf8');

function mk(name, hour, weather) {
  const timeBase = `Date.now()-((${hour}*60)/8)*1000`;
  const save = `{region:"shui",coin:999,codex:{},timeBase:${timeBase},weather:"${weather}",weatherEnd:Date.now()+86400000,` +
    `farm:[{id:null,level:1,at:0},{id:null,level:1,at:0}],slots:2,newIds:[],unlocked:{}}`;
  const seed = '<script>try{localStorage.setItem("yangchongji_save_v4", JSON.stringify(' + save + '));}catch(e){}</scr' + 'ipt>';
  fs.writeFileSync(name, base.replace('<head>', '<head>' + seed));
}

mk('shot-day.html', 10, 'sun');
mk('shot-night.html', 22, 'night');
mk('shot-rain.html', 15, 'rain');
console.log('生成的临时页面: shot-day / shot-night / shot-rain');
