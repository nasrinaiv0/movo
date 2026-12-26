'use strict';

// Public review preparation only. Never import CI credentials or edit the committed register.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { COMMON, REVIEW_SCHEMA, PLATFORM, FINAL, recordNote, ownerApprovalNote, evidenceGaps, readRegister, sourceFingerprint } = require('./check-store-compliance.cjs');
const { submissionGaps } = require('./check-app-store-rights.cjs');
const folder = 'docs/store-compliance/evidence';

function draft(root, candidate, schemaVersion = REVIEW_SCHEMA) {
  if (schemaVersion !== REVIEW_SCHEMA) throw Error('unsupported review schema');
  if (!/^[0-9a-f]{64}$/.test(candidate)) throw Error('Invalid source fingerprint');
  const dir = path.join(root,folder);
  const names = fs.existsSync(dir) && fs.realpathSync(dir) === dir ? fs.readdirSync(dir) : [];
  const reviews = {};
  for (const key of [...COMMON,...PLATFORM.apple,...PLATFORM.google,...FINAL.apple,...FINAL.google]) {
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
  const gaps = platform => evidenceGaps(root,manifest,platform,'upload',candidate);
  const owner = ownerApprovalNote(root,manifest,candidate);
  const apple = gaps('apple');
  const google = gaps('google');
  const appleRights = submissionGaps(root,rights).filter(k => k !== 'signedDeviceAndLiveBackend');
  // Group related references for display only. Each validator still reports its own gaps.
  const topics = [
    ['Name and trademark', 'nameAndTrademark', 'identityRights'],
    ['Assets and licences', 'originalAssetsAndLicenses', 'commercialAssetsAndMarketData'],
    ['Single App Store record', 'singleAppStoreRecord', 'appleStoreSetup'],
    ['Listing and screenshots', 'storeMetadataAndScreenshots', 'metadataAndReviewAccess'],
  ];
  const missing = new Set([...appleRights, ...apple]);
  const grouped = new Set(topics.flatMap(([, ...keys]) => keys));
  const references = topics.flatMap(([label, ...keys]) => {
    const open = keys.filter(key => missing.has(key)).map(key => google.includes(key) ? key+' (both stores)' : key);
    return open.length ? ['- '+label+' — '+open.join(', ')] : [];
  });
  const list = names => names.join(', ') || 'No missing entries detected';
  const status = missing => missing ? 'Incomplete repository records' : 'Records present. Credentials and authorization still need verification.';
  return [
    '<details><summary>Store review details</summary>',
    '',
    ...(owner ? [owner,''] : []),
    '| Store | Optional notes before upload | Repository evidence for upload |',
    '| --- | --- | --- |',
    '| Apple | ' + recordNote(root,'apple') + ' | ' + status(appleRights.length || apple.length) + ' |',
    '| Google Play | ' + recordNote(root,'google') + ' | ' + status(google.length) + ' |',
    '',
    'For testing, use [iPhone and iPad simulators](https://github.com/nasrinaiv0/movo/actions/workflows/ios-build.yml) or [Build Android Test AAB](https://github.com/nasrinaiv0/movo/actions/workflows/android-test-aab.yml) on main with the defaults.',
    'Check the [build guide](https://github.com/nasrinaiv0/movo#build-for-apple-or-android) before starting a production build.',
    '',
    'Source fingerprint  `'+candidate+'`',
    '',
    'Missing repository records for upload. This report cannot see App Store Connect or Google Play review status.',
    'Reuse existing evidence wherever it covers the same release and scope. Shared records also apply to Google Play.',
    '',
    ...references,
    '- Other Apple rights — '+list(appleRights.filter(k=>!grouped.has(k))),
    '- Other shared records — '+list(apple.filter(k=>!grouped.has(k) && google.includes(k))),
    '- Other Apple candidate records — '+list(apple.filter(k=>!grouped.has(k) && !google.includes(k))),
    '- Google only — '+list(google.filter(k=>!apple.includes(k))),
    '',
    'This report grants no approval. It cannot inspect protected settings or Play history.',
    'Finish source and Apple rights changes before recording the candidate fingerprint.',
    'Optional blank template: MOVO-store-review-draft. Pending defaults do not describe prior approvals.',
    'Keep existing verified records separate. Never replace them with the worksheet.',
    '[iPhone review instructions](https://github.com/nasrinaiv0/movo/blob/main/docs/store-compliance/IPHONE_REVIEW.md)',
    '',
    '</details>',
    ''
  ].join('\n');
}

function prepare(root, destination) {
  const candidate = sourceFingerprint(root);
  const manifest = readRegister(root,'docs/store-compliance/evidence.json');
  const summary = report(root,candidate,manifest,readRegister(root,'docs/app-store/submission-evidence.json'));
  const worksheet = draft(root,candidate,manifest.schemaVersion);
  fs.mkdirSync(destination,{mode:0o700});
  fs.writeFileSync(path.join(destination,'evidence.DRAFT.json'),JSON.stringify(worksheet,null,2)+'\n',{flag:'wx'});
  return summary;
}

if (require.main === module) {
  const summary = prepare(path.resolve(__dirname,'..'),path.join(process.env.RUNNER_TEMP,'movo-review-draft'));
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary);
}
module.exports = { draft, report, prepare };
