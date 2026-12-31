'use strict';

/**
 * MOVO iOS release contract — static, secret-free checks on source-controlled
 * packaging. These are necessary gates, not proof of Apple signing or approval.
 * Runs before both unsigned macOS CI and signed Codemagic archives.
 */
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const BUNDLE_ID = 'com.nasrinai.movo';

function assert(condition, description) {
  if (!condition) throw new Error('ios_release_gate: ' + description);
}

function checkReleaseContract({ capacitor, project, swift, info, icon, codemagic }) {
  assert(capacitor && typeof capacitor === 'object', 'Capacitor config missing');
  assert(capacitor.appId === BUNDLE_ID, 'Capacitor bundle ID changed');
  assert(capacitor.appName === 'MOVO', 'Capacitor app name changed');
  assert(capacitor.webDir === 'build', 'native bundled web directory changed');
  assert(!capacitor.server?.url, 'remote web server URL is forbidden in the release app');
  assert(capacitor.plugins?.NativePurchases?.autoFinishTransactions === false,
    'StoreKit transactions must be finished only after server verification');
  for (const [product, dependency] of [['CapgoCapacitorAppAttest', 'capacitor-app-attest'],
    ['CapgoNativePurchases', 'native-purchases']]) {
    assert(swift?.includes(`.package(name: "${product}", path: "../../../node_modules/@capgo/${dependency}")`)
      && swift.includes(`.product(name: "${product}", package: "${product}")`),
      `Missing Swift dependency or product for ${product}. Regenerate with Capacitor sync.`);
  }

  assert(typeof project === 'string' && typeof info === 'string', 'native project missing');
  const resources = project.match(/\/\* Begin PBXResourcesBuildPhase section \*\/([\s\S]*?)\/\* End PBXResourcesBuildPhase section \*\//)?.[1];
  const appResources = resources?.match(/\/\* Resources \*\/ = \{[\s\S]*?files = \(([^)]*)\)/)?.[1];
  const manifest = project.match(/(\w+) \/\* PrivacyInfo\.xcprivacy in Resources \*\/ = \{isa = PBXBuildFile;/)?.[1];
  assert(manifest && appResources?.split(',').filter(entry => entry.trim().split(/\s/)[0] === manifest).length === 1,
    'Expected exactly one PrivacyInfo.xcprivacy in app resources');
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
  const images = icon?.images;
  assert(Array.isArray(images) && images.length === 2
    && images.every(image => image?.platform === 'ios' && image.idiom === 'universal' && image.size === '1024x1024')
    && images.some(image => image.appearances === undefined && image.filename === 'AppIcon-512@2x.png')
    && images.some(image => image.filename === 'AppIcon-Dark.png' && Array.isArray(image.appearances)
      && image.appearances.length === 1 && image.appearances[0]?.appearance === 'luminosity'
      && image.appearances[0]?.value === 'dark'),
  'Expected separate universal 1024×1024 App Store and dark icon assets');

  // These checks intentionally accept the repository's canonical block-style YAML.
  // Reject missing/duplicate named blocks; never borrow evidence across workflows.
  const yamlLines = typeof codemagic === 'string' ? codemagic.split(/\r?\n/) : [];
  const namedBlock = (lines, indent, name) => {
    const header = ' '.repeat(indent) + name + ':';
    const matches = lines.map((line, i) => line.trimEnd() === header ? i : -1).filter(i => i >= 0);
    if (matches.length !== 1) return [];
    const start = matches[0];
    const end = lines.findIndex((line, i) => i > start && line.trim() && !line.trimStart().startsWith('#')
      && line.search(/\S/) <= indent);
    return lines.slice(start + 1, end < 0 ? undefined : end);
  };
  const exact = (lines, value) => lines.some(line => line.trim() === value);
  const commands = lines => lines.map(line => line.trim()).filter(line => !line.startsWith('#'));
  const workflowRoot = namedBlock(yamlLines, 0, 'workflows');

  const seasonal = namedBlock(workflowRoot, 2, 'ios-seasonal-artifact');
  const directKeys = lines => lines.filter(line => /^ {4}\S/.test(line) && !line.trimStart().startsWith('#'))
    .map(line => /^ {4}([a-z_]+):(?:\s|$)/.exec(line)?.[1] || '');
  const canonicalKeys = (lines, allowed) => {
    const keys = directKeys(lines);
    return keys.length > 0 && new Set(keys).size === keys.length && keys.every(key => allowed.includes(key));
  };
  const commonKeys = ['name','instance_type','max_build_duration','integrations','environment','scripts','artifacts'];
  const signed = lines => {
    const environment = namedBlock(lines, 4, 'environment');
    const signing = namedBlock(environment, 6, 'ios_signing');
    const integrations = namedBlock(lines, 4, 'integrations');
    const scripts = commands(namedBlock(lines, 4, 'scripts'));
    const compliance = scripts.indexOf('script: node scripts/check-store-compliance.cjs apple build');
    const toolchain = scripts.indexOf('script: python3 scripts/apple-release/release.py tools');
    const install = scripts.findIndex(line => /^(?:script:\s*)?(?:npx\s+--yes\s+)?npm(?:@\d+(?:\.\d+)+)?\s+ci$/.test(line));
    return exact(environment, "xcode: '27.3'")
      && exact(signing, 'distribution_type: app_store')
      && exact(signing, 'bundle_identifier: ' + BUNDLE_ID)
      && exact(integrations, 'app_store_connect: MOVO_ASC')
      && compliance >= 0 && install > compliance && toolchain > install
      && scripts.includes('node scripts/check-ios-release-readiness.cjs')
      && scripts.includes('script: node scripts/check-app-store-rights.cjs')
      && scripts.indexOf('script: xcode-project use-profiles') > toolchain
      && scripts.includes('script: xcode-project build-ipa --project "$XCODE_PROJECT" --scheme "$XCODE_SCHEME"')
      && exact(namedBlock(lines, 4, 'artifacts'), '- build/ios/ipa/*.ipa');
  };
  assert(workflowRoot.filter(line => /^  \S/.test(line)).length === 1 &&
    !yamlLines.some(line => /submit_to_testflight|^\s*publishing:/.test(line)),
    'Signed seasonal artifact pipeline must be the sole Codemagic workflow');

  // Seasonal signing is manual and artifact-only. A publish/trigger block,
  // including unexpected alternate key syntax, must fail the source gate.
  const seasonalScripts = commands(namedBlock(seasonal, 4, 'scripts'));
  const seasonalEnv = namedBlock(seasonal, 4, 'environment');
  const seasonalArtifacts = namedBlock(seasonal, 4, 'artifacts');
  const requiredSeasonalCommands = [
    'test "${CM_BRANCH:-}" = main',
    'test "$(git rev-parse HEAD)" = "${MOVO_BRANDING_REVIEWED_SHA:?Reviewed SHA required}"',
    'test -n "${BRANDING_SHA:?Approved artwork SHA required}"',
    'python3 scripts/app-icons/fetch-branding.py --sha "$BRANDING_SHA" --out /tmp/movo-branding-master.png',
    '/tmp/movo-branding-venv/bin/python scripts/app-icons/generate-branding.py --sha "$BRANDING_SHA" --master /tmp/movo-branding-master.png --out /tmp/movo-branding-assets',
  ];
  const commandPositions = requiredSeasonalCommands.map(command => seasonalScripts.indexOf(command));
  const installPosition = seasonalScripts.findIndex(line => /^(?:script:\s*)?(?:npx\s+--yes\s+)?npm(?:@\d+(?:\.\d+)+)?\s+ci$/.test(line));
  assert(canonicalKeys(seasonal, commonKeys)
    && signed(seasonal)
    && exact(namedBlock(seasonalEnv, 6, 'groups'), '- movo_branding_release')
    && commandPositions.every((position, i) => position >= 0 && (i === 0 || position > commandPositions[i - 1]))
    && installPosition > commandPositions[2]
    && exact(seasonalArtifacts, '- /tmp/movo-branding-assets/branding-provenance.json')
    && exact(seasonalArtifacts, '- /tmp/movo-branding-assets/store/*.png'),
  'Signed seasonal artifact pipeline is missing, not reproducible or permits automatic publication');
  return true;
}

function checkRepository(root = path.resolve(__dirname, '..')) {
  const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
  const icon = JSON.parse(read('ios/App/App/Assets.xcassets/AppIcon.appiconset/Contents.json'));
  checkReleaseContract({
    capacitor: JSON.parse(read('capacitor.config.json')),
    project: read('ios/App/App.xcodeproj/project.pbxproj'),
    swift: read('ios/App/CapApp-SPM/Package.swift'),
    info: read('ios/App/App/Info.plist'),
    icon,
    codemagic: read('codemagic.yaml'),
  });
  execFileSync('python3', [path.join(__dirname, 'apple-release/intent_metadata.py'), path.join(root, 'ios')]);
  const privacy = read('ios/App/App/PrivacyInfo.xcprivacy');
  assert(privacy.includes('<string>NSPrivacyAccessedAPICategoryUserDefaults</string>')
    && privacy.includes('<string>CA92.1</string>'), 'PrivacyInfo.xcprivacy must declare the app’s UserDefaults use');
  // What the cloud account stores (see section 2 of the Privacy Policy). Voice clips are not kept, so they are not listed.
  for (const type of ['Name', 'EmailAddress', 'UserID', 'OtherFinancialInfo', 'PurchaseHistory', 'PhotosorVideos',
    'EmailsOrTextMessages', 'OtherUserContent', 'DeviceID']) {
    assert(privacy.includes('<string>NSPrivacyCollectedDataType' + type + '</string>'), 'PrivacyInfo.xcprivacy must declare ' + type);
  }
  for (const { filename, appearances } of icon.images) {
    const iconPath = path.join(root, 'ios/App/App/Assets.xcassets/AppIcon.appiconset', filename || '');
    assert(filename && fs.existsSync(iconPath),
      'iOS App Store icon file is missing: ' + String(filename));
    const png = fs.readFileSync(iconPath);
    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    assert(png.length >= 26 && png.subarray(0, 8).equals(signature)
      && png.readUInt32BE(16) === 1024 && png.readUInt32BE(20) === 1024
      && png[25] === (appearances ? 6 : 2), appearances
        ? 'Dark icon must be a 1024x1024 RGBA PNG'
        : 'App Store icon must be an opaque 1024x1024 RGB PNG');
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
