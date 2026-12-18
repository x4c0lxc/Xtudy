// 0.9.2 local-test account service. Credentials are sent only through the native bridge.
(() => {
 const subscriptionControls=$('#accountSettings');
 subscriptionControls.id='chatGPTSettings';
 $('#apiSettings').classList.add('hidden');
 subscriptionControls.querySelector('.close')?.remove();
 subscriptionControls.querySelector('h2').textContent='AI 与账户';
 const fixedProvider='09000000-0000-4000-8000-000000000001';
 const managedProfile={id:fixedProvider,name:'Deepseek-Flash',model:'deepseek-flash',images:false};
 profiles=[managedProfile];
 let savedProvider='';
 try{savedProvider=JSON.parse(window.studySavedState||'{}').providerPreference}catch{}
 providerID=savedProvider==='subscription'?'subscription':fixedProvider;
 let subscriptionModel=uiSettings.chatGPTModel||(providerID==='subscription'?selectedModel:'');
 const baseSelectProvider=selectProvider;
 selectProvider=function(value){
  if(providerID==='subscription')subscriptionModel=selectedModel;
  value=value==='subscription'?'subscription':fixedProvider;
  selectedModel=value==='subscription'?subscriptionModel:(profiles.find(p=>p.id===fixedProvider)?.model||'deepseek-flash');
  baseSelectProvider(value);
  if(value===fixedProvider)$('#providerNotice').textContent='使用 Xtudy 账号内的 AI 服务。';
 };
 loadModels=async function(){
  const picker=$('#modelPicker');
  if(!accountState?.sharing){picker.innerHTML='<option value="">登录并授权后读取可用模型</option>';return}
  picker.innerHTML='<option value="">正在读取模型…</option>';
  const models=await nativeCall('models');
  if(!models.length){picker.innerHTML='<option value="">暂无可用模型</option>';throw Error('此账号未返回可用模型，请检查订阅接入资格。')}
  if(!models.some(model=>model.slug===subscriptionModel))subscriptionModel=models[0].slug;
  picker.innerHTML=models.map(model=>`<option value="${esc(model.slug)}">${esc(model.name)}</option>`).join('');
  picker.value=subscriptionModel;
  uiSettings.chatGPTModel=subscriptionModel;
  if(providerID==='subscription')selectedModel=subscriptionModel;
  persist();
 };
 $('#modelPicker').onchange=()=>{
  subscriptionModel=$('#modelPicker').value;
  uiSettings.chatGPTModel=subscriptionModel;
  if(providerID==='subscription')selectedModel=subscriptionModel;
  persist();
 };
 const options='<option value="'+fixedProvider+'">Deepseek-Flash</option><option value="subscription">ChatGPT 订阅</option>';
 for(const id of ['providerPicker','analysisProvider'])$('#'+id).innerHTML=options;
 selectProvider(providerID);
 loadProviders=async function(){
  const nativeProfile=(await nativeCall('providers')).find(p=>p.id===fixedProvider);
  profiles=[nativeProfile||managedProfile];
  if(providerID===fixedProvider)selectProvider(providerID);
 };


 const account=document.createElement('section');account.id='accountSettings';account.className='card settings-card';account.innerHTML='<h3>账户设置</h3><p class="subtitle">头像每月可更改1次，昵称每月可更改5次，按北京时间自然月重置。</p><p class="small muted" id="accountStorageNotice">正在连接账户服务…</p><p id="xtudyAccountState">尚未登录，请从主页右上角登入。</p><div id="profileEditor" class="hidden"><img id="profileAvatar" class="account-avatar" alt="账户头像"><label class="field" for="avatarFile">上传头像</label><input id="avatarFile" type="file" accept="image/png,image/jpeg,image/webp"><p id="avatarQuota" class="small muted"></p><label class="field" for="profileNickname">昵称</label><input id="profileNickname" class="text" maxlength="30"><p id="nicknameQuota" class="small muted"></p><h3>用量统计</h3><p class="small muted">本月已用比例 · 按北京时间自然月重置</p><strong id="monthlyPercent">—</strong><progress id="monthlyProgress" max="100" value="0" style="display:block;width:100%;margin:12px 0"></progress><p class="small muted" id="monthlyStatus" role="status"></p><button class="text-button" id="refreshMonthly">刷新用量</button><p class="error" id="profileError" role="alert"></p><div class="dialog-actions"><button class="primary" id="saveProfile">保存</button><button class="secondary" id="xtudyLogout">退出登录</button></div></div>';
 settingsPage.append(account);
 account.prepend(subscriptionControls);
 settingsTree.innerHTML=[['appearance','外观与语言'],['library','保存目录'],['account','AI 与账户'],['updates','版本与更新']].map(([id,name])=>`<button class="course" data-preference="${id}">${name}</button>`).join('');
 const sections={appearance:'appearanceSettings',library:'librarySettings',account:'accountSettings',updates:'updatesSettings'};let selected='appearance';
 function selectSection(id){if(id==='account'){void refreshMonthly();void nativeCall('status').then(state=>{updateAccount(state);return loadModels()}).catch(e=>{$('#settingStatus').textContent=e.message});}selected=sections[id]?id:'appearance';Object.entries(sections).forEach(([key,id])=>$('#'+id).classList.toggle('hidden',key!==selected));settingsTree.querySelectorAll('[data-preference]').forEach(b=>{b.classList.toggle('active',b.dataset.preference===selected);b.setAttribute('aria-current',b.dataset.preference===selected?'page':'false')});}
 document.addEventListener('click',e=>{const b=e.target.closest('[data-preference]');if(b){selectSection(b.dataset.preference)}});selectSection(selected);
 const authDialog=document.createElement('dialog');authDialog.id='xtudyAuthDialog';authDialog.innerHTML='<button class="close" data-close="xtudyAuthDialog" aria-label="关闭">×</button><h2 id="xtudyAuthTitle">登录 Xtudy</h2><form id="xtudyAuthForm"><label class="field" for="xtudyEmail">邮箱</label><input class="text" id="xtudyEmail" type="email" autocomplete="username" required maxlength="254"><label class="field" for="xtudyPassword">密码</label><input class="text" id="xtudyPassword" type="password" autocomplete="current-password" minlength="8" maxlength="128" required><div id="xtudyConfirmField" class="hidden"><label class="field" for="xtudyConfirm">再次确认密码</label><input class="text" id="xtudyConfirm" type="password" autocomplete="new-password"></div><label class="field" for="xtudyCode">邮箱验证码</label><div class="verification-row"><input class="text" id="xtudyCode" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" placeholder="6位验证码" required><button class="secondary" type="button" id="sendXtudyCode">获取验证码</button></div><p class="small muted" id="xtudyCodeHint" role="status">验证码发送到填写的邮箱，5分钟内有效。</p><label class="keep-login"><input type="checkbox" id="xtudyKeepLogin"> 保持登录（30天）</label><p id="xtudyAuthError" class="error" role="alert"></p><div class="dialog-actions"><button class="primary" id="xtudyAuthSubmit" type="submit">登录</button><button class="text-button" id="xtudyAuthSwitch" type="button">注册账号</button></div></form>';document.body.append(authDialog);let register=false,codeTimer=null,sendingCode=false,retryUntil=0;
 function mode(value){register=value;$('#xtudyCode').value='';$('#xtudyCodeHint').textContent='验证码发送到填写的邮箱，5分钟内有效。';$('#xtudyAuthTitle').textContent=value?'注册 Xtudy':'登录 Xtudy';$('#xtudyAuthSubmit').textContent=value?'注册并登录':'登录';$('#xtudyAuthSwitch').textContent=value?'已有账号，去登录':'没有账号，去注册';$('#xtudyConfirmField').classList.toggle('hidden',!value);$('#xtudyConfirm').required=value;$('#xtudyPassword').autocomplete=value?'new-password':'current-password';$('#xtudyAuthError').textContent=''}
 function open(value,opener){mode(value);updateCodeButton();if(retryUntil>Date.now()&&!codeTimer)codeTimer=setInterval(updateCodeButton,1000);$('#xtudyPassword').value='';$('#xtudyConfirm').value='';showDialog('#xtudyAuthDialog',opener)}
 $('#xtudyAuthSwitch').onclick=()=>mode(!register);authDialog.addEventListener('close',()=>{$('#xtudyPassword').value='';$('#xtudyConfirm').value='';$('#xtudyCode').value='';if(codeTimer)clearInterval(codeTimer);codeTimer=null});
 function updateCodeButton(){const seconds=Math.max(0,Math.ceil((retryUntil-Date.now())/1000));$('#sendXtudyCode').disabled=sendingCode||seconds>0;$('#sendXtudyCode').textContent=sendingCode?'发送中…':seconds?seconds+'秒后重发':'获取验证码';if(!seconds&&codeTimer){clearInterval(codeTimer);codeTimer=null}}
 $('#xtudyEmail').addEventListener('input',()=>{$('#xtudyCode').value='';$('#xtudyCodeHint').textContent='邮箱已更改，请重新获取验证码。'});$('#xtudyPassword').addEventListener('input',()=>{$('#xtudyCode').value='';$('#xtudyCodeHint').textContent='填写密码后获取验证码；更改密码后需重新获取。'});
 $('#sendXtudyCode').onclick=async()=>{if(sendingCode||retryUntil>Date.now())return;if(!$('#xtudyEmail').checkValidity()||!$('#xtudyEmail').value||$('#xtudyPassword').value.length<8){$('#xtudyAuthError').textContent='请先填写有效邮箱和至少8位密码。';return}if(register&&$('#xtudyPassword').value!==$('#xtudyConfirm').value){$('#xtudyAuthError').textContent='两次输入的密码不一致。';return}sendingCode=true;updateCodeButton();try{const result=await nativeCall('cloudSendCode',{email:$('#xtudyEmail').value.trim(),password:$('#xtudyPassword').value,purpose:register?'register':'login'});retryUntil=Date.now()+(result.retryAfter||60)*1000;$('#xtudyCodeHint').textContent='验证码已发送，请检查收件箱或垃圾邮件。';$('#xtudyAuthError').textContent='';if(codeTimer)clearInterval(codeTimer);codeTimer=setInterval(updateCodeButton,1000)}catch(e){$('#xtudyAuthError').textContent=e.message}finally{sendingCode=false;updateCodeButton()}};
 const forgot=document.createElement('button');forgot.type='button';forgot.className='text-button';forgot.textContent='忘记密码';
 $('#xtudyAuthSwitch').before(forgot);
 const recovery=document.createElement('dialog');recovery.id='xtudyRecoveryDialog';
 recovery.innerHTML='<h2>找回密码</h2><form><label class="field">账号邮箱<input class="text" type="email" autocomplete="username" required maxlength="254"></label><button class="secondary" type="button" data-recovery-code>获取找回密码邮件</button><label class="field">邮件验证码或找回链接<input class="text" autocomplete="one-time-code" required maxlength="2048"></label><label class="field">新密码<input class="text" type="password" autocomplete="new-password" required minlength="8" maxlength="128"></label><label class="field">确认新密码<input class="text" type="password" autocomplete="new-password" required minlength="8" maxlength="128"></label><p role="status"></p><div class="dialog-actions"><button class="primary" type="submit">重置密码</button><button class="secondary" type="button" data-back-to-login>返回登录</button></div></form>';
 document.body.append(recovery);
 const recoveryForm=recovery.querySelector('form'),[recoveryEmail,recoveryCode,newPassword,confirmNew]=recoveryForm.querySelectorAll('input');
 const sendRecovery=recovery.querySelector('[data-recovery-code]'),recoveryStatus=recovery.querySelector('[role=status]');
 let nextRecovery=0,recoveryTimer,recoveryOpener;
 function updateRecovery(){clearTimeout(recoveryTimer);const seconds=Math.ceil((nextRecovery-Date.now())/1000);sendRecovery.disabled=seconds>0;sendRecovery.textContent=seconds>0?seconds+' 秒后重发':'获取找回密码邮件';if(seconds>0&&recovery.open)recoveryTimer=setTimeout(updateRecovery,1000)}
 forgot.onclick=()=>{const email=$('#xtudyEmail').value;recoveryOpener=dialogOpeners.get(authDialog);authDialog.close();recoveryForm.reset();recoveryEmail.value=email;recoveryStatus.textContent='';updateRecovery();openStudyDialog(recovery,recoveryOpener);updateRecovery();recoveryEmail.focus()};
 recovery.querySelector('[data-back-to-login]').onclick=()=>{const email=recoveryEmail.value;recovery.close();open(false,recoveryOpener);$('#xtudyEmail').value=email;$('#xtudyPassword').focus()};
 recovery.addEventListener('close',()=>{clearTimeout(recoveryTimer);recoveryForm.reset()});
 sendRecovery.onclick=async()=>{
  if(!recoveryEmail.reportValidity()||Date.now()<nextRecovery)return;
  sendRecovery.disabled=true;
  try{
   const result=await nativeCall('cloudRecoveryCode',{email:recoveryEmail.value.trim()});
   nextRecovery=Date.now()+(result.retryAfter||60)*1000;
   recoveryStatus.textContent='如果该邮箱可用于找回账号，请查看收件箱和垃圾邮件。若收到的是链接，请复制链接地址粘贴到此处。';recoveryCode.focus();
  }catch(e){recoveryStatus.textContent=e.message}
  finally{updateRecovery()}
 };
 recoveryForm.onsubmit=async event=>{
  event.preventDefault();
  if(newPassword.value!==confirmNew.value){recoveryStatus.textContent='两次输入的新密码不一致。';return}
  const submit=recoveryForm.querySelector('[type=submit]');submit.disabled=true;
  try{
   await nativeCall('cloudRecoverPassword',{email:recoveryEmail.value.trim(),code:recoveryCode.value,password:newPassword.value});
   const email=recoveryEmail.value;recovery.close();open(false,recoveryOpener);$('#xtudyEmail').value=email;toast('密码已重置，请使用新密码登录。');
  }catch(e){recoveryStatus.textContent=e.message}
  finally{submit.disabled=false}
 };
 let currentUser=null,pendingAvatar=null;
 const grayAvatar='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" rx="40" fill="#d1d5dc"/><circle cx="40" cy="30" r="14" fill="#8e98a6"/><path d="M14 73a26 26 0 0 1 52 0" fill="#8e98a6"/></svg>');
 const userButton=document.createElement('button');userButton.id='homeAccount';userButton.className='home-account';userButton.innerHTML='<img class="account-avatar" alt="账户头像"><span></span>';homePage.before(userButton);
 const homeNavigation=selectWorkspace;selectWorkspace=function(mode){homeNavigation(mode);userButton.classList.toggle('hidden',mode!=='home')};
 userButton.onclick=()=>{if(!currentUser)open(false,userButton);else{selectWorkspace('settings');selectSection('account')}};
 async function refreshMonthly(){if(!currentUser)return;$('#monthlyStatus').textContent='正在读取…';try{const r=await nativeCall('cloudUsage',{monthly:true});if(!Number.isFinite(r.percentage))throw Error('用量服务尚未更新，请稍后重试。');$('#monthlyPercent').textContent=r.percentage.toFixed(2)+'%';$('#monthlyProgress').value=Math.min(100,r.percentage);$('#monthlyStatus').textContent=r.month+(r.pending?' · 部分用量待确认':'')}catch(e){$('#monthlyPercent').textContent='—';$('#monthlyStatus').textContent=e.message}}
 $('#refreshMonthly').onclick=refreshMonthly;
 function update(user){currentUser=user;pendingAvatar=null;userButton.querySelector('img').src=user?.avatar||grayAvatar;userButton.querySelector('span').textContent=user?(user.nickname||'Xtudy 用户'):'登入/注册';$('#xtudyAccountState').textContent=user?'已登录：'+user.email:'尚未登录，请从主页右上角登入。';$('#profileEditor').classList.toggle('hidden',!user);if(user){$('#profileAvatar').src=user.avatar||grayAvatar;$('#profileNickname').value=user.nickname||'Xtudy 用户';$('#avatarQuota').textContent='本月剩余 '+(user.avatarRemaining??1)+' 次';$('#nicknameQuota').textContent='本月剩余 '+(user.nicknameRemaining??5)+' 次';$('#avatarFile').disabled=user.avatarRemaining===0;$('#profileNickname').disabled=user.nicknameRemaining===0}$('#avatarFile').value='';$('#profileError').textContent=''}
 $('#avatarFile').onchange=async()=>{pendingAvatar=null;const file=$('#avatarFile').files[0];if(!file)return;try{if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>10*1024*1024)throw Error('请选择10MB以内的 PNG、JPEG 或 WebP 图片。');const url=URL.createObjectURL(file);try{const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('图片无法读取。'));img.src=url});const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const side=Math.min(img.width,img.height);canvas.getContext('2d').drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,256,256);pendingAvatar=canvas.toDataURL('image/png');$('#profileAvatar').src=pendingAvatar;$('#profileError').textContent=''}finally{URL.revokeObjectURL(url)}}catch(e){$('#profileError').textContent=e.message}};
 $('#saveProfile').onclick=async()=>{if(!currentUser)return;const args={},nickname=$('#profileNickname').value.trim();if(nickname!==(currentUser.nickname||'Xtudy 用户'))args.nickname=nickname;if(pendingAvatar)args.avatar=pendingAvatar;if(!Object.keys(args).length){toast('没有需要保存的更改');return}$('#saveProfile').disabled=true;try{const r=await nativeCall('cloudProfile',args);update(r.user);toast('保存成功')}catch(e){$('#profileError').textContent=e.message}finally{$('#saveProfile').disabled=false}};
 $('#xtudyAuthForm').onsubmit=async event=>{event.preventDefault();if(register&&$('#xtudyPassword').value!==$('#xtudyConfirm').value){$('#xtudyAuthError').textContent='两次输入的密码不一致。';return}if(!/^\d{6}$/.test($('#xtudyCode').value.trim())){$('#xtudyAuthError').textContent='请填写6位邮箱验证码。';return}$('#xtudyAuthSubmit').disabled=true;try{const result=await nativeCall(register?'cloudRegister':'cloudLogin',{email:$('#xtudyEmail').value.trim(),password:$('#xtudyPassword').value,code:$('#xtudyCode').value.trim(),keepLogin:$('#xtudyKeepLogin').checked});if(result.requiresConfirmation){authDialog.close();toast('请前往邮箱确认注册，再返回登录。');return}update(result.user);void refreshMonthly();await loadProviders();authDialog.close();toast(register?'注册成功，已登录':'登录成功')}catch(e){$('#xtudyAuthError').textContent=e.message}finally{$('#xtudyAuthSubmit').disabled=false}};
 $('#xtudyLogout').onclick=async()=>{try{await nativeCall('cloudLogout');update(null);await loadProviders();toast('已退出登录')}catch(e){toast(e.message)}};
 showAccounts=async function(){
  if($('#importDialog').open)$('#importDialog').close();
  selectWorkspace('settings');selectSection('account');
 };
 $('#settings').onclick=()=>{selectWorkspace('settings');selectSection(selected)};
 $('#configureAI').textContent='AI 与账户';
 $('#configureAI').onclick=showAccounts;
 window.prepareDocumentAnalysis=async function(){
  if(providerID==='subscription'){
   updateAccount(await nativeCall('status'));
   if(!accountState?.sharing){await showAccounts();throw Error('请先登录 ChatGPT 并授权使用订阅额度。')}
   if(!selectedModel)await loadModels();
   if(!selectedModel)throw Error('请选择可用的模型。');
  }else if(!currentUser){
   open(false);
   throw Error('请先登录 Xtudy 后使用 AI 功能。');
  }
  return {providerID,model:selectedModel||'deepseek-flash'};
 };
 const originalCall=nativeCall;
 nativeCall=async function(action,args={}){
  if(!['analyze','generateExercises'].includes(action))return originalCall(action,args);
  if(action==='analyze'&&args.providerID==='subscription'){
   if(!accountState?.sharing){await showAccounts();throw Error('请先登录 ChatGPT 并授权使用订阅额度。')}
   return originalCall(action,args);
  }
  if(!currentUser){open(false);throw Error('请先登录 Xtudy 后使用 AI 功能。')}
  args={...args,providerID:fixedProvider,model:profiles.find(p=>p.id===fixedProvider)?.model||'deepseek-flash'};
  if(action==='generateExercises')await originalCall('cloudBegin');
  try{return await originalCall(action,args)}finally{void refreshMonthly()}
 };
 originalCall('cloudStatus').then(r=>{$('#accountStorageNotice').textContent=r.local?'本机测试服务 · 云端尚未部署':'账户资料保存于云端，学习资料保存在本机。';update(r.user)}).catch(()=>update(null));
})();
