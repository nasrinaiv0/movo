'use strict';
jest.mock('@supabase/supabase-js',()=>({createClient:jest.fn()}));
const {createClient}=require('@supabase/supabase-js');
const handler=require('../../api/owner');
const OWNER='11111111-1111-4111-8111-111111111111';
const OTHER='22222222-2222-4222-8222-222222222222';
const res=()=>({setHeader:jest.fn(),status:jest.fn().mockReturnThis(),json:jest.fn().mockReturnThis()});
const ownerAuth=(aal='aal2',uid=OWNER)=>({
  rpc:()=>({setHeader:async()=>({data:{owner:uid,session:'a'.repeat(64)}})}),
  auth:{getUser:jest.fn().mockResolvedValue({data:{user:{id:uid}},error:null}),
    getClaims:jest.fn().mockResolvedValue({data:{claims:{sub:uid,aal}},error:null})}
});
const admin=()=>({
  rpc:jest.fn().mockResolvedValue({data:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',error:null}),
  auth:{admin:{getUserById:jest.fn().mockResolvedValue({data:{user:{id:OTHER,email_confirmed_at:'2026-01-01'}},error:null})}},
  from:jest.fn(()=>({select:jest.fn().mockReturnThis(),eq:jest.fn().mockReturnThis(),order:jest.fn().mockReturnThis(),
    limit:jest.fn().mockResolvedValue({data:[],error:null}),in:jest.fn().mockResolvedValue({data:[],error:null})}))
});
beforeEach(()=>{
  jest.clearAllMocks();
  process.env.SUPABASE_URL='https://example.supabase.co';
  process.env.SUPABASE_ANON_KEY='public-test-key';
  process.env.SUPABASE_SERVICE_ROLE_KEY='private-test-key';
  process.env.MOVO_OWNER_USER_IDS=OWNER;
});
afterAll(()=>{['SUPABASE_URL','SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY','MOVO_OWNER_USER_IDS'].forEach(k=>delete process.env[k]);});
test('owner API is disabled without an explicit configured UID allowlist',async()=>{
  delete process.env.MOVO_OWNER_USER_IDS;
  const response=res();await handler({method:'GET',headers:{authorization:'Bearer test'},query:{view:'overview'}},response);
  expect(response.status).toHaveBeenCalledWith(503);
  expect(createClient).not.toHaveBeenCalled();
});
test('rejects unauthenticated access before creating privileged clients',async()=>{
  const response=res();await handler({method:'GET',headers:{},query:{view:'overview'}},response);
  expect(response.status).toHaveBeenCalledWith(401);
});
test('rejects regular authenticated users even if they have a paid subscription',async()=>{
  createClient.mockReturnValueOnce(ownerAuth('aal2',OTHER)).mockReturnValueOnce(admin());
  const response=res();await handler({method:'GET',headers:{authorization:'Bearer test'},query:{view:'overview'}},response);
  expect(response.status).toHaveBeenCalledWith(403);expect(response.json).toHaveBeenCalledWith({error:'not_owner'});
});
test('rejects allowlisted owner without MFA',async()=>{
  createClient.mockReturnValueOnce(ownerAuth('aal1')).mockReturnValueOnce(admin());
  const response=res();await handler({method:'GET',headers:{authorization:'Bearer test'},query:{view:'web_release'}},response);
  expect(response.status).toHaveBeenCalledWith(403);expect(response.json).toHaveBeenCalledWith({error:'mfa_required'});
});
test('web release uses only exact-main provider records and ignores an HTML manifest fallback', async () => {
  const sha = 'a'.repeat(40);
  const previewUrl = 'https://movo-example-nasrinai-inc.vercel.app';
  const vercel = { login: 'vercel[bot]' };
  const originalFetch = globalThis.fetch;
  const originalTimeout = AbortSignal.timeout;
  const fetcher = jest.fn(async (url, options) => {
    const { host, pathname, searchParams } = new URL(url);
    const json = body => ({ ok: true, headers: { get: () => 'application/json' }, json: async () => body });
    if (host === 'movo.nasrinai.com') {
      const mime = options.method === 'HEAD' && pathname.endsWith('-tall.webp') ? 'image/webp' : 'text/html';
      return { ok: true, headers: { get: () => mime } };
    }
    expect(host).toBe('api.github.com');
    if (pathname.endsWith('/branches/main')) return json({ commit: { sha } });
    if (pathname.endsWith('/deployments')) {
      expect(searchParams.get('sha')).toBe(sha);
      return json([
        { id: 1, sha, environment: 'Production – movo', creator: vercel },
        { id: 2, sha: 'b'.repeat(40), environment: 'Preview – movo', creator: vercel },
        { id: 3, sha, environment: 'Preview – movo', creator: vercel },
      ]);
    }
    if (pathname.endsWith('/deployments/3/statuses')) return json([
      { state: 'success', creator: { login: 'contributor' }, environment_url: 'https://example.test' },
      { state: 'success', creator: vercel, environment_url: previewUrl },
    ]);
    expect(pathname).toMatch(/verify-vercel-preview\.yml\/runs$/);
    return json({ workflow_runs: [{ id: 9, head_sha: sha, head_branch: 'main', event: 'workflow_dispatch', status: 'completed', conclusion: 'success' }] });
  });
  globalThis.fetch = fetcher;
  AbortSignal.timeout = () => new AbortController().signal;
  try {
    createClient.mockReturnValueOnce(ownerAuth()).mockReturnValueOnce(admin());
    const response = res();
    await handler({ method: 'GET', headers: { authorization: 'Bearer owner-session' }, query: { view: 'web_release' } }, response);
    expect(response.status).toHaveBeenCalledWith(200);
    expect(response.json).toHaveBeenCalledWith({ liveSha: null, liveArtwork: 'missing', sha, preview: { status: 'reported_ready', url: previewUrl }, verification: { status: 'passed', runId: 9 } });
    for (const [, options] of fetcher.mock.calls) {
      expect(options.redirect).toBe('error');
      expect(options.headers).toEqual(options.method === 'HEAD' ? undefined : { Accept: 'application/json' });
    }
  } finally {
    globalThis.fetch = originalFetch;
    AbortSignal.timeout = originalTimeout;
  }
});
test('rejects a forged claim subject',async()=>{
  const auth=ownerAuth();auth.auth.getClaims.mockResolvedValue({data:{claims:{sub:OTHER,aal:'aal2'}}});
  createClient.mockReturnValueOnce(auth).mockReturnValueOnce(admin());
  const response=res();await handler({method:'GET',headers:{authorization:'Bearer test'},query:{view:'overview'}},response);
  expect(response.status).toHaveBeenCalledWith(401);
});
test('rejects unrecognized paid tier and invalid grant expiry',async()=>{
  createClient.mockReturnValueOnce(ownerAuth()).mockReturnValueOnce(admin());
  const response=res();await handler({method:'POST',headers:{authorization:'Bearer test'},
    body:{action:'grant',userId:OTHER,tier:'ultra',days:400,reason:'Support complimentary grant'}},response);
  expect(response.status).toHaveBeenCalledWith(400);
});
test('authorized verified owner can request server-logged time-bounded Pro+ grant',async()=>{
  const a=admin();createClient.mockReturnValueOnce(ownerAuth()).mockReturnValueOnce(a);
  const response=res();await handler({method:'POST',headers:{authorization:'Bearer test'},
    body:{action:'grant',userId:OTHER,tier:'pro_plus',days:30,reason:'Owner complimentary grant'}},response);
  expect(a.rpc).toHaveBeenCalledWith('movo_owner_plan_grant',
    {p_actor:OWNER,p_user:OTHER,p_tier:'pro_plus',p_days:30,p_reason:'Owner complimentary grant'});
  expect(response.status).toHaveBeenCalledWith(200);
});


test('owner can add an operational follow-up after MFA and allowlist verification',async()=>{
  const a=admin();createClient.mockReturnValueOnce(ownerAuth()).mockReturnValueOnce(a);
  const response=res();await handler({method:'POST',headers:{authorization:'Bearer test'},
    body:{action:'work_create',area:'sync',title:'Review incomplete reconciliation',notes:'Regression report',priority:'critical'}},response);
  expect(a.rpc).toHaveBeenCalledWith('movo_owner_work_create',{
    p_actor:OWNER,p_area:'sync',p_title:'Review incomplete reconciliation',p_notes:'Regression report',p_priority:'critical'
  });
  expect(response.status).toHaveBeenCalledWith(200);
});
test('owner rejects unsupported task areas before calling database',async()=>{
  const a=admin();createClient.mockReturnValueOnce(ownerAuth()).mockReturnValueOnce(a);
  const response=res();await handler({method:'POST',headers:{authorization:'Bearer test'},
    body:{action:'work_create',area:'private_transactions',title:'Read customer finances',notes:'bad',priority:'high'}},response);
  expect(response.status).toHaveBeenCalledWith(400);
  expect(a.rpc).not.toHaveBeenCalled();
});
test('owner operational reads scope to requested queue',async()=>{
  const a=admin();createClient.mockReturnValueOnce(ownerAuth()).mockReturnValueOnce(a);
  const response=res();await handler({method:'GET',headers:{authorization:'Bearer test'},query:{view:'support'}},response);
  expect(a.from).toHaveBeenCalledWith('movo_owner_work_items');
  expect(response.status).toHaveBeenCalledWith(200);
});
test('stale owner edit returns conflict instead of overwriting an updated item',async()=>{
  const a=admin();a.rpc.mockResolvedValue({data:false,error:null});
  createClient.mockReturnValueOnce(ownerAuth()).mockReturnValueOnce(a);
  const response=res();await handler({method:'POST',headers:{authorization:'Bearer test'},
    body:{action:'work_update',id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      expectedUpdatedAt:'2026-11-09T00:00:00.000Z',status:'blocked',priority:'high',notes:'Conflict'}},response);
  expect(response.status).toHaveBeenCalledWith(409);
  expect(response.json).toHaveBeenCalledWith({error:'work_item_changed_reload'});
});

test('overview returns verified aggregate KPIs from the owner-only database function',async()=>{
  const a=admin();
  const kpis={users:{total:3},plans:{free:1,pro:1,proPlus:1},activity:{activeUsers30d:2},daily:[]};
  a.rpc.mockImplementation(async name=>name==='movo_owner_kpis'?{data:kpis,error:null}:{data:[],error:null});
  a.from.mockImplementation(()=>{const q={select:jest.fn(()=>q),eq:jest.fn(()=>q),then:r=>r({count:5,error:null})};return q;});
  createClient.mockReturnValueOnce(ownerAuth()).mockReturnValueOnce(a);
  const response=res();await handler({method:'GET',headers:{authorization:'Bearer test'},query:{view:'overview'}},response);
  expect(a.rpc).toHaveBeenCalledWith('movo_owner_kpis');
  expect(response.status).toHaveBeenCalledWith(200);
  expect(response.json.mock.calls[0][0].kpis).toEqual({status:'verified',data:kpis});
});
test('a missing KPI function is reported as unavailable, never as zeros',async()=>{
  const a=admin();
  a.rpc.mockImplementation(async name=>name==='movo_owner_kpis'?{data:null,error:{code:'42883'}}:{data:[],error:null});
  a.from.mockImplementation(()=>{const q={select:jest.fn(()=>q),eq:jest.fn(()=>q),then:r=>r({count:null,error:{code:'x'}})};return q;});
  createClient.mockReturnValueOnce(ownerAuth()).mockReturnValueOnce(a);
  const response=res();await handler({method:'GET',headers:{authorization:'Bearer test'},query:{view:'analytics'}},response);
  expect(response.json.mock.calls[0][0].kpis).toEqual({status:'unavailable'});
});
test('user directory shows each account effective plan, including trials',async()=>{
  const a=admin();
  a.auth.admin.listUsers=jest.fn().mockResolvedValue({data:{users:[{id:OTHER,email:'person@example.test',email_confirmed_at:'2026-01-01',created_at:'2026-01-01',last_sign_in_at:'2026-11-08'}],total:1},error:null});
  a.rpc.mockImplementation(async name=>name==='movo_owner_user_plans'?{data:[{userId:OTHER,tier:'pro',source:'trial',expiresAt:'2026-12-01T00:00:00Z'}],error:null}:{data:null,error:null});
  createClient.mockReturnValueOnce(ownerAuth()).mockReturnValueOnce(a);
  const response=res();await handler({method:'GET',headers:{authorization:'Bearer test'},query:{view:'users'}},response);
  expect(a.rpc).toHaveBeenCalledWith('movo_owner_user_plans',{p_users:[OTHER]});
  const body=response.json.mock.calls[0][0];
  expect(body.plans).toBe('verified');
  expect(body.users[0]).toEqual(expect.objectContaining({plan:'pro',planSource:'trial',lastSignIn:'2026-11-08'}));
});
test('billing view reports store checkout readiness by setting NAME only, never values', async()=>{
  // Independent of the machine running the tests: Vercel's build has the real store settings, so every store
  // billing setting is cleared first and the whole environment is restored afterwards.
  const saved={...process.env};
  Object.keys(process.env).filter(k=>/^(MOVO_STORE_|MOVO_IAP_|APPLE_|GOOGLE_PLAY_|CRON_SECRET$)/.test(k)).forEach(k=>delete process.env[k]);
  Object.assign(process.env,{MOVO_STORE_BILLING_ENABLED:'true',APPLE_IAP_SIGNING_KEY:'SECRET-SIGNING-VALUE',APPLE_IAP_KEY_ID:'SECRET-KEY-ID',
    APPLE_IAP_ISSUER_ID:'SECRET-ISSUER',APPLE_APP_ID:'INVALID-PRIVATE-APPLE-ID-FIXTURE',MOVO_IAP_TOKEN_ENCRYPTION_KEY:'a'.repeat(64),CRON_SECRET:'c'.repeat(40)});
  try{
    createClient.mockReturnValueOnce(ownerAuth()).mockReturnValueOnce(admin());
    const response=res();await handler({method:'GET',headers:{authorization:'Bearer test'},query:{view:'billing'}},response);
    expect(response.status).toHaveBeenCalledWith(200);
    const body=response.json.mock.calls[0][0];
    expect(body.storeReadiness.apple).toEqual({enabled:false,switchedOn:true,settingsToFix:['APPLE_IAP_SIGNING_KEY','APPLE_APP_ID']});
    expect(body.storeReadiness.google.enabled).toBe(false);
    expect(body.storeReadiness.google.settingsToFix).toEqual(expect.arrayContaining(['GOOGLE_PLAY_SERVICE_ACCOUNT_JSON']));
    expect(body.storeCatalog[0].appleProductId).toBe('com.nasrinai.movo.pro.monthly.v2');
    expect(body.storeCatalog.map(item=>item.productId)).toEqual(['com.nasrinai.movo.pro.monthly','com.nasrinai.movo.pro.annual','com.nasrinai.movo.proplus.monthly','com.nasrinai.movo.proplus.annual']);
    const text=JSON.stringify(body);
    ['SECRET-SIGNING-VALUE','SECRET-KEY-ID','SECRET-ISSUER','INVALID-PRIVATE-APPLE-ID-FIXTURE','private-test-key','a'.repeat(64)].forEach(v=>expect(text).not.toContain(v));
    // Other views never include it.
    createClient.mockReturnValueOnce(ownerAuth()).mockReturnValueOnce(admin());
    const other=res();await handler({method:'GET',headers:{authorization:'Bearer test'},query:{view:'overview'}},other);
    expect(other.json.mock.calls[0][0].storeReadiness).toBeUndefined();
    expect(other.json.mock.calls[0][0].storeCatalog).toBeUndefined();
  } finally {
    Object.keys(process.env).forEach(k=>{ if(!(k in saved)) delete process.env[k]; }); Object.assign(process.env,saved);
  }
});

const post=async(a,body)=>{createClient.mockReturnValueOnce(ownerAuth()).mockReturnValueOnce(a);
  const response=res();await handler({method:'POST',headers:{authorization:'Bearer test'},body},response);return response;};
const holiday={mode:'theme',theme:'christmas',startsOn:'2026-12-01',endsOn:'2026-12-26',holidays:['christmas'],christmasBonnets:true};
test('owner settings are validated, sanitized and saved through the audited function with the server actor',async()=>{
  const a=admin();a.rpc.mockResolvedValue({data:'2026-12-04T03:00:00.000Z',error:null});
  const response=await post(a,{action:'config_set',key:'seasonal_theme',value:{...holiday,actor:OTHER,extra:'x'},expectedUpdatedAt:null});
  expect(response.status).toHaveBeenCalledWith(200);
  expect(a.rpc).toHaveBeenCalledWith('movo_owner_config_set',{p_actor:OWNER,p_key:'seasonal_theme',p_value:holiday,p_expected:null});
  for(const body of [{action:'config_set',key:'service_keys',value:{}},{action:'config_set',key:'seasonal_theme',value:{...holiday,theme:'easter'}},{action:'config_set',key:'seasonal_theme',value:{...holiday,christmasBonnets:'true'}},
    {action:'config_set',key:'review_prompt',value:{enabled:true,minDays:7,minActiveDays:5,minRecords:10,gapDays:120,maxPerYear:9}},
    {action:'config_set',key:'seasonal_theme',value:holiday,expectedUpdatedAt:'yesterday'}]){
    const b=admin();const r=await post(b,body);
    expect(r.status).toHaveBeenCalledWith(400);expect(b.rpc).not.toHaveBeenCalled();
  }
});
test('only fixed costume identifiers reach the authenticated owner setting RPC',async()=>{
  const a=admin(), value={...holiday,mascotCostumes:['christmas','eid']};
  const result=await post(a,{action:'config_set',key:'seasonal_theme',value:{...value,actor:OTHER},expectedUpdatedAt:null});
  expect(result.status).toHaveBeenCalledWith(200);
  expect(a.rpc).toHaveBeenCalledWith('movo_owner_config_set',{p_actor:OWNER,p_key:'seasonal_theme',p_value:value,p_expected:null});
  for(const list of [['unknown'],['christmas','christmas'],[1],['https://example.org/test.svg']]){
    const b=admin();
    const response=await post(b,{action:'config_set',key:'seasonal_theme',value:{...holiday,mascotCostumes:list},expectedUpdatedAt:null});
    expect(response.status).toHaveBeenCalledWith(400);
    expect(b.rpc).not.toHaveBeenCalled();
  }
});
test('a setting changed by another owner is not overwritten',async()=>{
  const a=admin();a.rpc.mockResolvedValue({data:null,error:null});
  const response=await post(a,{action:'config_set',key:'seasonal_theme',value:holiday,expectedUpdatedAt:'2026-12-04T01:00:00Z'});
  expect(response.status).toHaveBeenCalledWith(409);expect(response.json).toHaveBeenCalledWith({error:'setting_changed_reload'});
});
test('store figures need a store, a real date and at least one valid figure',async()=>{
  const a=admin();
  const ok=await post(a,{action:'store_metric_save',platform:'google',day:'2026-12-03',downloads:15000,rating:4.756,ratingsCount:null,reviewsCount:88,note:'  Play  Console '});
  expect(ok.status).toHaveBeenCalledWith(200);
  expect(a.rpc).toHaveBeenCalledWith('movo_owner_store_metric_save',{p_actor:OWNER,p_platform:'google',p_day:'2026-12-03',p_downloads:15000,p_rating:4.76,p_ratings:null,p_reviews:88,p_note:'Play Console'});
  for(const body of [{platform:'amazon',day:'2026-12-03',downloads:1},{platform:'apple',day:'2099-01-01',downloads:1},{platform:'apple',day:'2026-12-03'},
    {platform:'apple',day:'2026-12-03',downloads:-4},{platform:'apple',day:'2026-12-03',rating:5.5},{platform:'apple',day:'2026-12-03',downloads:1.5}]){
    const b=admin();const r=await post(b,{action:'store_metric_save',...body});
    expect(r.status).toHaveBeenCalledWith(400);expect(b.rpc).not.toHaveBeenCalled();
  }
  const d=admin();d.rpc.mockResolvedValue({data:true,error:null});
  const del=await post(d,{action:'store_metric_delete',id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'});
  expect(del.status).toHaveBeenCalledWith(200);expect(d.rpc).toHaveBeenCalledWith('movo_owner_store_metric_delete',{p_actor:OWNER,p_id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'});
});
test('user search covers every account through the Auth admin API and returns plans, never raw Auth records',async()=>{
  const original=global.fetch;
  global.fetch=jest.fn().mockResolvedValue({ok:true,json:async()=>({users:[
    {id:OTHER,email:'maria.santos@example.com',email_confirmed_at:'2026-01-01',created_at:'2026-01-01',raw_user_meta_data:{full_name:'Maria'}},
    {id:'33333333-3333-4333-8333-333333333333',email:'someone@else.com',created_at:'2026-01-01'}]})});
  try{
    const a=admin();a.rpc.mockResolvedValue({data:[{userId:OTHER,tier:'pro',source:'trial',expiresAt:'2026-12-31'}],error:null});
    const response=await post(a,{action:'users_search',query:'Maria.Santos'});
    expect(response.status).toHaveBeenCalledWith(200);
    const url=global.fetch.mock.calls[0][0];
    expect(url).toBe('https://example.supabase.co/auth/v1/admin/users?filter=maria.santos&page=1&per_page=50');
    expect(global.fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer private-test-key');
    const body=response.json.mock.calls[0][0];
    expect(body.users).toEqual([expect.objectContaining({id:OTHER,plan:'pro',planSource:'trial',verified:true})]);
    expect(JSON.stringify(body)).not.toContain('raw_user_meta_data');
    const short=await post(admin(),{action:'users_search',query:'ma'});
    expect(short.status).toHaveBeenCalledWith(400);
  }finally{global.fetch=original;}
});
test('App experience view returns each public setting with its version, defaults when never saved',async()=>{
  const a=admin();
  a.from.mockImplementation(()=>{const q={select:jest.fn(()=>q),in:jest.fn(async()=>({data:[{key:'seasonal_theme',value:holiday,updated_at:'2026-12-04T03:00:00Z'}],error:null}))};return q;});
  createClient.mockReturnValueOnce(ownerAuth()).mockReturnValueOnce(a);
  const response=res();await handler({method:'GET',headers:{authorization:'Bearer test'},query:{view:'experience'}},response);
  const body=response.json.mock.calls[0][0];
  expect(body.status).toBe('ready');
  expect(body.settings.seasonal_theme).toEqual({value:holiday,updatedAt:'2026-12-04T03:00:00Z'});
  expect(body.settings.announcement.updatedAt).toBeNull();
  expect(body.settings.owner_dashboard).toBeUndefined();
});

describe('review desk for reported friends',()=>{
  const saved={};
  beforeEach(()=>{for(const k of ['MOVO_AI_MODERATION_ENABLED','MOVO_MODERATOR_USER_IDS'])saved[k]=process.env[k];
    process.env.MOVO_AI_MODERATION_ENABLED='true';process.env.MOVO_MODERATOR_USER_IDS=OWNER;});
  afterEach(()=>{for(const [k,v] of Object.entries(saved)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
  const post=async(a,body)=>{createClient.mockReturnValueOnce(ownerAuth()).mockReturnValueOnce(a);
    const response=res();await handler({method:'POST',headers:{authorization:'Bearer test'},body},response);return response;};

  test('needs the separate reviewer list, also for an owner with two-step sign-in',async()=>{
    process.env.MOVO_MODERATOR_USER_IDS=OTHER;
    for(const body of [{action:'friend_moderation',reportId:OTHER,decision:'inspect'},{action:'friend_moderation_page',cursor:null}]){
      const a=admin();expect((await post(a,body)).status).toHaveBeenCalledWith(403);expect(a.rpc).not.toHaveBeenCalled();
    }
  });
  test('opens and decides a friend report with its own database rule and the signed-in reviewer',async()=>{
    const a=admin();a.rpc.mockResolvedValue({data:{ok:true},error:null});
    const response=await post(a,{action:'friend_moderation',reportId:OTHER,decision:'reviewed',expectedStatus:'pending',actor:OTHER});
    expect(a.rpc).toHaveBeenCalledWith('movo_friend_moderation_action',{p_actor:OWNER,p_action:'reviewed',p_report:OTHER,p_expected:'pending'});
    expect(response.status).toHaveBeenCalledWith(200);
    const b=admin();b.rpc.mockResolvedValue({data:{reports:[],nextCursor:null},error:null});
    await post(b,{action:'friend_moderation_page',cursor:OTHER});
    expect(b.rpc).toHaveBeenCalledWith('movo_friend_moderation_action',{p_actor:OWNER,p_action:'list',p_report:OTHER,p_expected:null});
  });
  test.each([[{decision:'delete',expectedStatus:'pending'}],[{decision:'reviewed'}],[{decision:'inspect',reportId:'x'}]])('refuses %j before the database',async body=>{
    const a=admin();expect((await post(a,{action:'friend_moderation',reportId:OTHER,...body})).status).toHaveBeenCalledWith(400);expect(a.rpc).not.toHaveBeenCalled();
  });
  test('Support still loads while the database update is missing, and says the desk is unavailable',async()=>{
    const a=admin();a.rpc.mockImplementation(async name=>name==='movo_friend_moderation_action'
      ?{data:null,error:{code:'PGRST202'}}:{data:{reports:[{id:OTHER}],nextCursor:null},error:null});
    createClient.mockReturnValueOnce(ownerAuth()).mockReturnValueOnce(a);
    const response=res();await handler({method:'GET',headers:{authorization:'Bearer test'},query:{view:'support'}},response);
    expect(response.status).toHaveBeenCalledWith(200);
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({aiModerationAvailable:true,aiReports:[{id:OTHER}],
      friendModerationAvailable:false,friendReports:[],friendNextCursor:null}));
  });
});
