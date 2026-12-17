'use strict';
const MAX=2100000000;
const ROOT='https://api.github.com/repos/nasrinaiv0/movo';
const RESERVATION='https://movo.nasrinai.com/api/owner?view=branding_ci_dispatch';
const AUDIENCE='movo-android-aab-dispatch';
function integer(raw,min,max){
  if(typeof raw!=='string'||!/^[1-9][0-9]{0,9}$/.test(raw))return null;
  const n=Number(raw);return Number.isSafeInteger(n)&&n>=min&&n<=max?n:null;
}
const validRun=value=>Number.isSafeInteger(value)&&value>0;
const validVersion=value=>Number.isSafeInteger(value)&&value>=1&&value<=MAX;
async function getJson(response){
  if(!response.body)throw Error('dispatch_outcome_unknown');
  const reader=response.body.getReader(),chunks=[];let size=0;
  try{
    while(true){
      const {value,done}=await reader.read();if(done)break;
      size+=value.byteLength;if(size>65536){await reader.cancel();throw Error('dispatch_outcome_unknown');}
      chunks.push(Buffer.from(value));
    }
  }finally{reader.releaseLock();}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
async function request(fetcher,url,opts){
  return fetcher(url,{...opts,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});
}
async function runLauncher(mode,env=process.env,fetcher=fetch){
  if(!['test','play'].includes(mode)||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||
     env.GITHUB_REPOSITORY!=='nasrinaiv0/movo'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_RUN_ATTEMPT!=='1')
    throw Error('invalid_launcher_context');
  if(mode==='test'){
    // Test codes are independent, never reserve Play versions and never use signing keys.
    // Start after the verified historical test code 36; each fresh launcher increments.
    const run=integer(env.GITHUB_RUN_NUMBER,1,MAX-36);
    if(run===null||!env.GH_TOKEN)throw Error('invalid_test_configuration');
    const versionCode=run+36;
    try{
      const response=await request(fetcher,ROOT+'/actions/workflows/google-play-release.yml/dispatches',{
        method:'POST',headers:{Authorization:'Bearer '+env.GH_TOKEN,Accept:'application/vnd.github+json','Content-Type':'application/json','X-GitHub-Api-Version':'2022-11-28'},
        body:JSON.stringify({ref:'main',inputs:{version_code:String(versionCode),play_signing:false},return_run_details:true})});
      if(response.status===204)return {mode,versionCode};
      if(response.status===200){const data=await getJson(response);if(validRun(data.workflow_run_id))return {mode,versionCode,runId:data.workflow_run_id};}
    }catch{/* ambiguous, do not retry */}
    throw Error('dispatch_outcome_unknown');
  }
  let oidc;
  try{
    oidc=new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL);
    if(oidc.protocol!=='https:'||!(oidc.hostname==='actions.githubusercontent.com'||oidc.hostname.endsWith('.actions.githubusercontent.com'))||
       oidc.username||oidc.password||oidc.port||!env.ACTIONS_ID_TOKEN_REQUEST_TOKEN)throw Error();
    oidc.searchParams.set('audience',AUDIENCE);
  }catch{throw Error('invalid_oidc_configuration');}
  let identity;
  try{
    const response=await request(fetcher,oidc.toString(),{headers:{Authorization:'Bearer '+env.ACTIONS_ID_TOKEN_REQUEST_TOKEN,Accept:'application/json'}});
    if(!response.ok)throw Error();
    identity=(await getJson(response)).value;
    if(typeof identity!=='string'||!identity||identity.length>16000||/\s/.test(identity))throw Error();
  }catch{throw Error('oidc_unavailable');}
  try{
    const result=await request(fetcher,RESERVATION,{method:'POST',headers:{Authorization:'Bearer '+identity,Accept:'application/json','Content-Type':'application/json'},body:'{}'});
    if(result.status===202){
      const data=await getJson(result);
      if(validVersion(data.versionCode)&&(data.runId===undefined||validRun(data.runId)))
        return {mode,versionCode:data.versionCode,...(data.runId?{runId:data.runId}:{})};
    }
    // Avoid echoing attacker-controlled response text or credentials.
    if([400,403,503].includes(result.status))throw Error('release_held');
  }catch(e){if(e.message==='release_held')throw e;}
  throw Error('dispatch_outcome_unknown');
}
if(require.main===module){
  runLauncher(process.argv[2]).then(result=>{
    console.log('Dispatched '+result.mode+' AAB v'+result.versionCode+'. This is a build request, not a publication.');
    if(result.runId)console.log('Build: '+ROOT.replace('api.github.com/repos','github.com')+'/actions/runs/'+result.runId);
    console.log('Check the MOVO Google Play signed AAB (manual) workflow for the final artifact.');
  }).catch(e=>{
    const allowed=['invalid_launcher_context','invalid_test_configuration','invalid_oidc_configuration','oidc_unavailable','release_held','dispatch_outcome_unknown'];
    console.error('::error::'+(allowed.includes(e.message)?e.message:'launcher_failed')+'. Do not retry an ambiguous run. Check workflow history and reservations.');
    process.exitCode=1;
  });
}
module.exports={runLauncher};
