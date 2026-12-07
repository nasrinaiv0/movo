'use strict';
const {createPrivateKey,sign}=require('node:crypto');
const MAX_VERSION=2100000000;
const TOKEN_URL='https://oauth2.googleapis.com/token';
const SCOPE='https://www.googleapis.com/auth/androidpublisher';
const ROOT='https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.nasrinai.movo/edits/';
const unixNow=()=>Math.floor(Date.now()/1000);
const decimal=(raw,min,max)=>{
  if(typeof raw!=='string'||!/^(0|[1-9][0-9]{0,11})$/.test(raw))return null;
  const value=Number(raw);
  return Number.isSafeInteger(value)&&String(value)===raw&&value>=min&&value<=max?value:null;
};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
function manualBaseline(env,now){
  const floor=decimal(env.MOVO_PLAY_VERSION_FLOOR,0,MAX_VERSION);
  if(floor===null)return {error:'play_version_floor_missing'};
  const verifiedAt=decimal(env.MOVO_PLAY_VERSION_VERIFIED_AT,1,999999999999);
  if(verifiedAt===null)return {error:'play_version_timestamp_missing'};
  if(!Number.isSafeInteger(now)||verifiedAt>now||now-verifiedAt>86400)return {error:'play_version_baseline_stale'};
  return {floor,verifiedAt};
}
function credentials(env){
  const raw=env.MOVO_PLAY_VERIFIER_SERVICE_ACCOUNT_JSON;
  if(typeof raw!=='string'||!raw||raw.length>24000)throw Error('configuration');
  const data=JSON.parse(raw);
  if(!object(data)||data.type!=='service_account'||typeof data.client_email!=='string'||data.client_email.length>254||
     !/^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+\.iam\.gserviceaccount\.com$/.test(data.client_email)||
     data.token_uri!==TOKEN_URL||typeof data.private_key!=='string')throw Error('configuration');
  const key=createPrivateKey(data.private_key);
  if(key.asymmetricKeyType!=='rsa'||(key.asymmetricKeyDetails?.modulusLength||0)<2048)throw Error('configuration');
  return {email:data.client_email,key};
}
function configurationStatus(env=process.env,now=unixNow()){
  const mode=env.MOVO_PLAY_VERIFY_MODE||'manual';
  if(!['manual','edit'].includes(mode)||(mode==='manual'&&(env.MOVO_PLAY_EDIT_ID||env.MOVO_PLAY_VERIFIER_SERVICE_ACCOUNT_JSON)))return {mode:'invalid',error:'play_verification_mode_invalid'};
  const baseline=manualBaseline(env,now);
  if(baseline.error)return {mode,...baseline};
  if(mode==='edit'){
    const id=env.MOVO_PLAY_EDIT_ID;
    if(typeof id!=='string'||id.length>128||!/^[A-Za-z0-9_-]+$/.test(id)||id.trim()!==id)return {mode,error:'play_edit_id_missing'};
    try{credentials(env);}catch{return {mode,error:'play_verifier_credentials_invalid'};}
  }
  return {mode,configured:true,...baseline};
}
function validateRequestedVersion(raw,floor){
  if(!Number.isSafeInteger(floor)||floor<0||floor>=MAX_VERSION)return null;
  return decimal(raw,floor+1,MAX_VERSION);
}
async function json(fetcher,url,options,signal,maxBytes){
  const response=await fetcher(url,{...options,signal,redirect:'error',cache:'no-store'});
  if(!response.ok||!response.body)throw Error('provider_response');
  const reader=response.body.getReader(),chunks=[];
  let length=0;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      length+=value.byteLength;
      if(length>maxBytes){await reader.cancel();throw Error('provider_response_size');}
      chunks.push(Buffer.from(value));
    }
  }finally{reader.releaseLock();}
  const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(!object(body))throw Error('provider_response');
  return body;
}
async function accessToken(env,now,fetcher,signal){
  const {email,key}=credentials(env);
  const enc=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
  const unsigned=enc({alg:'RS256',typ:'JWT'})+'.'+enc({iss:email,scope:SCOPE,aud:TOKEN_URL,iat:now,exp:now+300});
  const assertion=unsigned+'.'+sign('RSA-SHA256',Buffer.from(unsigned),key).toString('base64url');
  const token=await json(fetcher,TOKEN_URL,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion}).toString()},signal,65536);
  if(typeof token.access_token!=='string'||!/^[A-Za-z0-9._~-]{1,8192}$/.test(token.access_token)||token.token_type?.toLowerCase()!=='bearer'||
     !Number.isSafeInteger(token.expires_in)||token.expires_in<60||token.expires_in>3600)throw Error('provider_token');
  return token.access_token;
}
function list(body,field,kind){
  if(body.kind!==kind||body.nextPageToken!==undefined||!Array.isArray(body[field]))throw Error('provider_list');
  return body[field];
}
function numericVersion(value){
  if(!Number.isSafeInteger(value)||value<1||value>MAX_VERSION)throw Error('provider_version');
  return value;
}
function trackVersion(value){
  const code=decimal(value,1,MAX_VERSION);
  if(code===null)throw Error('provider_version');
  return code;
}
async function resolvePlayFloor(env=process.env,now=unixNow(),fetcher=fetch,clock=unixNow){
  const config=configurationStatus(env,now);
  if(config.error)return {error:config.error};
  const {floor,verifiedAt,mode}=config;
  if(mode==='manual')return {floor,verifiedAt,verification:'manual'};
  // Never create, mutate, validate, commit, or delete a Play edit. An
  // administrator-provided edit is a snapshot, not an all-history ledger.
  const signal=AbortSignal.timeout(15000);
  let token;
  try{token=await accessToken(env,now,fetcher,signal);}catch{return {error:'play_verifier_auth_failed'};}
  const id=env.MOVO_PLAY_EDIT_ID,base=ROOT+encodeURIComponent(id);
  const get=suffix=>json(fetcher,base+suffix,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'}},signal,4*1024*1024);
  const checkEdit=(edit,at)=>{
    const expiry=decimal(edit.expiryTimeSeconds,1,999999999999);
    if(edit.id!==id||expiry===null||expiry<=at+30)throw Error('provider_edit');
    return expiry;
  };
  try{
    const expiry=checkEdit(await get(''),now);
    const [bundles,apks,tracks]=await Promise.all([get('/bundles'),get('/apks'),get('/tracks')]);
    let observedFloor=0;
    for(const item of list(bundles,'bundles','androidpublisher#bundlesListResponse'))observedFloor=Math.max(observedFloor,numericVersion(item?.versionCode));
    for(const item of list(apks,'apks','androidpublisher#apksListResponse'))observedFloor=Math.max(observedFloor,numericVersion(item?.versionCode));
    for(const track of list(tracks,'tracks','androidpublisher#tracksListResponse')){
      if(!object(track)||typeof track.track!=='string'||!track.track||!Array.isArray(track.releases??[]))throw Error('provider_track');
      for(const release of track.releases??[]){
        if(!object(release)||!Array.isArray(release.versionCodes))throw Error('provider_release');
        for(const version of release.versionCodes)observedFloor=Math.max(observedFloor,trackVersion(version));
      }
    }
    const finalEdit=await get(''),finishedAt=clock();
    if(!Number.isSafeInteger(finishedAt)||finishedAt<now||finishedAt-now>30||finishedAt-verifiedAt>86400||
       checkEdit(finalEdit,finishedAt)!==expiry)throw Error('provider_edit_changed');
    return {floor:Math.max(floor,observedFloor),verifiedAt:finishedAt,verification:'edit',historicalFloor:floor,observedFloor};
  }catch{return {error:'play_snapshot_unavailable'};}
}
module.exports={MAX_VERSION,manualBaseline,configurationStatus,resolvePlayFloor,validateRequestedVersion};
