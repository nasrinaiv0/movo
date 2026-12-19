'use strict';

// Public review preparation only. Never import CI credentials or edit the signed register.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { SHARED, reviewPolicy, PLATFORM, FINAL, evidenceGaps, playHistory, sourceFingerprint } = require('./check-store-compliance.cjs');
const { submissionGaps } = require('./check-app-store-rights.cjs');
const folder = 'docs/store-compliance/evidence';

function draft(root, candidate, schemaVersion) {
  if (!/^[0-9a-f]{64}$/.test(candidate)) throw Error('Invalid source fingerprint');
  const dir = path.join(root,folder);
  const names = fs.existsSync(dir) && fs.realpathSync(dir) === dir ? fs.readdirSync(dir) : [];
  const reviews = {};
  for (const key of [...SHARED,reviewPolicy({schemaVersion}).row,...PLATFORM.apple,...PLATFORM.google,...FINAL.apple,...FINAL.google]) {
    const entry = {status:'pending', reviewer:null, reviewedOn:null, evidence:null, sha256:null};
    reviews[key] = entry;
    const matches = names.filter(name=>name.startsWith(key+'.') && /\.(?:txt|md|pdf|json|png|jpg)$/.test(name)
      && name.split('.').length === 2);
    if (matches.length !== 1) continue;
    const file = path.join(dir,matches[0]);
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || !stat.size || fs.realpathSync(file) !== file) continue;
    entry.evidence = folder+'/'+matches[0];
    entry.sha256 = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  }
  return {schemaVersion, bundleId:'com.nasrinai.movo', candidate, reviews};
}

function report(root, candidate, manifest, rights) {
  const policy = reviewPolicy(manifest);
  const gaps = platform => evidenceGaps(root,manifest,platform,'upload',candidate);
  const apple = gaps('apple');
  const google = gaps('google');
  const history = playHistory(manifest.reviews?.googleStoreSetup);
  if (history?.error) google.push(history.error);
  const appleRights = submissionGaps(root,rights).filter(k => k !== 'signedDeviceAndLiveBackend');
  const list = names => names.join(', ') || 'No missing entries detected';
  const sig = path.join(root,folder,'manifest.sig');
  const present = fs.existsSync(sig) && fs.realpathSync(sig) === sig && fs.lstatSync(sig).isFile() && fs.statSync(sig).size > 0;
  const status = missing => missing || !present
    ? 'Incomplete. Resolve the items below before signing.'
    : 'Records present. Signature, credentials and authorization still need verification.';
  return [
    '### MOVO store upload checklist',
    '',
    '| Store | Committed records |',
    '| --- | --- |',
    '| Apple | ' + status(appleRights.length || apple.length) + ' |',
    '| Google Play | ' + status(google.length) + ' |',
    '',
    'For testing, use [iPhone and iPad simulators](https://github.com/nasrinaiv0/movo/actions/workflows/ios-build.yml) or [Build Android Test AAB](https://github.com/nasrinaiv0/movo/actions/workflows/android-test-aab.yml) on main with the defaults.',
    'Check the [build guide](https://github.com/nasrinaiv0/movo#build-for-apple-or-android) before starting a production build.',
    '',
    'Source fingerprint  `'+candidate+'`',
    '',
    'Outstanding items in the committed records',
    '- Apple rights first — '+list(appleRights),
    '- Both stores — '+list(apple.filter(k=>google.includes(k))),
    '- Apple only — '+list(apple.filter(k=>!google.includes(k))),
    '- Google only — '+list(google.filter(k=>!apple.includes(k))),
    '- Signature ('+policy.role+') manifest.sig — '+(present?'present, unverified':'missing'),
    '',
    'This report grants no approval. It cannot inspect protected secrets or validate a signature.',
    'Register only the '+policy.role+' public key in '+policy.key+' in both release environments.',
    'Finish Apple rights changes before signing. They change the fingerprint.',
    'Download MOVO-store-review-draft from this run for a fresh worksheet. All entries begin pending.',
    'Keep existing verified records separate. Never replace them with the worksheet.',
    '[iPhone review instructions](https://github.com/nasrinaiv0/movo/blob/main/docs/store-compliance/IPHONE_REVIEW.md)',
    ''
  ].join('\n');
}

function prepare(root, destination) {
  const candidate = sourceFingerprint(root);
  const read = file => JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));
  const manifest = read('docs/store-compliance/evidence.json');
  const summary = report(root,candidate,manifest,read('docs/app-store/submission-evidence.json'));
  const worksheet = draft(root,candidate,manifest.schemaVersion);
  fs.mkdirSync(destination,{mode:0o700});
  fs.writeFileSync(path.join(destination,'evidence.DRAFT.json'),JSON.stringify(worksheet,null,2)+'\n',{flag:'wx'});
  fs.writeFileSync(path.join(destination,'Checklist.md'),summary,{flag:'wx'});
  return summary;
}

if (require.main === module) {
  const summary = prepare(path.resolve(__dirname,'..'),path.join(process.env.RUNNER_TEMP,'movo-review-draft'));
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary);
}
module.exports = { draft, report, prepare };
