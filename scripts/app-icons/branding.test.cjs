'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {crc32,deflateSync}=require('node:zlib');
const {validatePng,hash,ownerBranding,buildRead}=require('../../api/lib/branding');
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b;};
const chunk=(name,data)=>{const type=Buffer.from(name);return Buffer.concat([u32(data.length),type,data,u32(crc32(Buffer.concat([type,data])))]);};
const png=(width=1024,extra=[],raw=Buffer.alloc(1024*3073))=>Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',Buffer.concat([u32(width),u32(1024),Buffer.from([8,2,0,0,0])])),...extra,chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
const image=png(),sha=hash(image),actor='11111111-1111-4111-8111-111111111111';
const response=()=>({status(n){this.code=n;return this;},setHeader(){},send(b){this.body=b;return this;}});
const reply=(res,code,data)=>{res.code=code;res.body=data;return res;};
const setup=()=>{const files=new Map();const bucket={async upload(path,b,opts){assert.equal(opts.upsert,false);assert.equal(opts.metadata.actor,actor);if(files.has(path))return {error:true};files.set(path,b);return {};},async download(path){return files.has(path)?{data:new Blob([files.get(path)])}:{error:true};},async list(stage){return {data:[...files.keys()].filter(p=>p.startsWith(stage+'/')).map(p=>({name:p.split('/')[1]}))};}};return {files,admin:{storage:{getBucket:async()=>({data:{public:false}}),from:()=>bucket}}};};
const owner=(admin,body)=>ownerBranding({method:'POST'},response(),admin,reply,body,actor);
const read=(admin,token,s=sha)=>buildRead({headers:{authorization:'Bearer '+token},query:{sha:s}},response(),admin,reply);
test('PNG strict dimensions, CRC, trailing bytes, APNG, oversized decompression',()=>{
  assert.equal(validatePng(image),sha);
  const bad=Buffer.from(image);bad[bad.length-1]^=1;
  for(const b of [bad,png(1023),Buffer.concat([image,Buffer.from('extra')]),png(1024,[chunk('acTL',Buffer.alloc(8))]),png(1024,[],Buffer.alloc(1024*3073+1))])assert.throws(()=>validatePng(b));
});
test('disabled, draft isolation, immutable approval, read-only token, tamper rejection',async()=>{
  const {files,admin}=setup();const token='x'.repeat(64);process.env.MOVO_BRANDING_READ_TOKEN=token;delete process.env.MOVO_BRANDING_ENABLED;
  try{
    assert.equal((await owner(admin,{action:'branding_upload',png:image.toString('base64')})).code,503);
    process.env.MOVO_BRANDING_ENABLED='true';
    assert.equal((await owner(admin,{action:'branding_upload',png:'bad'})).code,400);
    assert.equal((await owner(admin,{action:'branding_upload',png:image.toString('base64')})).body.sha,sha);
    assert.equal((await owner(admin,{action:'branding_upload',png:image.toString('base64')})).code,200);
    assert.equal(files.size,1);await assert.rejects(read(admin,token));
    assert.equal((await owner(admin,{action:'branding_approve',sha,confirm:false})).code,400);
    assert.equal((await owner(admin,{action:'branding_approve',sha,confirm:true})).code,200);
    assert.equal(files.size,2);assert.equal((await read(admin,'wrong')).code,403);assert.equal((await read(admin,token,'../drafts')).code,400);
    assert.deepEqual((await read(admin,token)).body,image);
    files.set('approved/'+sha+'.png',png(1024,[chunk('sRGB',Buffer.from([0]))]));await assert.rejects(read(admin,token));
    admin.storage.getBucket=async()=>({data:{public:true}});
    const unavailable=await owner(admin,{action:'branding_approve',sha,confirm:true});
    assert.equal(unavailable.code,503);
    assert.deepEqual(unavailable.body,{error:'branding_storage_unavailable'});
  }finally{delete process.env.MOVO_BRANDING_ENABLED;delete process.env.MOVO_BRANDING_READ_TOKEN;}
});

test('branding configuration exposes fixed diagnostic codes, not secret values',async()=>{
 const {admin}=setup();process.env.MOVO_BRANDING_ENABLED='true';
 const keys=['MOVO_PLAY_VERSION_FLOOR','MOVO_PLAY_VERSION_VERIFIED_AT','MOVO_PLAY_VERIFY_MODE','MOVO_PLAY_VERIFIER_SERVICE_ACCOUNT_JSON'];
 const old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{
  delete process.env.MOVO_PLAY_VERSION_FLOOR;delete process.env.MOVO_PLAY_VERSION_VERIFIED_AT;
  process.env.MOVO_PLAY_VERIFY_MODE='edit';process.env.MOVO_PLAY_VERIFIER_SERVICE_ACCOUNT_JSON='fictional-private-value';
  const r=await ownerBranding({method:'GET',query:{}},response(),admin,reply,{},actor);
  assert.equal(r.code,200);assert.deepEqual(r.body.playPreflight,{mode:'edit',error:'play_version_floor_missing'});
  assert.ok(!JSON.stringify(r.body).includes('fictional-private-value'));
 }finally{delete process.env.MOVO_BRANDING_ENABLED;for(const k of keys){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}}
});
