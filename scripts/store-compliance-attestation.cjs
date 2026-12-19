'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
// Legacy offline reviewer only. Production builders and store checks do not call this helper.
// A key registered in both roles would let either signer impersonate the other.
function reviewerKey(publicKey) {
  // createPublicKey also accepts private keys. Reject unintended private material.
  if (typeof publicKey !== 'string' ||
      !/^-----BEGIN PUBLIC KEY-----\r?\n[A-Za-z0-9+/=\r\n]+\r?\n-----END PUBLIC KEY-----$/.test(publicKey.trim())) {
    throw Error('Expected a single reviewer public PEM');
  }
  const key = crypto.createPublicKey(publicKey.trim());
  if (key.asymmetricKeyType !== 'ed25519') throw Error('Expected Ed25519 reviewer key');
  return key;
}
function verifyAttestation(root, publicKey, otherPublicKey) {
  if (!publicKey) throw Error('Compliance trust anchor missing');
  const base = path.resolve(root, 'docs/store-compliance');
  const manifest = path.join(base, 'evidence.json');
  const dir = path.join(base, 'evidence');
  const sig = path.join(dir, 'manifest.sig');
  for (const item of [base, dir, manifest, sig]) {
    if (fs.realpathSync(item) !== item) throw Error('Invalid attestation path');
  }
  for (const item of [manifest, sig]) {
    if (!fs.lstatSync(item).isFile()) throw Error('Invalid attestation file');
  }
  const key = reviewerKey(publicKey);
  if (otherPublicKey?.trim() && key.equals(reviewerKey(otherPublicKey))) throw Error('Review keys must be distinct');
  const encoded = fs.readFileSync(sig, 'utf8').trim();
  if (!/^[A-Za-z0-9+/]{86}==$/.test(encoded)) throw Error('Invalid attestation encoding');
  const signature = Buffer.from(encoded, 'base64');
  if (signature.length !== 64 || signature.toString('base64') !== encoded ||
      !crypto.verify(null, fs.readFileSync(manifest), key, signature)) throw Error('Compliance attestation invalid');
  return true;
}
module.exports = { verifyAttestation };
