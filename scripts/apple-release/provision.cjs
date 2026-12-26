'use strict';
// No package dependencies. No revocation, deletion, capability changes or POST retries.
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { credentials, jwt, rows } = require('./connect.cjs');
const { combined, phone, watch, widget, group, widgetsSelected, ipaBundles } = require('./targets.cjs');
const origin = 'https://api.appstoreconnect.apple.com';
class Blocked extends Error {}
function requireOK(ok, reason) { if (!ok) throw new Blocked(reason); }
function checkTeam(team) {
  requireOK(typeof team === 'string' && /^[A-Z0-9]{10}$/.test(team), 'Check the Apple Developer Team ID.');
}
// macos-26 ships multiple CLIs. Use the same OpenSSL 3 for the encrypted
// PKCS#8 input, certificate request and temporary Keychain import as in CI.
function signingOpenSSL(platform=process.platform,arch=process.arch) {
  if (platform !== 'darwin') return 'openssl';
  const prefix = arch === 'arm64' ? '/opt/homebrew' : '/usr/local';
  return prefix+'/opt/openssl@3/bin/openssl';
}
function openssl(args, pass) {
  // On headless macOS OpenSSL probes stdin for terminal settings even with
  // -passin. A Node socket here causes UI_R_UNKNOWN_TTYGET_ERRNO_VALUE.
  // Use /dev/null and pass only the operation's password to this child.
  const result = spawnSync(signingOpenSSL(), args, {
    stdio:['ignore','pipe','pipe'], timeout:30000, env:{PATH:process.env.PATH, PASS:pass}
  });
  requireOK(result.error?.code !== 'ENOENT', 'Signing runner is missing the OpenSSL executable.');
  if (result.status !== 0 || !result.stdout?.length) {
    const operation = args[0] === 'req' ? 'Certificate request' :
      args.includes('-export') ? 'PKCS#12 export' : 'PKCS#12 import';
    const err = result.stderr?.toString() || '';
    const category = /:error:1400006C:/i.test(err) ? 'terminal input' :
      /error reading password|environment variable|error getting pass/i.test(err) ? 'password input' :
      /bad decrypt|bad password|invalid password|mac verify/i.test(err) ? 'password check' :
      /config file|configuration file/i.test(err) ? 'runner configuration' :
      /could not open|no such file|permission denied/i.test(err) ? 'file access' :
      /unsupported|unknown option/i.test(err) ? 'unsupported format or option' :
      /could not read|unable to load|unable to get|private key/i.test(err) ? 'key or certificate input' :
      result.error ? 'runner execution' : 'conversion';
    // Only fixed labels and public library error codes may appear in logs.
    const codes = [...err.matchAll(/:error:([0-9a-f]{8}):/gi)].slice(0,3).map(m=>m[1]);
    throw new Blocked(operation+' failed ('+[category,...codes].join(', ')+').');
  }
  return result.stdout;
}
function withPrivateFile(name, contents, fn) {
  const dir = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || require('node:os').tmpdir(),'movo-key-'));
  const file = path.join(dir,name);
  try {
    fs.writeFileSync(file,contents,{mode:0o600,flag:'wx'});
    return fn(file);
  } finally { fs.rmSync(dir,{force:true,recursive:true}); }
}
function withKey(id, fn) {
  const pass = crypto.randomBytes(32).toString('hex');
  const encrypted = id.key.export({type:'pkcs8',format:'pem',cipher:'aes-256-cbc',passphrase:pass});
  return withPrivateFile('identity.pem',encrypted,file=>fn(file,pass));
}
function identity(env) {
  const team = env.APPLE_TEAM_ID;
  checkTeam(team);
  let pem = env.MOVO_DISTRIBUTION_KEY;
  // Migration only. Extract the corresponding private key from an existing protected identity.
  if (!pem && env.APPLE_DISTRIBUTION_CERTIFICATE_BASE64 && env.APPLE_DISTRIBUTION_CERTIFICATE_PASSWORD) {
    const archive = Buffer.from(env.APPLE_DISTRIBUTION_CERTIFICATE_BASE64,'base64');
    pem = withPrivateFile('distribution.p12',archive,file=>openssl(
      ['pkcs12','-in',file,'-nocerts','-nodes','-passin','env:PASS'],env.APPLE_DISTRIBUTION_CERTIFICATE_PASSWORD));
  }
  requireOK(pem, 'Missing distribution private key. Restore the existing key or authorize setup.');
  const key = crypto.createPrivateKey(pem);
  requireOK(key.asymmetricKeyType === 'rsa' && key.asymmetricKeyDetails.modulusLength === 2048,
    'Expected a 2048-bit RSA distribution private key.');
  const pub = crypto.createPublicKey(key);
  const digest = crypto.createHash('sha256').update(pub.export({type:'spki',format:'der'})).digest('hex');
  return {team, key, pub, digest};
}
function matches(item, identity, now) {
  const a = item.attributes;
  if (a.certificateType !== 'DISTRIBUTION' || a.activated === false) return false;
  const cert = new crypto.X509Certificate(Buffer.from(a.certificateContent,'base64'));
  return cert.subject.split('\n').includes('OU=' + identity.team) && /^CN=Apple Distribution: /m.test(cert.subject)
    && cert.publicKey.equals(identity.pub) && cert.validFromDate.getTime() <= now &&
    cert.validToDate.getTime() > now && Date.parse(a.expirationDate) > now;
}
async function create(api, data) {
  requireOK(!api.reuseOnly, 'Apple resource creation disabled for this build.');
  requireOK(['certificates','profiles'].includes(data.type), 'Unexpected Apple resource.');
  const result = await fetch(origin+'/v1/'+data.type, {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(30000),
    headers:{Authorization:'Bearer '+jwt(api),'Content-Type':'application/json'}, body:JSON.stringify({data})
  });
  requireOK(result.status === 201, 'Apple creation failed. Check permissions, quotas and portal inventory before retrying.');
  const response = await result.json();
  requireOK(response.data?.type === data.type && response.data.id && !response.errors, 'Check the new Apple resource before retrying.');
  return response.data;
}
async function certificate(api, id, auth, write, list=rows, post=create) {
  const existing = await list(api,'/v1/certificates',{'filter[certificateType]':'DISTRIBUTION',limit:200});
  const usable = existing.filter(c=>matches(c,id,Date.now()))
    .sort((a,b)=>Date.parse(b.attributes.expirationDate)-Date.parse(a.attributes.expirationDate));
  if (usable.length) return usable[0];
  requireOK(!api.reuseOnly, 'No valid existing Apple Distribution certificate matches the selected key. No issuance attempted.');
  requireOK(auth === id.digest, 'No valid matching Apple Distribution certificate. Authorize issuance for this key fingerprint.');
  if (!write) return null;
  const csrContent = withKey(id,(file,pass)=>openssl(['req','-new','-sha256','-key',file,
    '-passin','env:PASS','-subj','/CN=MOVO Distribution'],pass).toString());
  const result = await post(api,{type:'certificates',attributes:{certificateType:'DISTRIBUTION',csrContent}});
  requireOK(matches(result,id,Date.now()),'Issued certificate does not match the approved key, team or validity period.');
  return result;
}
async function targets(api,list=rows,team,buildTarget,widgets=false) {
  checkTeam(team);
  const result = [];
  for (const identifier of ipaBundles(buildTarget,widgets)) {
    const records = await list(api,'/v1/bundleIds',{
      'filter[identifier]':identifier, 'fields[bundleIds]':'identifier,platform,seedId', limit:200
    });
    // The Watch identifier starts with the phone identifier. Check exact
    // registrations across all pages even if the search returns siblings.
    const exact = records.filter(item=>item?.attributes?.identifier === identifier);
    requireOK(exact.length, 'No exact Apple registration visible for '+identifier+'. Check the developer team and API key access to Identifiers.');
    requireOK(exact.length === 1, 'Multiple exact Apple registrations for '+identifier+'. Review Identifiers before signing.');
    const { type, id, attributes } = exact[0];
    requireOK(type === 'bundleIds' && typeof id === 'string' && /^[A-Za-z0-9_-]+$/.test(id),
      'Invalid Apple resource for '+identifier+'. Check the identifier record.');
    requireOK(['IOS','UNIVERSAL'].includes(attributes.platform),
      'Check the platform for '+identifier+'. An iOS or universal registration is required.');
    requireOK(attributes.seedId, 'Apple registration for '+identifier+' is missing its App ID prefix. Check Identifiers.');
    requireOK(attributes.seedId === team, 'App ID prefix for '+identifier+' differs from APPLE_TEAM_ID. Verify the Apple team and existing prefix before signing.');
    requireOK(!result.some(app=>app.id === id), 'Apple returned the same resource for iPhone and Watch. Check both registrations.');
    // The app and its widgets share one App Group. The Watch never joins it.
    result.push(widgets && identifier !== watch ? {identifier,id,grouped:true} : {identifier,id});
  }
  return result;
}
const portalStep = identifier => 'In Apple Developer, open Identifiers, choose '+identifier+', turn on App Groups and select '+
  group+' under Configure. Then start a new build with Reuse existing signing only unticked.';
// Apple would still issue a profile without the group, and it could not sign the widgets. Say what to turn on first.
async function sharing(api,target,list=rows) {
  if (!target.grouped) return;
  const listed = await list(api,'/v1/bundleIds/'+target.id+'/bundleIdCapabilities',{});
  requireOK(listed.some(item=>item?.attributes?.capabilityType === 'APP_GROUPS'),
    'App Groups is off for '+target.identifier+'. '+portalStep(target.identifier));
}
function compatible(profile, target, team, leaf) {
  if (profile.attributes.profileType !== 'IOS_APP_STORE' || profile.attributes.profileState !== 'ACTIVE' ||
      !(Date.parse(profile.attributes.expirationDate)>Date.now())) return false;
  const result = spawnSync('python3',['scripts/apple-release/profile_check.py',target.identifier,team,leaf,
    ...(target.grouped ? ['grouped'] : [])],{
    input:Buffer.from(profile.attributes.profileContent,'base64'),timeout:30000,env:{PATH:process.env.PATH}
  });
  requireOK([0,2].includes(result.status),'Cannot verify Apple profile contents.');
  return result.status === 0;
}
async function provisioning(api,target,cert,team,list=rows,post=create,check=compatible) {
  const leaf = crypto.createHash('sha1').update(Buffer.from(cert.attributes.certificateContent,'base64')).digest('hex').toUpperCase();
  const records = await list(api,'/v1/bundleIds/'+target.id+'/profiles',{limit:200});
  for (const profile of records) if (check(profile,target,team,leaf)) return profile.attributes.profileContent;
  requireOK(!api.reuseOnly, 'No compatible existing App Store profile for '+target.identifier+'. No profile created.'+
    (target.grouped ? ' '+portalStep(target.identifier) : ''));
  await sharing(api,target,list);
  const profile = await post(api,{type:'profiles',attributes:{
    profileType:'IOS_APP_STORE',name:'MOVO '+target.identifier+' '+cert.id+' '+Date.now()
  },relationships:{bundleId:{data:{type:'bundleIds',id:target.id}},certificates:{data:[{type:'certificates',id:cert.id}]}}});
  requireOK(check(profile,target,team,leaf),'Apple returned an incompatible profile for '+target.identifier+
    (target.grouped ? '. '+portalStep(target.identifier) : ''));
  return profile.attributes.profileContent;
}
function profileEnvironment(inventory,buildTarget,widgets=false) {
  const required = ipaBundles(buildTarget,widgets);
  const profiles = inventory.profiles;
  requireOK(inventory.buildTarget === buildTarget && (inventory.widgets ?? false) === widgets && profiles && Object.keys(profiles).length === required.length &&
    required.every(bundle => typeof profiles[bundle] === 'string' && profiles[bundle].trim()),
    'Signing inventory does not match the requested IPA target.');
  const result = {APPLE_APP_PROVISIONING_PROFILE_BASE64:profiles[phone]};
  if (required.includes(watch)) result.APPLE_WATCH_PROVISIONING_PROFILE_BASE64 = profiles[watch];
  if (widgets) result.APPLE_WIDGET_PROVISIONING_PROFILE_BASE64 = profiles[widget];
  return result;
}

async function run(env,mode) {
  const {MOVO_BUILD_TARGET:buildTarget=combined} = env;
  const widgets = widgetsSelected(env);
  ipaBundles(buildTarget,widgets);
  const id = identity(env);
  const file = path.join(env.RUNNER_TEMP,'movo-provision.json');
  if (mode === 'prepare') {
    requireOK([undefined,'true','false'].includes(env.MOVO_REUSE_ONLY), 'Invalid signing reuse option.');
    const api = {...credentials(env),reuseOnly:env.MOVO_REUSE_ONLY === 'true'};
    const apps = await targets(api,rows,id.team,buildTarget,widgets);
    const cert = await certificate(api,id,env.MOVO_ISSUE_FOR_SPKI,true);
    const profiles = {};
    for (const target of apps) profiles[target.identifier] = await provisioning(api,target,cert,id.team);
    // No private material crosses the dependency installation boundary.
    const data = JSON.stringify({buildTarget,widgets,cert,profiles});
    fs.writeFileSync(file,data,{mode:0o600,flag:'wx'});
    fs.appendFileSync(env.GITHUB_OUTPUT,'digest='+crypto.createHash('sha256').update(data).digest('hex')+'\n');
    return;
  }
  requireOK(mode === 'sign','Unknown operation.');
  const data = fs.readFileSync(file);
  requireOK(crypto.createHash('sha256').update(data).digest('hex')===env.PROVISION_DIGEST,'Signing inventory changed.');
  const inventory = JSON.parse(data);
  const {cert} = inventory;
  const profiles = profileEnvironment(inventory,buildTarget,widgets);
  requireOK(matches(cert,id,Date.now()),'Certificate expired or no longer matches the private key.');
  const {p12,password} = packageIdentity(id,cert,env.RUNNER_TEMP);
  const child = Object.fromEntries(['HOME','PATH','LANG','DEVELOPER_DIR','RUNNER_TEMP','GITHUB_OUTPUT','GITHUB_STEP_SUMMARY',
    'GITHUB_SHA','GITHUB_RUN_ID','GITHUB_RUN_ATTEMPT','VERSION','BUILD_NUMBER','UPLOAD_REQUESTED','MOVO_DISTRIBUTION','APPLE_TEAM_ID']
    .map(k=>[k,env[k]]));
  const signed = spawnSync('python3',['scripts/apple-release/release.py','sign'],{stdio:'inherit',env:{
    ...child, APPLE_DISTRIBUTION_CERTIFICATE_BASE64:p12.toString('base64'),APPLE_DISTRIBUTION_CERTIFICATE_PASSWORD:password,
    MOVO_BUILD_TARGET:buildTarget,MOVO_INCLUDE_WIDGETS:String(widgets),...profiles
  }});
  requireOK(signed.status===0,'Archive, signing or verification failed.');
}
function packageIdentity(id,cert,root) {
  const temp = fs.mkdtempSync(path.join(root,'movo-cert-'));
  try {
    const publicFile = path.join(temp,'certificate.pem');
    fs.writeFileSync(publicFile,new crypto.X509Certificate(Buffer.from(cert.attributes.certificateContent,'base64')).toString());
    return withKey(id,(file,password)=>({password,p12:openssl([
      'pkcs12','-export','-in',publicFile,'-inkey',file,'-passin','env:PASS','-passout','env:PASS',
      '-keypbe','PBE-SHA1-3DES','-certpbe','PBE-SHA1-3DES','-macalg','sha1'],
      password)}));
  } finally { fs.rmSync(temp,{force:true,recursive:true}); }
}
if (require.main===module) run(process.env,process.argv[2]).catch(e=>{
  // Never include Apple's raw response, credential values or OpenSSL output.
  const reason = e instanceof Blocked ? e.message : 'Apple signing unavailable. Check key format, team, Apple permissions and portal state.';
  console.error(reason);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    '**Apple signing stopped** — '+reason+'\n\n');
  process.exitCode=1;
});
module.exports={identity,matches,certificate,targets,sharing,provisioning,compatible,packageIdentity,signingOpenSSL,profileEnvironment};
