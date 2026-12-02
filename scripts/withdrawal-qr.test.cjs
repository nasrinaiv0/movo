const {test}=require('node:test');
const assert=require('node:assert/strict');
const {validQr, sealQr, openQr, qrKey}=require('../api/lib/withdrawalQr.cjs');
const key=Buffer.alloc(32,7), owner='00000000-0000-4000-8000-000000000001', id='00000000-0000-4000-8000-000000000002';
function fixture(){const s='00020101021126080004TEST53036085802PH6304';let crc=65535;for(const ch of s){crc^=ch.charCodeAt(0)<<8;for(let i=0;i<8;i++)crc=((crc<<1)^((crc&32768)?4129:0))&65535;}return s+crc.toString(16).toUpperCase().padStart(4,'0');}
test('checks exact Philippine currency, country, CRC, length and ASCII',()=>{let qr=fixture();assert.equal(validQr(qr),true);for(const bad of [qr.slice(0,-1)+'Z',qr.replace('PH','US'),'https://evil.example','<svg>','x'.repeat(1025),qr+'\n'])assert.equal(validQr(bad),false);});
test('encrypts with fresh nonce and binds ciphertext to account and request',()=>{let a=sealQr(fixture(),key,owner,id), b=sealQr(fixture(),key,owner,id);assert.notEqual(a.envelope,b.envelope);assert.equal(a.digest,b.digest);assert.equal(openQr(a.envelope,key,owner,id),fixture());assert.throws(()=>openQr(a.envelope,key,owner,id.replace(/2$/,'3')));assert.throws(()=>openQr(a.envelope,Buffer.alloc(32,9),owner,id));assert(!a.envelope.includes(fixture()));});
test('key validation fails closed',()=>{assert.equal(qrKey(''),null);assert.equal(qrKey('not-a-key'),null);assert.deepEqual(qrKey(key.toString('base64')),key);});
