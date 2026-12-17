'use strict';
const {appendFileSync}=require('node:fs');
const {manualBaseline,resolvePlayFloor,validateRequestedVersion}=require('../../api/lib/play-version');

const actions='https://api.github.com/repos/nasrinaiv0/movo/actions/';
const {buildFloor}=require('../../api/lib/play-build-history');

async function reviewedDispatch(env,now,get,review){
  if(env.GITHUB_RUN_ATTEMPT!=='1')return {error:'play_manual_dispatch_requires_fresh_run'};
  if(!/^[1-9][0-9]*$/.test(env.GITHUB_RUN_ID))return {error:'play_manual_dispatch_invalid'};
  const path='runs/'+env.GITHUB_RUN_ID;
  const run=await get(path);
  const created=Date.parse(run.created_at)/1000;
  if(String(run.id)!==env.GITHUB_RUN_ID||!Number.isSafeInteger(run.actor?.id)||
     !Number.isSafeInteger(created)||created>now||now-created>86400)return {error:'play_manual_dispatch_invalid'};
  if (review) return review;
  // The reviewer confirms the displayed code exceeds all uploads and reservations.
  // A run timestamp or an earlier AAB alone cannot establish that fact.
  const approvals=await get(path+'/approvals');
  const approved=approvals.some(review=>review.state==='approved'&&
    Number.isSafeInteger(review.user?.id)&&review.user.id!==run.actor.id&&
    review.environments?.some(item=>item.name==='google-play-release'));
  return approved?{verification:'reviewed-dispatch'}:{error:'play_independent_review_required'};
}

async function resolveWorkflowVersion(env=process.env,now=Math.floor(Date.now()/1000),fetcher=fetch){
  const requested=env.MOVO_ANDROID_VERSION_CODE;
  if(validateRequestedVersion(requested,0)===null)return {error:'play_requested_version_invalid'};
  const protectedPath=env.MOVO_EXPECTED_SOURCE_SHA||env.MOVO_BRANDING_SHA||env.MOVO_PLAY_VERSION_FLOOR||
    env.MOVO_PLAY_VERSION_VERIFIED_AT||env.MOVO_PLAY_VERIFY_MODE||env.MOVO_PLAY_EDIT_ID||env.MOVO_PLAY_VERIFIER_SERVICE_ACCOUNT_JSON;
  const get=async path=>{
    if(!env.GH_TOKEN)throw Error('token');
    const response=await fetcher(actions+path,{
      headers:{Authorization:'Bearer '+env.GH_TOKEN,Accept:'application/vnd.github+json'},
      redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)
    });
    if(!response.ok)throw Error('github');
    return response.json();
  };
  let review;
  if (env.MOVO_REVIEWED_PLAY_FLOOR || env.MOVO_REVIEWED_PLAY_AT) {
    const signed = manualBaseline({
      MOVO_PLAY_VERSION_FLOOR: env.MOVO_REVIEWED_PLAY_FLOOR,
      MOVO_PLAY_VERSION_VERIFIED_AT: env.MOVO_REVIEWED_PLAY_AT,
    }, now);
    if (signed.error) return signed;
    review = { ...signed, verification: 'signed-store-review' };
  }
  // Configured and automated checks remain mandatory even with signed history.
  const baseline=protectedPath?await resolvePlayFloor(env,now):
    await reviewedDispatch(env,now,get,review).catch(()=>({error:'play_review_unavailable'}));
  if(baseline.error)return baseline;
  let floor;
  try{floor=await buildFloor(get);}catch{return {error:'play_build_history_unavailable'};}
  if (protectedPath) floor = Math.max(floor, baseline.floor);
  if (review) floor = Math.max(floor, review.floor);
  const version=validateRequestedVersion(requested,floor);
  if(version===null)return {error:'play_requested_version_invalid'};
  return {version,floor,verification:baseline.verification};
}

async function main(){
  const result=await resolveWorkflowVersion();
  if(result.error){
    const hint=result.error==='play_independent_review_required'
      ?'Include fresh playHistory in the independently signed googleStoreSetup review or obtain independent google-play-release approval on a fresh dispatch.'
      :'Check the requested code, successful builds and protected release configuration.';
    console.error('::error::Google Play version preflight blocked: '+result.error+'. '+hint);
    process.exitCode=1;
    return;
  }
  appendFileSync(process.env.GITHUB_ENV,'MOVO_ANDROID_VERSION_CODE='+result.version+'\n');
  console.log('Play version preflight passed ('+result.verification+'); numeric lower bound='+result.floor+', requested='+result.version+'.');
}
if(require.main===module)main().catch(()=>{console.error('::error::Google Play version preflight unavailable.');process.exitCode=1;});
module.exports={resolveWorkflowVersion};
