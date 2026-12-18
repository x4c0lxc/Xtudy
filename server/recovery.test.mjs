import{test}from'node:test';
import assert from'node:assert/strict';
import{recoverPassword}from'./supabase/functions/xtudy-recovery/recovery.mjs';

test('password reset requires a recovery OTP and revokes existing sessions',async()=>{
 const calls=[],email='demo@example.test';
 const client={auth:{
  resetPasswordForEmail:async address=>{calls.push(address);return {error:null}},
  verifyOtp:async request=>{calls.push(request.type);return request.token==='123456'?{data:{user:{id:'user',email}}}:{error:Error('expired')}},
  updateUser:async()=>{calls.push('password');return {}},
  signOut:async({scope})=>{calls.push(scope)}
 }};
 const revoke=async id=>{calls.push(id)};
 const attempt=body=>recoverPassword({route:'recover-password',body:{email,password:'NewPassword2026!',...body},client,revoke});
 assert.equal((await recoverPassword({route:'recovery-code',body:{email},client,revoke}))[0],200);
 assert.equal((await attempt({code:'000000'}))[0],400);
 assert.deepEqual(calls,[email,'recovery']);
 assert.equal((await attempt({code:'123456'}))[0],200);
 assert.deepEqual(calls,[email,'recovery','recovery','user','password','global']);
});

test('rejects a foreign recovery link and only resets the verified email identity',async()=>{
 const endpoint='https://example.supabase.co',hash='a'.repeat(48);
 const request={route:'recover-password',body:{email:'tester@example.test',password:'LongPassword123!',code:'https://untrusted.example/auth/v1/verify?type=recovery&token='+hash},endpoint};
 let verifications=0;
 const client={auth:{verifyOtp:async value=>{verifications++;assert.deepEqual(value,{type:'recovery',token_hash:hash});return {data:{user:{id:'someone-else',email:'another@example.test'}}}}}};
 assert.equal((await recoverPassword({...request,client}))[0],400);
 assert.equal(verifications,0);
 request.body.code=endpoint+'/auth/v1/verify?type=recovery&token='+hash;
 assert.equal((await recoverPassword({...request,client}))[0],400);
 assert.equal(verifications,1);
});
