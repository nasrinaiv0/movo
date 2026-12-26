'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync, spawnSync} = require('node:child_process');
const {identity, matches, certificate, targets, provisioning, compatible, packageIdentity, signingOpenSSL,
  profileEnvironment} = require('./provision.cjs');
const {requested, numeric, deliver, checkBuildTarget, main} = require('./connect.cjs');
const {unusedArtifact,allocate} = require('./preflight.cjs');
const {authorize,checkUpload} = require('./authorize.cjs');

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

test('reuse-only downloads never create certificates or profiles, even with issuance preauthorized',async()=>{
  const api={reuseOnly:true};
  const target={identifier:'com.nasrinai.movo',id:'APP'};
  const existing={attributes:{profileContent:'fixture'}};
  assert.equal(await certificate(api,id,id.digest,true,async()=>[cert],assert.fail),cert);
  assert.equal(await provisioning(api,target,cert,team,async()=>[existing],assert.fail,()=>true),'fixture');
  await assert.rejects(certificate(api,id,id.digest,true,async()=>[],assert.fail),/existing Apple Distribution certificate/);
  await assert.rejects(provisioning(api,target,cert,team,async()=>[existing],assert.fail,()=>false),
    /existing App Store profile for com\.nasrinai\.movo/);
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

const phone = 'com.nasrinai.movo';
const watch = phone + '.watchkitapp';
function bundle(identifier, id, attrs={}) {
  return {type:'bundleIds', id, attributes:{identifier, platform:'UNIVERSAL', seedId:team, ...attrs}};
}
const appRecord = bundle(phone,'PHONE');
const watchRecord = bundle(watch,'WATCH',{platform:'IOS'});

test('resolve exact iPhone and Watch IDs across all Apple pages, ignoring siblings',async t=>{
  const key = crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey;
  const api = {key,id:'SYNTHETIC1',issuer:'00000000-1234-1234-1234-000000000000'};
  const requests = [];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(url.origin,'https://api.appstoreconnect.apple.com');
    assert.equal(url.pathname,'/v1/bundleIds');
    assert.equal(options.method || 'GET','GET');
    const query = url.searchParams;
    const identifier = query.get('filter[identifier]');
    requests.push(identifier);
    assert.deepEqual(query.get('fields[bundleIds]').split(',').sort(),['identifier','platform','seedId']);
    if (identifier === watch) return Response.json({data:[watchRecord]});
    const next = new URL(url);
    next.searchParams.set('cursor','2');
    const first = !query.has('cursor');
    return Response.json({
      data:first ? [watchRecord,bundle(phone+'.beta','BETA')] : [appRecord],
      links:{next:first ? next.href : null}, meta:{paging:{total:3}},
    });
  });
  assert.deepEqual(await targets(api,undefined,team),[{identifier:phone,id:'PHONE'},{identifier:watch,id:'WATCH'}]);
  assert.deepEqual(requests,[phone,phone,watch]);
});

test('deny missing, ambiguous, malformed or unauthorized registrations without leaking inventory',async()=>{
  const resolve = (data,expectedTeam=team)=>targets({},async()=>data,expectedTeam);
  const sibling = bundle(phone+'.private','SENSITIVE');
  await assert.rejects(resolve([sibling,watchRecord,bundle('com.nasrinai.*','WILD')]),/No exact.*com\.nasrinai\.movo\b/);
  await assert.rejects(resolve([appRecord,sibling]),/No exact.*watchkitapp/);
  await assert.rejects(resolve([appRecord,appRecord,watchRecord]),/Multiple exact/);
  await assert.rejects(resolve([appRecord,watchRecord,bundle(watch,'SECOND')]),/Multiple exact.*watchkitapp/);
  await assert.rejects(resolve([appRecord,bundle(watch,'PHONE')]),/same resource/);
  await assert.rejects(resolve([appRecord,watchRecord],''),/Team ID/);
  for (const [invalid,reason] of [
    [bundle(phone,'SENSITIVE',{seedId:'OTHERTEAM1'}),/prefix.*APPLE_TEAM_ID/],
    [bundle(phone,'SENSITIVE',{seedId:null}),/missing.*prefix/],
    [bundle(phone,'SENSITIVE',{platform:'MAC_OS'}),/iOS/],
    [bundle(phone,'SENSITIVE',{platform:undefined}),/platform/],
    [{...appRecord,type:'profiles'},/resource/],
    ...['../SENSITIVE','','SENSITIVE\n',null,undefined,5].map(id=>[bundle(phone,id),/resource/]),
  ]) {
    await assert.rejects(resolve([invalid,sibling,watchRecord]),error=>{
      assert.match(error.message,reason);
      assert.doesNotMatch(error.message,/SENSITIVE|\.private|OTHERTEAM1|FICTITIOUS/);
      return true;
    });
  }
});

test('a wrong Watch prefix stops prepare before issuance and gives a redacted GitHub summary',t=>{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'movo-lookup-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const summary = path.join(dir,'summary');
  const stub = path.join(dir,'inventory.cjs');
  const data = [appRecord,bundle(watch,'PRIVATEID',{seedId:'OTHERTEAM1'})];
  fs.writeFileSync(stub,`
    globalThis.fetch = async (url,options)=>{
      if (url.pathname !== '/v1/bundleIds' || options.method) process.exit(2);
      return Response.json({data:${JSON.stringify(data)}});
    };
  `);
  const result = spawnSync(process.execPath,['--require',stub,require.resolve('./provision.cjs'),'prepare'],{
    encoding:'utf8',env:{
      RUNNER_TEMP:dir, GITHUB_STEP_SUMMARY:summary, APPLE_TEAM_ID:team, MOVO_DISTRIBUTION_KEY:pem,
      APPLE_API_KEY_ID:'SYNTHETIC1', APPLE_API_ISSUER_ID:'00000000-1234-1234-1234-000000000000',
      APPLE_API_PRIVATE_KEY:crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'})
        .privateKey.export({type:'pkcs8',format:'pem'}),
    }
  });
  assert.equal(result.status,1);
  assert.equal(fs.existsSync(path.join(dir,'movo-provision.json')),false);
  const report = fs.readFileSync(summary,'utf8');
  assert.match(report,/Apple signing stopped.*watchkitapp.*APPLE_TEAM_ID/);
  assert.doesNotMatch(report+result.stdout+result.stderr,/PRIVATE|OTHERTEAM1|FICTITIOUS|SYNTHETIC1/);
});

test('phone-only inventory never asks Apple for a Watch identifier, even when no Watch is registered',async()=>{
  const requests=[];
  const list=async(_,route,options)=>{
    requests.push(options['filter[identifier]']);
    return [appRecord];
  };
  assert.deepEqual(await targets({},list,team,'iPhone + iPad + Duo'),[{identifier:phone,id:'PHONE'}]);
  assert.deepEqual(requests,[phone]);
  for (const invalid of ['Apple Watch (test only)', 'unknown', '', null]) {
    await assert.rejects(targets({},assert.fail,team,invalid),/target/);
  }
});

test('the sign handoff and validated manifest are bound to the exact requested targets',async()=>{
  const solo='iPhone + iPad + Duo', paired='iPhone + iPad + Duo + Apple Watch';
  const phoneProfile={ [phone]:'phone-profile' };
  const bothProfiles={ ...phoneProfile,[watch]:'watch-profile' };
  const appEnv={APPLE_APP_PROVISIONING_PROFILE_BASE64:'phone-profile'};
  assert.deepEqual(profileEnvironment({buildTarget:solo,profiles:phoneProfile},solo),appEnv);
  assert.deepEqual(profileEnvironment({buildTarget:paired,profiles:bothProfiles},paired),
    {...appEnv,APPLE_WATCH_PROVISIONING_PROFILE_BASE64:'watch-profile'});
  for (const [buildTarget,profiles,selected] of [[solo,bothProfiles,solo],[paired,phoneProfile,paired],
      [paired,phoneProfile,solo],[solo,{},solo],[paired,{...phoneProfile,[watch]:''},paired]]) {
    assert.throws(()=>profileEnvironment({buildTarget,profiles},selected),/inventory/);
  }
  const one={buildTarget:solo,bundleId:phone,signing:{verified:[phone]}};
  const two={buildTarget:paired,bundleId:phone,watchBundleId:watch,signing:{verified:[phone,watch]}};
  checkBuildTarget(one,solo);
  checkBuildTarget(two,paired);
  for (const [manifest,target] of [[one,paired],[two,solo],[{...one,watchBundleId:watch},solo],
      [{...two,signing:one.signing},paired],[{...two,watchBundleId:'other'},paired]]) {
    assert.throws(()=>checkBuildTarget(manifest,target),/target/);
  }
  await assert.rejects(main({MOVO_BUILD_TARGET:'Apple Watch (test only)'},'plan'),/target/);
  await assert.rejects(main({MOVO_BUILD_TARGET:solo,GITHUB_RUN_ID:'42',APPROVED_RUN:'42',UPLOAD_REQUESTED:'true'},
    'upload'),/disabled/);
});

test('for the default target both registrations are mandatory and renewal binds both Apple resource IDs',async()=>{
  const apps=await targets({},async()=>[watchRecord,appRecord],team);
  const stale={attributes:{profileType:'IOS_APP_STORE',profileState:'ACTIVE',expirationDate:'2000-01-01'}};
  assert.equal(compatible(stale,apps[1],team,'fake'),false);
  const fresh={attributes:{profileContent:'synthetic'}};
  for (const app of apps) {
    const create=async(_,data)=>{
      assert.equal(data.attributes.profileType,'IOS_APP_STORE');
      assert.equal(data.relationships.bundleId.data.id,app.identifier===watch?'WATCH':'PHONE');
      assert.equal(data.relationships.certificates.data[0].id,cert.id);
      return fresh;
    };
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
    modes.push(args[1]);
    assert.equal(args[args.indexOf('--output-format')+1],'json');
    return {status:0,stdout:JSON.stringify({'success-message':'No errors validating archive at "fixture.ipa"'}),stderr:''};
  },false);
  assert.deepEqual(modes,['--validate-app']);
  assert(!fs.existsSync(path.join(dir,'temp/private_keys')));
});

test('only an explicit first-attempt owner upload on main may deliver either signed iPhone target',()=>{
  const env={GITHUB_RUN_ID:'42',GITHUB_RUN_ATTEMPT:'1',OWNER_ID:'9',GITHUB_ACTOR_ID:'9',
    GITHUB_REF:'refs/heads/main',GITHUB_REPOSITORY:'nasrinaiv0/movo',GITHUB_EVENT_NAME:'workflow_dispatch',
    MOVO_DISTRIBUTION:'TestFlight Internal Build',ENABLED:'true',MOVO_REUSE_ONLY:'false',MOVO_BUILD_TARGET:'iPhone + iPad + Duo + Apple Watch'};
  for (const MOVO_BUILD_TARGET of ['iPhone + iPad + Duo + Apple Watch','iPhone + iPad + Duo']) {
    const selected = {...env, MOVO_BUILD_TARGET};
    assert.equal(authorize({...selected, MOVO_DISTRIBUTION:'App Store Production Build'}),true);
    assert.equal(authorize({...selected, MOVO_DISTRIBUTION:'App Store Production Build', GITHUB_ACTOR_ID:'10'}),false);
    assert.equal(authorize(selected),true);
    assert.doesNotThrow(()=>checkUpload(selected));
    for (const mismatch of [{MOVO_DISTRIBUTION:'Download IPA only'},{MOVO_DISTRIBUTION:'unknown'},{ENABLED:'false'},{GITHUB_ACTOR_ID:'10'},
      {GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REF:'refs/heads/dev'},{GITHUB_REPOSITORY:'fork/movo'},
      {GITHUB_EVENT_NAME:'push'},{MOVO_REUSE_ONLY:'true'},{MOVO_BUILD_TARGET:'iPhone'},
      {MOVO_BUILD_TARGET:'Apple Watch (test only)'},{GITHUB_RUN_ID:'0'},{OWNER_ID:'0',GITHUB_ACTOR_ID:'0'},
      ...Object.keys(env).map(k=>({[k]:undefined}))]) {
      assert.equal(authorize({...selected,...mismatch}),false);
      assert.throws(()=>checkUpload({...selected,...mismatch}));
    }
  }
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
  // The rejected build may be absent from Apple's history and expired on GitHub.
  assert.deepEqual(await select({}),{number:'1.0.34',filename:'MOVO-iOS-Signed-IPA-1.0-10034'});
  assert.equal((await select({APPLE_HIGHEST:'10033'})).number,'1.0.34');
  assert.equal((await select({APPLE_HIGHEST:'10034'})).number,'1.0.35');
  assert.equal((await select({}, async url => Response.json({total_count:Number(String(url).includes('10034'))}))).number,'1.0.35');
  assert.equal((await select({GITHUB_RUN_NUMBER:'40'})).number,'1.0.39');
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
