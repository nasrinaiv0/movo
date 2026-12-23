import { useMemo, useSyncExternalStore } from 'react';
import { loadFinanceJson, saveFinanceJson, removeFinanceJson, sealedFinanceStorageKey } from '../lib/financeVault';

const prefix='movo.companion.v1.';
const sections=['widgets','twin','garden','milestones','rescue','review','activities'];
const record = item=>item!=null && typeof item==='object' && !Array.isArray(item);
const refresh='movo-companion-updated';
export function personalKey(owner) {
  if (owner===null) return prefix+'guest';
  if (typeof owner!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(owner)) throw new Error('invalid_actor');
  return prefix+owner;
}
const getOwner=c=>c.session?.user?.id||null;
const read = owner=>{
  const value=loadFinanceJson(personalKey(owner));
  if(value===null)return {};
  if(!record(value) || value.version!==1 || value.owner!==owner || !record(value.settings)) throw new Error('invalid_settings');
  return value.settings;
};
export function personal(c,area) {
  if(!c.workspaceReady || !c.profileCurrent() || !sections.includes(area)) return null;
  const value=read(getOwner(c))[area];
  return record(value)?value:{};
}
export function storePersonal(c,area,settings) {
  if(!sections.includes(area) || (settings!==null && !record(settings)) || !c.workspaceReady || !c.profileCurrent() || document.hidden) return false;
  try {
    const owner=getOwner(c);
    const key=personalKey(owner);
    const state=read(owner);
    if(settings===null)delete state[area];
    else state[area]=settings;
    if(!c.profileCurrent()||JSON.stringify(state).length>65536)return false;
    if(Object.keys(state).length)saveFinanceJson(key,{version:1,owner,settings:state});
    else if(!removeFinanceJson(key))return false;
    window.dispatchEvent(new Event(refresh));
    return true;
  } catch { return false; }
}
function listen(fn) {
  window.addEventListener('storage',fn);
  window.addEventListener(refresh,fn);
  return ()=>{window.removeEventListener('storage',fn);window.removeEventListener(refresh,fn);};
}
export function usePersonal(c,area) {
  const owner=getOwner(c);
  const {workspaceReady:ready,workspaceEpoch:epoch}=c;
  const snapshot=useSyncExternalStore(listen,()=>{
    if(!ready)return null;
    try {return localStorage.getItem(sealedFinanceStorageKey(personalKey(owner)))||'';}
    catch{return null;}
  },()=>null);
  const value=useMemo(()=>{
    if(!ready||snapshot===null||!sections.includes(area))return null;
    try {
      const stored=read(owner)[area];
      return record(stored)?stored:{};
    } catch{return null;}
  },[area,owner,ready,epoch,snapshot]);
  return ready&&c.profileCurrent()?value:null;
}
