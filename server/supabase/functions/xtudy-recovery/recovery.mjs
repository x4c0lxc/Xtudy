export async function recoverPassword({route,body,client,revoke,endpoint}) {
 const email=typeof body?.email==='string'?body.email.trim().toLowerCase():'';
 if(email.length>254||!/^\S+@[^\s@]+\.\S+$/u.test(email))return [400,{error:{message:'请填写有效邮箱。'}}];
 if(route==='recovery-code'){
  // Auth applies its per-email send interval. Keep the same response for
  // existing and unknown addresses.
  const {error}=await client.auth.resetPasswordForEmail(email);
  if(error?.status>=500)return [503,{error:{message:'邮箱服务暂时不可用，请稍后再试。'}}];
  return [200,{sent:true,retryAfter:60}];
 }
 const {code,password}=body;
 if(typeof code!=='string'||typeof password!=='string'||password.length<8||password.length>128){
  return [400,{error:{message:'请填写邮箱验证码或找回链接，以及 8–128 位新密码。'}}];
 }
 const credential=code.trim();
 let request;
 if(/^\d{6}$/.test(credential))request={email,token:credential,type:'recovery'};
 else if(endpoint){
  try{
   const link=new URL(credential),hash=link.searchParams.get('token');
   if(link.origin===new URL(endpoint).origin&&link.pathname==='/auth/v1/verify'&&
    !link.username&&!link.password&&link.searchParams.get('type')==='recovery'&&/^[a-z0-9]{32,128}$/i.test(hash||'')){
    request={token_hash:hash,type:'recovery'};
   }
  }catch{}
 }
 if(!request)return [400,{error:{message:'请输入邮件内的验证码，或复制完整找回密码链接。'}}];
 const {data,error}=await client.auth.verifyOtp(request);
 if(error||!data?.user||data.user.email?.toLowerCase()!==email){
  return [400,{error:{message:'找回密码验证码无效或已过期。'}}];
 }
 await revoke(data.user.id);
 const updated=await client.auth.updateUser({password});
 if(updated.error)return [400,{error:{message:'新密码不符合账号要求，请重新获取验证码后重试。'}}];
 await client.auth.signOut({scope:'global'});
 return [200,{saved:true}];
}
