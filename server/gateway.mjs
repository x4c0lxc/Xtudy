import{createUsageOperations}from'./usage-operations.mjs';
import{createAccountProfiles}from'./account-profile.mjs';
import{createEmailCodes}from'./email-codes.mjs';
import{createServiceConfig,sendVerificationMail}from'./service-config.mjs';
import{createAdmin}from'./admin.mjs';
import{fileURLToPath}from'node:url';
import http from 'node:http';import{DatabaseSync}from'node:sqlite';import{randomBytes,randomUUID,scryptSync,timingSafeEqual,createHash}from'node:crypto';import{mkdirSync,chmodSync}from'node:fs';
export function createGateway({directory,apiKey,model,rates,fetcher=fetch,sendEmail,resendKey,mailFrom}={}){
 mkdirSync(directory,{recursive:true,mode:0o700});const db=new DatabaseSync(directory+'/accounts.sqlite');chmodSync(directory+'/accounts.sqlite',0o600);db.exec(`PRAGMA journal_mode=WAL;CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE,password TEXT,salt TEXT);CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,user_id TEXT,expires INTEGER);CREATE TABLE IF NOT EXISTS usage(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id TEXT,task TEXT,model TEXT,input INTEGER,output INTEGER,cache_hit INTEGER,cost REAL,currency TEXT,created INTEGER);`);
 if(!db.prepare('PRAGMA table_info(sessions)').all().some(c=>c.name==='verified'))db.exec('ALTER TABLE sessions ADD COLUMN verified INTEGER NOT NULL DEFAULT 0');
 const config=createServiceConfig(directory,{apiKey,model,rates,resendKey,mailFrom});const settings=config.value;const codes=createEmailCodes({send:sendEmail||(data=>sendVerificationMail(settings,data))});
 createUsageOperations(db);const profiles=createAccountProfiles(db);
 const admin=createAdmin({db,directory,config});
 const active=new Set(),attempts=new Map();const hash=s=>createHash('sha256').update(s).digest('hex');
 const server=http.createServer(async(req,res)=>{function reply(status,data){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))}try{
 const url=new URL(req.url,'http://localhost');if(url.pathname.startsWith('/admin')){await admin(req,res,url);return}let user;const token=(req.headers.authorization||'').replace(/^Bearer /,'');if(token)user=db.prepare('SELECT users.id,users.email FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.hash=? AND expires>? AND sessions.verified=1').get(hash(token),Date.now());
 if(user)Object.assign(user,profiles.get(user.id));
 if(user&&db.prepare('SELECT blocked FROM user_access WHERE user_id=?').get(user.id)?.blocked)return reply(403,{error:{message:'此账号已暂停使用，请联系管理员。'}});
 if(url.pathname==='/usage'&&req.method==='GET'){if(!user)return reply(401,{error:{message:'请先登录 Xtudy。'}});const rows=url.searchParams.has('task')?db.prepare('SELECT * FROM usage_operations WHERE user_id=? AND task=? ORDER BY id DESC').all(user.id,url.searchParams.get('task')):db.prepare('SELECT * FROM usage_operations WHERE user_id=? ORDER BY id DESC LIMIT 100').all(user.id);return reply(200,{records:rows.map(({user_id,...r})=>r)})}
 if(url.pathname==='/session'&&req.method==='GET')return reply(200,{user:user||null,local:true,...config.publicState()});
 if(req.method!=='POST')return reply(404,{error:{message:'请求不存在。'}});
 let text='';for await(const chunk of req){text+=chunk;if(Buffer.byteLength(text)>2e6)return reply(413,{error:{message:'请求过大。'}})}let body;try{body=JSON.parse(text)}catch{return reply(400,{error:{message:'请求格式无效。'}})}
 if(['/register','/login','/send-code'].includes(url.pathname)){
 const ip=req.socket.remoteAddress;const now=Date.now(),a=attempts.get(ip)||{n:0,until:now+60000};if(now>a.until){a.n=0;a.until=now+60000}attempts.set(ip,a);if(++a.n>20)return reply(429,{error:{message:'操作过于频繁，请稍后再试。'}});
 const email=String(body.email||'').trim().toLowerCase(),password=String(body.password||'');if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||password.length<8||password.length>128)return reply(400,{error:{message:'请填写有效邮箱及8–128位密码。'}});
 const purpose=url.pathname==='/send-code'?body.purpose:url.pathname.slice(1);if(!['register','login'].includes(purpose))return reply(400,{error:{message:'验证用途无效。'}});
 let row=db.prepare('SELECT * FROM users WHERE email=?').get(email);
 if(purpose==='register'&&row)return reply(409,{error:{message:'该邮箱无法注册，请尝试登录。'}});
 if(purpose==='login'){const salt=row?.salt||'0'.repeat(32),candidate=scryptSync(password,salt,64);if(!row||!timingSafeEqual(candidate,Buffer.from(row.password,'hex')))return reply(401,{error:{message:'邮箱或密码不正确。'}});if(db.prepare('SELECT blocked FROM user_access WHERE user_id=?').get(row.id)?.blocked)return reply(403,{error:{message:'此账号已暂停使用，请联系管理员。'}})}
 if(url.pathname==='/send-code'){try{return reply(200,await codes.issue({email,password,purpose}))}catch(e){return reply(400,{error:{message:e.message}})}}
 if(!/^\d{6}$/.test(String(body.code||'')))return reply(400,{error:{message:'请填写6位邮箱验证码。'}});
 try{codes.consume({email,password,purpose,code:body.code})}catch(e){return reply(400,{error:{message:e.message}})}
 if(purpose==='register'){const salt=randomBytes(16).toString('hex');row={id:randomUUID(),email,salt,password:scryptSync(password,salt,64).toString('hex')};db.prepare('INSERT INTO users VALUES(?,?,?,?)').run(row.id,email,row.password,salt)}
 if(db.prepare('SELECT blocked FROM user_access WHERE user_id=?').get(row.id)?.blocked)return reply(403,{error:{message:'此账号已暂停使用，请联系管理员。'}});
 const accessToken=randomBytes(32).toString('hex');db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());db.prepare('INSERT INTO sessions(hash,user_id,expires,verified) VALUES(?,?,?,1)').run(hash(accessToken),row.id,Date.now()+86400000);return reply(200,{token:accessToken,user:{id:row.id,email,...profiles.get(row.id)},model:settings.model});
 }
 if(!user)return reply(401,{error:{message:'请先登录 Xtudy。'}});
 if(url.pathname==='/profile'){try{return reply(200,{user:{...user,...profiles.save(user.id,body)}})}catch(e){return reply(400,{error:{message:e.message}})}}
 if(url.pathname==='/logout'){db.prepare('DELETE FROM sessions WHERE hash=?').run(hash(token));return reply(200,{saved:true})}
 if(url.pathname!=='/chat/completions')return reply(404,{error:{message:'请求不存在。'}});
 if(!settings.apiKey)return reply(503,{error:{message:'DeepSeek 尚未配置，请联系管理员。'}});
 const limit=db.prepare('SELECT daily_limit FROM user_access WHERE user_id=?').get(user.id)?.daily_limit??200000;const dayStart=Date.now()-((Date.now()+8*3600000)%86400000);const spent=db.prepare('SELECT coalesce(sum(input+output),0) used FROM usage WHERE user_id=? AND created>=?').get(user.id,dayStart).used;if(spent+Buffer.byteLength(JSON.stringify(body.messages||[]))+16384>limit)return reply(429,{error:{message:'本日 AI 额度不足，请联系管理员或明天再试。'}});
 if(active.has(user.id))return reply(429,{error:{message:'请等待上一条 AI 请求完成。'}});active.add(user.id);
 try{const response=await fetcher('https://api.deepseek.com/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+settings.apiKey},body:JSON.stringify({model:settings.model,messages:body.messages,stream:false,max_tokens:16384,thinking:{type:'disabled'}}),signal:AbortSignal.timeout(600000)});const value=await response.json();if(!response.ok)return reply(response.status,{error:{message:'上游 AI 请求失败，请稍后重试。'}});
 const u=value.usage;if(!u||!Number.isSafeInteger(u.prompt_tokens)||!Number.isSafeInteger(u.completion_tokens))return reply(502,{error:{message:'服务商未返回用量，无法确认计费。'}});
 const hit=Math.min(u.prompt_tokens,Math.max(0,u.prompt_cache_hit_tokens||0)),cost=settings.rates?((u.prompt_tokens-hit)*settings.rates.input+hit*settings.rates.cacheHit+u.completion_tokens*settings.rates.output)/1e6:null;
 db.prepare('INSERT INTO usage(user_id,task,model,input,output,cache_hit,cost,currency,created) VALUES(?,?,?,?,?,?,?,?,?)').run(user.id,url.searchParams.get('task')||'',settings.model,u.prompt_tokens,u.completion_tokens,hit,cost,settings.rates?.currency||null,Date.now());return reply(200,value);
 }finally{active.delete(user.id)}
 }catch{reply(500,{error:{message:'服务暂时不可用。'}})}});return{server,close:()=>db.close()};
}
if(import.meta.url===new URL(process.argv[1],'file:').href){const rate=process.env.XTUDY_RATES_JSON?JSON.parse(process.env.XTUDY_RATES_JSON):null;const gateway=createGateway({directory:process.env.XTUDY_DATA||fileURLToPath(new URL('../output/local-service/',import.meta.url)),apiKey:process.env.DEEPSEEK_API_KEY,model:process.env.DEEPSEEK_MODEL,rates:rate||undefined,resendKey:process.env.RESEND_API_KEY,mailFrom:process.env.XTUDY_MAIL_FROM});gateway.server.listen(18790,'127.0.0.1',()=>console.log('Xtudy LOCAL TEST gateway: http://127.0.0.1:18790'));}
