'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {generateKeyPairSync,verify}=require('node:crypto');
const {resolvePlayFloor,configurationStatus,validateRequestedVersion}=require('../../api/lib/play-version');
const now=1700000000,root='https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.nasrinai.movo/edits/fixture-edit';
const key=generateKeyPairSync('rsa',{modulusLength:2048});
const secret=JSON.stringify({type:'service_account',client_email:'fixture@example.iam.gserviceaccount.com',private_key:key.privateKey.export({type:'pkcs8',format:'pem'}),token_uri:'https://oauth2.googleapis.com/token'});
function fixture(){
 const env={MOVO_PLAY_VERSION_FLOOR:'31',MOVO_PLAY_VERSION_VERIFIED_AT:String(now-60),MOVO_PLAY_VERIFY_MODE:'edit',MOVO_PLAY_EDIT_ID:'fixture-edit',MOVO_PLAY_VERIFIER_SERVICE_ACCOUNT_JSON:secret};
 const calls=[],responses={
  [root]:{id:'fixture-edit',expiryTimeSeconds:String(now+600)},
  [root+'/bundles']:{kind:'androidpublisher#bundlesListResponse',bundles:[{versionCode:35}]},
  [root+'/apks']:{kind:'androidpublisher#apksListResponse',apks:[{versionCode:36}]},
  [root+'/tracks']:{kind:'androidpublisher#tracksListResponse',tracks:[{track:'internal',releases:[{status:'draft',versionCodes:['42']}]},{track:'production',releases:[{versionCodes:['34']}]}]}
 };
 const fetcher=async(url,opts)=>{
  calls.push({url,opts});assert.equal(opts.redirect,'error');assert.ok(opts.signal);
  if(url==='https://oauth2.googleapis.com/token'){
   assert.equal(opts.method,'POST');
   const [h,p,s]=new URLSearchParams(opts.body).get('assertion').split('.');
   assert.equal(JSON.parse(Buffer.from(h,'base64url')).alg,'RS256');
   assert.deepEqual(JSON.parse(Buffer.from(p,'base64url')),{iss:'fixture@example.iam.gserviceaccount.com',scope:'https://www.googleapis.com/auth/androidpublisher',aud:url,iat:now,exp:now+300});
   assert.ok(verify('RSA-SHA256',Buffer.from(h+'.'+p),key.publicKey,Buffer.from(s,'base64url')));
   return Response.json({access_token:'fictional-test-token',token_type:'Bearer',expires_in:3600});
  }
  assert.equal(opts.method,'GET');assert.equal(opts.headers.Authorization,'Bearer fictional-test-token');
  assert.ok(Object.hasOwn(responses,url),'unexpected provider route');
  return Response.json(responses[url]);
 };
 return {env,calls,responses,fetcher};
}
test('manual verification is fail-closed and never calls Google',async()=>{
 const f=fixture();delete f.env.MOVO_PLAY_VERIFY_MODE;delete f.env.MOVO_PLAY_EDIT_ID;delete f.env.MOVO_PLAY_VERIFIER_SERVICE_ACCOUNT_JSON;
 assert.deepEqual(await resolvePlayFloor(f.env,now,f.fetcher,()=>now),{floor:31,verifiedAt:now-60,verification:'manual'});
 delete f.env.MOVO_PLAY_VERSION_FLOOR;
 assert.equal(configurationStatus(f.env,now).error,'play_version_floor_missing');
 assert.equal((await resolvePlayFloor(f.env,now,f.fetcher,()=>now)).error,'play_version_floor_missing');
 assert.equal(f.calls.length,0);
});
test('automatic observation reads bundles, APKs and every track including draft, checking edit validity twice',async()=>{
 const f=fixture();
 assert.deepEqual(await resolvePlayFloor(f.env,now,f.fetcher,()=>now),{floor:42,verifiedAt:now,verification:'edit',historicalFloor:31,observedFloor:42});
 assert.equal(f.calls.filter(c=>c.opts.method==='GET').length,5);
 assert.equal(f.calls.filter(c=>c.opts.method==='POST').length,1);
 assert.equal(f.calls.filter(c=>c.url===root).length,2);
});
test('provider observation cannot lower the historical floor',async()=>{
 const f=fixture();f.env.MOVO_PLAY_VERSION_FLOOR='100';
 assert.equal((await resolvePlayFloor(f.env,now,f.fetcher,()=>now)).floor,100);
});
test('missing, stale, future, or malformed baseline/config blocks before authentication',async()=>{
 for(const mutate of [
  e=>delete e.MOVO_PLAY_VERSION_FLOOR,e=>delete e.MOVO_PLAY_VERSION_VERIFIED_AT,
  e=>e.MOVO_PLAY_VERSION_FLOOR='031',e=>e.MOVO_PLAY_VERSION_VERIFIED_AT=String(now-86401),
  e=>e.MOVO_PLAY_VERSION_VERIFIED_AT=String(now+1),e=>e.MOVO_PLAY_VERIFY_MODE='unknown',
  e=>delete e.MOVO_PLAY_VERIFY_MODE,e=>e.MOVO_PLAY_EDIT_ID='../escape',
  e=>delete e.MOVO_PLAY_VERIFIER_SERVICE_ACCOUNT_JSON,e=>e.MOVO_PLAY_VERIFIER_SERVICE_ACCOUNT_JSON='{}',
  e=>e.MOVO_PLAY_VERIFIER_SERVICE_ACCOUNT_JSON=JSON.stringify({...JSON.parse(secret),token_uri:'https://invalid.example/token'})
 ]){
  const f=fixture();mutate(f.env);
  assert.ok((await resolvePlayFloor(f.env,now,f.fetcher,()=>now)).error);
  assert.equal(f.calls.length,0);
 }
});
test('expired, invalidated, incomplete or malformed snapshot never falls back',async()=>{
 for(const mutate of [
  f=>f.responses[root].expiryTimeSeconds=String(now-1),f=>f.responses[root].id='other-edit',
  f=>f.responses[root+'/tracks'].tracks[0].releases[0].versionCodes=['0042'],
  f=>f.responses[root+'/apks'].apks=[{versionCode:2100000001}],
  f=>f.responses[root+'/bundles'].kind='unexpected',
  f=>f.responses[root+'/bundles'].nextPageToken='partial',
  f=>f.responses[root+'/tracks'].tracks='bad'
 ]){
  const f=fixture();mutate(f);
  assert.equal((await resolvePlayFloor(f.env,now,f.fetcher,()=>now)).error,'play_snapshot_unavailable');
 }
 const f=fixture();let reads=0;
 const fetcher=async(u,o)=>u===root&&++reads===2?new Response('',{status:404}):f.fetcher(u,o);
 assert.equal((await resolvePlayFloor(f.env,now,fetcher,()=>now)).error,'play_snapshot_unavailable');
});
test('authorization and provider errors are fixed codes, not response bodies or credentials',async()=>{
 const f=fixture();
 assert.deepEqual(await resolvePlayFloor(f.env,now,async()=>new Response('private fixture',{status:403}),()=>now),{error:'play_verifier_auth_failed'});
 assert.deepEqual(await resolvePlayFloor(f.env,now,async(u,o)=>{if(u===root)throw Error('private fixture');return f.fetcher(u,o);},()=>now),{error:'play_snapshot_unavailable'});
});
test('requested version accepts canonical positive integers strictly above floor and within cap',()=>{
 for(const v of ['', '0','031','31','-1','1e2','2100000001','35\n'])assert.equal(validateRequestedVersion(v,31),null);
 assert.equal(validateRequestedVersion('35',31),35);
 assert.equal(validateRequestedVersion('2100000000',2099999999),2100000000);
 assert.equal(validateRequestedVersion('35',NaN),null);
});
