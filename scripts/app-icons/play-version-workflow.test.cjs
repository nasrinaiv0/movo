'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {resolveWorkflowVersion}=require('./play-version-preflight.cjs');
const now=1800000000;
function manual(extra={}){
 return {MOVO_MANUAL_PLAY_FLOOR:'31',MOVO_DISPATCH_CREATED_AT:new Date((now-60)*1000).toISOString(),GITHUB_RUN_ATTEMPT:'1',...extra};
}
test('manual run accepts one freshly verified history value and selects the next code',async()=>{
 assert.deepEqual(await resolveWorkflowVersion(manual(),now),{version:32,floor:31,verification:'operator-attested-dispatch'});
 assert.deepEqual(await resolveWorkflowVersion(manual({MOVO_MANUAL_PLAY_FLOOR:'0'}),now),{version:1,floor:0,verification:'operator-attested-dispatch'});
});
test('optional explicit requested code must be above the verified floor',async()=>{
 assert.equal((await resolveWorkflowVersion(manual({MOVO_ANDROID_VERSION_CODE:'35'}),now)).version,35);
 for(const v of ['31','30','0','032','1e2','2100000001'])assert.equal((await resolveWorkflowVersion(manual({MOVO_ANDROID_VERSION_CODE:v}),now)).error,'play_requested_version_invalid');
});
test('manual floor must be canonical and not exhausted; stale, future, rerun or absent run data fails',async()=>{
 for(const floor of ['-1','031','1e2','2100000000','2100000001',' 31','31\n'])assert.ok((await resolveWorkflowVersion(manual({MOVO_MANUAL_PLAY_FLOOR:floor}),now)).error);
 for(const e of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_RUN_ATTEMPT:''},{MOVO_DISPATCH_CREATED_AT:''},{MOVO_DISPATCH_CREATED_AT:new Date((now-86401)*1000).toISOString()},{MOVO_DISPATCH_CREATED_AT:new Date((now+1)*1000).toISOString()}])assert.ok((await resolveWorkflowVersion(manual(e),now)).error);
});
test('automated and artwork dispatches cannot substitute manual attestation',async()=>{
 for(const e of [{MOVO_EXPECTED_SOURCE_SHA:'abc'},{MOVO_BRANDING_SHA:'abc'}])assert.equal((await resolveWorkflowVersion(manual(e),now)).error,'play_manual_floor_not_allowed');
 assert.equal((await resolveWorkflowVersion({MOVO_EXPECTED_SOURCE_SHA:'abc',MOVO_ANDROID_VERSION_CODE:'32'},now)).error,'play_version_floor_missing');
 assert.deepEqual(await resolveWorkflowVersion({MOVO_EXPECTED_SOURCE_SHA:'abc',MOVO_PLAY_VERSION_FLOOR:'31',MOVO_PLAY_VERSION_VERIFIED_AT:String(now-60),MOVO_ANDROID_VERSION_CODE:'32'},now),{version:32,floor:31,verification:'manual'});
});
test('manually supplied history never overrides configured protected floor or a failed verifier',async()=>{
 const configured={MOVO_PLAY_VERSION_FLOOR:'40',MOVO_PLAY_VERSION_VERIFIED_AT:String(now-60)};
 assert.equal((await resolveWorkflowVersion(manual(configured),now)).error,'play_manual_floor_below_protected');
 assert.equal((await resolveWorkflowVersion(manual({...configured,MOVO_MANUAL_PLAY_FLOOR:'40'}),now)).version,41);
 assert.equal((await resolveWorkflowVersion(manual({MOVO_PLAY_VERIFY_MODE:'edit'}),now)).error,'play_version_floor_missing');
 assert.equal((await resolveWorkflowVersion(manual({MOVO_PLAY_EDIT_ID:'edit'}),now)).error,'play_verification_mode_invalid');
 assert.equal((await resolveWorkflowVersion(manual({...configured,MOVO_PLAY_VERSION_VERIFIED_AT:String(now-86401)}),now)).error,'play_version_baseline_stale');
});
test('omitted floor neither infers history nor uses the last built code',async()=>{
 assert.equal((await resolveWorkflowVersion({MOVO_ANDROID_VERSION_CODE:'32'},now)).error,'play_version_floor_missing');
});
