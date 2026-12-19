'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load, JSON_SCHEMA } = require('js-yaml');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { normalizePin, playSettings, inspect, main } = require('./production-readiness.cjs');
const { verifyLiveSupport } = require('./movo-release-evidence.cjs');
const workflow = name => load(fs.readFileSync(path.join(__dirname, '../.github/workflows/' + name + '.yml'), 'utf8'),
  { schema: JSON_SCHEMA });
const pin = { PIN_RESULT: 'match' };

test('public upload fingerprint accepts exact SHA-256 with or without separators and rejects injected outputs', async t => {
  const digest = 'ab'.repeat(32);
  assert.equal(normalizePin(digest.match(/../g).join(':')), digest.toUpperCase());
  assert.equal(normalizePin(digest), digest.toUpperCase());
  for (const bad of [undefined, 100, 'ab'.repeat(20), digest + '0', '::' + digest, digest + '\npin=bad', 'zz'.repeat(32)]) {
    assert.equal(normalizePin(bad), null);
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'movo-pin-'));
  t.after(() => fs.rmSync(tmp, {recursive:true, force:true}));
  const env = { UPLOAD_CERT_SHA256:digest.match(/../g).join(':'), GITHUB_EVENT_PATH: path.join(tmp,'event'), GITHUB_OUTPUT: path.join(tmp,'output') };
  for (const value of [digest + '\nother=unsafe', digest, 'cd'.repeat(32), '', undefined]) {
    fs.writeFileSync(env.GITHUB_EVENT_PATH, JSON.stringify({inputs:{play_upload_sha256:value}}));
    await main('pin', env);
  }
  await main('pin',{...env, UPLOAD_CERT_SHA256:'invalid'});
  assert.equal(fs.readFileSync(env.GITHUB_OUTPUT,'utf8'),
    'result=invalid\nresult=match\nresult=mismatch\nresult=uncompared\nresult=uncompared\nresult=bad-config\n');
  const {spawnSync} = require('node:child_process');
  const check = (value) => spawnSync(process.execPath,[path.join(__dirname,'play-upload-pin.cjs')],{
    env:{GITHUB_OUTPUT:path.join(tmp,'normalized'),UPLOAD_CERT_SHA256:value},encoding:'utf8'
  });
  for (const value of ['',digest+'\nsha256=other','ab:cd', 'f'.repeat(63),'ab:'.repeat(32)]) {
    const result=check(value);
    assert.equal(result.status,1);
    assert.doesNotMatch(result.stderr,/sha256=other/);
    assert.equal(fs.existsSync(path.join(tmp,'normalized')),false);
  }
  for (const value of [digest,env.UPLOAD_CERT_SHA256]) {
    const result=check(value);
    assert.equal(result.status,0,result.stderr);
    assert.equal(result.stdout,'');
  }
  assert.equal(fs.readFileSync(path.join(tmp,'normalized'),'utf8'), ('sha256='+digest.toUpperCase()+'\n').repeat(2));
});

test('missing or mismatched pin, invalid history or partial provider configuration block readiness', () => {
  const configured = { ...pin, MOVO_PLAY_VERSION_FLOOR:'35', MOVO_PLAY_VERSION_VERIFIED_AT:'99000' };
  const errors = extra => playSettings({...configured,...extra}, 100000).join(' ');
  assert.equal(errors({}), '');
  assert.match(playSettings(pin).join(' '), /Play history/);
  assert.match(playSettings({...pin, MOVO_REVIEWED_PLAY_FLOOR:'35', MOVO_REVIEWED_PLAY_AT:'99000'}, 100000).join(' '), /Play history/);
  assert.match(errors({PIN_RESULT:'invalid'}), /public Upload/);
  assert.match(errors({PIN_RESULT:'mismatch'}), /PLAY_UPLOAD_CERT_SHA256/);
  assert.match(errors({PIN_RESULT:'bad-config'}), /PLAY_UPLOAD_CERT_SHA256/);
  assert.equal(errors({PIN_RESULT:'uncompared'}), '');
  for (const invalid of ['0','1','100001','unexpected-secret']) {
    assert.match(errors({MOVO_PLAY_VERSION_VERIFIED_AT:invalid}), /UTC seconds/);
    assert.doesNotMatch(errors({MOVO_PLAY_VERSION_VERIFIED_AT:invalid}), /unexpected-secret/);
  }
  assert.match(errors({HAS_PLAY_VERIFIER:'true'}), /VERIFY_MODE/);
  assert.match(errors({MOVO_PLAY_VERIFY_MODE:'edit'}), /EDIT_ID/);
  assert.equal(errors({MOVO_PLAY_VERIFY_MODE:'edit',HAS_EDIT_ID:'true',HAS_PLAY_VERIFIER:'true'}), '');
});

test('both reports retain independent checks and only report fixed setting labels', () => {
  const unsafe = {CI_RESULT:'failure', PLAY_UPLOAD_KEY_PASSWORD:'sentinel', APPLE_API_PRIVATE_KEY:'sentinel'};
  const apple = inspect('apple',unsafe);
  const play = inspect('google',unsafe);
  assert.match(apple.issues.join(' '), /APPLE_API_PRIVATE_KEY/);
  assert.match(apple.issues.join(' '), /MOVO_DISTRIBUTION_KEY/);
  assert.doesNotMatch(apple.issues.join(' '), /PROVISIONING_PROFILE|signedDeviceAndLiveBackend/);
  assert.match(play.issues.join(' '), /PLAY_UPLOAD_KEY_PASSWORD/);
  for (const { issues, notes } of [apple, play]) {
    assert.match(issues.join(' '), /protected main/);
    assert.doesNotMatch([...issues,...notes].join(' '), /sentinel/);
  }
  assert.throws(() => inspect('unknown', {}));
});

test('pending custom records do not block a configured download or imply store approval', () => {
  for (const store of ['apple','google']) {
    const env = {CI_RESULT:'success', PIN_RESULT:'uncompared', MOVO_PLAY_VERSION_FLOOR:'31',
      MOVO_PLAY_VERSION_VERIFIED_AT:String(Math.floor(Date.now()/1000)-5)};
    const {missingSettings} = require('./store-settings.cjs');
    env.HAS_MOVO_DISTRIBUTION_KEY = 'true';
    for (const name of missingSettings(store,env,{automatic:true})) env['HAS_'+name] = 'true';
    const {issues,notes} = inspect(store,env);
    assert.deepEqual(issues,[]);
    assert.match(notes.join(' '),/before upload/i);
    assert.doesNotMatch(notes.join(' '),/matches the supplied|approved|reviewer key/i);
  }
});

test('readiness is manual, read-only, isolated by environment and cannot dispatch a release', () => {
  const config = workflow('production-readiness');
  assert.equal(config.name, 'Check Production Readiness');
  assert.deepEqual(Object.keys(config.on), ['workflow_dispatch']);
  assert.deepEqual(config.on.workflow_dispatch.inputs.store.options, ['both','apple','google']);
  assert.deepEqual(config.permissions, {contents:'read',actions:'read','pull-requests':'read'});
  assert.deepEqual(Object.keys(config.jobs), ['public','apple','google']);
  assert.equal(config.jobs.public.environment, undefined);
  assert.doesNotMatch(JSON.stringify(config.jobs.public), /secrets\./);
  for (const [store, environment] of [['apple','apple-app-store-release'],['google','google-play-release']]) {
    const job = config.jobs[store];
    assert.equal(job.environment, environment);
    assert.match(job.if, /github.repository == 'nasrinaiv0\/movo' && github.ref == 'refs\/heads\/main'/);
    assert.equal(job.steps[0].with.ref, '${{ github.sha }}');
    assert.equal(job.steps[0].with['persist-credentials'], false);
    const ci = job.steps.find(step => step.id === 'ci');
    assert.equal(ci.run, 'node scripts/check-movo-release-ci.cjs "$GITHUB_SHA" ' + environment);
    const report = job.steps.at(-1);
    assert.equal(report.run, 'node scripts/production-readiness.cjs ' + store);
    assert.equal(report.env.CI_RESULT, '${{ steps.ci.outcome }}');
    for (const key of ['MOVO_OWNER_REVIEW_PUBLIC_KEY','MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY']) {
      assert.equal(report.env[key], undefined);
    }
    for (const step of job.steps) {
      if (step.uses) assert.match(step.uses, /^actions\/(checkout|setup-node)@[a-f0-9]{40}$/);
      if (step.run) assert.match(step.run, /^node scripts\/(production-readiness|check-movo-release-ci)\.cjs [a-z"$A-Z_ -]+$/);
      for (const [name, value] of Object.entries(step.env || {})) {
        if (value.includes('secrets.')) {
          assert.match(name, /^HAS_/);
          assert.match(value, /^\$\{\{ secrets\.[A-Z0-9_]+ != '' \}\}$/);
        }
      }
    }
  }
  assert.equal(config.on.workflow_dispatch.inputs.play_upload_sha256.required,false);
  assert.equal(config.jobs.google.steps.find(s=>s.id==='pin').env.UPLOAD_CERT_SHA256, '${{ vars.PLAY_UPLOAD_CERT_SHA256 }}');
  assert.equal(config.jobs.google.steps.at(-1).env.PIN_RESULT, '${{ steps.pin.outputs.result }}');
  assert.equal(workflow('ios-build').name,'Build iOS Simulator');
  assert.equal(workflow('apple-app-store-release').name,'Build Apple Production IPA');
});

test('live support probe accepts only the public HTTPS help document with its mail link', async t => {
  let response;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.href,'https://movo.nasrinai.com/support.html');
    assert.equal(options.redirect,'error');
    assert.equal(options.headers, undefined);
    return response;
  });
  for (const status of [200,404]) {
    response = new Response('<title>MOVO</title>',{status,headers:{'content-type':'text/html'}});
    await assert.rejects(verifyLiveSupport());
  }
  response = new Response(fs.readFileSync(path.join(__dirname,'../public/support.html')), {headers:{'content-type':'text/html'}});
  await verifyLiveSupport();
});
