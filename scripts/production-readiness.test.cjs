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
const pin = { PIN_MATCH: 'true', PIN_RESULT: 'valid' };

test('public upload fingerprint accepts exact SHA-256 with or without separators and rejects injected outputs', async t => {
  const digest = 'ab'.repeat(32);
  assert.equal(normalizePin(digest.match(/../g).join(':')), digest.toUpperCase());
  assert.equal(normalizePin(digest), digest.toUpperCase());
  for (const bad of [undefined, 100, 'ab'.repeat(20), digest + '0', '::' + digest, digest + '\npin=bad', 'zz'.repeat(32)]) {
    assert.equal(normalizePin(bad), null);
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'movo-pin-'));
  t.after(() => fs.rmSync(tmp, {recursive:true, force:true}));
  const env = { GITHUB_EVENT_PATH: path.join(tmp,'event'), GITHUB_OUTPUT: path.join(tmp,'output') };
  for (const value of [digest + '\nother=unsafe', digest]) {
    fs.writeFileSync(env.GITHUB_EVENT_PATH, JSON.stringify({inputs:{play_upload_sha256:value}}));
    await main('pin', env);
  }
  assert.equal(fs.readFileSync(env.GITHUB_OUTPUT,'utf8'), 'result=invalid\nresult=valid\npin=' + digest.toUpperCase() + '\n');
});

test('missing or mismatched pin, invalid history or partial provider configuration block readiness', () => {
  const configured = { ...pin, MOVO_PLAY_VERSION_FLOOR:'35', MOVO_PLAY_VERSION_VERIFIED_AT:'99000' };
  const errors = (extra, signed = true) => playSettings({...configured,...extra}, signed, 100000).join(' ');
  assert.equal(errors({}, false), '');
  assert.deepEqual(playSettings(pin,true), []);
  assert.match(playSettings(pin,false).join(' '), /Play history/);
  assert.match(errors({PIN_RESULT:'invalid'}), /public Upload/);
  assert.match(errors({PIN_MATCH:'false'}), /PLAY_UPLOAD_CERT_SHA256/);
  for (const invalid of ['0','1','100001','unexpected-secret']) {
    assert.match(errors({MOVO_PLAY_VERSION_VERIFIED_AT:invalid}), /UTC seconds/);
    assert.doesNotMatch(errors({MOVO_PLAY_VERSION_VERIFIED_AT:invalid}), /unexpected-secret/);
  }
  assert.match(errors({HAS_PLAY_VERIFIER:'true'}), /VERIFY_MODE/);
  assert.match(errors({MOVO_PLAY_VERIFY_MODE:'edit'}), /EDIT_ID/);
  assert.equal(errors({MOVO_PLAY_VERIFY_MODE:'edit',HAS_EDIT_ID:'true',HAS_PLAY_VERIFIER:'true'}), '');
});

test('both reports retain independent checks and only report fixed setting labels', () => {
  const unsafe = {CI_RESULT:'failure', PLAY_UPLOAD_KEY_PASSWORD:'sentinel', MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY:'sentinel'};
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
    assert.equal(report.env.MOVO_OWNER_REVIEW_PUBLIC_KEY,'${{ secrets.MOVO_OWNER_REVIEW_PUBLIC_KEY }}');
    assert.equal(report.env.MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY,'${{ secrets.MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY }}');
    for (const step of job.steps) {
      if (step.uses) assert.match(step.uses, /^actions\/(checkout|setup-node)@[a-f0-9]{40}$/);
      if (step.run) assert.match(step.run, /^node scripts\/(production-readiness|check-movo-release-ci)\.cjs [a-z"$A-Z_ -]+$/);
      for (const [name, value] of Object.entries(step.env || {})) {
        if (value.includes('secrets.') && !['MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY','MOVO_OWNER_REVIEW_PUBLIC_KEY'].includes(name)) {
          assert.match(value, /^\$\{\{ secrets\.[A-Z0-9_]+ != '' \}\}$/);
        }
      }
    }
  }
  assert.match(config.jobs.google.steps.at(-1).env.PIN_MATCH, /vars.PLAY_UPLOAD_CERT_SHA256 == steps.pin.outputs.pin/);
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
