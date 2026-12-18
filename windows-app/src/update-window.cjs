const path=require('node:path');
function createUpdateWindow({BrowserWindow,root,retry}){let win=null,last;
function display(state){last=state;if(!win||win.isDestroyed()){if(state.stage==='error')return;win=new BrowserWindow({width:460,height:310,resizable:false,title:'Xtudy 更新器',autoHideMenuBar:true,icon:path.join(root,'resources/icon.png'),webPreferences:{preload:path.join(__dirname,'update-preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());win.webContents.once('did-finish-load',()=>{if(win&&!win.isDestroyed())win.webContents.send('updater-state',last)});win.loadFile(path.join(root,'ui/updater.html'));win.on('closed',()=>{win=null})}else win.webContents.send('updater-state',state);win.show()}
return{display,isSender:event=>event.sender===win?.webContents,retry};}
module.exports={createUpdateWindow};
