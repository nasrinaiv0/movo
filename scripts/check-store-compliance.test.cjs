'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { buildGaps, COMMON, PLATFORM, FINAL, sourceFingerprint, metadataGaps, evidenceGaps, run } = require('./check-store-compliance.cjs');
const root = path.resolve(__dirname,'..');
const m = require('../docs/store-compliance/metadata.json');
const candidate = 'a'.repeat(64);

// A runner's TMPDIR may itself use a link (e.g. /var on macOS). Give the
// validator a physical fixture root and leave all evidence path checks intact.
function temporaryRoot(prefix) {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),prefix)));
}
test('valid metadata and explicit lint mode',()=>{assert.deepEqual(metadataGaps(m),[]);assert.match(run(root,['--lint']),/PASS/);});
test('reject overflow, wrong age, wrong identity, insecure links',()=>{const bad=structuredClone(m);bad.apple.name='a'.repeat(31);bad.google.shortDescription='a'.repeat(81);bad.apple.keywords='é'.repeat(51);bad.minimumAge=3;bad.bundleId='wrong';bad.supportUrl='http://movo.nasrinai.com';assert.deepEqual(metadataGaps(bad).sort(),['identity','age','apple.name','apple.keywords','google.shortDescription','supportUrl'].sort());});
test('a different source cannot use the committed register for either store or stage',()=>{for(const p of Object.keys(PLATFORM))for(const s of ['upload','submission'])assert.ok(evidenceGaps(root,require('../docs/store-compliance/evidence.json'),p,s,candidate).includes('candidate identity'));});
test('unknown platform, stage, invalid SHA cannot bypass',()=>{for(const [p,s,c] of [['other','upload',candidate],['apple','skip',candidate],['google','upload','main']])assert.throws(()=>evidenceGaps(root,{},p,s,c),/invalid/);});
test('synthetic valid evidence, stale candidate, tampering, traversal, symlink and missing submission checks',()=>{const tmp=temporaryRoot('movo-gate-');try{const dir=path.join(tmp,'docs/store-compliance/evidence');fs.mkdirSync(dir,{recursive:true});const keys=[...COMMON,...PLATFORM.apple,...PLATFORM.google,...FINAL.apple,...FINAL.google];const e={schemaVersion:3,bundleId:m.bundleId,candidate,reviews:{}};for(const key of keys){const data='SYNTHETIC TEST ONLY '+key;const file=key+'.txt';fs.writeFileSync(path.join(dir,file),data);e.reviews[key]={status:'reviewed',reviewer:'fictional reviewer',reviewedOn:'2026-11-28',evidence:'docs/store-compliance/evidence/'+file,sha256:crypto.createHash('sha256').update(data).digest('hex')};}for(const p of Object.keys(PLATFORM))assert.deepEqual(evidenceGaps(tmp,e,p,'submission',candidate),[]);assert.ok(evidenceGaps(tmp,e,'apple','upload','b'.repeat(64)).includes('candidate identity'));fs.appendFileSync(path.join(dir,'identityRights.txt'),'tamper');assert.ok(evidenceGaps(tmp,e,'google','upload',candidate).includes('identityRights'));e.reviews.legalAndPrivacy.evidence='docs/store-compliance/evidence/../bad.txt';assert.ok(evidenceGaps(tmp,e,'apple','upload',candidate).includes('legalAndPrivacy'));fs.renameSync(path.join(dir,'accountDeletion.txt'),path.join(dir,'else.txt'));fs.symlinkSync('else.txt',path.join(dir,'accountDeletion.txt'));assert.ok(evidenceGaps(tmp,e,'apple','upload',candidate).includes('accountDeletion'));delete e.reviews.googleStorePurchaseLifecycle;assert.ok(evidenceGaps(tmp,e,'google','submission',candidate).includes('googleStorePurchaseLifecycle'));assert.ok(!evidenceGaps(tmp,e,'google','upload',candidate).includes('googleStorePurchaseLifecycle'));}finally{fs.rmSync(tmp,{recursive:true,force:true});}});

test('fingerprint permits only evidence-only commits and rejects dirty application source',()=>{const tmp=temporaryRoot('movo-fingerprint-');const git=(...args)=>require('node:child_process').execFileSync('git',args,{cwd:tmp,stdio:'ignore'});try{git('init','-q');git('config','user.email','test@example.invalid');git('config','user.name','Synthetic test');fs.mkdirSync(path.join(tmp,'docs/store-compliance'),{recursive:true});fs.writeFileSync(path.join(tmp,'source.js'),'one');fs.writeFileSync(path.join(tmp,'docs/store-compliance/evidence.json'),'{}');git('add','.');git('commit','-qm','base');const a=sourceFingerprint(tmp);fs.writeFileSync(path.join(tmp,'docs/store-compliance/evidence.json'),'{\"candidate\":1}');git('add','.');git('commit','-qm','evidence');assert.equal(sourceFingerprint(tmp),a);fs.writeFileSync(path.join(tmp,'source.js'),'two');assert.throws(()=>sourceFingerprint(tmp),/uncommitted/);git('add','.');git('commit','-qm','source');assert.notEqual(sourceFingerprint(tmp),a);fs.writeFileSync(path.join(tmp,'untracked.js'),'unexpected');assert.throws(()=>sourceFingerprint(tmp),/untracked/);}finally{fs.rmSync(tmp,{recursive:true,force:true});}});

test('review dates must exist and cannot be in the future', t => {
  const tmp = temporaryRoot('movo-review-date-');
  t.after(() => fs.rmSync(tmp, {recursive:true, force:true}));
  const dir = path.join(tmp, 'docs/store-compliance/evidence');
  fs.mkdirSync(dir, {recursive:true});
  const evidence = 'docs/store-compliance/evidence/identity.txt';
  fs.writeFileSync(path.join(tmp, evidence), 'synthetic review');
  const item = {status:'reviewed', reviewer:'fixture', evidence,
    sha256:crypto.createHash('sha256').update('synthetic review').digest('hex')};
  for (const reviewedOn of ['2026-02-30','9999-12-31','2026-00-00',['2024-02-29'],'2024-02-29']) {
    const manifest = {schemaVersion:3,reviews:{identityRights:{...item, reviewedOn}}};
    assert.equal(evidenceGaps(tmp,manifest,'apple','upload',candidate).includes('identityRights'), reviewedOn !== '2024-02-29');
  }
});

test('both stores keep all candidate checks without custom signatures or Play version outputs', t => {
  const {execFileSync, spawnSync} = require('node:child_process');
  const {draft} = require('./prepare-store-review.cjs');
  const {inspect} = require('./production-readiness.cjs');
  const tmp = temporaryRoot('movo-record-check-');
  t.after(() => fs.rmSync(tmp, {recursive:true, force:true}));
  const base = path.join(tmp, 'docs/store-compliance');
  const dir = path.join(base, 'evidence');
  fs.mkdirSync(dir, {recursive:true});
  fs.writeFileSync(path.join(base,'metadata.json'), JSON.stringify(m));
  const git = (...args) => execFileSync('git',args,{cwd:tmp,stdio:'ignore'});
  const commit = () => {
    git('add','.');
    git('-c','user.name=Fixture','-c','user.email=test@example.invalid','commit','-qm','fixture');
  };
  git('init','-q');
  commit();
  const fingerprint = sourceFingerprint(tmp);
  const manifest = draft(tmp,fingerprint);
  for (const [name,row] of Object.entries(manifest.reviews)) {
    const text = 'SYNTHETIC TEST ONLY '+name;
    fs.writeFileSync(path.join(dir,name+'.txt'),text);
    Object.assign(row,{status:'reviewed',reviewer:'fixture',reviewedOn:'2024-02-29',
      evidence:'docs/store-compliance/evidence/'+name+'.txt',
      sha256:crypto.createHash('sha256').update(text).digest('hex')});
  }
  const file = path.join(base,'evidence.json');
  const save = () => {
    fs.writeFileSync(file,JSON.stringify(manifest));
    commit();
  };
  save();
  const output = path.join(tmp,'.git','output');
  const validate = (store,stage) => run(tmp,[store,stage]);
  for (const store of ['apple','google']) {
    for (const stage of ['upload','submission']) {
      assert.match(validate(store,stage), /Separate authorization/);
      const required = [...COMMON,...PLATFORM[store],...(stage === 'submission' ? FINAL[store] : [])];
      for (const key of required) {
        manifest.reviews[key].status = 'pending';
        assert.deepEqual(evidenceGaps(tmp,manifest,store,stage,fingerprint),[key]);
        manifest.reviews[key].status = 'reviewed';
      }
    }
    for (const schemaVersion of [undefined,1,2,4]) {
      assert.throws(() => evidenceGaps(tmp,{...manifest,schemaVersion},store,'upload',fingerprint), /unsupported review schema/);
    }
    assert.match(validate(store,'build'), /No upload or submission approval/);
  }

  // A committed record is not a trusted source for Play version numbers.
  manifest.reviews.googleStoreSetup.playHistory = {highestUploadedOrReserved:'33',verifiedAt:String(Math.floor(Date.now()/1000)-10)};
  save();
  const result = spawnSync(process.execPath, ['-e',
    "require(process.argv[1]).run(process.cwd(),['google','upload'])",
    path.join(__dirname,'check-store-compliance.cjs')], {cwd:tmp, env:{PATH:process.env.PATH,GITHUB_OUTPUT:output}});
  assert.equal(result.status,0,result.stderr.toString());
  assert.ok(!fs.existsSync(output));
  assert.throws(() => validate('google','history'), /invalid/);
  const info = inspect('google',{CI_RESULT:'success'},tmp);
  assert.doesNotMatch(info.issues.join(' '),/Play history|PLAY_VERSION|UPLOAD_CERT/);
  assert.match(info.notes.join(' '),/Play Console/);

  fs.writeFileSync(path.join(tmp,'source.js'),'changed');
  assert.throws(() => validate('apple','upload'), /untracked/);
  commit();
  assert.throws(() => validate('google','upload'), /candidate identity/);
  fs.renameSync(file,path.join(dir,'linked.json'));
  fs.symlinkSync('evidence/linked.json',file);
  commit();
  assert.throws(() => validate('apple','upload'), /Invalid register/);
});

test('production downloads work with no custom paperwork while both record audits still detect tampering', t=>{
  const tmp=temporaryRoot('movo-records-');
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const base=path.join(tmp,'docs/store-compliance');
  fs.mkdirSync(path.join(base,'evidence'),{recursive:true});
  fs.writeFileSync(path.join(base,'metadata.json'), JSON.stringify(m));
  const file=path.join(base,'build-records.json');
  const records={schemaVersion:1,bundleId:m.bundleId,apple:{},google:{}};
  const save=()=>fs.writeFileSync(file,JSON.stringify(records));
  const build=store=>run(tmp,[store,'build']);
  const audit=store=>buildGaps(tmp,store);
  // Run each workflow's real CLI with no review files, .git, installed packages or secrets.
  const {spawnSync} = require('node:child_process');
  fs.mkdirSync(path.join(tmp,'scripts'));
  const cli = path.join(tmp,'scripts/check-store-compliance.cjs');
  fs.copyFileSync(path.join(__dirname,'check-store-compliance.cjs'),cli);
  for (const store of ['apple','google']) {
    const result = spawnSync(process.execPath,[cli,store,'build'],{cwd:tmp,env:{},encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);
    assert.match(result.stdout,/No upload or submission approval/);
    assert.doesNotMatch(result.stdout,/verified|REVIEW_PUBLIC_KEY|manifest\.sig|ownerReview/);
  }
  assert.throws(()=>build('invalid'),/invalid/);
  assert.throws(()=>audit('apple'));
  save();
  for (const store of ['apple','google']) {
    assert.deepEqual(audit(store),['Store compliance records','Rights and licensing']);
    assert.match(build(store),/No upload or submission approval/);
    for (const key of ['storeDeclarations','rightsAndLicensing']) {
      const text='SYNTHETIC ONLY '+store+' '+key;
      const evidence='docs/store-compliance/evidence/'+store+'-'+key+'.md';
      fs.writeFileSync(path.join(tmp,evidence),text);
      records[store][key]={status:'reviewed',reviewer:'fixture',reviewedOn:'2024-02-29',evidence,
        sha256:crypto.createHash('sha256').update(text).digest('hex')};
      save();
      if (key==='storeDeclarations') assert.deepEqual(audit(store),['Rights and licensing']);
    }
    assert.deepEqual(audit(store),[]);
  }
  // Neither delivery paperwork nor an optional signature file is a build input.
  fs.writeFileSync(path.join(base,'evidence.json'),'malformed delivery register');
  const summary = path.join(tmp,'summary');
  const playSettings = () => spawnSync(process.execPath, [path.join(__dirname,'store-settings.cjs'),'google-review'], {
    cwd:tmp,env:{GITHUB_STEP_SUMMARY:summary},encoding:'utf8',
  });
  assert.equal(playSettings().status,0);
  assert.match(build('apple'),/No upload or submission approval/);
  assert.match(build('google'),/No upload or submission approval/);
  const valid=records.apple.storeDeclarations;
  for (const bad of [{status:'pending'},{reviewer:' '},{reviewedOn:'9999-12-31'},{sha256:'0'.repeat(64)},{evidence:'../path'}]) {
    records.apple.storeDeclarations={...valid,...bad};
    save();
    assert.deepEqual(audit('apple'),['Store compliance records']);
    assert.match(build('google'),/No upload or submission approval/);
  }
  records.apple.storeDeclarations=valid;
  save();
  fs.appendFileSync(path.join(tmp,valid.evidence),'tampered');
  assert.deepEqual(audit('apple'),['Store compliance records']);
  records.bundleId='other'; save();
  assert.throws(()=>audit('google'),/Invalid register/);
  assert.equal(playSettings().status,0);
  assert.doesNotMatch(fs.readFileSync(summary,'utf8'),/REVIEW_PUBLIC_KEY|manifest\.sig|ownerReview/);
  fs.renameSync(file, file+'.backup');
  fs.symlinkSync('build-records.json.backup',file);
  assert.throws(()=>audit('google'),/Invalid register/);
  assert.match(build('google'),/No upload or submission approval/);
  fs.writeFileSync(path.join(base,'metadata.json'),JSON.stringify({...m,packageName:'other'}));
  for (const store of ['apple','google']) assert.throws(()=>build(store),/metadata invalid: identity/);
  assert.equal(playSettings().status,1);
});

test('the release tooling has no custom review key, signature or register-based version input', () => {
  for (const file of ['check-store-compliance.cjs','prepare-store-review.cjs','store-settings.cjs',
    'production-readiness.cjs','app-icons/play-version-preflight.cjs','apple-release/preflight.cjs']) {
    const text = fs.readFileSync(path.join(__dirname,file),'utf8');
    assert.doesNotMatch(text,/store-compliance-attestation|verifyAttestation|Ed25519|manifest\.sig|REVIEW_PUBLIC_KEY|MOVO_REVIEWED_PLAY_|playHistory/i,file);
  }
});

test('platform CI exercises the same download checks without release credentials', () => {
  for (const [file,store] of [['ios-build','apple'],['android-test-aab','google']]) {
    const workflow = fs.readFileSync(path.join(root,'.github/workflows',file+'.yml'),'utf8');
    assert.ok(workflow.includes('node scripts/check-store-compliance.cjs '+store+' build'));
    assert.ok(workflow.includes('scripts/check-store-compliance.test.cjs'));
    assert.doesNotMatch(workflow,/REVIEW_PUBLIC_KEY|manifest\.sig/);
    if (store==='apple') {
      assert.ok(workflow.includes('scripts/apple-release/*.test.cjs'));
      assert.ok(workflow.includes('python3 scripts/apple-release/test_release.py'));
    }
  }
});

test('Apple description carries a functional standalone standard EULA URL even when the service terms URL is present', () => {
  const url = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
  assert.equal(m.apple.description.split(/\r?\n/).filter(line => line === url).length, 1);
  for (const bad of [m.termsUrl, '', url + 'oops', 'https://example.org/?next=' + url, url.replace('https:', 'http:')]) {
    const copy = structuredClone(m);
    copy.apple.description = 'Example\n' + bad;
    assert.ok(metadataGaps(copy).includes('apple.eula'));
  }
  assert.ok(!m.google.description.includes(url));
});
