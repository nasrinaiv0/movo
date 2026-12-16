'use strict';
const {appendFileSync}=require('node:fs');
const {resolvePlayFloor,validateRequestedVersion,manualBaseline,MAX_VERSION}=require('../../api/lib/play-version');

async function resolveWorkflowVersion(env=process.env,now=Math.floor(Date.now()/1000)){
  const manuallyAttested=Boolean(env.MOVO_MANUAL_PLAY_FLOOR);
  let baseline,requested=env.MOVO_ANDROID_VERSION_CODE;
  if(manuallyAttested){
    if(env.MOVO_EXPECTED_SOURCE_SHA||env.MOVO_BRANDING_SHA)return {error:'play_manual_floor_not_allowed'};
    if(env.GITHUB_RUN_ATTEMPT!=='1')return {error:'play_manual_dispatch_requires_fresh_run'};
    const createdAt=Date.parse(env.MOVO_DISPATCH_CREATED_AT||'');
    if(!Number.isFinite(createdAt))return {error:'play_manual_dispatch_time_missing'};
    baseline=manualBaseline({MOVO_PLAY_VERSION_FLOOR:env.MOVO_MANUAL_PLAY_FLOOR,MOVO_PLAY_VERSION_VERIFIED_AT:String(Math.floor(createdAt/1000))},now);
    if(baseline.error)return baseline;
    if(baseline.floor>=MAX_VERSION)return {error:'play_version_code_exhausted'};
    // Do not silently replace any configured protected verifier with a dispatch value.
    if(env.MOVO_PLAY_VERSION_FLOOR||env.MOVO_PLAY_VERSION_VERIFIED_AT||env.MOVO_PLAY_EDIT_ID||env.MOVO_PLAY_VERIFIER_SERVICE_ACCOUNT_JSON||(env.MOVO_PLAY_VERIFY_MODE&&env.MOVO_PLAY_VERIFY_MODE!=='manual')){
      const protectedBaseline=await resolvePlayFloor(env,now);
      if(protectedBaseline.error)return protectedBaseline;
      if(baseline.floor<protectedBaseline.floor)return {error:'play_manual_floor_below_protected'};
    }
    baseline={...baseline,verification:'operator-attested-dispatch'};
    if(!requested)requested=String(baseline.floor+1);
  }else{
    baseline=await resolvePlayFloor(env,now);
    if(baseline.error)return baseline;
  }
  const version=validateRequestedVersion(requested,baseline.floor);
  if(version===null)return {error:'play_requested_version_invalid'};
  return {version,floor:baseline.floor,verification:baseline.verification};
}

async function main(){
  const result=await resolveWorkflowVersion();
  if(result.error){
    console.error('::error::Google Play version preflight blocked: '+result.error+'. Start a fresh manual run with verified Play history or check protected release configuration.');
    process.exitCode=1;
    return;
  }
  if(process.env.GITHUB_ENV)appendFileSync(process.env.GITHUB_ENV,'MOVO_ANDROID_VERSION_CODE='+result.version+'\n');
  console.log('Google Play version preflight passed ('+result.verification+'); floor='+result.floor+', requested='+result.version+'. No upload or publication performed.');
}
if(require.main===module)main().catch(()=>{console.error('::error::Google Play version preflight unavailable.');process.exitCode=1;});
module.exports={resolveWorkflowVersion};
