const fs = require('fs');
const path = require('path');
const fromRoot = p => fs.readFileSync(path.join(process.cwd(), p), 'utf8');

test('native startup does not restore Supabase auth keys into localStorage', () => {
  const js = fromRoot('src/lib/native.js');
  expect(js).toMatch(/const KEEP = \/\^movo/);
  expect(js).not.toMatch(/const KEEP = \/\^\(movo\\\.\|sb-/);
});
test('Supabase uses a native Keychain/Keystore storage adapter on native platforms', () => {
  const js = fromRoot('src/lib/supabaseClient.js');
  expect(js).toContain('storage: nativeSecureAuthStorage');
  expect(js).toContain("flowType: 'pkce'");
});
test('iOS Keychain and Android Keystore protect refresh tokens at rest', () => {
  expect(fromRoot('ios/App/App/MovoNativePlugin.swift')).toContain('kSecAttrAccessibleWhenUnlockedThisDeviceOnly');
  const android = fromRoot('android/app/src/main/java/com/nasrinai/movo/MovoNativePlugin.java');
  expect(android).toContain('AndroidKeyStore');
  expect(android).toContain('AES/GCM/NoPadding');
  expect(android).not.toContain('MODE_WORLD_READABLE');
});
test('native app switcher previews and Android device backups are protected', () => {
  expect(fromRoot('ios/App/App/SceneDelegate.swift')).toContain('sceneWillResignActive');
  // Screenshots are allowed while MOVO is in use (owner, 2026-11-12); the recent-apps preview stays covered.
  const activity = fromRoot('android/app/src/main/java/com/nasrinai/movo/MainActivity.java');
  expect(activity).toContain('setRecentsScreenshotEnabled(false)');
  expect(activity).toMatch(/onPause\(\) \{[\s\S]*?addFlags\(WindowManager\.LayoutParams\.FLAG_SECURE\)[\s\S]*?super\.onPause\(\)/);
  expect(activity).toMatch(/onResume\(\) \{[\s\S]*?clearFlags\(WindowManager\.LayoutParams\.FLAG_SECURE\)/);
  const onCreate = activity.slice(activity.indexOf('onCreate('), activity.indexOf('onPause('));
  expect(onCreate).not.toMatch(/addFlags\(WindowManager\.LayoutParams\.FLAG_SECURE\)/);
  expect(fromRoot('android/app/src/main/AndroidManifest.xml')).toContain('android:allowBackup="false"');
  expect(fromRoot('android/app/src/main/res/xml/data_extraction_rules.xml')).toContain('<device-transfer>');
});
test('vulnerability disclosure has a publicly deployable security.txt', () => {
  const txt = fromRoot('public/.well-known/security.txt');
  expect(txt).toContain('mailto:support@nasrinai.com');
  expect(txt).toContain('Expires:');
  expect(txt).toContain('Canonical: https://movo.nasrinai.com/.well-known/security.txt');
});

test('phone-automation device keys cannot be mirrored into native preferences', () => {
  const source = fromRoot('src/App.js');
  expect(source).toContain('savePreferenceScope(preferenceOwner, sanitizeNativePreferenceCache(prefsRef.current), getCustomStickers(),localStorage,prefsSync.current.confirmed)');
  expect(source).toContain('savePreferenceScope(previousOwner, sanitizeNativePreferenceCache(previous.prefs)');
  expect(source).toContain('saveAcknowledgedPreferenceScope(userId,sanitizeNativePreferenceCache(next),snapshot.oversize?getCustomStickers():images,');
  expect(source).toContain('const clean=sanitizeNativePreferenceCache(merged)');
  expect(source).toContain('saveAcknowledgedPreferenceScope(owner,clean,art,remote.base,remote.stamp,localStorage,remote.stickerIds)');
  expect(source).toContain('savePreferenceScope(owner,clean,art,localStorage,checkpointFor(remote))');
  const owner=fromRoot('src/lib/ownerPreferences.js');
  expect(owner).toContain('prefs:sanitizeNativePreferenceCache(value.prefs)');
  expect(owner).toContain('base:cloudSafePreferences(value.confirmed.base)');
  expect(source).toContain('saveNativeAutomationKey');
  const vault = fromRoot('src/lib/nativeAutomationKey.js');
  expect(vault).toContain('delete clone.autoLogKey');
  expect(vault).toContain("MovoNative.secureSet({ key: VAULT_KEY, value: activeKey })");
  expect(fromRoot('ios/App/App/MovoNativePlugin.swift')).toContain('movo-autolog-key');
  expect(fromRoot('android/app/src/main/java/com/nasrinai/movo/MovoNativePlugin.java')).toContain('movo-autolog-key');
});


test('native finance snapshots use a device-only Keychain/Keystore wrapped key', () => {
  const swift = fromRoot('ios/App/App/MovoNativePlugin.swift');
  const java = fromRoot('android/app/src/main/java/com/nasrinai/movo/MovoNativePlugin.java');
  expect(swift).toContain('movo-finance-vault-key-v1');
  expect(java).toContain('movo-finance-vault-key-v1');
  const vault = fromRoot('src/lib/nativeFinanceVault.js');
  expect(vault).toContain('AES-GCM');
  expect(vault).toContain('additionalData');
  expect(vault).toContain('snapshot verification failed');
  expect(vault).not.toContain('localStorage.setItem');
  expect(vault).not.toContain('Preferences.set');
});

test('financial list cache ciphertext is never restored into native Preferences and keys have narrow vault allowlists', () => {
  const native = fromRoot('src/lib/native.js');
  expect(native).toContain('readCache\\.v1:');
  const java = fromRoot('android/app/src/main/java/com/nasrinai/movo/MovoNativePlugin.java');
  const swift = fromRoot('ios/App/App/MovoNativePlugin.swift');
  expect(java).toContain('key.equals("movo-finance-cache-key-v1")');
  expect(swift).toContain('key == "movo-finance-cache-key-v1"');
  expect(fromRoot('src/lib/offlineReadCache.js')).toContain('encryptFinancialCache');
  expect(fromRoot('src/lib/financeCacheCrypto.js')).toContain("name: 'AES-GCM'");
});
test('slow Keychain and Face ID answers cannot hold up the native header and tab bar', () => {
  // Capacitor runs every plugin call on one serial queue. A call that waits for another process there froze both bars.
  const swift = fromRoot('ios/App/App/MovoNativePlugin.swift');
  expect(swift).toContain('private let deviceQueue = DispatchQueue(label:');
  const methods = swift.split(/\n(?= {4}(?:@objc )?(?:private )?func )/).slice(1);
  const waits = methods.filter(m => /SecItem\w+\(|canEvaluatePolicy|storedReferralDevice\(\)/.test(m));
  expect(waits.length).toBeGreaterThanOrEqual(6);
  waits.forEach(m => expect(m).toMatch(/^ {4}private func /));
  for (const [name, worker] of [['secureGet', 'readSecure'], ['secureSet', 'writeSecure'], ['secureRemove', 'deleteSecure'],
    ['referralDevice', 'readReferralDevice'], ['biometricStatus', 'readBiometricStatus'],
    ['authenticateDeviceOwner', 'verifyDeviceOwner']]) {
    expect(swift).toContain(`@objc func ${name}(_ call: CAPPluginCall) { deviceQueue.async { self.${worker}(call) } }`);
  }
});
