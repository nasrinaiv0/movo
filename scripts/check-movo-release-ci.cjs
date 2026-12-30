'use strict';

const REPO = '/repos/nasrinaiv0/movo';
const RUN_URL = 'https://github.com/nasrinaiv0/movo/actions/runs/';
// The iPhone and iPad run serially. Budget 60 minutes plus 15 for runner
// acquisition per device. Only the initial Linux checks opt into polling.
const INITIAL_CI_WAIT = Object.freeze({ retries: 75, pollMs: 120_000, runnerGracePolls: 3 });
const GITHUB_ACTIONS_INTEGRATION = 15368;
const CHECKS = [
  ['phase1-ci.yml', [['Automated verification']]],
  ['finance-tenant-isolation.yml', [['Isolated financial RPC regression (PostgreSQL 17.11)'], ['Isolated financial RPC regression (PostgreSQL 18)']]],
  ['ios-build.yml', [
    ['build-ios', 'Require both simulator families'],
    ['build-ios (iPhone)', 'Boot iPhone Simulator and launch MOVO', 'Assert actual MOVO native screens with XCTest'],
    ['build-ios (iPad)', 'Install and launch on iPad Simulator', 'Assert actual MOVO iPad screens with XCTest'],
  ]],
  ['android-build.yml', [['native-android', 'Compile debug, isolated auth-test and R8 release variants (unsigned)', 'Verify isolated Android auth-test APK']]],
];
const PROTECTED_CHECKS = CHECKS.slice(0, 2).flatMap(([, jobs]) => jobs.map(([name]) => name));

function requireEvidence(condition, message) {
  if (!condition) throw new Error(message);
}

async function readGitHub(path, token) {
  const response = await fetch(new URL(REPO + path, 'https://api.github.com'), {
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' },
    redirect: 'error', signal: AbortSignal.timeout(12000),
  });
  requireEvidence(response.ok, `GitHub returned HTTP ${response.status} while reading release evidence`);
  return response.json();
}

async function checkReleaseEnvironment(token, name) {
  requireEvidence(['movo-release-verification', 'apple-app-store-release', 'google-play-release'].includes(name), 'Unknown release environment');
  const path = '/environments/' + name;
  const environment = await readGitHub(path, token);
  const policy = environment.deployment_branch_policy;
  const review = environment.protection_rules?.find(rule => rule.type === 'required_reviewers');
  // Store workflows separately verify metadata and signing identities. GitHub reviewers
  // are optional, but an existing reviewer policy must prevent self-review.
  const solo = !review
    && environment.protection_rules?.some(rule => rule.type === 'branch_policy');
  const independent = review?.prevent_self_review === true
    && Array.isArray(review.reviewers) && review.reviewers.length > 0;
  requireEvidence(environment.can_admins_bypass === false && (solo || independent)
    && policy?.protected_branches === false && policy.custom_branch_policies === true,
    `Check the release environment ${name} in Settings → Environments. Disable administrator bypass, select only the main branch and prevent self-review if reviewers are configured.`);
  const { total_count: count, branch_policies: branches } = await readGitHub(path + '/deployment-branch-policies', token);
  requireEvidence(count === 1 && branches?.length === 1 && branches[0].type === 'branch' && branches[0].name === 'main',
    'The release environment must allow only the main branch');
}

async function checkReleaseCI(sha, token, environment = 'movo-release-verification', {
  retries = 0, pollMs = 60_000, runnerGracePolls = 0, wait = require('node:timers/promises').setTimeout,
} = {}) {
  // A waiting release can see the failed aggregate just before an operator
  // retries an unassigned Mac. Spend part of the existing budget on that gap.
  let waitingForSimulator;
  let graceUsed = 0;
  for (let attempt = 0; ; attempt++) {
    const recoveryRun = attempt < retries && graceUsed < runnerGracePolls ? waitingForSimulator : undefined;
    const results = await inspectReleaseCI(sha, token, environment, recoveryRun);
    const pending = results.filter(result => result.pending).map(result => result.pending);
    if (!pending.length) return results;
    const simulator = results.find(result => result.simulatorRun);
    waitingForSimulator = simulator?.simulatorRun;
    if (simulator?.unassigned) {
      graceUsed++;
      console.warn('::warning::No Mac assigned. Re-run the unassigned simulator job now. This release is still waiting. ' + simulator.unassigned);
    }
    requireEvidence(attempt < retries, `CI still pending for ${sha} — ${pending.join(', ')}. All checks must finish successfully.`);
    console.log(`Waiting for ${pending.join(', ')} on ${sha} (${attempt + 1}/${retries})`);
    await wait(pollMs);
  }
}

// A retry can keep the request pending, never authorize a build. Require the
// exact failed aggregate and a complete accounting of both simulator jobs.
async function simulatorFailure(run, sha, token, jobs) {
  // A retry can replace the latest jobs between the workflow and job reads.
  // Diagnose only the attempt that returned the failure. Success still needs
  // the current run and its latest jobs on the next complete inspection.
  const { id: runId, run_attempt: attempt } = run;
  if (!Number.isSafeInteger(attempt) || attempt < 1) return {};
  const { jobs: completed } = await readGitHub(`/actions/runs/${runId}/attempts/${attempt}/jobs?per_page=100`, token);
  if (!Array.isArray(completed) || completed.some(job => job.run_attempt !== attempt)) return {};
  const details = [];
  const unassigned = [];
  let onlyCapacity = true;
  for (const [name, ...steps] of jobs) {
    const matches = completed.filter(item => item.head_sha === sha && item.name === name);
    const job = matches[0];
    if (matches.length !== 1 || job?.status !== 'completed') {
      onlyCapacity = false;
      continue;
    }
    if (name === 'build-ios') {
      onlyCapacity &&= job.conclusion === 'failure' &&
        job.steps?.some(step => step.name === steps[0] && step.conclusion === 'failure');
      continue;
    }
    if (job.conclusion === 'success' && steps.every(step =>
      job.steps?.some(s => s.name === step && s.conclusion === 'success'))) continue;
    if (!Number.isSafeInteger(job.id) || job.id <= 0) {
      onlyCapacity = false;
      continue;
    }
    const link = RUN_URL + runId + '/job/' + job.id + ' — ' + name;
    if (job.conclusion === 'cancelled' && job.runner_id === 0 && !job.runner_name && Array.isArray(job.steps) && !job.steps.length) {
      unassigned.push(link);
      details.push(link + ' had no runner. Re-run that simulator job. Once both devices pass, start a fresh release on reviewed main.');
      continue;
    }
    onlyCapacity = false;
    if (job.conclusion === 'failure') {
      const failed = steps.find(step => job.steps?.some(s => s.name === step && s.conclusion === 'failure'));
      details.push(link + ' failed' + (failed ? ' at ' + failed : '') + '. Inspect the simulator log before starting a fresh release.');
    }
  }
  return { detail: details.join(' '), retry: onlyCapacity && unassigned.length ? unassigned.join(', ') : '' };
}

async function inspectReleaseCI(sha, token, environment, recoveryRun) {
  requireEvidence(/^[0-9a-f]{40}$/.test(sha ?? '') && token, 'Supply the full MOVO release SHA and a read-only GitHub token');
  const [branch, rules] = await Promise.all([
    readGitHub('/branches/main', token),
    readGitHub('/rules/branches/main', token),
  ]);
  requireEvidence(branch.commit?.sha === sha, 'Approved SHA is no longer the head of main');
  requireEvidence(branch.protected === true && Array.isArray(rules) && rules.some(rule => {
    const count = rule.parameters?.required_approving_review_count;
    return rule.type === 'pull_request' && Number.isInteger(count) && count >= 0;
  }), 'Main lacks the required pull request policy');
  const required = new Set(rules.filter(rule => rule.type === 'required_status_checks' && rule.parameters?.strict_required_status_checks_policy === true)
    .flatMap(rule => (rule.parameters.required_status_checks ?? []).filter(check => check.integration_id === GITHUB_ACTIONS_INTEGRATION).map(check => check.context)));
  requireEvidence(PROTECTED_CHECKS.every(name => required.has(name)), 'Main lacks the required up-to-date web and finance checks');

  await checkReleaseEnvironment(token, environment);
  if (environment === 'google-play-release' || environment === 'apple-app-store-release') {
    await checkMergedMainPR(sha, token);
  }

  const query = new URLSearchParams({ branch: 'main', head_sha: sha, per_page: '20' });
  return Promise.all(CHECKS.map(async ([workflow, jobs]) => {
    const { workflow_runs: runs } = await readGitHub(`/actions/workflows/${workflow}/runs?${query}`, token);
    const run = runs?.find(candidate => candidate.head_branch === 'main' && candidate.head_sha === sha
      && candidate.path === `.github/workflows/${workflow}` && ['push', 'workflow_dispatch'].includes(candidate.event));
    requireEvidence(Number.isSafeInteger(run?.id) && run.id > 0,
      `Latest exact-main ${workflow} run missing for ${sha}`);
    const url = RUN_URL + run.id;
    if (run.conclusion === null
        && ['queued', 'in_progress', 'pending', 'requested'].includes(run.status)) {
      const pending = `${workflow} (${run.status}) ${url}`;
      return workflow === 'ios-build.yml' && run.event === 'push' ? { pending, simulatorRun: run.id } : { pending };
    }
    if (run.status !== 'completed' || run.conclusion !== 'success') {
      const { detail, retry } = workflow === 'ios-build.yml' && run.status === 'completed'
        ? await simulatorFailure(run, sha, token, jobs).catch(() => ({})) : {};
      if (retry && run.event === 'push' && run.id === recoveryRun && run.conclusion === 'failure') {
        return { pending: 'iOS simulator retry ' + url, simulatorRun: run.id, unassigned: retry };
      }
      const failure = Error(`Latest exact-main ${workflow} run must finish successfully. Received ${run.conclusion || run.status} — ${url}`
        + (detail ? '. ' + detail : ''));
      if (detail) failure.simulatorDetail = detail;
      throw failure;
    }
    const { jobs: completed } = await readGitHub(`/actions/runs/${run.id}/jobs?filter=latest&per_page=100`, token);
    for (const [name, ...steps] of jobs) {
      const job = completed?.find(candidate => candidate.name === name && candidate.head_sha === sha);
      requireEvidence(job?.status === 'completed' && job.conclusion === 'success', `${workflow} is missing successful job ${name}`);
      requireEvidence(Number.isSafeInteger(run.run_attempt) && run.run_attempt > 0 && job.run_attempt === run.run_attempt,
        `${workflow} has inconsistent attempt data for ${name}. Verify the latest job before signing.`);
      for (const step of steps) {
        requireEvidence(job.steps?.some(candidate => candidate.name === step && candidate.conclusion === 'success'), `${workflow} is missing successful step ${step}`);
      }
    }
    return url;
  }));
}

async function checkMergedMainPR(sha, token) {
  const pulls = await readGitHub('/commits/' + sha + '/pulls', token);
  requireEvidence(pulls.some(pr => pr.merged_at && pr.merge_commit_sha === sha
    && pr.base?.ref === 'main' && pr.base.repo?.full_name === 'nasrinaiv0/movo'),
  'Require a merged MOVO pull request for this main SHA.');
}

function checkReleaseCommand([sha, environment, flag], token) {
  const wait = flag === '--wait' && ['google-play-release', 'apple-app-store-release'].includes(environment);
  return checkReleaseCI(sha, token, environment, wait ? INITIAL_CI_WAIT : {});
}

module.exports = { checkReleaseCI, checkMergedMainPR, checkReleaseCommand, INITIAL_CI_WAIT };

if (require.main === module) {
  checkReleaseCommand(process.argv.slice(2), process.env.MOVO_GITHUB_RELEASE_TOKEN).then(runs => {
    for (const run of runs) console.log(`- ${run}`);
  }).catch(error => {
    process.exitCode = 1;
    console.error(`Release CI verification failed: ${error.message}`);
    if (error.simulatorDetail && process.env.GITHUB_STEP_SUMMARY) {
      require('node:fs').appendFileSync(process.env.GITHUB_STEP_SUMMARY,
        '### Release blocked by iOS Simulator\n\n' + error.simulatorDetail + '\n');
    }
  });
}
