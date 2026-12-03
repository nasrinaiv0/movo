'use strict';
const {createHash}=require('node:crypto');
const ROOT='https://api.github.com/repos/nasrinaiv0/movo';
const SHA=/^[a-f0-9]{64}$/;
const COMMIT=/^[a-f0-9]{40}$/;
const MAX_VERSION=2100000000;
const WORKFLOWS=Object.freeze({android:'google-play-release.yml',ios:'ios-build.yml',store:'branding-store-assets.yml'});
const recentMfa=(claims,now)=>Array.isArray(claims?.amr)&&claims.amr.some(m=>m?.method==='totp'&&Number.isInteger(m.timestamp)&&m.timestamp<=now&&now-m.timestamp<=300);
function dispatchReady(env=process.env){return env.MOVO_BRANDING_ENABLED==='true'&&env.MOVO_BRANDING_DISPATCH_ENABLED==='true'&&COMMIT.test(env.MOVO_BRANDING_REVIEWED_SHA||'')&&Boolean(env.MOVO_BRANDING_GITHUB_TOKEN);}
// Operator-verified Play Console maximum, not a live Play API observation.
function verifiedFloor(env,now){
  const raw=env.MOVO_PLAY_VERSION_FLOOR,stamp=env.MOVO_PLAY_VERSION_VERIFIED_AT;
  if(typeof raw!=='string'||!/^(0|[1-9][0-9]{0,9})$/.test(raw)||typeof stamp!=='string'||!/^[1-9][0-9]{0,11}$/.test(stamp))return null;
  const floor=Number(raw),verifiedAt=Number(stamp);
  if(floor>MAX_VERSION||verifiedAt>now||now-verifiedAt>86400)return null;
  return {floor,verifiedAt};
}
async function nextVersion(bucket,env,now){
  const baseline=verifiedFloor(env,now);
  if(!baseline)return {code:503,error:'play_version_baseline_unverified'};
  // Fixed-width filenames make descending name order a high-water mark, with no paging.
  const {data,error}=await bucket.list('android-versions',{limit:1,sortBy:{column:'name',order:'desc'}});
  if(error||!Array.isArray(data)||data.length>1)return {code:503,error:'version_reservations_unavailable'};
  const name=data[0]?.name;
  if(data.length&&(!/^\d{10}\.png$/.test(name||'')||!Number.isSafeInteger(Number(name.slice(0,10)))||Number(name.slice(0,10))<1||Number(name.slice(0,10))>MAX_VERSION))return {code:503,error:'version_reservations_unavailable'};
  const high=Math.max(baseline.floor,data.length?Number(name.slice(0,10)):0);
  if(high>=MAX_VERSION)return {code:409,error:'play_version_code_exhausted'};
  return {versionCode:high+1,playFloor:baseline.floor,verifiedAt:baseline.verifiedAt};
}
function validSelection(body){
  return typeof body?.target==='string'&&Object.hasOwn(WORKFLOWS,body.target)&&typeof body.sha==='string'&&
    (SHA.test(body.sha)||(body.target==='android'&&body.sha===''));
}
function headersFor(env){return {Authorization:'Bearer '+env.MOVO_BRANDING_GITHUB_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'};}
async function resolvePlan({body,claims,bucket,readApproved,env=process.env,fetcher=fetch,now=Math.floor(Date.now()/1000)}){
  if(!dispatchReady(env))return {code:503,error:'dispatch_disabled'};
  if(!recentMfa(claims,now))return {code:403,error:'recent_totp_required'};
  if(!validSelection(body))return {code:400,error:'invalid_build_request'};
  const {sha,target}=body,source=env.MOVO_BRANDING_REVIEWED_SHA;
  const version=target==='android'?await nextVersion(bucket,env,now):{};
  if(version.error)return version;
  const approved=sha?await readApproved(sha):null;
  const get=await fetcher(ROOT+'/git/ref/heads/main',{headers:headersFor(env),redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!get.ok||(await get.json()).object?.sha!==source)return {code:409,error:'reviewed_main_changed'};
  return {code:200,plan:{sha,target,source,...version},approved};
}
async function prepare(args){
  const {approved,...result}=await resolvePlan(args);
  return result;
}
async function dispatch(args){
  const {body,actor,bucket,env=process.env,fetcher=fetch}=args;
  if(body?.confirm!==true||typeof body.source!=='string'||!COMMIT.test(body.source)||
     (body.target==='android'&&(!Number.isSafeInteger(body.versionCode)||body.versionCode<1||body.versionCode>MAX_VERSION)))return {code:400,error:'invalid_build_request'};
  const resolved=await resolvePlan(args);
  if(resolved.code!==200)return resolved;
  const {plan,approved}=resolved,{sha,target,source,versionCode}=plan;
  if(body.source!==source||(target==='android'&&body.versionCode!==versionCode))return {code:409,error:'release_parameters_changed_prepare_again'};
  const inputs={branding_sha:sha,expected_source_sha:source,...(target==='android'?{version_code:String(versionCode)}:{})};
  const key=createHash('sha256').update(JSON.stringify([target,source,sha,inputs.version_code||''])).digest('hex');
  // Android reservation is unique across artwork and source revisions. A failed or ambiguous
  // request consumes its number: never release or automatically retry the reservation.
  const path=target==='android'?'android-versions/'+String(versionCode).padStart(10,'0')+'.png':'dispatches/'+key+'.png';
  // Private 1x1 PNG marker for a repository-icon reservation, never a build artwork.
  const marker=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC','base64');
  const {error}=await bucket.upload(path,approved||marker,{contentType:'image/png',upsert:false,metadata:{actor,target,sha,source,versionCode:inputs.version_code||'',requestId:key}});
  if(error)return {code:409,error:'dispatch_reserved_or_storage_unavailable'};
  try{
    const result=await fetcher(ROOT+'/actions/workflows/'+WORKFLOWS[target]+'/dispatches',{method:'POST',headers:headersFor(env),redirect:'error',signal:AbortSignal.timeout(10000),body:JSON.stringify({ref:'main',inputs,return_run_details:true})});
    if(result.status===204)return {code:202,requestId:key};
    if(result.status===200){const data=await result.json();if(Number.isSafeInteger(data.workflow_run_id)&&data.workflow_run_id>0)return {code:202,requestId:key,runId:data.workflow_run_id};}
  }catch{/* Provider may have accepted the request. Do not retry. */}
  return {code:409,error:'dispatch_outcome_unknown_check_actions',requestId:key};
}
module.exports={dispatch,prepare,dispatchReady,recentMfa,verifiedFloor,nextVersion};
