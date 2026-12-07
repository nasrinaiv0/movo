'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {dispatch,prepare,verifiedFloor,nextVersion}=require('../../api/lib/branding-dispatch');
const {crc32}=require('node:zlib');
const sha='a'.repeat(64),source='b'.repeat(40),now=100000;
function fixture(){
  const uploads=new Map(),calls=[];
  const args={body:{sha,target:'android',versionCode:12,source,confirm:true},actor:'owner',claims:{amr:[{method:'totp',timestamp:now-100}]},now,
    env:{MOVO_BRANDING_ENABLED:'true',MOVO_BRANDING_DISPATCH_ENABLED:'true',MOVO_BRANDING_REVIEWED_SHA:source,MOVO_BRANDING_GITHUB_TOKEN:'fictional',MOVO_PLAY_VERSION_FLOOR:'11',MOVO_PLAY_VERSION_VERIFIED_AT:String(now-100)},
    readApproved:async s=>{assert.equal(s,sha);return Buffer.from('fixture');},
    bucket:{list:async(prefix,opts)=>{assert.deepEqual(opts,{limit:1,sortBy:{column:'name',order:'desc'}});return {data:[...uploads.keys()].filter(k=>k.startsWith(prefix+'/')).sort().reverse().slice(0,1).map(k=>({name:k.split('/')[1]}))};},
      upload:async(k,b,opts)=>{assert.equal(opts.upsert,false);if(uploads.has(k))return {error:true};uploads.set(k,{b,metadata:opts.metadata});return {};}},
    fetcher:async(url,opts)=>{calls.push({url,opts});return opts.method==='POST'?{status:200,json:async()=>({workflow_run_id:42})}:{ok:true,json:async()=>({object:{sha:source}})};}};
  return {calls,uploads,args};
}
test('prepare calculates exact source, artwork and next code without reserving or posting',async()=>{
  const f=fixture(),r=await prepare(f.args);
  assert.deepEqual(r,{code:200,plan:{sha,target:'android',source,versionCode:12,playFloor:11,verifiedAt:now-100}});
  assert.equal(f.uploads.size,0);assert.equal(f.calls.length,1);assert.equal(f.calls[0].opts.method,undefined);
});
test('dispatch is pinned and Android numbers are reserved across all artwork',async()=>{
  const f=fixture(),r=await dispatch(f.args);assert.equal(r.code,202);assert.equal(r.runId,42);
  assert.match(f.calls[1].url,/google-play-release\.yml\/dispatches$/);
  assert.deepEqual(JSON.parse(f.calls[1].opts.body),{ref:'main',inputs:{branding_sha:sha,expected_source_sha:source,version_code:'12'},return_run_details:true});
  assert.equal(f.uploads.get('android-versions/0000000012.png').metadata.source,source);
  assert.equal((await dispatch(f.args)).error,'release_parameters_changed_prepare_again');
  f.args.body.sha='';f.args.body.versionCode=13;
  assert.equal((await prepare(f.args)).plan.versionCode,13);
  assert.equal((await dispatch(f.args)).code,202);
  assert.equal(JSON.parse(f.calls.at(-1).opts.body).inputs.branding_sha,'');
  assert.equal(f.calls.filter(c=>c.opts.method==='POST').length,2);
});
test('concurrent confirmations can post only once for an Android code',async()=>{
  const f=fixture(),out=await Promise.all([dispatch(f.args),dispatch(f.args)]);
  assert.equal(out.filter(x=>x.code===202).length,1);
  assert.equal(f.calls.filter(c=>c.opts.method==='POST').length,1);
});
test('disabled, stale MFA, invalid target or version, unapproved artwork, changed main',async()=>{
  for(const mutate of [a=>a.env.MOVO_BRANDING_DISPATCH_ENABLED='false',a=>a.claims.amr[0].timestamp=1,a=>a.body.target='other',a=>a.body.versionCode=0,a=>a.body.confirm=false,a=>a.body.source='bad']){
    const f=fixture();mutate(f.args);assert.ok((await dispatch(f.args)).code>=400);assert.equal(f.calls.length,0);
  }
  const f=fixture();f.args.readApproved=async()=>{throw Error('not approved');};await assert.rejects(dispatch(f.args));assert.equal(f.calls.length,0);
  const g=fixture();g.args.fetcher=async()=>({ok:true,json:async()=>({object:{sha:'c'.repeat(40)}})});assert.equal((await dispatch(g.args)).code,409);assert.equal(g.uploads.size,0);
  const h=fixture();h.args.body.source='c'.repeat(40);assert.equal((await dispatch(h.args)).error,'release_parameters_changed_prepare_again');assert.equal(h.uploads.size,0);
});
test('missing, stale, malformed and future Play baselines, exhausted version and storage failures block',async()=>{
  for(const mutate of [a=>delete a.env.MOVO_PLAY_VERSION_FLOOR,a=>a.env.MOVO_PLAY_VERSION_FLOOR='011',a=>a.env.MOVO_PLAY_VERSION_VERIFIED_AT=String(now-86401),a=>a.env.MOVO_PLAY_VERSION_VERIFIED_AT=String(now+1),a=>a.env.MOVO_PLAY_VERSION_FLOOR='2100000000']){
    const f=fixture();mutate(f.args);assert.ok((await prepare(f.args)).code>=400);assert.equal(f.calls.length,0);
  }
  const f=fixture();f.args.bucket.list=async()=>({error:true});assert.equal((await prepare(f.args)).error,'version_reservations_unavailable');
  f.args.bucket.list=async()=>({data:[{name:'invalid.png'}]});assert.equal((await prepare(f.args)).error,'version_reservations_unavailable');
  assert.deepEqual(verifiedFloor(f.args.env,now),{floor:11,verifiedAt:now-100});
  f.args.bucket.list=async()=>({data:[{name:'0000000099.png'}]});assert.equal((await nextVersion(f.args.bucket,f.args.env,now)).versionCode,100);
});
test('ambiguous Android dispatch consumes code; unchanged confirmation never retries',async()=>{
  const f=fixture(),fetcher=f.args.fetcher;let posts=0;
  f.args.fetcher=async(u,o)=>{if(o.method==='POST'){posts++;throw Error('timeout');}return fetcher(u,o);};
  assert.equal((await dispatch(f.args)).error,'dispatch_outcome_unknown_check_actions');
  assert.equal((await dispatch(f.args)).error,'release_parameters_changed_prepare_again');
  assert.equal(posts,1);assert.equal((await prepare(f.args)).plan.versionCode,13);
});
test('ambiguous iOS dispatch is not retried; iOS remains unsigned validation',async()=>{
  const f=fixture();f.args.body.target='ios';const fetcher=f.args.fetcher;f.args.fetcher=async(u,o)=>{if(o.method==='POST'){assert.match(u,/ios-build\.yml\/dispatches$/);throw Error('timeout');}return fetcher(u,o);};
  assert.equal((await dispatch(f.args)).error,'dispatch_outcome_unknown_check_actions');assert.equal((await dispatch(f.args)).error,'dispatch_reserved_or_storage_unavailable');
});
test('store export dispatch is artifact-only, rejects coercible targets and default artwork',async()=>{
  const f=fixture();f.args.body.target=['android'];assert.equal((await dispatch(f.args)).code,400);assert.equal(f.calls.length,0);
  f.args.body.target='store';f.args.body.sha='';assert.equal((await dispatch(f.args)).code,400);f.args.body.sha=sha;
  const result=await dispatch(f.args);assert.equal(result.code,202);assert.match(f.calls[1].url,/branding-store-assets\.yml\/dispatches$/);assert.deepEqual(JSON.parse(f.calls[1].opts.body).inputs,{branding_sha:sha,expected_source_sha:source});
});
test('default reservation marker is a real PNG with valid chunk CRCs',async()=>{
  const f=fixture();f.args.body.sha='';assert.equal((await dispatch(f.args)).code,202);
  const b=f.uploads.get('android-versions/0000000012.png').b;
  assert.deepEqual(b.subarray(0,8),Buffer.from([137,80,78,71,13,10,26,10]));
  let p=8,ended=false;
  while(p+12<=b.length){
    const n=b.readUInt32BE(p),end=p+8+n;
    assert.ok(end+4<=b.length);
    assert.equal(crc32(b.subarray(p+4,end)),b.readUInt32BE(end));
    ended=b.toString('ascii',p+4,p+8)==='IEND';p=end+4;
    if(ended)break;
  }
  assert.ok(ended);assert.equal(p,b.length);
});

test('preflight requires recent TOTP and remains read-only while dispatch is disabled',async()=>{
 const {preflight}=require('../../api/lib/branding-dispatch');
 const f=fixture();f.args.env.MOVO_BRANDING_DISPATCH_ENABLED='false';
 assert.deepEqual(await preflight(f.args),{code:200,plan:{versionCode:12,playFloor:11,verifiedAt:now-100}});
 assert.equal(f.uploads.size,0);assert.equal(f.calls.length,0);
 f.args.claims.amr[0].timestamp=1;
 assert.equal((await preflight(f.args)).error,'recent_totp_required');
});
test('automatic verification failure blocks owner prepare and dispatch with no reservation',async()=>{
 const f=fixture();f.args.env.MOVO_PLAY_VERIFY_MODE='edit';
 assert.equal((await prepare(f.args)).error,'play_edit_id_missing');
 assert.equal((await dispatch(f.args)).error,'play_edit_id_missing');
 assert.equal(f.uploads.size,0);assert.equal(f.calls.length,0);
});
