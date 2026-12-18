import{cp,readFile,writeFile}from'node:fs/promises';import path from'node:path';import{fileURLToPath}from'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');await cp(path.join(root,'../mac-app/Resources'),path.join(root,'ui'),{recursive:true});
let html=await readFile(path.join(root,'ui/index.html'),'utf8');html=html.replace('</head>','<link rel="stylesheet" href="window-chrome.css"></head>').replace('</body>','<script src="window-chrome.js"></script></body>');html=html.replace('<script src="app.js"></script>','<script src="electron-bridge.js"></script><script src="app.js"></script>');await writeFile(path.join(root,'ui/index.html'),html);
let js=await readFile(path.join(root,'ui/app.js'),'utf8');js=js.replace("$('#apiProfile').value=p.id;$('#settingStatus')","$('#apiProfile').value=p.id;$('#settingStatus')");
// Keep the editor on the selected profile so blank keys retain that profile's
// saved key rather than accidentally creating a second, empty profile.
js=js.replace("$('#apiProfile').innerHTML='<option value=\"\">新接口</option>'+profiles.map(p=>`<option value=\"${esc(p.id)}\">${esc(p.name)}</option>`).join('')", "$('#apiProfile').innerHTML='<option value=\"\">新接口</option>'+profiles.map(p=>`<option value=\"${esc(p.id)}\">${esc(p.name)} · ${esc(p.model)}${p.hasKey?' · 已保存Key':' · 未保存Key'}</option>`).join('');$('#apiProfile').value=profiles.some(p=>p.id===providerID)?providerID:'';$('#apiProfile').onchange?.()")
js=js.replace("function selectProvider(value){providerID=value;","function selectProvider(value){providerID=value;$('#apiProfile').value=profiles.some(p=>p.id===value)?value:'';$('#apiProfile').onchange?.();")
js=js.replace("$('#apiKey').value=''};","$('#apiKey').value='';$('#apiKey').placeholder=p?.hasKey?'已保存密钥；留空保留':'填写此接口的 API Key'};")
await writeFile(path.join(root,'ui/app.js'),js);
