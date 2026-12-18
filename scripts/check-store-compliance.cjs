'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { verifyAttestation } = require('./store-compliance-attestation.cjs');
const BASE = 'docs/store-compliance';
const COMMON = ['identityRights', 'commercialAssetsAndMarketData', 'legalAndPrivacy', 'ageAndFinancialDeclarations', 'moderationAndAIConsent', 'accountDeletion', 'internationalAvailability', 'metadataAndReviewAccess', 'independentReview'];
const PLATFORM = { apple: ['applePrivacyAndExport', 'appleStoreSetup'], google: ['googleDataSafetyAndFinancial', 'googleStoreSetup'] };
const FINAL = { apple: ['appleSignedDeviceAndLiveBackend','appleStorePurchaseLifecycle'], google: ['googleSignedDeviceAndLiveBackend','googleStorePurchaseLifecycle','androidBinaryAndWear'] };
function sourceFingerprint(root) {
  const tree = execFileSync('git',['ls-tree','-r','-z','HEAD'],{cwd:root,encoding:'utf8',maxBuffer:32*1024*1024});
  const excluded = file => file === BASE+'/evidence.json' || file.startsWith(BASE+'/evidence/') || file === 'docs/PR_PROGRESS.md';
  const dirty = execFileSync('git',['diff','--name-only','-z','HEAD','--'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
  const untracked = execFileSync('git',['ls-files','--others','--exclude-standard','-z'],{cwd:root,encoding:'utf8'});
  if (dirty.length || untracked) throw Error('candidate has uncommitted or untracked changes');
  const records = tree.split('\0').filter(line=>line && !excluded(line.slice(line.indexOf('\t')+1)));
  return crypto.createHash('sha256').update(records.join('\0')).digest('hex');
}
function read(root, file) { return JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')); }
function metadataGaps(m) {
  const gaps = [];
  if (m?.bundleId !== 'com.nasrinai.movo' || m?.packageName !== 'com.nasrinai.movo') gaps.push('identity');
  if (m?.minimumAge !== 18 || m?.google?.targetAudience !== '18+' || m?.apple?.ageOverride !== '18+') gaps.push('age');
  for (const [platform, fields] of Object.entries({apple:{name:30, subtitle:30, promotionalText:170, keywords:100, description:4000},google:{name:30, shortDescription:80, description:4000}})) {
    for (const [key,max] of Object.entries(fields)) {
      const value = m?.[platform]?.[key];
      if (typeof value !== 'string' || !value.trim() || Array.from(value).length > max || (key === 'keywords' && Buffer.byteLength(value,'utf8') > max)) gaps.push(platform+'.'+key);
    }
  }
  const publicPages = {privacyUrl:'/privacy', termsUrl:'/terms', deletionUrl:'/account-deletion.html', supportUrl:'/support.html'};
  for (const [key, route] of Object.entries(publicPages)) {
    if (m?.[key] !== 'https://movo.nasrinai.com' + route) gaps.push(key);
  }
  if (m?.supportEmail !== 'support@nasrinai.com') gaps.push('supportEmail');
  return gaps;
}
function validReviewDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return date.getTime() <= Date.now() && date.toISOString().slice(0, 10) === value;
}
function evidenceGaps(root, e, platform, stage, candidate) {
  if (!Object.hasOwn(PLATFORM,platform) || !['upload','submission'].includes(stage) || !/^[a-f0-9]{64}$/.test(candidate || '')) throw Error('invalid platform, stage or candidate');
  const gaps = [];
  if (e?.schemaVersion !== 1 || e?.candidate !== candidate || e?.bundleId !== 'com.nasrinai.movo') gaps.push('candidate identity');
  const required = [...COMMON, ...PLATFORM[platform], ...(stage === 'submission' ? FINAL[platform] : [])];
  for (const key of required) {
    const r = e?.reviews?.[key];
    try {
      if (r?.status !== 'reviewed' || typeof r.reviewer !== 'string' || !r.reviewer.trim() || !validReviewDate(r.reviewedOn) || !/^[a-f0-9]{64}$/.test(r.sha256 || '') || typeof r.evidence !== 'string' || !/^docs\/store-compliance\/evidence\/[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(r.evidence)) throw Error();
      const file = path.resolve(root,r.evidence);
      const dir = path.resolve(root,BASE,'evidence');
      if (fs.realpathSync(dir) !== dir || fs.realpathSync(file) !== file || !fs.lstatSync(file).isFile()) throw Error();
      const data = fs.readFileSync(file);
      if (!data.length || crypto.createHash('sha256').update(data).digest('hex') !== r.sha256) throw Error();
    } catch { gaps.push(key); }
  }
  return gaps;
}
function playHistory(review) {
  if (!review || !Object.hasOwn(review, 'playHistory')) return null;
  const { manualBaseline } = require('../api/lib/play-version');
  return manualBaseline({
    MOVO_PLAY_VERSION_FLOOR: review.playHistory?.highestUploadedOrReserved,
    MOVO_PLAY_VERSION_VERIFIED_AT: review.playHistory?.verifiedAt,
  }, Math.floor(Date.now() / 1000));
}
// A presence flag can identify missing inputs before CI. Only run() verifies
// the signature and can emit signed Play history for the version check.
function reviewInputs(root, platform, stage, hasKey) {
  const candidate = sourceFingerprint(root);
  const manifest = read(root, BASE+'/evidence.json');
  const gaps = evidenceGaps(root, manifest, platform, stage, candidate);
  // Report independent prerequisites together, even before the first review.
  if (!hasKey) gaps.push('missing MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY');
  if (!fs.existsSync(path.join(root,BASE,'evidence','manifest.sig'))) gaps.push('missing evidence/manifest.sig');
  return { manifest, gaps };
}
function run(root, args, env = process.env) {
  const m = read(root,BASE+'/metadata.json');
  const errors = metadataGaps(m);
  if (errors.length) throw Error('metadata invalid: '+errors.join(', '));
  if (args.length === 1 && args[0] === '--fingerprint') return sourceFingerprint(root);
  if (args.length === 1 && args[0] === '--lint') return 'Metadata structure PASS; no release approval.';
  if (args.length !== 2) throw Error('usage: --lint OR apple|google upload|submission OR --fingerprint');
  const [platform,stage] = args;
  const key = env.MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY;
  const { manifest, gaps } = reviewInputs(root, platform, stage, Boolean(key?.trim()));
  if (gaps.length) throw Object.assign(Error('STORE RELEASE HELD: '+gaps.join(', ')), { gaps });
  try {
    verifyAttestation(root, key);
  } catch {
    throw Error('STORE RELEASE HELD: independent attestation invalid. Check the public Ed25519 PEM and manifest.sig against the exact evidence.json bytes.');
  }
  // Optional Play history is covered by the same independent manifest signature.
  // Emit only validated integers after candidate, evidence and signature checks.
  if (platform === 'google' && stage === 'upload') {
    const baseline = playHistory(manifest.reviews.googleStoreSetup);
    if (baseline) {
      if (baseline.error) throw Object.assign(Error('STORE RELEASE HELD: ' + baseline.error), { code: 'PLAY_HISTORY' });
      if (env.GITHUB_OUTPUT) {
        fs.appendFileSync(env.GITHUB_OUTPUT,
          'play_floor=' + baseline.floor + '\nplay_verified_at=' + baseline.verifiedAt + '\n');
      }
    }
  }
  return 'Evidence integrity and independent attestation verified; human authorization and store review still required.';
}
if (require.main === module) {
  try {
    console.log(run(path.resolve(__dirname,'..'),process.argv.slice(2)));
  } catch (error) {
    const message = /^(STORE RELEASE HELD:|metadata invalid:|candidate has uncommitted)/.test(error.message)
      ? error.message : 'Cannot verify store release inputs. Check the clean checkout and review files.';
    console.error(message);
    if (process.env.GITHUB_STEP_SUMMARY && process.argv[2] === 'google') {
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, [
        '### Google Play release blocked before signing', '', message, '',
        'Open the [Phase 1 checklist](https://github.com/nasrinaiv0/movo/actions/workflows/phase1-ci.yml) for this commit.',
        'Check the public key in **google-play-release** and follow the [reviewer instructions](https://github.com/nasrinaiv0/movo/blob/main/docs/store-compliance/IPHONE_REVIEW.md).',
        'A new version code or rerun cannot replace a missing review.', ''
      ].join('\n'));
    }
    process.exitCode=1;
  }
}
module.exports = { COMMON, PLATFORM, FINAL, sourceFingerprint, metadataGaps, evidenceGaps, playHistory, reviewInputs, run };
