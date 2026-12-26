import { useEffect, useState } from 'react';
import { personal, storePersonal, usePersonal } from '../personal';
import { validSession } from './session';
import { endActivity } from './bridge';

export function sameSession(c,id){
  try{return c.profileCurrent()&&!!id&&personal(c,'activities')?.id===id;}catch{return false;}
}

export function useSession(c){
  const state=usePersonal(c,'activities');
  const [,tick]=useState(0);
  useEffect(()=>{
    if(!state?.id)return;
    let timer;
    const inspect=()=>{
      clearTimeout(timer);
      if(!sameSession(c,state.id))return;
      const now=Date.now();
      if(!validSession(state,now)){
        if(state.live)endActivity().catch(()=>{});
        if(!document.hidden)storePersonal(c,'activities',null);
        return;
      }
      timer=setTimeout(()=>{tick(i=>i+1);inspect();},state.expires-now);
    };
    inspect();
    document.addEventListener('visibilitychange',inspect);
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',inspect);};
  },[c,state]);
  return validSession(state)?state:null;
}
export const endTime=(c,time)=>new Date(time).toLocaleTimeString(c.lang?.locale||'en-PH',{hour:'numeric',minute:'2-digit'});
