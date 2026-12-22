import {App as CapacitorApp} from '@capacitor/app';
import {isNativeApp} from './platform';
import {isRevoked,readPulse,subscribeToOwnerChanges} from './liveSessions';

export const CHECK_INTERVAL=5000;

// One foreground clock per signed-in identity. Realtime carries a version only.
// A new notification during a check requests one trailing read. No burst of
// online, focus and app resume events can create concurrent reconciliation.
export function monitorWorkspace({owner,current,onPulse,onRevoked,onFailure,canSync=()=>true,
  probe=readPulse,subscribe=subscribeToOwnerChanges,native=isNativeApp()?CapacitorApp:null}){
  let stopped=false,active=true,checking=false,queued=false,timer,listener,unsubscribe;
  let failures=0;
  const live=()=>!stopped&&current();
  const visible=()=>live()&&active&&!document.hidden&&navigator.onLine!==false;
  const schedule=delay=>{
    clearTimeout(timer);
    if(visible())timer=setTimeout(tick,delay);
  };
  const tick=async()=>{
    if(!visible())return;
    if(checking){queued=true;return;}
    checking=true;
    const start=Date.now();
    try{
      const pulse=await probe(owner);
      if(!visible())return;
      const ok=await onPulse(pulse);
      failures=ok===false?Math.min(failures+1,5):0;
    }catch(cause){
      if(!live())return;
      if(isRevoked(cause)){
        stop();
        onRevoked();
        return;
      }
      failures=Math.min(failures+1,5);
      onFailure?.(cause);
    }finally{
      checking=false;
      const due=Math.max(0,CHECK_INTERVAL-(Date.now()-start));
      schedule(failures?Math.min(60000,CHECK_INTERVAL*2**(failures-1)):queued?0:due);
      queued=false;
    }
  };
  const wake=()=>{
    if(!visible())return;
    if(checking)queued=true;
    else schedule(0);
  };
  const changed=()=>{
    // Notifications are hints. Never consume another owner's payload or
    // bypass the retry window when the server is unavailable.
    if(!failures&&canSync())wake();
  };
  const lifecycle=()=>{
    if(visible()){
      if(!unsubscribe&&canSync())unsubscribe=subscribe(owner,changed);
      wake();
    }else{
      clearTimeout(timer);queued=false;
      unsubscribe?.();unsubscribe=null;
    }
  };
  const state=({isActive})=>{active=isActive;lifecycle();};
  const events=['online','offline','focus','pageshow'];
  function stop(){
    if(stopped)return;
    stopped=true;clearTimeout(timer);
    events.forEach(event=>window.removeEventListener(event,lifecycle));
    document.removeEventListener('visibilitychange',lifecycle);
    unsubscribe?.();unsubscribe=null;
    if(listener)Promise.resolve(listener.remove()).catch(()=>{});
  }
  events.forEach(event=>window.addEventListener(event,lifecycle));
  document.addEventListener('visibilitychange',lifecycle);
  if(native)Promise.resolve(native.addListener('appStateChange',state)).then(handle=>{
    if(stopped)return handle.remove();
    listener=handle;
  }).catch(()=>{});
  lifecycle();
  return {stop,wake};
}
