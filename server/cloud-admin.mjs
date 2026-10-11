// Cloud credentials stay in the loopback server, never in browser responses.
export function createCloudAdmin(settings,fetcher=fetch){
 async function get(path){const r=await fetcher(settings.supabaseUrl+path,{headers:{apikey:settings.supabaseServiceKey,Authorization:'Bearer '+settings.supabaseServiceKey},signal:AbortSignal.timeout(20000),redirect:'error'});if(!r.ok)throw Error('云端读取失败（'+r.status+'），请检查管理密钥及权限。');return r.json()}
 return async function overview(){
 const users=[];for(let page=1;;page++){const batch=await get('/auth/v1/admin/users?page='+page+'&per_page=1000');users.push(...batch.users);if(batch.users.length<1000)break}
 const operations=[];for(let offset=0;;offset+=1000){const batch=await get('/rest/v1/ai_operations?select=*&order=user_id.asc,task.asc&limit=1000&offset='+offset);operations.push(...batch);if(batch.length<1000)break}
 const mapped=users.map(u=>{const rows=operations.filter(r=>r.user_id===u.id);return{id:u.id,email:u.email||'',membership:'unknown',expires:null,blocked:!!(u.banned_until&&Date.parse(u.banned_until)>Date.now()),daily_limit:null,input:rows.reduce((s,r)=>s+Number(r.input),0),output:rows.reduce((s,r)=>s+Number(r.output),0),requests:rows.length,last_used:Math.max(0,...rows.map(r=>Number(r.created)))}});
 const emails=new Map(mapped.map(u=>[u.id,u.email])),costs=new Map(),days=new Map();let tokens=0,unpriced=0;
 for(const r of operations){tokens+=Number(r.input)+Number(r.output);if(r.cost===null)unpriced++;else costs.set(r.currency,(costs.get(r.currency)||0)+Number(r.cost));const day=new Date(Number(r.created)+8*3600000).toISOString().slice(0,10),d=days.get(day)||{day,tokens:0,requests:0};d.tokens+=Number(r.input)+Number(r.output);d.requests++;days.set(day,d)}
 return{local:false,readOnly:true,model:'以云端记录为准',configured:true,mailConfigured:true,mailFrom:'verify@mail.xtudyserver.com',rates:null,users:mapped,usage:operations.sort((a,b)=>Number(b.created)-Number(a.created)).slice(0,200).map(r=>({...r,email:emails.get(r.user_id)||r.user_id})),costs:[...costs].map(([currency,total])=>({currency,total})),totals:{requests:operations.length,tokens,unpriced},days:[...days.values()].sort((a,b)=>a.day.localeCompare(b.day)).slice(-14),audit:[]};
 };
}
