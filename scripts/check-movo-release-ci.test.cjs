'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { load, JSON_SCHEMA } = require('js-yaml');
const { checkReleaseCI } = require('./check-movo-release-ci.cjs');

const SHA = 'a'.repeat(40);
const TOKEN = 'fixture-actions-reader';
const financeJobs = ['Isolated financial RPC regression (PostgreSQL 17.11)', 'Isolated financial RPC regression (PostgreSQL 18)'];

const workflowFor = filename => load(
  readFileSync(path.join(__dirname, '../.github/workflows', filename), 'utf8'),
  { schema: JSON_SCHEMA },
);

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
      { id, path: `.github/workflows/${filename}`, head_sha: SHA, head_branch: 'main', event: 'push', status: 'completed', conclusion: 'success' },
    ] });
    views.set(`/actions/runs/${id}/jobs`, { jobs });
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
  assert.equal(requests.mock.callCount(), 10);
});

test('refuses stale approvals without looking for release runs', async t => {
  const { views, requests } = fixture(t);
  views.get('/branches/main').commit.sha = 'b'.repeat(40);
  await assert.rejects(checkReleaseCI(SHA, TOKEN), /no longer the head of main/);
  assert.equal(requests.mock.callCount(), 2);
});

test('refuses missing review rules or inactive status requirements', async t => {
  const { views } = fixture(t);
  const rules = views.get('/rules/branches/main');
  rules[1].parameters.strict_required_status_checks_policy = false;
  await assert.rejects(checkReleaseCI(SHA, TOKEN), /required up-to-date/);
  rules[1].parameters.strict_required_status_checks_policy = true;
  rules[1].parameters.required_status_checks[0].integration_id = 12;
  await assert.rejects(checkReleaseCI(SHA, TOKEN), /required up-to-date/);
  rules[0].parameters.required_approving_review_count = 0;
  await assert.rejects(checkReleaseCI(SHA, TOKEN), /approval rule/);
});

test('an older success cannot override a failed latest exact-main run', async t => {
  const { views } = fixture(t);
  const { workflow_runs: runs } = views.get('/actions/workflows/ios-build.yml/runs');
  runs.unshift({ ...runs[0], id: 5, conclusion: 'failure' });
  await assert.rejects(checkReleaseCI(SHA, TOKEN), /Latest exact-main ios-build.yml run/);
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
    `\${{ inputs.require_duo && fromJSON('["iPhone","iPad","Duo"]') || fromJSON('["iPhone","iPad"]') }}`);
  assert.equal(apple['runs-on'], "${{ matrix.device == 'Duo' && 'xcode-27' || 'macos-26' }}");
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
