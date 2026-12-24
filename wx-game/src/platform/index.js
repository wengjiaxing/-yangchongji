/* 平台门面选择器：微信侧用 YCJ_PlatformWX，浏览器侧用 YCJ_PlatformBrowser */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.YCJ_Platform = factory(root);
})(typeof GameGlobal !== 'undefined' ? GameGlobal : (typeof window !== 'undefined' ? window : this), function (root) {
  'use strict';
  var isWX = typeof wx !== 'undefined' && typeof document === 'undefined';
  if (isWX) {
    var wxFacade = (typeof require === 'function') ? require('./wx.js') : root.YCJ_PlatformWX;
    if (!wxFacade) throw new Error('YCJ_PlatformWX missing');
    return wxFacade;
  }
  var browserFacade = (typeof require === 'function' && typeof window === 'undefined') ? require('./browser.js') : root.YCJ_PlatformBrowser;
  if (!browserFacade) throw new Error('YCJ_PlatformBrowser missing');
  return browserFacade;
});
