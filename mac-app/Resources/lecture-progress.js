(() => {
 const progress=document.createElement('section');
 progress.id='progressModule';
 progress.className='hidden';
 progress.setAttribute('aria-labelledby','progressTitle');
 progress.innerHTML=`
 <header class="progress-header"><h1 id="progressTitle">学习进度</h1>
  <div class="progress-picker"><label for="progressArchive">当前课程</label>
   <select id="progressArchive" aria-describedby="progressCourseCount"></select>
   <span id="progressCourseCount" class="small muted"></span>
  </div>
 </header>
 <div class="progress-layout">
  <section aria-label="原文小节"><details class="card study-plan" id="studyPlan"><summary>备考计划</summary>
   <form id="studyPlanForm">
    <label>考试日期 <input class="text" type="date" id="studyPlanDate" required></label>
    <label>每天可用分钟 <input class="text" type="number" id="studyPlanMinutes" min="5" max="240" value="30" required></label>
    <button class="secondary" type="submit">安排复习</button>
   </form><p class="small muted" id="studyPlanStatus" role="status"></p><ol id="studyPlanTasks"></ol>
  </details><p class="progress-status muted" id="lectureProgressStatus" role="status"></p>
   <ol id="lectureProgressMap" class="lecture-progress-map"></ol>
  </section>
  <section class="card review-tools" aria-labelledby="reviewTitle">
   <h2 id="reviewTitle">复习工具</h2>
   <div class="review-tabs" aria-label="选择复习工具">
    <button type="button" data-review-tool="mistakes">易错点查找</button>
    <button type="button" data-review-tool="vocabulary">单词总结</button>
    <button type="button" data-review-tool="exam">出卷</button>
   </div>
   <form id="lectureReviewForm">
    <fieldset id="reviewRange"><legend>小节范围</legend>
     <label>从<select class="text" id="reviewStart" required></select></label>
     <label>到<select class="text" id="reviewEnd" required></select></label>
    </fieldset>
    <fieldset id="reviewExam" class="hidden"><legend>试卷设置</legend>
     <label class="review-difficulty">难度<select class="text" id="reviewDifficulty"><option>简单</option><option>进阶</option><option>挑战</option></select></label>
     <label class="review-style-toggle"><input type="checkbox" id="reviewStyleEnabled"> 模仿真题风格</label>
     <div id="reviewStyleUpload" class="review-style-upload hidden">
      <button type="button" class="secondary" id="reviewStyleFile">选择往年真题 PDF</button>
      <span id="reviewStyleFilename" class="small muted" role="status"></span>
      <p class="small muted">从真题 PDF 提取的文本会随出卷请求发送给所选 AI 服务，用于参考题型和表述风格。</p>
     </div>
     <div id="reviewGroups"></div>
     <div class="review-exam-footer"><button type="button" class="secondary" id="reviewAddGroup">新增题型</button><strong>总共 <output id="reviewTotal">0</output> 分</strong></div>
    </fieldset>
    <div class="review-submit"><button class="primary" id="reviewGenerate" type="submit">查找易错点</button></div>
   </form>
   <p id="reviewStatus" class="small muted" role="status"></p>
   <div id="reviewResult" aria-live="polite"></div>
  </section>
 </div>`;

 document.querySelector('main').append(progress);

 const button=document.createElement('button');
 button.type='button';button.id='openLectureProgress';button.className='course';
 button.textContent='学习进度';
 document.querySelector('.side-bottom').prepend(button);
 button.onclick=()=>selectWorkspace('progress');

 const tree=document.createElement('div');
 tree.id='progressTree';
 tree.className='hidden';
 navigation.append(tree);
 let archiveID='',generation=0,lastSelection='';
 const pdfScans=new Map();
 const textScans=new WeakMap();
 const collator=new Intl.Collator('zh-Hans',{numeric:true,sensitivity:'base'});

 function readHeadings(pages,name=''){
  const headings=[];
  const lines=pages.flatMap(({number,text})=>
   String(text||'').split(/[\r\n]+/).map(line=>({number,line:line.trim()})));
  for(let index=0;index<lines.length;index++){
   const start=index,{number,line}=lines[index];
   const raw=line.replace(/[\t\u00a0]+/g,' ').trim();
   if(!raw||raw.length>125||/(?:\.{2,}|…{2,}|·{3,})\s*\d*\s*$/.test(raw))continue;
   const clean=raw.replace(/^#{1,6}\s+/,'').replace(/^§\s*|^Section\s+/i,'');
   const numbered=clean.match(/^(\d{1,3}(?:\s*[.．]\s*\d{1,3}){1,3})(?:\s*节)?\.?\s*(.*)$/u);
   if(numbered){
    const code=numbered[1].replace(/\s/g,'').replace(/．/g,'.');
    let title=numbered[2].trim();
    const next=lines[index+1];
    if(!title&&next?.number===number&&/^[\p{L}].{0,100}$/u.test(next.line)&&!/[。.!?！？;；]$/.test(next.line)){
     title=next.line;index++;
    }
    if(!/^[\p{L}「“(（].{0,108}$/u.test(title)||/[。.!?！？;；]$/.test(title))continue;
    headings.push({code,title,page:number,name,start});
    continue;
   }
   const heading=raw.match(/^#{2,6}\s+(.+?)\s*#*$/u);
   const chinese=raw.match(/^(第\s*[一二三四五六七八九十百零〇0-9]+\s*节)\s*[：:]?\s*(\S.{0,104})$/u);
   if(chinese)headings.push({code:chinese[1],title:chinese[2],page:number,name,start});
   else if(heading)headings.push({code:'',title:heading[1],page:number,name,start});
  }
  for(let index=0;index<headings.length;index++){
   const entry=headings[index];
   entry.source=lines.slice(entry.start,headings[index+1]?.start??lines.length).map(item=>item.line).join('\n');
  }
  // Retain an internal distinction between a readable unsectioned lecture and a failed read.
  return {hasSourceHeadings:headings.length>0,headings};
 }

 function sourceFor(course){
  if(!course.documentID){
   if(!textScans.has(course))textScans.set(course,readHeadings([{number:null,text:course.source}]));
   return Promise.resolve(textScans.get(course));
  }
  const id=course.documentID;
  if(!pdfScans.has(id)){
   const job=nativeCall('lectureProgressSource',{documentID:id}).then(result=>readHeadings(result.pages,result.name));
   pdfScans.set(id,job);
   void job.catch(()=>pdfScans.delete(id));
  }
  return pdfScans.get(id);
 }

 function activeArchive(){
  if(!archives.some(archive=>archive.id===archiveID))archiveID=archives[0]?.id||'';
  return archives.find(archive=>archive.id===archiveID);
 }
 function paintCourseTree(){
  tree.innerHTML=archives.map(archive=>
   `<button class="course ${archive.id===archiveID?'active':''}" data-progress-archive="${esc(archive.id)}" aria-current="${archive.id===archiveID?'page':'false'}">${esc(archivePath(archive.id))}</button>`
  ).join('');
 }
 async function renderProgress(force=false){
  const archive=activeArchive();
  const lectures=archive?courses.filter(course=>course.archiveID===archive.id):[];
  const signature=JSON.stringify([archive?.id,archives.map(item=>[item.id,item.name,item.parentID]),lectures.map(course=>[course.id,course.documentID])]);
  if(!force&&signature===lastSelection)return;
  lastSelection=signature;
  const token=++generation;
  const select=$('#progressArchive'),status=$('#lectureProgressStatus'),map=$('#lectureProgressMap');
  select.innerHTML=archives.map(item=>`<option value="${esc(item.id)}">${esc(archivePath(item.id))}</option>`).join('');
  select.value=archiveID;select.disabled=!archives.length;
  $('#progressCourseCount').textContent=archive?`${lectures.length} 份讲义`:'';
  setReviewRows([]);
  paintCourseTree();
  renderReview();
  renderPlan();
  map.replaceChildren();
  if(!lectures.length){status.textContent=archive?'这门课程还没有讲义。':'新建归档后，课程会显示在这里。';return}
  status.textContent='正在读取讲义原文…';
  let cursor=0,failures=0;
  const byLecture=new Array(lectures.length);
  async function scan(){
   while(cursor<lectures.length&&generation===token){
    const index=cursor++;
    try{byLecture[index]=await sourceFor(lectures[index])}
    catch{failures++}
   }
  }
  await Promise.all([scan(),scan()]);
  if(token!==generation||workspaceModule!=='progress')return;
  const unique=new Map();
  for(const [lectureIndex,result] of byLecture.entries()){
   if(!result?.hasSourceHeadings)continue;
   for(const entry of result.headings){
    const key=entry.code||entry.title.normalize('NFKC').toLowerCase();
    if(!unique.has(key))unique.set(key,{...entry,materials:[]});
    unique.get(key).materials.push({source:entry.source,terms:lectures[lectureIndex].terms});
   }
  }
  const rows=[...unique.values()].sort((left,right)=>
   left.code&&right.code?collator.compare(left.code,right.code):left.code?-1:right.code?1:0);
  setReviewRows(rows);
  if(!rows.length){
   status.textContent=failures===lectures.length?'暂时无法读取讲义。':'';
   return;
  }
  status.textContent=failures?'部分讲义暂时无法读取。':'';
  map.innerHTML=rows.map(({code,title,page,name})=>
   `<li><span class="lecture-progress-node" aria-hidden="true"></span><article class="lecture-progress-entry"><h2>${code?`<span class="lecture-progress-code">${esc(code)}</span>`:''}${esc(title)}</h2>${name?`<p class="muted small">${esc(name)}${Number.isInteger(page)?` · 第 ${page} 页`:''}</p>`:''}</article></li>`
  ).join('');
 }
 function dayString(date){
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
 }
 function renderPlan(){
  const plan=uiSettings.examPlans?.[archiveID],list=$('#studyPlanTasks');
  $('#studyPlan').classList.toggle('hidden',!archiveID);
  $('#studyPlanDate').value=plan?.date||'';
  $('#studyPlanDate').min=dayString(new Date());
  $('#studyPlanMinutes').value=plan?.minutes||30;
  $('#studyPlanStatus').textContent='';
  list.replaceChildren();
  if(!plan)return;
  for(const task of plan.tasks){
   const row=document.createElement('li'),label=document.createElement('label'),done=document.createElement('input');
   done.type='checkbox';done.checked=task.done;
   done.onchange=async()=>{
    done.disabled=true;task.done=done.checked;
    if(!(await persist())?.saved){task.done=!task.done;done.checked=task.done}
    done.disabled=false;
   };
   label.append(done,' '+task.date+' · '+task.title+' · '+task.minutes+' 分钟');
   row.append(label);list.append(row);
  }
 }
 $('#studyPlanForm').onsubmit=async event=>{
  event.preventDefault();
  const date=$('#studyPlanDate').value,minutes=Number($('#studyPlanMinutes').value),today=new Date(),status=$('#studyPlanStatus');
  if(!archiveID||!date||date<dayString(today)||!Number.isInteger(minutes)||minutes<5||minutes>240)return;
  const target=archiveID,archiveResults=uiSettings.examPlans??={};
  const previous=archiveResults[target],days=[];
  for(const available=new Date(today);dayString(available)<=date&&days.length<60;available.setDate(available.getDate()+1))days.push(dayString(available));
  if(days.at(-1)!==date){status.textContent='请先安排接下来 60 天内的考试。';return}
  const topics=reviewRows.map(row=>[row.code,row.title].filter(Boolean).join(' '));
  const topicDays=Math.max(1,days.length-2);
  const tasks=days.map((day,index)=>{
   let title;
   if(days.length===1)title='复习重点、重练错题并自测';
   else if(index===days.length-1)title='做一套短卷，检查容易出错的步骤';
   else if(index===days.length-2&&days.length>2)title='重练留下的错题';
   else{
    const from=Math.floor(index*topics.length/topicDays),to=Math.floor((index+1)*topics.length/topicDays);
    title=to>from?'回顾 '+topics.slice(from,to).join('、'):'回想讲义定义，复述一个例题';
   }
   return {date:day,title,minutes,done:previous?.tasks.find(task=>task.date===day&&task.title===title)?.done||false};
  });
  archiveResults[target]={date,minutes,tasks};
  if(!(await persist())?.saved){if(previous)archiveResults[target]=previous;else delete archiveResults[target];return}
  if(archiveID===target)renderPlan();
 };
 const tools={mistakes:'查找易错点',vocabulary:'生成单词表',exam:'生成试卷'};
 const kinds={written:'大题',choice:'选择题',judgment:'判断题'};
 const reviewResults=new Map(Object.entries(uiSettings.courseReviews||{}));
 const examSelections=new Map();
 let reviewTool='mistakes',reviewRows=[],reviewBusy=false,styleReference=null,loadingStyle=false,exporting=false;
 function setReviewRows(rows){
  reviewRows=rows;
  const start=$('#reviewStart'),end=$('#reviewEnd');
  const options=rows.map((row,index)=>`<option value="${index}">${esc([row.code,row.title].filter(Boolean).join(' '))}</option>`).join('');
  start.innerHTML=options;
  end.innerHTML=options;
  start.value=rows.length?'0':'';
  end.value=rows.length?String(rows.length-1):'';
  updateReview();
 }
 function updateReview(){
  const groups=[...$('#reviewGroups').children];
  $('#reviewAddGroup').disabled=reviewBusy||groups.length>=8;
  $('#reviewGenerate').disabled=reviewBusy||!reviewRows.length;
  $('#reviewGenerate').textContent=reviewBusy?'正在生成…':tools[reviewTool];
  $('#reviewRange').disabled=reviewBusy||!reviewRows.length;
  $('#reviewExam').disabled=reviewBusy||loadingStyle;
  $('#reviewGenerate').disabled||=loadingStyle;
  $('#reviewStyleUpload').classList.toggle('hidden',!$('#reviewStyleEnabled').checked);
  $('#reviewExam').classList.toggle('hidden',reviewTool!=='exam');
  progress.querySelectorAll('[data-review-tool]').forEach(button=>{
   const active=button.dataset.reviewTool===reviewTool;
   button.setAttribute('aria-pressed',String(active));
   button.classList.toggle('active',active);
  });
  $('#reviewTotal').value=String(groups.reduce((sum,row)=>sum+(Number(row.querySelector('[data-group-points]').value)||0),0));
 }
 function addGroup(){
  const row=document.createElement('div');
  row.className='review-group';
  row.innerHTML=`<label>题目数量<input class="text" type="number" min="1" max="20" value="3" data-group-count required></label>
   <label>题型<select class="text" data-group-kind>${Object.entries(kinds).map(([id,label])=>`<option value="${id}">${label}</option>`).join('')}</select></label>
   <label>该组总分<input class="text" type="number" min="1" max="300" value="15" data-group-points required></label>
   <button type="button" class="text-button" aria-label="移除此题型">×</button>`;
  row.querySelector('button').onclick=()=>{row.remove();updateReview()};
  $('#reviewGroups').append(row);
  updateReview();
 }
 function reuseVocabulary(rows){
  const words=new Map();
  const compact=text=>text.replace(/\s+/g,' ').trim();
  for(const row of rows){
   for(const {source,terms} of row.materials){
    const original=compact(source);
    for(const term of terms||[]){
     const saved=compact(term.en),key=saved.toLowerCase();
     if(!saved||words.has(key))continue;
     const escaped=[...saved].map(char=>'^$.*+?()[]{}|\\'.includes(char)?'\\'+char:char).join('');
     const pattern=new RegExp(escaped,'giu');
     let found;
     for(const match of original.matchAll(pattern)){
      const from=match.index,to=from+match[0].length;
      if(/[a-z0-9]/i.test(saved[0])&&/[a-z0-9]/i.test(original[from-1]||''))continue;
      if(/[a-z0-9]/i.test(saved.at(-1))&&/[a-z0-9]/i.test(original[to]||''))continue;
      found={from,to};break;
     }
     if(!found)continue;
     const start=Math.max(0,found.from-32),end=Math.min(original.length,found.to+42);
     const context=(start?'…':'')+original.slice(start,end)+(end<original.length?'…':'');
     const meaning=[term.zh,term.definition].filter((value,index,items)=>value&&value!==saved&&items.indexOf(value)===index).join(' · ');
     words.set(key,{term:saved,meaning,context});
    }
   }
  }
  return {words:[...words.values()]};
 }
 function exportMarkup(value,answers){
  let ordinal=0;
  return value.groups.map(group=>`<section><h2>${esc(kinds[group.kind])} · ${group.points} 分</h2>${group.questions.map(question=>{
   const number=++ordinal;
   const choices=question.choices.length?`<ol class="choices" type="A">${question.choices.map(choice=>`<li>${studyMarkdown(choice)}</li>`).join('')}</ol>`:'';
   const response=answers?`<div class="answer"><strong>答案</strong>${studyMarkdown(question.answer)}<strong>解析</strong>${studyMarkdown(question.explanation)}</div>`:
    group.kind==='written'?'<div class="writing-lines" aria-hidden="true"></div>':group.kind==='judgment'?'<p class="answer-line">（　　）</p>':'';
   return `<article><div class="question-heading"><strong>${number}．</strong><span>${question.points} 分</span></div>${studyMarkdown(question.stem)}${choices}${response}</article>`;
  }).join('')}</section>`).join('');
 }
 function currentExam(){
  const results=reviewResults.get(archiveID);
  return (examSelections.has(archiveID)?results?.pastExams?.[examSelections.get(archiveID)]:null)||results?.exam;
 }
 async function exportExam(){
  const result=currentExam();
  if(!result||exporting)return;
  exporting=true;$('#reviewExportExam').disabled=true;
  const status=$('#reviewStatus');
  try{
   const response=await nativeCall('exportLectureExam',{
    title:activeArchive()?.name||'复习试卷',range:result.range,totalPoints:result.value.totalPoints,
    exam:exportMarkup(result.value,false),answers:exportMarkup(result.value,true)
   });
   if(response.saved)status.textContent='已导出试卷和答案 PDF。';
  }catch(error){status.textContent=error.message}
  finally{exporting=false;if($('#reviewExportExam'))$('#reviewExportExam').disabled=false}
 }
 $('#reviewStyleEnabled').onchange=updateReview;
 $('#reviewStyleFile').onclick=async()=>{
  loadingStyle=true;updateReview();
  const label=$('#reviewStyleFilename');
  try{
   const reference=await nativeCall('chooseLectureExamStyle');
   if(!reference.canceled){styleReference=reference;label.textContent=reference.name}
  }catch(error){label.textContent=error.message}
  finally{loadingStyle=false;updateReview()}
 };
 function renderReview(){
  const result=reviewTool==='exam'?currentExam():reviewResults.get(archiveID)?.[reviewTool];
  const host=$('#reviewResult');
  if(!result){host.replaceChildren();return}
  const {value,range}=result;
  const heading=`<p class="review-result-scope muted small">${esc(range)}</p>`;
  if(reviewTool==='mistakes'){
   host.innerHTML=heading+'<ol class="review-mistakes">'+value.items.map(item=>
    `<li><h3>${esc(item.title)}</h3><div class="markdown">${studyMarkdown(item.explanation)}</div><p><strong>自查</strong> ${esc(item.check)}</p></li>`
   ).join('')+'</ol>';
  }else if(reviewTool==='vocabulary'){
   if(!value.words.length){host.innerHTML=heading+'<p class="muted">所选小节里没有可复用的已分析术语。</p>';return}
   host.innerHTML=heading+`<div class="review-table-scroll"><table class="review-vocabulary"><caption>学术单词表</caption><thead><tr><th scope="col">术语</th><th scope="col">释义</th><th scope="col">原文语境</th></tr></thead><tbody>${value.words.map(word=>`<tr><th scope="row">${esc(word.term)}</th><td>${esc(word.meaning)}</td><td>${esc(word.context)}</td></tr>`).join('')}</tbody></table></div>`;
  }else{
   let ordinal=0;
   host.innerHTML=heading+`<div class="review-export"><h3>复习试卷 <span class="muted small">总分 ${value.totalPoints}</span></h3><button type="button" class="secondary" id="reviewExportExam">导出试卷和答案 PDF</button></div><p id="examScoreStatus" role="status"></p><button type="button" class="secondary" id="gradeExam">核对作答与评分</button>`+value.groups.map(group=>
    `<section class="review-exam-result"><h4>${esc(kinds[group.kind])} · ${group.points} 分</h4>${group.questions.map(question=>
     `<article><div class="markdown"><strong>${++ordinal}．<small>（${question.points} 分）</small></strong>${studyMarkdown(question.stem)}</div>
      ${question.choices.length?`<ol type="A">${question.choices.map(choice=>`<li>${esc(choice)}</li>`).join('')}</ol>`:''}
      <label>我的作答<textarea class="personal-annotation" data-exam-response="${ordinal-1}">${esc(question.response||'')}</textarea></label>${group.kind==='written'?'<label>大题自评（满分 '+question.points+'） <input class="text" type="number" data-exam-score="'+(ordinal-1)+'" min="0" max="'+question.points+'" value="'+esc(question.selfScore??'')+'"></label>':''}<p class="small" data-exam-feedback="${ordinal-1}"></p><details><summary>查看答案</summary><p>${esc(question.answer)}</p><div class="markdown">${studyMarkdown(question.explanation)}</div></details></article>`
    ).join('')}</section>`
   ).join('');
   const history=reviewResults.get(archiveID)?.pastExams||[];
   if(history.length){
    const choice=document.createElement('select');choice.className='text';choice.setAttribute('aria-label','选择已保存的试卷');
    choice.append(new Option('最新试卷',''));
    history.forEach((exam,index)=>choice.append(new Option((exam.date?new Date(exam.date).toLocaleDateString('zh-CN')+' · ':'')+exam.range,index)));
    choice.value=String(examSelections.get(archiveID)??'');
    choice.onchange=()=>{if(choice.value==='')examSelections.delete(archiveID);else examSelections.set(archiveID,Number(choice.value));renderReview()};
    host.querySelector('.review-export').prepend(choice);
   }
   const questions=value.groups.flatMap(group=>group.questions);
   for(const field of host.querySelectorAll('[data-exam-response]')){
    field.oninput=()=>{questions[Number(field.dataset.examResponse)].response=field.value};
    field.onchange=()=>{uiSettings.courseReviews=Object.fromEntries(reviewResults);void persist()};
   }
   for(const field of host.querySelectorAll('[data-exam-score]')){
    field.onchange=()=>{
     questions[Number(field.dataset.examScore)].selfScore=field.value&&field.checkValidity()?Number(field.value):null;
     uiSettings.courseReviews=Object.fromEntries(reviewResults);void persist();
    };
   }
   function scoreExam(){
    let cursor=0, objective=0, objectiveTotal=0, written=0, writtenTotal=0, ungraded=0;
    for(const group of value.groups)for(const question of group.questions){
     const feedback=host.querySelector('[data-exam-feedback="'+(cursor++)+'"]');
     if(group.kind==='written'){
      writtenTotal+=question.points;
      const scored=Number.isInteger(question.selfScore)&&question.selfScore>=0&&question.selfScore<=question.points;
      if(scored)written+=question.selfScore;else ungraded++;
      feedback.textContent=scored?'已自评 '+question.selfScore+' / '+question.points:'大题待自评，请参照下方答案。';
     }else{
      objectiveTotal+=question.points;
      const submitted=(question.response||'').normalize('NFKC').trim().toUpperCase();
      const answer=group.kind==='choice'?submitted.replace(/^([A-D])(?:[.、。)）].*)?$/,'$1'):
       ({'对':'正确','错':'错误','是':'正确','否':'错误','√':'正确','×':'错误','TRUE':'正确','FALSE':'错误'}[submitted]||submitted);
      const correct=answer===question.answer;
      if(correct)objective+=question.points;
      feedback.textContent=correct?'正确 · '+question.points+' 分':submitted?'错误 · 正确答案 '+question.answer:'未作答 · 0 分';
     }
    }
    $('#examScoreStatus').textContent='客观题 '+objective+' / '+objectiveTotal+' 分 · 大题自评 '+written+' / '+writtenTotal+' 分'+(ungraded?' · '+ungraded+' 道大题待自评':'')+' · 合计 '+(objective+written)+' / '+value.totalPoints+' 分';
   }
   $('#gradeExam').onclick=()=>{value.scored=true;scoreExam();void persist()};
   if(value.scored)scoreExam();
   $('#reviewExportExam').onclick=exportExam;
  }
 }
 $('#reviewAddGroup').onclick=addGroup;
 $('#reviewGroups').addEventListener('input',updateReview);
 progress.querySelector('.review-tabs').addEventListener('click',event=>{
  const button=event.target.closest('[data-review-tool]');
  if(!button||reviewBusy)return;
  reviewTool=button.dataset.reviewTool;
  $('#reviewStatus').textContent='';
  updateReview();renderReview();
 });
 $('#lectureReviewForm').onsubmit=async event=>{
  event.preventDefault();
  if(reviewBusy||!reviewRows.length)return;
  const tool=reviewTool,target=archiveID,status=$('#reviewStatus');
  const start=Number($('#reviewStart').value),end=Number($('#reviewEnd').value);
  if(start>end){status.textContent='结束小节须在起始小节之后或与之相同。';return}
  const selected=reviewRows.slice(start,end+1);
  const range=selected.map(row=>row.code||row.title);
  const displayRange=range.length===1?range[0]:range[0]+' 至 '+range.at(-1);
  if(tool==='vocabulary'){
   const archiveResults=reviewResults.get(target)||{};
   archiveResults.vocabulary={value:reuseVocabulary(selected),range:displayRange};
   reviewResults.set(target,archiveResults);uiSettings.courseReviews=Object.fromEntries(reviewResults);void persist();
   status.textContent='';renderReview();return;
  }
  const style=tool==='exam'&&$('#reviewStyleEnabled').checked;
  if(style&&!styleReference){status.textContent='请先选择一份往年真题 PDF。';return}
  const source=[...new Set(selected.flatMap(row=>row.materials.map(item=>item.source)))].join('\n\n');
  if(new TextEncoder().encode(source).length>65_000){status.textContent='所选原文太长，请缩小小节范围。';return}
  const groups=[...$('#reviewGroups').children].map(row=>({
   kind:row.querySelector('[data-group-kind]').value,
   count:Number(row.querySelector('[data-group-count]').value),
   points:Number(row.querySelector('[data-group-points]').value)
  }));
  if(tool==='exam'&&(!groups.length||groups.some(group=>group.points<group.count))){
   status.textContent='请添加题型，每组总分至少等于该组题量。';return;
  }
  if(tool==='exam'&&(groups.reduce((sum,group)=>sum+group.count,0)>24||groups.reduce((sum,group)=>sum+group.points,0)>600)){
   status.textContent='一份试卷最多 24 题、600 分。';return;
  }
  reviewBusy=true;updateReview();
  status.textContent='正在根据所选原文生成…';
  try{
   const options=window.lectureBridge?{}:await window.prepareDocumentAnalysis();
   const value=await nativeCall('lectureReview',{...options,tool,source,difficulty:$('#reviewDifficulty').value,groups,...(style?{styleReference:styleReference.text}:{})});
   const archiveResults=reviewResults.get(target)||{};
   if(tool==='exam'){
    if(archiveResults.exam)archiveResults.pastExams=[archiveResults.exam,...(archiveResults.pastExams||[])].slice(0,4);
    examSelections.delete(target);
   }
   archiveResults[tool]={value,range:displayRange,date:Date.now()};reviewResults.set(target,archiveResults);uiSettings.courseReviews=Object.fromEntries(reviewResults);void persist();
   status.textContent='';
   if(archiveID===target)renderReview();
  }catch(error){status.textContent=error.message}
  finally{reviewBusy=false;updateReview()}
 };
 addGroup();
 $('#progressArchive').onchange=event=>{archiveID=event.target.value;void renderProgress()};
 tree.addEventListener('click',event=>{
  const selected=event.target.closest('[data-progress-archive]');
  if(selected){archiveID=selected.dataset.progressArchive;void renderProgress()}
 });

 const baseTree=renderNavigation;
 renderNavigation=function(){
  baseTree();
  const open=workspaceModule==='progress';
  tree.classList.toggle('hidden',!open);
  button.classList.toggle('active',open);
  button.setAttribute('aria-current',open?'page':'false');
  if(open){document.querySelector('.side-label').textContent='课程';$('#courses').classList.add('hidden')}
 };
 const navigate=selectWorkspace;
 selectWorkspace=function(mode){
  navigate(mode);
  progress.classList.toggle('hidden',mode!=='progress');
  if(mode==='progress')void renderProgress(true);
  else generation++;
 };
 const previousRender=render;
 render=function(){
  previousRender();
  if(workspaceModule==='progress')void renderProgress();
 };
 renderNavigation();
})();
