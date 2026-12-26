'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs');
const {resolveWorkflowVersion}=require('./play-version-preflight.cjs');
const now=1800000000;
const iso=seconds=>new Date(seconds*1000).toISOString();
const source = 'a'.repeat(40);
const previous={id:46342869115,run_number:163,conclusion:'success',event:'workflow_dispatch',head_branch:'main'};
const env={MOVO_ANDROID_VERSION_CODE:'35',GITHUB_RUN_NUMBER:'35',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:'999',GITHUB_SHA:source,GH_TOKEN:'fixture'};
function check(extra={}, {runs=[previous],current={},total=runs.length,seasonal=[]}={}){
  const input = {...env, GITHUB_RUN_NUMBER:extra.MOVO_ANDROID_VERSION_CODE ?? '35', ...extra};
  const fetcher=async(url,opts)=>{
    assert.equal(opts.redirect,'error');
    assert.equal(opts.headers.Authorization,'Bearer fixture');
    assert.ok(url.startsWith('https://api.github.com/repos/nasrinaiv0/movo/actions/'));
    if(url.endsWith('/runs/999'))return Response.json({id:999,run_number:Number(input.GITHUB_RUN_NUMBER),
      event:'workflow_dispatch',head_branch:'main',head_sha:source,run_attempt:1,created_at:iso(now-60),...current});
    if(url.includes('/workflows/android-seasonal.yml/runs?'))return Response.json({total_count:seasonal.length,workflow_runs:seasonal});
    assert.match(url,/workflows\/google-play-release.yml\/runs\?branch=main&event=workflow_dispatch&status=success/);
    const page=Number(new URL(url).searchParams.get('page'));
    return Response.json({total_count:total,workflow_runs:runs.slice((page-1)*100,page*100)});
  };
  return resolveWorkflowVersion(input,now,fetcher);
}
test('a new seasonal run sequence contributes to the shared Play floor',async()=>{
  const run={...previous,run_number:1,id:801,display_title:'MOVO AAB v35'};
  assert.equal((await check({}, {seasonal:[run]})).error,'play_requested_version_invalid');
  assert.equal((await check({}, {seasonal:[{...run,display_title:'unknown'}]})).error,'play_build_history_unavailable');
});

test('one click uses the GitHub number, without manual settings or a custom approval', async () => {
  // The lower bound is observed build history, never a claim about Play Console.
  for (const code of ['32','35','2100000000']) {
    const result = await check({MOVO_ANDROID_VERSION_CODE:code});
    assert.deepEqual(result,{version:Number(code),floor:31,verification:'github-build-history'});
  }
  assert.equal((await check({MOVO_ANDROID_VERSION_CODE:'211',GITHUB_RUN_NUMBER:'212'})).error,'play_manual_dispatch_invalid');
  const selected = {MOVO_ANDROID_VERSION_CODE:'211'};
  const automatic = {...previous,id:501,run_number:211,display_title:'MOVO AAB v211'};
  const testOnly = {...automatic,display_title:'MOVO test AAB v211'};
  assert.equal((await check(selected,{runs:[testOnly,previous]})).version,211);
  assert.equal((await check(selected,{runs:[automatic,previous]})).error,'play_requested_version_invalid');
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
test('stale, future, repeated, mismatched and unauthenticated dispatches fail closed',async()=>{
  for(const current of [{created_at:''},{created_at:iso(now+1)},{created_at:iso(now-86401)},
    {head_sha:'b'.repeat(40)},{head_branch:'other'},{run_attempt:2},{event:'push'},{id:123},{run_number:99}])
    assert.equal((await check({}, {current})).error, 'play_manual_dispatch_invalid');
  assert.equal((await check({GITHUB_RUN_ATTEMPT:'2'})).error,'play_manual_dispatch_requires_fresh_run');
  assert.ok((await check({GH_TOKEN:''})).error);
  assert.ok((await resolveWorkflowVersion(env,now,async()=>new Response('private',{status:403}))).error);
});

test('seasonal downloads retain their exact source, artwork and reserved number',async()=>{
  const reserved = {GITHUB_RUN_NUMBER:'2', MOVO_EXPECTED_SOURCE_SHA:source, MOVO_BRANDING_SHA:'b'.repeat(64)};
  assert.equal((await check(reserved)).version,35);
  for (const bad of [{MOVO_EXPECTED_SOURCE_SHA:'c'.repeat(40)},{MOVO_BRANDING_SHA:''},{MOVO_BRANDING_SHA:'bad'},
    {MOVO_EXPECTED_SOURCE_SHA:''},{MOVO_ANDROID_VERSION_CODE:'31'}]) assert.ok((await check({...reserved,...bad})).error);
  const prior = {...previous,id:500,run_number:201,display_title:'MOVO AAB v35'};
  assert.equal((await check(reserved,{runs:[prior,previous]})).error,'play_requested_version_invalid');
});

test('retired variables and untrusted paperwork cannot block a download or override the history check', async () => {
  const old = {MOVO_REVIEWED_PLAY_FLOOR:'01',MOVO_REVIEWED_PLAY_AT:'1',MOVO_PLAY_VERSION_FLOOR:'1000',
    MOVO_PLAY_VERSION_VERIFIED_AT:'1',PLAY_UPLOAD_CERT_SHA256:'invalid'};
  assert.equal((await check(old)).version,35);
  const previousRelease={...previous,id:503,run_number:201,display_title:'MOVO AAB v36'};
  assert.equal((await check(old,{runs:[previousRelease,previous]})).error,'play_requested_version_invalid');
});

test('the Play job never imports a version from the evidence register', () => {
  const job = fs.readFileSync('.github/workflows/google-play-release.yml', 'utf8').split('  signed-play-bundle:')[1];
  const gate = job.indexOf('node scripts/check-store-compliance.cjs google build');
  const preflight = job.indexOf('node scripts/app-icons/play-version-preflight.cjs');
  assert.ok(gate > 0 && gate < preflight && preflight < job.indexOf('PLAY_UPLOAD_KEYSTORE_BASE64'));
  assert.doesNotMatch(job, /google history|MOVO_REVIEWED_PLAY_|play_verified_at|play_floor|REVIEW_PUBLIC_KEY/);
  assert.doesNotMatch(job,/PLAY_UPLOAD_CERT_SHA256|MOVO_PLAY_VERSION_|MOVO_PLAY_VERIFY_MODE|MOVO_PLAY_EDIT_ID|MOVO_PLAY_VERIFIER_SERVICE_ACCOUNT_JSON/);
  assert.match(job,/inputs\.version_code \|\| github\.run_number/);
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
