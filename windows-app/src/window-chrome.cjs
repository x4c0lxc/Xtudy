// Only the trusted main document can control its own window.
function controlWindow(win, action) {
 if (!win || win.isDestroyed()) throw Error('窗口已关闭。');
 switch(action) {
 case 'state': break;
 case 'minimize': win.minimize(); break;
 case 'maximize': win.isMaximized()?win.unmaximize():win.maximize(); break;
 case 'close': win.close(); return {};
 default: throw Error('无效的窗口操作。');
 }
 return {maximized:win.isMaximized()};
}
module.exports={controlWindow};
