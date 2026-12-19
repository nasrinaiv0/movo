import { useEffect, useSyncExternalStore } from 'react';
import { directory } from './record';

// This gate is independent of MOVO's device PIN. It learns only the identity
// and protection preference, never the account's access or refresh token.
const listeners = new Set();
let protectedId = '', open = '';
function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function snapshot() { return protectedId && open !== protectedId ? protectedId : ''; }
function change(id, unlocked) {
  const prior = snapshot();
  const changed=protectedId!==id;
  protectedId = id;
  open = unlocked;
  if (changed && typeof window!=='undefined') window.dispatchEvent(new Event('movo-privacy-change'));
  if (snapshot() !== prior) listeners.forEach(notify => notify());
}
export function observeProtection(raw, verified = false) {
  const d = directory(raw);
  const selected = d?.slots.find(entry => entry.id === d.active);
  const id = selected?.biometric ? selected.id : '';
  change(id,verified ? id : protectedId === id ? open : '');
}
export const isProfileProtected = owner => !!owner && owner===protectedId;
export function unlockProfile(owner) {
  if (owner && owner === protectedId && !document.hidden) change(owner,owner);
}
export function useProfileGate(owner) {
  const required = useSyncExternalStore(subscribe,snapshot,snapshot);
  useEffect(()=>{
    const close=()=>change(protectedId,'');
    const visibility=()=>{ if (document.hidden) close(); };
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('pagehide',close);
    return ()=>{
      document.removeEventListener('visibilitychange',visibility);
      window.removeEventListener('pagehide',close);
    };
  },[]);
  return !!required && owner === required;
}
