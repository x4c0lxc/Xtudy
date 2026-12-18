(() => {
 const jobs=new Map();
 const checkpoints=new Map(Object.entries(uiSettings.importCheckpoints||{}));
 async function saveCheckpoints(){
  uiSettings.importCheckpoints=Object.fromEntries(checkpoints);
  return (await persist())?.saved===true;
 }

 const excludedPDFs=new Set(Array.isArray(uiSettings.removedImportPDFs)?uiSettings.removedImportPDFs:[]);
 const states={queued:'等待导入',copying:'正在导入',ready:'待分析',waiting:'等待分析',analyzing:'正在分析',saving:'正在保存',cancelling:'正在取消',completed:'已完成',failed:'导入失败',retry:'待重试'};
 const button=document.createElement('button');
 button.id='importQueueButton';
 button.className='course';
 button.setAttribute('aria-controls','importQueuePanel');
 button.setAttribute('aria-expanded','false');
 document.querySelector('.side-bottom').prepend(button);
 const panel=document.createElement('section');
 panel.id='importQueuePanel';
 panel.className='context-menu hidden';
 panel.setAttribute('aria-labelledby','importQueueTitle');
 panel.innerHTML='<div id="queueFanBody" class="hidden"><button type="button" id="queueOverflowTop" class="queue-stack hidden"></button><ul id="importQueueItems"></ul><button type="button" id="queueOverflow" class="queue-stack hidden"></button></div><div class="import-queue-header"><h2><button type="button" id="importQueueTitle" aria-controls="queueFanBody" aria-expanded="false">导入列表 <span aria-hidden="true">⌃</span></button></h2><div><button type="button" id="queueCancelAll" class="text-button">批量取消</button><button type="button" id="queueRemoveAll" class="text-button">全部移除</button><button type="button" id="queueAnalyzeAll" class="text-button">批量分析</button><button type="button" id="queueHistory" class="text-button">分析记录</button><button type="button" id="queueAddPDF" class="text-button">添加 PDF</button></div></div>';
 document.body.append(panel);
 const importDialog=$('#importDialog');
 const clearBatch=document.createElement('button');
 clearBatch.type='button';
 clearBatch.id='clearBatchFromConfig';
 clearBatch.className='text-button hidden';
 clearBatch.textContent='全部移除';
 $('#generate').before(clearBatch);
 const progressSection=document.createElement('section');
 progressSection.id='importJobProgress';
 progressSection.className='hidden';
 progressSection.innerHTML='<h3 id="importJobTitle"></h3><dl id="importJobSettings"></dl><div class="import-progress-footer"><strong>分析进度</strong><progress id="importJobIndicator" aria-label="分析进度"></progress><p id="importJobStatus" role="status" aria-live="polite"></p><button type="button" class="text-button" id="importJobCancel">取消分析</button> <button type="button" class="text-button hidden" id="importJobRetry">重试分析</button></div>';
 importDialog.append(progressSection);
 let viewingJob=null;
 function updateProgress(){
  if(!viewingJob)return;
  const phase=viewingJob.phase;
  const status=states[phase]+(viewingJob.message?' · '+viewingJob.message:'');
  if($('#importJobStatus').textContent!==status)$('#importJobStatus').textContent=status;
  const indicator=$('#importJobIndicator');
  indicator.hidden=!['waiting','analyzing','saving','cancelling','completed'].includes(phase);
  const steps=phase==='analyzing'&&viewingJob.message.match(/(?:第|板块)\s*(\d+)\s*\/\s*(\d+)/);
  if(phase==='completed'){indicator.max=1;indicator.value=1}
  else if(steps&&Number(steps[2])>0){
   indicator.max=Number(steps[2]);indicator.value=Number(steps[1]);
  }else indicator.removeAttribute('value');
  $('#importJobRetry').classList.toggle('hidden',phase!=='retry');
  $('#importJobCancel').classList.toggle('hidden',!['waiting','analyzing'].includes(phase));
 }
 function openProgress(job){
  if(busy||generating){toast('请先关闭当前分析配置。');return}
  viewingJob=job;
  const {providerID,archiveID,documentID,start,end,documentMode,mode}=job.inputs;
  const label=providerID==='subscription'?'ChatGPT 订阅':'Deepseek-Flash';
  const settings=[
   ['分析服务',label],['归档',archives.find(archive=>archive.id===archiveID)?.name||'—'],
   ['资料模式',documentMode==='native'?'中文资料':'外语资料'],
   ['处理方式',mode==='keywords'?'仅提取关键词':'完整预习分析'],
   ['分析范围',documentID?`第 ${start}–${end} 页`:'文本讲义']
  ];
  $('#importJobTitle').textContent=job.inputs.title||job.name;
  $('#importJobSettings').innerHTML=settings.map(([key,value])=>`<div><dt>${esc(key)}</dt><dd>${esc(value)}</dd></div>`).join('');
  importDialog.classList.add('viewing-import-progress');
  progressSection.classList.remove('hidden');
  updateProgress();setOpen(false);showDialog('#importDialog');
 }
 $('#importJobRetry').onclick=()=>{
  if(viewingJob?.phase!=='retry')return;
  const job=viewingJob;
  void (async()=>{
   try{
    const options=await window.prepareDocumentAnalysis?.()||{};
    if(jobs.get(job.id)!==job||job.phase!=='retry')return;
    // A different provider has a different checkpoint fingerprint.
    if(options.providerID&&options.providerID!==job.inputs.providerID)throw Error('请切回该任务原来的分析服务，或重新设置任务。');
    job.phase='waiting';job.message='';renderQueue();pump();
   }catch(error){toast(error.message)}
  })();
 };
 const history=document.createElement('dialog');
 history.innerHTML='<h2>分析记录</h2><p role="status"></p><div style="max-height:55vh;overflow:auto"></div><form method="dialog"><button>关闭</button></form>';
 document.body.append(history);
 $('#queueHistory').onclick=async()=>{
  setOpen(false);
  const status=history.querySelector('p');
  const list=history.querySelector('div');
  status.textContent='正在读取本机记录…';list.replaceChildren();
  history.showModal();
  try{
   const records=await nativeCall('analysisHistory');
   status.textContent=records.length?'':'暂无分析记录。';
   const labels={running:'进行中或中断',completed:'结果已生成',failed:'失败',cancelled:'已取消'};
   for(const record of records){
    const details=document.createElement('details');
    const summary=document.createElement('summary');
    const last=record.entries.at(-1);
    summary.textContent=(record.title||'讲义')+' · '+(labels[record.state]||'')+' · '+new Date(last.time).toLocaleString();
    const entries=document.createElement('ol');
    for(const entry of record.entries){
     const row=document.createElement('li');
     row.textContent=new Date(entry.time).toLocaleTimeString()+' · '+entry.message;
     entries.append(row);
    }
    details.append(summary,entries);list.append(details);
   }
  }catch(error){status.textContent=error.message}
 };
 $('#importJobCancel').onclick=()=>{if(viewingJob)cancelJob(viewingJob)};
 let generating=false;
 let preparing=false, batchMode=false, running=0, commit=Promise.resolve();
 for(const [id,checkpoint] of checkpoints){
  if(checkpoint.kind==='text'&&typeof checkpoint.inputs?.text==='string'&&archives.some(archive=>archive.id===checkpoint.inputs.archiveID)){
   jobs.set(id,{...checkpoint,id,text:checkpoint.inputs.text,phase:'retry',message:'可继续上次的分析。'});
  }
 }
 let activeTextID='';
 let autoOpenID='';
 let pickerTargets=null;
 let pickerTimer,fanTimer;
 let fanOpen=false,fanStart=0,wheelTravel=0;
 const fanSize=6;
 const fanBody=$('#queueFanBody'),fanToggle=$('#importQueueTitle');
 const overflowTop=$('#queueOverflowTop'),overflow=$('#queueOverflow');
 const readyItems=()=>[...jobs.values()];
 window.pendingImportItems=()=>readyItems().map(({id,name,kind,pageCount,phase,archiveID})=>({id,name,kind,pageCount,phase,archiveID}));
 let previousQueue='';
 function notifyHome(){
  const current=JSON.stringify(window.pendingImportItems());
  if(current===previousQueue)return;
  previousQueue=current;
  window.dispatchEvent(new Event('xtudy-imports-changed'));
 }

 function positionPanel(){
  const bounds=document.querySelector('aside').getBoundingClientRect();
  panel.style.left=Math.max(8,Math.min(bounds.right+10,innerWidth-panel.offsetWidth-8))+'px';
  const bottom=Math.max(8,innerHeight-button.getBoundingClientRect().bottom);
  panel.style.bottom=bottom+'px';
  panel.style.setProperty('--queue-room',Math.max(240,innerHeight-bottom-12)+'px');
  const panelBounds=panel.getBoundingClientRect();
  const header=panel.querySelector('.import-queue-header');
  const pivotX=panelBounds.left+header.offsetLeft+header.offsetWidth;
  const pivotY=panelBounds.top+header.offsetTop+header.offsetHeight/2;
  panel.style.setProperty('--queue-pivot',pivotX-panelBounds.left+'px');
  if(!panel.classList.contains('queue-settled')){
   for(const row of $('#importQueueItems').children){
    const parent=row.offsetParent||panel;
    const bounds=parent.getBoundingClientRect();
    row.style.setProperty('--queue-origin-x',pivotX-bounds.left-row.offsetLeft+parent.scrollLeft+'px');
    row.style.setProperty('--queue-origin-y',pivotY-bounds.top-row.offsetTop+parent.scrollTop+'px');
   }
  }
 }
 function setOpen(open){
  const wasOpen=!panel.classList.contains('hidden');
  panel.classList.toggle('hidden',!open);
  if(!open||!wasOpen){
   fanOpen=false;fanStart=0;wheelTravel=0;
   fanBody.classList.add('hidden');
   fanToggle.setAttribute('aria-expanded','false');
   panel.classList.add('queue-controls-only');
  }
  button.setAttribute('aria-expanded',String(open));
  if(!open){clearTimeout(fanTimer);panel.classList.remove('queue-settled');return}
  positionPanel();
  if(!wasOpen)renderQueue();
 }
 function renderQueue(){
  const count=readyItems().length;
  button.textContent=count?`导入列表 · ${count}`:'导入列表';
  $('#queueAnalyzeAll').disabled=![...jobs.values()].some(job=>['ready','retry'].includes(job.phase));
  $('#queueCancelAll').disabled=![...jobs.values()].some(job=>['waiting','analyzing'].includes(job.phase));
  $('#queueRemoveAll').disabled=jobs.size===0;
  const list=$('#importQueueItems');
  const ordered=readyItems().reverse();
  fanStart=Math.max(0,Math.min(fanStart,ordered.length-fanSize));
  const shown=ordered.slice(fanStart,fanStart+fanSize);
  list.innerHTML=shown.map((job,index)=>{
   const canOpen=['ready','retry','waiting','analyzing','saving','cancelling'].includes(job.phase);
   const cancellable=['waiting','analyzing'].includes(job.phase);
   const rank=shown.length-index-1;
   const curve=Math.round(2.8*rank*rank+5*rank);
   const tilt=Math.min(13,rank*2.2);
   const status=states[job.phase]+(job.message?' · '+job.message:'');
   const type=job.kind==='text'?'TXT':'PDF';
   return `<li data-import-row="${esc(job.id)}" style="--queue-curve:${curve}px;--queue-tilt:${tilt}deg;--queue-delay:${rank*20}ms"><button class="queue-document" data-import-job="${esc(job.id)}" title="${esc(job.name)}" ${canOpen?'':'disabled'}><span class="queue-document-label"><strong>${esc(job.name)}</strong><small>${esc(status)}</small></span><span class="queue-document-icon" data-format="${type}" aria-hidden="true">${type}</span></button>${cancellable?`<button class="queue-cancel text-button" data-cancel-job="${esc(job.id)}" aria-label="取消 ${esc(job.name)}">×</button>`:''}</li>`;
  }).join('')||'<li class="queue-empty small muted">暂无导入任务</li>';
  paintStack(overflowTop,ordered.slice(0,fanStart),'上方','上一份');
  paintStack(overflow,ordered.slice(fanStart+shown.length),'下方','下一份');
  if(!panel.classList.contains('hidden'))positionPanel();
  updateProgress();
  notifyHome();
 }
 function paintStack(stack,items,position,direction){
  stack.classList.toggle('hidden',items.length===0);
  stack.setAttribute('aria-label',`${position}有 ${items.length} 份文档，查看${direction}`);
  const closest=position==='上方'?items.slice(-4).reverse():items.slice(0,4);
  stack.innerHTML='<span class="queue-stack-count" aria-hidden="true">'+items.length+'</span>'+
   closest.map((job,index)=>{
    const type=job.kind==='text'?'TXT':'PDF';
    return `<span class="queue-document-icon" data-format="${type}" style="--fold-level:${index}" aria-hidden="true">${type}</span>`;
   }).join('');
 }
 function openFan(expanded){
  fanOpen=expanded;
  fanBody.classList.toggle('hidden',!expanded);
  panel.classList.toggle('queue-controls-only',!expanded);
  fanToggle.setAttribute('aria-expanded',String(expanded));
  clearTimeout(fanTimer);
  panel.classList.remove('queue-settled');
  renderQueue();
  if(expanded){
   positionPanel();
   fanTimer=setTimeout(()=>panel.classList.add('queue-settled'),620);
  }
 }
 fanToggle.onclick=()=>openFan(!fanOpen);
 panel.querySelector('.import-queue-header').onclick=event=>{if(!event.target.closest('button'))openFan(!fanOpen)};
 function shiftFan(amount){
  const next=Math.max(0,Math.min(fanStart+amount,jobs.size-fanSize));
  if(next===fanStart)return;
  const animated=!document.documentElement.classList.contains('reduce-workspace-motion')&&
   !(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
  const oldRows=[...$('#importQueueItems').querySelectorAll('[data-import-row]')];
  const previous=new Map(oldRows.map(row=>[row.dataset.importRow,row.getBoundingClientRect()]));
  const stack=(amount>0?overflow:overflowTop).getBoundingClientRect();
  fanStart=next;
  panel.classList.add('queue-settled');
  renderQueue();
  if(!animated)return;
  for(const row of $('#importQueueItems').querySelectorAll('[data-import-row]')){
   if(!row.animate)continue;
   const bounds=row.getBoundingClientRect(),old=previous.get(row.dataset.importRow);
   const x=old?old.left-bounds.left:stack.right-bounds.right;
   const y=old?old.top-bounds.top:stack.top-bounds.top;
   row.style.transformOrigin='calc(100% - 24px) 50%';
   row.animate([
    {transform:`translate(${x}px,${y}px) perspective(600px) rotateX(${old?0:amount*9}deg) scale(${old?1:.9})`},
    {transform:'translate(0,0)'}
   ],{duration:350,easing:'cubic-bezier(.18,.76,.26,1)'});
  }
 }
 overflow.onclick=()=>shiftFan(1);
 overflowTop.onclick=()=>shiftFan(-1);
 panel.addEventListener('wheel',event=>{
  if(!fanOpen||jobs.size<=fanSize||!event.deltaY||Math.abs(event.deltaX)>Math.abs(event.deltaY))return;
  event.preventDefault();
  const distance=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?100:1);
  if(Math.sign(distance)!==Math.sign(wheelTravel))wheelTravel=0;
  wheelTravel+=distance;
  if(Math.abs(wheelTravel)>=28){
   shiftFan(wheelTravel<0?1:-1);
   wheelTravel=0;
  }
 },{passive:false});
 function openJob(job, configure=false){
  if(!job||['queued','copying'].includes(job.phase))return;
  if(job.phase==='retry'&&job.inputs&&!configure){openProgress(job);return}
  if(job.inputs&&['waiting','analyzing','saving','cancelling','completed'].includes(job.phase)){openProgress(job);return}
  if(generating||busy){
   if(job.phase==='analyzing'){setOpen(false);showDialog('#importDialog')}
   else toast('当前分析结束后可配置下一份文档。');
   return;
  }
  setOpen(false);
  if(job.kind==='text'){
   activeTextID=job.id;
   importedPDF=null;
   replacingCourse=null;
   pdfArchiveTarget='';
   pdfDictionaryTarget='';
   if(!['home','study','exercise'].includes(workspaceModule))selectWorkspace('study');
   renderPDFInput();
   $('#lecture').value=job.text;
   $('#lectureTitle').value=job.name;
   $('#lecture').oninput();
   $('#importError').textContent='';
   showDialog('#importDialog');
   return;
  }
  activeTextID='';
  if(importedPDF?.id===job.id && !replacingCourse && job.phase!=='retry'){showDialog('#importDialog');return}
  replacingCourse=null;
  pdfArchiveTarget=job.archiveID||'';
  pdfDictionaryTarget=job.dictionaryID||'';
  if(!['home','study','exercise'].includes(workspaceModule))selectWorkspace('study');
  window.studyEvent({name:'pdfImported',data:{id:job.id,name:job.name,pageCount:job.pageCount}});
 }
 $('#file').onchange=async event=>{
  const files=[...event.target.files];
  event.target.value='';
  if(!files.length)return;
  const batch=files.map(file=>({id:uuid(),name:file.name.replace(/\.[^.]+$/,''),kind:'text',phase:'queued'}));
  for(const job of batch)jobs.set(job.id,job);
  if(files.length>1){$('#importDialog').close();setOpen(true)}
  renderQueue();
  for(const [index,file] of files.entries()){
   const job=batch[index];
   job.phase='copying';renderQueue();
   try{
    if(file.size>1000000)throw Error('文本文件大于 1 MB，请先拆分。');
    job.text=await file.text();
    job.phase='ready';
    if(files.length===1&&!busy&&!generating)openJob(job);
   }catch(error){
    jobs.delete(job.id);
    if($('#importDialog').open)$('#importError').textContent=error.message;else toast(job.name+'：'+error.message);
   }
   renderQueue();
  }
 };
 button.onclick=()=>setOpen(panel.classList.contains('hidden'));
 $('#queueAddPDF').onclick=()=>nativeCall('choosePDF',{fromQueue:true}).catch(error=>toast(error.message));
 panel.addEventListener('click',event=>{
  const row=event.target.closest('[data-import-job]');
  if(row)openJob(jobs.get(row.dataset.importJob));
  const cancel=event.target.closest('[data-cancel-job]');
  if(cancel)cancelJob(jobs.get(cancel.dataset.cancelJob));

 });
 panel.addEventListener('contextmenu',event=>{
  const row=event.target.closest('[data-import-row]');
  if(!row)return;
  event.preventDefault();event.stopImmediatePropagation();
  menuTarget=null;
  context.innerHTML='<button type="button" data-remove-import-job>移出列表</button>';
  context.querySelector('button').onclick=()=>{
   context.classList.add('hidden');
   removeImports([row.dataset.importRow]);
  };
  positionStoredMenu(event.clientX,event.clientY);
 });
 document.addEventListener('pointerdown',event=>{
  if(!panel.contains(event.target)&&!button.contains(event.target)&&!event.target.closest('[data-remove-import-job]'))setOpen(false);
 });
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!panel.classList.contains('hidden')){
   event.stopImmediatePropagation();
   setOpen(false);button.focus();
  }
 },true);
 addEventListener('resize',()=>{if(!panel.classList.contains('hidden'))positionPanel()});

 const call=nativeCall;
 nativeCall=function(action,args={}){
  if(action==='choosePDF'){
   pickerTargets=args.fromQueue?{}:{archiveID:pdfArchiveTarget,dictionaryID:pdfDictionaryTarget};
   clearTimeout(pickerTimer);
   pickerTimer=setTimeout(()=>{pickerTargets=null},120000);
  }
  return call(action,args);
 };

 const eventBeforeQueue=window.studyEvent;
 window.studyEvent=event=>{
  if(event.name==='openDocumentImport'){
   const job=jobs.get(event.data.id);
   if(job)openJob(job);
   return;
  }
  if(event.name==='removeDocumentImport'){
   removeImports([event.data.id],!!event.data.deleted);
   return;
  }
  if(event.name==='pdfImportRefiled'){
   const job=jobs.get(event.data.id);
   if(job&&['ready','retry'].includes(job.phase))job.archiveID=event.data.archiveID;
   return;
  }
  if(event.name==='analysisProgress'){
   const job=[...jobs.values()].find(job=>job.analysisID===event.data.jobID);
   if(job?.phase==='analyzing'){
    job.message=event.data.message;
    const row=[...$('#importQueueItems').children].find(node=>node.dataset.importRow===job.id);
    const label=row?.querySelector('.queue-document-label small');
    if(label)label.textContent=states[job.phase]+' · '+job.message;
    updateProgress();
   }
   return;
  }
  if(event.name!=='pdfImportQueue'){
   if(event.name==='pdfImported'){
    activeTextID='';
    if(excludedPDFs.delete(event.data.id))saveRemovedImports();
   }
   eventBeforeQueue(event);
   if(event.name==='pdfImported'&&!replacingCourse&&!jobs.has(event.data.id)){
    jobs.set(event.data.id,{...event.data,phase:'ready',archiveID:pdfArchiveTarget,dictionaryID:pdfDictionaryTarget});
    renderQueue();
   }
   return;
  }
  const data=event.data;
  if(data.phase==='queued'||data.phase==='restored'){
   const restored=data.phase==='restored';
   const targets=!restored&&data.fromPicker?pickerTargets||{}:{};
   for(const item of data.items){
    if(restored&&excludedPDFs.has(item.id))continue;
    const archiveID=restored?homeDocuments[item.id]:targets.archiveID;
    const checkpoint=restored?checkpoints.get(item.id):null;
    const usable=checkpoint?.analysisID&&checkpoint.inputs?.documentID===item.id&&archives.some(archive=>archive.id===checkpoint.inputs.archiveID);
    jobs.set(item.id,{...item,...targets,archiveID,phase:restored?'ready':'queued',
     ...(usable?{...checkpoint,phase:'retry',message:'任务已恢复，继续时会读取已保存的进度。'}:{})});
   }
   if(!restored){
    if(data.fromPicker){clearTimeout(pickerTimer);pickerTargets=null}
    if(data.items.length===1&&!viewingJob&&!busy&&!generating&&(!importedPDF||data.fromPicker))autoOpenID=data.items[0].id;
    else{
     autoOpenID='';
     if($('#importDialog').open&&!viewingJob&&!busy&&!generating&&!importedPDF&&!$('#lecture').value.trim())$('#importDialog').close();
     setOpen(true);
    }
   }
  }else{
   const job=jobs.get(data.id);
   if(!job)return;
   if(data.phase==='failed'){
    jobs.delete(job.id);
    if(autoOpenID===data.id)autoOpenID='';
    toast(job.name+'：'+data.message);
    renderQueue();
    return;
   }
   Object.assign(job,data);
   if(data.phase==='ready'&&job.archiveID&&archives.some(archive=>archive.id===job.archiveID)){
    homeDocuments[job.id]=job.archiveID;
    persist();
   }
   if(data.id===autoOpenID){
    if(data.phase==='ready'){
     autoOpenID='';
     if(!busy&&!generating)openJob(job);else setOpen(true);
    }
   }
  }
  renderQueue();
 };

 function analysisInputs(job, currentForm, options){
  const isPDF=job.kind!=='text', count=job.pageCount;
  const start=currentForm&&isPDF?Number($('#pageStart').value):1;
  const end=currentForm&&isPDF?Number($('#pageEnd').value):count;
  const text=isPDF?'':(currentForm?$('#lecture').value:job.text).trim();
  if(isPDF&&(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>count))throw Error('请选择有效页码范围。');
  if(!isPDF&&(text.length<80||text.length>120000))throw Error(job.name+'：请输入80–120,000字符的讲义。');
  const dictionaryID=job.dictionaryID||'';
  return {...options,documentID:isPDF?job.id:null,...(isPDF?{start,end}:{text}),
   title:currentForm?$('#lectureTitle').value.trim():job.name,
   mode:dictionaryID?'keywords':$('#analysisMode').value,
   documentMode:dictionaryID?'foreign':$('#documentMode').value,
   userLanguage:uiSettings.language,
   archiveID:currentForm?$('#archiveTarget').value:(archives.some(archive=>archive.id===job.archiveID)?job.archiveID:$('#archiveTarget').value),
   dictionaryID};
 }
 async function saveCompleted(job,result){
  if(!valid(result))throw Error('模型返回的课程结构不完整，请重试。');
  const {archiveID,dictionaryID}=job.inputs;
  if(!archives.some(archive=>archive.id===archiveID))throw Error('所选归档已不存在。');
  Object.assign(result,{id:uuid(),archiveID,color:'white'});
  const dictionary=dictionaries.find(group=>group.id===dictionaryID);
  let additions=[];
  if(dictionary){
   const keys=new Set(dictionary.entries.map(term=>dictionaryKey(term.en)));
   additions=result.terms.filter(term=>{
    const key=dictionaryKey(term.en);
    if(keys.has(key))return false;
    keys.add(key);return true;
   }).map(term=>({...term,sourceCourseID:result.id,sourceTitle:result.title}));
   if(dictionary.entries.length+additions.length>10000){
    additions=[];toast('词典容量不足，预习结果仍会保存。');
   }
   dictionary.entries.push(...additions);
  }
  courses.push(result);
  try{
   const saved=await persist();
   if(!saved?.saved)throw Error('学习记录保存失败，请重试。');
  }catch(error){
   courses=courses.filter(course=>course!==result);
   if(dictionary)dictionary.entries=dictionary.entries.filter(term=>!additions.includes(term));
   throw error;
  }
  render();if(dictionary)renderDictionary();
 }
 async function runJob(job){
  running++;
  job.phase='analyzing';
  job.message='';
  renderQueue();
  try{
   const {archiveID,dictionaryID,...args}=job.inputs;
   const result=job.result??await nativeCall('analyze',{...args,jobID:job.analysisID});
   job.result=result;
   if(jobs.get(job.id)!==job)return;
   if(job.phase==='cancelling'){job.phase='retry';job.message='已取消';return}
   job.phase='saving';job.message='';renderQueue();
   const save=commit.then(()=>jobs.get(job.id)===job?saveCompleted(job,result):undefined);
   commit=save.catch(()=>{});
   await save;
   job.phase='completed';
   job.message='';
   checkpoints.delete(job.id);
   void saveCheckpoints();
   if(jobs.get(job.id)===job)jobs.delete(job.id);
   toast('已分析并保存《'+job.name+'》',()=>{if(busy)return;active=result.id;selected=0;selectWorkspace('study');window.openStudyDocument?.(result.id)},'打开资料');
  }catch(error){
   job.message=job.phase==='cancelling'?'已取消':error.message;
   job.phase='retry';
  }finally{
   running--;renderQueue();pump();
  }
 }
 window.addEventListener('offline',()=>{
  for(const job of jobs.values())if(job.phase==='waiting'){job.phase='retry';job.message='离线，联网后可继续'}
  renderQueue();
 });
 function pump(){
  if(navigator.onLine===false){
   for(const job of jobs.values())if(job.phase==='waiting'){job.phase='retry';job.message='离线，联网后可继续'}
   renderQueue();return;
  }
  while(running<(window.lectureBridge?1:3)){
   const next=[...jobs.values()].find(job=>job.phase==='waiting');
   if(!next)return;
   void runJob(next);
  }
 }
 function cancelJobs(selected){
  for(const job of selected.filter(job=>job.phase==='waiting')){
   job.phase='retry';job.message='已取消';
  }
  for(const job of selected.filter(job=>job.phase==='analyzing')){
   job.phase='cancelling';job.message='';
   nativeCall('cancelAnalysis',{jobID:job.analysisID}).catch(error=>{
    if(job.phase==='cancelling'){job.phase='analyzing';job.message=error.message;renderQueue()}
    toast(error.message);
   });
  }
  renderQueue();
 }
 function cancelJob(job){cancelJobs([job])}
 $('#queueCancelAll').onclick=()=>{
  const selected=[...jobs.values()].filter(job=>['waiting','analyzing'].includes(job.phase));
  if(selected.length)cancelJobs(selected);
 };
 function saveRemovedImports(){
  uiSettings.removedImportPDFs=[...excludedPDFs];
  persist();
 }
 function removeImports(ids,deleted=false){
  const removed=[];
  for(const id of ids){
   const job=jobs.get(id);
   if(job){
    jobs.delete(id);
    removed.push(job);
    checkpoints.delete(id);
    if(job.kind!=='text'&&job.phase!=='completed'&&!deleted)excludedPDFs.add(id);
   }
   if(deleted)excludedPDFs.delete(id);
   if(autoOpenID===id)autoOpenID='';
  }
  // Drop waiting entries before cancelling active jobs so they cannot start in the freed slots.
  const active=removed.filter(job=>job.phase==='analyzing');
  for(const job of active)nativeCall('cancelAnalysis',{jobID:job.analysisID}).catch(error=>toast(error.message));
  uiSettings.importCheckpoints=Object.fromEntries(checkpoints);
  saveRemovedImports();
  renderQueue();
 }
 function clearImports(){
  if(!jobs.size)return false;
  if([...jobs.values()].some(job=>['waiting','analyzing'].includes(job.phase))&&
   !window.confirm('移除全部导入任务？正在进行和等待中的分析会取消，已保存的资料会保留。'))return false;
  removeImports([...jobs.keys()]);
  return true;
 }
 $('#queueRemoveAll').onclick=clearImports;
 clearBatch.onclick=()=>{if(clearImports())importDialog.close()};
 async function queueAnalysis(wanted,currentJob){
  if(preparing||busy||generating)return;
  if(!$('#archiveTarget').value){openArchiveCreation();toast('请先创建并选择归档。');return}
  preparing=true;
  $('#importError').textContent='';
  try{
   const options=await window.prepareDocumentAnalysis();
   if(wanted.some(job=>jobs.get(job.id)!==job))return;
   const inputs=wanted.map(job=>analysisInputs(job,job===currentJob,options));
   wanted.forEach((job,index)=>{
    job.inputs=inputs[index];
    delete job.result;
    job.archiveID=inputs[index].archiveID;
    job.analysisID=uuid();
    job.phase='waiting';job.message='';
   });
   for(const job of wanted){
    checkpoints.set(job.id,{inputs:job.inputs,analysisID:job.analysisID,archiveID:job.archiveID,kind:job.kind,name:job.name});
   }
   if(!await saveCheckpoints()){
    for(const job of wanted){job.phase='ready';checkpoints.delete(job.id)}
    uiSettings.importCheckpoints=Object.fromEntries(checkpoints);
    throw Error('无法保存分析任务，请检查本机存储后重试。');
   }
   $('#importDialog').close();
   importedPDF=null;activeTextID='';replacingCourse=null;
   pdfArchiveTarget='';pdfDictionaryTarget='';batchMode=false;
   renderPDFInput();
   $('#lecture').value='';$('#lectureTitle').value='';$('#lecture').oninput();
   setOpen(true);renderQueue();pump();
  }catch(error){$('#importError').textContent=error.message;toast(error.message)}
  finally{preparing=false}
 }
 $('#queueAnalyzeAll').onclick=()=>{
  if(busy||generating||preparing){toast('请先完成当前设置或操作。');return}
  const first=[...jobs.values()].find(job=>['ready','retry'].includes(job.phase));
  if(!first)return;
  openJob(first,true);
  batchMode=true;
  clearBatch.classList.remove('hidden');
  $('#generate').textContent='开始批量分析';
  $('#importError').textContent='将使用当前分析服务、处理方式和归档。其他 PDF 默认分析整份。';
 };
 $('#importDialog').addEventListener('close',()=>{
  batchMode=false;
  clearBatch.classList.add('hidden');
  viewingJob=null;
  importDialog.classList.remove('viewing-import-progress');
  progressSection.classList.add('hidden');
  if(!busy)$('#generate').textContent=$('#analysisMode').value==='keywords'?'提取关键词':'生成预习内容';
 });
 const generate=$('#generate').onclick;
 $('#generate').onclick=async function(event){
  if(viewingJob||generating||preparing)return;
  const job=jobs.get(importedPDF?.id||activeTextID);
  if(window.prepareDocumentAnalysis&&!replacingCourse&&(batchMode||job)){
   const wanted=batchMode?[...jobs.values()].filter(job=>['ready','retry'].includes(job.phase)):[job];
   if(wanted.length&&wanted.every(job=>['ready','retry'].includes(job.phase)))await queueAnalysis(wanted,job);
   return;
  }
  if(running){toast('请等待当前批量分析结束。');return}
  generating=true;
  try{await generate.call(this,event)}
  finally{generating=false}
 };
 renderQueue();
})();
