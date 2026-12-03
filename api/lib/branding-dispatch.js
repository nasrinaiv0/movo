'use strict';
const {createHash}=require('node:crypto');
const ROOT='https://api.github.com/repos/nasrinaiv0/movo';
const SHA=/^[a-f0-9]{64}$/;
const COMMIT=/^[a-f0-9]{40}$/;
const WORKFLOWS=Object.freeze({android:'google-play-release.yml',ios:'ios-build.yml',store:'branding-store-assets.yml'});
const recentMfa=(claims,now)=>Array.isArray(claims?.amr)&&claims.amr.some(m=>m?.method==='totp'&&Number.isInteger(m.timestamp)&&m.timestamp<=now&&now-m.timestamp<=300);
function dispatchReady(env=process.env){return env.MOVO_BRANDING_ENABLED==='true'&&env.MOVO_BRANDING_DISPATCH_ENABLED==='true'&&COMMIT.test(env.MOVO_BRANDING_REVIEWED_SHA||'')&&Boolean(env.MOVO_BRANDING_GITHUB_TOKEN);}
async function dispatch({body,actor,claims,bucket,readApproved,env=process.env,fetcher=fetch,now=Math.floor(Date.now()/1000)}){
  if(!dispatchReady(env))return {code:503,error:'dispatch_disabled'};
  if(!recentMfa(claims,now))return {code:403,error:'recent_totp_required'};
  const {sha,target,versionCode,confirm}=body;
  if(typeof target!=='string'||!Object.hasOwn(WORKFLOWS,target)||!SHA.test(sha||'')||confirm!==true||
     (target==='android'&&(!Number.isSafeInteger(versionCode)||versionCode<1||versionCode>2100000000)))return {code:400,error:'invalid_build_request'};
  const approved=await readApproved(sha),source=env.MOVO_BRANDING_REVIEWED_SHA;
  const inputs={branding_sha:sha,expected_source_sha:source,...(target==='android'?{version_code:String(versionCode)}:{})};
  const headers={Authorization:'Bearer '+env.MOVO_BRANDING_GITHUB_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'};
  const get=await fetcher(ROOT+'/git/ref/heads/main',{headers,redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!get.ok||(await get.json()).object?.sha!==source)return {code:409,error:'reviewed_main_changed'};
  // Reserve an immutable unique request before dispatch. Never retry an ambiguous provider response.
  const key=createHash('sha256').update(JSON.stringify([target,source,sha,inputs.version_code||''])).digest('hex');
  const {error}=await bucket.upload('dispatches/'+key+'.png',approved,{contentType:'image/png',upsert:false,metadata:{actor,target,sha,source,versionCode:inputs.version_code||''}});
  if(error)return {code:409,error:'dispatch_reserved_or_storage_unavailable'};
  try{
    const result=await fetcher(ROOT+'/actions/workflows/'+WORKFLOWS[target]+'/dispatches',{method:'POST',headers,redirect:'error',signal:AbortSignal.timeout(10000),body:JSON.stringify({ref:'main',inputs,return_run_details:true})});
    if(result.status===204)return {code:202,requestId:key};
    if(result.status===200){const data=await result.json();if(Number.isSafeInteger(data.workflow_run_id)&&data.workflow_run_id>0)return {code:202,requestId:key,runId:data.workflow_run_id};}
  }catch{/* Provider may have accepted the request. Do not retry. */}
  return {code:409,error:'dispatch_outcome_unknown_check_actions',requestId:key};
}
module.exports={dispatch,dispatchReady,recentMfa};
