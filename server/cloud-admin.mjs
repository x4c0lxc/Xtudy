// Cloud credentials stay in the loopback server, never in browser responses.
async function cloudRequest(settings, fetcher, path, body) {
 const headers = {apikey:settings.supabaseServiceKey};
 if (!settings.supabaseServiceKey.startsWith('sb_secret_')) {
  headers.Authorization = 'Bearer ' + settings.supabaseServiceKey;
 }
 const options = {headers, signal:AbortSignal.timeout(20000), redirect:'error'};
 if (body) {
  headers['Content-Type'] = 'application/json';
  options.method = 'POST';
  options.body = JSON.stringify(body);
 }
 const response = await fetcher(settings.supabaseUrl + path, options);
 if (!response.ok) {
  if (response.status === 404 && !body && path.startsWith('/rest/v1/cloud_account_controls?')) {
   const error = await response.json().catch(() => null);
   if (error?.code === 'PGRST205') return null;
  }
  throw Error('云端请求失败（' + response.status + '），请检查管理密钥及权限。');
 }
 return response.status === 204 ? null : response.json();
}

export function updateCloudAccount(settings, {id, action, dailyLimit}, fetcher=fetch) {
 return cloudRequest(settings, fetcher, '/rest/v1/rpc/manage_cloud_account', {
  p_user:id, p_action:action, p_limit:dailyLimit ?? null
 });
}

export function createCloudAdmin(settings,fetcher=fetch){
 const get = path => cloudRequest(settings, fetcher, path);
 return async function overview(){
 const users=[];for(let page=1;;page++){const batch=await get('/auth/v1/admin/users?page='+page+'&per_page=1000');users.push(...batch.users);if(batch.users.length<1000)break}
 const operations=[];for(let offset=0;;offset+=1000){const batch=await get('/rest/v1/ai_operations?select=*&order=user_id.asc,task.asc&limit=1000&offset='+offset);operations.push(...batch);if(batch.length<1000)break}
 const controls = new Map();
 let readOnly = false;
 for (let offset = 0; ; offset += 1000) {
  const rows = await get('/rest/v1/cloud_account_controls?select=user_id,deleted_at,daily_limit,quota_reset_at&order=user_id.asc&limit=1000&offset='+offset);
  if (rows === null) {readOnly = true; break;}
  for (const row of rows) controls.set(row.user_id, row);
  if (rows.length < 1000) break;
 }
 const now=Date.now(),dayStart=now-((now+8*3600000)%86400000);
 const month=new Date(now+8*3600000).toISOString().slice(0,7),start=Date.parse(month+'-01T00:00:00+08:00'),next=new Date(start+8*3600000);next.setUTCMonth(next.getUTCMonth()+1);const end=next.getTime()-8*3600000,monthly=new Map(),daily=new Map();
 for(let offset=0;;offset+=1000){const batch=await get('/rest/v1/ai_usage?select=user_id,cost,currency,status,created,input,output&created=gte.'+start+'&created=lt.'+end+'&order=id.asc&limit=1000&offset='+offset);for(const r of batch){const value=monthly.get(r.user_id)||{cost:0,pending:0};if(r.status==='completed'&&r.cost!==null&&r.currency==='CNY')value.cost+=Number(r.cost);else value.pending++;monthly.set(r.user_id,value);
  if(r.status==='completed'&&Number(r.created)>=dayStart&&Number(r.created)>Number(controls.get(r.user_id)?.quota_reset_at??-1)){
   daily.set(r.user_id,(daily.get(r.user_id)||0)+Number(r.input)+Number(r.output));
  }}if(batch.length<1000)break}
 const mapped=users.map(u=>{const rows=operations.filter(r=>r.user_id===u.id);return{monthly_cost:monthly.get(u.id)?.cost||0,monthly_pending:monthly.get(u.id)?.pending||0,month,daily_used:readOnly?null:(daily.get(u.id)||0),id:u.id,email:u.email||'',membership:'unknown',expires:null,blocked:!!(u.banned_until&&Date.parse(u.banned_until)>Date.now()),deleted_at:controls.get(u.id)?.deleted_at||null,daily_limit:controls.get(u.id)?.daily_limit??null,input:rows.reduce((s,r)=>s+Number(r.input),0),output:rows.reduce((s,r)=>s+Number(r.output),0),requests:rows.length,last_used:Math.max(0,...rows.map(r=>Number(r.created)))}});
 const emails=new Map(mapped.map(u=>[u.id,u.email])),costs=new Map(),days=new Map();let tokens=0,unpriced=0;
 for(const r of operations){tokens+=Number(r.input)+Number(r.output);if(r.cost===null)unpriced++;else costs.set(r.currency,(costs.get(r.currency)||0)+Number(r.cost));const day=new Date(Number(r.created)+8*3600000).toISOString().slice(0,10),d=days.get(day)||{day,tokens:0,requests:0};d.tokens+=Number(r.input)+Number(r.output);d.requests++;days.set(day,d)}
 return{local:false,readOnly,model:'以云端记录为准',configured:true,mailConfigured:true,mailFrom:'verify@mail.xtudyserver.com',rates:null,users:mapped,usage:operations.sort((a,b)=>Number(b.created)-Number(a.created)).slice(0,200).map(r=>({...r,email:emails.get(r.user_id)||r.user_id})),costs:[...costs].map(([currency,total])=>({currency,total})),totals:{requests:operations.length,tokens,unpriced},days:[...days.values()].sort((a,b)=>a.day.localeCompare(b.day)).slice(-14),audit:[]};
 };
}
