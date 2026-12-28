'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { draft } = require('../prepare-store-review.cjs');
const { sourceFingerprint, COMMON, PLATFORM, run } = require('../check-store-compliance.cjs');
const { deliveryReadiness, deliveryRights } = require('./preflight.cjs');

// Exercise the command as an unprivileged runner with no signing settings or GitHub token.
function request(root, mode, overrides = {}) {
  const summary = path.join(root, '.git', 'request-summary');
  fs.writeFileSync(summary, '');
  const sha = execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
  const child = spawnSync(process.execPath, [require.resolve('./preflight.cjs'), '--check-request'], {
    cwd:root, encoding:'utf8', env:{PATH:process.env.PATH, GITHUB_SHA:sha, GITHUB_RUN_ATTEMPT:'1',
      GITHUB_STEP_SUMMARY:summary, MOVO_DISTRIBUTION:mode, ...overrides}
  });
  return {status:child.status, log:child.stdout+child.stderr, summary:fs.readFileSync(summary,'utf8')};
}

test('both TestFlight exports require clean source and disclosures without changing the submission checks', t => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'movo-internal-')));
  t.after(() => fs.rmSync(root, {recursive:true,force:true}));
  const git = (...args) => execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
  const save = () => {
    git('add','.');
    git('-c','user.name=Fixture','-c','user.email=test@example.invalid','commit','-qm','fixture');
  };
  git('init','-q');
  for (const file of ['docs/store-compliance/metadata.json','docs/store-compliance/evidence.json',
    'docs/app-store/submission-evidence.json','public/privacy.html','public/terms.html',
    'public/account-deletion.html','public/support.html','public/third-party-notices.txt']) {
    fs.mkdirSync(path.join(root,path.dirname(file)), {recursive:true});
    fs.copyFileSync(path.resolve(__dirname,'../..',file),path.join(root,file));
  }
  save();
  const check = () => run(root,['apple','testflight']);
  assert.match(check(),/TestFlight Internal Only/);
  assert.equal(request(root,'TestFlight Internal Build').status, 0);
  assert.equal(request(root,'Download IPA only').status, 0);
  const eligible = () => request(root,'App Store Production Build');
  assert.equal(eligible().status, 0);
  assert.match(eligible().log,/App Store eligible TestFlight/);
  assert.doesNotMatch(eligible().log,/Internal Only|approved/i);
  for (const mode of ['App Store Production Build','TestFlight Internal Build']) {
    assert.equal(request(root,mode,{GITHUB_RUN_ATTEMPT:'2'}).status,1);
    assert.equal(request(root,mode,{GITHUB_SHA:'f'.repeat(40)}).status,1);
  }
  assert.throws(()=>run(root,['google','testflight-eligible']),/invalid stage/);
  assert.equal(request(root,'unknown').status, 1);
  assert.equal(request(root,'Download IPA only',{GITHUB_SHA:'a'.repeat(40)}).status, 1);
  assert.equal(request(root,'Download IPA only',{GITHUB_RUN_ATTEMPT:'2'}).status, 1);
  for (const stage of ['upload','submission']) assert.throws(()=>run(root,['apple',stage]),/STORE RELEASE HELD/);
  assert.throws(()=>run(root,['google','testflight']),/invalid stage/);
  const file = path.join(root,'docs/store-compliance/metadata.json');
  const metadata = JSON.parse(fs.readFileSync(file));
  fs.writeFileSync(file, JSON.stringify({...metadata, privacyUrl:'http://invalid.example'}));
  assert.throws(check,/metadata invalid: privacyUrl/);
  assert.match(eligible().log,/metadata invalid: privacyUrl/);
  fs.writeFileSync(file,JSON.stringify(metadata));
  assert.throws(check,/uncommitted/);
  assert.match(eligible().log,/uncommitted/);
  save();
  fs.writeFileSync(path.join(root,'public/third-party-notices.txt'),'');
  save();
  assert.throws(check,/third-party-notices/);
  assert.equal(request(root,'TestFlight Internal Build').status, 1);
  assert.equal(eligible().status,1);
  assert.match(eligible().log,/third-party-notices/);
});

test('the independent public distribution audit stays strict and separate from an eligible TestFlight upload', t => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'movo-apple-records-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const write = (file, value) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), {recursive: true});
    fs.writeFileSync(path.join(root, file), typeof value === 'string' ? value : JSON.stringify(value));
  };
  const save = () => {
    git('add', '.');
    git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'fixture');
  };
  const check = () => {
    const output = path.join(root, '.git', 'output');
    const summary = path.join(root, '.git', 'summary');
    for (const file of [output, summary]) fs.writeFileSync(file, '');
    const child = spawnSync(process.execPath, [require.resolve('./preflight.cjs'), '--delivery-readiness'], {
      cwd: root, encoding: 'utf8', env: {...process.env, GITHUB_OUTPUT:output, GITHUB_STEP_SUMMARY:summary}
    });
    return {status:child.status, out:fs.readFileSync(output,'utf8').trim(),
      report:fs.readFileSync(summary,'utf8'), log:child.stdout+child.stderr};
  };
  const storeFile = 'docs/store-compliance/evidence.json';
  const appleFile = 'docs/app-store/submission-evidence.json';
  const oldOwner = {status:'complete',scope:'apple-owner-approval',reviewer:'PRIVATE fixture'};
  const apple = {bundleId:'com.nasrinai.movo', reviews:{nameAndTrademark:oldOwner}};
  const pending = draft(root, '0'.repeat(64));
  pending.reviews.identityRights = oldOwner;
  pending.candidate = null;
  git('init', '-q');
  write('docs/store-compliance/metadata.json', require('../../docs/store-compliance/metadata.json'));
  for (const file of ['privacy.html','terms.html','support.html','account-deletion.html','third-party-notices.txt']) {
    write('public/'+file, file.endsWith('.txt') ? 'x'.repeat(1024) : 'synthetic disclosure');
  }
  write(storeFile, pending);
  write(appleFile, apple);
  save();
  const first = deliveryReadiness(root);
  assert.equal(first.ready, false);
  const production = () => request(root,'App Store Production Build');
  assert.match(first.summary,/Owner-only records.*nameAndTrademark.*identityRights/);
  assert.match(first.summary,/docs\/app-store\/evidence\//);
  assert.match(first.summary,/fingerprint will change/i);
  const eligible = production();
  assert.equal(eligible.status, 0, eligible.log);
  assert.doesNotMatch(eligible.summary+eligible.log,/nameAndTrademark|PRIVATE|fixture|GITHUB_TOKEN/);
  assert.throws(()=>run(root,['apple','submission']), /STORE RELEASE HELD/);
  assert.ok(first.summary.includes(sourceFingerprint(root)));
  for (const key of ['candidate identity', ...COMMON, ...PLATFORM.apple, 'nameAndTrademark',
    'originalAssetsAndLicenses', 'singleAppStoreRecord', 'storeMetadataAndScreenshots']) {
    assert.ok(first.summary.includes(key), key);
  }
  assert.doesNotMatch(first.summary, /google|signedDeviceAndLiveBackend|StorePurchaseLifecycle/i);
  // Exercise the signing job's initial gate, with an intentionally untrusted ref so
  // the separate provenance check cannot contact GitHub during this offline test.
  const report = path.join(root, '.git', 'initial-summary');
  function initial(mode) {
    fs.writeFileSync(report, '');
    const result = spawnSync(process.execPath, [require.resolve('./preflight.cjs')], {
      cwd:root, encoding:'utf8', env:{...process.env, GITHUB_REF:'refs/heads/fixture', MOVO_DISTRIBUTION:mode,
        UPLOAD_REQUESTED:'true', GITHUB_STEP_SUMMARY:report},
    });
    assert.equal(result.status,1);
    return fs.readFileSync(report,'utf8');
  }
  const protectedCheck = initial('App Store Production Build');
  assert.match(protectedCheck,/Provenance:/);
  assert.doesNotMatch(protectedCheck,/nameAndTrademark|candidate identity/);
  assert.doesNotMatch(initial('TestFlight Internal Build'),/Public App Store upload held|nameAndTrademark/);
  const held = check();
  assert.equal(held.status, 0, held.log);
  assert.equal(held.out, 'ready=false');
  assert.equal(held.report, first.summary);
  assert.match(held.log, /::warning::.*distribution records/);
  write('public/privacy.html','');
  save();
  assert.match(initial('App Store Production Build'), /missing TestFlight disclosure privacy.html/);
  write('public/privacy.html','synthetic disclosure');
  save();
  const data = 'Synthetic record for tests only';
  const evidence = 'docs/store-compliance/evidence/reference.txt';
  write(evidence, data);
  save();
  const records = draft(root, sourceFingerprint(root));
  for (const key of [...COMMON, ...PLATFORM.apple]) {
    records.reviews[key] = {status:'reviewed', reviewer:'fixture', reviewedOn:'2024-02-29', evidence,
      sha256: crypto.createHash('sha256').update(data).digest('hex')};
  }
  write(storeFile, records);
  save();
  assert.doesNotThrow(() => run(root, ['apple','upload']));
  assert.equal(deliveryReadiness(root).ready, false, 'Apple rights are still missing');
  assert.equal(production().status, 0);
  const reference = 'docs/app-store/evidence/reference.txt';
  write(reference, data);
  for (const key of ['nameAndTrademark','originalAssetsAndLicenses','singleAppStoreRecord','storeMetadataAndScreenshots']) {
    apple.reviews[key] = {status:'reviewed', evidence:reference};
  }
  write(appleFile, apple);
  save();
  assert.doesNotThrow(() => deliveryRights(root, apple));
  assert.match(deliveryReadiness(root).summary, /candidate identity/);
  assert.match(deliveryReadiness(root).summary, /MOVO-store-review-draft/);
  assert.doesNotMatch(deliveryReadiness(root).summary, /Owner-only records|fingerprint will change/i);
  assert.equal(production().status, 0);
  records.candidate = sourceFingerprint(root);
  write(storeFile, records);
  save();
  assert.equal(deliveryReadiness(root).ready, true);
  assert.equal(production().status, 0);
  assert.doesNotMatch(initial('App Store Production Build'),/Public App Store upload held/);
  const clear = check();
  assert.equal(clear.status, 0, clear.log);
  assert.equal(clear.out, 'ready=true');
  assert.equal(clear.report, '');
  assert.doesNotThrow(() => run(root, ['apple','upload']));
  write(evidence, 'changed');
  assert.throws(() => deliveryReadiness(root), /uncommitted/);
  save();
  assert.equal(deliveryReadiness(root).ready, false, 'changed evidence cannot clear the check');
  assert.equal(production().status, 0);
  assert.throws(()=>run(root,['apple','submission']), /STORE RELEASE HELD/);
  write(appleFile, 'PRIVATE fixture');
  save();
  assert.throws(() => deliveryReadiness(root), SyntaxError);
  const malformed = production();
  assert.equal(malformed.status, 0);
  assert.doesNotMatch(malformed.log,/PRIVATE/);
  assert.equal(request(root,'Download IPA only').status, 0);
  const invalid = check();
  assert.notEqual(invalid.status, 0);
  assert.equal(invalid.out, '');
  assert.doesNotMatch(invalid.log, /PRIVATE/);
  assert.match(invalid.log, /Cannot read the Apple upload records/);
  fs.unlinkSync(path.join(root,appleFile));
  fs.unlinkSync(path.join(root,storeFile));
  save();
  assert.equal(production().status,0);
  assert.throws(()=>run(root,['apple','submission']));
});
