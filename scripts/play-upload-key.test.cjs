'use strict';

// Execute the actual protected workflow's shell fragments on a disposable
// fixture. Do not inherit any signing, GitHub or cloud environment variables.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const {createHash,randomBytes} = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {load,JSON_SCHEMA} = require('js-yaml');

const file = path.resolve(__dirname,'../.github/workflows/google-play-release.yml');
const steps = load(fs.readFileSync(file,'utf8'),{schema:JSON_SCHEMA}).jobs['signed-play-bundle'].steps;
const prepare = steps.find(step=>step.id==='upload_key');
const cleanup = steps.find(step=>step.name==='Delete temporary signing file');

test('derive the certificate only from the existing alias, fail safely and clean up',t=>{
  const cwd = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'movo-keystore-')));
  t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}));
  const env = {PATH:process.env.PATH, HOME:cwd, RUNNER_TEMP:cwd, GITHUB_OUTPUT:path.join(cwd,'output'),
    ANDROID_KEYSTORE_PASSWORD:randomBytes(24).toString('hex'),ANDROID_KEY_ALIAS:'movo-ephemeral-fixture'};
  env.ANDROID_KEY_PASSWORD=env.ANDROID_KEYSTORE_PASSWORD;
  const keytool = args => {
    const result=spawnSync('keytool',[...args,'-keystore','fixture.jks','-alias',env.ANDROID_KEY_ALIAS,
      '-storepass:env','ANDROID_KEYSTORE_PASSWORD'],{cwd,env});
    assert.equal(result.status,0,'disposable keytool fixture failed');
    return result.stdout;
  };
  keytool(['-genkeypair','-noprompt','-storetype','JKS','-keypass:env','ANDROID_KEY_PASSWORD',
    '-keyalg','RSA','-keysize','2048','-validity','1','-dname','CN=Disposable CI']);
  const expected = createHash('sha256').update(keytool(['-exportcert'])).digest('hex');
  env.PLAY_KEYSTORE_BASE64=fs.readFileSync(path.join(cwd,'fixture.jks'),'base64');
  const materialize = changes => {
    fs.writeFileSync(env.GITHUB_OUTPUT,'');
    const result=spawnSync('bash',['-c',prepare.run],{cwd,env:{...env,...changes},encoding:'utf8'});
    const output=fs.readFileSync(env.GITHUB_OUTPUT,'utf8');
    for (const value of [env.PLAY_KEYSTORE_BASE64,env.ANDROID_KEY_ALIAS,env.ANDROID_KEYSTORE_PASSWORD]) {
      assert.ok(!(output+result.stdout+result.stderr).includes(value),'sensitive fixture output');
    }
    return {status:result.status,output};
  };
  const files=()=>fs.readdirSync(cwd).filter(name=>!['fixture.jks','output'].includes(name));
  for (const change of [{ANDROID_KEY_PASSWORD:''},{ANDROID_KEY_ALIAS:'missing-alias'},
    {ANDROID_KEYSTORE_PASSWORD:'incorrect'},{PLAY_KEYSTORE_BASE64:'truncated!'}]) {
    const {status,output}=materialize(change);
    assert.notEqual(status,0);
    assert.equal(output,'');
    assert.deepEqual(files(),[]);
  }
  const {status,output}=materialize({});
  assert.equal(status,0);
  assert.equal(files().length,1);
  const store=path.join(cwd,files()[0]);
  assert.equal(fs.statSync(store).mode & 0o777,0o600);
  assert.equal(output,'sha256='+expected+'\nkeystore='+store+'\n');
  const download=steps.find(step=>step.name==='Download verified bundle');
  assert.equal(download.if,"steps.bundle.outcome == 'success'");
  assert.equal(download.env.UPLOAD_CERT_SHA256,'${{ steps.upload_key.outputs.sha256 }}');
  const summary=spawnSync('bash',['-c',download.run],{cwd,env:{PATH:env.PATH,GITHUB_STEP_SUMMARY:env.GITHUB_OUTPUT,
    DOWNLOAD:'https://example.invalid/download',MOVO_ANDROID_VERSION_CODE:'100',UPLOAD_CERT_SHA256:expected}});
  assert.equal(summary.status,0);
  const message=fs.readFileSync(env.GITHUB_OUTPUT,'utf8').slice(output.length);
  assert.ok(message.includes(expected) && message.includes('Version code 100'));
  assert.ok(!message.includes(store));
  assert.match(message,/Before upload.*Play Console/);
  assert.equal(cleanup.if,'always()');
  const remove = target=>spawnSync('bash',['-c',cleanup.run],{cwd,
    env:{PATH:env.PATH,RUNNER_TEMP:cwd,ANDROID_KEYSTORE_PATH:target}}).status;
  assert.notEqual(remove(path.join(cwd,'fixture.jks')),0);
  assert.ok(fs.existsSync(path.join(cwd,'fixture.jks')));
  assert.equal(remove(store),0);
  assert.deepEqual(files(),[]);
  assert.equal(remove(''),0);
});
