import{JSDOM}from'jsdom';import{readFileSync}from'node:fs';import assert from'node:assert/strict';
const dir=new URL('../Resources/',import.meta.url),id='12345678-1234-1234-1234-123456789abc',item={title:'定义',en:'Definition',summary:'理解',explanation:'说明',quote:'原文',difficulty:'注意',sourceExcerpt:'这是一段简单原文。'};
const dom=new JSDOM(readFileSync(new URL('index.html',dir),'utf8'),{runScripts:'outside-only',url:'https://localhost/'}),w=dom.window,$=id=>w.document.getElementById(id),requests=[];let savedProfiles=[], sharing=false, holdAnalyses=false;
w.scrollTo=()=>{};w.studySavedState=JSON.stringify({courses:[{id,title:'原有资料',source:'原文',terms:[],sections:[{name:'定义',items:[item]}]}],active:id,done:{}});w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};w.webkit={messageHandlers:{study:{postMessage(m){requests.push(m);if(m.action==='analyze'&&holdAnalyses)return;let result={connected:false,accounts:[]};if(m.action==='signIn'){sharing=true;result={connected:true,sharing,email:'subscription@example.com',accounts:[]}}if(m.action==='status'&&sharing)result={connected:true,sharing,email:'subscription@example.com',accounts:[]};if(m.action==='models')result=[{slug:'gpt-test',name:'GPT Test'}];if(m.action==='saveState')result={saved:true};if(m.action==='deleteArchive'){const previous=JSON.parse(requests.filter(r=>r.action==='saveState').at(-1).args.state);result={state:{...previous,courses:[],archives:[],done:{},active:'demo'},documentIDs:[]}};if(m.action==='cloudSendCode')result={sent:true,retryAfter:60};if(m.action==='cloudStatus')result={user:null};if(m.action==='cloudProfile')result={user:{email:'test@example.com',nickname:m.args.nickname,avatarRemaining:1,nicknameRemaining:4}};if(m.action==='cloudRegister'){result={user:{email:m.args.email}};savedProfiles=[{id:'09000000-0000-4000-8000-000000000001',name:'deepseek-flash',model:'deepseek-flash'}]}if(m.action==='cloudUsage')result=m.args.monthly?{month:'2026-10',percentage:12.34,pending:false}:{records:[]};if(m.action==='providers')result=savedProfiles;if(m.action==='libraryInfo')result={path:'/test/library'};if(m.action==='saveProvider'){result={...m.args,id:'abcdef12-1234-1234-1234-123456789abc',hasKey:true};delete result.apiKey;savedProfiles=[result]}queueMicrotask(()=>w.studyReceive({id:m.id,result}))}}}};
for(const file of['vendor/katex.min.js','vendor/marked.umd.js','vendor/purify.min.js','markdown.js'])w.eval(readFileSync(new URL(file,dir),'utf8'));w.eval(['workspace-state.js','app.js','dictionary.js','workspace.js','navigation.js','dashboard.js','cloud-account.js','import-queue.js'].map(f=>readFileSync(new URL(f,dir),'utf8')).join('\n'));const flush=()=>new Promise(r=>setTimeout(r,20));
for(const id of ['analysisProvider','providerPicker']){
 assert.deepEqual([...$(id).options].map(option=>option.textContent),['Deepseek-Flash','ChatGPT 订阅']);
}
await flush();
w.studyEvent({name:'pdfImported',data:{id:'login-check',name:'登录检查',pageCount:2}});
await $('generate').onclick();
assert.equal($('xtudyAuthDialog').open,true);
assert.match($('importError').textContent,/请先登录 Xtudy/);
assert.doesNotMatch($('importError').textContent,/API 接口/);
$('xtudyAuthDialog').close();
$('importDialog').close();

await assert.rejects(w.eval("nativeCall('analyze',{providerID:'09000000-0000-4000-8000-000000000001'})"),/请先登录/);assert.equal(requests.filter(r=>r.action==='analyze').length,0);$('xtudyAuthDialog').close();$('settings').click();await flush();assert.ok(!$('appearanceSettings').classList.contains('hidden'));assert.ok($('accountSettings').classList.contains('hidden'));
w.document.querySelector('[data-preference="account"]').click();assert.ok($('appearanceSettings').classList.contains('hidden'));assert.ok(!$('accountSettings').classList.contains('hidden'));assert.ok(!$('chatGPTSettings').classList.contains('hidden'));assert.ok($('apiSettings').classList.contains('hidden'));assert.equal(w.document.querySelector('[data-setting-section="ai"]'),null);
$('homeAccount').click();$('xtudyAuthSwitch').click();$('xtudyEmail').value='test@example.com';$('xtudyPassword').value='password123';$('xtudyConfirm').value='different';await $('xtudyAuthForm').onsubmit({preventDefault(){}});assert.match($('xtudyAuthError').textContent,/不一致/);assert.equal(requests.filter(r=>r.action==='cloudRegister').length,0);
$('xtudyConfirm').value='password123';await $('xtudyAuthForm').onsubmit({preventDefault(){}});assert.match($('xtudyAuthError').textContent,/验证码/);assert.equal(requests.filter(r=>r.action==='cloudRegister').length,0);$('xtudyKeepLogin').checked=true;$('xtudyCode').value='123456';await $('xtudyAuthForm').onsubmit({preventDefault(){}});assert.match($('xtudyAccountState').textContent,/test@example.com/);assert.equal($('xtudyPassword').value,'');assert.equal($('xtudyConfirm').value,'');assert.equal(requests.find(r=>r.action==='cloudRegister').args.code,'123456');assert.equal(requests.find(r=>r.action==='cloudRegister').args.keepLogin,true);assert.equal($('analysisProvider').selectedOptions[0].textContent,'Deepseek-Flash');assert.equal($('analysisProvider').value,'09000000-0000-4000-8000-000000000001');
await flush();assert.equal($('monthlyPercent').textContent,'12.34%');assert.ok(!$('analysisProvider').classList.contains('hidden'));assert.ok(!$('configureAI').classList.contains('hidden'));assert.equal($('subscriptionConnectDialog'),null);await w.eval("nativeCall('analyze',{providerID:'09000000-0000-4000-8000-000000000001',model:'old'})");assert.equal(requests.filter(r=>r.action==='analyze').at(-1).args.providerID,'09000000-0000-4000-8000-000000000001');
$('profileNickname').value='学习者';await $('saveProfile').onclick();assert.match($('homeAccount').textContent,/学习者/);assert.equal($('nicknameQuota').textContent,'本月剩余 4 次');assert.ok(!requests.filter(r=>r.action==='saveState').some(r=>r.args.state.includes('password123')));assert.equal($('xtudyUsageRecords'),null);assert.equal($('lastAIUsage'),null);assert.match($('homeAccount').textContent,/学习者/);assert.equal(w.document.querySelector('[data-preference="usage"]'),null);
await assert.rejects(w.eval("nativeCall('analyze',{providerID:'subscription'})"),/ChatGPT/);
await $('signIn').onclick();
$('providerPicker').value='subscription';$('providerPicker').onchange();
assert.equal($('analysisProvider').value,'subscription');
assert.equal($('modelPicker').value,'gpt-test');
const metered=requests.filter(r=>r.action==='cloudBegin').length;
await w.eval("nativeCall('analyze',{providerID:'subscription',model:'gpt-test'})");
assert.equal(requests.filter(r=>r.action==='analyze').at(-1).args.providerID,'subscription');
assert.equal(requests.filter(r=>r.action==='cloudBegin').length,metered);
w.studyEvent({name:'pdfImportQueue',data:{phase:'queued',items:[{id:'one',name:'第一份'},{id:'two',name:'第二份'}]}});
w.studyEvent({name:'pdfImportQueue',data:{phase:'copying',id:'one'}});
assert.match($('importQueueItems').textContent,/正在导入/);
w.studyEvent({name:'pdfImportQueue',data:{phase:'ready',id:'one',name:'第一份',pageCount:7}});
w.studyEvent({name:'pdfImportQueue',data:{phase:'failed',id:'two',message:'文件无法读取'}});
assert.equal(w.document.querySelector('[data-import-row="two"]'),null);
assert.match($('nativeToast').textContent,/文件无法读取/);
assert.equal($('importDialog').open,false);
w.document.querySelector('[data-import-job="one"]').click();
assert.equal($('importDialog').open,true);
assert.equal($('pdfName').textContent,'第一份');
assert.equal($('pageEnd').value,'7');
await $('file').onchange({target:{value:'selected',files:[
 {name:'第一.txt',size:10,text:async()=> '第一份文本'},
 {name:'第二.md',size:10,text:async()=> '第二份文本'}
]}});
assert.equal($('importDialog').open,false);
const textJob=[...$('importQueueItems').querySelectorAll('li')].find(row=>row.querySelector('strong')?.textContent==='第二');
textJob.querySelector('button').click();
assert.equal($('lecture').value,'第二份文本');
assert.equal($('lectureTitle').value,'第二');

$('importDialog').close();
holdAnalyses=true;
$('queueRemoveAll').click();
for(const job of [{id:'parallel-a',name:'并行 A'},{id:'parallel-b',name:'并行 B'},{id:'parallel-c',name:'并行 C'},{id:'parallel-d',name:'并行 D'},{id:'parallel-e',name:'并行 E'},{id:'parallel-f',name:'并行 F'}]){
 w.studyEvent({name:'pdfImportQueue',data:{phase:'restored',items:[{...job,pageCount:3}]}});
}
const baseline=requests.filter(request=>request.action==='analyze').length;
$('queueAnalyzeAll').click();
await $('generate').onclick();
await flush();
const parallel=()=>requests.filter(request=>request.action==='analyze').slice(baseline);
assert.equal(parallel().length,3);
assert.notEqual(parallel()[0].args.jobID,parallel()[1].args.jobID);
w.studyEvent({name:'analysisProgress',data:{jobID:parallel()[0].args.jobID,message:'第一项正在读取'}});
assert.match($('importQueueItems').textContent,/第一项正在读取/);
w.document.querySelector('[data-import-job="parallel-a"]').click();
assert.equal($('importDialog').open,true);
assert.equal($('importJobTitle').textContent,'并行 A');
assert.match($('importJobStatus').textContent,/第一项正在读取/);
assert.match($('importJobSettings').textContent,/第 1–3 页/);
w.studyEvent({name:'analysisProgress',data:{jobID:parallel()[0].args.jobID,message:'第一项正在生成 · 分析原文板块 2 / 5'}});
assert.match($('importJobStatus').textContent,/第一项正在生成/);
assert.equal($('importJobIndicator').max,5);
assert.equal($('importJobIndicator').value,2);
$('importDialog').close();

w.document.querySelector(`[data-cancel-job="${parallel()[0].args.documentID||w.document.querySelector('[data-cancel-job]').dataset.cancelJob}"]`).click();
const cancel=requests.filter(request=>request.action==='cancelAnalysis').at(-1);
assert.equal(cancel.args.jobID,parallel()[0].args.jobID);
w.studyReceive({id:parallel()[0].id,error:'已取消'});
await flush();
assert.equal(parallel().length,4);
const second=parallel()[1];
w.studyReceive({id:second.id,result:{title:'批量结果',source:'原文',terms:[],sections:[{name:'定义',items:[item]}],documentID:second.args.documentID}});
await flush();
const stored=JSON.parse(requests.filter(request=>request.action==='saveState').at(-1).args.state);
assert.ok(stored.courses.some(course=>course.title==='批量结果'));
assert.equal(w.document.querySelector(`[data-import-row="${second.args.documentID}"]`),null);
assert.equal($('importQueuePanel').lastElementChild.className,'import-queue-header');
assert.equal(parallel().length,5);
const cancelCount=requests.filter(request=>request.action==='cancelAnalysis').length;
$('queueCancelAll').click();
assert.equal(requests.filter(request=>request.action==='cancelAnalysis').length-cancelCount,3);
for(const job of parallel().slice(2))w.studyReceive({id:job.id,error:'已取消'});
await flush();
assert.equal(parallel().length,5);
assert.equal($('queueCancelAll').disabled,true);
const removeRow=w.document.querySelector('[data-import-row="parallel-f"]');
removeRow.dispatchEvent(new w.MouseEvent('contextmenu',{bubbles:true,clientX:180,clientY:100}));
w.document.querySelector('[data-remove-import-job]').click();
assert.equal(w.document.querySelector('[data-import-row="parallel-f"]'),null);
w.studyEvent({name:'pdfImportQueue',data:{phase:'restored',items:[{id:'parallel-f',name:'并行 F',pageCount:3}]}});
assert.equal(w.document.querySelector('[data-import-row="parallel-f"]'),null);
$('queueAnalyzeAll').click();
assert.ok(!$('clearBatchFromConfig').classList.contains('hidden'));
$('clearBatchFromConfig').click();
assert.equal(w.document.querySelectorAll('[data-import-row]').length,0);
assert.ok(requests.filter(request=>request.action==='saveState').some(request=>JSON.parse(request.args.state).uiSettings.removedImportPDFs?.includes('parallel-f')));

assert.ok(JSON.parse(requests.filter(request=>request.action==='saveState').at(-1).args.state).courses.some(course=>course.title==='批量结果'));
w.studyEvent({name:'pdfImportQueue',data:{phase:'restored',items:Array.from({length:8},(_,index)=>({id:'stack-'+index,name:'文档 '+index,pageCount:2}))}});
const queueButton=$('importQueueButton');
if(queueButton.getAttribute('aria-expanded')==='true')queueButton.click();
queueButton.click();
assert.ok($('queueFanBody').classList.contains('hidden'));
$('importQueueTitle').click();
assert.ok(!$('queueFanBody').classList.contains('hidden'));
assert.equal($('importQueueItems').querySelectorAll('[data-import-row]').length,6);
assert.match($('queueOverflow').getAttribute('aria-label'),/下方有 2 份/);
assert.ok($('queueOverflowTop').classList.contains('hidden'));
assert.equal($('queueOverflow').querySelectorAll('.queue-document-icon').length,2);
const sliding=[];
w.HTMLElement.prototype.animate=function(frames){sliding.push(frames);return {}};

$('queueFanBody').dispatchEvent(new w.WheelEvent('wheel',{deltaY:-100,bubbles:true,cancelable:true}));
assert.equal($('importQueueItems').querySelectorAll('[data-import-row]').length,6);
assert.equal(sliding.length,6);
assert.match(sliding[0][1].transform,/translate\(0,0\)/);
assert.equal($('queueOverflowTop').querySelectorAll('.queue-document-icon').length,1);
assert.match($('queueOverflowTop').getAttribute('aria-label'),/上方有 1 份/);
assert.match($('queueOverflow').getAttribute('aria-label'),/下方有 1 份/);
$('queueOverflow').click();
assert.match($('queueOverflowTop').getAttribute('aria-label'),/上方有 2 份/);
assert.ok($('queueOverflow').classList.contains('hidden'));
$('queueOverflowTop').click();
assert.match($('queueOverflowTop').getAttribute('aria-label'),/上方有 1 份/);


w.close();console.log('PASS: isolated settings, managed and ChatGPT subscription providers, registration confirmation, managed model selection and no password persistence');
