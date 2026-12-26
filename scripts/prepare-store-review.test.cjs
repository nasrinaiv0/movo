'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {createHash} = require('node:crypto');
const { draft, report } = require('./prepare-store-review.cjs');
const { COMMON, PLATFORM, FINAL, evidenceGaps } = require('./check-store-compliance.cjs');
const candidate = 'a'.repeat(64);
function fixture(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'review-kit-')));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const dir = path.join(root,'docs/store-compliance/evidence');
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'../build-records.json'), JSON.stringify({
    schemaVersion:1,bundleId:'com.nasrinai.movo',apple:{},google:{},
  }));
  return {root,dir};
}

test('draft binds only mechanical facts, without inheriting a signature or review from another build', t=>{
  const {root,dir} = fixture(t);
  const bytes = Buffer.from('redacted fixture\r\n');
  fs.writeFileSync(path.join(dir,'accountDeletion.md'),bytes);
  fs.writeFileSync(path.join(dir,'manifest.sig'),'old signature');
  const data = draft(root,candidate);
  assert.equal(data.candidate,candidate);
  assert.equal(data.reviews.accountDeletion.sha256,createHash('sha256').update(bytes).digest('hex'));
  assert.equal(data.reviews.accountDeletion.evidence,'docs/store-compliance/evidence/accountDeletion.md');
  for(const entry of Object.values(data.reviews)){
    assert.equal(entry.status,'pending');
    assert.equal(entry.reviewer,null);
    assert.equal(entry.reviewedOn,null);
  }
  assert.equal(Object.keys(data.reviews).length,17);
  for(const platform of ['apple','google']){
    assert.deepEqual(evidenceGaps(root,data,platform,'submission',candidate),[...COMMON,...PLATFORM[platform],...FINAL[platform]]);
  }
  assert.throws(()=>draft(root,'main'),/fingerprint/);
});

test('a complete owner decision is visible for its build and cannot authorize public delivery', t => {
  const {root,dir} = fixture(t);
  const manifest = draft(root,candidate);
  const bytes = Buffer.from('owner decision fixture');
  const evidence = 'docs/store-compliance/evidence/owner.md';
  fs.writeFileSync(path.join(dir,'owner.md'),bytes);
  const decision = {
    status:'complete', scope:'apple-owner-approval', reviewer:'fixture', reviewedOn:'2026-01-01',
    evidence, sha256:createHash('sha256').update(bytes).digest('hex'),
  };
  manifest.ownerApproval = {...decision, build:'1.0.20'};
  for (const key of [...COMMON, ...PLATFORM.apple, ...FINAL.apple]) manifest.reviews[key] = {...decision};
  const rights = {bundleId:manifest.bundleId, reviews:{nameAndTrademark:{...decision}}};
  const summary = (hash=candidate) => report(root,hash,manifest,rights);
  assert.match(summary(), /Apple owner approval complete for build 1\.0\.20 .*same source/);
  assert.match(summary('b'.repeat(64)), /different source/);
  assert.match(summary(), /nameAndTrademark, identityRights/);
  for (const platform of Object.keys(PLATFORM)) {
    assert.deepEqual(evidenceGaps(root,manifest,platform,'submission',candidate),
      [...COMMON, ...PLATFORM[platform], ...FINAL[platform]]);
  }
  assert.equal(draft(root,candidate).ownerApproval,undefined);
  manifest.reviews.identityRights.status = 'reviewed';
  assert.ok(evidenceGaps(root,manifest,'apple','upload',candidate).includes('identityRights'));
  manifest.ownerApproval.build = 'bad\\nvalue';
  assert.doesNotMatch(summary(), /owner approval complete|bad/);
  manifest.ownerApproval.build = '1.0.20';
  fs.appendFileSync(path.join(dir,'owner.md'),'tamper');
  assert.doesNotMatch(summary(), /owner approval complete/);
});

test('never hash empty, linked or ambiguous records into a draft', t=>{
  const {root,dir} = fixture(t);
  fs.writeFileSync(path.join(dir,'identityRights.txt'),'');
  fs.writeFileSync(path.join(dir,'commercialAssetsAndMarketData.pdf'),'document');
  fs.writeFileSync(path.join(dir,'commercialAssetsAndMarketData.md'),'duplicate');
  fs.symlinkSync('commercialAssetsAndMarketData.pdf',path.join(dir,'legalAndPrivacy.pdf'));
  const data = draft(root,candidate);
  for(const name of ['identityRights','commercialAssetsAndMarketData','legalAndPrivacy']){
    assert.equal(data.reviews[name].sha256,null);
    assert.equal(data.reviews[name].evidence,null);
  }
});

test('report separates optional notes, Apple rights and upload checks without consuming Play history', t=>{
  const {root} = fixture(t);
  const worksheet = draft(root,candidate);
  worksheet.reviews.googleStoreSetup.playHistory = {highestUploadedOrReserved:'31',verifiedAt:'1'};
  const summary = report(root,candidate,worksheet,{bundleId:'com.nasrinai.movo',reviews:{}});
  assert.match(summary,/Optional notes/);
  assert.match(summary,/Apple [|] No worksheet needed/);
  assert.match(summary,/cannot see App Store Connect/);
  assert.match(summary,/Name and trademark — nameAndTrademark, identityRights [(]both stores[)]/);
  for (const key of ['identityRights','commercialAssetsAndMarketData','metadataAndReviewAccess','appleStoreSetup']) {
    assert.equal(summary.split(key).length, 2, key);
  }
  const wrong = report(root,candidate,worksheet,{bundleId:'wrong',reviews:{}});
  assert.match(wrong,/Other Apple rights — canonical bundle ID/);
  for(const name of ['appleStoreSetup','googleStoreSetup','nameAndTrademark','Store compliance records','Rights and licensing',candidate]){
    assert.ok(summary.includes(name),name);
  }
  assert.doesNotMatch(summary,/play_version_baseline_stale|REVIEW_PUBLIC_KEY|manifest\.sig|Ed25519/);
  assert.doesNotMatch(summary,/signedDeviceAndLiveBackend|PurchaseLifecycle|androidBinaryAndWear/);
});

test('store summary separates platform gaps and never treats a signature file as approval', t => {
  const {root,dir} = fixture(t);
  const manifest = draft(root,candidate);
  for (const name of [...COMMON, ...PLATFORM.google]) {
    const bytes = Buffer.from('synthetic ' + name);
    fs.writeFileSync(path.join(dir,name+'.txt'),bytes);
    manifest.reviews[name] = {status:'reviewed', reviewer:'fixture', reviewedOn:'2026-01-01',
      sha256:createHash('sha256').update(bytes).digest('hex'), evidence:'docs/store-compliance/evidence/'+name+'.txt'};
  }
  const summary = () => report(root,candidate,manifest,{bundleId:'com.nasrinai.movo',reviews:{}});
  const before = summary();
  assert.match(before,/Name and trademark — nameAndTrademark/);
  assert.doesNotMatch(before,/identityRights/);
  fs.writeFileSync(path.join(dir,'manifest.sig'),'unverified');
  const result = summary();
  assert.equal(result,before);
  assert.match(result,/Apple \| .* \| Incomplete/);
  assert.match(result,/Google Play \| .* \| Records present.*still need verification/);
  for (const workflow of ['ios-build.yml','android-test-aab.yml']) {
    assert.ok(result.includes('/actions/workflows/'+workflow));
    assert.ok(fs.existsSync(path.resolve(__dirname,'../.github/workflows',workflow)));
  }
  assert.doesNotMatch(result,/google-play-release.yml|apple-app-store-release.yml/);
});

test('setting checks identify missing values without copying secrets to the report',()=>{
  const { missingSettings } = require('./store-settings.cjs');
  const apple = {HAS_APPLE_TEAM_ID:'true', BUILD_NUMBER:'42', HAS_MOVO_DISTRIBUTION_KEY:'true'};
  const api = ['APPLE_API_ISSUER_ID','APPLE_API_KEY_ID','APPLE_API_PRIVATE_KEY'];
  assert.deepEqual(missingSettings('apple',apple),api);
  for(const key of api) apple['HAS_'+key]='true';
  assert.deepEqual(missingSettings('apple',apple),[]);
  delete apple.HAS_MOVO_DISTRIBUTION_KEY;
  assert.match(missingSettings('apple',apple).join(' '),/MOVO_DISTRIBUTION_KEY/);
  apple.HAS_APPLE_DISTRIBUTION_CERTIFICATE_BASE64 = 'true';
  apple.HAS_APPLE_DISTRIBUTION_CERTIFICATE_PASSWORD = 'true';
  assert.deepEqual(missingSettings('apple',apple),[]);
  delete apple.BUILD_NUMBER;
  assert.deepEqual(missingSettings('apple',apple),['APPLE_APP_PROVISIONING_PROFILE_BASE64','APPLE_WATCH_PROVISIONING_PROFILE_BASE64']);
  const play = {HAS_PLAY_UPLOAD_KEY_ALIAS:'unexpected-sensitive-content'};
  const errors = missingSettings('google',play);
  assert.ok(errors.includes('PLAY_UPLOAD_KEY_ALIAS'));
  assert.ok(!errors.includes('PLAY_UPLOAD_CERT_SHA256'));
  assert.ok(errors.includes('REACT_APP_SUPABASE_URL'));
  assert.ok(!errors.join('').includes('unexpected-sensitive-content'));
  for(const name of errors) play['HAS_'+name]='true';
  assert.deepEqual(missingSettings('google',play),[]);
  assert.throws(()=>missingSettings('unknown',{}));
});

test('workflow settings flags are booleans only, with no direct keystore or API key exposure',()=>{
  for(const file of ['apple-app-store-release','google-play-release']){
    const text=fs.readFileSync(path.resolve(__dirname,'../.github/workflows/'+file+'.yml'),'utf8');
    for (const key of ['MOVO_OWNER_REVIEW_PUBLIC_KEY','MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY']) {
      assert.ok(!text.includes(key));
    }
    assert.doesNotMatch(text, /manifest\.sig|Ed25519|MOVO_REVIEWED_PLAY_|google history/i);
    const flags=text.split('\n').map(line=>line.trim()).filter(line=>line.startsWith('HAS_'));
    assert.equal(flags.length,file.startsWith('apple')?9:6);
    for(const line of flags){
      const name = line.split(':')[0].slice(4);
      const source = name === 'REACT_APP_SUPABASE_URL' ? 'vars' : 'secrets';
      assert.equal(line, "HAS_"+name+": ${{ "+source+"."+name+" != '' }}");
    }
  }
});

test('the worksheet never imports a previous signer or requests a key', t => {
  const {root,dir} = fixture(t);
  for (const name of ['ownerReview','independentReview']) {
    fs.writeFileSync(path.join(dir,name+'.md'),'synthetic');
  }
  const worksheet = draft(root,candidate);
  assert.equal(worksheet.schemaVersion,3);
  assert.deepEqual(Object.keys(worksheet.reviews).sort(),
    [...COMMON,...PLATFORM.apple,...PLATFORM.google,...FINAL.apple,...FINAL.google].sort());
  const summary = report(root,candidate,worksheet,{bundleId:'com.nasrinai.movo',reviews:{}});
  assert.doesNotMatch(JSON.stringify(worksheet)+summary,/ownerReview|independentReview|REVIEW_PUBLIC_KEY|manifest\.sig/);
  for (const version of [1,2,4]) assert.throws(() => draft(root,candidate,version),/unsupported review schema/);
});
