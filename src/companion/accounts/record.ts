/**
 * The secure auth adapter exposes exactly one ordinary Supabase session.
 * An opted-in native vault keeps up to three independent token pairs inside
 * one atomic Keychain / Keystore replacement. No web or preferences mirror.
 */
import { maskEmail } from '../../lib/emailPrivacy';
export const prefix = '__movo_native_accounts_v1__:';
export const primaryKey = /^sb-[A-Za-z0-9_-]+-auth-token$/;
type Auth = {
  access_token: string; refresh_token: string; expires_at: number;
  user: { id: string; email?: string; is_anonymous?: boolean };
};
export type Slot = { id: string; session: Auth | null; biometric: boolean; label: string };
export type Directory = {
  owner: string; active: string | null; slots: Slot[]; revision: number;
  checked: number; until: number; separate?: Auth;
};
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const plain = (text: unknown) => typeof text === 'string' && text.length > 0 && text.length <= 16384;
export function validSession(s: any): s is Auth {
  return !!s && typeof s.user?.id === 'string' && uuid.test(s.user.id) && s.user.is_anonymous !== true &&
    plain(s.access_token) && plain(s.refresh_token) && Number.isSafeInteger(s.expires_at) && s.expires_at > 0;
}
export function slotFor(session: Auth): Slot {
  if (!validSession(session)) throw new Error('reauthenticate');
  const email = String(session.user.email || '');
  return { id:session.user.id, session, biometric:false, label: email.includes('@')
    ? maskEmail(email).slice(0,56) : session.user.id.slice(-6) };
}
export function directory(raw: string | null | undefined): Directory | null {
  if (!raw?.startsWith(prefix)) return null;
  try {
    const d: Directory = JSON.parse(raw.slice(prefix.length));
    if (!d || !Array.isArray(d.slots) || d.slots.length < 1 || d.slots.length > 3 ||
        !Number.isSafeInteger(d.revision) || d.revision < 0 || d.slots[0].id !== d.owner ||
        new Set(d.slots.map(s => s.id)).size !== d.slots.length ||
        d.slots.some(s => !uuid.test(s.id) || typeof s.biometric !== 'boolean' ||
          typeof s.label !== 'string' || s.label.length > 80 ||
          (s.session !== null && (!validSession(s.session) || s.session.user.id !== s.id))) ||
        (d.separate && (!validSession(d.separate) || d.active !== d.separate.user.id ||
          d.slots.some(s => s.id === d.active))) ||
        (d.active !== null && !d.separate && !d.slots.some(s => s.id === d.active && s.session))) throw new Error();
    return d;
  } catch { throw new Error('account_vault_invalid'); }
}
export function encode(d: Directory) {
  const raw = prefix + JSON.stringify({ ...d, revision:d.revision + 1 });
  directory(raw);
  return raw;
}
export function activeSession(raw: string | null) {
  const d = directory(raw);
  if (!d) return raw;
  return JSON.stringify(d.separate || d.slots.find(s => s.id === d.active)?.session) || null;
}
export function writeActive(raw: string | null, value: string | null) {
  const d = directory(raw);
  if (!d) return value;
  if (value === null) {
    const current = d.slots.find(s => s.id === d.active);
    if (current) current.session = null;
    d.active = null;
    delete d.separate;
    d.checked = d.until = 0;
    return encode(d);
  }
  let session;
  try { session = JSON.parse(value); } catch { throw new Error('reauthenticate'); }
  if (!validSession(session)) throw new Error('reauthenticate');
  const id = session.user.id;
  if (d.active && d.active !== id) throw new Error('account_changed');
  const slot = d.slots.find(s => s.id === id);
  if (slot) { slot.session = session; delete d.separate; }
  else {
    // A fresh standard login after logout cannot read the enrolled roster.
    if (d.slots.filter(s => s.session).length >= 3) throw new Error('account_limit');
    d.separate = session;
  }
  d.active = id;
  return encode(d);
}

export function ownedDirectory(raw: string, owner: string) {
  const d = directory(raw);
  if (d) {
    if (d.active !== owner || d.separate) throw new Error('account_changed');
    return d;
  }
  let session;
  try { session = JSON.parse(raw); } catch { throw new Error('reauthenticate'); }
  if (!validSession(session) || session.user.id !== owner) throw new Error('account_changed');
  return { owner, active: owner, slots:[slotFor(session)], revision:0, checked:0, until:0 } as Directory;
}

export function addVerified(d: Directory, session: Auth, reauth?: string) {
  const entry = slotFor(session);
  const exists = d.slots.find(s => s.id === entry.id);
  if (reauth) {
    if (reauth !== entry.id || !exists || reauth === d.active) throw new Error('account_changed');
    exists.session = session;
  } else {
    if (d.active !== d.owner) throw new Error('sponsor_required');
    if (exists) throw new Error('already_added');
    if (d.slots.length >= 3) throw new Error('account_limit');
    d.slots.push(entry);
  }
  d.checked = d.until = 0;
}

export function authorize(d: Directory, result: { users?: string[]; until?: number }, now = Date.now()) {
  const users = result?.users;
  const until = result?.until;
  if (!Array.isArray(users) || users.length !== d.slots.length ||
      !Number.isSafeInteger(until) || !until || until <= now || until > now+16*60*1000 ||
      !d.slots.every((s,i) => s.id === users[i] && s.session && s.session.expires_at*1000 > now)) {
    throw new Error('reauthenticate');
  }
  d.checked = now;
  d.until = Math.min(until, now+900000, ...d.slots.map(s => (s.session?.expires_at || 0)*1000));
}

export function permitted(d: Directory, now = Date.now()) {
  return Number.isSafeInteger(d.checked) && d.checked > 0 && now >= d.checked &&
    Number.isSafeInteger(d.until) && d.until > now && d.until-d.checked <= 900000 &&
    d.slots.every(s => s.session && s.session.expires_at*1000 > now);
}

export function choose(d: Directory, id: string, authenticated: boolean, now = Date.now()) {
  const target = d.slots.find(slot => slot.id === id);
  if (!d.active || d.separate || !target?.session || id === d.active ||
      target.session.expires_at*1000 <= now) throw new Error('reauthenticate');
  if (!permitted(d,now) && id !== d.owner) throw new Error('platinum_required');
  if (target.biometric && !authenticated) throw new Error('authentication_required');
  d.active = id;
}

// Sessions are serialized alongside background token refreshes. A sealed
// renderer must reload before it can obtain the selected account's data.
let queue: Promise<void> = Promise.resolve();
let sealed = false;
export function sealRenderer() { sealed = true; }
export function serialized<T>(task: () => Promise<T>): Promise<T> {
  const work = queue.then(() => {
    if (sealed) throw new Error('account_changed');
    return task();
  });
  queue = work.then(() => undefined, () => undefined);
  return work;
}
