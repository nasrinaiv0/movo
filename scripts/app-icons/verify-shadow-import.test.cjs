'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {verifyManifest,ARCHIVE_SHA,MANIFEST_SHA}=require('./verify-shadow-import.cjs');
test('unapproved manifest cannot authorize different derived images by rewriting their hashes',()=>{
  const replacement=Buffer.from(JSON.stringify({archiveSha256:ARCHIVE_SHA,files:{'public/icon-192.png':{outputSha256:'a'.repeat(64)}}}));
  assert.throws(()=>verifyManifest(replacement),/Unapproved asset provenance manifest/);
});
test('malformed and empty manifests fail before processing image paths',()=>{
  for(const raw of [Buffer.alloc(0),Buffer.from('{'),Buffer.from('null')])
    assert.throws(()=>verifyManifest(raw),/Unapproved asset provenance manifest/);
  assert.match(MANIFEST_SHA,/^[0-9a-f]{64}$/);
});
