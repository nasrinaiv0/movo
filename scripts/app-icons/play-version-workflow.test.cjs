'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs');
const {resolveWorkflowVersion}=require('./play-version-preflight.cjs');
const now=1800000000;
const iso=seconds=>new Date(seconds*1000).toISOString();
const approval={state:'approved',user:{id:2},environments:[{name:'google-play-release'}]};
const previous={id:46342869115,run_number:163,conclusion:'success',event:'workflow_dispatch',head_branch:'main'};
const env={MOVO_ANDROID_VERSION_CODE:'35',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:'999',GH_TOKEN:'fixture'};
function check(extra={}, {approvals=[approval],runs=[previous],current={},total=runs.length,seasonal=[]}={}){
  const fetcher=async(url,opts)=>{
    assert.equal(opts.redirect,'error');
    assert.equal(opts.headers.Authorization,'Bearer fixture');
    assert.ok(url.startsWith('https://api.github.com/repos/nasrinaiv0/movo/actions/'));
    if(url.endsWith('/runs/999/approvals'))return Response.json(approvals);
    if(url.endsWith('/runs/999'))return Response.json({id:999,actor:{id:1},created_at:iso(now-60),...current});
    if(url.includes('/workflows/android-seasonal.yml/runs?'))return Response.json({total_count:seasonal.length,workflow_runs:seasonal});
    assert.match(url,/workflows\/google-play-release.yml\/runs\?branch=main&event=workflow_dispatch&status=success/);
    const page=Number(new URL(url).searchParams.get('page'));
    return Response.json({total_count:total,workflow_runs:runs.slice((page-1)*100,page*100)});
  };
  return resolveWorkflowVersion({...env,...extra},now,fetcher);
}
test('a new seasonal run sequence contributes to the shared Play floor',async()=>{
  const run={...previous,run_number:1,id:801,display_title:'MOVO AAB v35'};
  assert.equal((await check({}, {seasonal:[run]})).error,'play_requested_version_invalid');
  assert.equal((await check({}, {seasonal:[{...run,display_title:'unknown'}]})).error,'play_build_history_unavailable');
});

test('an automatic code still needs review and must exceed successful Play builds and reservations', async () => {
  const selected = {MOVO_ANDROID_VERSION_CODE:'211'};
  const automatic = {...previous,id:501,run_number:211,display_title:'MOVO AAB v211'};
  const testOnly = {...automatic,display_title:'MOVO test AAB v211'};
  assert.equal((await check(selected,{approvals:[]})).error,'play_independent_review_required');
  assert.equal((await check(selected,{runs:[testOnly,previous]})).version,211);
  assert.equal((await check(selected,{runs:[automatic,previous]})).error,'play_requested_version_invalid');
  const reviewed = {...selected,MOVO_PLAY_VERSION_FLOOR:'211',MOVO_PLAY_VERSION_VERIFIED_AT:String(now-60)};
  assert.equal((await check(reviewed)).error,'play_requested_version_invalid');
  assert.equal((await check({...reviewed,MOVO_ANDROID_VERSION_CODE:'212'})).version,212);
});
test('fresh reviewed single-number dispatch uses exactly the requested version, including gaps',async()=>{
  for(const code of ['32','35','2100000000']){
    const result=await check({MOVO_ANDROID_VERSION_CODE:code});
    assert.equal(result.version,Number(code));
    assert.equal(result.verification,'reviewed-dispatch');
  }
});
test('preflight rejects unresolved, malformed, duplicate and lower codes before Gradle',async()=>{
  for(const code of ['', '0','031','1e2','32.0',' 32','32\n','2100000001','30','31'])
    assert.equal((await check({MOVO_ANDROID_VERSION_CODE:code})).error,'play_requested_version_invalid');
});
test('build history is an additional bound, never proof of Play history',async()=>{
  const later={...previous,id:500,run_number:201,display_title:'MOVO AAB v35'};
  assert.equal((await check({}, {runs:[later,previous]})).error,'play_requested_version_invalid');
  assert.equal((await check({}, {runs:[{...later,display_title:'unknown'}]})).error,'play_build_history_unavailable');
  assert.equal((await check({}, {total:2})).error,'play_build_history_unavailable');
  const runs=Array.from({length:100},(_,i)=>({...later,id:501+i,run_number:202+i,display_title:'MOVO AAB v34'}));
  assert.equal((await check({}, {runs:[...runs,later]})).error,'play_requested_version_invalid');
});
test('unreviewed, self-reviewed, stale, future and repeated manual requests fail closed',async()=>{
  for(const approvals of [[],[{...approval,user:{id:1}}],[{...approval,state:'rejected'}],[{...approval,environments:[]}]])
    assert.equal((await check({}, {approvals})).error,'play_independent_review_required');
  for(const created_at of ['',iso(now+1),iso(now-86401)])
    assert.ok((await check({}, {current:{created_at}})).error);
  assert.ok((await check({GITHUB_RUN_ATTEMPT:'2'})).error);
  assert.ok((await resolveWorkflowVersion(env,now,async()=>new Response('private',{status:403}))).error);
});
test('source-pinned and seasonal builds still require protected verification',async()=>{
  for(const key of ['MOVO_EXPECTED_SOURCE_SHA','MOVO_BRANDING_SHA'])
    assert.equal((await check({[key]:'abc'})).error,'play_version_floor_missing');
});
test('configured protected history and edit mode cannot be overridden by manual approval',async()=>{
  const config={MOVO_PLAY_VERSION_FLOOR:'40',MOVO_PLAY_VERSION_VERIFIED_AT:String(now-60)};
  assert.equal((await check(config)).error,'play_requested_version_invalid');
  assert.equal((await check({...config,MOVO_ANDROID_VERSION_CODE:'41',MOVO_EXPECTED_SOURCE_SHA:'abc'})).version,41);
  assert.equal((await check({MOVO_PLAY_VERIFY_MODE:'edit'})).error,'play_version_floor_missing');
  assert.equal((await check({MOVO_PLAY_EDIT_ID:'edit'})).error,'play_verification_mode_invalid');
  assert.equal((await check({...config,MOVO_PLAY_VERSION_VERIFIED_AT:String(now-86401)})).error,'play_version_baseline_stale');
});

test('legacy register values cannot replace protected history or independent dispatch approval', async () => {
  const legacy = { MOVO_REVIEWED_PLAY_FLOOR: '33', MOVO_REVIEWED_PLAY_AT: String(now - 120) };
  for (const extra of [{}, {MOVO_REVIEWED_PLAY_FLOOR:'0'}, {MOVO_REVIEWED_PLAY_AT:''}]) {
    const rejected = await check({...legacy, ...extra}, {approvals:[]});
    assert.equal(rejected.error, 'play_independent_review_required');
  }
  const config = {MOVO_PLAY_VERSION_FLOOR:'35', MOVO_PLAY_VERSION_VERIFIED_AT:String(now - 60)};
  assert.equal((await check({...legacy,...config})).error,'play_requested_version_invalid');
  assert.equal((await check({...legacy,MOVO_PLAY_VERIFY_MODE:'edit'})).error,'play_version_floor_missing');
  assert.equal((await check({...legacy,MOVO_EXPECTED_SOURCE_SHA:'abc'})).error,'play_version_floor_missing');
  assert.equal((await check({...legacy,MOVO_BRANDING_SHA:'abc'})).error,'play_version_floor_missing');
  assert.ok((await check({...legacy,GITHUB_RUN_ATTEMPT:'2'})).error);
  assert.ok((await check(legacy, {current:{created_at:iso(now-86401)}})).error);
  for (const changed of [
    {MOVO_PLAY_VERSION_VERIFIED_AT:String(now-86401)}, {MOVO_PLAY_VERSION_VERIFIED_AT:String(now+1)},
    {MOVO_PLAY_VERSION_VERIFIED_AT:''}, {MOVO_PLAY_VERSION_FLOOR:''}, {MOVO_PLAY_VERSION_FLOOR:'033'},
  ]) assert.ok((await check({...legacy, ...config, ...changed})).error);
  assert.deepEqual(await check({...legacy,...config,MOVO_ANDROID_VERSION_CODE:'36'},{approvals:[]}),
    {version:36, floor:35, verification:'manual'});
});

test('the Play job never imports a version from the evidence register', () => {
  const job = fs.readFileSync('.github/workflows/google-play-release.yml', 'utf8').split('  signed-play-bundle:')[1];
  const gate = job.indexOf('node scripts/check-store-compliance.cjs google build');
  const preflight = job.indexOf('node scripts/app-icons/play-version-preflight.cjs');
  assert.ok(gate > 0 && gate < preflight && preflight < job.indexOf('PLAY_UPLOAD_KEYSTORE_BASE64'));
  assert.doesNotMatch(job, /google history|MOVO_REVIEWED_PLAY_|play_verified_at|play_floor|REVIEW_PUBLIC_KEY/);
  for (const name of ['MOVO_PLAY_VERSION_FLOOR','MOVO_PLAY_VERSION_VERIFIED_AT','MOVO_PLAY_VERIFY_MODE','MOVO_PLAY_EDIT_ID']) {
    assert.ok(job.includes(name+': ${{ vars.'+name+' }}'));
  }
  assert.ok(job.includes('MOVO_PLAY_VERIFIER_SERVICE_ACCOUNT_JSON: ${{ secrets.MOVO_PLAY_VERIFIER_SERVICE_ACCOUNT_JSON }}'));
});

test('a successful test AAB never reserves a Play code or hides a real release', async () => {
  const trial = {...previous, id:501, run_number:204, display_title:'MOVO test AAB v35'};
  const release = {...previous, id:500, run_number:203, display_title:'MOVO AAB v35'};
  assert.equal((await check({}, {runs:[trial, previous]})).version, 35);
  assert.equal((await check({}, {runs:[trial, release, previous]})).error, 'play_requested_version_invalid');
  for (const display_title of ['MOVO test AAB v0', 'MOVO test AAB v35 extra', 'MOVO test AAB v2100000001']) {
    assert.equal((await check({}, {runs:[{...trial, display_title}]})).error, 'play_build_history_unavailable');
  }
});

test('manual test downloads are isolated from PRs, Play secrets and protected dispatches', () => {
  const trial = fs.readFileSync('.github/workflows/android-test-aab.yml','utf8');
  assert.match(trial, /github\.ref == 'refs\/heads\/main'/);
  assert.doesNotMatch(trial, /secrets\.|environment:|check-store-compliance\.cjs google upload/);
  assert.match(trial, /validateRequestedVersion\(process.env.REQUESTED_CODE, 0\)/);
  const upload = trial.slice(trial.indexOf('jarsigner -verify -strict'));
  assert.match(upload, /if: github\.event_name == 'workflow_dispatch'\n +uses: actions\/upload-artifact@/);
  assert.match(upload, /path: .*\/movo-test-only\.aab/);
});
