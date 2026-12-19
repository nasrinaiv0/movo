'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {identity, matches, certificate, targets, provisioning, compatible, packageIdentity, signingOpenSSL} = require('./provision.cjs');
const {requested, numeric, deliver} = require('./connect.cjs');
const {unusedArtifact,allocate} = require('./preflight.cjs');
const {authorize} = require('./authorize.cjs');

const team = 'FICTITIOUS';
const key = crypto.generateKeyPairSync('rsa',{modulusLength:2048}).privateKey;
const pem = key.export({type:'pkcs8',format:'pem'});
const id = identity({APPLE_TEAM_ID:team,MOVO_DISTRIBUTION_KEY:pem});
const fixture = fs.mkdtempSync(path.join(os.tmpdir(),'movo-synthetic-'));
const file = path.join(fixture,'test.pem');
fs.writeFileSync(file,pem,{mode:0o600});
test.after(()=>fs.rmSync(fixture,{recursive:true,force:true}));
const cert = {id:'FIXTURE',attributes:{
  certificateType:'DISTRIBUTION', expirationDate:new Date(Date.now()+86400000).toISOString(),
  certificateContent:execFileSync(signingOpenSSL(),['req','-new','-x509','-key',file,'-days','1',
    '-subj','/CN=Apple Distribution: Synthetic/OU='+team,'-outform','DER']).toString('base64')
}};

test('Apple conversions use the qualified OpenSSL on both macOS runner architectures',t=>{
  assert.equal(signingOpenSSL('darwin','arm64'),'/opt/homebrew/opt/openssl@3/bin/openssl');
  assert.equal(signingOpenSSL('darwin','x64'),'/usr/local/opt/openssl@3/bin/openssl');
  assert.equal(signingOpenSSL('linux','x64'),'openssl');
  const version = execFileSync(signingOpenSSL(),['version'],{encoding:'utf8'}).trim();
  t.diagnostic(version);
  if (process.platform === 'darwin') assert.match(version,/^OpenSSL 3\./);
});

test('missing key, mismatched team, expired certificate and unapproved creation block signing',async()=>{
  assert.throws(()=>identity({APPLE_TEAM_ID:team}),/Missing distribution/);
  assert.equal(matches(cert,{...id,team:'OTHER'},Date.now()),false);
  assert.equal(matches(cert,id,Date.now()+2*86400000),false);
  assert.equal(matches(cert,{...id,pub:crypto.generateKeyPairSync('rsa',{modulusLength:2048}).publicKey},Date.now()),false);
  await assert.rejects(certificate({},id,'',true,async()=>[],assert.fail),/Authorize issuance/);
  assert.equal(await certificate({},id,id.digest,true,async()=>[cert],assert.fail),cert);
});

test('authorized creation uses one real CSR for the configured private key, without rotation',async()=>{
  let calls=0;
  const result=await certificate({},id,id.digest,true,async()=>[],async(_,data)=>{
    calls++;
    assert.equal(data.attributes.certificateType,'DISTRIBUTION');
    const pub=execFileSync(signingOpenSSL(),['req','-noout','-pubkey'],{input:data.attributes.csrContent});
    assert(crypto.createPublicKey(pub).equals(id.pub));
    return cert;
  });
  assert.equal(result,cert);
  assert.equal(calls,1);
});

test('phone and watch are mandatory, profile renewal binds both Apple resource IDs',async()=>{
  const list=async(_,url,params)=>[{id:'BUNDLE',attributes:{identifier:params['filter[identifier]'],seedId:team}}];
  const apps=await targets({},list,team);
  assert.equal(apps[1].identifier,'com.nasrinai.movo.watchkitapp');
  await assert.rejects(targets({},async(...args)=>(await list(...args))[0].attributes.identifier.endsWith('watchkitapp')?[]:list(...args),team),/watchkitapp/);
  await assert.rejects(targets({},list,'OTHER'),/registered/);
  const stale={attributes:{profileType:'IOS_APP_STORE',profileState:'ACTIVE',expirationDate:'2000-01-01'}};
  assert.equal(compatible(stale,apps[1],team,'fake'),false);
  const fresh={attributes:{profileContent:'synthetic'}};
  const create=async(_,data)=>{
    assert.equal(data.attributes.profileType,'IOS_APP_STORE');
    assert.equal(data.relationships.bundleId.data.id,'BUNDLE');
    assert.equal(data.relationships.certificates.data[0].id,cert.id);
    return fresh;
  };
  for (const app of apps) {
    assert.equal(await provisioning({},app,cert,team,async()=>[stale],create,p=>p===fresh),'synthetic');
    assert.equal(await provisioning({},app,cert,team,async()=>[fresh],assert.fail,p=>p===fresh),'synthetic');
    await assert.rejects(provisioning({},app,cert,team,async()=>[],create,()=>false),/incompatible/);
  }
});

test('manual builds are canonical and higher than pending uploads, including alternate numeric spellings',async()=>{
  for(const v of ['0','0001','10000','1.100','1.01','1.','12\n','2.0','1.99.99'])assert.throws(()=>requested(v,numeric('2')));
  assert.equal(requested('2.0.1',numeric('2')), '2.0.1');
  const env={BUILD_NUMBER:'42',VERSION:'1.0'};
  assert.equal(await unusedArtifact(env,async()=>Response.json({total_count:0})),'MOVO-iOS-Signed-IPA-1.0-420000');
  for(const count of [1,undefined]) await assert.rejects(unusedArtifact(env,async()=>Response.json({total_count:count})));
});

test('validation alone cannot send an IPA and deletes API material', t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'movo-validate-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const modes=[];
  deliver({id:'SYNTHETIC1',pem:'fixture'},'fixture.ipa',path.join(dir,'temp'),(_,args)=>{
    modes.push(args[1]);return {status:0,stdout:'VALIDATION SUCCEEDED',stderr:''};
  },false);
  assert.deepEqual(modes,['--validate-app']);
  assert(!fs.existsSync(path.join(dir,'temp/private_keys')));
});

test('TestFlight requires the named owner on this run and the exact protected environment',async()=>{
  const env={GITHUB_RUN_ID:'42',GITHUB_RUN_ATTEMPT:'1',OWNER_ID:'9',GITHUB_REF:'refs/heads/main',
    GITHUB_REPOSITORY:'nasrinaiv0/movo',GITHUB_EVENT_NAME:'workflow_dispatch'};
  const gate={id:8,can_admins_bypass:false,deployment_branch_policy:{custom_branch_policies:true,protected_branches:false},
    protection_rules:[{type:'required_reviewers',reviewers:[{type:'User',reviewer:{id:9}}]}]};
  const approval={state:'approved',user:{id:9},environments:[{id:8,name:'apple-testflight'}]};
  const verify=(policy,records)=>authorize(env,async url=>Response.json(url.endsWith('42/approvals')?records:
    url.endsWith('/deployment-branch-policies')?{total_count:1,branch_policies:[{name:'main',type:'branch'}]}:policy));
  assert(await verify(gate,[approval]));
  for (const records of [[],[{...approval,user:{id:10}}],[{...approval,state:'rejected'}],[{...approval,environments:[]}]])
    assert.equal(await verify(gate,records),false);
  assert.equal(await verify({...gate,can_admins_bypass:true},[approval]),false);
  assert.equal(await authorize({...env,GITHUB_RUN_ATTEMPT:'2'},assert.fail),false);
});

test('temporary distribution identity round-trips through the migration reader',()=>{
  const {p12,password}=packageIdentity(id,cert,fixture);
  const migrated=identity({APPLE_TEAM_ID:team,APPLE_DISTRIBUTION_CERTIFICATE_BASE64:p12.toString('base64'),
    APPLE_DISTRIBUTION_CERTIFICATE_PASSWORD:password});
  assert.equal(migrated.digest,id.digest);
  assert.deepEqual(fs.readdirSync(fixture),['test.pem']);
});

test('incorrect migration passwords are rejected without revealing credentials or raw errors',()=>{
  const {p12}=packageIdentity(id,cert,fixture);
  const wrong=crypto.randomBytes(24).toString('hex');
  assert.throws(()=>identity({APPLE_TEAM_ID:team,
    APPLE_DISTRIBUTION_CERTIFICATE_BASE64:p12.toString('base64'),
    APPLE_DISTRIBUTION_CERTIFICATE_PASSWORD:wrong}),e=>{
      assert.match(e.message,/PKCS#12 import failed/);
      assert.ok(!e.message.includes(wrong) && !e.message.includes('error:'));
      return true;
    });
  assert.deepEqual(fs.readdirSync(fixture),['test.pem']);
});

test('non-interactive conversions leave no key files after success or failure',t=>{
  const root = fs.mkdtempSync(path.join(fixture,'isolated-'));
  const previous = process.env.RUNNER_TEMP;
  process.env.RUNNER_TEMP = root;
  t.after(()=>{
    if (previous === undefined) delete process.env.RUNNER_TEMP;
    else process.env.RUNNER_TEMP = previous;
    fs.rmSync(root,{force:true,recursive:true});
  });
  const {p12,password}=packageIdentity(id,cert,root);
  const fromArchive = secret=>identity({APPLE_TEAM_ID:team,
    APPLE_DISTRIBUTION_CERTIFICATE_BASE64:p12.toString('base64'),
    APPLE_DISTRIBUTION_CERTIFICATE_PASSWORD:secret});
  assert.equal(fromArchive(password).digest,id.digest);
  assert.throws(()=>fromArchive(password+'x'),/PKCS#12 import failed/);
  const different=crypto.generateKeyPairSync('rsa',{modulusLength:2048}).privateKey;
  assert.throws(()=>packageIdentity({...id,key:different},cert,root),/PKCS#12 export failed/);
  assert.deepEqual(fs.readdirSync(root),[]);
});

test('automatic build numbering respects Apple history, pending builds and archived IPAs', async () => {
  const env={APPLE_HIGHEST:'0',VERSION:'1.0',GITHUB_RUN_NUMBER:'3'};
  const select = (overrides, lookup = async () => Response.json({total_count:0})) => allocate({...env,...overrides},lookup);
  assert.deepEqual(await select({}),{number:'1.0.2',filename:'MOVO-iOS-Signed-IPA-1.0-10002'});
  const names = [];
  const chosen = await select({APPLE_HIGHEST:String(numeric('42.99.98'))}, async url => {
    names.push(new URL(url).searchParams.get('name'));
    return Response.json({total_count:names.length === 1 ? 1 : 0});
  });
  assert.deepEqual(names,['MOVO-iOS-Signed-IPA-1.0-429999','MOVO-iOS-Signed-IPA-1.0-430000']);
  assert.deepEqual(chosen,{number:'43.0.0',filename:names[1]});
  for (const bad of ['',undefined,'-1','1.1','1\nBUILD_NUMBER=100','100000000']) {
    await assert.rejects(select({APPLE_HIGHEST:bad}),/history/);
    await assert.rejects(select({GITHUB_RUN_NUMBER:bad}),/history/);
  }
  await assert.rejects(select({APPLE_HIGHEST:'99999999'}),/No unused/);
  await assert.rejects(select({},async()=>new Response('',{status:403})),/unavailable/);
  for (const count of ['0',-1,null,undefined]) {
    await assert.rejects(select({},async()=>Response.json({total_count:count})),/unavailable/);
  }
  let attempts=0;
  await assert.rejects(select({},async()=>Response.json({total_count:++attempts})),/No unused/);
  assert.equal(attempts,50);
});
