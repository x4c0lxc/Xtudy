(() => {
 window.usesCardLanding=true;
 let cardLanding=['home','study','exercise'].includes(workspaceModule)?workspaceModule:null;
 const baseNavigate=selectWorkspace;
 function updateCardLanding(){
  const landing=cardLanding!==null&&workspaceModule===cardLanding;
  homePage.classList.toggle('hidden',!landing);
  if(landing){
   $('#studyModule').classList.add('hidden');
   $('#exerciseModule')?.classList.add('hidden');
  }
 }
 function showWorkspace(mode){
  window.dismissCardOpening?.();
  boxReturn?.cancel();
  if(fullReader)toggleReader(null);
  cardLanding=['home','study','exercise'].includes(mode)?mode:null;
  if(mode==='exercise')window.exerciseCourseID=null;
  baseNavigate(mode);
  updateCardLanding();
  if(cardLanding&&mode!=='home')void renderHome();
 }
 selectWorkspace=function(mode){
  document.documentElement.classList.remove('reader-direct');
  showWorkspace(mode);
 };
 const studyBack=document.createElement('button');
 studyBack.type='button';
 studyBack.className='secondary';
 studyBack.id='studyBackToCards';
 studyBack.textContent='返回资料';
 studyBack.onclick=()=>returnToCards('study');
 $('#studyModule .top').prepend(studyBack);
 window.addEventListener('click',event=>{
  const courseButton=event.target.closest('#courses [data-course]');
  if(courseButton&&['study','exercise'].includes(workspaceModule)){
   const course=courses.find(item=>item.id===courseButton.dataset.course);
   if(course){
    event.preventDefault();event.stopImmediatePropagation();
    // Route both the library and an open reader through the same selection handler.
    openCard({course},null,cardLanding?'source':tab);
    return;
   }
  }
  if(event.target.closest('[data-exercise-back]')){
   event.preventDefault();
   event.stopImmediatePropagation();
   returnToCards('exercise');
  }
 },true);
 const sidebar=document.querySelector('aside');
 const root=document.documentElement;
 const views=[
   ['home','资料库','M3 5.5h12v9H3zM3 8h12'],
   ['study','预习','M5 3h6l3 3v9H5zM8 8h3M8 11h3'],
   ['dictionary','词典','M3.5 4.5H8v10H3.5zM9 4.5h5.5v10H9'],
   ['exercise','习题','M4 3.5h10v11H4zM6.5 9l1.5 1.5 3.5-4'],
   ['progress','学习进度','M3.5 14.5h11M5 12V8M9 12V5M13 12V3']
 ];
 const viewBar=document.createElement('nav');viewBar.className='view-bar';viewBar.setAttribute('aria-label','工作区视图');
 const viewButtons=new Map();
 for(const [id,label,path] of views){
  const button=document.createElement('button');button.type='button';button.title=label;button.setAttribute('aria-label',label);
  button.innerHTML='<svg aria-hidden="true" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
  button.onclick=()=>selectWorkspace(id);viewBar.append(button);viewButtons.set(id,button);
 }
 sidebar.querySelector('.brand').after(viewBar);
 const renderViewBar=renderNavigation;
 renderNavigation=function(){
  renderViewBar();
  for(const [mode,button] of viewButtons)button.setAttribute('aria-current',mode===workspaceModule?'page':'false');
 };
 const sidebarSettings=document.createElement('label');
 sidebarSettings.className='sidebar-setting';
 sidebarSettings.innerHTML='<span>自动隐藏左侧菜单栏</span><input type="checkbox" id="autoHideSidebar" role="switch"><span class="workspace-switch" aria-hidden="true"></span>';
 $('#appearanceSettings').append(sidebarSettings);
 const edge=document.createElement('button');
 edge.type='button';edge.id='sidebarEdge';edge.setAttribute('aria-label','显示左侧菜单栏');
 const grip=document.createElement('div');
 grip.id='sidebarGrip';grip.tabIndex=0;grip.setAttribute('role','separator');
 grip.setAttribute('aria-label','调整左侧菜单栏宽度');grip.setAttribute('aria-orientation','vertical');
 grip.setAttribute('aria-valuemin','170');grip.setAttribute('aria-valuemax','420');
 sidebar.after(edge,grip);
 const motionSettings=document.createElement('label');
 motionSettings.className='sidebar-setting';
 motionSettings.innerHTML='<span>减少动态效果</span><input type="checkbox" id="reduceWorkspaceMotion" role="switch"><span class="workspace-switch" aria-hidden="true"></span>';
 $('#appearanceSettings').append(motionSettings);
 const backgroundSettings=document.createElement('div');
 backgroundSettings.className='background-settings';
 backgroundSettings.innerHTML='<div><label for="backgroundTransparency">背景透明度</label><output for="backgroundTransparency" id="backgroundTransparencyValue"></output></div><input type="range" id="backgroundTransparency" min="0" max="100" step="any">';
 $('#appearanceSettings').append(backgroundSettings);
 const transparency=$('#backgroundTransparency');
 let backdropScheduled=false;
 function syncBackdrop(){
  if(backdropScheduled)return;
  backdropScheduled=true;
  queueMicrotask(()=>{
   backdropScheduled=false;
   nativeCall('workspaceBackdrop',{transparency:Number(transparency.value),dark:root.dataset.theme==='dark'})
    .then(result=>root.classList.toggle('native-workspace-backdrop',result?.applied===true))
    .catch(()=>root.classList.remove('native-workspace-backdrop'));
  });
 }
 new MutationObserver(syncBackdrop).observe(root,{attributes:true,attributeFilter:['data-theme','data-palette']});
 function updateTransparency(value){
  const amount=Number.isFinite(value)?Math.max(0,Math.min(100,value)):0;
  transparency.value=String(amount);
  root.style.setProperty('--workspace-tint',(100-amount)+'%');
  root.classList.toggle('translucent-workspace',amount>0);
  syncBackdrop();
  const label=Math.round(amount)+'%';
  $('#backgroundTransparencyValue').value=label;
  transparency.setAttribute('aria-valuetext',label);
  return amount;
 }
 updateTransparency(uiSettings.backgroundTransparency);
 transparency.oninput=()=>{uiSettings.backgroundTransparency=updateTransparency(Number(transparency.value))};
 transparency.onchange=()=>persist();
 const reduceMotion=$('#reduceWorkspaceMotion');
 reduceMotion.checked=uiSettings.reduceMotion===true;
 function applyMotion(){
  root.classList.toggle('reduce-workspace-motion',reduceMotion.checked);
 }
 function prefersReducedMotion(){
  return reduceMotion.checked||(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
 }
 reduceMotion.onchange=()=>{
  uiSettings.reduceMotion=reduceMotion.checked;
  applyMotion();persist();
 };
 applyMotion();
 const setting=$('#autoHideSidebar');
 function setWidth(width){
  const value=Math.max(170,Math.min(420,width));
  root.style.setProperty('--sidebar-width',value+'px');
  grip.setAttribute('aria-valuenow',String(value));
  return value;
 }
 function setAutoHide(enabled){
  setting.checked=enabled;
  root.classList.toggle('sidebar-autohide',enabled);
  root.classList.remove('sidebar-revealed');
 }
 let width=setWidth(Number(uiSettings.sidebarWidth)||238);
 setAutoHide(uiSettings.sidebarAutoHide===true);
 setting.onchange=()=>{uiSettings.sidebarAutoHide=setting.checked;setAutoHide(setting.checked);persist()};
 edge.onpointerenter=edge.onfocus=edge.onclick=()=>root.classList.add('sidebar-revealed');
 edge.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();sidebar.querySelector('button')?.focus()}};
 sidebar.onpointerleave=()=>{if(!sidebar.querySelector(':focus-visible')&&!root.classList.contains('sidebar-popup'))root.classList.remove('sidebar-revealed')};
 document.addEventListener('focusin',event=>{
  if(!sidebar.contains(event.target)&&event.target!==edge&&!event.target.closest('#importQueuePanel'))root.classList.remove('sidebar-revealed');
 });
 new MutationObserver(()=>{
  const shown=$('#importQueueButton').getAttribute('aria-expanded')==='true';
  root.classList.toggle('sidebar-popup',shown);
  if(!shown&&!sidebar.matches(':hover')&&!sidebar.contains(document.activeElement))root.classList.remove('sidebar-revealed');
 }).observe($('#importQueueButton'),{attributes:true,attributeFilter:['aria-expanded']});
 function saveWidth(){uiSettings.sidebarWidth=width;persist();window.dispatchEvent(new Event('resize'))}
 grip.onpointerdown=event=>{
  if(event.button!==0)return;
  grip.setPointerCapture(event.pointerId);
  root.classList.add('sidebar-resizing');
 };
 grip.onpointermove=event=>{if(grip.hasPointerCapture(event.pointerId))width=setWidth(event.clientX)};
 grip.onlostpointercapture=()=>{root.classList.remove('sidebar-resizing');saveWidth()};
 grip.onkeydown=event=>{
  if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
  event.preventDefault();width=setWidth(width+(event.key==='ArrowLeft'?-12:12));saveWidth();
 };

 const closedGroups=new Set();
 function headings(text){
  return String(text||'').split(/\r?\n/).map(line=>line.trim()).filter(line=>
   /^(?:#{1,3}\s+\S.{0,110}|\d{1,2}\.\d{1,2}\.?\s+[\p{L}].{0,105}|第\s*[一二三四五六七八九十百零\d]+\s*[章节篇]\s*\S.{0,100})$/u.test(line)
  ).map(line=>line.replace(/^#+\s+/,''));
 }
 function outlineGroups(course, entries){
  const sourceHeadings=headings(course.source);
  const hasNumbered=sourceHeadings.some(line=>/^\d+\.\d+\.?\s|^第.*[章节篇]/u.test(line));
  const isPreferred=line=>!hasNumbered||/^\d+\.\d+\.?\s|^第.*[章节篇]/u.test(line);
  const source=String(course.source||'');
  let offset=0;
  const boundaries=sourceHeadings.filter(isPreferred).flatMap(title=>{
   const index=source.indexOf(title,offset);
   if(index<0)return [];
   offset=index+title.length;
   return [{title,index}];
  });
  const groups=[];
  let section='',position=0;
  entries.forEach((item,index)=>{
   const excerpt=item.sourceExcerpt||course.sourceBlocks?.find(block=>block.id===item.blockID)?.parts?.map(part=>part.text).join('\n')||'';
   const local=headings(excerpt).filter(isPreferred);
   const candidates=[excerpt.split(/\r?\n/).find(line=>line.trim().length>=10),item.quote,item.en,item.title];
   let located=-1;
   for(const value of candidates){
    if(typeof value!=='string'||value.trim().length<5)continue;
    located=source.indexOf(value.trim(),position);
    if(located>=0)break;
   }
   if(located>=0)position=located;
   const anchored=located>=0?boundaries.filter(boundary=>boundary.index<=located).at(-1)?.title:null;
   if(boundaries.length||local.length){
    const title=local[0]||anchored||section||'导读';
    if(groups.at(-1)?.title!==title)groups.push({title,indices:[]});
    groups.at(-1).indices.push(index);
    section=local.at(-1)||title;
    return;
   }
   const firstIndex=index-index%3;
   if(index===firstIndex)groups.push({title:entries[firstIndex].title,indices:[]});
   groups.at(-1).indices.push(index);
  });
  return groups;
 }
 function paintOutline(scroll){
  const list=$('#items'),entries=items(),rows=[...list.querySelectorAll('[data-item]')];
  if(!entries.length){
   if(!courses.length)$('#detail').innerHTML='<p class="muted">导入讲义后，预习内容会显示在这里。</p>';
   return;
  }
  if(rows.length!==entries.length)return;
  const tree=document.createDocumentFragment();
  outlineGroups(current(),entries).forEach(({title,indices})=>{
   const group=document.createElement('details');
   group.className='outline-branch';
   const key=active+':'+indices[0];
   group.open=!closedGroups.has(key);
   const summary=document.createElement('summary');
   summary.textContent=title;
   group.append(summary,...indices.map(index=>rows[index]));
   summary.onclick=()=>{if(group.open)closedGroups.add(key);else closedGroups.delete(key)};
   tree.append(group);
  });
  list.replaceChildren(tree);
  list.scrollTop=scroll;
 }
 const beforeTree=render;
 render=function(){beforeTree();paintOutline($('#items').scrollTop)};

 let fullReader=null,requestedNative=false;
 function showReaderFullscreen(host){
  fullReader=host;
  root.classList.toggle('reader-fullscreen',!!host);
  document.querySelectorAll('.reader-expanded').forEach(node=>node.classList.remove('reader-expanded'));
  host?.classList.add('reader-expanded');
  document.querySelectorAll('[data-reader-fullscreen]').forEach(button=>{
   const expanded=!!host&&host.contains(button);
   button.textContent=expanded?'退出全屏':'全屏';
   button.setAttribute('aria-pressed',String(expanded));
  });
 }
 function toggleReader(host){
  requestedNative=!!host;
  showReaderFullscreen(host);
  nativeCall('readerFullscreen',{enabled:!!host}).catch(()=>{});
 }
 const readerEvent=window.studyEvent;
 window.studyEvent=event=>{
  if(event.name==='readerFullscreenExited'){requestedNative=false;showReaderFullscreen(null);return}
  readerEvent(event);

 };
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&fullReader&&!document.querySelector('dialog[open]')){
   event.stopImmediatePropagation();toggleReader(null);
  }
 },true);
 const beforeFullscreen=render;
 render=function(){
  beforeFullscreen();
  updateCardLanding();
  if(fullReader&&(!fullReader.isConnected||!fullReader.classList.contains('document-reader')||fullReader.closest('.hidden'))){
   if(requestedNative)toggleReader(null);else showReaderFullscreen(null);
  }
  for(const bar of document.querySelectorAll('.document-reader .reader-toolbar')){
   const host=bar.closest('.document-reader');
   if(bar.querySelector('[data-reader-fullscreen]'))continue;
   const button=document.createElement('button');
   button.type='button';button.className='secondary';button.dataset.readerFullscreen='';
   button.textContent=fullReader===host?'退出全屏':'全屏';
   button.setAttribute('aria-pressed',String(fullReader===host));
   button.onclick=()=>toggleReader(fullReader===host?null:host);
   bar.append(button);
  }
 };

 const boxColors=uiSettings.archiveBoxColors&&typeof uiSettings.archiveBoxColors==='object'?uiSettings.archiveBoxColors:{};
 const isBoxColor=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
 const palette=document.createElement('section');
 palette.id='archiveBoxPalette';
 palette.className='context-menu hidden';
 palette.innerHTML='<label for="archiveBoxColor">更改牌盒颜色</label><div id="boxSwatches"></div><label class="box-color-custom" for="archiveBoxColor">自选颜色 <input type="color" id="archiveBoxColor" value="#536d8b"></label><button class="text-button" id="resetBoxColor">恢复默认</button>';
 document.body.append(palette);
 const swatches=['#536d8b','#946071','#557b70','#86663d','#655986','#59636d'];
 $('#boxSwatches').innerHTML=swatches.map(color=>`<button type="button" data-box-color="${color}" style="--swatch:${color}" aria-label="${color}"></button>`).join('');
 let colorBoxID=null;
 function applyBoxColor(value,save){
  if(colorBoxID===null)return;
  if(value&&!isBoxColor(value))return;
  if(value)boxColors[colorBoxID]=value;else delete boxColors[colorBoxID];
  const box=[...homePage.querySelectorAll('[data-archive-box]')].find(node=>node.dataset.archiveBox===colorBoxID);
  if(value)box?.style.setProperty('--box-stroke',value);
  else box?.style.removeProperty('--box-stroke');
  if(save){uiSettings.archiveBoxColors=boxColors;persist()}
 }
 function openBoxPalette(box,x,y){
  colorBoxID=box.dataset.archiveBox;
  const color=boxColors[colorBoxID]||getComputedStyle(box).getPropertyValue('--box-stroke').trim();
  $('#archiveBoxColor').value=isBoxColor(color)?color:'#536d8b';
  palette.classList.remove('hidden');
  palette.style.left=Math.max(8,Math.min(x,innerWidth-palette.offsetWidth-8))+'px';
  palette.style.top=Math.max(8,Math.min(y,innerHeight-palette.offsetHeight-8))+'px';
 }
 $('#archiveBoxColor').oninput=event=>applyBoxColor(event.target.value,false);
 $('#archiveBoxColor').onchange=event=>applyBoxColor(event.target.value,true);
 $('#boxSwatches').onclick=event=>{
  const color=event.target.closest('[data-box-color]')?.dataset.boxColor;
  if(color){$('#archiveBoxColor').value=color;applyBoxColor(color,true)}
 };
 $('#resetBoxColor').onclick=()=>{applyBoxColor('',true);palette.classList.add('hidden')};
 document.addEventListener('pointerdown',event=>{if(!palette.contains(event.target))palette.classList.add('hidden')});
 document.addEventListener('keydown',event=>{if(event.key==='Escape')palette.classList.add('hidden')});
 let pendingMove=null;
 const saveStoredMove=$('#confirmStoredMove').onclick;
 $('#confirmStoredMove').onclick=async function(event){
  if(!pendingMove)return saveStoredMove.call(this,event);
  const row=pendingMove,target=$('#storedMoveTarget').value;
  if(!target){$('#storedMoveError').textContent='请选择归档。';return}
  if(target===row.destination||await moveCard(row,target))$('#moveStoredArchive').close();
 };
 $('#moveStoredArchive').addEventListener('close',()=>{pendingMove=null});
 function pendingCardMenu(row,event){
  event.preventDefault();event.stopImmediatePropagation();
  menuTarget=null;
  context.innerHTML='<button data-configure-document>配置文档…</button><button data-move-document>改变归档目录…</button><button data-remove-pending-list>移出列表</button>'+
   (row.pdf?.pageCount?'<button data-delete-pending-copy>删除导入副本…</button>':'');
  const configure=context.querySelector('[data-configure-document]');
  configure.disabled=['queued','copying'].includes(row.phase);
  configure.textContent=['waiting','analyzing','saving','cancelling'].includes(row.phase)?'查看分析进度…':'配置文档…';
  configure.onclick=()=>{context.classList.add('hidden');openCard(row)};
  const move=context.querySelector('[data-move-document]');
  move.textContent='选择分析归档…';
  move.disabled=!archives.length||!['ready','retry'].includes(row.phase);
  move.onclick=()=>{
   pendingMove=row;
   $('#storedMoveTarget').innerHTML=archiveOptions(false);
   if(row.destination)$('#storedMoveTarget').value=row.destination;
   $('#storedMoveError').textContent='';
   context.classList.add('hidden');showDialog('#moveStoredArchive');
  };
  context.querySelector('[data-remove-pending-list]').onclick=()=>{
   context.classList.add('hidden');window.studyEvent({name:'removeDocumentImport',data:{id:row.key}});
  };
  const removeCopy=context.querySelector('[data-delete-pending-copy]');
  if(removeCopy)removeCopy.disabled=!['ready','retry'].includes(row.phase);
  if(removeCopy)removeCopy.onclick=async()=>{
   context.classList.add('hidden');
   if(!window.confirm('删除这份未分析的本机导入副本？电脑上的原始 PDF 会保留。'))return;
   try{
    await nativeCall('removePendingPDF',{id:row.key});
    delete homeDocuments[row.key];
    window.studyEvent({name:'removeDocumentImport',data:{id:row.key,deleted:true}});
    if(importedPDF?.id===row.key){importedPDF=null;renderPDFInput()}
    await renderHome();
   }catch(error){toast(error.message)}
  };
  positionStoredMenu(event.clientX,event.clientY);
 }
 homePage.addEventListener('contextmenu',event=>{
  const card=event.target.closest('[data-box-card]');
  const box=event.target.closest('[data-archive-box]');
  if(!box&&!card)return;
  palette.classList.add('hidden');
  pendingMove=null;
  if(card){
   const row=documents.find(document=>document.key===card.dataset.boxCard);
   if(!row)return;
   if(row.course){
    showStoredMenu(event,'course',row.course.id);
    const remove=document.createElement('button');
    remove.type='button';remove.textContent='移出列表';
    remove.onclick=()=>{
     context.classList.add('hidden');window.studyEvent({name:'removeDocumentImport',data:{id:row.key}});
    };
    context.append(remove);
    positionStoredMenu(event.clientX,event.clientY);
   }
   else pendingCardMenu(row,event);
   return;
  }
  if(!showStoredMenu(event,'archive',box.dataset.archiveBox)){
   event.preventDefault();event.stopImmediatePropagation();
   menuTarget=null;
   context.replaceChildren();
  }
  const marker=context.querySelector('.color-choices');
  if(marker){marker.previousElementSibling?.remove();marker.remove()}
  const custom=document.createElement('button');
  custom.type='button';custom.dataset.chooseBoxColor='';
  custom.textContent='自选牌盒颜色…';
  custom.onclick=()=>{
   context.classList.add('hidden');
   openBoxPalette(box,event.clientX,event.clientY);
  };
  context.append(custom);
  positionStoredMenu(event.clientX,event.clientY);
 });
 const positions=uiSettings.archiveBoxPositions&&typeof uiSettings.archiveBoxPositions==='object'?uiSettings.archiveBoxPositions:{};
 let expandedBox=null,boxDrag=null,boxReturn=null,ignoreClick=false,dealTimer,homeQueueDirty=false;
 function boxDocuments(){
  const rows=[];
  const known=new Set();
  for(const course of [...courses].reverse()){
   if(course.documentID&&known.has(course.documentID))continue;
   if(course.documentID)known.add(course.documentID);
   rows.push({key:course.documentID||course.id,course,title:course.title,pdf:recentPDFs.find(pdf=>pdf.id===course.documentID),box:course.archiveID||''});
  }
  for(const task of window.pendingImportItems()){
   if(known.has(task.id))continue;
   rows.push({key:task.id,title:task.name,box:'',destination:task.archiveID,phase:task.phase,
    pdf:task.kind==='text'?null:{id:task.id,pageCount:task.pageCount}});
  }
  return rows;
 }
 let documents=[];
 let previousLayout;
 function defaultPosition(index){return {x:22+(index%3)*156,y:24+Math.floor(index/3)*212}}
 function sizeCanvas(){
  const stage=$('#boxCanvas');
  if(!stage)return;
  let right=0,bottom=0;
  for(const box of stage.querySelectorAll('[data-archive-box]')){
   right=Math.max(right,parseFloat(box.style.left)+156);
   bottom=Math.max(bottom,parseFloat(box.style.top)+212);
  }
  stage.style.width='max(100%, '+right+'px)';
  stage.style.height='max(100%, '+bottom+'px)';
 }
 function drawCards(deal=false){
  boxReturn?.cancel();
  const spread=$('#boxSpread');
  if(!spread)return;
  clearTimeout(dealTimer);
  spread.classList.remove('dealing');
  spread.classList.toggle('hidden',expandedBox===null);
  for(const box of homePage.querySelectorAll('[data-archive-box]'))box.setAttribute('aria-expanded',String(box.dataset.archiveBox===expandedBox));
  if(expandedBox===null){spread.replaceChildren();return}
  const rows=documents.filter(document=>document.box===expandedBox);
  const name=archives.find(archive=>archive.id===expandedBox)?.name||'未分析';
  spread.setAttribute('aria-label',name+'牌盒内的文档');
  const cardWidth=108;
  const room=Math.max(cardWidth, (spread.clientWidth||Math.min(920,innerWidth-240))-88);
  const rowCapacity=1+Math.floor((room-cardWidth)/82);
  const fans=[];
  for(let start=0;start<rows.length;start+=rowCapacity)fans.push(rows.slice(start,start+rowCapacity));
  const spreadHeader=`<header class="box-spread-header"><h2>${esc(name)}</h2><small>${rows.length} 份资料</small><button class="secondary" data-close-box>收起</button></header>`;
  spread.innerHTML=spreadHeader+(fans.length?fans.map(fan=>{
   const step=Math.min(88,(room-cardWidth)/Math.max(1,fan.length-1));
   return `<div class="box-card-grid" style="--card-overlap:${cardWidth-step}px">${fan.map(row=>
    `<button class="document-card" data-box-card="${esc(row.key)}" title="${esc(row.title)}" style="--document-label:${labelColors[row.course?.color]||'transparent'}"><div class="document-card-cover"><span>${row.pdf?'PDF':'文档'}</span><img alt="" hidden draggable="false"></div><strong>${esc(row.title)}</strong><small>${row.course?'已分析':['queued','copying'].includes(row.phase)?'正在导入':['waiting','analyzing','saving','cancelling'].includes(row.phase)?'分析任务':'待分析'}</small></button>`
   ).join('')}</div>`;
  }).join(''):'<p class="muted">这个牌盒还没有资料。</p>');
  spread.classList.toggle('stacked-spread',fans.length>1);
  const cards=[];
  for(const fan of spread.querySelectorAll('.box-card-grid')){
   const hand=[...fan.children],middle=(hand.length-1)/2,extent=Math.max(1,middle);
   for(const [index,card] of hand.entries()){
    const position=(index-middle)/extent;
    card.style.setProperty('--card-angle',position*Math.min(15,5*middle)+'deg');
    card.style.setProperty('--card-arc',Math.pow(position,2)*Math.min(25,8*middle)+'px');
    card.style.setProperty('--card-order',String(index+1));
    cards.push(card);
   }
  }
  if(deal&&cards.length&&!prefersReducedMotion()){
   const box=[...homePage.querySelectorAll('[data-archive-box]')].find(node=>node.dataset.archiveBox===expandedBox);
   const origin=box?.getBoundingClientRect();
   spread.classList.add('measuring-deal');
   if(origin)for(const [index,card] of cards.entries()){
    const rect=card.getBoundingClientRect();
    card.style.setProperty('--card-origin-x',(origin.left+origin.width/2-rect.left-rect.width/2)+'px');
    card.style.setProperty('--card-origin-y',(origin.top+15-rect.top-rect.height/2)+'px');
    card.style.setProperty('--card-delay',Math.min(index,15)*24+'ms');
   }
   spread.classList.remove('measuring-deal');
   spread.classList.add('dealing');
   dealTimer=setTimeout(()=>spread.classList.remove('dealing'),780);
  }
  const pending=rows.map((row,index)=>({row,card:cards[index]})).filter(entry=>entry.row.pdf?.pageCount);
  let next=0;
  async function loadCover(){
   while(next<pending.length){
    const {row,card}=pending[next++];
    if(!card.isConnected)return;
    try{
     const url=await coverFor(row.pdf.id);
     if(!card.isConnected)return;
     const image=card.querySelector('img');
     image.src=url;image.hidden=false;card.querySelector('.document-card-cover span').hidden=true;
    }catch{}
   }
  }
  void loadCover();void loadCover();
 }
 paintHome=function(request=++homeRequest){
  if(request!==homeRequest)return;
  if(boxReturn){homeQueueDirty=true;return}
  documents=boxDocuments();
  const unfiled=documents.some(document=>!document.box);
  const boxes=archives.map(archive=>({id:archive.id,name:archive.name,color:archive.color,path:archive.parentID?archives.find(parent=>parent.id===archive.parentID)?.name:''}));
  if(unfiled)boxes.unshift({id:'',name:'未分析'});
  if(expandedBox!==null&&!boxes.some(box=>box.id===expandedBox))expandedBox=null;
  const previous=$('#boxViewport'), previousSearch=$('#librarySearch');
  const queryText=previousSearch?.value||'', focusSearch=previousSearch&&document.activeElement===previousSearch;
  const scroll=[previous?.scrollLeft||0,previous?.scrollTop||0];
  const title={home:'资料库',study:'预习',exercise:'习题'}[workspaceModule]||'资料库';
  const archiveCount=archives.length+' 个归档 · '+documents.length+' 份资料';
  homePage.innerHTML=`<header class="home-header"><div><h1>${title}</h1><p class="library-count">${archiveCount}</p></div><div class="home-box-actions"><button class="secondary" data-create-box>新建归档</button><button class="primary" data-box-import>导入 PDF</button></div></header><div id="boxViewport"><div id="boxCanvas">${boxes.map((box,index)=>{
   const position=positions[box.id]||defaultPosition(index);
   const markedColor=box.color&&box.color!=='white'?labelColors[box.color]:null;
   const stroke=isBoxColor(boxColors[box.id])?boxColors[box.id]:markedColor;
   return `<button type="button" class="archive-box" data-archive-box="${esc(box.id)}" aria-controls="boxSpread" aria-expanded="false" style="left:${Math.max(0,Number(position.x)||0)}px;top:${Math.max(0,Number(position.y)||0)}px;${stroke?'--box-stroke:'+stroke:''}"><span class="archive-box-emblem" aria-hidden="true"></span><strong>${esc(box.name)}</strong><span class="archive-box-meta">${box.path?esc(box.path)+' · ':''}${documents.filter(document=>document.box===box.id).length} 份资料</span></button>`;
  }).join('')}${boxes.length?'':'<div class="library-empty"><span class="empty-pages" aria-hidden="true"></span><h2>还没有讲义</h2><p class="muted">可以选择 PDF，也可以把文件拖到窗口里。</p><button class="primary" data-box-import>导入第一份讲义</button></div>'}</div></div><section id="boxSpread" class="hidden" aria-label="牌盒内的文档"></section>`;
  const tools=document.createElement('div');tools.className='library-actions';
  const last=documents.find(row=>row.course&&row.course.id===uiSettings.lastReader);
  homePage.classList.toggle('has-resume',!!last);
  if(last){
   const wrap=document.createElement('div');wrap.className='library-resume-wrap';
   const resume=document.createElement('button');resume.className='secondary library-resume';
   const position=last.course.readerPositions?.['study:'+last.course.id];
   const section=last.course.sections.find(group=>group.items.some(item=>item.blockID&&item.blockID===position?.blockID));
   const page='第 '+(position?.page||1)+' 页';
   resume.innerHTML=`<span class="resume-glyph" aria-hidden="true">↗</span><span class="resume-copy"><span class="resume-label">继续学习</span><strong>${esc(last.title)}${section?' · '+esc(section.name):''}</strong></span><span class="resume-page">${page}</span>`;
   resume.setAttribute('aria-label','继续学习 · '+last.title+' · '+page);
   resume.onclick=()=>enterDocument(last.course,'study','source');
   wrap.append(resume);tools.append(wrap);
  }
  const search=document.createElement('input');search.type='search';search.id='librarySearch';search.value=queryText;search.placeholder='搜索讲义、小节、笔记或术语';search.setAttribute('aria-label',search.placeholder);
  const command=document.createElement('div');command.className='library-command';command.append(search);tools.append(command);
  const results=document.createElement('div');results.className='library-results';
  search.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();results.querySelector('button')?.click()}};
  search.oninput=()=>{
   results.replaceChildren();const query=search.value.trim().toLowerCase();if(!query&&!uiSettings.compactLibrary)return;
   for(const row of documents){
    const matches=text=>typeof text==='string'&&text.toLowerCase().includes(query);
    const matchesItem=item=>[item.title,item.sourceExcerpt,item.personalNote].some(matches);
    const section=query&&row.course?.sections?.find(group=>matches(group.name)||group.items.some(matchesItem));
    const item=section&&(section.items.find(matchesItem)||section.items[0]);
    const term=query&&row.course?.terms?.find(t=>[t.en,t.zh].some(matches));
    if(query&&!matches(row.title)&&!item&&!term)continue;
    const button=document.createElement('button');button.className='secondary library-result';
    const label=row.title+(item?' · '+item.title:term?' · '+term.en:'');
    const detail=archives.find(archive=>archive.id===row.box)?.name||'未归档';
    button.innerHTML=`<span class="library-format" aria-hidden="true">${row.pdf||row.course?.documentID?'PDF':'TXT'}</span><strong>${esc(label)}</strong><small>${esc(detail)}</small>`;
    button.onclick=()=>{
     if(!item&&!term){openCard(row);return}
     enterDocument(row.course,'study',item?'outline':'terms');
     if(item){
      selected=Math.max(0,items().indexOf(item));render();
      if(item.blockID)window.openEmbeddedSource(undefined,item.blockID);
     }
    };
    results.append(button);
   }
   if(!results.children.length)results.textContent=query?'没有匹配的资料':'导入讲义后，资料会显示在这里。';
  };
  const tidy=document.createElement('button');tidy.className='secondary';tidy.textContent='整理牌盒';
  tidy.onclick=()=>{previousLayout={...positions};for(const key of Object.keys(positions))delete positions[key];uiSettings.archiveBoxPositions=positions;persist();paintHome()};
  const mistakes=documents.flatMap(row=>Object.entries(row.course?.exercises||{}).flatMap(([block,record])=>record.questions.filter(q=>q.needsPractice).map(q=>({row,block,q}))));
  if(mistakes.length){
   const review=document.createElement('button');
   review.className='secondary';
   const due=()=>mistakes.filter(({q})=>!q.reviewDue||q.reviewDue<=Date.now());
   function updateLabel(){review.textContent='错题本 · '+due().length+' 道待复习'}
   const reviewPanel=document.createElement('dialog');
   const heading=document.createElement('h2');heading.textContent='错题本';
   const close=document.createElement('button');close.className='close';close.textContent='×';close.setAttribute('aria-label','关闭错题本');close.onclick=()=>reviewPanel.close();
   const list=document.createElement('div');list.className='mistake-list';
   const filter=document.createElement('button');filter.className='secondary';
   let showAll=false;
   filter.onclick=()=>{showAll=!showAll;paintMistakes()};
   function paintMistakes(){
    filter.textContent=showAll?'只看待复习':'查看全部';
    list.replaceChildren();
    const rows=showAll?mistakes:due();
    if(!rows.length)list.textContent='没有到期的错题。';
    for(const {row,block,q} of rows){
     const card=document.createElement('article');
     const title=document.createElement('h3');title.textContent=row.title;
     const question=document.createElement('div');question.className='markdown';question.innerHTML=studyMarkdown(q.question);
     const answer=document.createElement('details');
     answer.innerHTML='<summary>查看答案</summary>'+studyMarkdown(q.answer);
     const notes=document.createElement('textarea');notes.className='personal-annotation';notes.setAttribute('aria-label','错因笔记');
     notes.placeholder='记下卡在哪一步';notes.value=q.mistakeNote||'';
     notes.onchange=()=>{q.mistakeNote=notes.value;void persist()};
     const actions=document.createElement('div');actions.className='library-actions';
     const source=document.createElement('button');source.className='secondary';source.textContent='回到原文';source.onclick=()=>{reviewPanel.close();enterDocument(row.course,'study','source');window.openEmbeddedSource(null,block)};
     actions.append(source);
     for(const [label,known] of [['还不熟',false],['独立做对',true]]){
      const button=document.createElement('button');button.className='secondary';button.textContent=label;
      button.onclick=async()=>{
       const oldStage=q.reviewStage,oldDue=q.reviewDue;
       q.reviewStage=known?Math.min((q.reviewStage||0)+1,4):0;
       q.reviewDue=Date.now()+[1,3,7,14,30][q.reviewStage]*86400000;
       for(const control of actions.children)control.disabled=true;
       if(!(await persist())?.saved){q.reviewStage=oldStage;q.reviewDue=oldDue;for(const control of actions.children)control.disabled=false;return}
       updateLabel();paintMistakes();filter.focus();
      };
      actions.append(button);
     }
     if(q.reviewDue>Date.now()){
      const next=document.createElement('p');next.className='small muted';next.textContent='下次复习 '+new Date(q.reviewDue).toLocaleDateString('zh-CN');card.append(next);
     }
     card.append(title,question,answer,notes,actions);list.append(card);
    }
   }
   reviewPanel.append(close,heading,filter,list);
   review.onclick=()=>{paintMistakes();review.after(reviewPanel);openStudyDialog(reviewPanel)};
   updateLabel();tools.append(review);
  }
  const vocabulary=dictionaries.flatMap(group=>group.entries.map(term=>({...term,group:group.name})));
  if(vocabulary.length||mistakes.length){
   const mobile=document.createElement('button');mobile.className='secondary';mobile.textContent='导出手机复习包';
   mobile.onclick=async()=>{
    mobile.disabled=true;
    try{
     const due=mistakes.filter(({q})=>!q.reviewDue||q.reviewDue<=Date.now());
     const questions=(due.length?due:mistakes).slice(0,30);
     const words=vocabulary.slice(-60).reverse();
     const escapeLines=text=>esc(text).replace(/\n/g,'<br>');
     const cards=questions.map(({row,q})=>'<details><summary>'+escapeLines(q.question)+'</summary><p>'+esc(row.title)+'</p><p>'+escapeLines(q.answer)+'</p>'+(q.mistakeNote?'<p class="muted">'+escapeLines(q.mistakeNote)+'</p>':'')+'</details>').join('');
     const terms=words.map(term=>'<details><summary>'+esc(term.en)+'</summary><p>'+esc(term.zh)+'</p><p>'+escapeLines(term.definition)+'</p></details>').join('');
     const html='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;"><title>Xtudy 离线复习</title><style>body{font:16px/1.65 system-ui;margin:auto;max-width:38rem;padding:22px;background:#f6f8fc;color:#182238}details{background:white;border:1px solid #dbe3f4;border-radius:12px;margin:8px 0;padding:12px;overflow-wrap:anywhere}summary{cursor:pointer;font-weight:600}.muted{color:#51627e}@media(prefers-color-scheme:dark){body{background:#131926;color:#f3f6ff}details{background:#1d2738;border-color:#4d5971}.muted{color:#b6c2d7}}@media print{details{break-inside:avoid}}</style></head><body><h1>Xtudy 离线复习</h1><p class="muted">点开卡片查看答案。包含 '+questions.length+' 道错题和 '+words.length+' 个词条。</p>'+(cards?'<h2>错题</h2>'+cards:'')+(terms?'<h2>词汇</h2>'+terms:'')+'</body></html>';
     const result=await nativeCall('saveReviewKit',{html});
     if(result.saved)toast('手机复习包已保存，可发送到手机后用浏览器离线打开。');
    }catch(error){toast(error.message)}
    finally{mobile.disabled=false}
   };
   tools.append(mobile);
  }
  const view=document.createElement('button');view.className='secondary';view.textContent=uiSettings.compactLibrary?'牌盒视图':'列表视图';
  view.onclick=()=>{uiSettings.compactLibrary=!uiSettings.compactLibrary;persist();paintHome()};
  tools.append(view);
  if(uiSettings.compactLibrary){$('#boxViewport').hidden=true;expandedBox=null;results.classList.add('compact-library')}
  else{tools.append(tidy);if(previousLayout){const undo=document.createElement('button');undo.className='text-button';undo.textContent='撤销整理';undo.onclick=()=>{for(const key of Object.keys(positions))delete positions[key];Object.assign(positions,previousLayout);previousLayout=null;uiSettings.archiveBoxPositions=positions;persist();paintHome()};tools.append(undo)}}
  homePage.querySelector('header').after(tools,results);
  search.oninput();
  if(focusSearch)search.focus();
  sizeCanvas();
  $('#boxViewport').scrollLeft=scroll[0];$('#boxViewport').scrollTop=scroll[1];
  drawCards();
 };
 const oldHome=renderHome;
 renderHome=async function(){
  // Keep the canvas in place during refresh so scrolling and dragging stay stable.
  if(!$('#boxCanvas')){await oldHome();return}
  const request=++homeRequest;
  try{
   const rows=await nativeCall('recentDocuments');
   if(request!==homeRequest)return;
   recentPDFs=Array.isArray(rows)?rows:[];
   if(!boxDrag)paintHome(request);
  }catch(error){if(request===homeRequest)toast(error.message)}
 };
 document.addEventListener('keydown',event=>{
  if(document.querySelector('dialog[open]'))return;
  const target=event.target.closest?.('[data-archive-box],[data-box-card],[data-study-term],[data-course]');
  if(!target||(event.key!=='ContextMenu'&&!(event.key==='F10'&&event.shiftKey)))return;
  event.preventDefault();const rect=target.getBoundingClientRect();
  target.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:rect.left,clientY:rect.bottom}));
  context.querySelector('button:not([disabled])')?.focus({preventScroll:true});
 });
 document.addEventListener('keydown',event=>{
  if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){
   event.preventDefault();selectWorkspace('home');paintHome();$('#librarySearch')?.focus();
  }
 });
 function collapseBox(){
  if(expandedBox===null||boxReturn)return;
  const closing=expandedBox,spread=$('#boxSpread');
  const box=[...homePage.querySelectorAll('[data-archive-box]')].find(node=>node.dataset.archiveBox===closing);
  const cards=[...spread.querySelectorAll('[data-box-card]')];
  const finish=()=>{
   expandedBox=null;
   if(homeQueueDirty){homeQueueDirty=false;paintHome()}else drawCards();
  };
  if(!box||!cards.length||!cards[0].animate||prefersReducedMotion()){finish();return}

  const boxBounds=box.getBoundingClientRect(),spreadBounds=spread.getBoundingClientRect();
  const visibleCards=cards.map(card=>({card,rect:card.getBoundingClientRect()})).filter(({rect})=>
   rect.width>0&&rect.height>0&&rect.bottom>Math.max(0,spreadBounds.top-60)&&rect.top<Math.min(innerHeight,spreadBounds.bottom+60)
  );
  if(boxBounds.width<=0||!visibleCards.length){finish();return}

  const layer=document.createElement('div');
  layer.className='box-return-layer';
  layer.inert=true;
  layer.setAttribute('aria-hidden','true');
  document.body.append(layer);
  function copyAt(node,rect){
   const copy=node.cloneNode(true);
   copy.classList.remove('box-dragging');
   copy.classList.add('box-return-copy');
   copy.removeAttribute('id');
   Object.assign(copy.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});
   layer.append(copy);
   return copy;
  }
  const boxCopy=copyAt(box,boxBounds);
  boxCopy.classList.add('box-return-shell');
  boxCopy.style.setProperty('--box-stroke',getComputedStyle(box).getPropertyValue('--box-stroke'));
  boxCopy.setAttribute('aria-expanded','false');
  spread.classList.add('box-returning');
  box.classList.add('box-returning');

  const stackX=visibleCards.reduce((sum,{rect})=>sum+rect.left+rect.width/2,0)/visibleCards.length;
  const boxCenter=boxBounds.left+boxBounds.width/2;
  const horizontalGap=stackX-boxCenter;
  const degrees=Math.abs(horizontalGap)<6?0:Math.sign(horizontalGap)*19;
  const radians=degrees*Math.PI/180;
  const neck=boxBounds.height-13;
  const mouthX=boxCenter+Math.sin(radians)*neck;
  const mouthY=boxBounds.bottom-Math.cos(radians)*neck;
  const stackY=Math.max(68,Math.min(innerHeight-85,mouthY-84));
  const duration=960;
  const boxAnimation=boxCopy.animate([
   {transform:'rotate(0deg)',offset:0},
   {transform:'rotate(0deg)',offset:.42,easing:'cubic-bezier(.24,.7,.3,1)'},
   {transform:`rotate(${degrees}deg)`,offset:.65},
   {transform:`rotate(${degrees}deg)`,offset:.86,easing:'cubic-bezier(.24,.7,.3,1)'},
   {transform:'rotate(0deg)',offset:1}
  ],{duration,fill:'both'});
  const animations=[boxAnimation];
  visibleCards.forEach(({card,rect},index)=>{
   const copy=copyAt(card,rect);
   copy.style.zIndex=String(index+1);
   const offset=Math.min(index,6);
   const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
   const move=(toX,toY,angle,scale)=>`translate(${toX-x}px,${toY-y}px) rotate(${angle}deg) scale(${scale})`;
   const stacked=move(stackX-offset*1.1,stackY+offset*1.2,0,.86);
   const above=rect.height*.37,inside=rect.height*.23;
   animations.push(copy.animate([
    {transform:'translate(0,0) rotate(0deg) scale(1)',offset:0,easing:'cubic-bezier(.2,.68,.3,1)'},
    {transform:stacked,offset:.34},
    {transform:stacked,offset:.44,easing:'cubic-bezier(.22,.63,.3,1)'},
    {transform:move(mouthX+above*Math.sin(radians),mouthY-above*Math.cos(radians),degrees,.73),offset:.68},
    {transform:move(mouthX,mouthY,degrees,.69),clipPath:'inset(0 0 0 0 round 8px)',offset:.76,easing:'cubic-bezier(.44,.06,.64,.98)'},
    {transform:move(mouthX-inside*Math.sin(radians),mouthY+inside*Math.cos(radians),degrees,.60),clipPath:'inset(0 0 100% 0 round 8px)',offset:.91},
    {transform:move(mouthX,mouthY+inside,degrees,.60),clipPath:'inset(0 0 100% 0)',offset:1}
   ],{duration,fill:'both'}));
  });
  const run={cancel(){
   for(const animation of animations)animation.cancel();
   layer.remove();
   box.classList.remove('box-returning');
   spread.classList.remove('box-returning');
   if(boxReturn===run)boxReturn=null;
  }};
  boxReturn=run;
  void Promise.allSettled(animations.map(animation=>animation.finished)).then(()=>{
   if(boxReturn!==run)return;
   run.cancel();
   if(expandedBox===closing&&spread===$('#boxSpread'))finish();
  });
 }
 function enterDocument(course,mode,studyTab){
  if(!courses.includes(course))return;
  root.classList.add('reader-direct');
  cardLanding=null;
  baseNavigate(mode);
  updateCardLanding();
  if(mode==='exercise'){
   window.openExerciseCourse?.(course.id);
  }else{
   active=course.id;selected=0;tab=studyTab;
   render();persist();
  }
  return $(mode==='exercise'?'#exerciseModule':'#studyModule');
 }
 function returnToCards(mode){
  root.classList.add('reader-direct');
  showWorkspace(mode);
 }
 window.openStudyDocument=id=>{
  const course=courses.find(lecture=>lecture.id===id);
  if(course)enterDocument(course,'study',course.documentID?'source':'outline');
 };
 const openedCards=new Set();
 function openCard(row,card=null,studyTab='source'){
  if(busy){toast('请等待当前分析完成。');return}
  if(!row.course){window.studyEvent({name:'openDocumentImport',data:{id:row.key}});return}
  const course=row.course,mode=workspaceModule==='exercise'?'exercise':'study';
  if(mode==='exercise'&&!course.documentID){toast('这份讲义没有 PDF 原文，无法打开原文习题。');return}
  if(course.documentID&&(mode==='exercise'||studyTab==='source'))void window.prepareReaderOpening?.(course,mode).catch(()=>{});
  const open=()=>enterDocument(course,mode,studyTab);
  if(card&&window.openWithCardMotion&&!openedCards.has(course.id)){
   window.openWithCardMotion(card,()=>{openedCards.add(course.id);return open()});
  }else{
   const destination=open();
   if(card&&destination)window.animateWorkspacePane?.(destination);
  }
 }
 let moving=false;
 async function moveCard(row,target,allowUndo=true){
  if(moving||(row.course?row.box:row.destination)===target||(!row.course&&!['ready','retry'].includes(row.phase))||(target!==''&&!archives.some(archive=>archive.id===target)))return;
  const previous=row.course?.archiveID,previousPending=homeDocuments[row.key];
  moving=true;
  if(row.course)row.course.archiveID=target;else homeDocuments[row.key]=target;
  try{
   const result=await persist();
   if(!result?.saved)throw Error('归档移动未保存，请重试。');
   if(!row.course)window.studyEvent({name:'pdfImportRefiled',data:{id:row.key,archiveID:target}});
   paintHome();renderNavigation();
   const from=row.course?previous:previousPending;
   if(allowUndo)toast('已移至'+(archives.find(archive=>archive.id===target)?.name||'未归档'),()=>{
    const updated=boxDocuments().find(document=>document.key===row.key);
    if(updated&&(updated.course?updated.box:updated.destination)===target)void moveCard(updated,from||'',false);
   },'撤销');
   return true;
  }catch(error){
   if(row.course)row.course.archiveID=previous;
   else if(previousPending===undefined)delete homeDocuments[row.key];
   else homeDocuments[row.key]=previousPending;
   toast(error.message);
   return false;
  }finally{moving=false}
 }
 homePage.addEventListener('click',event=>{
  if(ignoreClick){ignoreClick=false;return}
  const target=event.target,box=target.closest('[data-archive-box]'),card=target.closest('[data-box-card]');
  if(target.closest('[data-create-box]')){openArchiveCreation();return}
  if(target.closest('[data-box-import]')){
   pdfArchiveTarget=expandedBox||'';pdfDictionaryTarget='';replacingCourse=null;
   nativeCall('choosePDF').catch(error=>toast(error.message));return;
  }
  if(card){const row=documents.find(document=>document.key===card.dataset.boxCard);if(row)openCard(row,card);return}
  if(box){if(expandedBox===box.dataset.archiveBox){collapseBox();return}expandedBox=box.dataset.archiveBox;drawCards(true);return}
  if(target.closest('[data-close-box]')||!target.closest('#boxSpread')){
   collapseBox();
  }
 });
 homePage.addEventListener('pointerdown',event=>{
  const node=event.target.closest('[data-archive-box],[data-box-card]');
  if(event.button!==0||!node)return;
  ignoreClick=false;
  boxDrag={node,pointer:event.pointerId,startX:event.clientX,startY:event.clientY,x:parseFloat(node.style.left)||0,y:parseFloat(node.style.top)||0,
   scrollX:$('#boxViewport').scrollLeft,scrollY:$('#boxViewport').scrollTop,moved:false};
 });
 homePage.addEventListener('pointermove',event=>{
  const drag=boxDrag;
  if(!drag||event.pointerId!==drag.pointer)return;
  const dx=event.clientX-drag.startX,dy=event.clientY-drag.startY;
  if(!drag.moved){
   if(Math.hypot(dx,dy)<6)return;
   drag.moved=true;drag.node.setPointerCapture(event.pointerId);drag.node.classList.add('box-dragging');
   if(drag.node.matches('[data-box-card]'))homePage.classList.add('moving-document-card');
  }
  if(drag.node.matches('[data-archive-box]')){
   const view=$('#boxViewport'),bounds=view.getBoundingClientRect();
   if(event.clientX>bounds.right-30)view.scrollLeft+=16;
   if(event.clientY>bounds.bottom-30)view.scrollTop+=16;
   if(event.clientX<bounds.left+30)view.scrollLeft-=16;
   if(event.clientY<bounds.top+30)view.scrollTop-=16;
   drag.node.style.left=Math.max(0,drag.x+dx+view.scrollLeft-drag.scrollX)+'px';
   drag.node.style.top=Math.max(0,drag.y+dy+view.scrollTop-drag.scrollY)+'px';
   sizeCanvas();
  }else{
   drag.node.style.translate=dx+'px '+dy+'px';
   drag.node.style.pointerEvents='none';
   const target=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-archive-box]');
   homePage.querySelectorAll('.box-drop-target').forEach(node=>node.classList.remove('box-drop-target'));
   if(target?.dataset.archiveBox)target.classList.add('box-drop-target');
  }
 });
 function endDrag(event, canceled){
  const drag=boxDrag;
  if(!drag||event.pointerId!==drag.pointer)return;
  boxDrag=null;
  if(homeQueueDirty){
   homeQueueDirty=false;
   queueMicrotask(()=>{if(cardLanding&&!boxDrag)paintHome()});
  }
  if(!drag.moved)return;
  ignoreClick=true;setTimeout(()=>{ignoreClick=false},0);
  const node=drag.node;
  const target=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-archive-box]');
  homePage.querySelectorAll('.box-drop-target').forEach(box=>box.classList.remove('box-drop-target'));
  homePage.classList.remove('moving-document-card');
  node.classList.remove('box-dragging');node.style.translate='';node.style.pointerEvents='';
  if(node.matches('[data-archive-box]')){
   if(canceled){node.style.left=drag.x+'px';node.style.top=drag.y+'px';sizeCanvas();return}
   positions[node.dataset.archiveBox]={x:parseFloat(node.style.left),y:parseFloat(node.style.top)};
   uiSettings.archiveBoxPositions=positions;persist();
  }else if(!canceled&&target?.dataset.archiveBox){
   const row=documents.find(document=>document.key===node.dataset.boxCard);
   if(row)void moveCard(row,target.dataset.archiveBox);
  }
 }
 window.addEventListener('pointerup',event=>endDrag(event,false));
 window.addEventListener('pointercancel',event=>endDrag(event,true));
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&event.target.closest?.('[data-reader-options][open]')){
   const options=event.target.closest('[data-reader-options]');
   options.open=false;options.querySelector('summary').focus();event.preventDefault();event.stopImmediatePropagation();return;
  }
  if(event.key!=='Escape'||document.querySelector('dialog[open]')||fullReader||
   !palette.classList.contains('hidden')||!context.classList.contains('hidden'))return;
  if(['study','exercise'].includes(workspaceModule)&&!cardLanding){
   event.preventDefault();event.stopImmediatePropagation();
   returnToCards(workspaceModule);
   return;
  }
  if(workspaceModule!=='home'){
   event.preventDefault();event.stopImmediatePropagation();
   selectWorkspace('home');
   return;
  }
  if(expandedBox!==null){
   const selectedBox=[...homePage.querySelectorAll('[data-archive-box]')].find(box=>box.dataset.archiveBox===expandedBox);
   collapseBox();selectedBox?.focus();
  }
 },true);
 addEventListener('xtudy-imports-changed',()=>{
  if(!cardLanding||!$('#boxCanvas'))return;
  if(boxDrag)homeQueueDirty=true;else paintHome();
 });
 addEventListener('resize',()=>{if(cardLanding&&expandedBox!==null&&!boxDrag)drawCards()});
 if(workspaceModule==='home')void renderHome();
 render();
})();
