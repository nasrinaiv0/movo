'use strict';
const {resolvePlayFloor,validateRequestedVersion}=require('../../api/lib/play-version');
async function main(){
  const baseline=await resolvePlayFloor();
  if(baseline.error){
    console.error('::error::Google Play version preflight blocked: '+baseline.error+'. Check protected release configuration and verified Play history.');
    process.exitCode=1;
    return;
  }
  const version=validateRequestedVersion(process.env.MOVO_ANDROID_VERSION_CODE,baseline.floor);
  if(version===null){
    console.error('::error::Requested versionCode must exceed the verified floor and be within the Play limit.');
    process.exitCode=1;
    return;
  }
  console.log('Google Play version preflight passed ('+baseline.verification+'); floor='+baseline.floor+', requested='+version+'. No upload or publication performed.');
}
main().catch(()=>{console.error('::error::Google Play version preflight unavailable.');process.exitCode=1;});
