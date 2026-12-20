'use strict';
const fs = require('node:fs');

const ENVIRONMENT = 'apple-testflight';
const numeric = value => typeof value === 'string' && /^[1-9][0-9]*$/.test(value);
const validId = value => Number.isSafeInteger(value) && value > 0;

// Return only fixed guidance. Neither the GitHub responses nor the dispatch
// values, reviewer identities, exceptions or tokens belong in release logs.
async function holdReason(env, request = fetch) {
  const run = env.GITHUB_RUN_ID;
  if (!numeric(run) || env.GITHUB_RUN_ATTEMPT !== '1' ||
      env.GITHUB_REF !== 'refs/heads/main' || env.GITHUB_REPOSITORY !== 'nasrinaiv0/movo' ||
      env.GITHUB_EVENT_NAME !== 'workflow_dispatch') {
    return 'Use a fresh authorized dispatch of reviewed main in nasrinaiv0/movo.';
  }
  if (!env.OWNER_ID) return 'Set MOVO_TESTFLIGHT_OWNER_ID in the apple-testflight environment variables. The job received an empty value.';
  if (!numeric(env.OWNER_ID)) return 'MOVO_TESTFLIGHT_OWNER_ID must be the numeric GitHub user ID of the individual owner.';
  async function read(path) {
    try {
      const response = await request('https://api.github.com/repos/nasrinaiv0/movo/' + path, {
        headers: {Authorization: 'Bearer ' + env.MOVO_GITHUB_RELEASE_TOKEN},
        redirect: 'error', signal: AbortSignal.timeout(15000),
      });
      if (response.ok) return await response.json();
    } catch {
      // Fall through to the endpoint-specific, safe diagnostic.
    }
    return null;
  }
  const policy = await read('environments/' + ENVIRONMENT);
  if (!validId(policy?.id)) return 'Could not verify the apple-testflight environment. Check its existence and GitHub Actions read access.';
  if (policy.can_admins_bypass !== false) return 'Disable administrator bypass on apple-testflight.';
  if (policy.deployment_branch_policy?.custom_branch_policies !== true ||
      policy.deployment_branch_policy.protected_branches !== false) {
    return 'Use selected branches and tags on apple-testflight, restricted to the main branch alone.';
  }
  if (!Array.isArray(policy.protection_rules) || !policy.protection_rules.some(rule =>
    rule?.type === 'required_reviewers' && Array.isArray(rule.reviewers) &&
    rule.reviewers.some(user => user?.type === 'User' && validId(user.reviewer?.id) &&
      String(user.reviewer.id) === env.OWNER_ID))) {
    return 'Require the configured owner as an individual reviewer on apple-testflight.';
  }
  const branches = await read('environments/' + ENVIRONMENT + '/deployment-branch-policies');
  if (!Array.isArray(branches?.branch_policies)) return 'Could not verify apple-testflight deployment branch policies. Check GitHub Actions read access.';
  if (branches.total_count !== 1 || branches.branch_policies.length !== 1 ||
      branches.branch_policies[0]?.name !== 'main' || branches.branch_policies[0]?.type !== 'branch') {
    return 'Allow exactly the main branch and no tags on apple-testflight.';
  }
  const approvals = await read('actions/runs/' + run + '/approvals');
  if (!Array.isArray(approvals)) return 'Could not read deployment approvals for this run. Check GitHub Actions read access.';
  const matches = entry => validId(entry?.user?.id) && String(entry.user.id) === env.OWNER_ID &&
    Array.isArray(entry.environments) && entry.environments.some(e => e?.name === ENVIRONMENT && e.id === policy.id);
  if (approvals.some(a => a?.state === 'rejected' && matches(a))) return 'The owner rejected apple-testflight delivery for this run.';
  if (!approvals.some(a => a?.state === 'approved' && matches(a))) return 'No matching owner approval for apple-testflight on this exact run.';
  return null;
}

async function authorize(env, request) {
  return (await holdReason(env, request)) === null;
}

async function main(env, request) {
  const reason = await holdReason(env, request);
  if (reason !== null) {
    const summary = 'TestFlight held. ' + reason + ' The upload step has not started.';
    console.error(summary);
    if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, summary + '\n');
    return 1;
  }
  fs.appendFileSync(env.GITHUB_OUTPUT, 'authorized=' + env.GITHUB_RUN_ID + '\n');
  return 0;
}
if (require.main === module) main(process.env).then(code => { process.exitCode = code; }).catch(() => {
  console.error('TestFlight held. Unable to complete the protected approval check.');
  process.exitCode = 1;
});
module.exports = {authorize, holdReason, main};
