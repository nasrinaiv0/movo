'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const vm = require('node:vm');
const { verifyAttestation } = require('./store-compliance-attestation.cjs');
const html = fs.readFileSync(path.resolve(__dirname, '../tools/reviewer/index.html'), 'utf8');
const script = html.split('<script>')[1].split('</script>')[0];
const api = vm.runInNewContext(script.split('// Browser controls')[0] +
  '({createBackup,restore,verifiedSignature,pem,reviewText})',
  { crypto: crypto.webcrypto, TextEncoder, TextDecoder, btoa });
// Ephemeral test material only. Never use a release environment or persist a key.
const password = crypto.randomBytes(32).toString('hex');

test('standalone CSP pins the exact script and blocks network access', () => {
  const digest = crypto.createHash('sha256').update(script).digest('base64');
  assert.ok(html.includes("default-src 'none'; script-src 'sha256-" + digest + "'"));
  assert.ok(html.includes("connect-src 'none'"));
  assert.doesNotMatch(script, /console\.|localStorage|indexedDB|sessionStorage|fetch\(|XMLHttpRequest|sendBeacon/);
});

test('backup requires a strong length and authenticates ciphertext and header', async () => {
  await assert.rejects(api.createBackup('short'));
  const bytes = await api.createBackup(password);
  await assert.rejects(api.restore(bytes, password + '!'));
  for (const pos of [0, 18, 33, 60, bytes.length - 1]) {
    const corrupt = bytes.slice();
    corrupt[pos] ^= 1;
    await assert.rejects(api.restore(corrupt, password));
  }
});

test('restored signer interoperates with the unchanged release verifier over exact bytes', async t => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'review-test-')));
  t.after(() => fs.rmSync(root, { recursive:true, force:true }));
  const dir = path.join(root, 'docs/store-compliance');
  fs.mkdirSync(path.join(dir, 'evidence'), {recursive:true});
  const manifest = path.join(dir, 'evidence.json');
  const sig = path.join(dir, 'evidence/manifest.sig');
  const id = await api.restore(await api.createBackup(password), password);
  assert.equal(id.privateKey.extractable, false);
  await assert.rejects(crypto.webcrypto.subtle.exportKey('pkcs8', id.privateKey));
  const pem = api.pem(id.spki);
  assert.equal(crypto.createPublicKey(pem).asymmetricKeyType, 'ed25519');
  const bytes = Buffer.from('{"synthetic":"test only • no approval"}\r\n');
  const encoded = await api.verifiedSignature(id, bytes);
  assert.match(encoded, /^[A-Za-z0-9+/]{86}==$/);
  fs.writeFileSync(manifest, bytes);
  fs.writeFileSync(sig, encoded);
  assert.equal(verifyAttestation(root, pem), true);
  const other = crypto.generateKeyPairSync('ed25519').publicKey.export({type:'spki',format:'pem'});
  assert.throws(() => verifyAttestation(root, other), /invalid/);
  fs.appendFileSync(manifest, ' ');
  assert.throws(() => verifyAttestation(root, pem), /invalid/);
});

test('reject pending, unrelated and misleading documents before showing sign controls', () => {
  const example = {schemaVersion:1,bundleId:'com.nasrinai.movo',candidate:'a'.repeat(64),
    reviews:{independentReview:{status:'reviewed'}}, synthetic:true};
  const read = obj => api.reviewText(Buffer.from(JSON.stringify(obj)));
  assert.equal(read(example), JSON.stringify(example));
  const ownerReview = {status:'reviewed', reviewer:'nasrinaiv0'};
  const owner = {...example, schemaVersion:2, reviews:{ownerReview}};
  assert.equal(read(owner), JSON.stringify(owner));
  for (const schemaVersion of [1,2,3]) {
    assert.throws(() => read({...example,schemaVersion,reviews:{...example.reviews,ownerReview}}));
  }
  for (const patch of [{reviewer:'other'}, {status:'pending'}]) {
    assert.throws(() => read({...owner,reviews:{ownerReview:{...ownerReview,...patch}}}));
  }
  assert.throws(() => read({...owner,schemaVersion:1}));
  assert.throws(() => read({...example,schemaVersion:2}));
  for (const patch of [{candidate:null},{bundleId:'other'},{reviews:{}},{text:'\u202e'}]) {
    assert.throws(() => read({...example,...patch}));
  }
});

test('independent Ed25519 attestation rejects missing trust, modified manifest and wrong reviewer key',()=>{
  const tmp=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'movo-attestation-')));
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
    assert.throws(()=>verifyAttestation(tmp,pem,pem.replaceAll('\n','\r\n')),/distinct/);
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
