import { observeProtection } from './protection';
import { createClient } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabaseClient';
import { MovoNative, nativeAuthenticate } from '../../lib/native';
import { apiUrl, isNativeApp } from '../../lib/platform';
import { isolateAutomation } from '../../lib/nativeAutomationKey';
import { activeSession, addVerified, authorize, choose, encode, ownedDirectory, permitted,
  primaryKey, sealRenderer, serialized, validSession } from './record';

// Keep credentials out of React state, app settings, URL parameters and logs.
// The app's one long-lived client never adopts a foreign refresh token.
function isolated() {
  if (!isNativeApp()) throw new Error('native_only');
  return createClient(process.env.REACT_APP_SUPABASE_URL, process.env.REACT_APP_SUPABASE_ANON_KEY, {
    auth: { storageKey:'movo-transient-' + crypto.randomUUID(), persistSession:false,
      autoRefreshToken:false, detectSessionInUrl:false },
  });
}
function storageKey() {
  const reference = new URL(process.env.REACT_APP_SUPABASE_URL).hostname.split('.')[0];
  const key = 'sb-' + reference + '-auth-token';
  if (!isNativeApp() || !primaryKey.test(key) || key.length >= 128) throw new Error('native_only');
  return key;
}
async function read(owner) {
  const {value} = await MovoNative.secureGet({key:storageKey()});
  return ownedDirectory(value, owner);
}
const current = owner => serialized(() => read(owner));
function roster(d) {
  return {
    sponsor:d.owner, active:d.active, available:permitted(d),
    slots:d.slots.map(({id,session,label,biometric}) => ({id, label, biometric, signedIn:!!session})),
  };
}
export async function listProfiles(owner) { return roster(await current(owner)); }

function trusted(d, owner) {
  if (!d || d.active !== owner || d.separate) throw new Error('account_changed');
}
// Compare-and-replace inside the auth adapter's queue. A newer token refresh,
// sign-out, screen dismissal or lock cancels a stale pending update.
async function commit(d, context, handoff = false, single = false) {
  return serialized(async () => {
    const latest = await read(context.owner);
    if (!context.alive() || latest.revision !== d.revision ||
      latest.slots.find(s=>s.id===context.owner)?.session?.access_token !== context.token) throw new Error('account_changed');
    const data = encode(d);
    await MovoNative.secureSet({ key:storageKey(), value:single ? activeSession(data) : data });
    d.revision++;
    if (handoff) sealRenderer();
  });
}
async function begin(owner, alive) {
  const { data, error } = await supabase.auth.getSession();
  if (error || !alive() || !validSession(data?.session) || data.session.user.id !== owner) throw new Error('reauthenticate');
  const d = await current(owner);
  trusted(d, owner);
  return { d, context:{ owner, token:data.session.access_token, alive } };
}

export async function sendLoginCode(email) {
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) throw new Error('email_invalid');
  const { error } = await isolated().auth.signInWithOtp({email,options:{shouldCreateUser:false}});
  if (error) throw new Error('delivery_failed');
}

async function revoke(session) {
  if (!session) return true;
  if (!navigator.onLine) return false;
  try {
    const result = await isolated().auth.admin.signOut(session.access_token,'local');
    return !result.error;
  } catch { return false; }
}

async function refreshInactive(d, context, only) {
  for (const slot of d.slots) {
    if (slot.id === d.active || (only && only !== slot.id)) continue;
    if (!slot.session) throw new Error('reauthenticate');
    if (slot.session.expires_at*1000 > Date.now()+90000) continue;
    const {data, error} = await isolated().auth.refreshSession({refresh_token:slot.session.refresh_token});
    if (error || !validSession(data?.session) || data.session.user.id !== slot.id) throw new Error('reauthenticate');
    slot.session = data.session;
    // A rotated token must survive an interruption before the group check.
    d.checked = d.until = 0;
    await commit(d,context);
  }
}

async function validate(d, signal) {
  if (d.slots.some(slot => !slot.session)) throw new Error('reauthenticate');
  const [sponsor,...others] = d.slots;
  const response = await fetch(apiUrl('/api/purchases/profiles'), {
    method:'POST', redirect:'error', cache:'no-store', credentials:'omit', signal,
    headers: { 'Content-Type':'application/json', Authorization:'Bearer '+sponsor.session.access_token },
    body:JSON.stringify({members:others.map(s=>s.session.access_token)}),
  });
  if (!response.ok) throw new Error(response.status === 403 ? 'platinum_required' :
    response.status === 401 ? 'reauthenticate' : 'unavailable');
  authorize(d, await response.json());
}

export async function enroll({owner, alive, email, code, reauth, signal}) {
  const {d,context} = await begin(owner,alive);
  if (!/^\d{6,10}$/.test(code) || !navigator.onLine) throw new Error('code_invalid');
  await refreshInactiveExcept(d,context,reauth);
  const { data,error } = await isolated().auth.verifyOtp({email,token:code,type:'email'});
  if (error || !validSession(data?.session)) throw new Error('code_invalid');
  try {
    addVerified(d, data.session, reauth);
    if (!reauth && d.active !== d.owner) throw new Error('sponsor_required');
    if (d.slots.every(s => s.session)) await validate(d,signal);
    else if (!reauth) throw new Error('reauthenticate');
    await isolateAutomation(owner);
    await commit(d,context);
    return roster(d);
  } catch (failure) {
    // A failed enrollment must not terminate the app's current session.
    if (data.session.access_token !== context.token) await revoke(data.session);
    throw failure;
  }
}
async function refreshInactiveExcept(d,context,except) {
  for (const s of d.slots) {
    if (s.session && s.id !== d.active && s.id !== except) await refreshInactive(d,context,s.id);
  }
}

export async function biometric({owner, alive, reason}) {
  const {d,context} = await begin(owner,alive);
  if (!(await nativeAuthenticate(reason))) throw new Error('authentication_required');
  const slot = d.slots.find(s => s.id === owner);
  slot.biometric = !slot.biometric;
  await commit(d,context);
  observeProtection(encode(d),true);
  return roster(d);
}

export async function removeProfile({owner, alive, id, reason}) {
  const {d,context} = await begin(owner,alive);
  const entry = d.slots.find(slot => slot.id === id);
  if (!entry || owner !== d.owner || id === owner) throw new Error('sponsor_required');
  if (entry.biometric && !(await nativeAuthenticate(reason))) throw new Error('authentication_required');
  d.slots = d.slots.filter(s=>s!==entry);
  d.checked = d.until = 0;
  await commit(d,context);
  return {profiles:roster(d), localOnly:!(await revoke(entry.session))};
}

export async function forgetOthers({owner, alive, reason}) {
  const {d,context} = await begin(owner,alive);
  if (d.slots.some(s=>s.biometric) && !(await nativeAuthenticate(reason))) throw new Error('authentication_required');
  await commit(d,context,false,true);
  return (await Promise.all(d.slots.filter(s=>s.id!==owner).map(s=>revoke(s.session)))).every(Boolean);
}

export async function switchProfile({owner, id, signal, alive, reason, beforeSwitch, reload}) {
  const {d,context} = await begin(owner,alive);
  const slot = d.slots.find(s=>s.id===id);
  if (!slot?.session || id === owner) throw new Error('reauthenticate');
  const checked = slot.biometric ? await nativeAuthenticate(reason) : false;
  if (slot.biometric && !checked) throw new Error('authentication_required');
  if (navigator.onLine) {
    await refreshInactive(d,context, id === d.owner ? id : undefined);
    if (id === d.owner) {
      // Always allow the subscriber to return to their own login after expiry.
      const { data, error } = await isolated().auth.getUser(slot.session.access_token);
      if (error || data?.user?.id !== id) throw new Error('reauthenticate');
    } else {
      try { await validate(d, signal); }
      catch (error) {
        d.checked = d.until = 0;
        await commit(d,context);
        throw error;
      }
    }
  } else if (!permitted(d)) throw new Error('offline_expired');
  if (!alive()) throw new Error('account_changed');
  await beforeSwitch();
  choose(d,id,checked);
  await commit(d,context,true);
  // No React subtree from the old account can read the new credentials.
  reload();
}
