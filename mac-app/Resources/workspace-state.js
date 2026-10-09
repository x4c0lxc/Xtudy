let workspaceSaved={};try{workspaceSaved=JSON.parse(window.studySavedState||'{}')||{}}catch{}
let archives=Array.isArray(workspaceSaved.archives)?workspaceSaved.archives:[];
let uiSettings={theme:'light',language:'中文',...workspaceSaved.uiSettings};
if(!['light','dark'].includes(uiSettings.theme))uiSettings.theme='light';
document.documentElement.dataset.theme=uiSettings.theme;

let homeArchives=Array.isArray(workspaceSaved.homeArchives)?workspaceSaved.homeArchives:[];
let homeDocuments=workspaceSaved.homeDocuments&&typeof workspaceSaved.homeDocuments==='object'?workspaceSaved.homeDocuments:{};
