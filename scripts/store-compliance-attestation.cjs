'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
// The trust anchor belongs in a protected release environment, not in the PR.
// Sign the exact evidence.json bytes using an independently controlled Ed25519 key.
function verifyAttestation(root, publicKey = process.env.MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY) {
  if (!publicKey) throw Error('Independent compliance trust anchor missing');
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
  // createPublicKey also accepts private keys. Reject accidental uploads of reviewer material.
  if (typeof publicKey !== 'string' ||
      !/^-----BEGIN PUBLIC KEY-----\r?\n[A-Za-z0-9+/=\r\n]+\r?\n-----END PUBLIC KEY-----$/.test(publicKey.trim())) {
    throw Error('Expected a single reviewer public PEM');
  }
  const key = crypto.createPublicKey(publicKey.trim());
  if (key.asymmetricKeyType !== 'ed25519') throw Error('Expected Ed25519 reviewer key');
  const encoded = fs.readFileSync(sig, 'utf8').trim();
  if (!/^[A-Za-z0-9+/]{86}==$/.test(encoded)) throw Error('Invalid attestation encoding');
  const signature = Buffer.from(encoded, 'base64');
  if (signature.length !== 64 || signature.toString('base64') !== encoded ||
      !crypto.verify(null, fs.readFileSync(manifest), key, signature)) throw Error('Independent compliance attestation invalid');
  return true;
}
module.exports = { verifyAttestation };
