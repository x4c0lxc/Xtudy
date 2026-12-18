import{createCloudAdmin,updateCloudAccount}from'./cloud-admin.mjs';
import{randomBytes,createHash,timingSafeEqual}from'node:crypto';import{readFileSync,writeFileSync,existsSync,chmodSync}from'node:fs';
const digest=s=>createHash('sha256').update(s).digest();
export function createAdmin({db,directory,config}){
 const cloudOverview=createCloudAdmin(config.value);
 const file=directory+'/admin-key.txt';if(!existsSync(file))writeFileSync(file,randomBytes(24).toString('base64url'),{mode:0o600});chmodSync(file,0o600);const key=readFileSync(file,'utf8').trim();const sessions=new Map(),attempts=new Map();
 db.exec(`CREATE TABLE IF NOT EXISTS user_access(user_id TEXT PRIMARY KEY REFERENCES users(id),membership TEXT NOT NULL DEFAULT 'free',expires INTEGER,blocked INTEGER NOT NULL DEFAULT 0,daily_limit INTEGER NOT NULL DEFAULT 200000,updated INTEGER);CREATE TABLE IF NOT EXISTS admin_audit(id INTEGER PRIMARY KEY,user_id TEXT,action TEXT,created INTEGER);`);
 function session(req){const token=(req.headers.cookie||'').match(/(?:^|; )xtudy_admin=([^;]+)/)?.[1];const entry=token&&sessions.get(token);if(entry&&entry>Date.now())return true;if(token)sessions.delete(token);return false}
 async function body(req){let raw='';for await(const c of req){raw+=c;if(Buffer.byteLength(raw)>10000)throw Error('请求过大')}return req.headers['content-type']?.includes('application/json')?JSON.parse(raw):Object.fromEntries(new URLSearchParams(raw))}
 function startSession(res){const token=randomBytes(32).toString('base64url');sessions.set(token,Date.now()+3600000);res.setHeader('Set-Cookie',`xtudy_admin=${token}; HttpOnly; SameSite=Lax; Path=/admin; Max-Age=3600`)}
 return async function admin(req,res,url){
 const json=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value))};
 if(!url.pathname.startsWith('/admin'))return false;
 try{
 const host=req.headers.host;if(host!==`127.0.0.1:${req.socket.localPort}`&&host!==`localhost:${req.socket.localPort}`)return json(403,{error:'无效的管理页面来源。'});
 const route=url.pathname;
 if(route==='/admin/login'&&req.method==='POST'){const ip=req.socket.remoteAddress;const n=attempts.get(ip)||{count:0,until:Date.now()+60000};if(n.until<Date.now()){n.count=0;n.until=Date.now()+60000}attempts.set(ip,n);if(++n.count>10)return json(429,{error:'尝试过于频繁，请稍后重试。'});const input=await body(req);if(!timingSafeEqual(digest(String(input.key||'')),digest(key)))return json(401,{error:'管理密钥不正确。'});startSession(res);return json(200,{saved:true})}
 if(req.method==='GET'&&['/admin','/admin/','/admin/app.js','/admin/style.css'].includes(route)){const name=route.endsWith('.js')?'app.js':route.endsWith('.css')?'style.css':'index.html';const mime={'app.js':'text/javascript','style.css':'text/css','index.html':'text/html'}[name];res.writeHead(200,{'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"});res.end(readFileSync(new URL('./admin/'+name,import.meta.url)));return true}
 if(!session(req))return json(401,{error:'请先验证管理员身份。'});
 if(req.method==='POST'&&(req.headers.origin!=='http://'+host||req.headers['x-xtudy-admin']!=='1'))return json(403,{error:'管理操作来源无效。'});
 if(route==='/admin/logout'&&req.method==='POST'){const token=(req.headers.cookie||'').match(/(?:^|; )xtudy_admin=([^;]+)/)?.[1];sessions.delete(token);res.setHeader('Set-Cookie','xtudy_admin=; HttpOnly; SameSite=Lax; Path=/admin; Max-Age=0');return json(200,{saved:true})}
 if(route==='/admin/data'&&req.method==='GET'){
 if(config.value.cloudEnabled){if(!config.value.supabaseServiceKey)return json(400,{error:'请先在服务状态中配置 Supabase 管理连接。'});try{return json(200,{...await cloudOverview(),cloudConfigured:true,cloudEnabled:true})}catch(e){return json(502,{error:e.message})}}
 const users=db.prepare(`SELECT u.id,u.email,coalesce(a.membership,'free') membership,a.expires,coalesce(a.blocked,0) blocked,coalesce(a.daily_limit,200000) daily_limit,coalesce(sum(g.input),0) input,coalesce(sum(g.output),0) output,count(g.id) requests,max(g.created) last_used FROM users u LEFT JOIN user_access a ON a.user_id=u.id LEFT JOIN usage_operations g ON g.user_id=u.id GROUP BY u.id ORDER BY last_used DESC,u.email`).all();
 const month=new Date(Date.now()+8*3600000).toISOString().slice(0,7),start=Date.parse(month+'-01T00:00:00+08:00'),next=new Date(start+8*3600000);next.setUTCMonth(next.getUTCMonth()+1);const end=next.getTime()-8*3600000;
 const monthly=db.prepare("SELECT user_id,coalesce(sum(case when cost IS NOT NULL AND currency='CNY' then cost else 0 end),0) cost,sum(case when cost IS NULL OR currency!='CNY' then 1 else 0 end) pending FROM usage WHERE created>=? AND created<? GROUP BY user_id").all(start,end);for(const u of users){const value=monthly.find(r=>r.user_id===u.id);u.month=month;u.monthly_cost=value?.cost||0;u.monthly_pending=value?.pending||0}
 const usage=db.prepare('SELECT g.id,u.email,g.model,g.input,g.output,g.cache_hit,g.cost,g.currency,g.created,g.api_calls FROM usage_operations g JOIN users u ON u.id=g.user_id ORDER BY g.id DESC LIMIT 200').all();const costs=db.prepare('SELECT currency,sum(cost) total FROM usage_operations WHERE cost IS NOT NULL GROUP BY currency').all();const totals=db.prepare('SELECT count(*) requests,coalesce(sum(input+output),0) tokens,sum(case when cost IS NULL then 1 else 0 end) unpriced FROM usage_operations').get();const days=db.prepare("SELECT strftime('%Y-%m-%d',created/1000,'unixepoch','+8 hours') day,sum(input+output) tokens,count(*) requests FROM usage_operations GROUP BY day ORDER BY day DESC LIMIT 14").all().reverse();
 return json(200,{local:true,...config.publicState(),users,usage,costs,totals,days,audit:db.prepare('SELECT a.id,u.email,a.action,a.created FROM admin_audit a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 30').all()})}
 if(route==='/admin/cloud-user'&&req.method==='POST'){
  if(!config.value.cloudEnabled)return json(409,{error:'请先连接云端。'});
  const {id,action,dailyLimit}=await body(req);
  if(typeof id!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)||
   !['delete','restore','reset','limit'].includes(action)||
   (action==='limit'&&dailyLimit!==null&&(!Number.isSafeInteger(dailyLimit)||dailyLimit<0||dailyLimit>10000000))){
   return json(400,{error:'账号操作或每日额度上限无效。'});
  }
  try{
   await updateCloudAccount(config.value,{id,action,dailyLimit});
   return json(200,{saved:true});
  }catch(e){return json(502,{error:e.message})}
 }
 if(config.value.cloudEnabled&&['/admin/user','/admin/test-models'].includes(route))return json(409,{error:'当前已连接云端。请使用云端用户管理操作。'});
 if(route==='/admin/config'&&req.method==='POST'){try{const input=await body(req);if(input.cloudEnabled){const candidate={...config.value,...input,supabaseServiceKey:input.supabaseServiceKey?.trim()||config.value.supabaseServiceKey};if(candidate.supabaseUrl!=='https://dpubidpfvhronyxuzdlv.supabase.co'||!candidate.supabaseServiceKey)return json(400,{error:'请填写 Xtudy 项目地址及服务端管理密钥。'});await createCloudAdmin(candidate)()}return json(200,config.save(input))}catch(e){return json(400,{error:e.message})}}
 if(route==='/admin/test-models'&&req.method==='POST'){if(!config.value.apiKey)return json(400,{error:'请先保存 DeepSeek API Key。'});try{const response=await fetch('https://api.deepseek.com/models',{headers:{Authorization:'Bearer '+config.value.apiKey},signal:AbortSignal.timeout(20000),redirect:'error'});if(!response.ok)return json(400,{error:'DeepSeek 验证失败，请检查 Key、账户状态或网络。'});const value=await response.json();return json(200,{models:(value.data||[]).map(m=>m.id).filter(id=>typeof id==='string'),saved:true})}catch{return json(502,{error:'无法连接 DeepSeek，请稍后重试。'})}}
 if(route==='/admin/user'&&req.method==='POST'){const input=await body(req);if(!db.prepare('SELECT id FROM users WHERE id=?').get(input.id))return json(404,{error:'用户不存在。'});if(!['free','pro'].includes(input.membership)||typeof input.blocked!=='boolean'||!Number.isSafeInteger(input.dailyLimit)||input.dailyLimit<0||input.dailyLimit>10000000||!(input.expires===null||(Number.isSafeInteger(input.expires)&&input.expires>0)))return json(400,{error:'会员状态、日期或额度无效。'});
 db.exec('BEGIN IMMEDIATE');try{db.prepare('INSERT INTO user_access VALUES(?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET membership=excluded.membership,expires=excluded.expires,blocked=excluded.blocked,daily_limit=excluded.daily_limit,updated=excluded.updated').run(input.id,input.membership,input.expires,input.blocked?1:0,input.dailyLimit,Date.now());if(input.blocked)db.prepare('DELETE FROM sessions WHERE user_id=?').run(input.id);db.prepare('INSERT INTO admin_audit(user_id,action,created) VALUES(?,?,?)').run(input.id,JSON.stringify({membership:input.membership,expires:input.expires,blocked:input.blocked,dailyLimit:input.dailyLimit}),Date.now());db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}return json(200,{saved:true})}
 return json(404,{error:'管理接口不存在。'});
 }catch{return json(500,{error:'管理请求失败，请稍后重试。'})}
 };
}
