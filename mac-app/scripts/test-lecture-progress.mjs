import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';

const resources=new URL('../Resources/',import.meta.url);
const read=file=>readFileSync(new URL(file,resources),'utf8');
const dom=new JSDOM(read('index.html'),{runScripts:'outside-only',url:'https://localhost/'});
const w=dom.window,$=id=>w.document.getElementById(id);
const generated={title:'9.9 模型生成的小节',en:'',summary:'',explanation:'',quote:'',difficulty:''};
const course=(id,archiveID,documentID,source='')=>({
 id,archiveID,documentID,source,title:'模型生成的课程名',terms:id==='a'?[
  {en:'极限',zh:'极限',definition:'函数趋近的值'},
  {en:'数列',zh:'数列',definition:'按顺序排列的数'},
  {en:'模型假词',zh:'无',definition:'原文不存在'}
 ]:[],
 sections:[{name:'9.8 模型生成的分段',items:[generated]}]
});
w.studySavedState=JSON.stringify({
 archives:[
  {id:'math',name:'数学分析',parentID:null},
  {id:'other',name:'物理',parentID:null}
 ],
 courses:[course('a','math','chapter'),course('b','math','handout'),course('c','other','unsectioned')]
});
const fixtures={
 chapter:{name:'第一章',pages:[
  {number:1,text:'1.1 数列\nAn unsectioned paragraph.\n1.2\n函数极限\n正文。'},
  {number:2,text:'1.3 连续性\n1.4 Missing section ............ 26'}
 ]},
 handout:{name:'习题讲义',pages:[{number:1,text:'1.3 连续性\n1.10 一致连续'}]},
 unsectioned:{name:'物理讲义',pages:[{number:1,text:'此处只有普通段落。'}]}
};
const scans=[],reviews=[],exports=[];
w.TextEncoder=TextEncoder;
w.scrollTo=()=>{};
w.HTMLDialogElement.prototype.close=function(){this.open=false};
w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
w.webkit={messageHandlers:{study:{postMessage(request){
 let result={connected:false,accounts:[]};
 if(request.action==='recentDocuments'||request.action==='providers')result=[];
 if(request.action==='saveState')result={saved:true};
 if(request.action==='lectureReview'){
  reviews.push(request.args);
  const {tool,groups}=request.args;
  if(tool==='mistakes')result={items:[{title:'端点范围',explanation:'检查定义域。',check:'把端点代回原式。'}]};

  if(tool==='exam')result={totalPoints:groups.reduce((sum,group)=>sum+group.points,0),groups:groups.map(group=>({
   kind:group.kind,points:group.points,questions:[{stem:'根据讲义作答',choices:group.kind==='choice'?['A项','B项','C项','D项']:[],answer:'A',explanation:'依据讲义',points:group.points}]
  }))};
 }
 if(request.action==='chooseLectureExamStyle')result={name:'2025 真题.pdf',text:'Explain your reasoning in two steps.'};
 if(request.action==='exportLectureExam'){exports.push(request.args);result={saved:true}}
 if(request.action==='lectureProgressSource'){
  scans.push(request.args.documentID);
  result=fixtures[request.args.documentID];
 }
 queueMicrotask(()=>w.studyReceive({id:request.id,result}));
}}}};
for(const file of ['vendor/katex.min.js','vendor/marked.umd.js','vendor/purify.min.js','markdown.js'])w.eval(read(file));
w.eval([
 'workspace-state.js','app.js','dictionary.js','workspace.js','navigation.js','dashboard.js',
 'document-reader.js','exercises.js','import-queue.js','mac-workspace.js','lecture-progress.js'
].map(read).join('\n'));
const flush=()=>new Promise(resolve=>setTimeout(resolve,30));
w.prepareDocumentAnalysis=async()=>({providerID:'subscription',model:'test-model'});
const type=id=>w.document.querySelector('[data-review-tool="'+id+'"]').click();
const submit=()=> $('lectureReviewForm').onsubmit({preventDefault(){}});

w.studyEvent({name:'pdfImportQueue',data:{phase:'restored',items:[{id:'not-analyzed',name:'未分析文件',pageCount:1}]}});
$('openLectureProgress').click();
await flush();
assert.ok(!$('progressModule').classList.contains('hidden'));
assert.equal($('progressArchive').selectedOptions[0].textContent,'数学分析');
assert.deepEqual([...$('lectureProgressMap').querySelectorAll('h2')].map(node=>node.textContent),[
 '1.1数列','1.2函数极限','1.3连续性','1.10一致连续'
]);
assert.doesNotMatch($('lectureProgressMap').textContent,/模型|未分析|Missing/);
assert.deepEqual(scans.sort(),['chapter','handout']);
$('reviewStart').value='1';$('reviewEnd').value='1';
await submit();
assert.equal(reviews[0].tool,'mistakes');
assert.match(reviews[0].source,/函数极限/);
assert.doesNotMatch(reviews[0].source,/1\.1 数列|1\.3 连续性|模型/);
assert.match($('reviewResult').textContent,/把端点代回原式/);
type('vocabulary');
const preparation=w.prepareDocumentAnalysis;
w.prepareDocumentAnalysis=()=>{throw Error('单词总结不应请求 AI 授权')};
await submit();
w.prepareDocumentAnalysis=preparation;
assert.equal(reviews.length,1);
assert.equal($('reviewResult').querySelector('caption').textContent,'学术单词表');
assert.match($('reviewResult').querySelector('tbody').textContent,/极限/);
assert.doesNotMatch($('reviewResult').querySelector('tbody').textContent,/数列|模型假词/);
type('exam');
$('reviewDifficulty').value='挑战';
const first=$('reviewGroups').firstElementChild;
first.querySelector('[data-group-kind]').value='choice';
first.querySelector('[data-group-count]').value='1';
first.querySelector('[data-group-points]').value='12';
$('reviewAddGroup').click();
const second=$('reviewGroups').lastElementChild;
second.querySelector('[data-group-kind]').value='judgment';
second.querySelector('[data-group-count]').value='1';
second.querySelector('[data-group-points]').value='8';
second.querySelector('[data-group-points]').dispatchEvent(new w.Event('input',{bubbles:true}));
assert.equal($('reviewTotal').value,'20');
await submit();
assert.equal(reviews[1].difficulty,'挑战');
assert.equal(reviews[1].styleReference,undefined);
assert.deepEqual(JSON.parse(JSON.stringify(reviews[1].groups)),[
 {kind:'choice',count:1,points:12},{kind:'judgment',count:1,points:8}
]);
assert.match($('reviewResult').textContent,/总分 20/);
assert.equal($('reviewResult').querySelectorAll('details').length,2);
const response=$('reviewResult').querySelector('[data-exam-response]');
response.value='A';response.dispatchEvent(new w.Event('input'));response.dispatchEvent(new w.Event('change'));
$('gradeExam').click();assert.match($('examScoreStatus').textContent,/客观题 12 \/ 20 分/);
await $('reviewExportExam').onclick();
assert.equal(exports[0].totalPoints,20);
assert.doesNotMatch(exports[0].exam,/依据讲义|<strong>答案/);
assert.match(exports[0].answers,/依据讲义|<strong>答案/);
$('reviewStyleEnabled').checked=true;
$('reviewStyleEnabled').onchange();
await submit();
assert.equal(reviews.length,2);
assert.match($('reviewStatus').textContent,/往年真题/);
await $('reviewStyleFile').onclick();
assert.equal($('reviewStyleFilename').textContent,'2025 真题.pdf');
await submit();
assert.equal(reviews[2].styleReference,'Explain your reasoning in two steps.');
assert.doesNotMatch(reviews[2].source,/Explain your reasoning/);
const history=$('reviewResult').querySelector('select[aria-label="选择已保存的试卷"]');
assert.equal(history.options.length,2);
history.value='0';history.onchange();
assert.equal($('reviewResult').querySelector('[data-exam-response]').value,'A');
const examDate=new Date();examDate.setDate(examDate.getDate()+3);
$('studyPlanDate').value=[examDate.getFullYear(),String(examDate.getMonth()+1).padStart(2,'0'),String(examDate.getDate()).padStart(2,'0')].join('-');
$('studyPlanMinutes').value='25';
await $('studyPlanForm').onsubmit({preventDefault(){}});
assert.equal($('studyPlanTasks').children.length,4);
assert.match($('studyPlanTasks').textContent,/重练留下的错题.*做一套短卷/);
const done=$('studyPlanTasks').querySelector('input');done.checked=true;await done.onchange();



w.document.querySelector('[data-progress-archive="other"]').click();
await flush();
assert.equal($('lectureProgressMap').children.length,0);
assert.equal($('lectureProgressStatus').textContent,'');
assert.deepEqual([...$('progressArchive').options].map(option=>option.textContent),['数学分析','物理']);
w.document.querySelector('[data-progress-archive="math"]').click();
await flush();
assert.equal(scans.length,3);
w.document.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
await flush();
assert.ok($('progressModule').classList.contains('hidden'));
assert.ok(!$('homeModule').classList.contains('hidden'));
w.close();
console.log('PASS: archive coursework, original headings, deduplication, no generated or unassigned entries');
