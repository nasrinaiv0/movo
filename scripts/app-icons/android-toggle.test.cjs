'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {generateKeyPairSync,sign}=require('node:crypto');
const {authorizeToggle,dispatchToggle}=require('../../api/lib/android-toggle');
const now=1800000000, source='b'.repeat(40);
const issuer='https://token.actions.githubusercontent.com';
const root='https://api.github.com/repos/nasrinaiv0/movo';
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const jwk={...publicKey.export({format:'jwk'}),kid:'key-1',use:'sig',alg:'RS256'};
const claims={iss:issuer,aud:'movo-android-aab-dispatch',sub:'repo:nasrinaiv0/movo:environment:google-play-dispatch',
  repository:'nasrinaiv0/movo',repository_id:'1416421136',repository_owner_id:'328825426',
  environment:'google-play-dispatch',ref:'refs/heads/main',event_name:'workflow_dispatch',
  workflow_ref:'nasrinaiv0/movo/.github/workflows/movo-android-aab.yml@refs/heads/main',
  sha:source,workflow_sha:source,runner_environment:'github-hosted',run_id:'123456',run_attempt:'1',actor_id:'1',
  iat:now-10,nbf:now-10,exp:now+240,jti:'fictional-id'};
function token(changes={},header={}){
  const b=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  const data=b({alg:'RS256',kid:'key-1',typ:'JWT',...header})+'.'+b({...claims,...changes});
  return data+'.'+sign('RSA-SHA256',Buffer.from(data),privateKey).toString('base64url');
}
const jwks=async url=>{assert.equal(url,issuer+'/.well-known/jwks');return Response.json({keys:[jwk]});};
const env={MOVO_ANDROID_TOGGLE_ENABLED:'true',MOVO_BRANDING_ENABLED:'true',MOVO_BRANDING_DISPATCH_ENABLED:'true',
  MOVO_BRANDING_REVIEWED_SHA:source,MOVO_BRANDING_GITHUB_TOKEN:'fixture',MOVO_PLAY_VERSION_FLOOR:'40',MOVO_PLAY_VERSION_VERIFIED_AT:String(now-30)};
function fixture({run={},approvals=[{state:'approved',user:{id:2},environments:[{name:'google-play-dispatch'}]}],main=source,historyCode=42,reserved=44,dispatchStatus=200}={}){
  const uploads=new Map(),requests=[];
  if(reserved)uploads.set('android-versions/'+String(reserved).padStart(10,'0')+'.png',Buffer.from('existing'));
  let opened=0;
  const bucket={list:async(path,opts)=>{assert.equal(path,'android-versions');assert.deepEqual(opts,{limit:1,sortBy:{column:'name',order:'desc'}});return {data:[...uploads.keys()].filter(k=>k.startsWith(path+'/')).sort().reverse().slice(0,1).map(k=>({name:k.split('/')[1]}))};},
    upload:async(path,bytes,opts)=>{assert.equal(opts.upsert,false);if(uploads.has(path))return {error:'exists'};uploads.set(path,bytes);return {error:null};}};
  const fetcher=async(url,opts)=>{
    if(url===issuer+'/.well-known/jwks')return jwks(url);
    assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,'Bearer fixture');
    requests.push([url,opts]);
    if(url===root+'/git/ref/heads/main')return Response.json({object:{sha:main}});
    if(url===root+'/actions/runs/123456')return Response.json({id:123456,actor:{id:1},head_sha:source,head_branch:'main',path:'.github/workflows/movo-android-aab.yml',event:'workflow_dispatch',run_attempt:1,status:'in_progress',created_at:new Date((now-10)*1000).toISOString(),...run});
    if(url===root+'/actions/runs/123456/approvals')return Response.json(approvals);
    if(url.startsWith(root+'/actions/workflows/google-play-release.yml/runs?'))return Response.json({total_count:2,workflow_runs:[
      {id:46342869115,run_number:163,conclusion:'success',event:'workflow_dispatch',head_branch:'main'},
      {id:123,run_number:200,conclusion:'success',event:'workflow_dispatch',head_branch:'main',display_title:'MOVO AAB v'+historyCode}
    ]});
    if(url===root+'/actions/workflows/google-play-release.yml/dispatches')return dispatchStatus===200?Response.json({workflow_run_id:6789}):new Response(null,{status:dispatchStatus});
    throw Error('unexpected request');
  };
  return {uploads,requests,get opened(){return opened;},args:{token:token(),env,now,fetcher,openBucket:async()=>{opened++;return bucket;}}};
}
test('real JWT verification authorizes only the exact protected manual main workflow',async()=>{
  assert.deepEqual(await authorizeToggle(token(),{env,now,fetcher:jwks}),{source,runId:'123456',actorId:'1'});
  for(const changes of [{aud:'different'},{iss:'https://evil.test'},{repository_id:'9'},{repository_owner_id:'9'},{repository:'fork/movo'},{ref:'refs/heads/feature'},{event_name:'pull_request'},{environment:'other'},{sub:'repo:evil/movo:environment:google-play-dispatch'},{workflow_ref:'other'},{sha:'a'.repeat(40)},{workflow_sha:'a'.repeat(40)},{runner_environment:'self-hosted'},{run_attempt:'2'},{exp:now-1},{iat:now+100},{nbf:now+1},{run_id:'x'}]){
    await assert.rejects(()=>authorizeToggle(token(changes),{env,now,fetcher:jwks}));
  }
  await assert.rejects(()=>authorizeToggle(token({}, {alg:'none'}),{env,now,fetcher:jwks}));
  const parts=token().split('.');parts[2]=Buffer.alloc(256).toString('base64url');
  await assert.rejects(()=>authorizeToggle(parts.join('.'),{env,now,fetcher:jwks}));
});
test('one signed toggle reserves MAX of reviewed Play floor, build history and shared reservation, then dispatches exact pinned normal build',async()=>{
  const f=fixture();
  assert.deepEqual(await dispatchToggle(f.args),{code:202,versionCode:45,runId:6789});
  assert.ok(f.uploads.has('android-versions/0000000045.png'));
  assert.ok(f.uploads.has('toggle-dispatches/123456.png'));
  const posts=f.requests.filter(([,o])=>o.method==='POST');
  assert.equal(posts.length,1);
  assert.deepEqual(JSON.parse(posts[0][1].body),{ref:'main',inputs:{branding_sha:'',expected_source_sha:source,version_code:'45'},return_run_details:true});
});
test('GitHub successful build floor dominates lower private reservation and reviewed store floor',async()=>{
  const f=fixture({reserved:41,historyCode:50});
  assert.equal((await dispatchToggle(f.args)).versionCode,51);
});
test('disabled, invalid token, wrong main, stale history and absent independent approval never reserve or dispatch',async()=>{
  for(const mutate of [
    f=>{f.args.env={...env,MOVO_ANDROID_TOGGLE_ENABLED:'false'};},
    f=>{f.args.token='not-a-jwt';},
    f=>{f.args.env={...env,MOVO_PLAY_VERSION_VERIFIED_AT:String(now-86401)};},
  ]){
    const f=fixture();mutate(f);assert.notEqual((await dispatchToggle(f.args)).code,202);assert.equal(f.uploads.size,1);assert.ok(!f.requests.some(([,o])=>o.method==='POST'));
  }
  for(const options of [{main:'a'.repeat(40)},{approvals:[]},{approvals:[{state:'approved',user:{id:1},environments:[{name:'google-play-dispatch'}]}]},{run:{head_sha:'a'.repeat(40)}},{run:{run_attempt:2}},{run:{status:'completed'}},{historyCode:2100000000}]){
    const f=fixture(options);assert.notEqual((await dispatchToggle(f.args)).code,202);assert.equal(f.uploads.size,1);assert.ok(!f.requests.some(([,o])=>o.method==='POST'));
  }
});
test('same run cannot reserve twice, including ambiguous downstream delivery',async()=>{
  const f=fixture({dispatchStatus:500});
  const first=await dispatchToggle(f.args);
  assert.equal(first.code,409);
  assert.equal((await dispatchToggle(f.args)).code,409);
  assert.equal(f.requests.filter(([,o])=>o.method==='POST').length,1);
  assert.ok(f.uploads.has('android-versions/0000000045.png'));
  assert.ok(!f.uploads.has('android-versions/0000000046.png'));
});
test('concurrent replay makes at most one dispatch',async()=>{
  const f=fixture();
  const results=await Promise.all([dispatchToggle(f.args),dispatchToggle(f.args)]);
  assert.equal(results.filter(r=>r.code===202).length,1);
  assert.equal(f.requests.filter(([,o])=>o.method==='POST').length,1);
});

test('the launcher and ordinary owner action cannot reserve the same version concurrently',async()=>{
  const {dispatch}=require('../../api/lib/branding-dispatch');
  const f=fixture();const bucket=await f.args.openBucket();
  const owner={body:{target:'android',sha:'',source,confirm:true,versionCode:45},actor:'owner',
    claims:{amr:[{method:'totp',timestamp:now-20}]},bucket,env,now,fetcher:f.args.fetcher};
  const results=await Promise.all([dispatchToggle(f.args),dispatch(owner)]);
  assert.ok(results.some(r=>r.code===202));
  const codes=f.requests.filter(([,o])=>o.method==='POST').map(([,o])=>JSON.parse(o.body).inputs.version_code);
  assert.equal(codes.length,new Set(codes).size);
  assert.ok(codes.includes('45'));
  assert.ok(f.uploads.has('android-versions/0000000045.png'));
});
test('unknown or incomplete GitHub history is never mistaken for a usable floor',async()=>{
  for(const body of [{total_count:2,workflow_runs:[]},{total_count:1,workflow_runs:[{run_number:200,id:1,conclusion:'success',event:'workflow_dispatch',head_branch:'main',display_title:'unknown title'}]}]){
    const f=fixture(),fetcher=f.args.fetcher;
    f.args.fetcher=(url,opts)=>url.includes('/workflows/google-play-release.yml/runs?')?Promise.resolve(Response.json(body)):fetcher(url,opts);
    assert.equal((await dispatchToggle(f.args)).code,503);
    assert.equal(f.uploads.size,1);assert.equal(f.opened,0);
  }
});
test('both old and immutable subject formats are bound to the same immutable repository IDs',async()=>{
  const immutable='repo:nasrinaiv0@328825426/movo@1416421136:environment:google-play-dispatch';
  assert.deepEqual(await authorizeToggle(token({sub:immutable}),{env,now,fetcher:jwks}),{source,runId:'123456',actorId:'1'});
  await assert.rejects(()=>authorizeToggle(token({sub:immutable,repository_id:'42'}),{env,now,fetcher:jwks}));
});
test('untrusted key URLs, duplicated keys and provider outages cannot authenticate',async()=>{
  await assert.rejects(()=>authorizeToggle(token({}, {jku:'https://evil.test/key'}),{env,now,fetcher:()=>{throw Error('unexpected network');}}),/invalid_workflow_identity/);
  await assert.rejects(()=>authorizeToggle(token(),{env,now,fetcher:async()=>Response.json({keys:[jwk,jwk]})}));
  await assert.rejects(()=>authorizeToggle(token(),{env,now,fetcher:async()=>new Response(null,{status:503})}));
});
