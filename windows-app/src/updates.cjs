const INTERVAL=6*60*60*1000;
function setupUpdates({app,updater,send,isBusy=()=>false,showWindow=()=>{},beforeInstall=async()=>{},setTimer=setTimeout,setRepeat=setInterval}){
 let checking=false,installing=false,state={stage:'idle',message:'启动时联网检查更新'};
 const publish=(stage,message,extra={})=>{state={stage,message,...extra};send('updateStatus',state);if(['downloading','ready','installing','error'].includes(stage))showWindow(state)};
 updater.autoDownload=true;updater.autoInstallOnAppQuit=true;updater.allowPrerelease=false;updater.allowDowngrade=false;
 function resumeInstall(){if(state.stage!=='ready'||installing||isBusy())return;installing=true;publish('installing','正在安装更新，即将重新启动…');const timer=setTimer(async()=>{try{if(isBusy()){installing=false;publish('ready','等待当前任务完成后安装…');return}await beforeInstall();if(isBusy()){installing=false;publish('ready','等待当前任务完成后安装…');return}updater.quitAndInstall(true,true)}catch{installing=false;publish('error','自动安装失败，请重新检查更新或下载安装包。')}},1200);timer?.unref?.()}
 updater.on('checking-for-update',()=>publish('checking','正在检查新版本…'));
 updater.on('update-available',info=>publish('downloading',`发现 ${info.version}，正在自动下载…`,{version:info.version}));
 updater.on('download-progress',p=>publish('downloading',`更新下载 ${Math.floor(p.percent)}%`,{percent:p.percent}));
 updater.on('update-downloaded',info=>{publish('ready',isBusy()?'更新已下载，当前任务完成后自动安装':'更新已下载，准备自动安装…',{version:info.version});resumeInstall()});
 updater.on('update-not-available',()=>publish('current','当前已是最新版本'));
 updater.on('error',()=>{installing=false;publish('error','暂时无法检查或下载更新，稍后可重试')});
 async function check(){if(app.getName?.()==='Xtudy Preview'||app.getName?.()==='lecture-study-windows-preview'){publish('development','预览版使用独立安装包更新');return state}if(!app.isPackaged){publish('development','开发模式不安装更新');return state}if(checking||['ready','downloading','installing'].includes(state.stage))return state;checking=true;try{await updater.checkForUpdates()}catch{publish('error','暂时无法检查或下载更新，稍后可重试')}finally{checking=false}return state}
 const first=setTimer(()=>void check(),0),repeat=setRepeat(()=>void check(),INTERVAL);first?.unref?.();repeat?.unref?.();
 return{check,status:()=>state,resumeInstall};
}
module.exports={setupUpdates,INTERVAL};
