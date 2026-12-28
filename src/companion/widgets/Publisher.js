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
  const previousSettings=useRef(null);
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
    const changed=settings!==previousSettings.current;
    previousSettings.current=settings;
    const active=()=>latest.current===version&&c.profileCurrent();
    let timer;
    const deliver=(retryOnce=true)=>{
      if(!active())return;
      const sign=signFor(c.prefs,c.can('premiumMascots'),c.plan);
      lane.current?.send(()=>document.hidden?null:widgetPacket(c,data,settings,sign,masked||privacyRequired(c)),active)
        .catch(()=>{
          // iOS can briefly reject a foreground write during unlock. Retry
          // once with current privacy checks, never with a captured packet.
          if(retryOnce&&active()&&!document.hidden)timer=setTimeout(()=>deliver(false),1000);
        });
    };
    // A saved privacy choice must take effect before the person leaves MOVO.
    if(changed||masked||!data||data.offline)deliver();
    // Batch React commits while the user edits a record.
    else if(!document.hidden)timer=setTimeout(deliver,180);
    return ()=>{latest.current=null;clearTimeout(timer);};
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
