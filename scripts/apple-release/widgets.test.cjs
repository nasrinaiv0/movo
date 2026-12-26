'use strict';
// Home Screen widgets are an explicit choice for each signed build. A build without them must stay exactly as it was, and
// a build with them must stop, with the step to do in Apple Developer, rather than quietly leave them out.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { load, JSON_SCHEMA } = require('js-yaml');
const plist = require('plist');
const xcode = require('xcode');
const { configure, assemble } = require('./project.cjs');
const { combined, phoneOnly, phone, watch, widget, group, widgetsSelected, ipaBundles } = require('./targets.cjs');
const { targets, sharing, provisioning, profileEnvironment } = require('./provision.cjs');
const { checkBuildTarget, main } = require('./connect.cjs');

const yaml = file => load(fs.readFileSync('.github/workflows/' + file, 'utf8'), { schema: JSON_SCHEMA });
const workflow = yaml('apple-app-store-release.yml');
const pbx = 'ios/App/App.xcodeproj/project.pbxproj';
const team = 'FICTITIOUS';
const record = (identifier, id) => ({ type: 'bundleIds', id, attributes: { identifier, platform: 'IOS', seedId: team } });
const registered = [record(phone, 'PHONE'), record(watch, 'WATCH'), record(widget, 'WIDGET')];

const version = /MARKETING_VERSION = ([\d.]+);/.exec(fs.readFileSync(pbx, 'utf8'))[1];

function staged(t, target, change) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'movo-widget-release-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  for (const part of ['App', 'MOVOWidgets', 'MOVOWatch']) fs.cpSync('ios/App/' + part, path.join(base, part), { recursive: true });
  const project = xcode.project(pbx);
  project.parseSync();
  change(project, base);
  const file = path.join(base, 'project.pbxproj');
  fs.writeFileSync(file, project.writeSync());
  const result = xcode.project(file);
  result.parseSync();
  const objects = result.hash.project.objects;
  const settings = (name, configuration = 'Release') => {
    const found = Object.values(objects.PBXNativeTarget).find(item => item.name === name);
    return objects.XCConfigurationList[found.buildConfigurationList].buildConfigurations
      .map(item => objects.XCBuildConfiguration[item.value || item]).find(item => item.name === configuration).buildSettings;
  };
  return { base, objects, settings, text: fs.readFileSync(file, 'utf8'), app: Object.values(objects.PBXNativeTarget).find(item => item.name === 'App') };
}

test('the option is off unless it is exactly true, and both languages agree on every bundle and its order', () => {
  assert.equal(widgetsSelected({}), false);
  assert.equal(widgetsSelected({ MOVO_INCLUDE_WIDGETS: 'false' }), false);
  assert.equal(widgetsSelected({ MOVO_INCLUDE_WIDGETS: 'true' }), true);
  for (const value of ['', 'TRUE', 'yes', '1', ' true']) assert.throws(() => widgetsSelected({ MOVO_INCLUDE_WIDGETS: value, MOVO_DISTRIBUTION: "Download IPA only" }), /widgets option/);
  for (const value of ['true', 1, null]) assert.throws(() => ipaBundles(combined, value), /widgets option/);
  const python = JSON.parse(execFileSync('python3', ['-c', `import json,sys
sys.path.insert(0,'scripts/apple-release')
import signing as s
print(json.dumps([[s.ipa_bundles(t,w) for t in (s.COMBINED,s.PHONE_ONLY) for w in (False,True)],s.GROUP]))`], { encoding: 'utf8' }));
  assert.deepEqual(python, [[combined, phoneOnly].flatMap(target => [false, true].map(on => ipaBundles(target, on))), group]);
  assert.deepEqual(ipaBundles(combined, true), [phone, watch, widget]);
  assert.deepEqual(ipaBundles(phoneOnly, true), [phone, widget]);
});

for (const target of [combined, phoneOnly]) {
  test('the signed project adds one widget and keeps the rest of the release settings · ' + target, t => {
    const plain = staged(t, target, (project, base) => assemble(project, base, version, target));
    const { base, objects, settings, app } = staged(t, target, (project, base) => assemble(project, base, version, target, true));
    // Off means the distribution project alone, with every other project file as it is in the repository.
    assert.equal(plain.text, staged(t, target, (project, base) => configure(project, base, version, target)).text);
    for (const file of fs.readdirSync('ios/App/App').filter(name => /\.(plist|swift|entitlements)$/.test(name))) {
      assert.deepEqual(fs.readFileSync(path.join(plain.base, 'App', file)), fs.readFileSync('ios/App/App/' + file), file);
    }
    const before = plain.settings('App');
    const host = settings('App');
    const added = ['CODE_SIGN_ENTITLEMENTS', 'MOVO_APP_GROUP', 'SWIFT_ACTIVE_COMPILATION_CONDITIONS'];
    for (const key of Object.keys({ ...before, ...host }).filter(key => !added.includes(key))) assert.deepEqual(host[key], before[key], key);
    // The Duo and Siri layers stay in the same app as the widget layer.
    assert.equal(JSON.parse(host.SWIFT_ACTIVE_COMPILATION_CONDITIONS), JSON.parse(before.SWIFT_ACTIVE_COMPILATION_CONDITIONS) + ' MOVO_WIDGET_HOST');
    assert.match(host.SWIFT_ACTIVE_COMPILATION_CONDITIONS, /MOVO_DUO_SDK.*MOVO_SIRI_TOOLS_SDK/);
    assert.deepEqual(settings('MOVOWatch'), plain.settings('MOVOWatch'));
    const read = file => plist.parse(fs.readFileSync(path.join(base, file), 'utf8'));
    const groups = { 'com.apple.security.application-groups': [group] };
    assert.deepEqual(read(host.CODE_SIGN_ENTITLEMENTS), { ...read('App/AppAttest.entitlements'), ...groups });

    const card = settings('MOVOWidgets');
    assert.deepEqual(read(card.CODE_SIGN_ENTITLEMENTS), groups);
    for (const key of ['MARKETING_VERSION', 'CURRENT_PROJECT_VERSION', 'DEVELOPMENT_TEAM', 'CODE_SIGN_STYLE', 'CODE_SIGN_IDENTITY',
      'TARGETED_DEVICE_FAMILY', 'MOVO_APP_GROUP']) assert.equal(card[key], host[key], key);
    assert.equal(JSON.parse(card.PRODUCT_BUNDLE_IDENTIFIER), widget);
    assert.equal(JSON.parse(card.PROVISIONING_PROFILE_SPECIFIER), '$(MOVO_WIDGET_PROFILE)');
    assert.equal(card.APPLICATION_EXTENSION_API_ONLY, 'YES');
    assert.equal(card.SKIP_INSTALL, 'YES');
    assert.equal(card.IPHONEOS_DEPLOYMENT_TARGET, '17.0');
    assert(card.LD_RUNPATH_SEARCH_PATHS.some(item => item.includes('@executable_path/../../Frameworks')));

    const embeds = app.buildPhases.map(item => objects.PBXCopyFilesBuildPhase[item.value]).filter(Boolean);
    assert.deepEqual(embeds.map(item => Number(item.dstSubfolderSpec)), target === combined ? [16, 13] : [13]);
    assert.equal(app.dependencies.length, embeds.length);
    assert.equal(plain.app.dependencies.length, embeds.length - 1);
  });
}

test('only the app and its widgets are asked to share the group, and a build without widgets asks Apple nothing new', async () => {
  const requests = [];
  const list = async (_, route, query) => { requests.push([route, query['filter[identifier]']]); return registered; };
  assert.deepEqual(await targets({}, list, team, combined, true), [{ identifier: phone, id: 'PHONE', grouped: true },
    { identifier: watch, id: 'WATCH' }, { identifier: widget, id: 'WIDGET', grouped: true }]);
  assert.deepEqual(await targets({}, list, team, phoneOnly, true), [{ identifier: phone, id: 'PHONE', grouped: true },
    { identifier: widget, id: 'WIDGET', grouped: true }]);
  requests.length = 0;
  assert.deepEqual(await targets({}, list, team, combined), [{ identifier: phone, id: 'PHONE' }, { identifier: watch, id: 'WATCH' }]);
  assert.deepEqual(requests, [phone, watch].map(id => ['/v1/bundleIds', id]));
  await assert.rejects(targets({}, async () => registered.slice(0, 2), team, combined, true), /No exact.*com\.nasrinai\.movo\.widgets/);
});

test('missing Apple setup stops before a profile is made and names the identifier, the group and the option to untick', async () => {
  const app = { identifier: phone, id: 'PHONE', grouped: true };
  const capability = value => [{ attributes: { capabilityType: value } }];
  const cert = { id: 'CERT', attributes: { certificateContent: 'c3ludGhldGlj' } };
  await sharing({}, { identifier: watch, id: 'WATCH' }, assert.fail);
  await sharing({}, app, async (_, route) => {
    assert.equal(route, '/v1/bundleIds/PHONE/bundleIdCapabilities');
    return [...capability('PUSH_NOTIFICATIONS'), ...capability('APP_GROUPS')];
  });
  const step = /choose com\.nasrinai\.movo, turn on App Groups and select group\.com\.nasrinai\.movo .*Reuse existing signing only unticked/;
  for (const off of [[], capability('PUSH_NOTIFICATIONS'), [{}], [null]]) await assert.rejects(sharing({}, app, async () => off), step);
  // Without the capability nothing is created. A profile that Apple makes without the selected group is refused too.
  await assert.rejects(provisioning({}, app, cert, team, async () => [], assert.fail, () => false), step);
  const made = { attributes: { profileContent: 'synthetic' } };
  const listed = async (_, route) => route.endsWith('bundleIdCapabilities') ? capability('APP_GROUPS') : [];
  assert.equal(await provisioning({}, app, cert, team, listed, async () => made, profile => profile === made), 'synthetic');
  await assert.rejects(provisioning({}, app, cert, team, listed, async () => made, () => false), step);
  await assert.rejects(provisioning({ reuseOnly: true }, app, cert, team, async () => [], assert.fail, () => false), step);
});

test('the signing handoff and the finished manifest must match the option in both directions', async () => {
  const profiles = { [phone]: 'app', [watch]: 'watch', [widget]: 'widget' };
  const { [widget]: _, ...plain } = profiles;
  assert.deepEqual(profileEnvironment({ buildTarget: combined, widgets: true, profiles }, combined, true), {
    APPLE_APP_PROVISIONING_PROFILE_BASE64: 'app', APPLE_WATCH_PROVISIONING_PROFILE_BASE64: 'watch',
    APPLE_WIDGET_PROVISIONING_PROFILE_BASE64: 'widget' });
  for (const [inventory, on] of [[{ widgets: true, profiles }, false], [{ widgets: false, profiles: plain }, true],
    [{ profiles: plain }, true], [{ widgets: true, profiles: plain }, true], [{ widgets: false, profiles }, false]]) {
    assert.throws(() => profileEnvironment({ buildTarget: combined, ...inventory }, combined, on), /inventory/);
  }
  const without = { buildTarget: combined, bundleId: phone, watchBundleId: watch, signing: { verified: [phone, watch] } };
  const manifest = { ...without, widgetBundleId: widget, signing: { verified: [phone, watch, widget] } };
  checkBuildTarget(manifest, combined, true);
  checkBuildTarget(without, combined, false);
  for (const [value, on] of [[manifest, false], [without, true], [{ ...manifest, widgetBundleId: undefined }, true],
    [{ ...without, widgetBundleId: widget }, false], [{ ...manifest, signing: without.signing }, true]]) {
    assert.throws(() => checkBuildTarget(value, combined, on), /target/);
  }
  await assert.rejects(main({ MOVO_BUILD_TARGET: combined, MOVO_INCLUDE_WIDGETS: 'maybe' }, 'plan'), /widgets option/);
});

test('the run form leaves widgets off, never mixes them with device tests, and carries the choice through delivery', () => {
  const input = workflow.on.workflow_dispatch.inputs.include_widgets;
  assert.equal(input.type, 'boolean');
  assert.equal(input.required, false);
  assert.equal(input.default, false);
  assert.match(input.description, /Home Screen widgets.*Apple Developer/);
  const { reject, release, delivery, 'watch-test': watchTest, 'device-test': deviceTest } = workflow.jobs;
  for (const job of [release, delivery]) assert.equal(job.env.MOVO_INCLUDE_WIDGETS, '${{ inputs.include_widgets }}');
  const run = (job, inputs) => Function('inputs', 'github', 'contains', 'fromJSON', 'return ' + job.if)(
    { distribution: 'Download IPA only', reuse_only: false, ...inputs },
    { ref: 'refs/heads/main', repository: 'nasrinaiv0/movo', event_name: 'workflow_dispatch' }, (list, item) => list.includes(item), JSON.parse);
  for (const build_target of workflow.on.workflow_dispatch.inputs.build_target.options) {
    const started = Object.entries({ reject, release, watchTest, deviceTest })
      .filter(([, job]) => run(job, { build_target, include_widgets: true })).map(([name]) => name);
    assert.deepEqual(started, [/test only/.test(build_target) ? 'reject' : 'release'], build_target);
  }
  const step = id => release.steps.find(item => item.id === id).run;
  assert.match(step('assets'), /git diff --quiet HEAD -- .*ios\/App\/MOVOWidgets src\/assets\/widget/);
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'movo-identity-'));
  try {
    for (const [value, status] of [['true', 0], ['false', 0], ['maybe', 1]]) {
      const result = spawnSync('bash', ['-e'], { input: step('identity'), encoding: 'utf8', env: { ...process.env, GITHUB_ENV: path.join(out, 'env'),
        GITHUB_OUTPUT: path.join(out, 'output'), GITHUB_RUN_ATTEMPT: '1', MOVO_BUILD_TARGET: combined, MOVO_INCLUDE_WIDGETS: value, MOVO_DISTRIBUTION: "Download IPA only" } });
      assert.equal(result.status, status, result.stderr);
    }
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

test('every pull request compiles the store build with widgets on iPhone and without them on iPad', () => {
  const step = yaml('ios-build.yml').jobs.simulators.steps.find(item => item.run?.includes('check_targets.py ios'));
  assert.equal(step.env.MOVO_INCLUDE_WIDGETS, "${{ matrix.device == 'iPhone' && 'true' || 'false' }}");
  const steps = yaml('companion-apple.yml').jobs['widget-extension'].steps;
  assert(steps.some(item => item.run?.includes('WidgetPictures.swift')));
  for (const { run } of steps) if (run) assert.equal(spawnSync('bash', ['-n'], { input: run }).status, 0);
});
