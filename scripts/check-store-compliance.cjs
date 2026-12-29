'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const BASE = 'docs/store-compliance';
const REVIEW_SCHEMA = 3;
const standardEula = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
const COMMON = ['identityRights', 'commercialAssetsAndMarketData', 'legalAndPrivacy', 'ageAndFinancialDeclarations', 'moderationAndAIConsent', 'accountDeletion', 'internationalAvailability', 'metadataAndReviewAccess'];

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
function readRegister(root, file) {
  const location = path.resolve(root,file);
  if (fs.realpathSync(location) !== location || !fs.lstatSync(location).isFile()) throw Error('Invalid register');
  return JSON.parse(fs.readFileSync(location, 'utf8'));
}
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
  if (typeof m?.apple?.description !== 'string' ||
      !m.apple.description.split(/\r?\n/).includes(standardEula)) gaps.push('apple.eula');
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
function verifiedRecord(root,r) {
  return r?.status === 'reviewed' && r.scope !== 'apple-owner-approval' && validEvidence(root,r);
}

// Owner confirmation is report-only. It never satisfies a public review check.
function ownerApprovalNote(root, manifest, candidate) {
  const row = manifest?.ownerApproval;
  if (manifest?.bundleId !== 'com.nasrinai.movo' || !/^[a-f0-9]{64}$/.test(manifest.candidate || '') ||
      row?.status !== 'complete' || row.scope !== 'apple-owner-approval' ||
      typeof row.build !== 'string' || !/^\d{1,4}(?:\.\d{1,2}){0,2}$/.test(row.build) || !validEvidence(root,row)) return '';
  const match = candidate === manifest.candidate ? 'same source' : 'different source';
  return 'Apple owner approval complete for build '+row.build+' ('+row.reviewedOn+', '+match+'). Public release evidence is checked separately.';
}

function validEvidence(root,r) {
  try {
    if (typeof r.reviewer !== 'string' || !r.reviewer.trim() || !validReviewDate(r.reviewedOn) || typeof r.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(r.sha256 || '') || typeof r.evidence !== 'string' || !/^docs\/store-compliance\/evidence\/[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(r.evidence)) throw Error();
    const file = path.resolve(root,r.evidence);
    const dir = path.resolve(root,BASE,'evidence');
    if (fs.realpathSync(dir) !== dir || fs.realpathSync(file) !== file || !fs.lstatSync(file).isFile()) throw Error();
    const data = fs.readFileSync(file);
    if (!data.length || crypto.createHash('sha256').update(data).digest('hex') !== r.sha256) throw Error();
    return true;
  } catch { return false; }
}

// The two local record categories are optional planning notes. Never grant
// upload clearance from a build, even if every local note is complete.
const BUILD_RECORDS = {storeDeclarations:'Store compliance records', rightsAndLicensing:'Rights and licensing'};
function buildGaps(root,platform) {
  if (!Object.hasOwn(PLATFORM,platform)) throw Error('Unknown store');
  const register = readRegister(root, BASE+'/build-records.json');
  if (register?.schemaVersion !== 1 || register.bundleId !== 'com.nasrinai.movo') throw Error('Invalid register');
  return Object.entries(BUILD_RECORDS).filter(([name]) => !verifiedRecord(root,register[platform]?.[name]))
    .map(([,label]) => label);
}

function recordNote(root, platform) {
  // Optional planning notes are independent of both Apple evidence checks.
  if (platform === 'apple') return 'No worksheet needed. Use existing applicable evidence before upload.';
  try {
    const gaps = buildGaps(root,platform);
    return gaps.length ? 'Review before upload — '+gaps.join(', ')
      : 'Optional records match their files. Recheck applicability before upload.';
  } catch {
    return 'Review store declarations and applicable rights before upload.';
  }
}

function evidenceGaps(root, e, platform, stage, candidate) {
  if (!Object.hasOwn(PLATFORM,platform) || !['upload','submission'].includes(stage) || !/^[a-f0-9]{64}$/.test(candidate || '')) throw Error('invalid platform, stage or candidate');
  // Do not silently reinterpret a register prepared under an older policy.
  if (e?.schemaVersion !== REVIEW_SCHEMA) throw Error('STORE RELEASE HELD: unsupported review schema');
  const gaps = [];
  if (e.candidate !== candidate || e.bundleId !== 'com.nasrinai.movo') gaps.push('candidate identity');
  const required = [...COMMON, ...PLATFORM[platform], ...(stage === 'submission' ? FINAL[platform] : [])];
  for (const key of required) {
    if (!verifiedRecord(root, e.reviews?.[key])) gaps.push(key);
  }
  return gaps;
}

function reviewStatus(root, platform, stage) {
  const manifest = readRegister(root, BASE+'/evidence.json');
  const candidate = sourceFingerprint(root);
  return {candidate, gaps: evidenceGaps(root, manifest, platform, stage, candidate)};
}

// Both TestFlight exports require the same clean candidate and disclosures.
// The protected release job binds the audience, owner and signed IPA separately.
// Public distribution and submission still use the independent evidence checks below.
function testFlightSource(root, eligible) {
  const candidate = sourceFingerprint(root);
  for (const file of ['privacy.html','terms.html','account-deletion.html','support.html','third-party-notices.txt']) {
    const location = path.resolve(root,'public',file);
    const stat = fs.lstatSync(location, {throwIfNoEntry:false});
    if (!stat?.isFile() || fs.realpathSync(location) !== location ||
        stat.size < (file === 'third-party-notices.txt' ? 1000 : 1)) {
      throw Error('STORE RELEASE HELD: missing TestFlight disclosure '+file);
    }
  }
  const audience = eligible ? 'App Store eligible TestFlight' : 'TestFlight Internal Only';
  return audience+' — clean source '+candidate+' and disclosures verified. Check the exported IPA before delivery.';
}

function run(root, args) {
  const m = readRegister(root, BASE+'/metadata.json');
  const errors = metadataGaps(m);
  if (errors.length) throw Error('metadata invalid: '+errors.join(', '));
  if (args.length === 1 && args[0] === '--fingerprint') return sourceFingerprint(root);
  if (args.length === 1 && args[0] === '--lint') return 'Metadata structure PASS; no release approval.';
  if (args.length !== 2) throw Error('usage: --lint OR apple testflight|testflight-eligible OR apple|google build|upload|submission OR --fingerprint');
  const [platform,stage] = args;
  if (!Object.hasOwn(PLATFORM,platform)) throw Error('invalid platform');
  if (platform === 'apple' && ['testflight','testflight-eligible'].includes(stage)) {
    return testFlightSource(root, stage === 'testflight-eligible');
  }
  if (stage === 'build') {
    // Do not access the optional records, approval files or signing environment here.
    const action = platform === 'apple' ? 'public distribution' : 'upload';
    return 'Store metadata checked. Review declarations and applicable rights before '+action+'. No upload or submission approval.';
  }
  if (!['upload','submission'].includes(stage)) throw Error('invalid stage');
  const {gaps} = reviewStatus(root, platform, stage);
  if (gaps.length) throw Object.assign(Error('STORE RELEASE HELD: '+gaps.join(', ')), { gaps });
  return 'Candidate and '+stage+' records verified. Separate authorization and store review still required.';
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
        'See the [store build records](https://github.com/nasrinaiv0/movo/blob/main/docs/store-compliance/OWNER_RELEASE.md).',
        'Confirm the upload certificate and unused version in Play Console before upload.', ''
      ].join('\n'));
    }
    process.exitCode=1;
  }
}
module.exports = { standardEula, buildGaps, recordNote, ownerApprovalNote, REVIEW_SCHEMA, COMMON, PLATFORM, FINAL, sourceFingerprint, readRegister, metadataGaps, evidenceGaps, reviewStatus, run };
