/* Embedded whole-document reader, shared by macOS and Windows. */
(()=>{
 const memories=new Map(),cache=new Map(),pending=new Map(),indexes=new Map();
 function documentIndex(id){
  if(!indexes.has(id)){
   const request=nativeCall('documentIndex',{documentID:id}).then(result=>{
    if(!Array.isArray(result.pages))throw Error('无法生成全文索引。');
    return result.pages;
   }).catch(error=>{indexes.delete(id);throw error});
   indexes.set(id,request);
   if(indexes.size>4)indexes.delete(indexes.keys().next().value);
  }
  return indexes.get(id);
 }
let generation=0;const prior=render;
 const memory=(c,mode=workspaceModule)=>{const key=(mode==='exercise'?'exercise:':'study:')+c.id;if(!memories.has(key))memories.set(key,{page:1,blockID:null,zoom:1,fullPage:false,sourceCollapsed:false,...c.readerPositions?.[key]});return memories.get(key)};
 let sourceJump=null;
 window.openEmbeddedSource=(page,blockID)=>{
  const c=current();if(!c.documentID)return;
  const m=memory(c),part=c.sourceBlocks?.find(b=>b.id===blockID)?.parts?.[0];
  m.page=Number.isInteger(page)&&page>0?page:part?.page||m.page;
  m.blockID=blockID||null;
  sourceJump=blockID?{course:c.id,page:m.page,blockID}:null;
  tab='source';render();
  const reduced=document.documentElement.classList.contains('reduce-workspace-motion')||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  document.querySelector('#source').scrollIntoView?.({block:'nearest',behavior:reduced?'auto':'smooth'});
 };
 async function getPage(c,page,fullPage,highQuality=false){const key=JSON.stringify([c.documentID,page,fullPage,c.sourceBlocks,highQuality]);if(cache.has(key))return cache.get(key);if(!pending.has(key)){const job=nativeCall('documentPage',{courseID:c.id,page,fullPage,highQuality}).then(result=>{if(typeof result.image!=='string'||!/^data:image\/(jpeg|png);base64,/.test(result.image))throw Error('无法读取原文画面。');cache.set(key,result);while(cache.size>6)cache.delete(cache.keys().next().value);return result}).finally(()=>pending.delete(key));pending.set(key,job)}return pending.get(key)}
 window.prepareReaderOpening=(course,mode)=>{
  const state=memory(course,mode);
  if(!course.readerPositions?.[(mode==='exercise'?'exercise:':'study:')+course.id])state.fullPage=true;
  state.highQuality=true;
  return getPage(course,state.page,state.fullPage,state.page===1);
 };
 render=function(){prior();const token=++generation,exercise=workspaceModule==='exercise',c=exercise?courses.find(c=>c.id===window.exerciseCourseID):current(),host=document.querySelector(exercise?'#exerciseReader':'#source');host?.classList.remove('document-reader');if((!exercise&&tab!=='source')||!c?.documentID||!host)return;host.classList.add('document-reader');const m=memory(c);
 host.innerHTML='<div class="reader-toolbar"><strong>原文与批注</strong><button class="secondary" data-reader-prev>上一页</button><label>第 <input type="number" min="1" aria-label="原文页码"> 页 <span data-reader-total></span></label><button class="secondary" data-reader-next>下一页</button><button class="secondary" data-reader-out aria-label="缩小原文">−</button><button class="secondary" data-reader-in aria-label="放大原文">＋</button><output data-reader-scale aria-label="原文缩放比例">100%</output><button class="secondary" data-reader-fit>正文适应宽度</button><button class="secondary" data-reader-whole>查看整页</button><button class="secondary" data-reader-retry>刷新</button><span role="status"></span></div><div class="reader-split"><div class="reader-left" aria-label="整份原文"><div class="reader-paper"><img alt="原文页面" hidden><div class="reader-overlay"></div></div></div><article class="reader-note" aria-label="当前批注"><p class="muted">点击左侧原文中的标注范围，右侧显示对应讲解或习题。</p></article></div>';
 if(exercise){host.querySelector('.reader-toolbar strong').textContent='原文与习题';host.querySelector('.reader-note').setAttribute('aria-label','当前板块习题')}if(exercise){
  const toggle=document.createElement('button');toggle.type='button';toggle.className='secondary reader-source-toggle';toggle.dataset.readerToggleSource='';toggle.setAttribute('aria-controls','exerciseOriginal');
  const left=host.querySelector('.reader-left');left.id='exerciseOriginal';host.querySelector('.reader-toolbar strong').after(toggle);
  function setSourceVisibility(){const collapsed=!!m.sourceCollapsed;host.classList.toggle('source-collapsed',collapsed);toggle.textContent=collapsed?'展开原文':'收起原文';toggle.setAttribute('aria-expanded',String(!collapsed));left.inert=collapsed;left.setAttribute('aria-hidden',String(collapsed));if(collapsed&&left.contains(document.activeElement))toggle.focus()}
  function restoreScroll(){if(!m.sourceCollapsed&&host.isConnected){left.scrollTop=m.sourceScrollTop||0;left.scrollLeft=m.sourceScrollLeft||0}}
  host.querySelector('.reader-split').addEventListener('transitionend',event=>{if(event.propertyName==='grid-template-columns')restoreScroll()});
  toggle.onclick=()=>{if(!m.sourceCollapsed){m.sourceScrollTop=left.scrollTop;m.sourceScrollLeft=left.scrollLeft}m.sourceCollapsed=!m.sourceCollapsed;setSourceVisibility();if(!m.sourceCollapsed){restoreScroll();setTimeout(restoreScroll,450)}};setSourceVisibility();
 }const find=s=>host.querySelector(s),input=find('input'),status=find('[role=status]'),img=find('img'),overlay=find('.reader-overlay'),paper=find('.reader-paper'),note=find('.reader-note');let revision=0,running=false,total=0,lastDisplayedPage=null;
 const pane=find('.reader-left');
 const toolbar=find('.reader-toolbar');
 const display=document.createElement('details');display.dataset.readerOptions='';display.className='reader-options';
 const summary=document.createElement('summary');summary.textContent='显示';
 const controlsPanel=document.createElement('div');controlsPanel.className='reader-options-panel';
 display.append(summary,controlsPanel);
 function organizeControls(label,selectors){
  const group=document.createElement('div');group.className='reader-controls';
  group.setAttribute('role','group');group.setAttribute('aria-label',label);
  const elements=selectors.map(find);
  elements[0].before(group);group.append(...elements);
 }
 organizeControls('翻页',['[data-reader-prev]','.reader-toolbar label','[data-reader-next]']);
 organizeControls('缩放',['[data-reader-out]','[data-reader-scale]','[data-reader-in]']);
 controlsPanel.append(find('[data-reader-fit]'),find('[data-reader-whole]'),find('[data-reader-retry]'));
 toolbar.append(display);
 const jump=sourceJump?.course===c.id?sourceJump:null;sourceJump=null;
 const bookmarks=document.createElement('select');bookmarks.setAttribute('aria-label','跳转到书签');bookmarks.className='reader-bookmarks';
 const mark=document.createElement('button');mark.className='secondary';
 function showBookmarks(){
  const pages=c.bookmarkedPages||[];
  mark.textContent=pages.includes(m.page)?'移除书签':'添加书签';
  bookmarks.replaceChildren(new Option('书签'+(pages.length?'（'+pages.length+'）':''),''));
  for(const page of pages)bookmarks.append(new Option('第 '+page+' 页',page));
  bookmarks.disabled=!pages.length;
 }
 bookmarks.onchange=()=>{if(bookmarks.value)go(Number(bookmarks.value));bookmarks.value=''};
 mark.onclick=async()=>{
  mark.disabled=true;
  const previous=c.bookmarkedPages||[];
  c.bookmarkedPages=previous.includes(m.page)?previous.filter(page=>page!==m.page):[...previous,m.page].sort((a,b)=>a-b);
  if(!(await persist())?.saved)c.bookmarkedPages=previous;
  mark.disabled=false;showBookmarks();
 };
 if(!exercise){
  toolbar.append(mark,bookmarks);showBookmarks();
  const typeSize=document.createElement('select');typeSize.className='reader-bookmarks';typeSize.setAttribute('aria-label','讲解字号');
  for(const [size,label] of [[1,'标准字号'],[1.15,'较大字号'],[1.3,'大字号']])typeSize.append(new Option(label,size));
  typeSize.value=String(uiSettings.readerTypeSize||1);
  function updateTypeSize(){note.style.fontSize=(Number(typeSize.value)||1)+'rem'}
  typeSize.onchange=()=>{uiSettings.readerTypeSize=Number(typeSize.value);updateTypeSize();void persist()};
  updateTypeSize();controlsPanel.append(typeSize);
  const paperTone=document.createElement('select');paperTone.className='reader-bookmarks';paperTone.setAttribute('aria-label','PDF 纸张');
  for(const [value,label] of [['original','原色纸张'],['soft','柔和纸张']])paperTone.append(new Option(label,value));
  paperTone.value=uiSettings.paperTone||'original';
  const updatePaper=()=>{paper.dataset.tone=paperTone.value};
  paperTone.onchange=()=>{uiSettings.paperTone=paperTone.value;updatePaper();void persist()};
  updatePaper();controlsPanel.append(paperTone);
  const layout=document.createElement('select');layout.className='reader-bookmarks';layout.setAttribute('aria-label','阅读布局');
  for(const [value,label] of [['split','双栏'],['source','只看原文'],['note','只看讲解']])layout.append(new Option(label,value));
  function setLayout(value){layout.value=value;host.dataset.readerLayout=value}
  setLayout(m.layout||'split');
  layout.onchange=()=>{m.layout=layout.value;setLayout(m.layout);remember()};
  if(jump)setLayout('split');
  controlsPanel.append(layout);
  const lookup=document.createElement('button');lookup.className='secondary';lookup.textContent='查找原文';
  const fields=document.createElement('form');fields.className='reader-lookup';fields.hidden=true;
  const search=document.createElement('input');search.type='search';search.setAttribute('aria-label','搜索 PDF 全文');search.placeholder='搜索 PDF 全文';
  const message=document.createElement('span');message.className='small muted';message.setAttribute('role','status');
  const matches=document.createElement('div');matches.className='library-results';
  fields.append(search,message,matches);toolbar.after(fields);
  lookup.onclick=()=>{fields.hidden=!fields.hidden;lookup.setAttribute('aria-expanded',String(!fields.hidden));if(!fields.hidden)search.focus()};
  lookup.setAttribute('aria-expanded','false');toolbar.append(lookup);
  fields.onsubmit=event=>{event.preventDefault();matches.querySelector('button')?.click()};
  let lookupTimer;
  search.oninput=()=>{
   clearTimeout(lookupTimer);matches.replaceChildren();message.textContent='';
   const originalQuery=search.value,query=originalQuery.trim().toLowerCase();if(!query)return;
   lookupTimer=setTimeout(async()=>{
    message.textContent='正在本机索引 PDF，扫描页需要识别…';
    try{
     const pages=await documentIndex(c.documentID);
     if(search.value!==originalQuery||!search.isConnected)return;
     let total=0;
     for(const part of pages){
      const offset=part.text?.toLowerCase().indexOf(query);
      if(!(offset>=0))continue;
      total++;if(matches.childElementCount>=40)continue;
      const result=document.createElement('button');result.type='button';result.className='secondary';
      result.textContent='第 '+part.number+' 页 · '+part.text.slice(Math.max(0,offset-12),offset+query.length+22);
      result.onclick=()=>{
       const block=c.sourceBlocks?.find(b=>b.parts.some(p=>p.page===part.number&&p.text?.toLowerCase().includes(query)));
       window.openEmbeddedSource(part.number,block?.id);
      };
      matches.append(result);
     }
     message.textContent=total?total+' 页匹配'+(total>40?'，显示前 40 页':''):'PDF 全文没有匹配。';
    }catch(error){if(search.value===originalQuery)message.textContent=error.message}
   },220);
  };
  host.onkeydown=event=>{
   if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='f'){
    event.preventDefault();
    if(fields.hidden)lookup.click();else search.focus();
   }
  };
 }

 let saveTimer;
 function remember(){
  const key=(exercise?'exercise:':'study:')+c.id;
  (c.readerPositions??={})[key]=m;
  if(!exercise)uiSettings.lastReader=c.id;
  clearTimeout(saveTimer);saveTimer=setTimeout(()=>persist(),600);
 }
 pane.addEventListener('scroll',()=>{if(img.hidden||running||lastDisplayedPage!==m.page||!img.complete||!img.naturalWidth)return;m.sourceScrollTop=pane.scrollTop;m.sourceScrollLeft=pane.scrollLeft;remember()});
 function positionPage(){
  if(lastDisplayedPage===jump?.page){
   const target=[...overlay.children].find(button=>button.dataset.block===jump.blockID);
   if(target){
    pane.scrollTop+=target.getBoundingClientRect().top-pane.getBoundingClientRect().top-pane.clientHeight/3;
    m.sourceScrollTop=pane.scrollTop;remember();return;
   }
  }
  pane.scrollTop=m.sourceScrollTop||0;pane.scrollLeft=m.sourceScrollLeft||0;
 }
 img.onload=positionPage;
 function sourceQuestions(item,id){
  if(!window.prepareDocumentAnalysis||!c.sourceBlocks?.some(block=>block.id===id&&block.parts?.some(part=>part.text?.trim())))return;
  const panel=document.createElement('details');panel.className='source-questions';
  panel.innerHTML='<summary>追问这段原文</summary><form><label>问题<textarea class="personal-annotation" maxlength="800" required></textarea></label><div class="library-actions"></div><p class="small muted" role="status">提问时，这段原文的文本和问题会发送给所选 AI 服务。</p></form><div class="markdown" aria-live="polite"></div>';
  const form=panel.querySelector('form'),field=form.querySelector('textarea'),actions=form.querySelector('.library-actions');
  field.value=item.sourceFollowUp?.question||'';
  const submit=document.createElement('button');submit.className='primary';submit.textContent='发送问题';actions.append(submit);
  for(const question of ['这一步为什么成立？','能用一个反例解释吗？','请用更直观的方式讲解。']){
   const preset=document.createElement('button');preset.type='button';preset.className='secondary';preset.textContent=question;preset.onclick=()=>{field.value=question;field.focus()};actions.append(preset);
  }
  function display(){
   const output=panel.querySelector('.markdown'),reply=item.sourceFollowUp;
   if(!reply)return;
   output.innerHTML=studyMarkdown(reply.answer);
   for(const citation of reply.quotes){
    const button=document.createElement('button');button.className='secondary';button.textContent='第 '+citation.page+' 页 · '+citation.text;
    button.onclick=()=>window.openEmbeddedSource(citation.page,id);output.append(button);
   }
  }
  form.onsubmit=async event=>{
   event.preventDefault();
   const question=field.value.trim(),message=form.querySelector('[role=status]');
   if(!question)return;
   submit.disabled=true;
   try{
    const options=window.lectureBridge?await nativeCall('cloudBegin'):await window.prepareDocumentAnalysis();
    message.textContent='正在根据这段原文回答…';
    const reply=await nativeCall('sourceQuestion',{...options,courseID:c.id,blockID:id,question});
    item.sourceFollowUp={question,...reply};display();
    message.textContent=(await persist())?.saved?'已保存答复。':'答复已生成，保存失败。';
   }catch(error){message.textContent=error.message}
   finally{submit.disabled=false}
  };
  display();note.append(panel);
 }
 function showCorrection(item,id){
  if(!window.prepareDocumentAnalysis||!c.sourceBlocks?.some(block=>block.id===id&&block.parts?.some(part=>part.text?.trim())))return;
  const panel=document.createElement('details');panel.className='source-questions';
  panel.innerHTML='<summary>纠正这段原文识别</summary><form><label>更正后的段落或有误的句子<textarea class="personal-annotation" maxlength="6000" required></textarea></label><div class="library-actions"><button class="secondary" type="button">仅保存纠正</button><button class="primary" type="submit">按纠正重讲本段</button></div><p class="small muted" role="status">纠正存在本机。重讲时会将本段文本和纠正发送给所选 AI。</p></form><div class="markdown" aria-live="polite"></div>';
  const form=panel.querySelector('form'),field=form.querySelector('textarea'),status=form.querySelector('[role=status]'),output=panel.lastElementChild;
  const block=c.sourceBlocks.find(block=>block.id===id);
  field.value=item.ocrCorrection||block.parts.map(part=>part.text).join('\n').slice(0,6000);
  function display(){output.innerHTML=item.correctedExplanation?'<h3>按人工纠正生成的讲解</h3>'+studyMarkdown(item.correctedExplanation):''}
  display();note.append(panel);
  async function apply(regenerate){
   const correction=field.value.trim();if(!correction)return;
   const controls=[...form.querySelectorAll('button')];controls.forEach(button=>button.disabled=true);
   const previous=item.ocrCorrection,explanation=item.correctedExplanation;
   try{
    if(regenerate){
     const options=window.lectureBridge?await nativeCall('cloudBegin'):await window.prepareDocumentAnalysis();
     status.textContent='正在重新讲解这一段…';
     const response=await nativeCall('sourceQuestion',{...options,courseID:c.id,blockID:id,correction,question:'请结合人工纠正后的文字重新讲解这一段，说明推导或公式，保留原文原有语境。'});
     item.correctedExplanation=response.answer;
    }else if(correction!==previous)delete item.correctedExplanation;
    item.ocrCorrection=correction;
    if(!(await persist())?.saved)throw Error('保存失败，请重试。');
    display();status.textContent=regenerate?'本段新讲解已保存。':'本段纠正已保存。';
   }catch(error){item.ocrCorrection=previous;item.correctedExplanation=explanation;status.textContent=error.message}
   finally{controls.forEach(button=>button.disabled=false)}
  }
  form.querySelector('[type=button]').onclick=()=>void apply(false);
  form.onsubmit=event=>{event.preventDefault();void apply(true)};
 }
 function showNote(id){if(exercise){m.blockID=id;overlay.querySelectorAll('button').forEach(b=>{b.classList.toggle('selected',b.dataset.block===id);b.setAttribute('aria-pressed',String(b.dataset.block===id))});window.showExerciseBlock?.(c,id,note);return}const item=c.sections.flatMap(s=>s.items).find(i=>i.blockID===id);if(!item)return;m.blockID=id;note.innerHTML='<span class="detail-tag">原文批注</span><h2>'+studyLabelInline(item.title)+'</h2>'+(item.summary?'<div class="summary">'+studyMarkdown(item.summary)+'</div>':'')+(item.explanation?'<h3>原文讲解</h3><div class="markdown">'+studyMarkdown(item.explanation)+'</div>':'')+(item.difficulty?'<h3>难点与前提</h3><div class="markdown">'+studyMarkdown(item.difficulty)+'</div>':'');const annotation=document.createElement('textarea');
 annotation.className='personal-annotation';annotation.setAttribute('aria-label','我的笔记');annotation.placeholder='写下自己对这一段的理解…';annotation.value=item.personalNote||'';
 annotation.oninput=()=>{item.personalNote=annotation.value;remember()};
 const label=document.createElement('label');label.textContent='我的笔记';label.append(annotation);note.append(label);
 const parts=c.sourceBlocks?.find(block=>block.id===id)?.parts||[];
 for(const page of new Set(parts.map(part=>part.page).filter(Number.isInteger))){
  const jump=document.createElement('button');jump.className='secondary';jump.textContent='原文 · 第 '+page+' 页';jump.onclick=()=>window.openEmbeddedSource(page,id);note.append(jump);
 }
 sourceQuestions(item,id);showCorrection(item,id);
 if(!item.explanation&&item.sourceExcerpt){const text=document.createElement('p');text.className='source-text';text.textContent=item.sourceExcerpt;note.append(text)}note.scrollTop=0;overlay.querySelectorAll('button').forEach(b=>{const selected=b.dataset.block===id;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected))})}
 function zoom(){paper.style.width=(m.zoom*100)+'%';find('[data-reader-scale]').textContent=Math.round(m.zoom*100)+'%'}
 function controls(){input.value=m.page;if(!exercise)showBookmarks();find('[data-reader-prev]').disabled=m.page<=1;find('[data-reader-next]').disabled=!total||m.page>=total}
 async function load(){revision++;controls();status.textContent='正在读取第 '+m.page+' 页…';overlay.replaceChildren();if(running)return;running=true;try{while(token===generation&&host.isConnected){const request=revision,page=m.page;let result;try{result=await getPage(c,page,m.fullPage,m.highQuality&&page===1)}catch(e){if(token!==generation)return;if(request!==revision)continue;status.textContent=e.message||'原文读取失败，请刷新重试。';break}if(token!==generation||!host.classList.contains('document-reader'))return;if(request!==revision)continue;total=result.pageCount;input.max=total;find('[data-reader-total]').textContent='/ '+total;controls();img.src=result.image;img.hidden=false;zoom();
 lastDisplayedPage=page;remember();
 for(const region of result.regions||[]){if(!Array.isArray(region.rect)||region.rect.length!==4||!region.rect.every(Number.isFinite))continue;const [x,y,w,h]=region.rect;const box=document.createElement('button');box.type='button';box.className='reader-region';box.dataset.block=region.blockID;box.setAttribute('aria-label','阅读批注：'+region.label);box.title=region.label;Object.assign(box.style,{left:x*100+'%',top:y*100+'%',width:w*100+'%',height:h*100+'%'});box.onclick=()=>{
  const changed=m.blockID!==region.blockID;
  showNote(region.blockID);remember();
  if(changed)window.animateWorkspacePane?.(note);
 };overlay.append(box)}
 status.textContent='第 '+page+' / '+total+' 页 · '+(result.regions?.length?(exercise?'点击标注范围生成或查看习题':'点击标注范围阅读批注'):'本页暂无批注');if(m.blockID)showNote(m.blockID);if(img.complete&&img.naturalWidth)positionPage();break}}finally{running=false}}
 function go(page){if(!Number.isInteger(page)||page<1||(total&&page>total)){input.value=m.page;return}m.page=page;m.blockID=null;m.sourceScrollTop=0;m.sourceScrollLeft=0;note.textContent="点击原文标记查看对应内容。";find('.reader-left').scrollTop=0;load()}
 input.onchange=()=>go(Number(input.value));find('[data-reader-prev]').onclick=()=>go(m.page-1);find('[data-reader-next]').onclick=()=>go(m.page+1);find('[data-reader-in]').onclick=()=>{m.zoom=Math.min(3,m.zoom+.25);zoom();remember()};find('[data-reader-out]').onclick=()=>{m.zoom=Math.max(1,m.zoom-.25);zoom();remember()};find('[data-reader-fit]').onclick=()=>{m.zoom=1;zoom();m.fullPage=false;find('.reader-left').scrollLeft=0;find('.reader-left').scrollTop=0;find('[data-reader-whole]').textContent='查看整页';load()};find('[data-reader-whole]').onclick=()=>{m.fullPage=!m.fullPage;m.zoom=1;find('[data-reader-whole]').textContent=m.fullPage?'适应正文':'查看整页';load()};find('[data-reader-retry]').onclick=()=>{cache.clear();load()};
 find('[data-reader-whole]').textContent=m.fullPage?'适应正文':'查看整页';if(!c.sourceBlocks?.length)note.innerHTML='<p class="muted">这份资料尚无可定位的批注。左侧可阅读整份原文；重新按原文分析后，可点击对应范围查看讲解。</p>';load();
 };render();
})();
