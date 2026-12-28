import { Capacitor, registerPlugin } from '@capacitor/core';
import { isNativeApp } from '../../lib/platform';
import { lockState } from '../../lib/appLock';
import { isProfileProtected } from '../accounts/protection';

const native=registerPlugin('MovoWidgets');
export function supportsWidgets() {
  try{return isNativeApp()&&Capacitor.isPluginAvailable('MovoWidgets');}catch{return false;}
}
export const protection=c=>lockState().enabled?'lock':isProfileProtected(c.session?.user?.id)?'profile':'';
export const privacyRequired=c=>!!protection(c);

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
        try {
          const packet=make();
          const key=packet?JSON.stringify([Math.floor(packet.issued/900000),packet.rows,Math.floor(packet.expires/900000),packet.mix,packet.signs]):'clear';
          if(key===last)return true;
          if(packet)await plugin.publish({packet:JSON.stringify(packet)});
          else await plugin.clear();
          if(scope===generation)last=key;
          return true;
        } catch(error) {
          // A rejected publish must clear the old snapshot, but resetting
          // the whole queue would also revoke this account's future saves.
          if(scope===generation)await plugin.clear();
          throw error;
        }
      });
    };
    // The widget's own Hide button empties it without telling the app. Coming back to MOVO always sends the cards again.
    const renew=()=>{if(scope===generation)last='';};
    return {send,renew,close:()=>scope===generation?reset():Promise.resolve(true)};
  };
  return {open,reset};
}
const shared=delivery(native);
export const openPublisher=shared.open;
export const clearWidgetCards=()=>supportsWidgets()?shared.reset():Promise.resolve(true);
export const getSurfaceStatus=()=>supportsWidgets()?native.status().catch(()=>({})):Promise.resolve({});

// Only an explicit foreground tap creates a Live Activity. Refreshes cannot
// recreate a dismissed activity. Revoke queued work before ending a session.
export function activityDelivery(plugin) {
  let generation=0,tail=Promise.resolve(),last='';
  const queue=job=>{
    const work=tail.then(job);
    tail=work.catch(()=>{last='';});
    return work;
  };
  const end=()=>{
    ++generation;
    last='';
    return queue(async()=>{await plugin.endSession();return true;});
  };
  const deliver=(start,make,valid)=>{
    const token=start ? ++generation : generation;
    if(start)last='';
    return queue(async()=>{
      if(token!==generation||!valid())return null;
      const data=make();
      if(!data){last='';await plugin.endSession();return false;}
      const packet=JSON.stringify(data);
      if(!start&&last===packet)return true;
      const result=await (start?plugin.beginSession({packet}):plugin.refreshSession({packet}));
      if(token!==generation||!valid())return null;
      last=result.active?packet:'';
      return !!result.active;
    });
  };
  return {begin:(make,valid)=>deliver(true,make,valid),refresh:(make,valid)=>deliver(false,make,valid),end};
}
const activities=activityDelivery(native);
export const supportsActivity=()=>supportsWidgets()&&Capacitor.getPlatform()==='ios';
export const beginActivity=(make,valid)=>supportsActivity()?activities.begin(make,valid):Promise.resolve(false);
export const refreshActivity=(make,valid)=>supportsActivity()?activities.refresh(make,valid):Promise.resolve(false);
export const endActivity=()=>supportsActivity()?activities.end():Promise.resolve(true);
export const clearSurfaces=()=>Promise.all([clearWidgetCards(),endActivity()]).then(()=>true);
