'use strict';

const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { checkReleaseCI, INITIAL_CI_WAIT } = require('../check-movo-release-ci.cjs');
const { run } = require('../check-store-compliance.cjs');
const { submissionGaps } = require('../check-app-store-rights.cjs');

async function provenance(env, head, { waitForCI = false } = {}) {
  const sha = env.GITHUB_SHA;
  if (env.GITHUB_EVENT_NAME !== 'workflow_dispatch' || env.GITHUB_REPOSITORY !== 'nasrinaiv0/movo'
      || env.GITHUB_REF !== 'refs/heads/main' || head !== sha || !/^[a-f0-9]{40}$/.test(sha)) {
    throw Error('Dispatch the reviewed main commit in nasrinaiv0/movo.');
  }
  const token = env.MOVO_GITHUB_RELEASE_TOKEN;
  return checkReleaseCI(sha, token, 'apple-app-store-release', waitForCI ? INITIAL_CI_WAIT : {});
}

function blockers(env, check = run, evidence = require('../../docs/app-store/submission-evidence.json')) {
  const errors = [];
  try {
    check(process.cwd(), ['apple', 'upload'], env);
  } catch (e) {
    errors.push(/^(STORE RELEASE HELD:|metadata invalid:)/.test(e.message)
      ? e.message : 'Verify clean checkout, independent Ed25519 key, evidence.json and evidence/manifest.sig.');
  }
  if (!env.MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY?.trim() && !errors.some(e=>e.includes('MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY'))) {
    errors.push('Missing MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY');
  }
  const gaps = submissionGaps(process.cwd(), evidence).filter(key => key !== 'signedDeviceAndLiveBackend');
  if (gaps.length) errors.push('App Store pre-upload evidence required: ' + gaps.join(', '));
  return errors;
}

async function unusedArtifact(env, request=fetch) {
  const {requested,numeric} = require('./connect.cjs');
  const name = 'MOVO-iOS-Signed-IPA-' + env.VERSION + '-' + numeric(requested(env.BUILD_NUMBER,0));
  const response = await request('https://api.github.com/repos/nasrinaiv0/movo/actions/artifacts?name='+encodeURIComponent(name), {
    headers:{Authorization:'Bearer '+env.MOVO_GITHUB_RELEASE_TOKEN},redirect:'error',signal:AbortSignal.timeout(15000)});
  if (!response.ok || (await response.json()).total_count !== 0) throw Error('Build already archived or history unavailable.');
  return name;
}

async function main() {
  const env = process.env;
  const errors = [];
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const initial = process.argv[2] !== '--recheck';
  if (initial) {
    const gaps = blockers(env);
    if (gaps.length) fs.appendFileSync(env.GITHUB_STEP_SUMMARY,
      'Check the [Phase 1 checklist](https://github.com/nasrinaiv0/movo/actions/workflows/phase1-ci.yml) for this commit. Complete Apple rights first, then [independent review](https://github.com/nasrinaiv0/movo/blob/main/docs/store-compliance/IPHONE_REVIEW.md). Check the public key in **apple-app-store-release**.\n\n');
    const missing = require('../store-settings.cjs').missingSettings('apple',env);
    if (missing.length) errors.push('Missing Apple settings — '+missing.join(', '));
    fs.appendFileSync(env.GITHUB_OUTPUT, 'evidence=' + (gaps.length ? 'blocked' : 'verified') + '\n');
    errors.push(...gaps);
  }
  // Report current provenance even when local review or signing inputs are missing.
  // Only spend time polling if the build could proceed when CI turns green.
  try {
    const runs = await provenance(env, head, { waitForCI: initial && !errors.length });
    console.log(runs.join('\n'));
  } catch (e) {
    errors.push('Provenance: ' + e.message);
  }
  if (initial && !errors.length) {
    fs.appendFileSync(env.GITHUB_OUTPUT, 'filename=' + await unusedArtifact(env) + '\n');
  }
  if (errors.length) {
    fs.appendFileSync(env.GITHUB_STEP_SUMMARY, '### Release blockers\n- ' + errors.join('\n- ') + '\n');
    throw Error(errors.join('\n'));
  }
}

if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { provenance, blockers, unusedArtifact };
