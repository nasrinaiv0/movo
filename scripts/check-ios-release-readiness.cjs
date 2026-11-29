'use strict';

/**
 * MOVO iOS release contract — static, secret-free checks on source-controlled
 * packaging. These are necessary gates, not proof of Apple signing or approval.
 * Runs before both unsigned macOS CI and signed Codemagic archives.
 */
const fs = require('node:fs');
const path = require('node:path');

const BUNDLE_ID = 'com.nasrinai.movo';

function assert(condition, description) {
  if (!condition) throw new Error('ios_release_gate: ' + description);
}

function checkReleaseContract({ capacitor, project, info, icon, codemagic }) {
  assert(capacitor && typeof capacitor === 'object', 'Capacitor config missing');
  assert(capacitor.appId === BUNDLE_ID, 'Capacitor bundle ID changed');
  assert(capacitor.appName === 'MOVO', 'Capacitor app name changed');
  assert(capacitor.webDir === 'build', 'native bundled web directory changed');
  assert(!capacitor.server?.url, 'remote web server URL is forbidden in the release app');
  assert(capacitor.plugins?.NativePurchases?.autoFinishTransactions === false,
    'StoreKit transactions must be finished only after server verification');

  assert(typeof project === 'string' && typeof info === 'string', 'native project missing');
  const buildSettings = [...project.matchAll(/buildSettings = \{([\s\S]*?)^\s*\};/gm)]
    .map(match => match[1]);
  const phoneSettings = buildSettings.filter(settings => /(?:^|\n)\s*INFOPLIST_FILE = App\/Info\.plist;/.test(settings));
  const setting = (settings, key) => settings.match(new RegExp('(?:^|\\n)\\s*' + key + '\\s*=\\s*([^;]+);'))?.[1].trim();
  assert(phoneSettings.length === 2 && phoneSettings.every(settings => setting(settings, 'PRODUCT_BUNDLE_IDENTIFIER') === BUNDLE_ID),
    'Xcode bundle IDs must be identical for iPhone Debug and Release');
  assert(phoneSettings.every(settings => /^[1-9]\d*$/.test(setting(settings, 'CURRENT_PROJECT_VERSION') || '')),
    'Xcode build number must be positive for both iPhone configurations');
  assert(phoneSettings.every(settings => /^\d+(?:\.\d+){1,2}$/.test(setting(settings, 'MARKETING_VERSION') || '')),
    'Xcode marketing version must be a valid dotted version');
  assert(phoneSettings.every(settings => setting(settings, 'TARGETED_DEVICE_FAMILY') === '"1,2"'),
    'MOVO must support both iPhone and iPad');
  assert(phoneSettings.every(settings => setting(settings, 'ASSETCATALOG_COMPILER_APPICON_NAME') === 'AppIcon'),
    'AppIcon asset is not selected in Xcode');

  const watchSettings = buildSettings.filter(settings => setting(settings, 'SDKROOT') === 'watchos');
  assert(watchSettings.length === 2 && watchSettings.every(settings =>
    setting(settings, 'PRODUCT_BUNDLE_IDENTIFIER') === BUNDLE_ID + '.watchkitapp'
    && setting(settings, 'INFOPLIST_KEY_WKCompanionAppBundleIdentifier') === BUNDLE_ID
    && setting(settings, 'TARGETED_DEVICE_FAMILY') === '4'),
  'Xcode Watch bundle IDs and iPhone companion must match for Watch Debug and Release');

  for (const key of ['NSCameraUsageDescription', 'NSMicrophoneUsageDescription',
      'NSPhotoLibraryUsageDescription', 'NSFaceIDUsageDescription']) {
    assert(info.includes('<key>' + key + '</key>'), key + ' missing from Info.plist');
  }
  assert(info.includes('<string>MOVO</string>'), 'App display name is missing');
  assert(info.includes('<string>movo</string>'), 'Native callback URL scheme is missing');
  for (const key of ['UISupportedInterfaceOrientations', 'UISupportedInterfaceOrientations~ipad']) {
    const orientations = info.match(new RegExp('<key>' + key + '</key>\\s*<array>([\\s\\S]*?)</array>'))?.[1] || '';
    assert(['Portrait', 'LandscapeLeft', 'LandscapeRight'].every(value => orientations.includes('UIInterfaceOrientation' + value)),
      'Portrait and landscape must be supported for ' + key);
  }
  assert(icon && icon.images && icon.images.some(image => image.platform === 'ios'
    && image.size === '1024x1024' && image.filename),
  'Universal 1024×1024 App Store icon asset missing');

  // Scope the signed pipeline gate to its named workflow: a seasonal artifact
  // workflow must never satisfy missing TestFlight commands or publishing.
  const workflowLines = typeof codemagic === 'string' ? codemagic.split(/\r?\n/) : [];
  const testflightStart = workflowLines.findIndex(line => /^ {2}ios-testflight:\s*$/.test(line));
  const testflightEnd = workflowLines.findIndex((line, i) => i > testflightStart && /^ {2}[\w-]+:\s*$/.test(line));
  const testflight = testflightStart < 0 ? '' : workflowLines.slice(testflightStart + 1, testflightEnd < 0 ? undefined : testflightEnd).join('\n');
  assert(testflight.includes('ios_signing:')
    && testflight.includes('distribution_type: app_store')
    && testflight.includes('app_store_connect:')
    && testflight.includes('submit_to_testflight: true')
    && testflight.includes('xcode-project build-ipa')
    && /^[ \t]*(?:script:[ \t]*)?(?:npx[ \t]+--yes[ \t]+)?npm(?:@\d+(?:\.\d+)+)?[ \t]+ci[ \t]*$/m.test(testflight),
  'Signed TestFlight pipeline is missing or not reproducible');
  return true;
}

function checkRepository(root = path.resolve(__dirname, '..')) {
  const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
  checkReleaseContract({
    capacitor: JSON.parse(read('capacitor.config.json')),
    project: read('ios/App/App.xcodeproj/project.pbxproj'),
    info: read('ios/App/App/Info.plist'),
    icon: JSON.parse(read('ios/App/App/Assets.xcassets/AppIcon.appiconset/Contents.json')),
    codemagic: read('codemagic.yaml'),
  });
  const iconFiles = JSON.parse(read('ios/App/App/Assets.xcassets/AppIcon.appiconset/Contents.json')).images;
  for (const { filename } of iconFiles) {
    const iconPath = path.join(root, 'ios/App/App/Assets.xcassets/AppIcon.appiconset', filename || '');
    assert(filename && fs.existsSync(iconPath),
      'iOS App Store icon file is missing: ' + String(filename));
    const png = fs.readFileSync(iconPath);
    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    assert(png.length >= 26 && png.subarray(0, 8).equals(signature)
      && png.readUInt32BE(16) === 1024 && png.readUInt32BE(20) === 1024
      && png[25] === 2, 'App Store icon must be an opaque 1024x1024 RGB PNG');
  }
  return true;
}

if (require.main === module) {
  try {
    checkRepository();
    process.stdout.write('MOVO iOS source release contract: PASS (signing, privacy disclosures and device QA still required)\n');
  } catch (error) {
    process.stderr.write(String(error.message) + '\n');
    process.exitCode = 1;
  }
}

module.exports = { BUNDLE_ID, checkReleaseContract, checkRepository };
