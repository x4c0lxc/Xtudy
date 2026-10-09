const INTERVAL=6*60*60*1000;
function setupUpdates({app,updater,send,isBusy=()=>false,setTimer=setTimeout,setRepeat=setInterval}){
 let checking=false,state={stage:'idle',message:'联网自动检查更新'};
 const publish=(stage,message,extra={})=>{state={stage,message,...extra};send('updateStatus',state)};
 updater.autoDownload=true;updater.autoInstallOnAppQuit=true;updater.allowPrerelease=false;updater.allowDowngrade=false;
 updater.on('checking-for-update',()=>publish('checking','正在检查新版本…'));
 updater.on('update-available',info=>publish('downloading',`发现 ${info.version}，正在自动下载…`,{version:info.version}));
 updater.on('download-progress',p=>publish('downloading',`更新下载 ${Math.floor(p.percent)}%`,{percent:p.percent}));
 updater.on('update-downloaded',info=>publish('ready',`${info.version} 已下载，退出应用时自动安装`,{version:info.version}));
 updater.on('update-not-available',()=>publish('current','当前已是最新版本'));
 updater.on('error',()=>publish('error','暂时无法检查或下载更新，稍后自动重试'));
 async function check(){if(!app.isPackaged){publish('development','开发模式不安装更新');return state}if(checking||state.stage==='ready'||state.stage==='downloading')return state;if(isBusy()){publish('deferred','分析结束后检查更新');return state}checking=true;try{await updater.checkForUpdates()}catch{publish('error','暂时无法检查或下载更新，稍后自动重试')}finally{checking=false}return state}
 const first=setTimer(()=>void check(),5000),repeat=setRepeat(()=>void check(),INTERVAL);first?.unref?.();repeat?.unref?.();
 return{check,status:()=>state};
}
module.exports={setupUpdates,INTERVAL};
