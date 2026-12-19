'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { COMMON, PLATFORM, FINAL, sourceFingerprint, metadataGaps, evidenceGaps, run } = require('./check-store-compliance.cjs');
const root = path.resolve(__dirname,'..');
const m = require('../docs/store-compliance/metadata.json');
const candidate = 'a'.repeat(64);
test('valid metadata and explicit lint mode',()=>{assert.deepEqual(metadataGaps(m),[]);assert.match(run(root,['--lint']),/PASS/);});
test('reject overflow, wrong age, wrong identity, insecure links',()=>{const bad=structuredClone(m);bad.apple.name='a'.repeat(31);bad.google.shortDescription='a'.repeat(81);bad.apple.keywords='é'.repeat(51);bad.minimumAge=3;bad.bundleId='wrong';bad.supportUrl='http://movo.nasrinai.com';assert.deepEqual(metadataGaps(bad).sort(),['identity','age','apple.name','apple.keywords','google.shortDescription','supportUrl'].sort());});
test('current pending register fails closed for both stores and both stages',()=>{for(const p of Object.keys(PLATFORM))for(const s of ['upload','submission'])assert.ok(evidenceGaps(root,require('../docs/store-compliance/evidence.json'),p,s,candidate).length>0);});
test('unknown platform, stage, invalid SHA cannot bypass',()=>{for(const [p,s,c] of [['other','upload',candidate],['apple','skip',candidate],['google','upload','main']])assert.throws(()=>evidenceGaps(root,{},p,s,c),/invalid/);});
test('synthetic valid evidence, stale candidate, tampering, traversal, symlink and missing submission checks',()=>{const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'movo-gate-'));try{const dir=path.join(tmp,'docs/store-compliance/evidence');fs.mkdirSync(dir,{recursive:true});const keys=[...COMMON,...PLATFORM.apple,...PLATFORM.google,...FINAL.apple,...FINAL.google];const e={schemaVersion:1,bundleId:m.bundleId,candidate,reviews:{}};for(const key of keys){const data='SYNTHETIC TEST ONLY '+key;const file=key+'.txt';fs.writeFileSync(path.join(dir,file),data);e.reviews[key]={status:'reviewed',reviewer:'fictional reviewer',reviewedOn:'2026-11-28',evidence:'docs/store-compliance/evidence/'+file,sha256:crypto.createHash('sha256').update(data).digest('hex')};}for(const p of Object.keys(PLATFORM))assert.deepEqual(evidenceGaps(tmp,e,p,'submission',candidate),[]);assert.ok(evidenceGaps(tmp,e,'apple','upload','b'.repeat(64)).includes('candidate identity'));fs.appendFileSync(path.join(dir,'identityRights.txt'),'tamper');assert.ok(evidenceGaps(tmp,e,'google','upload',candidate).includes('identityRights'));e.reviews.legalAndPrivacy.evidence='docs/store-compliance/evidence/../bad.txt';assert.ok(evidenceGaps(tmp,e,'apple','upload',candidate).includes('legalAndPrivacy'));fs.renameSync(path.join(dir,'accountDeletion.txt'),path.join(dir,'else.txt'));fs.symlinkSync('else.txt',path.join(dir,'accountDeletion.txt'));assert.ok(evidenceGaps(tmp,e,'apple','upload',candidate).includes('accountDeletion'));delete e.reviews.googleStorePurchaseLifecycle;assert.ok(evidenceGaps(tmp,e,'google','submission',candidate).includes('googleStorePurchaseLifecycle'));assert.ok(!evidenceGaps(tmp,e,'google','upload',candidate).includes('googleStorePurchaseLifecycle'));}finally{fs.rmSync(tmp,{recursive:true,force:true});}});

test('fingerprint permits only evidence-only commits and rejects dirty application source',()=>{const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'movo-fingerprint-'));const git=(...args)=>require('node:child_process').execFileSync('git',args,{cwd:tmp,stdio:'ignore'});try{git('init','-q');git('config','user.email','test@example.invalid');git('config','user.name','Synthetic test');fs.mkdirSync(path.join(tmp,'docs/store-compliance'),{recursive:true});fs.writeFileSync(path.join(tmp,'source.js'),'one');fs.writeFileSync(path.join(tmp,'docs/store-compliance/evidence.json'),'{}');git('add','.');git('commit','-qm','base');const a=sourceFingerprint(tmp);fs.writeFileSync(path.join(tmp,'docs/store-compliance/evidence.json'),'{\"candidate\":1}');git('add','.');git('commit','-qm','evidence');assert.equal(sourceFingerprint(tmp),a);fs.writeFileSync(path.join(tmp,'source.js'),'two');assert.throws(()=>sourceFingerprint(tmp),/uncommitted/);git('add','.');git('commit','-qm','source');assert.notEqual(sourceFingerprint(tmp),a);fs.writeFileSync(path.join(tmp,'untracked.js'),'unexpected');assert.throws(()=>sourceFingerprint(tmp),/untracked/);}finally{fs.rmSync(tmp,{recursive:true,force:true});}});

test('independent Ed25519 attestation rejects missing trust, modified manifest and wrong reviewer key',()=>{
  const {verifyAttestation}=require('./store-compliance-attestation.cjs');
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'movo-attestation-'));
  try{
    const base=path.join(tmp,'docs/store-compliance'),dir=path.join(base,'evidence');
    fs.mkdirSync(dir,{recursive:true});
    const manifest=path.join(base,'evidence.json'),sig=path.join(dir,'manifest.sig');
    const {publicKey,privateKey}=crypto.generateKeyPairSync('ed25519');
    const pem=publicKey.export({type:'spki',format:'pem'});
    const bytes=Buffer.from('{"synthetic":true}');
    fs.writeFileSync(manifest,bytes);
    fs.writeFileSync(sig,crypto.sign(null,bytes,privateKey).toString('base64'));
    assert.equal(verifyAttestation(tmp,pem),true);
    const privatePem = privateKey.export({type:'pkcs8',format:'pem'});
    assert.throws(()=>verifyAttestation(tmp,privatePem),/public PEM/);
    assert.throws(()=>verifyAttestation(tmp,pem+privatePem),/public PEM/);
    assert.throws(()=>verifyAttestation(tmp,''),/trust anchor/);
    const wrong=crypto.generateKeyPairSync('ed25519').publicKey.export({type:'spki',format:'pem'});
    assert.throws(()=>verifyAttestation(tmp,wrong),/invalid/);
    fs.writeFileSync(manifest,'{"synthetic":false}');
    assert.throws(()=>verifyAttestation(tmp,pem),/invalid/);
    fs.unlinkSync(sig);fs.symlinkSync(manifest,sig);
    assert.throws(()=>verifyAttestation(tmp,pem),/path/);
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});

test('only a verified candidate can export numeric Play history to Actions', t => {
  const {execFileSync} = require('node:child_process');
  const {run} = require('./check-store-compliance.cjs');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'movo-history-'));
  t.after(() => fs.rmSync(tmp, {recursive:true, force:true}));
  const base = path.join(tmp, 'docs/store-compliance');
  const dir = path.join(base, 'evidence');
  fs.mkdirSync(dir, {recursive:true});
  fs.writeFileSync(path.join(base, 'metadata.json'), JSON.stringify(m));
  const git = (...args) => execFileSync('git', args, {cwd:tmp, stdio:'ignore'});
  git('init', '-q');
  function commit() {
    git('add', '.');
    git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'fixture');
  }
  commit();
  const record = {status:'reviewed',reviewer:'fixture',reviewedOn:'2024-02-29',
    evidence:'docs/store-compliance/evidence/identityRights.txt',
    sha256:crypto.createHash('sha256').update('SYNTHETIC TEST ONLY identityRights').digest('hex')};
  fs.writeFileSync(path.join(base,'build-records.json'),JSON.stringify({schemaVersion:1,bundleId:m.bundleId,
    google:{storeDeclarations:record,rightsAndLicensing:record}}));
  commit();
  const manifest = {schemaVersion:1, candidate:sourceFingerprint(tmp), bundleId:m.bundleId, reviews:{}};
  for (const name of [...COMMON, ...PLATFORM.google]) {
    const data = 'SYNTHETIC TEST ONLY ' + name;
    fs.writeFileSync(path.join(dir, name+'.txt'), data);
    manifest.reviews[name] = {
      status:'reviewed', reviewer:'fixture', reviewedOn:'2026-11-28',
      evidence:'docs/store-compliance/evidence/'+name+'.txt',
      sha256:crypto.createHash('sha256').update(data).digest('hex'),
    };
  }
  const {privateKey, publicKey} = crypto.generateKeyPairSync('ed25519');
  const output = path.join(tmp, '.git', 'outputs');
  const env = {
    GITHUB_OUTPUT:output,
    MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY:publicKey.export({type:'spki',format:'pem'}),
  };
  const history = {highestUploadedOrReserved:'33', verifiedAt:String(Math.floor(Date.now()/1000)-30)};
  manifest.reviews.googleStoreSetup.playHistory = history;
  function save(sign) {
    const bytes = Buffer.from(JSON.stringify(manifest));
    fs.writeFileSync(path.join(base, 'evidence.json'), bytes);
    if (sign) fs.writeFileSync(path.join(dir, 'manifest.sig'), crypto.sign(null, bytes, privateKey).toString('base64'));
    commit();
  }
  const settings = (flags = {}) => require('node:child_process').spawnSync(process.execPath,
    [path.join(__dirname, 'store-settings.cjs'), 'google-review'], {
      cwd: tmp, encoding: 'utf8',
      env: { PATH: process.env.PATH, GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: path.join(tmp, '.git', 'summary'), ...flags }
    });
  const flags = { HAS_MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY: 'true' };
  const upload = () => run(tmp, ['google', 'upload'], env);
  save(true);
  assert.equal(settings(flags).status, 0);
  const readiness = () => require('./production-readiness.cjs').inspect('google', {
    ...env, CI_RESULT: 'success', PIN_RESULT: 'valid', PIN_MATCH: 'true',
    ...Object.fromEntries(require('./store-settings.cjs').missingSettings('google', {}).map(name => ['HAS_' + name, 'true'])),
  }, tmp);
  assert.deepEqual(readiness().issues, []);
  assert.ok(!fs.existsSync(output), 'presence flags and readiness cannot release Play history');
  assert.throws(() => run(tmp,['google','upload'],{...env,MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY:''}),/MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY/);
  assert.ok(!fs.existsSync(output));
  upload();
  assert.equal(fs.readFileSync(output,'utf8'), 'play_floor=33\nplay_verified_at='+history.verifiedAt+'\n');
  fs.truncateSync(output);
  fs.unlinkSync(path.join(dir,'manifest.sig'));
  manifest.reviews.independentReview.status = 'pending';
  save(false);
  const blocked = settings();
  assert.equal(blocked.status, 1);
  for (const gap of ['independentReview', 'manifest.sig', 'MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY']) {
    assert.ok(blocked.stderr.includes(gap), blocked.stderr);
  }
  for (const platform of ['apple','google']) {
    assert.throws(()=>run(tmp,[platform,'upload'],{...env,MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY:''}), error =>
      ['independentReview','MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY','manifest.sig'].every(label=>error.message.includes(label)));
  }
  assert.equal(fs.readFileSync(output,'utf8'),'');
  manifest.reviews.independentReview.status = 'reviewed';
  save(true);
  history.highestUploadedOrReserved = '1';
  save(false);
  assert.throws(upload, /attestation invalid/);
  assert.match(readiness().issues.join(' '), /signature over the exact register/);
  history.highestUploadedOrReserved = '33\nother=unsafe';
  save(true);
  assert.throws(upload, /play_version_floor_missing/);
  delete manifest.reviews.googleStoreSetup.playHistory;
  save(true);
  upload();
  assert.equal(fs.readFileSync(output,'utf8'), '');
});

test('store contacts lead directly to distinct public pages, without login or JavaScript', () => {
  assert.equal(m.supportUrl, 'https://movo.nasrinai.com/support.html');
  const support = fs.readFileSync(path.join(root,'public/support.html'), 'utf8');
  assert.match(support, /<h1>.*support/i);
  assert.ok(support.includes('mailto:' + m.supportEmail));
  for (const url of [m.privacyUrl, m.termsUrl, m.deletionUrl]) assert.ok(support.includes('href="' + new URL(url).pathname + '"'));
  assert.doesNotMatch(support, /<script|<form/i);
  for (const key of ['supportUrl','privacyUrl','termsUrl','deletionUrl']) {
    for (const path of ['/', '/owner', '/missing', '/support.html?token=example']) {
      assert.ok(metadataGaps({...m, [key]:'https://movo.nasrinai.com'+path}).includes(key));
    }
  }
  assert.ok(metadataGaps({...m,supportEmail:'not-an-address'}).includes('supportEmail'));
});

test('review dates must exist and cannot be in the future', t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'movo-review-date-'));
  t.after(() => fs.rmSync(tmp, {recursive:true, force:true}));
  const dir = path.join(tmp, 'docs/store-compliance/evidence');
  fs.mkdirSync(dir, {recursive:true});
  const evidence = 'docs/store-compliance/evidence/identity.txt';
  fs.writeFileSync(path.join(tmp, evidence), 'synthetic review');
  const item = {status:'reviewed', reviewer:'fixture', evidence,
    sha256:crypto.createHash('sha256').update('synthetic review').digest('hex')};
  for (const reviewedOn of ['2026-02-30','9999-12-31','2026-00-00',['2024-02-29'],'2024-02-29']) {
    const manifest = {schemaVersion:1,reviews:{identityRights:{...item, reviewedOn}}};
    assert.equal(evidenceGaps(tmp,manifest,'apple','upload',candidate).includes('identityRights'), reviewedOn !== '2024-02-29');
  }
});

test('owner signatures cover both stores, enforce every row and cannot substitute independent keys', t => {
  const {execFileSync, spawnSync} = require('node:child_process');
  const {draft} = require('./prepare-store-review.cjs');
  const {inspect} = require('./production-readiness.cjs');
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'movo-owner-')));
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
  const manifest = draft(tmp,fingerprint,2);
  for (const [name,row] of Object.entries(manifest.reviews)) {
    const text = 'SYNTHETIC TEST ONLY '+name;
    fs.writeFileSync(path.join(dir,name+'.txt'),text);
    Object.assign(row,{status:'reviewed',reviewer:'nasrinaiv0',reviewedOn:'2024-02-29',
      evidence:'docs/store-compliance/evidence/'+name+'.txt',
      sha256:crypto.createHash('sha256').update(text).digest('hex')});
  }
  const history = {highestUploadedOrReserved:'33',verifiedAt:String(Math.floor(Date.now()/1000)-10)};
  manifest.reviews.googleStoreSetup.playHistory = history;
  const ownerKey = crypto.generateKeyPairSync('ed25519');
  const independentKey = crypto.generateKeyPairSync('ed25519');
  const pem = pair => pair.publicKey.export({type:'spki',format:'pem'});
  const output = path.join(tmp,'.git','output');
  const env = {MOVO_OWNER_REVIEW_PUBLIC_KEY:pem(ownerKey),GITHUB_OUTPUT:output};
  function save(pair = ownerKey) {
    const bytes = Buffer.from(JSON.stringify(manifest));
    fs.writeFileSync(path.join(base,'evidence.json'),bytes);
    if (pair) fs.writeFileSync(path.join(dir,'manifest.sig'),crypto.sign(null,bytes,pair.privateKey).toString('base64'));
    commit();
  }
  save();
  const flags = name => spawnSync(process.execPath,[path.join(__dirname,'store-settings.cjs'),'google-review'],
    {cwd:tmp,encoding:'utf8',env:{PATH:process.env.PATH,GITHUB_STEP_SUMMARY:path.join(tmp,'.git','summary'),[name]:'true'}});
  assert.equal(flags('HAS_MOVO_OWNER_REVIEW_PUBLIC_KEY').status,0);
  assert.match(flags('HAS_MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY').stderr,/missing MOVO_OWNER_REVIEW_PUBLIC_KEY/);
  assert.match(inspect('google',{},tmp).issues.join(' '),/build-records.json/);
  const verify = (overrides={}) => run(tmp,['google','upload'],{...env,...overrides});
  assert.throws(() => verify({MOVO_OWNER_REVIEW_PUBLIC_KEY:'',MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY:pem(ownerKey)}), /missing MOVO_OWNER/);
  assert.throws(() => verify({MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY:pem(ownerKey).replaceAll('\n','\r\n')}),/attestation invalid/);
  save(independentKey);
  assert.throws(() => verify({MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY:pem(independentKey)}),/owner attestation invalid/);
  save();
  for (const platform of ['apple','google']) {
    assert.match(run(tmp,[platform,'submission'],env),/owner attestation verified/);
    for (const key of [...COMMON.slice(0,-1),'ownerReview',...PLATFORM[platform],...FINAL[platform]]) {
      manifest.reviews[key].status = 'pending';
      assert.deepEqual(evidenceGaps(tmp,manifest,platform,'submission',fingerprint),[key]);
      manifest.reviews[key].status = 'reviewed';
    }
  }
  assert.match(run(tmp,['apple','upload'],env),/owner attestation verified/);
  assert.ok(!fs.existsSync(output));
  assert.match(verify({MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY:pem(independentKey)}),/owner attestation verified/);
  assert.equal(fs.readFileSync(output,'utf8'),'play_floor=33\nplay_verified_at='+history.verifiedAt+'\n');
  fs.truncateSync(output);
  manifest.reviews.ownerReview.reviewer = 'unauthorized';
  save();
  assert.throws(verify,/ownerReview/);
  manifest.reviews.ownerReview.reviewer = 'nasrinaiv0';
  manifest.reviews.independentReview = manifest.reviews.ownerReview;
  save();
  assert.throws(verify,/conflicting review roles/);
  manifest.schemaVersion = 1;
  save();
  assert.throws(verify,/conflicting review roles/);
  delete manifest.reviews.independentReview;
  manifest.schemaVersion = 2;
  history.highestUploadedOrReserved = '35';
  save(null);
  assert.throws(verify,/owner attestation invalid/);
  history.verifiedAt = '1';
  save();
  assert.throws(verify,/play_version_baseline_stale/);
  fs.writeFileSync(path.join(tmp,'source.js'),'changed');
  commit();
  assert.throws(verify,/candidate identity/);
  assert.equal(fs.readFileSync(output,'utf8'),'');
});

test('builds require only genuine per-store declarations and rights records, without a signature or Git checkout', t=>{
  const tmp=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'movo-records-')));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const base=path.join(tmp,'docs/store-compliance');
  fs.mkdirSync(path.join(base,'evidence'),{recursive:true});
  fs.writeFileSync(path.join(base,'metadata.json'), JSON.stringify(m));
  const file=path.join(base,'build-records.json');
  const records={schemaVersion:1,bundleId:m.bundleId,apple:{},google:{}};
  const save=()=>fs.writeFileSync(file,JSON.stringify(records));
  const build=store=>run(tmp,[store,'build'],{});
  assert.throws(()=>build('apple'),/build-records/);
  save();
  for (const store of ['apple','google']) {
    assert.throws(()=>build(store),/Store compliance records, Rights and licensing/);
    for (const key of ['storeDeclarations','rightsAndLicensing']) {
      const text='SYNTHETIC ONLY '+store+' '+key;
      const evidence='docs/store-compliance/evidence/'+store+'-'+key+'.md';
      fs.writeFileSync(path.join(tmp,evidence),text);
      records[store][key]={status:'reviewed',reviewer:'fixture',reviewedOn:'2024-02-29',evidence,
        sha256:crypto.createHash('sha256').update(text).digest('hex')};
      save();
      if (key==='storeDeclarations') assert.throws(()=>build(store),/HELD: Rights and licensing$/);
    }
    assert.match(build(store),/No submission approval/);
  }
  const valid=records.apple.storeDeclarations;
  for (const bad of [{status:'pending'},{reviewer:' '},{reviewedOn:'9999-12-31'},{sha256:'0'.repeat(64)},{evidence:'../path'}]) {
    records.apple.storeDeclarations={...valid,...bad};
    save();
    assert.throws(()=>build('apple'),/HELD: Store compliance records$/);
    assert.match(build('google'),/verified/);
  }
  records.apple.storeDeclarations=valid;
  save();
  fs.appendFileSync(path.join(tmp,valid.evidence),'tampered');
  assert.throws(()=>build('apple'),/Store compliance records/);
  records.bundleId='other'; save();
  assert.throws(()=>build('google'),/build-records/);
  fs.writeFileSync(path.join(base,'evidence.json'),JSON.stringify({reviews:{}}));
  assert.match(run(tmp,['google','history'],{}),/protected Play history/);
});
