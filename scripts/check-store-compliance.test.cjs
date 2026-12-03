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
    assert.throws(()=>verifyAttestation(tmp,''),/trust anchor/);
    const wrong=crypto.generateKeyPairSync('ed25519').publicKey.export({type:'spki',format:'pem'});
    assert.throws(()=>verifyAttestation(tmp,wrong),/invalid/);
    fs.writeFileSync(manifest,'{"synthetic":false}');
    assert.throws(()=>verifyAttestation(tmp,pem),/invalid/);
    fs.unlinkSync(sig);fs.symlinkSync(manifest,sig);
    assert.throws(()=>verifyAttestation(tmp,pem),/path/);
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
