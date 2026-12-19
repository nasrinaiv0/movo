import { Capacitor, registerPlugin } from '@capacitor/core';
import { isNativeApp } from '../../lib/platform';
import { lockState } from '../../lib/appLock';
import { isProfileProtected } from '../accounts/protection';

const native=registerPlugin('MovoWidgets');
export function supportsWidgets() {
  try{return isNativeApp()&&Capacitor.isPluginAvailable('MovoWidgets');}catch{return false;}
}
export const privacyRequired=c=>lockState().enabled||isProfileProtected(c.session?.user?.id);

export function delivery(plugin) {
  let lane=Promise.resolve(),generation=0,revision=0;
  let last='';
  const enqueue=task=>{
    const sent=lane.then(task);
    lane=sent.catch(()=>{last='';});
    return sent;
  };
  const reset=()=>{
    generation++;revision++;last='';
    return enqueue(async()=>{
      await plugin.clear();
      return true;
    });
  };
  const open=()=>{
    const scope=++generation;
    last='';
    const send=(make,live)=>{
      if(scope!==generation)return Promise.resolve(false);
      const serial=++revision;
      return enqueue(async()=>{
        if(scope!==generation||serial!==revision||!live())return false;
        const packet=make();
        const key=packet?JSON.stringify([Math.floor(packet.issued/900000),packet.rows,Math.floor(packet.expires/900000)]):'clear';
        if(key===last)return true;
        if(packet)await plugin.publish({packet:JSON.stringify(packet)});
        else await plugin.clear();
        if(scope===generation)last=key;
        return true;
      });
    };
    return {send,close:()=>scope===generation?reset():Promise.resolve(true)};
  };
  return {open,reset};
}
const shared=delivery(native);
export const openPublisher=shared.open;
export const clearSurfaces=()=>supportsWidgets()?shared.reset():Promise.resolve(true);
export const getSurfaceStatus=()=>supportsWidgets()?native.status().catch(()=>({})):Promise.resolve({});
