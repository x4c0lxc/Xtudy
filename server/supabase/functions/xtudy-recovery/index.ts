import {createClient} from 'npm:@supabase/supabase-js@2';
import {recoverPassword} from './recovery.mjs';

const endpoint=Deno.env.get('SUPABASE_URL')||'';
const publicKey=Deno.env.get('SUPABASE_ANON_KEY')||'';
const admin=createClient(endpoint,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'',{auth:{persistSession:false,autoRefreshToken:false}});
const reply=(status:number,value:unknown)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
Deno.serve(async request=>{
 const route=new URL(request.url).pathname.split('/').filter(Boolean).at(-1);
 if(route==='health'&&request.method==='GET')return reply(200,{service:'Xtudy Preview recovery'});
 if(request.method!=='POST'||(route!=='recovery-code'&&route!=='recover-password'))return reply(404,{error:{message:'请求不存在。'}});
 try{
  const raw=await request.text();
  if(raw.length>4096)return reply(413,{error:{message:'请求过大。'}});
  let body;
  try{body=JSON.parse(raw)}catch{return reply(400,{error:{message:'请求格式无效。'}})}
  const client=createClient(endpoint,publicKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const [status,value]=await recoverPassword({route,body,client,endpoint,revoke:async(id:string)=>{
   const {error}=await admin.from('verified_sessions').delete().eq('user_id',id);
   if(error)throw error;
  }});
  return reply(Number(status),value);
 }catch{return reply(503,{error:{message:'找回密码服务暂时不可用，请稍后重试。'}})}
});
