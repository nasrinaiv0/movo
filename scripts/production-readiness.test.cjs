'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load, JSON_SCHEMA } = require('js-yaml');
const fs = require('node:fs');
const path = require('node:path');
const { inspect } = require('./production-readiness.cjs');
const { verifyLiveSupport } = require('./movo-release-evidence.cjs');
const workflow = name => load(fs.readFileSync(path.join(__dirname, '../.github/workflows/' + name + '.yml'), 'utf8'),
  { schema: JSON_SCHEMA });

test('the Play builder only needs the November signing and public client settings', () => {
  const { missingSettings } = require('./store-settings.cjs');
  const names = ['PLAY_UPLOAD_KEYSTORE_BASE64','PLAY_UPLOAD_KEY_ALIAS','PLAY_UPLOAD_STORE_PASSWORD',
    'PLAY_UPLOAD_KEY_PASSWORD','REACT_APP_SUPABASE_URL','REACT_APP_SUPABASE_ANON_KEY'];
  assert.deepEqual(missingSettings('google',{}),names);
  const env = {CI_RESULT:'success', ...Object.fromEntries(names.map(key=>['HAS_'+key,'true']))};
  const result = inspect('google',env);
  assert.deepEqual(result.issues,[]);
  assert.match(result.notes.join(' '),/Play Console/);
  for (const key of names) {
    const info = inspect('google',{...env,['HAS_'+key]:'false'});
    assert.deepEqual(info.issues,['Missing settings — '+key]);
  }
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
    const env = {CI_RESULT:'success'};
    const {missingSettings} = require('./store-settings.cjs');
    env.HAS_MOVO_DISTRIBUTION_KEY = 'true';
    for (const name of missingSettings(store,env,{automatic:true})) env['HAS_'+name] = 'true';
    const {issues,notes} = inspect(store,env);
    assert.deepEqual(issues,[]);
    assert.match(notes.join(' '),/before upload/i);
    if (store === 'apple') assert.doesNotMatch(notes.join(' '),/Store compliance records|Rights and licensing/);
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
  assert.deepEqual(Object.keys(config.on.workflow_dispatch.inputs), ['store']);
  assert.doesNotMatch(JSON.stringify(config), /PLAY_UPLOAD_CERT_SHA256|MOVO_PLAY_VERSION_|MOVO_PLAY_VERIFIER|MOVO_PLAY_EDIT_ID|play_upload_sha256/);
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
