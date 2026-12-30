'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { load, JSON_SCHEMA } = require('js-yaml');
const xcode = require('xcode');
const { configure } = require('./project.cjs');
const { blockers, provenance, deliveryRights } = require('./preflight.cjs');
const { requested, numeric, credentials, history, rows, main, deliver } = require('./connect.cjs');

const workflow = load(fs.readFileSync('.github/workflows/apple-app-store-release.yml', 'utf8'), { schema: JSON_SCHEMA });
const release = workflow.jobs.release;
const steps = release.steps;
const bundleId = 'com.nasrinai.movo';
const downloadOnly = 'Download IPA only';
const internalBuild = 'TestFlight Internal Build';
const production = 'App Store Production Build';
const inspect = 'Check latest Apple build';
const fixture = {
  APPLE_API_KEY_ID: 'SYNTHETIC1', APPLE_API_ISSUER_ID: '00000000-1234-1234-1234-000000000000',
  APPLE_API_PRIVATE_KEY: crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
    .privateKey.export({ type: 'pkcs8', format: 'pem' }),
};

function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apple-release-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('the release step outputs the owner selection and does not auto-upload when enabled', t => {
  const dir = temp(t);
  for (const [selection,actor,expected] of [
    [downloadOnly,'10','false'],[internalBuild,'9','true'],[internalBuild,'10',null],
    [production,'9','true'],[production,'10',null],['unknown','9',null]]) {
    const output = path.join(dir,selection+actor);
    const env = {...process.env,GITHUB_ENV:path.join(dir,'env'),GITHUB_OUTPUT:output,
      GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:'77',GITHUB_ACTOR_ID:actor,OWNER_ID:'9',
      GITHUB_REPOSITORY:'nasrinaiv0/movo',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',
      MOVO_BUILD_TARGET:'iPhone + iPad + Duo + Apple Watch',MOVO_REUSE_ONLY:'false',ENABLED:'true',MOVO_DISTRIBUTION:selection};
    const result = spawnSync('bash',['-e'],{input:steps.find(s=>s.id==='identity').run,env,encoding:'utf8'});
    if (expected === null) {
      assert.notEqual(result.status,0);
      assert.match(result.stderr,/MOVO_TESTFLIGHT_OWNER_ID|distribution/);
      assert(!fs.existsSync(output));
    } else {
      assert.equal(result.status,0,result.stderr);
      assert(fs.readFileSync(output,'utf8').split('\n').includes('requested='+expected));
    }
  }
});

test('a read-only request check must succeed before the protected Mac can run', () => {
  const request = workflow.jobs.request;
  assert.equal(release.needs, 'request');
  assert.equal(request.if, release.if);
  assert.doesNotMatch(release.if, /always\(|cancelled\(|failure\(/);
  assert.equal(request['runs-on'], 'ubuntu-latest');
  assert.deepEqual(request.permissions, { contents:'read', actions:'read', 'pull-requests':'read' });
  assert.equal(request.environment, undefined);
  assert.doesNotMatch(JSON.stringify(request), /secrets\.|vars\.|continue-on-error|provision\.cjs|connect\.cjs|upload-artifact/);
  const [checkout, node, check, wait] = request.steps;
  assert.equal(request.steps.length, 4);
  assert.equal(checkout.uses, steps[0].uses);
  assert.equal(checkout.with.ref, '${{ github.sha }}');
  assert.equal(checkout.with['persist-credentials'], false);
  assert.equal(node.uses, steps[1].uses);
  assert.deepEqual(node.with, steps[1].with);
  assert.equal(check.if, undefined);
  assert.deepEqual(check.env, { MOVO_DISTRIBUTION: '${{ inputs.distribution }}' });
  assert.equal(check.run, 'node scripts/apple-release/preflight.cjs --check-request');
  assert.equal(wait.run, 'node scripts/check-movo-release-ci.cjs "$GITHUB_SHA" apple-app-store-release --wait');
  assert.deepEqual(wait.env, { MOVO_GITHUB_RELEASE_TOKEN: '${{ github.token }}' });
  assert.equal(wait.if, undefined);
  assert.doesNotMatch(JSON.stringify([release, workflow.jobs.delivery]), /--wait/);
  assert.equal(steps.find(s=>s.id==='gate').run, 'node scripts/apple-release/preflight.cjs');
  assert.equal(workflow.jobs.delivery.needs, 'release');
});

test('manual, opt-in, serialized and scoped to protected main, with pinned actions', () => {
  assert.deepEqual(Object.keys(workflow.on), ['workflow_dispatch']);
  const inputs = workflow.on.workflow_dispatch.inputs;
  assert.deepEqual(Object.keys(inputs), ['build_target', 'include_widgets', 'distribution', 'reuse_only']);
  assert.equal(inputs.build_target.description, 'Build target');
  assert.equal(inputs.build_target.type, 'choice');
  assert.equal(inputs.build_target.default, 'iPhone + iPad + Duo + Apple Watch');
  assert.deepEqual(inputs.build_target.options, ['iPhone + iPad + Duo + Apple Watch', 'iPhone + iPad + Duo',
    'iPhone + iPad + Duo + Apple Watch (test only)', 'iPhone (test only)', 'iPad (test only)', 'Duo (test only)', 'Apple Watch (test only)']);
  assert.equal(inputs.build_target.required, false);
  assert.equal(inputs.reuse_only.type, 'boolean');
  assert.equal(inputs.reuse_only.required, false);
  assert.equal(inputs.reuse_only.default, false);
  const option = inputs.distribution;
  assert.equal(option.type,'choice');
  assert.equal(option.default,downloadOnly);
  assert.match(option.description,/App Store Production Build.*TestFlight/);
  assert.doesNotMatch(option.description,/requires reviewed records/);
  assert.deepEqual(option.options,[downloadOnly,internalBuild,production,inspect]);
  for (const job of [release, workflow.jobs.delivery]) {
    assert.equal(job.env.MOVO_DISTRIBUTION, '${{ inputs.distribution }}');
  }
  for (const step of [steps.find(s=>s.id==='identity'),workflow.jobs.delivery.steps.find(s=>s.id==='permission')]) {
    assert.equal(step.env.ENABLED, '${{ vars.MOVO_TESTFLIGHT_ENABLED }}');
    assert.equal(step.env.MOVO_REUSE_ONLY, '${{ inputs.reuse_only }}');
    assert.equal(step.env.OWNER_ID, '${{ vars.MOVO_TESTFLIGHT_OWNER_ID }}');
  }
  assert.match(workflow.jobs['watch-test'].if,/inputs\.distribution == 'Download IPA only'/);
  assert.match(workflow.jobs.delivery.steps.find(s=>s.id==='permission').run,/preflight\.cjs --recheck[\s\S]*authorize\.cjs/);
  assert.equal(release.env.MOVO_BUILD_TARGET, '${{ inputs.build_target }}');
  assert.match(release.if,/inputs\.build_target == 'iPhone \+ iPad \+ Duo \+ Apple Watch' \|\| inputs\.build_target == 'iPhone \+ iPad \+ Duo'/);
  assert.doesNotMatch(release.if,/test only/);
  const inventory = steps.find(s=>s.id==='inventory');
  assert.equal(inventory.env.MOVO_REUSE_ONLY, '${{ inputs.reuse_only }}');
  assert.equal(inventory.env.MOVO_ISSUE_FOR_SPKI, "${{ !inputs.reuse_only && vars.MOVO_ISSUE_FOR_SPKI || '' }}");
  assert.equal(release.env.BUILD_NUMBER,undefined);
  assert.equal(release.outputs.number,'${{ steps.allocate.outputs.number }}');
  assert.equal(steps.find(s=>s.id === 'allocate').env.APPLE_HIGHEST,'${{ steps.online.outputs.highest }}');
  assert.equal(steps.find(s=>s.id === 'artifact').with.name,'${{ steps.allocate.outputs.filename }}');
  for (const id of ['sign','validation']) {
    assert.equal(steps.find(s=>s.id===id).env.BUILD_NUMBER,'${{ steps.allocate.outputs.number }}');
  }
  assert.equal(workflow.jobs.delivery.env.BUILD_NUMBER,'${{ needs.release.outputs.number }}');
  assert.deepEqual(workflow.permissions, { contents: 'read', actions: 'read', 'pull-requests': 'read' });
  assert.equal(release.environment, 'apple-app-store-release');
  assert.match(release.if, /github\.ref == 'refs\/heads\/main'/);
  assert.match(release.if, /github\.repository == 'nasrinaiv0\/movo'/);
  assert.equal(workflow.concurrency['cancel-in-progress'], false);
  assert.equal(steps[0].with['persist-credentials'], false);
  assert.equal(steps[0].with.ref, '${{ github.sha }}');
  for (const step of steps) {
    if (step.uses) assert.match(step.uses, /^actions\/[a-z-]+@[a-f0-9]{40}$/);
    if (step.run) assert.equal(spawnSync('bash', ['-n'], { input: step.run }).status, 0, step.name);
    if (step.env?.APPLE_API_PRIVATE_KEY) assert(['online','inventory','sign','validation'].includes(step.id));
    if (step.env?.MOVO_DISTRIBUTION_KEY) assert(['inventory','sign'].includes(step.id));
    assert(!step['continue-on-error']);
  }
  assert.deepEqual(steps.filter(s=>s.id).map(s=>s.id), ['checkout','node','identity','gate','online','allocate','toolchain',
    'inventory','dependencies','tests','assets','review_before_signing','sign','validation','artifact','cleanup']);
  const delivery = workflow.jobs.delivery;
  assert.equal(delivery.environment,release.environment);
  assert.equal(delivery.steps.find(s=>s.id==='permission').env.OWNER_ID,'${{ vars.MOVO_TESTFLIGHT_OWNER_ID }}');
  assert.equal(delivery.needs,'release');
  assert.match(delivery.if,/requested == 'true'/);
  assert.match(delivery.if, /needs\.release\.outputs\.artifact != ''/);
  assert.match(delivery.if, /needs\.release\.outputs\.digest != ''/);
  assert.equal(steps.at(-1).env.DELIVERY, 'pending');
  assert.equal(delivery.env.VERIFIED_SHA256, '${{ needs.release.outputs.digest }}');
  const download = delivery.steps.find(s=>s.uses?.startsWith('actions/download-artifact@'));
  assert.equal(download.with['artifact-ids'], '${{ needs.release.outputs.artifact }}');
  assert.equal(download.with.path,'${{ runner.temp }}/movo-ipa');
  assert.equal(delivery.steps.filter(s=>s.uses?.startsWith('actions/download-artifact@')).length,1);
  assert.doesNotMatch(JSON.stringify(delivery), /xcodebuild|provision\.cjs|release\.py sign|npm (ci|run)|APPLE_DISTRIBUTION|MOVO_DISTRIBUTION_KEY|PROVISIONING_PROFILE/);
  assert.doesNotMatch(JSON.stringify(workflow), /apple submission|--submission|submitForReview/);
  assert.deepEqual(delivery.steps.filter(s=>s.id).map(s=>s.id),['permission','upload','eligibility']);
  for (const step of delivery.steps) {
    if (step.uses) assert.match(step.uses, /^actions\/[a-z-]+@[a-f0-9]{40}$/);
    if (step.run) assert.equal(spawnSync('bash',['-n'],{input:step.run}).status,0);
    if (step.env?.APPLE_API_PRIVATE_KEY) assert(['upload','eligibility'].includes(step.id));
    assert(!step['continue-on-error']);
  }
  assert.equal(steps.at(-1).if, 'always()');
  assert.match(steps.at(-2).run, /release.py cleanup/);
  assert.match(steps.at(-2).if, /always\(\)/);
  assert.match(steps.find(s => s.id === 'assets').run, /node scripts\/check-app-store-rights\.cjs\n\s*node scripts\/check-store-compliance\.cjs apple build/);
  assert.doesNotMatch(JSON.stringify(workflow),/--delivery-rights|check-app-store-rights\.cjs --upload|apple upload/);
  assert.doesNotMatch(JSON.stringify(steps),/REVIEW_PUBLIC_KEY/);
  const verify = delivery.steps.findIndex(s=>s.run?.includes('check-store-compliance.cjs apple testflight'));
  assert.ok(verify>delivery.steps.findIndex(s=>s.id==='permission') && verify<delivery.steps.findIndex(s=>s.id==='upload'));
  assert.match(delivery.steps[verify].run,/release\.py verify-delivery/);
  assert.match(delivery.steps[verify].run,/App Store Production Build[\s\S]*apple testflight-eligible/);
  const eligibility = delivery.steps.find(s=>s.id==='eligibility');
  assert.match(eligibility.if,/inputs.distribution == 'App Store Production Build' && steps.upload.outputs.accepted == 'true'/);
  assert.match(eligibility.run,/eligibility\.cjs/);
  assert.match(delivery.if,/!inputs\.reuse_only &&/);
  assert.match(delivery.if,/\(inputs\.build_target == 'iPhone \+ iPad \+ Duo \+ Apple Watch' \|\| inputs\.build_target == 'iPhone \+ iPad \+ Duo'\)/);
  assert.equal(delivery.env.MOVO_BUILD_TARGET, release.env.MOVO_BUILD_TARGET);
  assert.equal(delivery.steps[verify].env, undefined);
  assert.equal(delivery.steps[verify].if, undefined);
  assert.equal(delivery.steps[verify]['continue-on-error'], undefined);
  assert.equal(delivery.steps.at(-1).env.UPLOAD_OUTCOME, '${{ steps.upload.outcome }}');
  assert.match(delivery.steps.at(-1).run, /skipped[\s\S]*No upload was attempted/);
  assert.doesNotMatch(JSON.stringify(delivery),/REVIEW_PUBLIC_KEY|manifest\.sig|Ed25519/i);
  assert.deepEqual(steps.find(s => s.id === 'artifact').with.path.trim().split('\n').map(p => path.basename(p)),
    ['MOVO.ipa', 'MOVO.ipa.sha256', 'manifest.json']);
});

test('the real delivery step runs each matching policy before opening the IPA and stops on a hold', () => {
  const script = workflow.jobs.delivery.steps.find(step=>step.run?.includes('verify-delivery')).run;
  const invoke = (mode, fail='') => spawnSync('bash',['-e'],{
    input:'node() { echo "$*"; [[ "$*" != "$FAIL" ]]; }\npython3() { echo "$*"; }\n' + script,
    env:{MOVO_DISTRIBUTION:mode, FAIL:fail}, encoding:'utf8',
  });
  const store = 'scripts/check-store-compliance.cjs apple testflight-eligible';
  const payload = 'scripts/apple-release/release.py verify-delivery';
  for (const [mode,expected] of [[production,[store,payload]],
    [internalBuild,['scripts/check-store-compliance.cjs apple testflight',payload]]]) {
    const result = invoke(mode);
    assert.equal(result.status,0,result.stderr);
    assert.deepEqual(result.stdout.trim().split('\n'),expected);
    for (const policy of expected.slice(0,-1)) {
      const held = invoke(mode,policy);
      assert.notEqual(held.status,0);
      assert(!held.stdout.includes(payload));
    }
  }
  for (const mode of [downloadOnly,inspect,'','production']) assert.notEqual(invoke(mode).status,0);
});

test('both audiences on each signed target pass the same immutable IPA to validation and delivery', async t => {
  const app = { id:'6848014802', attributes:{ bundleId } };
  t.mock.method(globalThis, 'fetch', async url => Response.json({ data: url.pathname === '/v1/apps' ? [app] : [] }));
  for (const mode of [internalBuild, production]) for (const target of ['iPhone + iPad + Duo', 'iPhone + iPad + Duo + Apple Watch']) {
    const tmp = temp(t);
    const dir = path.join(tmp, 'movo-ipa');
    fs.mkdirSync(dir);
    const file = path.join(dir,'MOVO.ipa');
    fs.writeFileSync(file, 'synthetic ' + target);
    const digest = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    const env = { ...fixture, RUNNER_TEMP:tmp, GITHUB_OUTPUT:path.join(tmp,'output'),
      GITHUB_RUN_ID:'12', APPROVED_RUN:'12', GITHUB_RUN_ATTEMPT:'1', GITHUB_SHA:'a'.repeat(40),
      GITHUB_REPOSITORY:'nasrinaiv0/movo', GITHUB_EVENT_NAME:'workflow_dispatch', GITHUB_REF:'refs/heads/main',
      APP_ID:app.id, MOVO_BUILD_TARGET:target, VERIFIED_SHA256:digest, MOVO_DISTRIBUTION:mode,
      VERSION:'1.0', BUILD_NUMBER:'1.0.21', UPLOAD_REQUESTED:'true' };
    const bundles = require('./targets.cjs').ipaBundles(target);
    const manifest = { buildTarget:target, bundleId, watchBundleId:bundles[1], signing:{ verified:bundles },
      distribution:'app-store-connect', distributionMode:mode, testFlightInternalTestingOnly:mode === internalBuild, uploadRequested:true,
      sha256:digest, commit:env.GITHUB_SHA, run:'12', attempt:'1', version:'1.0', build:'1.0.21' };
    const write = value => fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(value));
    const checksum = path.join(dir,'MOVO.ipa.sha256');
    fs.writeFileSync(checksum,digest+'  MOVO.ipa\n');
    const modes = [];
    const xcrun = (cmd, args) => {
      assert.equal(cmd, 'xcrun');
      assert.equal(args[0], 'altool');
      assert.equal(args[args.indexOf('--file') + 1], file);
      assert.equal(fs.readFileSync(file,'utf8'), 'synthetic ' + target);
      modes.push(args[1]);
      return { status:0, stdout:args[1] === '--validate-app' ? '{"success-message":"Validated"}' : 'UPLOAD SUCCEEDED' };
    };
    for (const mutation of [{testFlightInternalTestingOnly:mode !== internalBuild},{testFlightInternalTestingOnly:undefined},
      {distributionMode:undefined},{distributionMode:mode === internalBuild ? production : internalBuild},{distributionMode:downloadOnly},
      {testFlightInternalTestingOnly:'true'},{uploadRequested:false},{distribution:'development'},
      {run:'11'}, {attempt:'2'}, {build:'1.0.20'}, {version:'2.0'}, {sha256:'0'.repeat(64)},
      {commit:'b'.repeat(40)}, {buildTarget:'Apple Watch (test only)'}]) {
      write({...manifest,...mutation});
      await assert.rejects(main(env, 'upload', xcrun), /scope|integrity|target/i);
    }
    write(manifest);
    for (const mutation of [{GITHUB_RUN_ATTEMPT:'2'},{APPROVED_RUN:''},{UPLOAD_REQUESTED:'false'},
      {MOVO_BUILD_TARGET:undefined},{GITHUB_REF:'refs/heads/feature'},{GITHUB_REPOSITORY:'fork/movo'}]) {
      await assert.rejects(main({...env,...mutation}, 'upload', xcrun), /disabled/);
    }
    fs.writeFileSync(checksum, 'malformed');
    await assert.rejects(main(env,'upload',xcrun), /integrity/i);
    fs.writeFileSync(checksum,digest+'  MOVO.ipa\n');
    fs.appendFileSync(file,'changed');
    await assert.rejects(main(env,'upload',xcrun), /integrity/i);
    assert.deepEqual(modes, []);
    fs.writeFileSync(file, 'synthetic ' + target);
    await main(env, 'upload', xcrun);
    assert.deepEqual(modes, ['--validate-app','--upload-app']);
    assert.equal(fs.readFileSync(env.GITHUB_OUTPUT,'utf8'), 'accepted=true\n');
  }
});

test('automatic iPhone signing requires the team, API access and distribution identity without a Watch secret', () => {
  const { missingSettings } = require('../store-settings.cjs');
  const env = { MOVO_BUILD_TARGET:'iPhone + iPad + Duo', HAS_APPLE_TEAM_ID:'true', HAS_APPLE_API_KEY_ID:'true',
    HAS_APPLE_API_ISSUER_ID:'true', HAS_APPLE_API_PRIVATE_KEY:'true', HAS_MOVO_DISTRIBUTION_KEY:'true' };
  const missing = e => missingSettings('apple', e, {automatic:true});
  assert.deepEqual(missing(env), []);
  for (const name of Object.keys(env).filter(key => key.startsWith('HAS_'))) {
    assert.equal(missing({...env, [name]:'false'}).length, 1);
  }
});

test('Watch only runs a separate test job without distribution secrets, iPhone archive or delivery', () => {
  const watch = workflow.jobs['watch-test'];
  assert.match(watch.if, /inputs\.build_target == 'Apple Watch \(test only\)'/);
  assert.match(watch.if, /github\.ref == 'refs\/heads\/main'/);
  assert.match(watch.if, /github\.repository == 'nasrinaiv0\/movo'/);
  assert.equal(watch.environment, undefined);
  assert.equal(watch.needs, undefined);
  assert.deepEqual(watch.permissions, { contents:'read' });
  assert.equal(watch.steps[0].with.ref, '${{ github.sha }}');
  assert.equal(watch.steps[0].with['persist-credentials'], false);
  assert.match(watch.name, /test-only/);
  assert.doesNotMatch(JSON.stringify(watch), /secrets\.|upload-artifact|connect\.cjs|provision\.cjs|release\.py sign|\.ipa\b/i);
  for (const step of watch.steps) {
    if (step.uses) assert.match(step.uses, /^actions\/[a-z-]+@[a-f0-9]{40}$/);
    if (step.run) assert.equal(spawnSync('bash', ['-n'], {input:step.run}).status, 0);
    assert(!step['continue-on-error']);
  }
  const ci = load(fs.readFileSync('.github/workflows/ios-build.yml','utf8'), {schema:JSON_SCHEMA});
  for (const job of [release,ci.jobs.simulators]) {
    const sync = job.steps.find(step=>step.run?.includes('cap sync ios'));
    assert.match(sync.run,/cap sync ios[\s\S]*git diff [^\n]*ios\/App\/CapApp-SPM\/Package\.swift/);
  }
  for (const job of [watch,ci.jobs.simulators]) {
    assert(job.steps.some(s=>s.run?.includes('python3 scripts/apple-release/check_targets.py watch')));
    assert(job.steps.some(s=>s.run?.includes('python3 scripts/test-wearable-contract.py')));
  }
  const rehearsal=ci.jobs.simulators.steps.find(s=>s.run?.includes('python3 scripts/apple-release/check_targets.py ios'));
  assert.match(rehearsal.env.MOVO_BUILD_TARGET,/'iPhone \+ iPad \+ Duo'/);
  assert.match(rehearsal.env.MOVO_BUILD_TARGET,/iPhone \+ iPad \+ Duo \+ Apple Watch/);
});

test('every listed target starts exactly one kind of job, and device tests never sign or upload', () => {
  const { reject, 'watch-test': watch, 'device-test': device, delivery, inspect:inspectJob } = workflow.jobs;
  // Evaluate the workflow's own conditions. They use only literals, contains, fromJSON, ==, !=, !, && and ||.
  const evaluate = (source, inputs, ref = 'refs/heads/main') => Function('inputs', 'github', 'needs', 'contains', 'fromJSON',
    'return ' + source.replace(/^\$\{\{|\}\}$/g, ''))(inputs, { ref, repository:'nasrinaiv0/movo', event_name:'workflow_dispatch', run_attempt:'1' },
    { release:{ outputs:{ requested:'true', artifact:'1', digest:'1' } } }, (list, item) => list.includes(item), JSON.parse);
  const devices = { 'iPhone + iPad + Duo + Apple Watch (test only)':['iPhone','iPad','Duo'],
    'iPhone (test only)':['iPhone'], 'iPad (test only)':['iPad'], 'Duo (test only)':['Duo'] };
  for (const build_target of [...workflow.on.workflow_dispatch.inputs.build_target.options, 'iPad', '']) {
    for (const distribution of [downloadOnly, internalBuild, production, inspect, 'unknown']) {
      const inputs = { build_target, distribution, reuse_only:false };
      const upload = [internalBuild,production].includes(distribution);
      const signed = ['iPhone + iPad + Duo + Apple Watch', 'iPhone + iPad + Duo'].includes(build_target);
      const started = Object.entries({ reject, watch, device, release, inspectJob }).filter(([, job]) => evaluate(job.if, inputs)).map(([name]) => name);
      assert.deepEqual(started, [distribution === 'unknown' ? 'reject' : signed ? (distribution === inspect ? 'inspectJob' : 'release')
        : distribution !== downloadOnly ? 'reject' : devices[build_target] ? 'device'
        : build_target === 'Apple Watch (test only)' ? 'watch' : 'reject'], build_target);
      assert.equal(Boolean(evaluate(delivery.if, inputs)), signed && upload);
      if (signed && upload) {
        const reuse = {...inputs, reuse_only:true};
        assert(evaluate(reject.if, reuse));
        assert(!evaluate(release.if, reuse));
        assert(!evaluate(delivery.if, reuse));
      }
      assert.equal(evaluate(workflow.concurrency.group.match(/\$\{\{ (contains.*?) \}\}/)[1], inputs), signed || !/test only/.test(build_target) ? '' : '-test');
      if (!devices[build_target]) continue;
      assert.deepEqual(JSON.parse(evaluate(device.with.devices.trim(), inputs)), devices[build_target]);
      assert.equal(evaluate(device.with.require_duo, inputs), devices[build_target].includes('Duo'));
      assert(!evaluate(device.if, inputs, 'refs/heads/other'));
    }
  }
  assert.equal(device.uses, './.github/workflows/ios-build.yml');
  assert.deepEqual(device.permissions, { contents:'read', actions:'read' });
  assert.equal(device.secrets, undefined);
  const ci = load(fs.readFileSync(device.uses, 'utf8'), { schema: JSON_SCHEMA });
  // GitHub refuses the whole release workflow, signed builds included, if a called job asks for more than its caller has.
  for (const permissions of [ci.permissions, ...Object.values(ci.jobs).map(job => job.permissions || {})]) {
    for (const [scope, level] of Object.entries(permissions)) assert.equal(level, device.permissions[scope], scope);
  }
  assert.deepEqual(Object.keys(ci.on.workflow_call.inputs), Object.keys(device.with));
  assert.match(ci.concurrency.group, /inputs\.devices && format\('-\{0\}', github\.run_id\)/);
  assert.equal(ci.jobs.simulators.environment, undefined);
  assert.doesNotMatch(JSON.stringify(ci.jobs.simulators), /secrets\.|provision\.cjs|connect\.cjs/);
});

test('refuses non-main dispatch, forks, tags, push events and stale checkout before API access', async () => {
  const sha = 'a'.repeat(40);
  const env = { GITHUB_REPOSITORY: 'nasrinaiv0/movo', GITHUB_REF: 'refs/heads/main', GITHUB_SHA: sha,
    GITHUB_EVENT_NAME: 'workflow_dispatch' };
  for (const override of [{ GITHUB_REF: 'refs/heads/feat/test' }, { GITHUB_REF: 'refs/tags/main' },
    { GITHUB_REPOSITORY: 'another/movo' }, { GITHUB_EVENT_NAME: 'push' }, { GITHUB_SHA: 'b'.repeat(40) }]) {
    await assert.rejects(provenance({ ...env, ...override }, sha), /reviewed main/);
  }
});

test('no custom paperwork for the IPA, with metadata and Apple rights checks at the correct stages', () => {
  assert.deepEqual(blockers((_,args)=>assert.deepEqual(args,['apple','build'])),[]);
  assert.deepEqual(blockers(),[]);
  assert.deepEqual(blockers((_,args)=>assert.deepEqual(args,['apple','testflight-eligible']), 'testflight-eligible'),[]);
  assert.deepEqual(blockers((_,args)=>assert.deepEqual(args,['apple','testflight']), 'testflight'),[]);
  const message='metadata invalid: identity';
  assert.deepEqual(blockers(()=>{throw Error(message);}),[message]);
  assert.throws(()=>deliveryRights(process.cwd(),{bundleId,reviews:{}}),error =>
    /nameAndTrademark.*originalAssetsAndLicenses.*singleAppStoreRecord.*storeMetadataAndScreenshots/.test(error.message)
    && !/signedDeviceAndLiveBackend/.test(error.message));
});

test('build numbers increase numerically and refuse exhausted trains', () => {
  assert.equal(numeric('20.1'), numeric('20.1.0'));
  assert(numeric('20.10') > numeric('20.9.99'));
  assert.throws(() => requested('9999.99.99',numeric('9999.99.99')));
  assert.throws(() => numeric('abc'));
});

test('missing credentials prevent release and unapproved uploads are disabled', async t => {
  const dir = temp(t);
  const env = { GITHUB_RUN_NUMBER: '3', GITHUB_RUN_ATTEMPT: '2', GITHUB_OUTPUT: path.join(dir, 'out'), UPLOAD_REQUESTED: 'false' };
  const fetch = t.mock.method(globalThis, 'fetch', () => { throw Error('unexpected request'); });
  await assert.rejects(main({...env, BUILD_NUMBER:'42'}, 'plan'), /Missing/);
  await assert.rejects(main(env, 'upload'), /disabled/);
  assert.equal(fetch.mock.callCount(), 0);
  assert.throws(() => credentials({}), /APPLE_API_KEY_ID, APPLE_API_ISSUER_ID, APPLE_API_PRIVATE_KEY/);
  assert.throws(() => credentials({ ...fixture, APPLE_API_PRIVATE_KEY: 'invalid' }), /multiline/);
  assert.throws(() => credentials({ ...fixture, APPLE_API_KEY_ID: '../bad' }), /Key ID/);
});

test('query a single existing record, build train and pending deliveries, refusing duplicates', async t => {
  const app = { id: '42', attributes: { bundleId } };
  const list = async (_, endpoint, query) => {
    if (endpoint === '/v1/apps') return [app];
    if (endpoint === '/v1/builds') {
      assert.equal(query['filter[app]'], '42');
      assert.equal(query['filter[preReleaseVersion.version]'], '1.0');
      return [{ attributes: { version: '999.9' } }];
    }
    assert.equal(endpoint, '/v1/apps/42/buildUploads');
    assert.equal(query['filter[cfBundleShortVersionString]'], '1.0');
    return [{ attributes: { cfBundleVersion: '1000.3.2' } }];
  };
  assert.deepEqual(await history(null, '1.0', list), { id: '42', highest: numeric('1000.3.2'), latest:'1000.3.2' });
  await assert.rejects(history(null, '1.0', async () => [app, app]), /single/);
  t.mock.method(globalThis, 'fetch', async url => Response.json({ data: await list(null, url.pathname, Object.fromEntries(url.searchParams)) }));
  const output = path.join(temp(t),'plan');
  await assert.rejects(main({...fixture, VERSION:'1.0', MOVO_DISTRIBUTION:production, GITHUB_OUTPUT:output}, 'plan'),
    /existing MOVO App Store record/);
  assert(!fs.existsSync(output));
  await main({...fixture, VERSION:'1.0', GITHUB_OUTPUT:output}, 'plan');
  assert.equal(fs.readFileSync(output,'utf8'),'highest=10000302\napp=42\n');
  await assert.rejects(main({ ...fixture, GITHUB_RUN_NUMBER: '3', GITHUB_RUN_ATTEMPT: '1', APP_ID: '42',
    MOVO_BUILD_TARGET:'iPhone + iPad + Duo', GITHUB_REPOSITORY:'nasrinaiv0/movo', GITHUB_EVENT_NAME:'workflow_dispatch', GITHUB_REF:'refs/heads/main',
    BUILD_NUMBER: '1000.3.2', VERSION: '1.0', UPLOAD_REQUESTED: 'true', APPROVED_RUN:'12', GITHUB_RUN_ID:'12' }, 'upload'), /duplicate/);
});

test('signed API JWT, bounded pagination and no credential forwarding', async t => {
  const api = credentials(fixture);
  const endpoint = '/v1/builds';
  let next = 'https://api.appstoreconnect.apple.com/v1/builds?cursor=2';
  const mock = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.redirect, 'error');
    const [header, payload, signature] = options.headers.Authorization.slice(7).split('.');
    assert(crypto.verify('sha256', Buffer.from(header + '.' + payload),
      { key: crypto.createPublicKey(api.key), dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
    return Response.json({ data: [1], links: { next: url.searchParams.has('cursor') ? null : next } });
  });
  assert.deepEqual(await rows(api, endpoint, {}), [1, 1]);
  next = 'https://untrusted.invalid/v1/builds';
  await assert.rejects(rows(api, endpoint, {}), /Unsafe/);
  assert.equal(mock.mock.callCount(), 3);
  mock.mock.mockImplementation(async () => Response.json({data:[],meta:{paging:{total:1}}}));
  await assert.rejects(rows(api, endpoint, {}), /Incomplete/);
  mock.mock.mockImplementation(async () => new Response(null, { status: 401 }));
  await assert.rejects(rows(api, endpoint, {}), /401/);
});

test('validation precedes delivery, ambiguity fails closed and API files are deleted', t => {
  const api = credentials(fixture);
  for (const scenario of ['validation', 'upload', 'duplicate', 'unknown', 'accepted']) {
    const dir = path.join(temp(t), 'delivery');
    const modes = [];
    const call = () => deliver(api, 'fixture.ipa', dir, (cmd, args, opts) => {
      assert.equal(cmd, 'xcrun');
      assert.equal(args[0], 'altool');
      assert.equal(opts.env.APPLE_API_PRIVATE_KEY, undefined);
      assert.equal(fs.statSync(path.join(dir, 'private_keys/AuthKey_' + api.id + '.p8')).mode & 0o777, 0o600);
      modes.push(args[1]);
      if (args[1] === '--validate-app') return { status: Number(scenario === 'validation'), stdout: JSON.stringify({ 'success-message': 'Validation complete', 'product-errors': [], warnings: ['Notice'] }) };
      return { status: Number(scenario === 'upload'), stdout: scenario === 'duplicate' ? 'Redundant Binary' :
        scenario === 'unknown' ? '' : 'UPLOAD SUCCEEDED' };
    }, true);
    if (scenario === 'accepted') call();
    else assert.throws(call, /failed|Duplicate/);
    assert.deepEqual(modes, scenario === 'validation' ? ['--validate-app'] : ['--validate-app', '--upload-app']);
    assert(!fs.existsSync(path.join(dir, 'private_keys')));
  }
});

test('an upload Apple accepted is not failed by the tool\'s missing resume file, and other failures say which check stopped them', t => {
  const api = credentials(fixture);
  const secret = 'private@example.invalid';
  // Reported for altool in Xcode 27.2: a first upload has no saved state to resume from.
  const resume = "2026-12-22 13:25:58.120 ERROR: [ContentDelivery.Uploader.000000000] Failed to create URL for " +
    "'CDUploaderStateInfoResumeFilePath'. The file doesn't exist. (4) " + secret + '\n';
  const done = 'UPLOAD SUCCEEDED with no errors\nDelivery UUID: ' + secret + '\n';
  const send = result => {
    const dir = path.join(temp(t), 'delivery');
    try {
      return deliver(api, 'fixture.ipa', dir, (_, args) => args[1] === '--validate-app'
        ? { status: 0, stdout: '{"success-message":"Validated"}' } : { status: 0, stdout: '', stderr: '', ...result }, true);
    } finally { assert(!fs.existsSync(path.join(dir, 'private_keys'))); }
  };
  for (const accepted of [
    { stdout: done }, { stdout: done, stderr: resume }, { stdout: resume + done }, { stderr: resume + resume + done },
    { stdout: done, stderr: resume.replace('\n', '\r\n') },
  ]) assert.doesNotThrow(() => send(accepted));
  for (const [rejected, expected] of [
    [{ stdout: done, stderr: resume, status: 1 }, /exit 1/],
    [{ stderr: resume }, /exit 0.*no success message/],
    [{ stdout: done, stderr: resume + 'ERROR: [ContentDelivery.Uploader] Invalid Provisioning Profile (-19241) ' + secret },
      /reported an error, code -19241.*signing/],
    [{ stdout: done, stderr: resume + 'ERROR: ITMS-90534 ' + secret }, /reported an error, code ITMS-90534/],
    [{ stdout: done, stderr: resume.trim() + ' UPLOAD FAILED' }, /reported an error/],
    [{ stdout: done, stderr: resume.trim() + ' ERROR: ' + secret }, /reported an error/],
    [{ stdout: done + 'UPLOAD FAILED with 1 error', stderr: resume }, /reported an error/],
    [{ stdout: done, status: null, error: { code: 'ETIMEDOUT' } }, /timed out/],
    [{ stdout: done, status: null, signal: 'SIGKILL' }, /did not finish/],
  ]) assert.throws(() => send(rejected), error => expected.test(error.message) &&
    /failed or unconfirmed/.test(error.message) && /before retrying/.test(error.message) && !error.message.includes(secret));
});

test('Apple validation requires a clean result and keeps failure details private', t => {
  const api = credentials(fixture);
  const success = { 'success-message': 'Validation complete', 'product-errors': [] };
  const ok = JSON.stringify(success);
  const secret = 'private@example.invalid';
  for (const [result, expected] of [
    [{ stdout: JSON.stringify({ ...success, 'product-errors': [{ code: -19232, message: 'Missing app icon ' + secret }] }) },
      /code -19232.*icon catalogs/],
    [{ stdout: ok, stderr: 'ERROR: ITMS-90035 Invalid Signature ' + secret }, /ITMS-90035.*signing/],
    [{ stdout: ok, error: { code: 'ETIMEDOUT' } }, /timed out/],
    [{ stdout: ok, stderr: 'ERROR [ContentDelivery] ' + secret }, /failed/],
    [{ stdout: JSON.stringify({ 'success-message': 'Failed to validate' }) }, /failed/],
    [{ stdout: ok, status: 1 }, /exit 1/],
    [{ stdout: JSON.stringify({ ...success, errors: [secret] }) }, /failed/],
    [{ stdout: JSON.stringify({ ...success, 'product-errors': {} }) }, /failed/],
    [{ stdout: 'VALIDATION SUCCEEDED ' + secret }, /invalid altool JSON/],
    [{ stdout: JSON.stringify({ warnings: ['VALIDATION SUCCEEDED'] }) }, /missing success-message/],
    [{ stdout: '{"success-message":"  "}' }, /missing success-message/],
  ]) {
    const dir = path.join(temp(t), 'delivery');
    const modes = [];
    assert.throws(() => deliver(api, 'fixture.ipa', dir, (_, args) => {
      modes.push(args[1]);
      return { status: 0, ...result };
    }, true), error => expected.test(error.message) && !error.message.includes(secret));
    assert.deepEqual(modes, ['--validate-app']);
    assert(!fs.existsSync(path.join(dir, 'private_keys')));
  }
});

test('phone-only project removes only Watch embedding and dependency, without configuring Watch signing', t => {
  const base = temp(t);
  const project = xcode.project('ios/App/App.xcodeproj/project.pbxproj');
  project.parseSync();
  const objects = project.hash.project.objects;
  const releaseSettings = obj => Object.values(obj.XCBuildConfiguration)
    .filter(c => c.name === 'Release' && c.buildSettings.PRODUCT_BUNDLE_IDENTIFIER).map(c=>c.buildSettings);
  const originalWatch = JSON.stringify(releaseSettings(objects).find(s=>s.PRODUCT_BUNDLE_IDENTIFIER.endsWith('.watchkitapp')));
  const version = releaseSettings(objects)[0].MARKETING_VERSION;
  configure(project,base,version,'iPhone + iPad + Duo');
  const file=path.join(base,'project.pbxproj');
  fs.writeFileSync(file,project.writeSync());
  const result=xcode.project(file);
  result.parseSync();
  const out=result.hash.project.objects;
  const app=Object.values(out.PBXNativeTarget).find(t=>t.name==='App');
  assert.deepEqual(app.dependencies,[]);
  assert(!app.buildPhases.some(p=>out.PBXCopyFilesBuildPhase[p.value]));
  assert.equal(app.buildPhases.length,3);
  const configs=releaseSettings(out);
  assert.deepEqual(configs.filter(s=>s.CODE_SIGN_STYLE==='Manual').map(s=>s.PRODUCT_BUNDLE_IDENTIFIER),[bundleId]);
  assert.equal(configs.find(s=>s.PRODUCT_BUNDLE_IDENTIFIER===bundleId).CODE_SIGN_ENTITLEMENTS,'App/AppAttest.entitlements');
  assert.equal(JSON.stringify(configs.find(s=>s.PRODUCT_BUNDLE_IDENTIFIER.endsWith('.watchkitapp'))),originalWatch);
  assert(!fs.existsSync(path.join(base,'MOVOWatch/Release.xcassets')));
  assert.throws(()=>configure(project,base,version,'Apple Watch (test only)'),/target/);
});

test('actual project roundtrip configures only distribution targets and leaves simulator and Debug unchanged', t => {
  const base = temp(t);
  const project = xcode.project('ios/App/App.xcodeproj/project.pbxproj');
  project.parseSync();
  const settings = p => Object.values(p.hash.project.objects.XCBuildConfiguration)
    .filter(c => c.buildSettings?.PRODUCT_BUNDLE_IDENTIFIER);
  const preserved = p => JSON.stringify(settings(p).filter(c => c.name === 'Debug' || c.buildSettings.TEST_TARGET_NAME));
  const before = preserved(project);
  const version = settings(project)[0].buildSettings.MARKETING_VERSION;
  configure(project, base, version);
  const filename = path.join(base, 'project.pbxproj');
  fs.writeFileSync(filename, project.writeSync());
  const result = xcode.project(filename);
  result.parseSync();
  assert.equal(preserved(result), before);
  const targets = settings(result).filter(c => c.buildSettings.CODE_SIGN_STYLE === 'Manual').map(c => c.buildSettings);
  assert.deepEqual(targets.map(s => s.PROVISIONING_PROFILE_SPECIFIER), ['"$(MOVO_APP_PROFILE)"', '"$(MOVO_WATCH_PROFILE)"']);
  assert(targets.every(s => s.MARKETING_VERSION === version && s.CURRENT_PROJECT_VERSION === '"$(MOVO_BUILD)"'));
  assert.equal(targets[0].CODE_SIGN_ENTITLEMENTS, 'App/AppAttest.entitlements');
  assert.equal(targets[1].SKIP_INSTALL, 'YES');
  assert(fs.existsSync(path.join(base, 'MOVOWatch/Release.xcassets/AppIcon.appiconset/MOVO.png')));
});

test('a signed IPA passes every history gate before its one Apple validation', async t => {
  const app = { id:'42', attributes:{ bundleId } };
  const stage = steps.find(s => s.id === 'validation').run.split(' ').at(-1);
  const send = workflow.jobs.delivery.steps.find(s => s.id === 'upload').run.split(' ').at(-1);
  const cases = ['internal', 'download', 'build race', 'pending race', 'higher race', 'invalid', 'changed bytes'];
  for (const scenario of cases) {
    const tmp = temp(t);
    const dir = path.join(tmp, 'movo-ipa');
    fs.mkdirSync(dir);
    const file = path.join(dir,'MOVO.ipa');
    fs.writeFileSync(file, 'synthetic 1.0.21');
    const digest = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    const internal = scenario !== 'download';
    const env = { ...fixture, RUNNER_TEMP:tmp, GITHUB_OUTPUT:path.join(tmp,'output'),
      GITHUB_RUN_ID:'22', APPROVED_RUN:'22', GITHUB_RUN_ATTEMPT:'1', GITHUB_SHA:'b'.repeat(40),
      GITHUB_REPOSITORY:'nasrinaiv0/movo', GITHUB_EVENT_NAME:'workflow_dispatch', GITHUB_REF:'refs/heads/main',
      APP_ID:'42', MOVO_BUILD_TARGET:'iPhone + iPad + Duo', VERIFIED_SHA256:digest,
      VERSION:'1.0', BUILD_NUMBER:'1.0.21', UPLOAD_REQUESTED:String(internal), MOVO_DISTRIBUTION:internal ? internalBuild : downloadOnly };
    fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify({
      buildTarget:env.MOVO_BUILD_TARGET, bundleId, signing:{verified:[bundleId]},
      distribution:'app-store-connect', testFlightInternalTestingOnly:internal, uploadRequested:internal, distributionMode:env.MOVO_DISTRIBUTION,
      sha256:digest, commit:env.GITHUB_SHA, run:'22', attempt:'1', version:'1.0', build:'1.0.21',
    }));
    fs.writeFileSync(path.join(dir,'MOVO.ipa.sha256'),digest+'  MOVO.ipa\n');
    const events = [];
    let pending, build = '1.0.20';
    const mock = t.mock.method(globalThis, 'fetch', async url => {
      const endpoint = url.pathname.split('/').at(-1);
      events.push(endpoint);
      if (endpoint === 'apps') return Response.json({data:[app]});
      if (endpoint === 'builds') return Response.json({data:[{attributes:{version:build}}]});
      assert.equal(endpoint,'buildUploads');
      return Response.json({data:pending ? [{attributes:{cfBundleVersion:pending}}] : []});
    });
    const xcrun = (cmd,args) => {
      assert.equal(cmd,'xcrun');
      assert.equal(args[args.indexOf('--file')+1],file);
      events.push(args[1]);
      if (args[1] === '--validate-app') {
        // Model a validation record becoming visible in buildUploads immediately.
        pending = env.BUILD_NUMBER;
        return { status:scenario === 'invalid' ? 1 : 0, stdout:'{"success-message":"Validated"}' };
      }
      return {status:0,stdout:'UPLOAD SUCCEEDED'};
    };
    const inventory = ['apps','builds','buildUploads'];
    await main(env,stage,xcrun);
    if (!internal) {
      assert.deepEqual(events,[...inventory,'--validate-app']);
      await assert.rejects(main(env,send,xcrun),/disabled/);
    } else {
      assert.deepEqual(events,inventory,'the release job must leave Apple validation to delivery');
      if (scenario === 'build race') build = '1.00.21';
      if (scenario === 'pending race') pending = '1.0.21';
      if (scenario === 'higher race') pending = '1.1';
      if (scenario === 'changed bytes') fs.appendFileSync(file,'x');
      const attempt = main(env,send,xcrun);
      if (scenario === 'internal') {
        await attempt;
        assert.deepEqual(events,[...inventory,...inventory,'--validate-app','--upload-app']);
        assert.equal(fs.readFileSync(env.GITHUB_OUTPUT,'utf8'),'accepted=true\n');
      } else {
        await assert.rejects(attempt, scenario === 'invalid' ? /validation failed/ :
          scenario === 'changed bytes' ? /integrity/ : /duplicate.*1\.0\.21.*fresh/i);
        assert.deepEqual(events,[...inventory,...inventory,...(scenario === 'invalid' ? ['--validate-app'] : [])]);
        assert(!fs.existsSync(env.GITHUB_OUTPUT));
      }
    }
    mock.mock.restore();
  }
});

test('the CLI skips rejected and archived builds, then blocks a new collision without leaking input', t => {
  const dir = temp(t);
  const mock = path.join(dir,'offline.cjs');
  // Run the real entry points in child processes. No network or Apple tools.
  fs.writeFileSync(mock,`
    require('node:child_process').spawnSync = () => { throw Error('unexpected Apple tool'); };
    globalThis.fetch = async input => {
      const url = new URL(input);
      if (url.hostname === 'api.github.com') {
        return Response.json({total_count:Number(url.searchParams.get('name').endsWith('-10034'))});
      }
      if (url.hostname !== 'api.appstoreconnect.apple.com') throw Error('unknown host');
      if (url.pathname === '/v1/apps') return Response.json({data:[{id:'42',attributes:{bundleId:'com.nasrinai.movo'}}]});
      if (url.pathname === '/v1/builds') return Response.json({data:[{attributes:{version:'1.0.20'}}]});
      if (url.pathname !== '/v1/apps/42/buildUploads') throw Error('unknown endpoint');
      return Response.json({data:[{attributes:{cfBundleVersion:process.env.PENDING}}]});
    };
  `);
  const invoke = (entry,command,extra={}) => spawnSync(process.execPath,[
    '--require',mock,path.join(__dirname,entry + '.cjs'),command],{encoding:'utf8',env:{
    VERSION:'1.0',PENDING:'1.0.21',GITHUB_RUN_NUMBER:'23',...extra,
  }});
  const output = path.join(dir,'plan');
  const plan = invoke('connect','plan',{...fixture,GITHUB_OUTPUT:output});
  assert.equal(plan.status,0,plan.stderr);
  const planned = fs.readFileSync(output,'utf8');
  assert.equal(planned,'highest=10021\napp=42\n');
  const result = path.join(dir,'allocated');
  const next = invoke('preflight','--allocate',{GITHUB_OUTPUT:result,APPLE_HIGHEST:planned.split('\n')[0].slice(8)});
  assert.equal(next.status,0,next.stderr);
  assert.equal(fs.readFileSync(result,'utf8'),'number=1.0.35\nfilename=MOVO-iOS-Signed-IPA-1.0-10035\n');
  const summary = path.join(dir,'summary');
  const duplicate = invoke('connect','prepare',{...fixture,BUILD_NUMBER:'1.0.26',PENDING:'1.0.27',GITHUB_STEP_SUMMARY:summary});
  assert.equal(duplicate.status,1);
  assert.match(duplicate.stderr,/duplicate.*1\.0\.26.*1\.0\.27.*fresh/);
  assert.equal(fs.readFileSync(summary,'utf8'),'**Delivery blocked** — ' + duplicate.stderr);
  const invalid = invoke('connect','prepare',{...fixture,BUILD_NUMBER:'untrusted-input'});
  assert.equal(invalid.status,1);
  assert.match(invalid.stderr,/Invalid Apple build number/);
  assert.doesNotMatch(invalid.stderr + duplicate.stderr,/untrusted-input|SYNTHETIC1|PRIVATE KEY|unexpected Apple tool/);
});
