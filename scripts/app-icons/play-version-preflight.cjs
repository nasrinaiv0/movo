'use strict';
const {appendFileSync}=require('node:fs');
const {validateRequestedVersion}=require('../../api/lib/play-version');

const actions='https://api.github.com/repos/nasrinaiv0/movo/actions/';
// The last successful legacy release did not include its code in the run name.
// Job 141598347608 verified code 31. This is a build bound, NOT a Play baseline.
const legacy={run:163,id:46342869115,version:31};

async function buildFloor(get){
  // Run numbers belong to a workflow. Compare version codes across both
  // signed paths, keeping the original workflow's legacy checks intact.
  const standard = await workflowFloor(get, 'google-play-release.yml', false);
  const seasonal = await workflowFloor(get, 'android-seasonal.yml', true);
  return Math.max(standard, seasonal);
}

async function workflowFloor(get, workflow, seasonal){
  let highest=legacy.version;
  const seen=new Set();
  const path='workflows/'+workflow+'/runs?branch=main&event=workflow_dispatch&status=success&per_page=100';
  for(let page=1; ;page++){
    const {total_count:count,workflow_runs:runs}=await get(path+'&page='+page);
    if(seasonal && page===1 && count===0 && Array.isArray(runs) && !runs.length)return highest;
    if(!Number.isSafeInteger(count)||!Array.isArray(runs)||runs.length===0)throw Error('history');
    for(const run of runs){
      if(!Number.isSafeInteger(run.run_number)||seen.has(run.run_number)||run.conclusion!=='success'||
         run.event!=='workflow_dispatch'||run.head_branch!=='main')throw Error('history');
      seen.add(run.run_number);
      if(!seasonal && run.run_number<legacy.run)continue;
      if(!seasonal && run.run_number===legacy.run){
        if(run.id!==legacy.id)throw Error('legacy');
        continue;
      }
      // Disposable-key downloads never consume a Play version. Still validate
      // the full title so unknown or malformed history fails closed.
      const match=/^MOVO (test )?AAB v([1-9][0-9]*)$/.exec(run.display_title);
      const version=validateRequestedVersion(match?.[2],0);
      if(version===null || (seasonal && match[1]))throw Error('version');
      if(match[1])continue;
      highest=Math.max(highest,version);
    }
    if(seen.size===count)return highest;
    // GitHub caps filtered workflow searches at 1,000. Never accept a partial result.
    if(seen.size>count||runs.length!==100||page>=10)throw Error('incomplete');
  }
}

// Bind the number to this dispatch. A GitHub build never establishes which
// codes have been uploaded to Play Console or reserved outside Actions.
async function checkDispatch(env,now,get,requested) {
  if(env.GITHUB_RUN_ATTEMPT!=='1')return {error:'play_manual_dispatch_requires_fresh_run'};
  const invalid={error:'play_manual_dispatch_invalid'};
  if(!/^[1-9][0-9]*$/.test(env.GITHUB_RUN_ID)||!/^[1-9][0-9]*$/.test(env.GITHUB_RUN_NUMBER)||
     !/^[a-f0-9]{40}$/.test(env.GITHUB_SHA))return invalid;
  if(env.MOVO_EXPECTED_SOURCE_SHA || env.MOVO_BRANDING_SHA){
    if(env.MOVO_EXPECTED_SOURCE_SHA!==env.GITHUB_SHA || !/^[a-f0-9]{64}$/.test(env.MOVO_BRANDING_SHA))return invalid;
  } else if(requested!==env.GITHUB_RUN_NUMBER)return invalid;
  const run=await get('runs/'+env.GITHUB_RUN_ID);
  const created=Date.parse(run.created_at)/1000;
  if(String(run.id)!==env.GITHUB_RUN_ID || String(run.run_number)!==env.GITHUB_RUN_NUMBER ||
     run.run_attempt!==1 || run.event!=='workflow_dispatch' || run.head_branch!=='main' || run.head_sha!==env.GITHUB_SHA ||
     !Number.isSafeInteger(created)||created>now||now-created>86400)return invalid;
  return {};
}

async function resolveWorkflowVersion(env=process.env,now=Math.floor(Date.now()/1000),fetcher=fetch){
  const requested=env.MOVO_ANDROID_VERSION_CODE;
  if(validateRequestedVersion(requested,0)===null)return {error:'play_requested_version_invalid'};
  const get=async path=>{
    if(!env.GH_TOKEN)throw Error('token');
    const response=await fetcher(actions+path,{
      headers:{Authorization:'Bearer '+env.GH_TOKEN,Accept:'application/vnd.github+json'},
      redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)
    });
    if(!response.ok)throw Error('github');
    return response.json();
  };
  const dispatch=await checkDispatch(env,now,get,requested).catch(()=>({error:'play_dispatch_unavailable'}));
  if(dispatch.error)return dispatch;
  let floor;
  try{floor=await buildFloor(get);}catch{return {error:'play_build_history_unavailable'};}
  const version=validateRequestedVersion(requested,floor);
  if(version===null)return {error:'play_requested_version_invalid'};
  return {version,floor,verification:'github-build-history'};
}

async function main(){
  const result=await resolveWorkflowVersion();
  if(result.error){
    console.error('::error::Android build number check failed: '+result.error+'. Check the main dispatch and previous signed builds.');
    process.exitCode=1;
    return;
  }
  appendFileSync(process.env.GITHUB_ENV,'MOVO_ANDROID_VERSION_CODE='+result.version+'\n');
  console.log('Android versionCode '+result.version+' exceeds known GitHub build codes through '+result.floor+'. Check Play Console before upload.');
}
if(require.main===module)main().catch(()=>{console.error('::error::Android build number check unavailable.');process.exitCode=1;});
module.exports={resolveWorkflowVersion};
