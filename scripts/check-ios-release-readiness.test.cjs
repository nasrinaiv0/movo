'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { checkReleaseContract, checkRepository } = require('./check-ios-release-readiness.cjs');

const root = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
function fixture() {
  return {
    capacitor: JSON.parse(read('capacitor.config.json')),
    project: read('ios/App/App.xcodeproj/project.pbxproj'),
    swift: read('ios/App/CapApp-SPM/Package.swift'),
    info: read('ios/App/App/Info.plist'),
    icon: JSON.parse(read('ios/App/App/Assets.xcassets/AppIcon.appiconset/Contents.json')),
    codemagic: read('codemagic.yaml'),
  };
}

test('current source-controlled native packaging contract is complete', () => {
  assert.equal(checkRepository(root), true);
});

test('the iOS dark appearance can never replace the opaque App Store icon', () => {
  const source = fixture();
  const normal = source.icon.images.find(image => !image.appearances);
  const dark = source.icon.images.find(image => image.appearances);
  assert.ok(normal && dark);
  for (const images of [[dark], [normal], [normal, normal], [normal, { ...dark, filename: normal.filename }],
    [normal, { ...dark, appearances: [{ appearance: 'luminosity', value: 'tinted' }] }]]) {
    assert.throws(() => checkReleaseContract({ ...source, icon: { images } }), /icon/i);
  }
});

test('Xcode links the local App Attest and Native Purchases packages before sync', () => {
  const source = fixture();
  assert.equal(checkReleaseContract(source), true);
  for (const plugin of ['CapgoCapacitorAppAttest','CapgoNativePurchases']) {
    for (const entry of ['package','product']) {
      const swift = source.swift.replace('.' + entry + '(name: "' + plugin + '"', '.disabled(');
      assert.throws(() => checkReleaseContract({...source,swift}), new RegExp(plugin));
    }
  }
});

test('rejects phone-only targets and a portrait-only native interface', () => {
  const phoneOnly = fixture();
  phoneOnly.project = phoneOnly.project.replace('TARGETED_DEVICE_FAMILY = "1,2";', 'TARGETED_DEVICE_FAMILY = 1;');
  assert.throws(() => checkReleaseContract(phoneOnly), /both iPhone and iPad/);
  const portraitOnly = fixture();
  portraitOnly.info = portraitOnly.info.replace('<string>UIInterfaceOrientationLandscapeLeft</string>', '');
  assert.throws(() => checkReleaseContract(portraitOnly), /Portrait and landscape/);
});

test('rejects remote-web wrappers and accidental bundle ID changes', () => {
  const remote = fixture();
  remote.capacitor.server = { url: 'https://movo.nasrinai.com' };
  assert.throws(() => checkReleaseContract(remote), /remote web server/);
  const renamed = fixture();
  renamed.capacitor.appId = 'com.example.movo';
  assert.throws(() => checkReleaseContract(renamed), /Capacitor bundle ID/);
});

test('rejects a changed Xcode Release bundle ID or invalid version', () => {
  const changed = fixture();
  changed.project = changed.project.replace('PRODUCT_BUNDLE_IDENTIFIER = com.nasrinai.movo;',
    'PRODUCT_BUNDLE_IDENTIFIER = com.example.movo;');
  assert.throws(() => checkReleaseContract(changed), /Xcode bundle IDs/);
  const invalid = fixture();
  invalid.project = invalid.project.replace('CURRENT_PROJECT_VERSION = 1;', 'CURRENT_PROJECT_VERSION = 0;');
  assert.throws(() => checkReleaseContract(invalid), /build number/);
});

test('fails closed when a native permission or StoreKit finish gate disappears', () => {
  const missingPermission = fixture();
  missingPermission.info = missingPermission.info.replace('<key>NSFaceIDUsageDescription</key>', '');
  assert.throws(() => checkReleaseContract(missingPermission), /NSFaceIDUsageDescription/);
  const autoFinish = fixture();
  autoFinish.capacitor.plugins.NativePurchases.autoFinishTransactions = true;
  assert.throws(() => checkReleaseContract(autoFinish), /StoreKit transactions/);
});

test('Codemagic cannot introduce another publication path', () => {
  const original = fixture();
  for (const extra of ['  ios-testflight:\n    publishing: {}', '  another:\n    scripts: []']) {
    assert.throws(() => checkReleaseContract({...original, codemagic: original.codemagic + '\n' + extra}), /sole Codemagic/);
  }
});

test('rejects an unrelated Watch bundle or iPhone companion', () => {
  const wrongWatch = fixture();
  wrongWatch.project = wrongWatch.project.replace('PRODUCT_BUNDLE_IDENTIFIER = com.nasrinai.movo.watchkitapp;',
    'PRODUCT_BUNDLE_IDENTIFIER = com.example.watchkitapp;');
  assert.throws(() => checkReleaseContract(wrongWatch), /Watch bundle IDs/);
  const wrongCompanion = fixture();
  wrongCompanion.project = wrongCompanion.project.replace('INFOPLIST_KEY_WKCompanionAppBundleIdentifier = com.nasrinai.movo;',
    'INFOPLIST_KEY_WKCompanionAppBundleIdentifier = com.example.movo;');
  assert.throws(() => checkReleaseContract(wrongCompanion), /iPhone companion/);
});

test('seasonal artifact signing is independent of TestFlight and cannot publish or trigger automatically', () => {
  const original = fixture();
  const marker = '  ios-seasonal-artifact:\n';
  const offset = original.codemagic.indexOf(marker);
  assert.ok(offset > 0, 'seasonal workflow must exist');
  const primary = original.codemagic.slice(0, offset);
  const seasonal = original.codemagic.slice(offset);
  const mutations = [
    ["xcode: '27.3'", "xcode: latest"],
    ['python3 scripts/apple-release/release.py tools', 'echo skip SDK verification'],
    ['npm@11.19.1 ci', 'npm install # npm ci'],
    ['distribution_type: app_store', 'distribution_type: development'],
    ['bundle_identifier: com.nasrinai.movo', 'bundle_identifier: com.example.movo'],
    ['app_store_connect: MOVO_ASC', 'app_store_connect: OTHER'],
    ['xcode-project build-ipa', 'echo no archive'],
    ['xcode-project use-profiles', 'echo no profiles'],
    ['node scripts/check-app-store-rights.cjs', 'echo no rights check'],
    ['test "${CM_BRANCH:-}" = main', 'test "${CM_BRANCH:-}" = other'],
    ['test "$(git rev-parse HEAD)" = "${MOVO_BRANDING_REVIEWED_SHA:?Reviewed SHA required}"', 'echo no commit verification'],
    ['test -n "${BRANDING_SHA:?Approved artwork SHA required}"', 'echo no artwork check'],
    ['python3 scripts/app-icons/fetch-branding.py', 'echo no fetch'],
    ['scripts/app-icons/generate-branding.py', 'scripts/app-icons/other.py'],
    ['- /tmp/movo-branding-assets/branding-provenance.json', '- /tmp/unverified.json'],
    [marker, '  renamed-seasonal:\n'],
  ];
  for (const [before, after] of mutations) {
    assert.ok(seasonal.includes(before), before);
    assert.throws(() => checkReleaseContract({ ...original, codemagic: primary + seasonal.replace(before, after) }), /Signed seasonal artifact pipeline/, before);
  }
  for (const suffix of [
    '\n    publishing:\n      app_store_connect:\n        submit_to_testflight: true\n',
    '\n    triggering:\n      events:\n        - tag\n',
    '\n    "publishing": {}\n',
    '\n    artifacts:\n      - build/ios/ipa/*.ipa\n',
  ]) {
    assert.throws(() => checkReleaseContract({ ...original, codemagic: primary + seasonal + suffix }), /Signed seasonal artifact pipeline/);
  }
  assert.throws(() => checkReleaseContract({ ...original, codemagic: primary }), /Signed seasonal artifact pipeline/);
  assert.throws(() => checkReleaseContract({ ...original, codemagic: primary + seasonal + '\n' + seasonal }), /Signed seasonal artifact pipeline/);
  assert.equal(checkReleaseContract({ ...original, codemagic: original.codemagic.replace(/\n/g, '\r\n') }), true);
});

test('the app packages exactly one privacy manifest and seasonal Codemagic enforces evidence before install', () => {
  const clean = fixture();
  const line = /^\s*\w+ \/\* PrivacyInfo\.xcprivacy in Resources \*\/,/m;
  assert.equal(clean.project.match(new RegExp(line.source, 'gm')).length, 1);
  for (const replacement of ['', '$&\n$&']) {
    assert.throws(() => checkReleaseContract({ ...clean, project: clean.project.replace(line, replacement) }), /PrivacyInfo/);
  }
  const gate = 'script: node scripts/check-store-compliance.cjs apple build';
  for (const index of [clean.codemagic.indexOf(gate), clean.codemagic.lastIndexOf(gate)]) {
    const codemagic = clean.codemagic.slice(0, index) + clean.codemagic.slice(index + gate.length);
    assert.throws(() => checkReleaseContract({ ...clean, codemagic }), /pipeline/);
  }
});
