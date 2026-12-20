import { useEffect, useLayoutEffect, useRef } from 'react';
import { useFrame } from '../finance/frame';
import { signFor } from '../Companion';
import { endActivity, privacyRequired, refreshActivity } from './bridge';
import { sameSession, useSession } from './useSession';
import { sessionPacket } from './session';

function Update({c,s}){
  const {data,reason,retry}=useFrame(c);
  const last=useRef(null);
  useEffect(()=>{
    const resume=()=>{if(!document.hidden)retry().catch(()=>{});};
    document.addEventListener('visibilitychange',resume);
    return ()=>document.removeEventListener('visibilitychange',resume);
  },[retry]);
  useLayoutEffect(()=>{
    const version={};
    last.current=version;
    const current=()=>last.current===version&&sameSession(c,s.id);
    if(reason==='incomplete'||(!s.hidden&&(privacyRequired(c)||data?.offline))){
      endActivity().catch(()=>{});
    }else if(data&&!document.hidden){
      const send=()=>{
        const sign=signFor(c.prefs,c.can('premiumMascots'),c.plan);
        refreshActivity(()=>sessionPacket(c,data,s,sign,privacyRequired(c)),()=>current()&&!document.hidden)
          .catch(()=>{if(current())endActivity().catch(()=>{});});
      };
      const timer=setTimeout(send,150);
      return ()=>{last.current=null;clearTimeout(timer);};
    }
    return ()=>{last.current=null;};
  },[c,data,reason,s]);
  return null;
}

export default function SessionPublisher({c}){
  const s=useSession(c);
  const enabled=s?.live===true&&c.workspaceReady&&c.show&&c.base===s.code;
  useLayoutEffect(()=>{
    if(!enabled)endActivity().catch(()=>{});
    const mask=()=>endActivity().catch(()=>{});
    window.addEventListener('movo-privacy-change',mask);
    return ()=>window.removeEventListener('movo-privacy-change',mask);
  },[enabled,c.workspaceEpoch]);
  return enabled?<Update key={s.id} c={c} s={s}/>:null;
}
