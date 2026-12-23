'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const xcode = require('xcode'); // Already locked by the Capacitor CLI.
const { BUNDLE_ID, checkRepository } = require('../check-ios-release-readiness.cjs');
const { addWidgets } = require('../companion/stage-apple.cjs');
const { ipaBundles, watch: watchBundle, widget, group, widgetsSelected } = require('./targets.cjs');

const revision = 'e9e932f7748d3b948bc47f5791c761ac5221ec6a';
const location = 'https://github.com/ionic-team/capacitor-swift-pm.git';
const projectPath = 'ios/App/App.xcodeproj';

function watchIcon(objects, watch, base) {
  // MOVOWatch has no asset catalog. Reuse the exact checked phone icon in
  // Xcode's single-size watchOS format in the disposable project only.
  const resources = watch.buildPhases.map(p => objects.PBXResourcesBuildPhase[p.value]).find(Boolean);
  const group = Object.values(objects.PBXGroup).find(g => g.path === 'MOVOWatch');
  const ref = 'B00000000000000000000010';
  const build = 'B00000000000000000000011';
  assert(!objects.PBXFileReference[ref] && !objects.PBXBuildFile[build] && resources && group,
    'Review updated Watch resources before signing');
  objects.PBXFileReference[ref] = { isa: 'PBXFileReference', lastKnownFileType: 'folder.assetcatalog',
    path: 'Release.xcassets', sourceTree: '"<group>"' };
  objects.PBXBuildFile[build] = { isa: 'PBXBuildFile', fileRef: ref };
  group.children.push({ value: ref, comment: 'Release.xcassets' });
  resources.files.push({ value: build, comment: 'Release.xcassets in Resources' });
  const catalog = path.join(base, 'MOVOWatch/Release.xcassets');
  const icons = path.join(catalog, 'AppIcon.appiconset');
  fs.mkdirSync(icons, { recursive: true });
  const info = { author: 'xcode', version: 1 };
  fs.writeFileSync(path.join(catalog, 'Contents.json'), JSON.stringify({ info }));
  fs.copyFileSync('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', path.join(icons, 'MOVO.png'));
  fs.writeFileSync(path.join(icons, 'Contents.json'), JSON.stringify({ info, images: [
    { idiom: 'universal', platform: 'watchos', size: '1024x1024', filename: 'MOVO.png' },
  ] }));
}

function configure(project, base, version, buildTarget) {
  const includeWatch = ipaBundles(buildTarget).includes(watchBundle);
  const objects = project.hash.project.objects;
  const root = project.getFirstProject().firstProject;
  const targets = root.targets.map(({ value }) => objects.PBXNativeTarget[value]);
  assert.deepEqual(targets.map(t => t.name).sort(), ['App', 'MOVOVisualAcceptance', 'MOVOWatch'],
    'Review new native targets and profiles');
  // Check both links before editing the temporary project. A missing or
  // changed embed step must never silently turn a paired release into a phone IPA.
  const phone = targets.find(t => t.name === 'App');
  const watchID = root.targets.find(t => objects.PBXNativeTarget[t.value].name === 'MOVOWatch').value;
  const watchProduct = objects.PBXNativeTarget[watchID].productReference;
  const phases = phone.buildPhases.filter(p => objects.PBXCopyFilesBuildPhase[p.value]);
  assert.equal(phases.length, 1, 'Review changed embedded products');
  const embed = objects.PBXCopyFilesBuildPhase[phases[0].value];
  assert.equal(embed.dstPath, '"$(CONTENTS_FOLDER_PATH)/Watch"');
  assert.equal(embed.files.length, 1);
  assert.equal(objects.PBXBuildFile[embed.files[0].value].fileRef, watchProduct);
  assert.equal(phone.dependencies.length, 1, 'Review changed iOS target dependencies');
  const dependency = objects.PBXTargetDependency[phone.dependencies[0].value];
  assert.equal(dependency.target, watchID);
  assert.equal(objects.PBXContainerItemProxy[dependency.targetProxy].remoteGlobalIDString, watchID);
  if (!includeWatch) {
    phone.buildPhases = phone.buildPhases.filter(p => p !== phases[0]);
    phone.dependencies = [];
  }
  for (const { value } of root.targets) {
    const target = objects.PBXNativeTarget[value];
    const configs = objects.XCConfigurationList[target.buildConfigurationList].buildConfigurations
      .map(c => objects.XCBuildConfiguration[c.value || c]).filter(c => c.name === 'Release');
    assert.equal(configs.length, 1);
    const settings = configs[0].buildSettings;
    if (target.name === 'MOVOVisualAcceptance') {
      assert.equal(target.productType, '"com.apple.product-type.bundle.ui-testing"');
      assert.equal(settings.SUPPORTED_PLATFORMS, '"iphonesimulator"');
      continue;
    }
    const watch = target.name === 'MOVOWatch';
    assert.equal(target.productType, '"com.apple.product-type.application"');
    assert.equal(settings.PRODUCT_BUNDLE_IDENTIFIER, BUNDLE_ID + (watch ? '.watchkitapp' : ''));
    assert.equal(settings.MARKETING_VERSION, version, 'Phone and Watch versions must match');
    assert(!settings.DEVELOPMENT_TEAM, 'Review the newly configured native team before overriding signing');
    if (watch) {
      assert.equal(settings.INFOPLIST_KEY_WKCompanionAppBundleIdentifier, BUNDLE_ID);
      assert.equal(settings.INFOPLIST_KEY_WKRunsIndependentlyOfCompanionApp, 'NO');
      if (!includeWatch) continue;
      watchIcon(objects, target, base);
      settings.ASSETCATALOG_COMPILER_APPICON_NAME = 'AppIcon';
      settings.SKIP_INSTALL = 'YES';
    } else {
      assert.equal(settings.CODE_SIGN_ENTITLEMENTS, 'App/AppAttest.entitlements');
    }
    root.attributes.TargetAttributes[value].ProvisioningStyle = 'Manual';
    Object.assign(settings, {
      CODE_SIGN_STYLE: 'Manual', CODE_SIGN_IDENTITY: '"Apple Distribution"',
      DEVELOPMENT_TEAM: '"$(MOVO_TEAM)"', CURRENT_PROJECT_VERSION: '"$(MOVO_BUILD)"',
      PROVISIONING_PROFILE_SPECIFIER: watch ? '"$(MOVO_WATCH_PROFILE)"' : '"$(MOVO_APP_PROFILE)"',
    });
  }
}

// Without the option nothing is added to the distribution project.
function assemble(project, base, version, buildTarget, widgets = false) {
  configure(project, base, version, buildTarget);
  if (widgets) addWidgets(project, base, { extension: widget, group, release: true });
}

function prepare(temp, version, buildTarget, widgets = false) {
  checkRepository();
  const config = JSON.parse(fs.readFileSync('ios/App/App/capacitor.config.json'));
  const plugins = config.packageClassList;
  delete config.packageClassList;
  assert.deepEqual(config, require('../../capacitor.config.json'), 'Unexpected synchronized Capacitor config');
  assert(plugins.includes('AppAttestPlugin') && plugins.includes('NativePurchasesPlugin'));
  const swift = fs.readFileSync('ios/App/CapApp-SPM/Package.swift', 'utf8');
  assert(swift.includes('.package(url: "' + location + '", exact: "8.6.0")')
    && swift.includes('.product(name: "CapgoCapacitorAppAttest"'), 'Review Swift package pins and App Attest plugin');

  const work = path.join(temp, 'movo-native');
  fs.mkdirSync(work, { mode: 0o700 });
  fs.cpSync('ios', path.join(work, 'ios'), { recursive: true });
  fs.symlinkSync(path.resolve('node_modules'), path.join(work, 'node_modules'), 'dir');
  const file = path.join(work, projectPath, 'project.pbxproj');
  const project = xcode.project(file);
  project.parseSync();
  assemble(project, path.join(work, 'ios/App'), version, buildTarget, widgets);
  fs.writeFileSync(file, project.writeSync());
  const folder = path.join(work, projectPath, 'project.xcworkspace/xcshareddata/swiftpm');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'Package.resolved'), JSON.stringify({ version: 2, pins: [
    { identity: 'capacitor-swift-pm', kind: 'remoteSourceControl', location, state: { revision, version: '8.6.0' } },
  ] }));
}

if (require.main === module) prepare(process.env.RUNNER_TEMP, process.env.VERSION, process.env.MOVO_BUILD_TARGET, widgetsSelected(process.env));
module.exports = { configure, assemble, prepare };
