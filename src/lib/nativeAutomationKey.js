/**
 * Phone-automation credential vault. The automation device key authorizes
 * transaction logging and therefore must not be copied with ordinary settings.
 *
 * On native platforms the key lives in the same device-only Keychain/Keystore
 * vault as auth. Web continues using existing local preferences until a
 * separate encrypted web-storage design is reviewed.
 */
import { Preferences } from '@capacitor/preferences';
import { MovoNative } from './native';
import { isNativeApp } from './platform';

const PREF = 'movo.preferences.v3';
const VAULT_KEY = 'movo-autolog-key';
const KEY_RE = /^[0-9a-f]{32,128}$/i;
let cached = '';
let ready = false;
let keys = null;
let currentOwner = '';
let pending = Promise.resolve();
const ownerKey = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const marker = 'owners-v1:';
function serialize(task) {
  const result = pending.then(task);
  pending = result.catch(() => {});
  return result;
}
export function selectAutomationOwner(owner) {
  currentOwner = ownerKey.test(owner) ? owner : '';
  if (keys) cached = keys[currentOwner] || '';
}

// Complete this one-way, encrypted migration before adding the second login.
// A failed write leaves the single-login setup untouched.
export function isolateAutomation(owner) {
  return serialize(async () => {
    if (!ready || !isNativeApp() || !ownerKey.test(owner) || owner !== currentOwner) throw new Error('automation_not_ready');
    if (keys) return;
    const initial = cached ? { [owner]:cached } : {};
    await MovoNative.secureSet({ key: VAULT_KEY, value:marker+JSON.stringify(initial) });
    keys = initial;
    selectAutomationOwner(currentOwner);
  });
}

const cleaned = value => {
  const clone = { ...value };
  delete clone.autoLogKey;
  return clone;
};

export function nativeAutomationKey() {
  return isNativeApp() && ready ? cached : '';
}
export function sanitizeNativePreferenceCache(prefs) {
  return isNativeApp() ? cleaned(prefs) : prefs;
}

/** Called after restoreNativeStorage but before React mounts on native devices. */
export async function restoreNativeAutomationKey(storage = typeof localStorage === 'undefined' ? null : localStorage) {
  if (!isNativeApp()) return;
  // Subsequent retries must not expose a previously activated token after a
  // failed cleanup or failed native-vault read.
  ready = false;
  cached = '';
  keys = null;
  if (!storage) throw new Error('native_automation_storage_unavailable');
  // A native vault failure MUST NOT cause use of a credential found in plaintext.
  const { value } = await MovoNative.secureGet({ key: VAULT_KEY });
  const raw = storage.getItem(PREF);
  let prefs = null;
  try {
    prefs = raw ? JSON.parse(raw) : null;
    if (prefs && (typeof prefs !== 'object' || Array.isArray(prefs))) prefs = null;
  } catch { /* corrupted preferences cannot authorize an automation key */ }
  if (typeof value === 'string' && value.startsWith(marker)) {
    try {
      const parsed = JSON.parse(value.slice(marker.length));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) ||
        Object.entries(parsed).some(([id, k]) => !ownerKey.test(id) || typeof k !== 'string' || !KEY_RE.test(k))) throw new Error();
      keys = parsed;
    } catch { throw new Error('automation_vault_invalid'); }
  }
  let activeKey = value && KEY_RE.test(value) ? value : '';
  if (!keys && !activeKey && prefs?.autoLogKey && KEY_RE.test(prefs.autoLogKey)) {
    // Write before removing old copies. A failed write preserves the old key
    // for a retry, but does not return it to app state.
    activeKey = prefs.autoLogKey;
    await MovoNative.secureSet({ key: VAULT_KEY, value: activeKey });
  }
  if (prefs && Object.prototype.hasOwnProperty.call(prefs, 'autoLogKey')) {
    const safe = JSON.stringify(cleaned(prefs));
    storage.setItem(PREF, safe);
    await Preferences.set({ key: PREF, value: safe });
  } else {
    // Old Capacitor Preferences can still contain a key even if localStorage
    // was cleaned in a previous interrupted migration.
    const old = await Preferences.get({ key: PREF });
    let oldPrefs;
    try { oldPrefs = old?.value ? JSON.parse(old.value) : null; } catch {}
    if (oldPrefs?.autoLogKey) {
      if (!keys && !activeKey && KEY_RE.test(oldPrefs.autoLogKey)) {
        activeKey = oldPrefs.autoLogKey;
        await MovoNative.secureSet({ key: VAULT_KEY, value: activeKey });
      }
      await Preferences.set({ key: PREF, value: JSON.stringify(cleaned(oldPrefs)) });
    }
  }
  cached = keys ? keys[currentOwner] || '' : activeKey;
  ready = true;
}

/** Returns only after native storage confirms the new device key is durable. */
export function saveNativeAutomationKey(value, owner = currentOwner) {
  return serialize(async () => {
    if (!keys) return saveSingleKey(value);
    if (!isNativeApp() || !ready || !ownerKey.test(owner) || owner !== currentOwner ||
      (value !== '' && !KEY_RE.test(value))) throw new Error('automation_owner_mismatch');
    const next = { ...keys };
    if (value) next[owner] = value;
    else delete next[owner];
    await MovoNative.secureSet({ key:VAULT_KEY, value:marker+JSON.stringify(next) });
    keys = next;
    selectAutomationOwner(currentOwner);
  });
}
async function saveSingleKey(value) {
  if (!isNativeApp()) throw new Error('native_automation_storage_native_only');
  if (value === '') {
    await MovoNative.secureRemove({ key: VAULT_KEY });
    cached = '';
    ready = true;
    return;
  }
  if (!KEY_RE.test(value)) throw new Error('invalid_automation_device_key');
  await MovoNative.secureSet({ key: VAULT_KEY, value });
  cached = value;
  ready = true;
}

