'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs');
const {resolveWorkflowVersion}=require('./play-version-preflight.cjs');
const now=1800000000;
const iso=seconds=>new Date(seconds*1000).toISOString();
const approval={state:'approved',user:{id:2},environments:[{name:'google-play-release'}]};
const previous={id:46342869115,run_number:163,conclusion:'success',event:'workflow_dispatch',head_branch:'main'};
const env={MOVO_ANDROID_VERSION_CODE:'35',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:'999',GH_TOKEN:'fixture'};
function check(extra={}, {approvals=[approval],runs=[previous],current={},total=runs.length}={}){
  const fetcher=async(url,opts)=>{
    assert.equal(opts.redirect,'error');
    assert.equal(opts.headers.Authorization,'Bearer fixture');
    assert.ok(url.startsWith('https://api.github.com/repos/nasrinaiv0/movo/actions/'));
    if(url.endsWith('/runs/999/approvals'))return Response.json(approvals);
    if(url.endsWith('/runs/999'))return Response.json({id:999,actor:{id:1},created_at:iso(now-60),...current});
    assert.match(url,/workflows\/google-play-release.yml\/runs\?branch=main&event=workflow_dispatch&status=success/);
    const page=Number(new URL(url).searchParams.get('page'));
    return Response.json({total_count:total,workflow_runs:runs.slice((page-1)*100,page*100)});
  };
  return resolveWorkflowVersion({...env,...extra},now,fetcher);
}
test('the form accepts no inputs and uses the same version for the title, test bundle and Play checks',()=>{
  const yaml=fs.readFileSync('.github/workflows/google-play-release.yml','utf8');
  const inputs=yaml.split('  pull_request:')[0].split('    inputs:')[1];
  assert.match(inputs,/version_code:\n +description: .*\n +type: string\n +required: false/);
  assert.doesNotMatch(inputs,/required: true/);
  assert.doesNotMatch(inputs.split('      play_signing:')[0],/default:/);
  const version='inputs.version_code || github.run_number';
  const title=yaml.split('\non:')[0];
  assert.ok(title.includes(version));
  assert.match(title,/MOVO AAB v\{0\}/);
  assert.match(title,/MOVO test AAB v\{0\}/);
  const [testJob,play]=yaml.split('  signed-play-bundle:');
  assert.ok(testJob.includes('REQUESTED_CODE: ${{ ' + version + ' }}'));
  assert.ok(testJob.includes('validateRequestedVersion(process.env.REQUESTED_CODE, 0)'));
  assert.ok(play.includes('MOVO_ANDROID_VERSION_CODE: ${{ ' + version + ' }}'));
  assert.ok(play.includes('RESERVED_CODE: ${{ inputs.version_code }}'));
  assert.match(play,/\$\{RESERVED_CODE:\?/);
  assert.doesNotMatch(yaml,/verified_play_floor|MOVO_MANUAL_PLAY_FLOOR/);
});
test('an automatic code still needs review and must exceed successful Play builds and reservations', async () => {
  const selected = {MOVO_ANDROID_VERSION_CODE:'211'};
  const automatic = {...previous,id:501,run_number:211,display_title:'MOVO AAB v211'};
  const testOnly = {...automatic,display_title:'MOVO test AAB v211'};
  assert.equal((await check(selected,{approvals:[]})).error,'play_independent_review_required');
  assert.equal((await check(selected,{runs:[testOnly,previous]})).version,211);
  assert.equal((await check(selected,{runs:[automatic,previous]})).error,'play_requested_version_invalid');
  const reviewed = {...selected,MOVO_REVIEWED_PLAY_FLOOR:'211',MOVO_REVIEWED_PLAY_AT:String(now-60)};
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

test('run 200 can use a fresh independently signed store review without a second approval', async () => {
  const signed = {
    MOVO_ANDROID_VERSION_CODE: '34',
    MOVO_REVIEWED_PLAY_FLOOR: '33',
    MOVO_REVIEWED_PLAY_AT: String(now - 120),
  };
  const dispatch = { approvals: [] };
  assert.deepEqual(await check(signed, dispatch), {
    version: 34, floor: 33, verification: 'signed-store-review',
  });
  for (const change of [
    { MOVO_REVIEWED_PLAY_AT: String(now - 86401) },
    { MOVO_REVIEWED_PLAY_AT: String(now + 1) },
    { MOVO_REVIEWED_PLAY_AT: '' },
    { MOVO_REVIEWED_PLAY_FLOOR: '' },
    { MOVO_REVIEWED_PLAY_FLOOR: '34' },
    { MOVO_REVIEWED_PLAY_FLOOR: '033' },
    { GITHUB_RUN_ATTEMPT: '2' },
    { MOVO_EXPECTED_SOURCE_SHA: 'abc' },
    { MOVO_BRANDING_SHA: 'abc' },
    { MOVO_PLAY_VERIFY_MODE: 'edit' },
    { MOVO_PLAY_VERSION_FLOOR: '34', MOVO_PLAY_VERSION_VERIFIED_AT: String(now - 60) },
  ]) assert.ok((await check({ ...signed, ...change }, dispatch)).error, JSON.stringify(change));
  const older = { MOVO_PLAY_VERSION_FLOOR: '31', MOVO_PLAY_VERSION_VERIFIED_AT: String(now - 60) };
  assert.equal((await check({ ...signed, ...older, MOVO_ANDROID_VERSION_CODE: '33' })).error, 'play_requested_version_invalid');
  assert.ok((await check(signed, { current: { created_at: iso(now - 86401) } })).error);
});

test('the signed job sources history exclusively from the preceding upload gate', () => {
  const job = fs.readFileSync('.github/workflows/google-play-release.yml', 'utf8').split('  signed-play-bundle:')[1];
  const gate = job.indexOf('node scripts/check-store-compliance.cjs google upload');
  const preflight = job.indexOf('node scripts/app-icons/play-version-preflight.cjs');
  assert.ok(gate > 0 && gate < preflight && preflight < job.indexOf('PLAY_UPLOAD_KEYSTORE_BASE64'));
  assert.match(job.slice(0, gate), /id: compliance/);
  assert.ok(job.includes('MOVO_REVIEWED_PLAY_FLOOR: ${{ steps.compliance.outputs.play_floor }}'));
  assert.ok(job.includes('MOVO_REVIEWED_PLAY_AT: ${{ steps.compliance.outputs.play_verified_at }}'));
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
  const yaml = fs.readFileSync('.github/workflows/google-play-release.yml','utf8');
  const [beforePlay, play] = yaml.split('  signed-play-bundle:');
  const trial = beforePlay.split('  ci-test-signing:')[1];
  assert.match(yaml, /play_signing:\n +description: .*\n +type: boolean\n +default: false/);
  assert.match(yaml, /MOVO test AAB v\{0\}/);
  assert.match(trial, /github\.ref == 'refs\/heads\/main'/);
  assert.doesNotMatch(trial, /secrets\.|environment:|check-store-compliance\.cjs google upload/);
  const upload = trial.slice(trial.indexOf('jarsigner -verify -strict'));
  assert.match(upload, /if: github\.event_name == 'workflow_dispatch'\n +uses: actions\/upload-artifact@/);
  assert.match(upload, /path: .*\/movo-test-only\.aab/);
  assert.match(play, /environment: google-play-release/);
  for (const job of [trial,play]) {
    const condition = job.split('runs-on:')[0];
    for (const key of ['play_signing','expected_source_sha','branding_sha']) assert.ok(condition.includes('inputs.'+key));
  }
});
