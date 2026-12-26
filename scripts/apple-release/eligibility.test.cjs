'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const { load, JSON_SCHEMA } = require('js-yaml');
const { inspect, verifyUpload, latest } = require('./eligibility.cjs');
const { production } = require('./targets.cjs');

const env = { MOVO_DISTRIBUTION:production, APP_ID:'6848014802', VERSION:'1.0', BUILD_NUMBER:'1.0.34' };
const build = { id:'example-34', attributes:{ version:env.BUILD_NUMBER, processingState:'VALID',
  buildAudienceType:'APP_STORE_ELIGIBLE', expired:false, usesNonExemptEncryption:true } };
const version = { attributes:{ versionString:'1.0', platform:'IOS', appVersionState:'PREPARE_FOR_SUBMISSION' } };
const beta = { attributes:{ internalBuildState:'READY_FOR_BETA_TESTING' } };
function listFor({ builds=[build], versions=[version], details=[beta] } = {}) {
  return async (_, path, params) => {
    if (path === '/v1/builds') {
      assert.equal(params['filter[app]'],env.APP_ID);
      assert.equal(params['filter[preReleaseVersion.platform]'],'IOS');
      assert.equal(params['filter[preReleaseVersion.version]'],'1.0');
      assert.equal(params['filter[version]'],env.BUILD_NUMBER);
      assert.match(params['fields[builds]'],/buildAudienceType/);
      return typeof builds === 'function' ? builds() : builds;
    }
    if (path === '/v1/apps/6848014802/appStoreVersions') {
      assert.equal(params['filter[platform]'],'IOS');
      assert.equal(params['filter[versionString]'],'1.0');
      return versions;
    }
    assert.equal(path,'/v1/buildBetaDetails');
    assert.equal(params['filter[build]'], build.id);
    return details;
  };
}
const verify = opts => verifyUpload({}, env, {list:listFor(opts), attempts:1});
const changed = attributes => [{...build, attributes:{...build.attributes, ...attributes}}];

test('production waits for the exact processed build and checks the editable iOS version', async () => {
  const sequence = [[],changed({processingState:'PROCESSING',buildAudienceType:undefined}),[build]];
  let waits = 0;
  const result = await verifyUpload({},env,{list:listFor({builds:()=>sequence.shift()}),attempts:3,
    wait:async()=>{ waits++; }});
  assert.equal(waits,2);
  assert.equal(result.eligible,true);
  assert.match(result.summary,/1\.0\.34.*VALID.*APP_STORE_ELIGIBLE/);
  assert.match(result.summary,/PREPARE_FOR_SUBMISSION/);
  assert.equal((await verify({builds:changed({usesNonExemptEncryption:false})})).eligible,true);
});

test('transport success is insufficient for an internal, ambiguous, invalid or unconfirmed build', async () => {
  for (const attrs of [{version:'1.0.33'},{buildAudienceType:'INTERNAL_ONLY'},{buildAudienceType:null},
    {expired:true},{expired:undefined},{processingState:'INVALID'},{processingState:'FAILED'},
    {processingState:'PROCESSING'},{processingState:'untrusted\nvalue'},{usesNonExemptEncryption:null}]) {
    await assert.rejects(verify({builds:changed(attrs)}), error => !error.message.includes('untrusted'));
  }
  for (const bad of [[],[build,build]]) await assert.rejects(verify({builds:bad}));
  for (const versions of [[],[version,version],...[{platform:'TV_OS'}, {versionString:'2.0'}, {appVersionState:'IN_REVIEW'}]
    .map(attrs=>[{attributes:{...version.attributes,...attrs}}])]) await assert.rejects(verify({versions}));
  for (const internalBuildState of ['MISSING_EXPORT_COMPLIANCE','IN_EXPORT_COMPLIANCE_REVIEW','PROCESSING_EXCEPTION',undefined]) {
    await assert.rejects(verify({details:[{attributes:{internalBuildState}}]}));
  }
  for (const details of [[],[beta,beta]]) await assert.rejects(verify({details}));
  for (const bad of [{VERSION:'1.1'},{APP_ID:'42'},{MOVO_DISTRIBUTION:'TestFlight Internal Build'},{BUILD_NUMBER:''}]) {
    await assert.rejects(verifyUpload({}, {...env,...bad}, {list:listFor(), attempts:1}));
  }
});

test('a read-only diagnostic can identify the Internal indicator without certifying eligibility',async()=>{
  const status = await inspect({},env.BUILD_NUMBER,listFor({builds:changed({buildAudienceType:'INTERNAL_ONLY'})}));
  assert.equal(status.eligible,false);
  assert.match(status.summary,/INTERNAL_ONLY/);
  assert.doesNotMatch(status.summary,/APP_STORE_ELIGIBLE/);
});

test('the latest check never silently falls back to an earlier processed build',async()=>{
  const list = async (_,path,params) => {
    if (path === '/v1/apps') return [{id:env.APP_ID,attributes:{bundleId:'com.nasrinai.movo'}}];
    if (path === '/v1/apps/6848014802/buildUploads') return [{attributes:{cfBundleVersion:'2'}}];
    assert.equal(path,'/v1/builds');
    if (!params['filter[version]']) return [build];
    assert.equal(params['filter[version]'],'2');
    return [];
  };
  const result = await latest({},list);
  assert(result.pending);
  assert.equal(result.eligible,false);
  assert.match(result.summary,/build 2 /);
});

test('latest-build diagnostics never sign, download or upload and require reviewed main and the owner',()=>{
  const workflow = load(fs.readFileSync('.github/workflows/apple-app-store-release.yml','utf8'),{schema:JSON_SCHEMA});
  const job = workflow.jobs.inspect;
  assert.equal(job.environment,'apple-app-store-release');
  assert.match(job.if,/refs\/heads\/main/);
  assert.match(job.steps.at(-2).run,/GITHUB_ACTOR_ID[\s\S]*preflight.cjs --recheck/);
  assert.equal(job.steps.at(-1).run,'node scripts/apple-release/eligibility.cjs latest');
  assert.deepEqual(job.steps.filter(s=>s.env?.APPLE_API_PRIVATE_KEY),[job.steps.at(-1)]);
  assert.doesNotMatch(JSON.stringify(job),/altool|upload-artifact|download-artifact|provision.cjs|DISTRIBUTION_KEY|release\.py sign/);
});
