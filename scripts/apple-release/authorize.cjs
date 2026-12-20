'use strict';
const fs = require('node:fs');

async function authorize(env, request=fetch) {
  const name='apple-app-store-release';
  const run=env.GITHUB_RUN_ID;
  if (!/^[1-9][0-9]*$/.test(run) || !/^[1-9][0-9]*$/.test(env.OWNER_ID) ||
      env.GITHUB_RUN_ATTEMPT !== '1' || env.GITHUB_REF !== 'refs/heads/main' ||
      env.GITHUB_REPOSITORY !== 'nasrinaiv0/movo' || env.GITHUB_EVENT_NAME !== 'workflow_dispatch') return false;
  async function read(path) {
    const r=await request('https://api.github.com/repos/nasrinaiv0/movo/'+path,{
      headers:{Authorization:'Bearer '+env.MOVO_GITHUB_RELEASE_TOKEN},redirect:'error',signal:AbortSignal.timeout(15000)});
    if (!r.ok) throw Error('Approval unavailable');
    return r.json();
  }
  const policy=await read('environments/'+name);
  const branches=await read('environments/'+name+'/deployment-branch-policies');
  const approvals=await read('actions/runs/'+run+'/approvals');
  return policy.can_admins_bypass===false && policy.deployment_branch_policy?.custom_branch_policies===true &&
    policy.deployment_branch_policy.protected_branches===false && branches.total_count===1 &&
    branches.branch_policies.length===1 && branches.branch_policies[0].name==='main' && branches.branch_policies[0].type==='branch' &&
    policy.protection_rules.some(r=>r.type==='required_reviewers' && r.prevent_self_review===true &&
      r.reviewers.some(u=>u.type==='User' && String(u.reviewer.id)===env.OWNER_ID)) &&
    // Both sequential jobs use the same environment. One review can only authorize the build.
    approvals.filter(a=>a.state==='approved' && String(a.user.id)===env.OWNER_ID &&
      a.environments.some(e=>e.name===name && e.id===policy.id)).length >= 2;
}
if (require.main===module) authorize(process.env).then(ok=>{
  if (!ok) throw Error();
  fs.appendFileSync(process.env.GITHUB_OUTPUT,'authorized='+process.env.GITHUB_RUN_ID+'\n');
}).catch(()=>{console.error('TestFlight held. In apple-app-store-release check MOVO_TESTFLIGHT_OWNER_ID, main-only access, disabled bypass, prevented self-review and owner approvals for both jobs.');process.exitCode=1;});
module.exports={authorize};
