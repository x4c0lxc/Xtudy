const{contextBridge,ipcRenderer,webUtils}=require('electron');contextBridge.exposeInMainWorld('lectureBridge',{initialState:ipcRenderer.sendSync('study-boot'),send(body){return ipcRenderer.invoke('study',body)},onEvent(callback){ipcRenderer.on('study-event',(_,event)=>callback(event))},pathForFile(file){return webUtils.getPathForFile(file)}});

contextBridge.exposeInMainWorld('xtudyWindow',{control:action=>ipcRenderer.invoke('window-control',action),onState:callback=>ipcRenderer.on('window-state',(_,state)=>callback(state))});
