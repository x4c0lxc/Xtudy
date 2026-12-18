import test from 'node:test';import assert from 'node:assert/strict';import {createCloudAdmin} from './cloud-admin.mjs';
test('cloud admin groups operations and returns no auth credentials',async()=>{const fetcher=async(url,options)=>{assert.equal(options.headers.Authorization,'Bearer server-secret');if(url.includes('cloud_account_controls'))return Response.json({code:'PGRST205'},{status:404});return Response.json(url.includes('/auth/')?{users:[{id:'u',email:'one@example.com',encrypted_password:'never-display',identities:[{secret:'private'}]}]}:[{user_id:'u',task:'task',model:'deepseek-flash',input:30,output:10,cache_hit:5,cost:0.12,currency:'CNY',created:100,api_calls:3},{user_id:'u',task:'other',model:'deepseek-flash',input:2,output:3,cache_hit:0,cost:null,currency:null,created:200,api_calls:1}])};const result=await createCloudAdmin({supabaseUrl:'https://example.supabase.co',supabaseServiceKey:'server-secret'},fetcher)();assert.equal(result.users.length,1);assert.equal(result.totals.requests,2);assert.equal(result.totals.tokens,45);assert.equal(result.totals.unpriced,1);assert.equal(result.costs[0].total,0.12);assert.equal(result.readOnly,true);assert.ok(!JSON.stringify(result).includes('never-display'));assert.ok(!JSON.stringify(result).includes('server-secret'));assert.equal(result.usage[0].task,'other')});
test('cloud errors do not disclose upstream response or key',async()=>{await assert.rejects(createCloudAdmin({supabaseUrl:'https://example.supabase.co',supabaseServiceKey:'secret'},async()=>new Response('private',{status:403})),/403/) });
test('monthly per-user CNY cost uses current-month calls, paginates and flags pending',async()=>{const urls=[];const fetcher=async url=>{urls.push(url);if(url.includes('/auth/'))return Response.json({users:[{id:'u',email:'one@example.com'},{id:'v',email:'two@example.com'}]});if(url.includes('ai_operations')||url.includes('cloud_account_controls'))return Response.json([]);const offset=Number(new URL(url).searchParams.get('offset'));return Response.json(offset===0?Array.from({length:1000},()=>({user_id:'u',cost:0.001,currency:'CNY',status:'completed'})):[{user_id:'v',cost:2,currency:'CNY',status:'completed'},{user_id:'u',cost:null,currency:null,status:'pending'}])};const result=await createCloudAdmin({supabaseUrl:'https://example.supabase.co',supabaseServiceKey:'secret'},fetcher)();assert.ok(Math.abs(result.users[0].monthly_cost-1)<1e-10);assert.equal(result.users[0].monthly_pending,1);assert.equal(result.users[1].monthly_cost,2);const usageUrls=urls.filter(u=>u.includes('ai_usage'));assert.equal(usageUrls.length,2);for(const url of usageUrls){const bounds=new URL(url).searchParams.getAll('created');assert.equal(bounds.length,2);const start=Number(bounds[0].slice(4)),end=Number(bounds[1].slice(3));assert.equal(new Date(start+8*3600000).toISOString().slice(8,19),'01T00:00:00');assert.ok(end>start)}});

test('cloud controls expose only account status and send explicit changes with the server key', async () => {
  const {updateCloudAccount} = await import('./cloud-admin.mjs');
  const settings = {supabaseUrl:'https://example.supabase.co',supabaseServiceKey:'sb_secret_test'};
  const id='9f027a36-5bd6-4956-aae3-28ea035a65d2';
  const changes=[];
  const fetcher=async (url, options) => {
    assert.equal(options.headers.apikey,settings.supabaseServiceKey);
    assert.equal(options.headers.Authorization,undefined);
    if (url.endsWith('/rpc/manage_cloud_account')) {
      changes.push(JSON.parse(options.body));
      assert.equal(options.method,'POST');
      return new Response(null,{status:204});
    }
    if (url.includes('/auth/')) return Response.json({users:[{id,email:'test@example.com'}]});
    if (url.includes('cloud_account_controls')) {
      return Response.json([{user_id:id,deleted_at:'2026-11-16T08:00:00Z',daily_limit:0}]);
    }
    return Response.json([]);
  };
  const result=await createCloudAdmin(settings,fetcher)();
  assert.equal(result.readOnly,false);
  assert.equal(result.users[0].daily_limit,0);
  assert.ok(result.users[0].deleted_at);
  for (const action of ['delete','restore','reset','limit']) {
    await updateCloudAccount(settings,{id,action,dailyLimit:action==='limit'?0:null},fetcher);
  }
  assert.deepEqual(changes.map(change=>change.p_action),['delete','restore','reset','limit']);
  assert.equal(changes.at(-1).p_limit,0);
  assert.ok(!JSON.stringify(result).includes(settings.supabaseServiceKey));
});

test('reset clears only the target user’s quota counter and preserves monthly cost', async () => {
 const now=Date.now();
 const midnight=now-((now+8*3600000)%86400000);
 const completed={status:'completed',created:midnight,cost:0.5,currency:'CNY',input:7,output:3};
 const settings={supabaseUrl:'https://example.supabase.co',supabaseServiceKey:'secret'};
 const changes=new Map();
 const {updateCloudAccount}=await import('./cloud-admin.mjs');
 const fetcher=async (url,options)=>{
  if(options.method==='POST'){
   const {p_user,p_action,p_limit}=JSON.parse(options.body);
   const control=changes.get(p_user)||{user_id:p_user,daily_limit:200};
   if(p_action==='reset') control.quota_reset_at=midnight;
   if(p_action==='limit') control.daily_limit=p_limit;
   changes.set(p_user,control);
   return new Response(null,{status:204});
  }
  if(url.includes('/auth/')) return Response.json({users:[{id:'u'},{id:'v'}]});
  if(url.includes('cloud_account_controls')) return Response.json([...changes.values()]);
  if(url.includes('ai_usage')) return Response.json([
   {...completed,user_id:'u'},{...completed,user_id:'v'},
   {...completed,user_id:'u',status:'pending'}
  ]);
  return Response.json([]);
 };
 const overview=createCloudAdmin(settings,fetcher);
 assert.equal((await overview()).users[0].daily_used,10);
 await updateCloudAccount(settings,{id:'u',action:'reset'},fetcher);
 const [user,other]=(await overview()).users;
 assert.deepEqual([user.daily_used,user.daily_limit,user.monthly_cost,user.monthly_pending],[0,200,0.5,1]);
 assert.equal(other.daily_used,10);
 await updateCloudAccount(settings,{id:'u',action:'limit',dailyLimit:0},fetcher);
 assert.equal((await overview()).users[0].daily_limit,0);
});
