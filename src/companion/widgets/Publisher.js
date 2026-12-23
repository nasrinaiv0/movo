import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { signFor } from '../Companion';
import { usePersonal } from '../personal';
import { useFrame } from '../finance/frame';
import { clearWidgetCards, openPublisher, privacyRequired, supportsActivity } from './bridge';
import SessionPublisher from './SessionPublisher';
import { widgetPacket } from './packet';

function Publish({c,settings}) {
  const {data,retry}=useFrame(c);
  const latest=useRef(null);
  const lane=useRef(null);
  const [refresh,refreshNow]=useState(0);
  useLayoutEffect(()=>{
    const scope=openPublisher();
    lane.current=scope;
    return ()=>{lane.current=null;scope.close().catch(()=>{});};
  },[c.workspaceEpoch]);
  useEffect(()=>{
    // Only refresh an opted-in, foreground snapshot. WidgetKit and the launcher
    // control presentation. There is no background timer or network service.
    let timer;
    const run=()=>{
      clearTimeout(timer);
      if(document.hidden)return;
      lane.current?.renew();
      refreshNow(i=>i+1);
      retry().catch(()=>{});
      timer=setTimeout(run,30*60*1000);
    };
    const secure=()=>{refreshNow(i=>i+1);};
    if(!document.hidden)timer=setTimeout(run,30*60*1000);
    document.addEventListener('visibilitychange',run);
    window.addEventListener('movo-privacy-change',secure);
    return ()=>{
      clearTimeout(timer);
      document.removeEventListener('visibilitychange',run);
      window.removeEventListener('movo-privacy-change',secure);
    };
  },[retry]);
  const masked=privacyRequired(c);
  useLayoutEffect(()=>{
    const version={};
    latest.current=version;
    const active=()=>latest.current===version&&c.profileCurrent();
    const deliver=()=>{
      const sign=signFor(c.prefs,c.can('premiumMascots'),c.plan);
      lane.current?.send(()=>widgetPacket(c,data,settings,sign,masked||privacyRequired(c)),active)
        .catch(()=>{if(active())clearWidgetCards().catch(()=>{});});
    };
    if(masked||!data)deliver();
    else if(!document.hidden) {
      // Batch React commits while the user edits a record.
      const timer=setTimeout(deliver,180);
      return ()=>{latest.current=null;clearTimeout(timer);};
    }
    return ()=>{latest.current=null;};
  },[c,data,settings,masked,refresh]);
  return null;
}

export default function Publisher({c}) {
  const settings=usePersonal(c,'widgets');
  const active=c.workspaceReady&&c.show&&settings?.enabled===true&&!!Object.keys(settings.cards||{}).length;
  useLayoutEffect(()=>{
    if(!active)clearWidgetCards().catch(()=>{});
  },[active,c.workspaceEpoch]);
  return <>
    {active&&<Publish c={c} settings={settings}/>}
    {supportsActivity()&&<SessionPublisher c={c}/>}
  </>;
}
