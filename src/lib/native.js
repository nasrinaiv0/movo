import { widgetRoute } from '../companion/widgets/routes';
import { registerPlugin } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Preferences } from '@capacitor/preferences';
import { LocalNotifications } from '@capacitor/local-notifications';
import { isNativeApp, nativePlatform } from './platform';
import { NATIVE_ICON_NAMES } from './appIcons';

/*
 * iOS app services. Every function here is a no-op (or returns the web answer) outside the app, so the website
 * behaves exactly as before. MovoNative is MOVO's own Swift plugin (ios/App/App/MovoNativePlugin.swift).
 */
export const MovoNative = registerPlugin('MovoNative');
export const AUTH_CALLBACK = 'movo://auth-callback';
export const AUTH_TEST_CALLBACK = 'movo-authcheck://auth-callback';

/**
 * Production and isolated Android Auth Test have different Keystore/PKCE
 * scopes. Never let both app packages request the same browser return link.
 * Capacitor App.getInfo() returns the installed package ID, not a JS build flag.
 */
export function callbackForAndroidPackage(packageId) {
  if (packageId === 'com.nasrinai.movo') return AUTH_CALLBACK;
  if (packageId === 'com.nasrinai.movo.authcheck') return AUTH_TEST_CALLBACK;
  throw new Error('android_auth_app_identity_unavailable');
}
export async function getNativeAuthCallback() {
  if (nativePlatform() !== 'android') return AUTH_CALLBACK;
  try {
    const { id } = await CapApp.getInfo();
    return callbackForAndroidPackage(id);
  } catch {
    // Do not accidentally launch an Auth Test sign-in via the Play callback.
    throw new Error('android_auth_app_identity_unavailable');
  }
}

/* ---------- Non-secret local preferences only. Auth tokens are in native Keychain/Keystore. ---------- */
// Financial read caches migrate from legacy Preferences to AES-GCM, never mirror back as plaintext.
const KEEP = /^movo\.(?!lock\.|readCache\.v1:|chatHistory\.v1:)/;
const LEGACY_FINANCE = /^movo\.(?:local\.accounts\.v1$|local\.transactions\.v1$|offline\.workspace\.v2\.)/;
// Do not restore legacy plaintext wallet/workspace keys by generic mirroring.
// financeVault handles them as a verified, encrypted migration before App mounts.
const RESTORE = /^movo\.(?!lock\.|readCache\.v1:|chatHistory\.v1:|finance\.sealed\.v1:|finance\.recovery\.v[12]:)/;
let mirrored = false;

/** Before the app renders: restore MOVO keys missing from localStorage, then mirror every later write. */
export async function restoreNativeStorage(storage = typeof window !== 'undefined' ? window.localStorage : null) {
  if (!isNativeApp() || !storage || mirrored) return;
  mirrored = true;
  try {
    const { keys } = await Preferences.keys();
    for (const key of keys) {
      if (!RESTORE.test(key) || LEGACY_FINANCE.test(key) || storage.getItem(key) !== null) continue;
      const { value } = await Preferences.get({ key });
      if (value !== null && value !== undefined) storage.setItem(key, value);
    }
  } catch { /* the web copy stays the working copy */ }
  const proto = Object.getPrototypeOf(storage);
  const { setItem, removeItem, clear } = proto;
  proto.setItem = function mirroredSet(key, value) {
    setItem.call(this, key, value);
    if (this === storage && KEEP.test(String(key)) && !LEGACY_FINANCE.test(String(key)))
      Preferences.set({ key: String(key), value: String(value) }).catch(() => {});
  };
  proto.removeItem = function mirroredRemove(key) {
    removeItem.call(this, key);
    if (this === storage && KEEP.test(String(key)) && !LEGACY_FINANCE.test(String(key)))
      Preferences.remove({ key: String(key) }).catch(() => {});
  };
  proto.clear = function mirroredClear() {
    clear.call(this);
    if (this === storage) Preferences.clear().catch(() => {});
  };
}

/** Await removal of the native mirror before reporting device cleanup complete. */
export async function clearNativeMovoPreferences() {
  if (!isNativeApp()) return;
  const { keys } = await Preferences.keys();
  await Promise.all(keys.filter(key => KEEP.test(key)).map(key => Preferences.remove({ key })));
}

/* ---------- Links: movo://auth-callback (sign-in return) and movo://log?… (payment links) ---------- */

/*
 * The only links MOVO accepts: scheme://route, an optional "/", then an optional ?query and #fragment.
 * Matched by hand, never with `new URL()`: Android WebViews older than Chromium 130 do not read the host of a
 * custom-scheme URL (they report hostname "" and pathname "//auth-callback"), so the URL parser made every Google
 * or email-link return look invalid on those phones and sign-in silently stopped after the account was chosen.
 * The pattern leaves no room for user info, a port, another host or a path.
 */
// The watch sends one of these fixed words and nothing else. Quick Log keeps its original link without a path.
export const WEAR_ACTIONS = ['quickLog', 'income', 'bills', 'ask'];
const WEAR_LINK = /^movo:\/\/wear-log\/(income|bills|ask)$/;

const APP_LINK = /^(movo|movo-authcheck):\/\/(auth-callback|log|friend|wear-log)\/?(?:\?([^#]*))?(?:#(.*))?$/;

/** Parse a movo:// URL into what the app should do with it. Pure, so it is unit-tested. */
export function readAppUrl(url) {
  // Custom-scheme links may be sent by other installed apps. Only process the
  // exact callbacks we register, with no userinfo/port/path or ambiguous codes.
  if (typeof url !== 'string' || url.length > 4096 || /[\x00-\x1F\x7F]/.test(url)) return null;
  // Schemes are case-insensitive (iOS opens MOVO://… too); routes are not.
  const normalized = url.replace(/^[A-Za-z-]+(?=:\/\/)/, scheme => scheme.toLowerCase());
  if (normalized.startsWith('movo://widget/')) return widgetRoute(normalized);
  const wear = WEAR_LINK.exec(normalized);
  if (wear) return { kind: 'wear', action: wear[1] };
  const match = APP_LINK.exec(normalized);
  if (!match) return null;
  const parsed = { protocol: `${match[1]}:`, hostname: match[2], hash: match[4] || '' };
  const params = new URLSearchParams(match[3] || '');
  const hash = new URLSearchParams(parsed.hash);
  if (parsed.hostname === 'auth-callback') {
    const codes = params.getAll('code');
    if (codes.length > 1 || hash.has('code') || params.has('access_token') || params.has('refresh_token')
      || codes.some(code => !code || code.length > 2048 || /[\x00-\x1F\x7F]/.test(code))) return null;
    const error = params.get('error_description') || params.get('error') || hash.get('error_description') || hash.get('error');
    return { kind: 'auth', code: error ? '' : (codes[0] || ''), error: error || '' };
  }
  if (parsed.hostname === 'friend' && !parsed.hash) {
    const [token] = params.getAll('invite');
    if ([...params].length === 1 && /^[A-Za-z0-9_-]{43}$/.test(token || '')) return { kind: 'friend', token };
    return null;
  }
  if (parsed.hostname === 'log' && parsed.protocol === 'movo:' && !parsed.hash) {
    return { kind: 'log', hash: `#/log?${params.toString()}` };
  }
  // Public deep links can only open a blank phone form or a page. Never auto-write.
  if (parsed.hostname === 'wear-log' && parsed.protocol === 'movo:' && !match[3] && !parsed.hash) {
    return { kind: 'wear', action: 'quickLog' };
  }
  return null;
}

/** Deliver native links without navigating the WebView or exposing payments in browser history. */
export function listenForAppUrls({ onAuth, onFriend, onLog, onWear, onWidget } = {}) {
  if (!isNativeApp()) return () => {};
  let active = true;
  let lastAuthCode = null, lastWidget = null;
  let logOpened = false, launchLog = null, expiry;
  const handle = ({ url }, launch = false) => {
    if (!active) return;
    const link = readAppUrl(url);
    if (!link) return;
    if (link.kind === 'auth') {
      // Android singleTask already clears the Custom Tab during a deep-link return.
      // Browser.close() here can reopen the last OAuth page or strand the browser
      // controller in @capacitor/browser 8.0.5. iOS still needs an explicit close.
      // A callback can arrive through both appUrlOpen and getLaunchUrl; exchange
      // each one-time PKCE code at most once without persisting or logging it.
      if (link.code && link.code === lastAuthCode) return;
      if (link.code) lastAuthCode = link.code;
      if (nativePlatform() !== 'android') Browser.close().catch(() => {});
      onAuth?.(link);
    }
    if (link.kind === 'log') {
      // Capacitor can report the same cold start through both channels, in either order.
      // A delayed launch result must never replace a newer open event.
      if (launch) {
        if (logOpened) return;
        launchLog = link.hash;
        expiry = setTimeout(() => { launchLog = null; }, 2000);
      } else {
        logOpened = true;
        const duplicate = launchLog === link.hash;
        launchLog = null;
        if (duplicate) return;
      }
      onLog?.(link.hash);
    }
    if (link.kind === 'widget') {
      const at=Date.now();
      if (lastWidget?.key===link.key && lastWidget.category===link.category && at-lastWidget.at<2000) return;
      lastWidget={key:link.key,category:link.category,setup:link.setup,at};
      onWidget?.(lastWidget);
    }
    if (link.kind === 'wear') onWear?.(link.action);
    if (link.kind === 'friend') onFriend?.(link.token);
  };
  const pending = CapApp.addListener('appUrlOpen', handle);
  CapApp.getLaunchUrl().then(launch => { if (launch?.url) handle(launch, true); }).catch(() => {});
  return () => {
    active = false;
    clearTimeout(expiry);
    launchLog = null;
    pending.then(h => h?.remove()).catch(() => {});
  };
}

/**
 * Apple Watch sends only one fixed word through WatchConnectivity, kept once.
 * Foreground / resume consumption never transfers financial data to the watch.
 */
export function listenForWearActions(onWear) {
  if (nativePlatform() !== 'ios') return () => {};
  let stopped = false;
  const consume = () => {
    MovoNative.consumeWearRequest().then(({ action }) => {
      if (!stopped && WEAR_ACTIONS.includes(action)) onWear?.(action);
    }).catch(() => {});
  };
  const listener = CapApp.addListener('resume', consume);
  consume();
  return () => {
    stopped = true;
    listener.then(handle => handle.remove()).catch(() => {});
  };
}

/** Open a sign-in page in the system browser sheet (Google refuses sign-in inside embedded web views). */
export async function openAuthBrowser(url) {
  try {
    // On Android this uses Chrome Custom Tabs, not a Google-blocked embedded
    // WebView. The Capacitor App plugin receives the exact return deep link.
    await Browser.open({ url, presentationStyle: 'popover' });
  } catch (cause) {
    if (nativePlatform() !== 'android') throw cause;
    // Do not display or log the provider URL or plugin exception: it may
    // contain transient OAuth state. The UI shows a safe device-specific fix.
    const error = new Error('android_auth_browser_unavailable');
    error.code = 'android_auth_browser_unavailable';
    throw error;
  }
}

/* ---------- Notifications ---------- */
let notifyPermission = 'default';

export async function refreshNativeNotifyPermission() {
  if (!isNativeApp()) return notifyPermission;
  try { const { display } = await LocalNotifications.checkPermissions(); notifyPermission = display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'default'; } catch { /* keep the last answer */ }
  return notifyPermission;
}
export const nativeNotifyPermission = () => notifyPermission;

export async function requestNativeNotify() {
  try { const { display } = await LocalNotifications.requestPermissions(); notifyPermission = display === 'granted' ? 'granted' : 'denied'; } catch { notifyPermission = 'denied'; }
  return notifyPermission;
}

/** A stable positive 31-bit id per tag, so a repeated alert replaces itself instead of stacking. */
export function notificationId(tag = '') {
  let h = 7;
  for (const ch of String(tag)) h = (h * 31 + ch.charCodeAt(0)) % 2147483647;
  return h || 1;
}

export async function showNativeNotification(title, body, tag) {
  if (notifyPermission !== 'granted') return false;
  try { await LocalNotifications.schedule({ notifications: [{ id: notificationId(tag || title), title, body }] }); return true; } catch { return false; }
}

/* ---------- Face ID / Touch ID ---------- */
export async function nativeBiometricStatus() {
  try { return await MovoNative.biometricStatus(); } catch { return { available: false, type: 'none' }; }
}
export async function nativeAuthenticateDeviceOwner(reason) {
  if (nativePlatform() !== 'ios') return false;
  try { return (await MovoNative.authenticateDeviceOwner({ reason })).success === true; } catch { return false; }
}
export async function nativeAuthenticate(reason) {
  try { const { success } = await MovoNative.authenticate({ reason }); return success === true; } catch { return false; }
}


// Keychain access for the automation device key lives in lib/nativeAutomationKey.js (one vault, key
// movo-autolog-key, allowlisted by MovoNativePlugin.swift); auth tokens in lib/nativeSecureAuthStorage.js.

/**
 * Native app: switch to a compiled icon (nativeIconName in lib/appIcons.js). `orKeep` names a second icon that may
 * stay if it is the one in use: the same icon with or without fireworks, which only the person switches.
 * Serialize calls so a later owner/entitlement reconciliation cannot be overtaken by an older request.
 */
export async function getNativeAppIconState() {
  if (!isNativeApp()) return { supported: false };
  try {
    const state = await MovoNative.getAppIconState();
    if (typeof state?.supported !== 'boolean') return null;
    const name = state.name;
    return { supported: state.supported, name: NATIVE_ICON_NAMES.includes(name) ? name : null };
  } catch { return null; } // Older native bridge or temporarily unavailable; preserve existing switch contract.
}
let iconSwitch = Promise.resolve(false);
export function setNativeAppIcon(name, orKeep) {
  if (!isNativeApp()) return Promise.resolve(false);
  iconSwitch = iconSwitch.then(async () => {
    try {
      const state = await getNativeAppIconState();
      if (state?.supported === false) return false;
      if (orKeep && state?.name === orKeep) return true;
      const result = await MovoNative.setAppIcon({ name: name || null });
      return result?.name === (name || 'default');
    } catch { return false; }
  });
  return iconSwitch;
}

/*
 * Android back button and back gesture (owner, 2026-11-12). MOVO handles them itself rather than relying on the web
 * view's history: `onBack()` closes the open sheet or returns to the previous screen and says whether it did; with
 * nothing left (Home, nothing open) the app moves to the background like other Android apps. No-op elsewhere.
 */
export function listenForAndroidBack(onBack) {
  if (nativePlatform() !== 'android') return () => {};
  let handle = null; let stopped = false;
  CapApp.addListener('backButton', () => {
    let handled = false;
    try { handled = onBack() === true; } catch { handled = false; }
    if (!handled) CapApp.minimizeApp().catch(() => CapApp.exitApp().catch(() => {}));
  }).then(h => { if (stopped) h.remove(); else handle = h; }).catch(() => {});
  return () => { stopped = true; handle?.remove?.(); };
}
