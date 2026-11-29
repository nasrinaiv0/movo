'use strict';
// Real local Supabase API integration. Never uses hosted project credentials or URLs.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {crc32,deflateSync}=require('node:zlib');
const {createClient}=require('@supabase/supabase-js');
const {ownerBranding,buildRead,hash}=require('../../api/lib/branding');
const name='movo-release-branding',other='branding-fixture-other';
const status=Object.fromEntries(fs.readFileSync(process.argv[2],'utf8').split(/\r?\n/).map(x=>/^([A-Z_]+)="?([^"\r\n]+)"?$/.exec(x)).filter(Boolean).map(m=>[m[1],m[2]]));
assert.equal(status.API_URL,'http://127.0.0.1:54321','Only disposable loopback Supabase is allowed');
assert.ok(status.ANON_KEY&&status.SERVICE_ROLE_KEY);
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const admin=createClient(status.API_URL,status.SERVICE_ROLE_KEY,opts),anon=createClient(status.API_URL,status.ANON_KEY,opts),user=createClient(status.API_URL,status.ANON_KEY,opts);
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b;};
const chunk=(name,data)=>{const b=Buffer.concat([Buffer.from(name),data]);return Buffer.concat([u32(data.length),b,u32(crc32(b))]);};
const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',Buffer.concat([u32(1024),u32(1024),Buffer.from([8,2,0,0,0])])),chunk('IDAT',deflateSync(Buffer.alloc(1024*3073))),chunk('IEND',Buffer.alloc(0))]);
const sha=hash(png),key='approved/'+sha+'.png';
const response=()=>({status(n){this.code=n;return this;},setHeader(){},send(b){this.body=b;return this;}});
const reply=(r,c,b)=>{r.code=c;r.body=b;return r;};
const ok=(r,label)=>{assert.ok(!r.error,label);return r.data;};
(async()=>{
  for(const bucket of [name,other])ok(await admin.storage.createBucket(bucket,{public:false,fileSizeLimit:2500000,allowedMimeTypes:['image/png']}),'create private local bucket');
  // Deliberately broad local-only policy to prove restrictive policy wins.
  const sql="begin;\ncreate policy branding_fixture_broad on storage.objects for all to anon,authenticated using(true) with check(true);\n"+fs.readFileSync(path.resolve(__dirname,'../../supabase/branding/restrict-storage.sql'),'utf8')+"\ncommit;\n";
  // Echo only this fixed, credential-free fixture SQL, so a policy failure identifies the exact statement.
  // The surrounding transaction rolls back the intentionally broad fixture policy on any error.
  execFileSync('docker',['exec','-i','supabase_db_movo-branding-local','psql','-U','postgres','-d','postgres','-X','-a','-v','ON_ERROR_STOP=1'],{input:sql,stdio:['pipe','inherit','inherit']});
  const account=ok(await admin.auth.admin.createUser({email:'branding-fixture@example.test',password:'fixture-password-3489!',email_confirm:true}),'create fictional local user');
  ok(await user.auth.signInWithPassword({email:'branding-fixture@example.test',password:'fixture-password-3489!'}),'local sign-in');
  const actor=account.user.id;
  process.env.MOVO_BRANDING_ENABLED='true';process.env.MOVO_BRANDING_READ_TOKEN='fixture-only-read-token-1234567890123456';
  const owner=(body)=>ownerBranding({method:'POST'},response(),admin,reply,body,actor);
  const upload=await owner({action:'branding_upload',png:png.toString('base64')});assert.equal(upload.body.sha,sha);
  const fetchApproved=()=>buildRead({headers:{authorization:'Bearer '+process.env.MOVO_BRANDING_READ_TOKEN},query:{sha}},response(),admin,reply);
  await assert.rejects(fetchApproved);
  assert.equal((await owner({action:'branding_approve',sha,confirm:true})).code,200);
  assert.equal((await owner({action:'branding_approve',sha,confirm:true})).code,200);
  assert.deepEqual((await fetchApproved()).body,png);
  const svc=admin.storage.from(name);
  assert.equal(Buffer.from(await ok(await svc.download(key),'service read').arrayBuffer()).equals(png),true);
  for(const [label,client] of [['anon',anon],['authenticated',user]]){
    const bucket=client.storage.from(name);
    assert.ok((await bucket.download(key)).error,label+' private read');
    assert.ok((await bucket.createSignedUrl(key,60)).error,label+' signed URL');
    assert.ok((await bucket.upload('drafts/attacker.png',png,{contentType:'image/png'})).error,label+' insert');
    assert.ok((await bucket.update(key,png,{contentType:'image/png'})).error,label+' overwrite');
    const listed=await bucket.list('approved');assert.ok(listed.error||!listed.data?.length,label+' list');
    await bucket.remove([key]);assert.equal(Buffer.from(await ok(await svc.download(key),'object not deleted').arrayBuffer()).equals(png),true);
    const accessible=client.storage.from(other),source=label+'.png';
    ok(await accessible.upload(source,png,{contentType:'image/png'}),label+' other bucket unaffected');
    assert.ok((await accessible.copy(source,'cross-copy.png',{destinationBucket:name})).error,label+' cross bucket copy');
    assert.ok((await accessible.move(source,'cross-move.png',{destinationBucket:name})).error,label+' cross bucket move');
  }
  const {data:signed}=await svc.createSignedUrl(key,60);assert.ok(signed?.signedUrl,'service signed URL');
  const publicUrl=svc.getPublicUrl(key).data.publicUrl;
  assert.equal((await fetch(publicUrl,{redirect:'error'})).ok,false,'public URL denied');
  assert.equal((await fetch(signed.signedUrl,{redirect:'error'})).ok,true,'authorized signed URL');
  assert.ok((await svc.upload('invalid.txt',Buffer.from('x'),{contentType:'text/plain'})).error,'MIME limit');
  assert.ok((await svc.upload('large.png',Buffer.alloc(2500001),{contentType:'image/png'})).error,'size limit');
  console.log('PASS real local Storage: approved read, immutable upload, anon/auth deny, signed URL, public URL, copy/move, MIME and size limits');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
