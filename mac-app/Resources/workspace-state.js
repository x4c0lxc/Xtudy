let workspaceSaved={};try{workspaceSaved=JSON.parse(window.studySavedState||'{}')||{}}catch{}
let archives=Array.isArray(workspaceSaved.archives)?workspaceSaved.archives:[];
let uiSettings={theme:'light',language:'中文',...workspaceSaved.uiSettings};
const appearanceThemes=[
 {id:'light',label:'浅色 · 雾白',mode:'light'},
 {id:'dark',label:'深色 · 石墨',mode:'dark'},
 {id:'paper',label:'浅色 · 暖纸',mode:'light'},
 {id:'ocean',label:'深色 · 深海',mode:'dark'}
];
function applyAppearance(id){
 const match=appearanceThemes.find(theme=>theme.id===id)||appearanceThemes[0];
 uiSettings.theme=match.id;
 document.documentElement.dataset.palette=match.id;
 document.documentElement.dataset.theme=match.mode;
}
applyAppearance(uiSettings.theme);

let homeArchives=Array.isArray(workspaceSaved.homeArchives)?workspaceSaved.homeArchives:[];
let homeDocuments=workspaceSaved.homeDocuments&&typeof workspaceSaved.homeDocuments==='object'?workspaceSaved.homeDocuments:{};
