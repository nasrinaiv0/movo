'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { load, JSON_SCHEMA } = require('js-yaml');
const { checkReleaseCI, checkReleaseCommand, INITIAL_CI_WAIT } = require('./check-movo-release-ci.cjs');

const SHA = 'a'.repeat(40);
const TOKEN = 'fixture-actions-reader';
const financeJobs = ['Isolated financial RPC regression (PostgreSQL 17.11)', 'Isolated financial RPC regression (PostgreSQL 18)'];

const workflowFor = filename => load(
  readFileSync(path.join(__dirname, '../.github/workflows', filename), 'utf8'),
  { schema: JSON_SCHEMA },
);

test('workflows pin external actions and do not leave checkout credentials for later steps', () => {
  const directory = path.join(__dirname, '../.github/workflows');
  const files = readdirSync(directory).filter(file => /\.ya?ml$/.test(file));
  const issues = [];
  for (const file of files) {
    for (const [jobId, job] of Object.entries(workflowFor(file).jobs)) {
      for (const step of [job, ...(job.steps || [])]) {
        const action = step.uses;
        if (!action || action.startsWith('./')) continue;
        if (!/@[0-9a-f]{40}$/.test(action)) issues.push(file + ' / ' + jobId + ' needs a fixed revision for ' + action);
        if (action.startsWith('actions/checkout@') && step.with?.['persist-credentials'] !== false) {
          issues.push(file + ' / ' + jobId + ' must discard checkout credentials');
        }
      }
    }
  }
  assert.deepEqual(issues, []);
});

test('the sandbox source bundle needs only repository read permission', () => {
  const workflow = workflowFor('movo-sandbox-source.yml');
  const job = workflow.jobs['package-source'];
  assert.deepEqual(job.permissions ?? workflow.permissions, { contents: 'read' });
});

test('a push of any exact main revision schedules both native release checks', () => {
  for (const filename of ['android-build.yml', 'ios-build.yml']) {
    assert.deepEqual(workflowFor(filename).on.push, { branches: ['main'] }, filename);
  }
});

test('the isolated Android APK is verified on a push and on manual release verification', () => {
  const workflow = workflowFor('android-build.yml');
  const steps = workflow.jobs['native-android'].steps;
  const isolation = steps.find(step => step.name === 'Verify isolated Android auth-test APK');
  assert.ok(isolation, 'the release verifier requires the APK isolation step');
  assert.equal(isolation.if, undefined, 'APK isolation must not be restricted to pull requests');
  const upload = steps.find(step => step.name === 'Upload isolated auth-test APK (not a Play release)');
  assert.equal(upload?.if, "github.event_name == 'pull_request'", 'diagnostic APK publication stays scoped to PRs');
});

function job(name, steps = []) {
  return { name, head_sha: SHA, status: 'completed', conclusion: 'success', steps: steps.map(name => ({ name, conclusion: 'success' })) };
}

function fixture(t) {
  const views = new Map([
    ['/branches/main', { protected: true, commit: { sha: SHA } }],
    ['/environments/movo-release-verification', {
      can_admins_bypass: false,
      deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
      protection_rules: [{ type: 'required_reviewers', prevent_self_review: true, reviewers: [{ type: 'User' }] }],
    }],
    ['/environments/movo-release-verification/deployment-branch-policies', {
      total_count: 1, branch_policies: [{ name: 'main', type: 'branch' }],
    }],
    ['/rules/branches/main', [
      { type: 'pull_request', parameters: { required_approving_review_count: 1 } },
      { type: 'required_status_checks', parameters: { strict_required_status_checks_policy: true, required_status_checks: ['Automated verification', ...financeJobs].map(context => ({ context, integration_id: 15368 })) } },
    ]],
  ]);
  const workflows = new Map([
    ['phase1-ci.yml', [job('Automated verification')]],
    ['finance-tenant-isolation.yml', financeJobs.map(name => job(name))],
    ['ios-build.yml', [
      job('build-ios', ['Require both simulator families']),
      job('build-ios (iPhone)', ['Boot iPhone Simulator and launch MOVO', 'Assert actual MOVO native screens with XCTest']),
      job('build-ios (iPad)', ['Install and launch on iPad Simulator', 'Assert actual MOVO iPad screens with XCTest']),
    ]],
    ['android-build.yml', [job('native-android', ['Compile debug, isolated auth-test and R8 release variants (unsigned)', 'Verify isolated Android auth-test APK'])]],
  ]);
  let id = 1;
  for (const [filename, jobs] of workflows) {
    views.set(`/actions/workflows/${filename}/runs`, { workflow_runs: [
      { id, run_attempt: 1, path: `.github/workflows/${filename}`, head_sha: SHA, head_branch: 'main', event: 'push', status: 'completed', conclusion: 'success' },
    ] });
    views.set(`/actions/runs/${id}/jobs`, { jobs: jobs.map(row => ({ ...row, run_attempt: 1 })) });
    views.set(`/actions/runs/${id}/attempts/1/jobs`, views.get(`/actions/runs/${id}/jobs`));
    id += 1;
  }
  const requests = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.origin, 'https://api.github.com');
    assert.equal(options.headers.Authorization, `Bearer ${TOKEN}`);
    assert.equal(options.redirect, 'error');
    if (url.pathname.includes('/actions/workflows/')) {
      assert.equal(url.searchParams.get('head_sha'), SHA);
      assert.equal(url.searchParams.get('branch'), 'main');
    }
    const prefix = '/repos/nasrinaiv0/movo';
    assert.ok(url.pathname.startsWith(prefix));
    const view = views.get(url.pathname.slice(prefix.length));
    assert.ok(view, url.pathname);
    return Response.json(view);
  });
  return { views, requests };
}

test('accepts only protected exact-main CI with actual native acceptance steps', async t => {
  const { requests } = fixture(t);
  assert.deepEqual(await checkReleaseCI(SHA, TOKEN), [1, 2, 3, 4].map(id => `https://github.com/nasrinaiv0/movo/actions/runs/${id}`));
  assert.equal(requests.mock.callCount(), 12);
});

test('refuses stale approvals without looking for release runs', async t => {
  const { views, requests } = fixture(t);
  views.get('/branches/main').commit.sha = 'b'.repeat(40);
  await assert.rejects(checkReleaseCI(SHA, TOKEN), /no longer the head of main/);
  assert.equal(requests.mock.callCount(), 2);
});

test('solo verification still requires an effective PR rule and main-only credential access', async t => {
  const { views } = fixture(t);
  const env = views.get('/environments/movo-release-verification');
  const rules = views.get('/rules/branches/main');
  rules[0].parameters.required_approving_review_count = 0;
  await checkReleaseCI(SHA, TOKEN);
  env.protection_rules = [{ type: 'branch_policy' }];
  assert.equal((await checkReleaseCI(SHA, TOKEN)).length, 4);
  env.can_admins_bypass = true;
  await assert.rejects(checkReleaseCI(SHA, TOKEN), /release environment/);
  env.can_admins_bypass = false;
  views.get('/environments/movo-release-verification/deployment-branch-policies').branch_policies[0].type = 'tag';
  await assert.rejects(checkReleaseCI(SHA, TOKEN), /only the main branch/);
});

test('refuses missing PR rules or inactive status requirements', async t => {
  const { views } = fixture(t);
  const rules = views.get('/rules/branches/main');
  rules[1].parameters.strict_required_status_checks_policy = false;
  await assert.rejects(checkReleaseCI(SHA, TOKEN), /required up-to-date/);
  rules[1].parameters.strict_required_status_checks_policy = true;
  rules[1].parameters.required_status_checks[0].integration_id = 12;
  await assert.rejects(checkReleaseCI(SHA, TOKEN), /required up-to-date/);
  rules[1].parameters.required_status_checks[0].integration_id = 15368;
  for (const count of [undefined, -1, null, '0']) {
    rules[0].parameters.required_approving_review_count = count;
    await assert.rejects(checkReleaseCI(SHA, TOKEN), /pull request/);
  }
  rules.shift();
  await assert.rejects(checkReleaseCI(SHA, TOKEN), /pull request/);
});

test('an older success cannot override a failed latest exact-main run', async t => {
  const { views } = fixture(t);
  const { workflow_runs: runs } = views.get('/actions/workflows/ios-build.yml/runs');
  runs.unshift({ ...runs[0], id: 5, conclusion: 'failure' });
  await assert.rejects(checkReleaseCI(SHA, TOKEN), /Latest exact-main ios-build.yml run/);
});

test('release CI distinguishes an unassigned iPad from a failed XCTest and still blocks both', async t => {
  const { views, env } = playFixture(t);
  const run = views.get('/actions/workflows/ios-build.yml/runs').workflow_runs[0];
  const [gate, , ipad] = views.get('/actions/runs/3/jobs').jobs;
  run.conclusion = gate.conclusion = 'failure';
  const steps = ipad.steps;
  Object.assign(ipad, { id: 44, runner_id: 0, runner_name: '', steps: [], conclusion: 'cancelled' });
  const check = () => checkReleaseCI(SHA, TOKEN, env, { retries: 1, wait: assert.fail });
  await assert.rejects(check(), error => {
    assert.match(error.message, /actions\/runs\/3\/job\/44.*iPad.*no runner.*fresh/i);
    assert.match(error.simulatorDetail, /actions\/runs\/3\/job\/44.*iPad.*no runner.*fresh/i);
    return true;
  });
  ipad.head_sha = 'b'.repeat(40);
  await assert.rejects(check(), e => /ios-build.yml/.test(e.message) && !/no runner/i.test(e.message));
  Object.assign(ipad, { head_sha: SHA, runner_id: 9, steps });
  await assert.rejects(check(), e => /ios-build.yml/.test(e.message) && !e.simulatorDetail);
  ipad.conclusion = 'failure';
  steps[1].conclusion = 'failure';
  await assert.rejects(check(), e => /Assert actual MOVO iPad screens with XCTest/.test(e.message) && !/no runner/i.test(e.message));
  views.delete('/actions/runs/3/attempts/1/jobs');
  await assert.rejects(check(), /Latest exact-main ios-build.yml run.*failure.*actions\/runs\/3/);
});

test('a green pull request run or a run on another commit does not admit main', async t => {
  const { views } = fixture(t);
  const { workflow_runs: runs } = views.get('/actions/workflows/android-build.yml/runs');
  runs.unshift({ ...runs[0], id: 5, event: 'pull_request' });
  runs[1].head_sha = 'b'.repeat(40);
  await assert.rejects(checkReleaseCI(SHA, TOKEN), /Latest exact-main android-build.yml run/);
});

test('skipped iPad XCTest and missing PostgreSQL coverage fail verification', async t => {
  const { views } = fixture(t);
  const ipad = views.get('/actions/runs/3/jobs').jobs[2].steps[1];
  ipad.conclusion = 'skipped';
  await assert.rejects(checkReleaseCI(SHA, TOKEN), /missing successful step Assert actual MOVO iPad/);
  ipad.conclusion = 'success';
  views.get('/actions/runs/2/jobs').jobs.pop();
  await assert.rejects(checkReleaseCI(SHA, TOKEN), /missing successful job Isolated financial RPC regression \(PostgreSQL 18\)/);
});

test('each Apple simulator gets a fresh job and the shared gate fails if either job is skipped', () => {
  const { jobs } = workflowFor('ios-build.yml');
  const apple = jobs.simulators;
  assert.ok(apple);
  assert.equal(apple.strategy.matrix.device,
    `\${{ inputs.devices && fromJSON(inputs.devices) || inputs.require_duo && inputs.duo_only && fromJSON('["Duo"]') || inputs.require_duo && fromJSON('["iPhone","iPad","Duo"]') || fromJSON('["iPhone","iPad"]') }}`);
  assert.equal(apple['runs-on'], "xcode-27");
  assert.equal(apple['timeout-minutes'], 60);
  assert.equal(apple.strategy['fail-fast'], false);
  assert.ok(apple.name.startsWith('build-ios (${{ matrix.device }})'));
  for (const [family, launch, assertion, upload] of [
    ['iPhone', 'Boot iPhone Simulator and launch MOVO', 'Assert actual MOVO native screens with XCTest', 'Upload simulator smoke-test screenshot'],
    ['iPad', 'Install and launch on iPad Simulator', 'Assert actual MOVO iPad screens with XCTest', 'Upload additional device smoke screenshots'],
  ]) {
    for (const name of [launch, assertion]) {
      const step = apple.steps.find(s => s.name === name);
      assert.equal(step.if, `matrix.device == '${family}'`);
      assert.equal(step['continue-on-error'], undefined);
    }
    const artifact = apple.steps.find(s => s.name === upload);
    assert.equal(artifact.if, `always() && matrix.device == '${family}'`);
    assert.equal(artifact.with['if-no-files-found'], 'error');
  }
  const duo = apple.steps.find(step => step.id === 'duo-test');
  assert.equal(duo.if, "matrix.device == 'Duo' && inputs.require_duo");
  assert.equal(duo['continue-on-error'], undefined);
  assert.match(duo.run, /ios-simulator-smoke.py xctest --require-duo/);
  assert.match(duo.run, /ios-simulator-smoke.py shutdown --device "\$DEVICE"/);
  const duoArtifact = apple.steps.find(step => step.name === 'Upload Duo smoke screenshots');
  assert.equal(duoArtifact.if, "always() && matrix.device == 'Duo'");
  assert.equal(duoArtifact.with['if-no-files-found'], 'error');
  const guard = apple.steps.find(step => step.name === 'Reject incomplete device acceptance');
  assert.equal(guard.env.DUO_TEST, '${{ steps.duo-test.outcome }}');
  const run = (script, env) => spawnSync('bash', ['-c', script], { env }).status;
  for (const family of ['iPhone', 'iPad']) {
    const prefix = family === 'iPhone' ? 'PHONE' : 'PAD';
    const valid = { DEVICE_FAMILY: family, [prefix + '_LAUNCH']: 'success', [prefix + '_TEST']: 'success' };
    assert.equal(run(guard.run, valid), 0);
    for (const key of ['_LAUNCH', '_TEST']) {
      for (const result of ['skipped', 'failure', 'cancelled', '']) {
        assert.notEqual(run(guard.run, { ...valid, [prefix + key]: result }), 0);
      }
    }
  }
  for (const DUO_TEST of ['success', 'skipped', 'failure', 'cancelled', '']) {
    assert.equal(run(guard.run, { DEVICE_FAMILY: 'Duo', DUO_TEST }) === 0, DUO_TEST === 'success');
  }
  assert.notEqual(run(guard.run, { DEVICE_FAMILY: 'unknown' }), 0);
  const gate = jobs['build-ios'];
  assert.equal(gate.needs, 'simulators');
  assert.equal(gate.if, 'always()');
  assert.equal(gate.steps[0].name, 'Require both simulator families');
  assert.equal(gate.steps[0].env.SIMULATORS, '${{ needs.simulators.result }}');
  assert.equal(gate.steps[0].run, 'test "$SIMULATORS" = success');
});

test('release requires separate exact-source iPhone and iPad acceptance even with a green aggregate', async t => {
  const { views } = fixture(t);
  const { jobs } = views.get('/actions/runs/3/jobs');
  for (const device of jobs.slice(1)) {
    device.head_sha = 'b'.repeat(40);
    await assert.rejects(checkReleaseCI(SHA, TOKEN), /missing successful job build-ios/);
    device.head_sha = SHA;
    for (const step of device.steps) {
      step.conclusion = 'skipped';
      await assert.rejects(checkReleaseCI(SHA, TOKEN), /missing successful step/);
      step.conclusion = 'success';
    }
  }
  jobs[0].conclusion = 'cancelled';
  await assert.rejects(checkReleaseCI(SHA, TOKEN), /missing successful job build-ios/);
});

test('release verification rejects malformed or permissive reviewer and branch policies', async t => {
  const { views } = fixture(t);
  const path = '/environments/movo-release-verification';
  const env = views.get(path);
  const branches = views.get(path + '/deployment-branch-policies');
  for (const patch of [
    { can_admins_bypass: true }, { deployment_branch_policy: null }, { protection_rules: [] },
    { protection_rules: [{ ...env.protection_rules[0], reviewers: [] }] },
    { protection_rules: [{ ...env.protection_rules[0], prevent_self_review: false }] },
  ]) {
    views.set(path, { ...env, ...patch });
    await assert.rejects(checkReleaseCI(SHA, TOKEN), /release environment/);
  }
  views.set(path, env);
  for (const invalid of [
    { total_count: 2 }, { branch_policies: [{ type: 'branch', name: '*' }] },
    { branch_policies: [{ type: 'tag', name: 'main' }] }, { branch_policies: [] },
  ]) {
    views.set(path + '/deployment-branch-policies', { ...branches, ...invalid });
    await assert.rejects(checkReleaseCI(SHA, TOKEN), /only the main branch/);
  }
});

test('manual verification checks the preview before inspecting a separate staged ID without deployment rights', () => {
  const workflow = workflowFor('verify-vercel-preview.yml');
  assert.deepEqual(Object.keys(workflow.on), ['workflow_dispatch']);
  assert.deepEqual(workflow.permissions, { contents: 'read', actions: 'read' });
  const verification = workflow.jobs.verify;
  assert.equal(verification.environment, 'movo-release-verification');
  assert.equal(verification.if, "github.ref == 'refs/heads/main'");
  const steps = verification.steps;
  const preview = steps.findIndex(s => s.run?.includes('vercel-preview '));
  const staged = steps.findIndex(s => s.run?.includes('vercel-staged '));
  assert.ok(preview >= 0 && staged > preview);
  const ci = steps.filter(s => s.run?.includes('node scripts/check-movo-release-ci.cjs'));
  assert.equal(ci.length, 2, 'Review main and all four workflows before and after inspecting deployments');
  assert.ok(steps.indexOf(ci[0]) < preview && steps.indexOf(ci[1]) > staged);
  assert.equal(ci[1].if, undefined, 'Recheck both preview-only and staged runs');
  assert.equal(ci[1].env.CANDIDATE_SHA, ci[0].env.CANDIDATE_SHA);
  assert.equal(ci[1].env.MOVO_GITHUB_RELEASE_TOKEN, ci[0].env.MOVO_GITHUB_RELEASE_TOKEN);
  assert.doesNotMatch(JSON.stringify(ci), /MOVO_VERCEL_/);
  assert.equal(steps[staged].env.PRODUCTION_ID, '${{ inputs.production_deployment_id }}');
  assert.equal(steps[staged].env.MOVO_VERCEL_PREVIEW_BYPASS, undefined);
  assert.equal(steps[preview].env.MOVO_VERCEL_STAGED_BYPASS, undefined);
  assert.equal(steps[staged].if, "inputs.production_deployment_id != ''");
  assert.doesNotMatch(JSON.stringify(steps), /--prod\b|vercel promote|continue-on-error/);
});

test('solo Apple signing requires a merged main PR, strict CI and a main-only environment', async t => {
  const { views } = fixture(t);
  const apple = 'apple-app-store-release';
  const path = '/environments/' + apple;
  for (const suffix of ['', '/deployment-branch-policies']) {
    views.set(path + suffix, structuredClone(views.get('/environments/movo-release-verification' + suffix)));
  }
  const pulls = '/commits/' + SHA + '/pulls';
  views.set(pulls, [{ merged_at: '2026-01-01T00:00:00Z', merge_commit_sha: SHA,
    base: { ref: 'main', repo: { full_name: 'nasrinaiv0/movo' } } }]);
  const rules = views.get('/rules/branches/main');
  const env = views.get(path);
  await checkReleaseCI(SHA, TOKEN, apple);
  rules[0].parameters.required_approving_review_count = 0;
  env.protection_rules = [{ type: 'branch_policy' }];
  assert.equal((await checkReleaseCI(SHA, TOKEN, apple)).length, 4);

  for (const patch of [
    { can_admins_bypass: true }, { deployment_branch_policy: null }, { protection_rules: [] },
    { protection_rules: [...env.protection_rules, { type: 'required_reviewers', prevent_self_review: false, reviewers: [{}] }] },
  ]) {
    views.set(path, { ...env, ...patch });
    await assert.rejects(checkReleaseCI(SHA, TOKEN, apple), /release environment/);
  }
  views.set(path, env);
  const branches = views.get(path + '/deployment-branch-policies');
  branches.branch_policies[0].type = 'tag';
  await assert.rejects(checkReleaseCI(SHA, TOKEN, apple), /only the main branch/);
  branches.branch_policies[0].type = 'branch';
  views.set(pulls, []);
  await assert.rejects(checkReleaseCI(SHA, TOKEN, apple), /merged MOVO/);
  rules.shift();
  await assert.rejects(checkReleaseCI(SHA, TOKEN, apple), /pull request/);
});

test('the Apple workflow requires the exact merged MOVO main PR as well as CI', async t => {
  const { provenance } = require('./apple-release/preflight.cjs');
  const { views } = fixture(t);
  for (const suffix of ['', '/deployment-branch-policies']) {
    views.set('/environments/apple-app-store-release' + suffix, views.get('/environments/movo-release-verification' + suffix));
  }
  const env = { GITHUB_SHA: SHA, MOVO_GITHUB_RELEASE_TOKEN: TOKEN, GITHUB_REPOSITORY: 'nasrinaiv0/movo',
    GITHUB_REF: 'refs/heads/main', GITHUB_EVENT_NAME: 'workflow_dispatch' };
  const path = '/commits/' + SHA + '/pulls';
  const merged = { merged_at: '2026-01-01T00:00:00Z', merge_commit_sha: SHA, base: { ref: 'main', repo: { full_name: env.GITHUB_REPOSITORY } } };
  views.set(path, [merged]);
  assert.equal((await provenance(env, SHA)).length, 4);
  const ios = views.get('/actions/workflows/ios-build.yml/runs').workflow_runs[0];
  Object.assign(ios, { status: 'queued', conclusion: null });
  let elapsed = 0;
  const delay = t.mock.method(require('node:timers/promises'), 'setTimeout', async ms => {
    assert.equal(ms, 120_000);
    elapsed += ms;
    if (elapsed < 42 * 60_000) return;
    Object.assign(ios, { status: 'completed', conclusion: 'success' });
  });
  await assert.rejects(provenance(env,SHA), /ios-build/);
  assert.equal(delay.mock.callCount(),0);
  assert.equal((await checkReleaseCommand([SHA, 'apple-app-store-release', '--wait'], TOKEN)).length, 4);
  assert.equal(delay.mock.callCount(),21);
  for (const invalid of [[], [{ ...merged, merged_at: null }], [{ ...merged, merge_commit_sha: 'b'.repeat(40) }],
    [{ ...merged, base: { ref: 'other' } }]]) {
    views.set(path, invalid);
    await assert.rejects(provenance(env, SHA), /merged MOVO/);
  }
});

function playFixture(t) {
  const { views } = fixture(t);
  const env = 'google-play-release';
  const google = '/environments/' + env;
  for (const suffix of ['', '/deployment-branch-policies']) {
    views.set(google + suffix, structuredClone(views.get('/environments/movo-release-verification' + suffix)));
  }
  views.get(google).protection_rules = [{ type: 'branch_policy' }];
  views.get('/rules/branches/main')[0].parameters.required_approving_review_count = 0;
  const associated = '/commits/' + SHA + '/pulls';
  views.set(associated, [{ merged_at: '2026-12-17T00:00:00Z', merge_commit_sha: SHA,
    base:{ref:'main',repo:{full_name:'nasrinaiv0/movo'}} }]);
  return { views, env, google, associated };
}

test('both store requests report both unassigned Macs and stop before signing', async t => {
  const { views, env, google } = playFixture(t);
  for (const suffix of ['', '/deployment-branch-policies']) {
    views.set('/environments/apple-app-store-release' + suffix, views.get(google + suffix));
  }
  const run = views.get('/actions/workflows/ios-build.yml/runs').workflow_runs[0];
  const [gate, phone, pad] = views.get('/actions/runs/3/jobs').jobs;
  run.conclusion = gate.conclusion = 'failure';
  for (const [id, job] of [[41, phone], [42, pad]]) {
    Object.assign(job, { id, runner_id: 0, runner_name: '', steps: [], conclusion: 'cancelled' });
  }
  t.mock.method(require('node:timers/promises'), 'setTimeout', assert.fail);
  for (const store of [env, 'apple-app-store-release']) {
    await assert.rejects(checkReleaseCommand([SHA, store, '--wait'], TOKEN), error => {
      assert.match(error.simulatorDetail, /job\/41.*iPhone.*no runner/);
      assert.match(error.simulatorDetail, /job\/42.*iPad.*no runner/);
      return true;
    });
  }
});

function interruptedSimulator(t, apple = false) {
  const { views, env, google } = playFixture(t);
  const store = apple ? 'apple-app-store-release' : env;
  if (apple) {
    for (const suffix of ['', '/deployment-branch-policies']) {
      views.set('/environments/' + store + suffix, views.get(google + suffix));
    }
  }
  const run = views.get('/actions/workflows/ios-build.yml/runs').workflow_runs[0];
  const results = views.get('/actions/runs/3/jobs');
  const green = structuredClone(results.jobs);
  const [gate, phone, pad] = results.jobs;
  const pending = () => Object.assign(run, { status: 'in_progress', conclusion: null });
  const stop = (device = phone) => {
    run.status = 'completed';
    run.conclusion = gate.conclusion = gate.steps[0].conclusion = 'failure';
    Object.assign(device, { id: device === phone ? 41 : 42, runner_id: 0, runner_name: '', steps: [], conclusion: 'cancelled' });
  };
  const finish = () => {
    Object.assign(run, { status: 'completed', conclusion: 'success' });
    results.jobs = green.map(row => ({ ...row, run_attempt: run.run_attempt }));
  };
  pending();
  return { views, store, run, results, phone, pad, gate, pending, stop, finish };
}

for (const apple of [true, false]) {
  test((apple ? 'IPA' : 'AAB') + ' waiting for main survives the gap before a simulator retry and rechecks every job', async t => {
    const { store, pending, stop, pad, finish } = interruptedSimulator(t, apple);
    const history = [apple ? stop : () => stop(pad), pending, finish];
    const warning = t.mock.method(console, 'warn', () => {});
    const delay = t.mock.method(require('node:timers/promises'), 'setTimeout', async ms => {
      assert.equal(ms, 120_000);
      history.shift()();
    });
    const checks = await checkReleaseCommand([SHA, store, '--wait'], TOKEN);
    assert.equal(delay.mock.callCount(), 3);
    assert.equal(warning.mock.callCount(), 1);
    assert.match(warning.mock.calls[0].arguments[0], apple ? /job\/41.*iPhone/ : /job\/42.*iPad/);
    assert.deepEqual(checks, [1, 2, 3, 4].map(id => 'https://github.com/nasrinaiv0/movo/actions/runs/' + id));
  });
}

for (const apple of [true, false]) {
  test((apple ? 'IPA' : 'AAB') + ' diagnoses the completed attempt even if a retry replaces latest jobs mid-poll', async t => {
    const { store, views, run, stop, pad, results, pending, finish } = interruptedSimulator(t, apple);
    run.run_attempt = 2;
    const warn = t.mock.method(console, 'warn', () => {});
    const timeline = [
      () => {
        stop();
        stop(pad);
        views.set('/actions/runs/3/attempts/2/jobs', { jobs: results.jobs.map(row => ({ ...row, run_attempt: 2 })) });
        // The run list still reports attempt 2 while the jobs list now shows
        // attempt 3. Neither the new jobs nor an older green run can sign.
        results.jobs = [{ ...job('build-ios (iPhone)'), run_attempt: 3, status: 'queued', conclusion: null }];
      },
      () => { pending(); run.run_attempt = 3; },
      finish,
    ];
    const delay = t.mock.method(require('node:timers/promises'), 'setTimeout', async () => timeline.shift()());
    const checks = await checkReleaseCommand([SHA, store, '--wait'], TOKEN);
    assert.equal(delay.mock.callCount(), 3);
    assert.match(warn.mock.calls[0].arguments[0], /job\/41.*iPhone.*job\/42.*iPad/);
    assert.equal(checks[2], 'https://github.com/nasrinaiv0/movo/actions/runs/3');
  });
}

test('a successful run cannot sign with green jobs copied from a different attempt', async t => {
  const { store, run, finish, results } = interruptedSimulator(t);
  run.run_attempt = 3;
  finish();
  for (const stale of [1, 4, undefined]) {
    results.jobs[1].run_attempt = stale;
    await assert.rejects(checkReleaseCommand([SHA, store, '--wait'], TOKEN), /attempt/);
  }
});

test('a newer cancelled job cannot hide an earlier XCTest failure', async t => {
  const { store, views, run, stop, results } = interruptedSimulator(t);
  run.run_attempt = 2;
  const wait = t.mock.method(require('node:timers/promises'), 'setTimeout', async () => {
    stop();
    const failed = { jobs: structuredClone(results.jobs).map(row => ({ ...row, run_attempt: 2 })) };
    const pad = failed.jobs[2];
    pad.id = 52;
    pad.conclusion = pad.steps[1].conclusion = 'failure';
    views.set('/actions/runs/3/attempts/2/jobs', failed);
  });
  await assert.rejects(checkReleaseCommand([SHA, store, '--wait'], TOKEN), /job\/52.*failed at Assert actual MOVO iPad/);
  assert.equal(wait.mock.callCount(), 1);
});

test('unassigned jobs have only three recovery polls within the original time budget', async t => {
  const { store, stop, pad } = interruptedSimulator(t);
  const delay = t.mock.method(require('node:timers/promises'), 'setTimeout', async () => {
    stop();
    stop(pad);
  });
  await assert.rejects(checkReleaseCommand([SHA, store, '--wait'], TOKEN), err =>
    /job\/41.*iPhone.*no runner/.test(err.simulatorDetail) && /job\/42.*iPad.*no runner/.test(err.simulatorDetail));
  assert.equal(delay.mock.callCount(), 4);
  await assert.rejects(checkReleaseCommand([SHA, store, '--wait'], TOKEN), /no runner/);
  assert.equal(delay.mock.callCount(), 4, 'a new release cannot wait on an existing failure');
});

test('an iOS retry never waives fresh protections or device step checks', async t => {
  const { store, stop, finish, results } = interruptedSimulator(t, true);
  let polls = 0;
  const delay = t.mock.method(require('node:timers/promises'), 'setTimeout', async () => {
    if (++polls === 1) return stop();
    finish();
    results.jobs[1].steps[1].conclusion = 'skipped';
  });
  await assert.rejects(checkReleaseCommand([SHA, store, '--wait'], TOKEN), /missing successful step Assert actual MOVO native/);
  assert.equal(delay.mock.callCount(), 2);
});

test('the recovery window cannot extend an exhausted wait or hide an Android failure', async t => {
  const { store, views, stop, pending } = interruptedSimulator(t);
  let polls = 0;
  const options = { ...INITIAL_CI_WAIT, retries: 1, wait: async () => { polls++; stop(); } };
  await assert.rejects(checkReleaseCI(SHA, TOKEN, store, options), /no runner/);
  assert.equal(polls, 1);
  pending();
  await assert.rejects(checkReleaseCI(SHA, TOKEN, store, { ...INITIAL_CI_WAIT, wait: async () => {
    polls++;
    stop();
    views.get('/actions/workflows/android-build.yml/runs').workflow_runs[0].conclusion = 'failure';
  } }), /android-build.yml/);
  assert.equal(polls, 2);
});

test('a change to main blocks a waiting release during recovery', async t => {
  const { store, views, stop } = interruptedSimulator(t);
  let polls = 0;
  await assert.rejects(checkReleaseCI(SHA, TOKEN, store, { ...INITIAL_CI_WAIT, wait: async () => {
    if (++polls === 1) return stop();
    views.get('/branches/main').commit.sha = 'b'.repeat(40);
  } }), /no longer the head/);
  assert.equal(polls, 2);
});

for (const [name, mutate] of [
  ['a failed XCTest', ({ pad }) => { pad.conclusion = pad.steps[1].conclusion = 'failure'; }],
  ['a skipped peer step', ({ pad }) => { pad.steps[1].conclusion = 'skipped'; }],
  ['a cancellation on a runner', ({ phone }) => { phone.runner_id = 9; }],
  ['a started job', ({ phone }) => { phone.steps = [{ name: 'Checkout', conclusion: 'cancelled' }]; }],
  ['missing job data', ({ results }) => { results.jobs.pop(); }],
  ['duplicate results', ({ results, phone }) => { results.jobs.push({ ...phone }); }],
  ['a separate manual device test', ({ run }) => { run.event = 'workflow_dispatch'; }],
  ['an invalid attempt number', ({ run }) => { run.run_attempt = 0; }],
  ['an unreadable attempt', ({ run }) => { run.run_attempt = 8; }],
  ['an unconfirmed job attempt', ({ phone }) => { delete phone.run_attempt; }],
  ['a result from another attempt', ({ phone }) => { phone.run_attempt = 3; }],
  ['a different workflow run', ({ run, results, views }) => { run.id = 77; views.set('/actions/runs/77/attempts/1/jobs', results); }],
  ['a different revision', ({ phone }) => { phone.head_sha = 'b'.repeat(40); }],
  ['an unrelated aggregate failure', ({ gate }) => { gate.steps[0].conclusion = 'skipped'; }],
]) {
  test('no simulator grace for ' + name, async t => {
    const item = interruptedSimulator(t);
    const delay = t.mock.method(require('node:timers/promises'), 'setTimeout', async () => {
      item.stop();
      mutate(item);
    });
    await assert.rejects(checkReleaseCommand([SHA, item.store, '--wait'], TOKEN), /ios-build.yml run must finish successfully/);
    assert.equal(delay.mock.callCount(), 1);
  });
}

test('Play preflight waits for pending iOS and repeats all guards before accepting it', async t => {
  const { views, env } = playFixture(t);
  const ios = views.get('/actions/workflows/ios-build.yml/runs').workflow_runs[0];
  Object.assign(ios, { status: 'in_progress', conclusion: null });
  await assert.rejects(checkReleaseCI(SHA, TOKEN, env), /ios-build/);
  const wait = async () => Object.assign(ios, { status: 'completed', conclusion: 'success' });
  assert.equal((await checkReleaseCI(SHA, TOKEN, env, { retries: 1, wait })).length, 4);
  Object.assign(ios, { status: 'queued', conclusion: null });
  await assert.rejects(checkReleaseCI(SHA, TOKEN, env, { retries: 1, wait: async () => {} }), /ios-build/);
  await assert.rejects(checkReleaseCI(SHA, TOKEN, env, { retries: 1, wait: async () => {
    views.get('/branches/main').commit.sha = 'b'.repeat(40);
  }}), /head of main/);
});

test('Play never waits through a failed check even when iOS is pending', async t => {
  const { views, env } = playFixture(t);
  Object.assign(views.get('/actions/workflows/ios-build.yml/runs').workflow_runs[0], { status: 'queued', conclusion: null });
  views.get('/actions/workflows/android-build.yml/runs').workflow_runs[0].conclusion = 'failure';
  await assert.rejects(checkReleaseCI(SHA, TOKEN, env, { retries: 1, wait: assert.fail }), /android-build/);
});

test('Play signing requires main-only access and exact merged CI before evidence and signing', async t => {
  const { views, env, google, associated } = playFixture(t);
  assert.equal((await checkReleaseCI(SHA, TOKEN, env)).length, 4);
  views.set(associated, []);
  await assert.rejects(checkReleaseCI(SHA, TOKEN, env), /merged MOVO/);
  views.get(google).can_admins_bypass = true;
  await assert.rejects(checkReleaseCI(SHA, TOKEN, env), /release environment/);
  views.get(google).can_admins_bypass = false;
  views.get(google + '/deployment-branch-policies').branch_policies[0].name = '*';
  await assert.rejects(checkReleaseCI(SHA, TOKEN, env), /only the main branch/);
});

test('Play release credentials remain scoped to the protected job after provenance checks', () => {
  const job = workflowFor('google-play-release.yml').jobs['signed-play-bundle'];
  assert.equal(job.environment, 'google-play-release');
  assert.match(job.if, /github.repository == 'nasrinaiv0\/movo'/);
  assert.deepEqual(job.permissions, {contents:'read', actions:'read', 'pull-requests':'read'});
  const checks = job.steps.filter(step => step.run?.includes('check-movo-release-ci.cjs'));
  assert.equal(checks.length, 2);
  assert.match(checks[0].run, / --wait$/);
  assert.doesNotMatch(checks[1].run, /--wait/);
  const settings = job.steps.findIndex(s => s.run === 'node scripts/check-store-compliance.cjs google build');
  assert.ok(settings > 0 && settings < job.steps.indexOf(checks[0]));
  assert.equal(job.steps[settings].if, undefined);
  assert.equal(job.steps[settings]['continue-on-error'], undefined);
  assert.equal(job.steps[settings].env,undefined);
  const signingSettings = job.steps.findIndex(s => s.run === 'node scripts/store-settings.cjs google');
  assert.ok(signingSettings > job.steps.findIndex(s => s.run === 'node scripts/app-icons/play-version-preflight.cjs'));
  const finalRecords = job.steps.findLastIndex(s => s.run === 'node scripts/check-store-compliance.cjs google build');
  const keystore = job.steps.findIndex(s => s.env?.PLAY_KEYSTORE_BASE64);
  const versions = job.steps.filter(s => s.run === 'node scripts/app-icons/play-version-preflight.cjs');
  assert.equal(versions.length, 2);
  assert.ok(job.steps.indexOf(checks[0]) < job.steps.indexOf(versions[0]));
  assert.ok(job.steps.indexOf(versions[0]) < finalRecords && finalRecords < job.steps.indexOf(versions[1]));
  assert.equal(job.steps[finalRecords].if, undefined);
  assert.equal(job.steps[finalRecords]['continue-on-error'], undefined);
  assert.equal(job.steps[finalRecords].env, undefined);
  const integrity = job.steps.findIndex(s => s.run?.includes('git diff --quiet "$GITHUB_SHA"'));
  assert.ok(integrity > job.steps.findIndex(s=>s.run?.includes(':app:testReleaseUnitTest')) && integrity < finalRecords);
  assert.match(job.steps[integrity].run,/scripts .*\.github\/workflows .*android\/app\/build.gradle/);
  assert.equal(job.steps[integrity].if,undefined);
  assert.equal(job.steps[integrity]['continue-on-error'],undefined);
  assert.deepEqual(Object.keys(workflowFor('google-play-release.yml').on.workflow_dispatch?.inputs || {}), ['distribution']);
  assert.equal(job.steps.indexOf(checks[1]), keystore - 1);
  for (const step of checks) {
    assert.ok(step.run.includes('check-movo-release-ci.cjs "$GITHUB_SHA" google-play-release'));
    assert.equal(step.if, undefined);
    assert.equal(step['continue-on-error'], undefined);
  }
});

test('Play rejects changed signing inputs after sync, including a staged change', t => {
  const fs = require('node:fs');
  const {execFileSync} = require('node:child_process');
  const cwd = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'play-inputs-'));
  t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}));
  const git = (...args) => execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
  const script = workflowFor('google-play-release.yml').jobs['signed-play-bundle'].steps
    .find(step => step.run?.includes('git diff --quiet "$GITHUB_SHA"')).run;
  git('init','-q');
  const files=['android/app/build.gradle','scripts/VerifyPlaySignature.java','api/lib/play-version.js',
    '.github/workflows/google-play-release.yml','android/gradle/wrapper/gradle-wrapper.properties','package-lock.json'];
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(cwd,file)),{recursive:true});
    fs.writeFileSync(path.join(cwd,file),'reviewed');
  }
  git('add','.');
  git('-c','user.name=Fixture','-c','user.email=test@example.invalid','commit','-qm','fixture');
  const head = git('rev-parse','HEAD');
  const check = sha => spawnSync('bash',['-c',script],{cwd,env:{PATH:process.env.PATH,GITHUB_SHA:sha}});
  assert.equal(check(head).status,0);
  assert.notEqual(check('a'.repeat(40)).status,0);
  for (const file of files) {
    fs.writeFileSync(path.join(cwd,file),'changed');
    assert.notEqual(check(head).status,0,file);
    git('add',file);
    assert.notEqual(check(head).status,0,file);
    fs.writeFileSync(path.join(cwd,file),'reviewed');
    git('add',file);
    assert.equal(check(head).status,0,file);
  }
});

test('both Play jobs inspect the actual AAB before accepting its signature', () => {
  const jobs = { ...workflowFor('google-play-release.yml').jobs, ...workflowFor('android-test-aab.yml').jobs };
  for (const name of ['ci-test-signing', 'signed-play-bundle']) {
    const build = jobs[name].steps.find(s => s.run?.includes(':app:bundleRelease'));
    assert.equal(build['working-directory'], 'android');
    assert.match(build.run, /set -euo pipefail[\s\S]+:app:bundleRelease[\s\S]+python3 \.\.\/scripts\/check_android_bundle\.py "\$AAB"\s+jarsigner -verify -strict/);
  }
});

test('manual builds keep automatic numbering and only offer a GitHub download',()=>{
  const trial=workflowFor('android-test-aab.yml'), release=workflowFor('google-play-release.yml');
  assert.equal(trial.name,'Build Android Test AAB');
  assert.equal(release.name,'Build Google Play Production AAB');
  assert.equal(trial.on.workflow_dispatch,null);
  const mode = release.on.workflow_dispatch?.inputs.distribution;
  assert.deepEqual(mode?.options, ['Download AAB only']);
  assert.equal(mode.type, 'choice');
  assert.equal(mode.default, mode.options[0]);
  assert.equal(mode.required, false);
  assert.deepEqual(release.on.workflow_call.inputs.distribution, {
    type: 'string', required: false, default: mode.default,
  });
  for(const file of [trial,release]){
    assert.match(file['run-name'],/github.run_number/);
    assert.doesNotMatch(JSON.stringify(file),/play_signing|verified_play_floor|MOVO_MANUAL_PLAY_FLOOR/);
  }
  assert.deepEqual(Object.keys(release.jobs),['signed-play-bundle']);
  assert.deepEqual(Object.keys(trial.jobs),['ci-test-signing']);
  assert.ok(trial.on.pull_request.paths.includes('.github/workflows/google-play-release.yml'));
  const job=release.jobs['signed-play-bundle'];
  assert.deepEqual(job.steps.filter(step => step.uses).map(step => step.uses.split('@')[0]), [
    'actions/checkout', 'actions/setup-java', 'actions/setup-node', 'actions/upload-artifact', 'actions/upload-artifact',
  ]);
  assert.doesNotMatch(JSON.stringify(job), /androidpublisher|publishBundle|supply\b|upload-google-play/i);
  assert.match(job.if,/github.event_name == 'workflow_dispatch'/);
  assert.match(job.if,/refs\/heads\/main/);
  assert.equal(job.steps.find(s=>s.env?.MOVO_ANDROID_VERSION_CODE).env.MOVO_ANDROID_VERSION_CODE,
    '${{ inputs.version_code || github.run_number }}');
  assert.equal(trial.jobs['ci-test-signing'].steps.find(s=>s.env?.REQUESTED_CODE).env.REQUESTED_CODE,'${{ github.run_number }}');
});

test('seasonal automation calls the same signing job with all pins required',()=>{
  const seasonal=workflowFor('android-seasonal.yml');
  const call=seasonal.jobs.seasonal;
  assert.equal(call.uses,'./.github/workflows/google-play-release.yml');
  for(const key of ['version_code','branding_sha','expected_source_sha']){
    assert.equal(seasonal.on.workflow_dispatch.inputs[key].required,true);
    assert.equal(workflowFor('google-play-release.yml').on.workflow_call.inputs[key].required,true);
    assert.equal(call.with[key],'${{ inputs.'+key+' }}');
  }
  assert.match(workflowFor('google-play-release.yml')['run-name'],/MOVO AAB v/);
  assert.equal(seasonal['run-name'],'MOVO AAB v${{ inputs.version_code }}');
});

test('the Play job accepts only exact main or fully pinned seasonal builds', () => {
  const job = workflowFor('google-play-release.yml').jobs['signed-play-bundle'];
  const guard = job.steps.find(s => s.env?.RESERVED_CODE);
  assert.ok(job.steps.indexOf(guard) < job.steps.findIndex(s => s.run === 'node scripts/check-store-compliance.cjs google build'));
  assert.equal(guard.env.DISTRIBUTION, '${{ inputs.distribution }}');
  assert.equal(guard.if, undefined);
  assert.equal(guard['continue-on-error'], undefined);
  assert.ok(job.steps.indexOf(guard) < job.steps.findIndex(s => JSON.stringify(s).includes('secrets.')));
  const head = spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
  assert.match(head, /^[0-9a-f]{40}$/);
  const run = (file, values = {}) => spawnSync('bash', ['-c', guard.run], {
    env: { PATH: process.env.PATH, GITHUB_SHA: head, EXPECTED_SOURCE_SHA: '', RESERVED_CODE: '', ARTWORK: '', DISTRIBUTION: 'Download AAB only',
      GITHUB_WORKFLOW_REF: 'nasrinaiv0/movo/.github/workflows/' + file + '.yml@refs/heads/main', ...values },
  }).status;
  const pins = { ARTWORK:'a'.repeat(64), EXPECTED_SOURCE_SHA:head, RESERVED_CODE:'220' };
  assert.equal(run('google-play-release'), 0);
  assert.equal(run('android-seasonal', pins), 0);
  for (const DISTRIBUTION of [undefined, '', 'Upload to Play', 'download aab only', 'Download AAB only\nother']) {
    assert.notEqual(run('google-play-release', { DISTRIBUTION }), 0);
    assert.notEqual(run('android-seasonal', { ...pins, DISTRIBUTION }), 0);
  }
  assert.notEqual(run('android-test-aab'), 0);
  assert.notEqual(run('google-play-release', pins), 0);
  assert.notEqual(run('google-play-release', { GITHUB_SHA:'0'.repeat(40) }), 0);
  for (const bad of [{ARTWORK:''}, {EXPECTED_SOURCE_SHA:'a'.repeat(40)}, {RESERVED_CODE:''}, {RESERVED_CODE:'0'}]) {
    assert.notEqual(run('android-seasonal', { ...pins, ...bad }), 0);
  }
});

test('only newer PR commits can cancel superseded iOS tests and release their Mac', () => {
  const { concurrency, jobs } = workflowFor('ios-build.yml');
  assert.match(concurrency.group, /github\.ref/);
  assert.equal(concurrency['cancel-in-progress'], "${{ github.event_name == 'pull_request' }}");
  assert.match(jobs.simulators.if, /!cancelled\(\) &&/);
  assert.match(jobs.simulators.if, /needs\.prepare-branding\.result == 'success'/);
  assert.equal(jobs['build-ios'].if, 'always()');
  assert.equal(jobs['build-ios'].steps[0].run, 'test "$SIMULATORS" = success');
});

test('native simulators and signing share the Xcode queue while delivery only needs the upload tool', () => {
  const { simulators } = workflowFor('ios-build.yml').jobs;
  const workflow = workflowFor('apple-app-store-release.yml');
  const { release, delivery } = workflow.jobs;
  assert.equal(simulators.strategy['max-parallel'], 1);
  assert.equal(release['runs-on'], 'xcode-27');
  assert.deepEqual(release.concurrency, { group: 'movo-xcode-27', queue: 'max' });
  // Standalone device tests from the IPA menu keep their own queue.
  assert.deepEqual(simulators.concurrency, {
    group: "movo-xcode-27${{ inputs.devices && format('-test-{0}', github.run_id) || '' }}", queue: 'max',
  });
  assert.equal(delivery['runs-on'], 'macos-26-intel');
  assert.equal(delivery.concurrency, undefined);
  assert.match(workflow.concurrency.group, /^movo-apple-app-store-release-/);
  assert.equal(workflow.concurrency['cancel-in-progress'], false);
  assert.equal(delivery.needs, 'release');
  const probe = delivery.steps.find(s => s.run?.includes('xcrun --find altool'));
  assert.ok(probe && !probe.if && !probe['continue-on-error']);
  assert.ok(delivery.steps.indexOf(probe) < delivery.steps.findIndex(s => s.id === 'permission'));
  assert.doesNotMatch(JSON.stringify(delivery), /select-ios-toolchain|xcodebuild|provision\.cjs|release\.py sign/);
  const invoke = body => spawnSync('bash', ['-ec', 'xcrun() { ' + body + '; }\n' + probe.run]);
  assert.equal(invoke('test "$*" = "--find altool" && echo "$BASH"').status, 0);
  assert.notEqual(invoke('return 1').status, 0);
  assert.notEqual(invoke('echo /missing/apple-upload-tool').status, 0);
});

test('both Linux preflights cover two serial simulator jobs plus runner acquisition', () => {
  const minutes = INITIAL_CI_WAIT.retries * INITIAL_CI_WAIT.pollMs / 60_000;
  assert.ok(minutes >= 2 * (workflowFor('ios-build.yml').jobs.simulators['timeout-minutes'] + 15));
  const { request, release } = workflowFor('apple-app-store-release.yml').jobs;
  const play = workflowFor('google-play-release.yml').jobs['signed-play-bundle'];
  for (const [job, remaining] of [[request, 5], [play, 45]]) {
    const entry = job.steps.find(s => s.run?.endsWith('-release --wait'));
    assert.equal(job['runs-on'], 'ubuntu-latest');
    assert.ok(entry['timeout-minutes'] >= minutes + 5);
    assert.ok(job['timeout-minutes'] >= entry['timeout-minutes'] + remaining);
  }
  const gate = release.steps.find(s => s.id === 'gate');
  assert.ok(gate['timeout-minutes'] <= 5);
  assert.ok(release['timeout-minutes'] >= gate['timeout-minutes'] + 90);
});

test('initial Play wait covers slow serial jobs and reports the exact blocked run', async t => {
  const { views, env } = playFixture(t);
  const ios = views.get('/actions/workflows/ios-build.yml/runs').workflow_runs[0];
  Object.assign(ios, { status: 'queued', conclusion: null });
  let elapsed = 0;
  const wait = async ms => {
    elapsed += ms;
    if (elapsed >= 121 * 60_000) Object.assign(ios, { status: 'completed', conclusion: 'success' });
  };
  assert.equal((await checkReleaseCI(SHA, TOKEN, env, { ...INITIAL_CI_WAIT, wait })).length, 4);
  Object.assign(ios, { status: 'in_progress', conclusion: null });
  await assert.rejects(checkReleaseCI(SHA, TOKEN, env), /pending.*ios-build.yml.*actions\/runs\/3/i);
  Object.assign(ios, { status: 'completed', conclusion: 'failure' });
  await assert.rejects(checkReleaseCI(SHA, TOKEN, env, { ...INITIAL_CI_WAIT, wait: assert.fail }),
    /Latest exact-main ios-build.yml run.*failure.*actions\/runs\/3/);
});

test('Play repeats the same version, history and freshness guard after the unsigned build', () => {
  const { steps } = workflowFor('google-play-release.yml').jobs['signed-play-bundle'];
  const gates = steps.filter(step => step.run === 'node scripts/app-icons/play-version-preflight.cjs');
  assert.equal(gates.length, 2);
  assert.deepEqual(gates[1].env, gates[0].env);
  assert.equal(gates[1].if, undefined);
  assert.equal(gates[1]['continue-on-error'], undefined);
  const unit = steps.findIndex(step => step.run?.includes(':app:testReleaseUnitTest'));
  const key = steps.findIndex(step => step.env?.PLAY_KEYSTORE_BASE64);
  assert.ok(steps.indexOf(gates[0]) < unit && unit < steps.indexOf(gates[1]));
  assert.equal(steps.indexOf(gates[1]), key - 2);
});

test('Play verifies every signed entry against the keystore alias and cleans up before artifact upload', () => {
  const job = workflowFor('google-play-release.yml').jobs['signed-play-bundle'];
  const key = job.steps.find(s => s.env?.PLAY_KEYSTORE_BASE64);
  const build = job.steps.find(s => s.run?.includes(':app:bundleRelease'));
  assert.doesNotMatch(JSON.stringify(job),/PLAY_UPLOAD_CERT_SHA256|MOVO_PLAY_VERSION_FLOOR|MOVO_PLAY_VERSION_VERIFIED_AT/);
  assert.equal(key.id,'upload_key');
  assert.equal(key.if,undefined);
  assert.equal(key['continue-on-error'],undefined);
  assert.equal(build.env.UPLOAD_CERT_SHA256, '${{ steps.upload_key.outputs.sha256 }}');
  assert.match(key.run, /keytool -exportcert[\s\S]+storepass:env ANDROID_KEYSTORE_PASSWORD[\s\S]+sha256sum/);
  assert.match(key.run, /\[0-9a-f\]\{64\}[\s\S]+GITHUB_OUTPUT/);
  assert.doesNotMatch(key.run,/GITHUB_ENV/);
  assert.equal(build.env.ANDROID_KEYSTORE_PATH,'${{ steps.upload_key.outputs.keystore }}');
  assert.match(build.run,/jarsigner -verify -strict[\s\S]+ANDROID_KEY_ALIAS[\s\S]+VerifyPlaySignature.java "\$AAB" "\$UPLOAD_CERT_SHA256"/);
  const cleanup = job.steps.find(s => s.name === 'Delete temporary signing file');
  assert.deepEqual(cleanup.env,{ANDROID_KEYSTORE_PATH:build.env.ANDROID_KEYSTORE_PATH});
  assert.equal(cleanup.if, 'always()');
  const payload = job.steps.find(s => s.run?.includes('scripts/validate-play-bundle.sh'));
  const upload = job.steps.find(s => s.with?.name?.startsWith('movo-google-play-aab-'));
  assert.ok(job.steps.indexOf(build) < job.steps.indexOf(cleanup));
  assert.ok(job.steps.indexOf(cleanup) < job.steps.indexOf(payload));
  assert.ok(job.steps.indexOf(payload) < job.steps.indexOf(upload));
  assert.equal(payload.env?.ANDROID_KEY_PASSWORD, undefined);
});

test('both workflows check release tests, signed payload, exact assets and version before publishing', () => {
  for (const filename of ['android-test-aab.yml','google-play-release.yml']) {
    const file = workflowFor(filename);
    const [job] = Object.values(file.jobs);
    assert.equal(job.env.GENERATE_SOURCEMAP, 'false');
    const unit = job.steps.findIndex(s => s.run?.includes(':app:testReleaseUnitTest'));
    const key = job.steps.findIndex(s => s.env?.PLAY_KEYSTORE_BASE64 || s.run?.includes('keytool -genkeypair'));
    assert.ok(unit > 0 && unit < key);
    const build = job.steps.findIndex(s => s.run?.includes(':app:bundleRelease'));
    assert.match(job.steps[build].run, /jarsigner -verify -strict[\s\S]+java \.\.\/scripts\/VerifyPlaySignature.java/);
    const verify = job.steps.findIndex(s => s.run?.includes('scripts/validate-play-bundle.sh'));
    assert.ok(build < verify && verify < job.steps.findIndex(s => s.with?.path?.includes('.aab')));
    assert.match(job.steps[verify].run, /MOVO_ANDROID_VERSION_CODE/);
    assert.match(job.steps[verify].run, /sha256sum/);
    assert.equal(job.steps[verify]['continue-on-error'], undefined);
  }
  assert.match(readFileSync(path.join(__dirname, 'validate-play-bundle.sh'), 'utf8'),
    /python3 scripts\/check_play_bundle.py.*GITHUB_SHA/);
});

test('production builds require no manual input and link to the signed artifact from this run', () => {
  for (const [file, job, id, variable] of [
    ['google-play-release.yml','signed-play-bundle','bundle','DOWNLOAD'],
    ['apple-app-store-release.yml','release','artifact','ARTIFACT'],
  ]) {
    const workflow = workflowFor(file);
    const {steps} = workflow.jobs[job];
    const artifact = steps.find(s=>s.id === id);
    assert.match(artifact.uses,/^actions\/upload-artifact@[0-9a-f]{40}$/);
    assert.equal(artifact.with['if-no-files-found'],'error');
    assert.equal(artifact.with['retention-days'],7);
    const link = steps.find(s=>s.env?.[variable]);
    assert.ok(steps.indexOf(link)>steps.indexOf(artifact));
    assert.equal(link.env[variable],'${{ steps.'+id+'.outputs.artifact-url }}');
    assert.match(link.run,/GITHUB_STEP_SUMMARY/);
    if (id === 'bundle') {
      assert.equal(workflow.on.workflow_dispatch?.inputs.distribution.default, 'Download AAB only');
      assert.equal(artifact.with.path, 'android/app/build/outputs/bundle/release/app-release.aab');
      assert.equal(link.if,"steps.bundle.outcome == 'success'");
    } else {
      const options = workflow.on.workflow_dispatch.inputs;
      assert.deepEqual(Object.keys(options), ['build_target', 'include_widgets', 'distribution', 'reuse_only']);
      assert.equal(options.build_target.default, 'iPhone + iPad + Duo + Apple Watch');
      assert.equal(options.build_target.required, false);
      assert.equal(options.reuse_only.required, false);
      // Widgets need the owner's Apple Developer setup first, so a build never includes them unasked.
      assert.equal(options.include_widgets.type, 'boolean');
      assert.equal(options.include_widgets.default, false);
      assert.equal(options.include_widgets.required, false);
    }
  }
});

test('only a protected dispatch can use the Apple API to check or repair listing text', () => {
  const workflow = workflowFor('apple-listing-eula.yml');
  const { test, listing } = workflow.jobs;
  assert.equal(workflow.on.workflow_dispatch.inputs.mode.default, 'check');
  assert.deepEqual(workflow.on.workflow_dispatch.inputs.mode.options, ['check', 'repair']);
  assert.equal(test.environment, undefined);
  assert.doesNotMatch(JSON.stringify(test), /secrets\./);
  assert.equal(listing.needs, 'test');
  assert.equal(listing.environment, 'apple-app-store-release');
  for (const value of ["github.event_name == 'workflow_dispatch'", "github.ref == 'refs/heads/main'",
    "github.repository == 'nasrinaiv0/movo'", "github.run_attempt == '1'"]) assert.ok(listing.if.includes(value));
  const last = listing.steps.at(-1);
  assert.equal(last.run, 'node scripts/apple-release/listing.cjs');
  assert.doesNotMatch(JSON.stringify(listing.steps.slice(0,-1)), /secrets\./);
  assert.match(listing.steps.at(-2).run, /GITHUB_ACTOR_ID.*OWNER_ID[\s\S]+preflight\.cjs --recheck/);
});

test('browser screenshots run on standard Intel Macs outside the native ARM pool', () => {
  const workflow = workflowFor('frosted-header-simulator.yml');
  const { capture } = workflow.jobs;
  assert.equal(capture['runs-on'], 'macos-26-intel');
  assert.equal(capture.concurrency, undefined);
  assert.equal(workflow.concurrency['cancel-in-progress'], true);
  assert.deepEqual(workflow.permissions, {contents:'read'});
  assert.doesNotMatch(JSON.stringify(workflow), /movo-xcode-27|xcode-27|secrets\.|cap sync|apple-app-store-release/);
  const steps = capture.steps;
  assert.ok(steps.find(step => step.run?.includes('xcrun --sdk iphonesimulator --show-sdk-version')));
  const select = steps.findIndex(step => step.run?.includes('git checkout --detach "$BUILD_SHA"'));
  const install = steps.findIndex(step => step.run?.includes('npm@11.19.1 ci'));
  assert.ok(select >= 0 && install > select, 'use dependencies from the selected revision');
  assert.match(steps[select].env.BUILD_SHA, /matrix.variant.*base.sha.*head.sha/);
  assert.match(steps.find(step => step.id === 'safari').run, /frost-header-simulator/);
});

test('Mobile Safari captures both builds independently and retains both sets', () => {
  const { capture } = workflowFor('frosted-header-simulator.yml').jobs;
  assert.deepEqual(capture.strategy.matrix.variant, ['base', 'head']);
  assert.equal(capture.strategy['max-parallel'], undefined);
  assert.equal(capture.strategy['fail-fast'], false);
  assert.match(capture.steps.at(-1).with.name, /matrix\.variant/);
  assert.match(capture.steps.find(step => step.id === 'safari').run, /frost-header-simulator\.sh.*matrix\.variant/);
});

test('Safari releases just its iPhone before uploading screenshots and leaves time for runner cleanup', () => {
  const { capture } = workflowFor('frosted-header-simulator.yml').jobs;
  const [safari, shutdown, upload] = capture.steps.slice(-3);
  assert.equal(safari.id, 'safari');
  assert.equal(safari['timeout-minutes'], 75);
  assert.equal(shutdown.if, "always() && steps.safari.outputs.device != ''");
  assert.equal(shutdown.env.DEVICE, '${{ steps.safari.outputs.device }}');
  assert.equal(shutdown.run, 'python3 scripts/ios-simulator-smoke.py shutdown --device "$DEVICE"');
  assert.equal(shutdown['timeout-minutes'], 6);
  assert.ok(capture['timeout-minutes'] >= safari['timeout-minutes'] + shutdown['timeout-minutes'] + 30);
  assert.match(upload.uses, /^actions\/upload-artifact@/);
  assert.equal(upload.if, 'always()');
  assert.equal(upload.with['if-no-files-found'], 'error');
  assert.equal(upload.with['compression-level'], 0);
  const script = readFileSync(path.join(__dirname, 'ui-qa/frost-header-simulator.sh'), 'utf8');
  assert.match(script, /device=%s\\n' "\$UDID" >> "\$GITHUB_OUTPUT"[\s\S]*simctl boot "\$UDID"/);
});

test('Safari waits for a host command between shots, scrolls in place and switches theme in the same tab', async () => {
  const script = readFileSync(path.join(__dirname, 'ui-qa/frost-header-simulator.sh'), 'utf8');
  const source = script.split("<<'JS'\n")[1].split('\nJS\n')[0];
  const frames = [], ready = [], navigation = [], timers = [];
  const query = (theme, y) => '?theme=' + theme + '&y=' + y + '&run=head-' + theme + '-' + y;
  let next = query('light', 0), polls = 0;
  const schedule = callback => timers.push(callback);
  require('node:vm').runInNewContext(source, {
    location: {search:next, replace:url => navigation.push(url)}, URLSearchParams,
    document: {querySelector:() => true, hidden:false}, localStorage: {setItem() {}},
    scrollTo: (_x, y) => frames.push(y),
    setTimeout:schedule, setInterval:schedule, clearInterval() {},
    fetch: async path => {
      if (path.startsWith('/qa-ready?')) ready.push(path);
      if (path === '/qa-next.txt') polls++;
      return {ok:true, text:async () => next};
    },
  });
  async function advance(until) {
    for (let i = 0; i < 10 && !until(); ++i) {
      assert.ok(timers.length, 'the page must keep listening for the next capture');
      timers.shift()();
      await new Promise(resolve => setImmediate(resolve));
    }
    assert.ok(until());
  }
  await advance(() => ready.length === 1);
  // The host can spend minutes taking a shot. An unchanged command cannot signal readiness again.
  for (const y of [260, 330]) {
    const previous = polls;
    await advance(() => polls > previous);
    next = query('light', y);
    await advance(() => ready.at(-1) === '/qa-ready?run=head-light-' + y);
  }
  next = query('dark', 0);
  await advance(() => navigation.length === 1);
  assert.deepEqual(frames, [0, 260, 330]);
  assert.deepEqual(ready, [0, 260, 330].map(y => '/qa-ready?run=head-light-' + y));
  assert.deepEqual(navigation, ['/' + next]);
});
