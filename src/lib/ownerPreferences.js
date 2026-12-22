import {sanitizeNativePreferenceCache} from './nativeAutomationKey';
import {cloudSafePreferences} from './prefsMerge';
import {isSealedFinance,sealFinance,unsealFinance} from './financeVault';

// Provenance is separate from encryption. Never infer an owner from legacy
// device preferences or merge guest financial lists into a signed-in account.
export const LEGACY_PREFERENCES = 'movo.preferences.v3';
export const PREFERENCE_RECOVERY = 'movo.preferences.recovery.v1';
const RECOVERY_PENDING = 'movo.preferences.recovery.pending.v1';
const DEVICE = 'movo.preferences.device.v1';
const STICKERS = 'movo.customStickers.v1';
const DEVICE_KEYS = new Set([
  'theme', 'glass', 'clarity', 'depth', 'sceneryVisibility', 'accent', 'customColor',
  'navAccent', 'showBalance', 'showBalanceAfterTransaction', 'compact',
  'fontStyle', 'fontSize', 'categoryColors', 'iconColors', 'language',
  'country', 'currency', 'onboarded', 'tutorialSeen', 'planWelcomeSeen',
]);
const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
const deviceSettings = value => Object.fromEntries(Object.entries(object(value) ? value : {})
  .filter(([key]) => DEVICE_KEYS.has(key)));
export function preferenceScopeKey(ownerId) {
  if (ownerId === null) return 'movo.preferences.scope.v1.guest';
  if (typeof ownerId !== 'string' || !ownerId || ownerId.length > 128 || /[\x00-\x1f]/.test(ownerId))
    throw new Error('invalid_preference_owner');
  return 'movo.preferences.scope.v1.owner:' + encodeURIComponent(ownerId);
}
function writeVerified(storage, key, value) {
  const raw = JSON.stringify(value);
  storage.setItem(key, raw);
  if (storage.getItem(key) !== raw) throw new Error('preference_write_unverified');
}
export function hasUnassignedPreferences(storage = localStorage) {
  try { return storage.getItem(RECOVERY_PENDING) === 'true'; } catch { return false; }
}
// A reset is not permission to erase another scope or unassigned recovery data.
export function preservePreferenceCopy(key, ownerId) {
  if (key === PREFERENCE_RECOVERY || key === RECOVERY_PENDING) return true;
  return key.startsWith('movo.preferences.scope.v1.') && key !== preferenceScopeKey(ownerId);
}
function preserveUnassigned(storage) {
  const raw = storage.getItem(LEGACY_PREFERENCES);
  const stickers = storage.getItem(STICKERS);
  if (!raw && (!stickers || stickers === '[]')) return;
  let prefs;
  try { prefs = JSON.parse(raw); } catch { prefs = null; }
  if (object(prefs) && Object.keys(prefs).every(key => DEVICE_KEYS.has(key) || key === 'glassEffect')
    && (!stickers || stickers === '[]' || storage.getItem(DEVICE))) return;
  const backup = storage.getItem(PREFERENCE_RECOVERY);
  const entries = backup ? JSON.parse(backup) : [];
  if (!Array.isArray(entries)) throw new Error('preference_recovery_invalid');
  if (!entries.some(entry => entry.preferences === raw && entry.stickers === stickers)) {
    writeVerified(storage, PREFERENCE_RECOVERY, [...entries, { preferences: raw, stickers }]);
  }
  writeVerified(storage, RECOVERY_PENDING, true);
  // Only rewrite the ambiguous working key after its exact original is durable.
  writeVerified(storage, LEGACY_PREFERENCES, deviceSettings(prefs));
}
function copyFor(key,ownerId,storage){
  const raw=storage.getItem(key);
  if(raw===null)return null;
  const parsed=JSON.parse(raw);
  const value=isSealedFinance(parsed)?unsealFinance(parsed,key):parsed;
  const legacy=value?.sync;
  if(legacy&&(!ownerId||!object(legacy.base)||typeof legacy.updatedAt!=='string'||!legacy.updatedAt)){
    throw Error('preference_sync_scope_invalid');
  }
  // Older owners saved the verified revision but had a clipped artwork list.
  // Never infer removals from that partial list.
  const sync=value?.confirmed||(legacy?{base:legacy.base,stamp:legacy.updatedAt,stickerIds:[]}:undefined);
  if(!object(value)||value.version!==1||value.ownerId!==ownerId||!object(value.prefs)||
    !Array.isArray(value.stickers)||(value.removed!==undefined&&(!Array.isArray(value.removed)||
      !value.removed.every(id=>typeof id==='string')))||(sync!==undefined&&(!object(sync)||
      (sync.base!==null&&!object(sync.base))||!Array.isArray(sync.stickerIds)||
      !sync.stickerIds.every(id=>typeof id==='string')||(sync.stamp!=null&&typeof sync.stamp!=='string'))))
    throw Error('preference_scope_invalid');
  if(legacy){
    delete value.sync;
    value.confirmed=sync;
  }
  return value;
}

// Keep the verified base, pending local settings, and the sticker deletion
// journal in the same atomic write. Legacy scopes remain readable on upgrade.
function protectedScope(value){
  // An old acknowledgement can outlive the upgrade that separated device
  // credentials. Apply the same rules on read, acknowledgement and artwork-only writes.
  if(!value)return value;
  const saved={...value,prefs:sanitizeNativePreferenceCache(value.prefs)};
  if(value.confirmed?.base) saved.confirmed={...value.confirmed,base:cloudSafePreferences(value.confirmed.base)};
  return saved;
}
function persist(key,raw,storage){
  const value=protectedScope(raw);
  if(value.ownerId===null){writeVerified(storage,key,value);return;}
  const sealed=sealFinance(value,key);
  unsealFinance(sealed,key);
  writeVerified(storage,key,sealed);
}

export function readPreferenceScope(defaults, ownerId, storage = localStorage) {
  preserveUnassigned(storage);
  const device = JSON.parse(storage.getItem(DEVICE) || storage.getItem(LEGACY_PREFERENCES) || '{}');
  const value = protectedScope(copyFor(preferenceScopeKey(ownerId),ownerId,storage));
  const stored = value?.prefs || {};
  const prefs = { ...defaults, ...deviceSettings(device), ...stored };
  if ('homeHero' in defaults && !stored.homeHeroDefaultNone) {
    prefs.homeHero = !stored.homeHero || stored.homeHero === 'auto' ? 'plain' : stored.homeHero;
    prefs.homeHeroDefaultNone = true;
  }
  return { prefs, stickers: value?.stickers || [],
    ...(value?.confirmed?{confirmed:value.confirmed}:{}),
    ...(value?.confirmed?.base&&value.confirmed.stamp?{sync:{base:value.confirmed.base,updatedAt:value.confirmed.stamp}}:{}),...(value?.removed?.length?{removed:value.removed}:{}) };
}

export function savePreferenceScope(ownerId, prefs, stickers, storage = localStorage, confirmed) {
  preserveUnassigned(storage);
  const key = preferenceScopeKey(ownerId);
  const previous = copyFor(key,ownerId,storage);
  const state=confirmed||previous?.confirmed;
  const known=state?new Set(state.stickerIds):null;
  const removed=(previous?.removed||[]).filter(id=>!confirmed||known.has(id));
  const next=protectedScope({version:1,ownerId,prefs,stickers,...(state?{confirmed:state}:{}),...(removed.length?{removed}:{})});
  if(!previous||JSON.stringify(next)!==JSON.stringify(previous)||
    (ownerId!==null&&!isSealedFinance(JSON.parse(storage.getItem(key)))))persist(key,next,storage);
  writeVerified(storage, DEVICE, deviceSettings(prefs));
  // Compatibility key is appearance/setup only, never another owner's finance.
  writeVerified(storage, LEGACY_PREFERENCES, deviceSettings(prefs));
}

export function persistOwnerArtwork(ownerId,stickers,removeId,storage=localStorage) {
  const key=preferenceScopeKey(ownerId);
  const previous=copyFor(key,ownerId,storage)||{version:1,ownerId,prefs:{},stickers:[]};
  const removed=new Set(previous.removed||[]);
  if(removeId)removed.add(removeId);
  for(const row of stickers)removed.delete(row.id);
  // No writes to any global artwork key. A failed local commit must not
  // propagate an empty artwork list or acknowledge the change in the UI.
  persist(key,{...previous,stickers,removed:[...removed]},storage);
  return [...removed];
}

// Update the durable pair immediately after a verified cloud read/CAS. This
// contains cloud-safe preferences only; no access or refresh credentials.
export function saveAcknowledgedPreferenceScope(ownerId,prefs,stickers,base,updatedAt,storage=localStorage,stickerIds=[]) {
  if(!ownerId||!object(base)||typeof updatedAt!=='string'||!updatedAt)
    throw new Error('preference_sync_scope_invalid');
  savePreferenceScope(ownerId,prefs,stickers,storage,{base,stamp:updatedAt,stickerIds});
}
