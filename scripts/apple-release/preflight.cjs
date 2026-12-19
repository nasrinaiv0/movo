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
      ? e.message : 'Verify clean checkout, review Ed25519 key, evidence.json and evidence/manifest.sig.');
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
  const count = response.ok ? (await response.json()).total_count : undefined;
  if (!Number.isSafeInteger(count) || count < 0) throw Error('Build archive history unavailable.');
  if (count > 0) throw Object.assign(Error('Build already archived.'), {code:'ARCHIVED'});
  return name;
}

// Run after the Apple history query, without Apple credentials. The workflow
// serializes main releases. Check normalized archive names even for IPAs that
// have not been delivered to Apple. Stop on any ambiguous API response.
async function allocate(env, request=fetch) {
  const {requested} = require('./connect.cjs');
  const highest = Number(env.APPLE_HIGHEST);
  const run = Number(env.GITHUB_RUN_NUMBER);
  if (!/^(0|[1-9][0-9]{0,7})$/.test(env.APPLE_HIGHEST) ||
      !/^[1-9][0-9]{0,7}$/.test(env.GITHUB_RUN_NUMBER)) throw Error('Missing or invalid build history.');
  // Apple's dotted components have widths 4, 2 and 2. Carry into the next
  // component rather than producing an invalid .100 suffix.
  const start = Math.max(10000 + run - 1, highest + 1);
  for (let n = start; n < start + 50 && n <= 99999999; n++) {
    const number = requested([Math.floor(n/10000), Math.floor(n/100)%100, n%100].join('.'), highest);
    try {
      const filename = await unusedArtifact({...env, BUILD_NUMBER:number}, request);
      return {number, filename};
    } catch (error) {
      if (error.code !== 'ARCHIVED') throw error;
    }
  }
  throw Error('No unused Apple build number found. Review Apple and GitHub history.');
}

async function main() {
  const env = process.env;
  if (process.argv[2] === '--allocate') {
    const {number,filename} = await allocate(env);
    fs.appendFileSync(env.GITHUB_OUTPUT, 'number=' + number + '\nfilename=' + filename + '\n');
    return;
  }
  const errors = [];
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const initial = process.argv[2] !== '--recheck';
  if (initial) {
    const gaps = blockers(env);
    if (gaps.length) fs.appendFileSync(env.GITHUB_STEP_SUMMARY,
      'Check the [Phase 1 report](https://github.com/nasrinaiv0/movo/actions/workflows/phase1-ci.yml) for this commit. Complete Apple rights first, then [store review](https://github.com/nasrinaiv0/movo/blob/main/docs/store-compliance/IPHONE_REVIEW.md). Check the public key in **apple-app-store-release**.\n\n');
    const missing = require('../store-settings.cjs').missingSettings('apple',env,{automatic:true});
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
  if (errors.length) {
    fs.appendFileSync(env.GITHUB_STEP_SUMMARY, '### Release blockers\n- ' + errors.join('\n- ') + '\n');
    throw Error(errors.join('\n'));
  }
}

if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { provenance, blockers, unusedArtifact, allocate };
