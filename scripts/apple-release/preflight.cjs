'use strict';

const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { checkReleaseCI, INITIAL_CI_WAIT } = require('../check-movo-release-ci.cjs');
const { run, readRegister, reviewStatus, ownerApprovalNote } = require('../check-store-compliance.cjs');
const { distribution, production } = require('./targets.cjs');

async function provenance(env, head, { waitForCI = false } = {}) {
  const sha = env.GITHUB_SHA;
  if (env.GITHUB_EVENT_NAME !== 'workflow_dispatch' || env.GITHUB_REPOSITORY !== 'nasrinaiv0/movo'
      || env.GITHUB_REF !== 'refs/heads/main' || head !== sha || !/^[a-f0-9]{40}$/.test(sha)) {
    throw Error('Dispatch the reviewed main commit in nasrinaiv0/movo.');
  }
  const token = env.MOVO_GITHUB_RELEASE_TOKEN;
  return checkReleaseCI(sha, token, 'apple-app-store-release', waitForCI ? INITIAL_CI_WAIT : {});
}

function blockers(check = run, internal = false) {
  try {
    check(process.cwd(), ['apple', internal ? 'testflight' : 'build']);
    return [];
  } catch (e) {
    return [/^(metadata invalid:|STORE RELEASE HELD: missing internal disclosure |candidate has uncommitted)/.test(e.message)
      ? e.message : 'Check the store metadata.'];
  }
}

function rightsGaps(root, evidence) {
  const {submissionGaps} = require('../check-app-store-rights.cjs');
  return submissionGaps(root,evidence).filter(name=>name !== 'signedDeviceAndLiveBackend');
}

function deliveryRights(root, evidence) {
  const gaps = rightsGaps(root, evidence);
  if (gaps.length) throw Error('App Store pre-upload evidence required: '+gaps.join(', '));
}

// Public distribution readiness only. TestFlight Internal Only uses the
// signed artifact checks and cannot produce an App Store eligible build.
function deliveryReadiness(root) {
  run(root, ['--lint']);
  const {candidate, gaps} = reviewStatus(root, 'apple', 'upload');
  const apple = readRegister(root, 'docs/app-store/submission-evidence.json');
  const rights = rightsGaps(root, apple);
  if (!gaps.length && !rights.length) return {ready:true};

  const sha = execFileSync('git', ['rev-parse','HEAD'], {cwd:root, encoding:'utf8'}).trim();
  const docs = 'https://github.com/nasrinaiv0/movo/blob/'+sha+'/docs';
  const store = readRegister(root,'docs/store-compliance/evidence.json');
  const owner = ownerApprovalNote(root, store, candidate);
  // Use only validator-defined names. Never print free-form reviewer or evidence fields.
  const ownerOnly = [
    ...rights.filter(key => apple.reviews?.[key]?.scope === 'apple-owner-approval'),
    ...gaps.filter(key => store.reviews?.[key]?.scope === 'apple-owner-approval'),
  ];
  return {ready:false, summary: [
    '### Public App Store upload held',
    '',
    'Resolve these records before signing for public upload. This check creates no IPA and contacts no Apple service.',
    ...(owner ? ['',owner] : []),
    '',
    ...(rights.length ? ['- [Apple rights and listing records]('+docs+'/app-store/submission-evidence.json) — '+rights.join(', ')] : []),
    ...(gaps.length ? ['- [Candidate and store records]('+docs+'/store-compliance/evidence.json) — '+gaps.join(', ')] : []),
    '- Source fingerprint for this revision — `'+candidate+'`',
    '',
    ...(ownerOnly.length ? ['Owner-only records still need independent review — '+ownerOnly.join(', '), ''] : []),
    ...(rights.length ? [
      'Finish the Apple rights records first. Add redacted references under `docs/app-store/evidence/` and update the Apple register. '+
      'The source fingerprint will change. Keep the earlier owner decision in its historical record.',
    ] : []),
    'Open [Phase 1 CI](https://github.com/nasrinaiv0/movo/actions/workflows/phase1-ci.yml) for the final source. '+
    'Use **MOVO-store-review-draft** to check the candidate fingerprint and file hashes. Keep unrelated records intact.',
    'Follow [the review instructions]('+docs+'/store-compliance/IPHONE_REVIEW.md#prepare-delivery-or-submission-separately) '+
    'to record independent reviews for the final source. Start a fresh **App Store Production Build** on reviewed main once both checks pass.',
    '',
    'For a separately authorized signed file without delivery, start a new run with **Download IPA only**. '+
    'This saves the IPA in GitHub. It does not make a build available in App Store Connect.',
    ''
  ].join('\n')};
}

// The request check and protected preflight use the same two validators.
function publicHold(root, env) {
  const review = deliveryReadiness(root);
  if (review.ready) return;
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, review.summary);
  console.error(review.summary);
  return 'Public App Store upload held before signing. No IPA was created or uploaded. See the records above.';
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
  const {requested, numeric} = require('./connect.cjs');
  const highest = Number(env.APPLE_HIGHEST);
  const run = Number(env.GITHUB_RUN_NUMBER);
  if (!/^(0|[1-9][0-9]{0,7})$/.test(env.APPLE_HIGHEST) ||
      !/^[1-9][0-9]{0,7}$/.test(env.GITHUB_RUN_NUMBER)) throw Error('Missing or invalid build history.');
  // Apple's dotted components have widths 4, 2 and 2. Carry into the next
  // component rather than producing an invalid .100 suffix.
  // Rejected builds can disappear from both histories. Build 1.0.33 already reached TestFlight.
  const start = Math.max(numeric('1.0.34'), 10000 + run - 1, highest + 1);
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
  if (process.argv[2] === '--check-request') {
    const root = process.cwd();
    if (env.GITHUB_RUN_ATTEMPT !== '1' || execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim() !== env.GITHUB_SHA) {
      throw Error('Start a fresh workflow on the exact reviewed main commit.');
    }
    const {mode, internalOnly} = distribution(env);
    if (mode !== production) {
      console.log(run(root, ['apple', internalOnly ? 'testflight' : 'build']));
      return;
    }
    const hold = publicHold(root, env);
    if (hold) throw Error(hold);
    console.log('Both public upload record checks passed. Signing and delivery still require protected checks.');
    return;
  }
  if (process.argv[2] === '--delivery-readiness') {
    const {ready, summary} = deliveryReadiness(process.cwd());
    if (!env.GITHUB_OUTPUT && !env.GITHUB_STEP_SUMMARY) {
      console.log(summary || 'Both upload record checks passed. Separate owner authorization is required.');
      if (!ready) process.exitCode = 1;
      return;
    }
    if (!ready) {
      console.log('::warning::Public App Store upload held. See the missing reviews in the run summary.');
      fs.appendFileSync(env.GITHUB_STEP_SUMMARY, summary);
    }
    fs.appendFileSync(env.GITHUB_OUTPUT, 'ready='+ready+'\n');
    return;
  }
  if (process.argv[2] === '--delivery-rights') {
    return deliveryRights(process.cwd(),readRegister(process.cwd(),'docs/app-store/submission-evidence.json'));
  }
  if (process.argv[2] === '--allocate') {
    const {number,filename} = await allocate(env);
    fs.appendFileSync(env.GITHUB_OUTPUT, 'number=' + number + '\nfilename=' + filename + '\n');
    return;
  }
  const errors = [];
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const initial = process.argv[2] !== '--recheck';
  if (initial) {
    const { mode, upload, internalOnly } = distribution(env);
    if (String(upload) !== env.UPLOAD_REQUESTED) throw Error('Apple delivery selection mismatch.');
    errors.push(...blockers(run, internalOnly));
    if (mode === production && !errors.length) {
      const hold = publicHold(process.cwd(), env);
      if (hold) errors.push(hold);
    }
    const missing = require('../store-settings.cjs').missingSettings('apple',env,{automatic:true});
    if (missing.length) errors.push('Missing Apple settings — '+missing.join(', '));
  }
  // Report current provenance even when metadata or signing inputs are missing.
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

if (require.main === module) main().catch(error => {
  // JSON parser errors can quote the register's contents.
  console.error(error instanceof SyntaxError ? 'Cannot read the Apple upload records. Check the JSON files.' : error.message);
  process.exitCode = 1;
});
module.exports = { provenance, blockers, unusedArtifact, allocate, deliveryRights, deliveryReadiness };
