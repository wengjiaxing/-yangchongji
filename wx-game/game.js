/* 养虫记 · 微信小游戏入口（原生工程，无 DOM 依赖） */
var facade = require('./src/platform/index.js');
var mods = {
  rules: require('./src/core/rules.js'),
  state: require('./src/core/state.js'),
  UI: require('./src/ui/canvas.js'),
  Sprites: require('./src/ui/sprites.js'),
  Game: require('./src/ui/game.js')
};
var Boot = require('./src/ui/bootstrap.js');
var canvas = wx.createCanvas();
Boot.boot(facade, mods, canvas);
