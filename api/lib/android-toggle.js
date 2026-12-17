'use strict';
const {createPublicKey,verify}=require('node:crypto');
const {dispatchReady,nextVersion,reserveAndDispatch,reservationMarker}=require('./branding-dispatch');
const {buildFloor}=require('./play-build-history');

const ISSUER='https://token.actions.githubusercontent.com';
const AUDIENCE='movo-android-aab-dispatch';
const REPO='nasrinaiv0/movo';
const REPO_ID='1416421136';
const OWNER_ID='328825426';
const ENVIRONMENT='google-play-dispatch';
const WORKFLOW='.github/workflows/movo-android-aab.yml';
const REF='refs/heads/main';
const ROOT='https://api.github.com/repos/'+REPO;
const COMMIT=/^[a-f0-9]{40}$/;
const ID=/^[1-9][0-9]{0,19}$/;
const SUBJECTS=new Set([
  'repo:'+REPO+':environment:'+ENVIRONMENT,
  'repo:nasrinaiv0@'+OWNER_ID+'/movo@'+REPO_ID+':environment:'+ENVIRONMENT
]);
const invalid=()=>Error('invalid_workflow_identity');
const decimalId=value=>typeof value==='string'&&ID.test(value);
function decode(raw){
  if(typeof raw!=='string'||!/^[A-Za-z0-9_-]+$/.test(raw))throw invalid();
  const decoded=Buffer.from(raw,'base64url');
  if(decoded.toString('base64url')!==raw)throw invalid();
  return decoded;
}
function object(raw){
  const v=JSON.parse(decode(raw).toString('utf8'));
  if(!v||typeof v!=='object'||Array.isArray(v))throw invalid();
  return v;
}
async function getJson(fetcher,url,options,max=1024*1024){
  const response=await fetcher(url,{...options,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!response.ok||!response.body)throw Error('provider_unavailable');
  const reader=response.body.getReader(),chunks=[];let total=0;
  try{
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      total+=value.byteLength;if(total>max){await reader.cancel();throw Error('provider_response_size');}
      chunks.push(Buffer.from(value));
    }
  }finally{reader.releaseLock();}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
// A GitHub job's signed identity is separate from the ordinary owner MFA path.
// No form data, user identity or arbitrary JWT header URL is trusted.
async function authorizeToggle(token,{env=process.env,now=Math.floor(Date.now()/1000),fetcher=fetch}={}){
  if(typeof token!=='string'||token.length>16000)throw invalid();
  const parts=token.split('.');if(parts.length!==3)throw invalid();
  const header=object(parts[0]),claims=object(parts[1]),signature=decode(parts[2]);
  if(header.alg!=='RS256'||typeof header.kid!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(header.kid)||
     header.crit!==undefined||header.jku!==undefined||header.jwk!==undefined||header.x5u!==undefined)throw invalid();
  const expected=env.MOVO_BRANDING_REVIEWED_SHA;
  if(!COMMIT.test(expected||'')||claims.iss!==ISSUER||claims.aud!==AUDIENCE||!SUBJECTS.has(claims.sub)||
     claims.repository!==REPO||claims.repository_id!==REPO_ID||claims.repository_owner_id!==OWNER_ID||
     claims.environment!==ENVIRONMENT||claims.ref!==REF||claims.event_name!=='workflow_dispatch'||
     claims.workflow_ref!==REPO+'/'+WORKFLOW+'@'+REF||claims.sha!==expected||claims.workflow_sha!==expected||
     claims.runner_environment!=='github-hosted'||claims.run_attempt!=='1'||!decimalId(claims.run_id)||!decimalId(claims.actor_id)||
     !Number.isSafeInteger(now)||![claims.iat,claims.nbf,claims.exp].every(Number.isSafeInteger)||
     claims.iat>now||claims.nbf>now||claims.exp<=now||claims.exp<=claims.iat||claims.exp-claims.iat>900||now-claims.iat>900||
     typeof claims.jti!=='string'||!claims.jti||claims.jti.length>128)throw invalid();
  const jwks=await getJson(fetcher,ISSUER+'/.well-known/jwks',{},128*1024);
  if(!Array.isArray(jwks?.keys)||jwks.keys.length>32)throw invalid();
  const keys=jwks.keys.filter(k=>k?.kid===header.kid);
  if(keys.length!==1)throw invalid();
  const jwk=keys[0];
  if(jwk.kty!=='RSA'||jwk.alg!=='RS256'||jwk.use!=='sig')throw invalid();
  const key=createPublicKey({key:jwk,format:'jwk'});
  if(key.asymmetricKeyType!=='rsa'||(key.asymmetricKeyDetails?.modulusLength||0)<2048||
     !verify('RSA-SHA256',Buffer.from(parts[0]+'.'+parts[1]),key,signature))throw invalid();
  return {source:expected,runId:claims.run_id,actorId:claims.actor_id};
}
async function dispatchToggle({token,openBucket,env=process.env,now=Math.floor(Date.now()/1000),fetcher=fetch,playFetcher=fetch,clock}){
  if(env.MOVO_ANDROID_TOGGLE_ENABLED!=='true'||!dispatchReady(env))return {code:503,error:'android_toggle_disabled'};
  let identity;
  try{identity=await authorizeToggle(token,{env,now,fetcher});}catch{return {code:403,error:'android_toggle_identity_denied'};}
  const {source,runId,actorId}=identity;
  const headers={Authorization:'Bearer '+env.MOVO_BRANDING_GITHUB_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'};
  const get=path=>getJson(fetcher,ROOT+'/actions/'+path,{headers},4*1024*1024);
  try{
    const main=await getJson(fetcher,ROOT+'/git/ref/heads/main',{headers});
    if(main?.object?.sha!==source)return {code:409,error:'reviewed_main_changed'};
    const run=await get('runs/'+runId);
    const created=Date.parse(run?.created_at)/1000;
    if(String(run?.id)!==runId||String(run.actor?.id)!==actorId||run.head_sha!==source||run.head_branch!=='main'||
       run.path!==WORKFLOW||run.event!=='workflow_dispatch'||run.run_attempt!==1||run.status!=='in_progress'||
       !Number.isSafeInteger(created)||created>now||now-created>86400)return {code:403,error:'android_toggle_run_denied'};
    const approvals=await get('runs/'+runId+'/approvals');
    if(!Array.isArray(approvals)||!approvals.some(r=>r?.state==='approved'&&Number.isSafeInteger(r.user?.id)&&
       String(r.user.id)!==actorId&&r.environments?.some(e=>e?.name===ENVIRONMENT)))
      return {code:403,error:'android_toggle_independent_review_required'};
    const history=await buildFloor(get);
    const bucket=await openBucket();
    const version=await nextVersion(bucket,env,now,playFetcher,clock,history);
    if(version.error)return {code:version.code,error:version.error};
    // A run may be submitted only once, even simultaneously or after an ambiguous
    // network outcome. Never delete a marker or automatically retry a dispatch.
    const actor='github-actions:'+actorId;
    const claim=await bucket.upload('toggle-dispatches/'+runId+'.png',reservationMarker(),{
      contentType:'image/png',upsert:false,metadata:{actor,source,runId,target:'android'}});
    if(claim.error)return {code:409,error:'android_toggle_run_consumed_or_storage_unavailable'};
    const result=await reserveAndDispatch({plan:{target:'android',sha:'',source,versionCode:version.versionCode},approved:null,actor,bucket,env,fetcher});
    if(result.code!==202)return result;
    return {code:202,versionCode:version.versionCode,...(result.runId?{runId:result.runId}:{})};
  }catch{return {code:503,error:'android_toggle_verification_unavailable'};}
}
module.exports={authorizeToggle,dispatchToggle};
