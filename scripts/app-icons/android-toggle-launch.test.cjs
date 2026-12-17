'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {runLauncher}=require('./android-toggle-launch.cjs');
const env={GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REF:'refs/heads/main',GITHUB_REPOSITORY:'nasrinaiv0/movo',
  GITHUB_RUN_NUMBER:'1',GITHUB_RUN_ATTEMPT:'1',GH_TOKEN:'fictional-token',
  ACTIONS_ID_TOKEN_REQUEST_URL:'https://pipelines.actions.githubusercontent.com/example?api-version=2.0',
  ACTIONS_ID_TOKEN_REQUEST_TOKEN:'fictional-oidc-request-token'};
test('OFF sends an automatically generated test code to the existing worker without Play signing',async()=>{
  const calls=[];
  const result=await runLauncher('test',env,async(url,opts)=>{calls.push([url,opts]);return Response.json({workflow_run_id:777});});
  assert.deepEqual(result,{mode:'test',versionCode:37,runId:777});
  assert.equal(calls.length,1);
  assert.equal(calls[0][0],'https://api.github.com/repos/nasrinaiv0/movo/actions/workflows/google-play-release.yml/dispatches');
  assert.equal(calls[0][1].headers.Authorization,'Bearer fictional-token');
  assert.equal(calls[0][1].redirect,'error');
  assert.deepEqual(JSON.parse(calls[0][1].body),{ref:'main',inputs:{version_code:'37',play_signing:false},return_run_details:true});
});
test('ON exchanges runner-bound OIDC and submits exactly one scoped reservation request',async()=>{
  const calls=[];
  const result=await runLauncher('play',env,async(url,opts)=>{
    calls.push([String(url),opts]);
    if(calls.length===1)return Response.json({value:'fictional-github-jwt'});
    return Response.json({versionCode:45,runId:888},{status:202});
  });
  assert.deepEqual(result,{mode:'play',versionCode:45,runId:888});
  assert.equal(new URL(calls[0][0]).searchParams.get('audience'),'movo-android-aab-dispatch');
  assert.equal(calls[0][1].headers.Authorization,'Bearer fictional-oidc-request-token');
  assert.equal(calls[1][0],'https://movo.nasrinai.com/api/owner?view=branding_ci_dispatch');
  assert.equal(calls[1][1].headers.Authorization,'Bearer fictional-github-jwt');
  assert.equal(calls[1][1].redirect,'error');
  assert.equal(calls[1][1].method,'POST');
  assert.equal(calls[1][1].body,'{}');
});
test('non-main, invalid code, rerun, invalid origin and unsupported mode are denied before network',async()=>{
  for(const [mode,overrides] of [['test',{GITHUB_REF:'refs/heads/dev'}],['test',{GITHUB_REPOSITORY:'fork/movo'}],['test',{GITHUB_RUN_NUMBER:'2100000000'}],['test',{GITHUB_RUN_NUMBER:'1e3'}],['play',{GITHUB_RUN_ATTEMPT:'2'}],['play',{ACTIONS_ID_TOKEN_REQUEST_URL:'https://evil.test/'}],['play',{ACTIONS_ID_TOKEN_REQUEST_URL:'https://pipelines.actions.githubusercontent.com.evil.test/'}],['publish',{}]]){
    let called=false;
    await assert.rejects(()=>runLauncher(mode,{...env,...overrides},async()=>{called=true;throw Error('network');}));
    assert.equal(called,false);
  }
});
test('ambiguous dispatch never retries or logs provider-supplied details',async()=>{
  let calls=0;
  await assert.rejects(()=>runLauncher('test',env,async()=>{calls++;return new Response('sensitive body',{status:500});}),/dispatch_outcome_unknown/);
  assert.equal(calls,1);
  calls=0;
  await assert.rejects(()=>runLauncher('play',env,async()=>{calls++;return calls===1?Response.json({value:'fictional'}):new Response('sensitive body',{status:500});}),/dispatch_outcome_unknown/);
  assert.equal(calls,2);
});
