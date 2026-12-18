import {createClient} from 'npm:@supabase/supabase-js@2';
const env=(key:string)=>Deno.env.get(key)||'';
const auth=createClient(env('SUPABASE_URL'),env('SUPABASE_ANON_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
const admin=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
async function accountProfile(id:string){const{data:r,error}=await admin.from('account_profiles').select('*').eq('user_id',id).maybeSingle();if(error)throw error;let avatar='';if(r?.avatar_path){const{data,error}=await admin.storage.from('account-avatars').download(r.avatar_path);if(error)throw error;const bytes=new Uint8Array(await data.arrayBuffer());let binary='';for(const b of bytes)binary+=String.fromCharCode(b);avatar='data:image/png;base64,'+btoa(binary)}const month=new Date(Date.now()+8*3600000).toISOString().slice(0,7);return{nickname:r?.nickname||'Xtudy 用户',avatar,avatarRemaining:1-(r?.month===month?r.avatar_changes:0),nicknameRemaining:5-(r?.month===month?r.nickname_changes:0)}}
Deno.serve(async req=>{
 const send=(status:number,value:unknown)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
 try{
 const url=new URL(req.url),route=url.pathname.split('/').filter(Boolean).at(-1);const token=(req.headers.get('Authorization')||'').replace(/^Bearer /,'');
 const model=env('DEEPSEEK_MODEL')||'deepseek-flash';
 if(route==='health'&&req.method==='GET')return send(200,{service:'Xtudy',version:'0.9.4',configured:!!env('DEEPSEEK_API_KEY')});
 const digest=async(value:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(b=>b.toString(16).padStart(2,'0')).join('');
 if(req.method==='POST'&&['send-code','login','register'].includes(route||'')){
 const body=await req.json(),email=String(body.email||'').trim().toLowerCase(),password=String(body.password||'');
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<8||password.length>128)return send(400,{error:{message:'请输入有效邮箱和8–128位密码。'}});
 const purpose=route==='send-code'?body.purpose:route;if(!['login','register'].includes(purpose))return send(400,{error:{message:'验证用途无效。'}});
 // Each request gets an isolated Auth client to avoid cross-user session state.
 const client=createClient(env('SUPABASE_URL'),env('SUPABASE_ANON_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
 if(route==='send-code'){
 let error;
 if(purpose==='register'){({error}=await client.auth.signUp({email,password}))}
 else{const checked=await client.auth.signInWithPassword({email,password});if(checked.error)return send(401,{error:{message:'邮箱或密码不正确。'}});({error}=await client.auth.signInWithOtp({email,options:{shouldCreateUser:false}}))}
 if(error)return send(400,{error:{message:'验证码发送失败，请检查邮箱、重发间隔及 SMTP 配置。'}});return send(200,{sent:true,retryAfter:60,expiresIn:300});
 }
 if(!/^\d{6}$/.test(String(body.code||'')))return send(400,{error:{message:'请填写6位邮箱验证码。'}});
 if(purpose==='login'){const checked=await client.auth.signInWithPassword({email,password});if(checked.error)return send(401,{error:{message:'邮箱或密码不正确。'}})}
 const verified=await client.auth.verifyOtp({email,token:body.code,type:purpose==='register'?'signup':'email'});if(verified.error||!verified.data.user)return send(400,{error:{message:'验证码不正确或已失效。'}});
 if(purpose==='register'){const checked=await client.auth.signInWithPassword({email,password});if(checked.error)return send(401,{error:{message:'密码与注册信息不一致，请重新登录。'}})}
 const{data:controls,error:controlsError}=await admin.from('cloud_account_controls').select('deleted_at').eq('user_id',verified.data.user.id).maybeSingle();
 if(controlsError)throw controlsError;
 if(controls?.deleted_at)return send(403,{error:{message:'账号已删除，请联系管理员恢复。'}});
 const access=Array.from(crypto.getRandomValues(new Uint8Array(32))).map(b=>b.toString(16).padStart(2,'0')).join('');
 const{error}=await admin.from('verified_sessions').insert({token_hash:await digest(access),user_id:verified.data.user.id,expires_at:new Date(Date.now()+(body.keepLogin===true?30:1)*86400000).toISOString()});if(error)throw error;
 return send(200,{token:access,user:{id:verified.data.user.id,email:verified.data.user.email,...await accountProfile(verified.data.user.id)},model});
 }
 const{data:session,error:sessionError}=await admin.from('verified_sessions').select('user_id').eq('token_hash',await digest(token)).gt('expires_at',new Date().toISOString()).maybeSingle();if(sessionError||!session)return send(401,{error:{message:'请用邮箱验证码登录 Xtudy。'}});
 const{data:identity,error:identityError}=await admin.auth.admin.getUserById(session.user_id);if(identityError||!identity.user)return send(401,{error:{message:'账号不存在或已停用。'}});const user=identity.user;
 const{data:controls,error:controlsError}=await admin.from('cloud_account_controls').select('deleted_at').eq('user_id',user.id).maybeSingle();
 if(controlsError)throw controlsError;
 if(controls?.deleted_at)return send(403,{error:{message:'账号已删除，请联系管理员恢复。'}});
 if(route==='me'&&req.method==='GET')return send(200,{user:{id:user.id,email:user.email,...await accountProfile(user.id)},model});
 if(route==='profile'&&req.method==='POST'){
 const raw=await req.text();if(raw.length>600000)return send(413,{error:{message:'头像过大。'}});const input=JSON.parse(raw);let avatarPath:string|null=null;
 if(input.avatar!==undefined){if(typeof input.avatar!=='string'||input.avatar.length>500000||!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(input.avatar))return send(400,{error:{message:'头像格式无效。'}});const bytes=Uint8Array.from(atob(input.avatar.split(',')[1]),c=>c.charCodeAt(0));if(Array.from(bytes.slice(0,8)).join(',')!=='137,80,78,71,13,10,26,10')return send(400,{error:{message:'头像格式无效。'}});avatarPath=user.id+'/'+crypto.randomUUID()+'.png';const{error}=await admin.storage.from('account-avatars').upload(avatarPath,bytes,{contentType:'image/png',upsert:false});if(error)throw error}
 const{data:old}=await admin.from('account_profiles').select('avatar_path').eq('user_id',user.id).maybeSingle();
 const{error}=await admin.rpc('save_account_profile',{p_user:user.id,p_nickname:input.nickname??null,p_avatar:avatarPath});if(error){if(avatarPath)await admin.storage.from('account-avatars').remove([avatarPath]);return send(400,{error:{message:error.message}})}
 if(avatarPath&&old?.avatar_path)await admin.storage.from('account-avatars').remove([old.avatar_path]);return send(200,{user:{id:user.id,email:user.email,...await accountProfile(user.id)}});
 }
 if(route==='usage'&&req.method==='GET'&&url.searchParams.get('monthly')==='1'){const month=new Date(Date.now()+8*3600000).toISOString().slice(0,7);const start=Date.parse(month+'-01T00:00:00+08:00');const next=new Date(start+8*3600000);next.setUTCMonth(next.getUTCMonth()+1);const end=next.getTime()-8*3600000;let spent=0,pending=false;for(let offset=0;;offset+=1000){const{data,error}=await admin.from('ai_usage').select('cost,currency,status').eq('user_id',user.id).gte('created',start).lt('created',end).order('id').range(offset,offset+999);if(error)throw error;for(const r of data){if(r.cost===null||r.currency!=='CNY'||r.status!=='completed')pending=true;else spent+=Number(r.cost)}if(data.length<1000)break}return send(200,{month,percentage:Math.round(spent/5*10000)/100,pending})}
 if(route==='usage'&&req.method==='GET'){let query=admin.from('ai_operations').select('*').eq('user_id',user.id).order('created',{ascending:false}).limit(100);if(url.searchParams.has('task'))query=query.eq('task',url.searchParams.get('task'));const{data,error}=await query;if(error)throw error;return send(200,{records:data})}
 if(route==='logout'){await admin.from('verified_sessions').delete().eq('token_hash',await digest(token));return send(200,{saved:true})}
 if(route!=='completions'||req.method!=='POST')return send(404,{error:{message:'请求不存在。'}});
 const key=env('DEEPSEEK_API_KEY');if(!key)return send(503,{error:{message:'DeepSeek 尚未配置。'}});
 const raw=await req.text();if(new TextEncoder().encode(raw).length>150000)return send(413,{error:{message:'请求过大，请减少页数。'}});const body=JSON.parse(raw);
 const requestID=crypto.randomUUID();
 // Reserve space for the UTF-8 input and provider framing before allowing output.
 const inputReserve=new TextEncoder().encode(JSON.stringify(body.messages??[])).length+256;
 const{data:maxOutput,error:recordError}=await admin.rpc('begin_cloud_ai',{
  p_user:user.id,p_request:requestID,p_task:(url.searchParams.get('task')||'').slice(0,80),
  p_model:model,p_input_reserve:inputReserve,p_max_output:16384
 });
 if(recordError){
  if(recordError.message==='quota_exhausted')return send(429,{error:{message:'本日 AI 额度不足，请缩小请求或联系管理员。'}});
  if(recordError.message==='request_pending')return send(429,{error:{message:'请等待上一条 AI 请求完成。'}});
  if(recordError.message==='account_deleted')return send(403,{error:{message:'账号已删除，请联系管理员恢复。'}});
  throw recordError;
 }
 try{
 const response=await fetch('https://api.deepseek.com/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({model,messages:body.messages,stream:false,max_tokens:maxOutput,thinking:{type:'disabled'}}),signal:AbortSignal.timeout(120000)});const value=await response.json();if(!response.ok)throw Error('上游请求失败');const u=value.usage;
 if(!u||!Number.isSafeInteger(u.prompt_tokens)||!Number.isSafeInteger(u.completion_tokens))throw Error('用量未确认');
 const hit=Math.min(u.prompt_tokens,Math.max(0,u.prompt_cache_hit_tokens||0));const rates=env('XTUDY_RATES_JSON')?JSON.parse(env('XTUDY_RATES_JSON')):null;
 const cost=rates?((u.prompt_tokens-hit)*rates.input+hit*rates.cacheHit+u.completion_tokens*rates.output)/1e6:null;
 const{error}=await admin.from('ai_usage').update({status:'completed',input:u.prompt_tokens,output:u.completion_tokens,cache_hit:hit,cost,currency:rates?.currency||null,price_snapshot:rates}).eq('id',requestID);if(error)throw error;return send(200,value);
 }catch{await admin.from('ai_usage').update({status:'unconfirmed'}).eq('id',requestID);return send(502,{error:{message:'AI 请求或用量确认失败，已保留核查记录，请勿反复重试。'}})}
 }catch{return send(500,{error:{message:'账号或计费服务暂时不可用。'}})}
});
