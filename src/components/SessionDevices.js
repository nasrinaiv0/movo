import React,{useCallback,useEffect,useRef,useState} from 'react';
import Icon from './Icon';
import {Sheet} from './ui';
import {useConfirm} from './ConfirmDialog';
import {t as tr} from '../lib/i18n';
import {getFormatLocale} from '../lib/format';
import {deviceList,isRevoked,removeDevice} from '../lib/liveSessions';
import {revokeOtherSessions} from '../lib/financeRepository';
import './SessionDevices.css';

const names={iphone:'iPhone',ipad:'iPad',mac:'Mac',android:'Android',windows:'Windows',linux:'Linux'};
export const deviceName=device=>names[device.type]||tr('Other device');
const time=value=>value?new Date(value).toLocaleString(getFormatLocale(),{dateStyle:'medium',timeStyle:'short'}):'';

export default function SessionDevices({owner,current,onRevoked,onUpdate,signOutAll,onClose}){
  const confirm=useConfirm();
  const [rows,setRows]=useState(null);
  const [busy,setBusy]=useState(false);
  const [failed,setFailed]=useState(false);
  const mounted=useRef(false);
  const request=useRef(0);
  const callbacks=useRef({});
  callbacks.current={current,onRevoked,onUpdate};
  const active=()=>mounted.current&&callbacks.current.current();
  const refresh=useCallback(async()=>{
    const id=++request.current;
    setFailed(false);setRows(null);
    try{
      const devices=await deviceList(owner);
      if(!active()||request.current!==id)return;
      setRows(devices);callbacks.current.onUpdate(devices);
    }catch(cause){
      if(!active()||request.current!==id)return;
      if(isRevoked(cause))callbacks.current.onRevoked();
      else setFailed(true);
    }
  },[owner]);
  useEffect(()=>{
    mounted.current=true;
    refresh();
    return ()=>{mounted.current=false;++request.current;};
  },[refresh]);
  const revoke=async device=>{
    if(!active()||busy||device?.current)return;
    const self=rows.find(item=>item.current);
    setBusy(true);
    try{
      await confirm({
        title:device?tr('Sign out of {device}?',{device:deviceName(device)}):tr('Sign out of other devices?'),
        message:device?tr('This device stays signed in. No financial records are deleted.'):
          tr('Every other device signed in to this account will need to sign in again. This device stays signed in, and no records are deleted.'),
        icon:'shield',danger:true,confirmLabel:device?tr('Sign out'):tr('Sign out others'),
        failure:tr('Could not revoke other sessions. Please try again.'),
        action:async()=>{
          if(!active())throw Error('session_changed');
          try{
            const before=await deviceList(owner);
            if(!active()||!before.some(d=>d.current&&d.id===self.id))throw Error('session_changed');
            if(device){
              // Retrying a lost response checks the actual list before another mutation.
              if(before.some(d=>!d.current&&d.id===device.id))await removeDevice(owner,device);
            }else if(before.length>1)await revokeOtherSessions();
            if(!active())return;
            const after=await deviceList(owner);
            if(!active())return;
            setRows(after);callbacks.current.onUpdate(after);
            if(!after.some(d=>d.current&&d.id===self.id)||after.some(d=>!d.current&&(!device||d.id===device.id)))
              throw Error('revocation_unconfirmed');
          }catch(cause){
            if(active()&&isRevoked(cause))callbacks.current.onRevoked();
            throw cause;
          }
        },
      });
    }finally{if(active())setBusy(false);}
  };
  return <Sheet title={tr('Signed-in devices')} onClose={onClose}>
    <div className="movo-devices">
      {failed?<div role="alert"><p>{tr('Could not verify your devices. Check your connection and try again.')}</p>
        <button type="button" className="secondary-button" onClick={refresh}>{tr('Try again')}</button></div>:
        !rows?<p role="status">{tr('Checking your devices…')}</p>:<>
          <ul>{rows.map(item=><li key={item.id}>
            <Icon name="shield" size={20}/>
            <div><strong>{deviceName(item)}</strong>
              {item.current&&<span>{tr('This device')}</span>}
              {item.started&&<small>{tr('Signed in {time}',{time:time(item.started)})}</small>}
              {item.updated&&item.updated!==item.started&&<small>{tr('Session updated {time}',{time:time(item.updated)})}</small>}
            </div>
            {!item.current&&<button type="button" className="session-exit" disabled={busy} onClick={()=>revoke(item)}
              aria-label={tr('Sign out of {device}',{device:deviceName(item)+' · '+time(item.started)})}>{tr('Sign out')}</button>}
          </li>)}</ul>
          <button type="button" className="secondary-button" disabled={busy} onClick={refresh}>{tr('Refresh')}</button>
          {rows.length>1&&<button type="button" className="secondary-button" disabled={busy} onClick={()=>revoke(null)}>{tr('Sign out of other devices')}</button>}
          <button type="button" className="secondary-button session-exit" disabled={busy} onClick={signOutAll}>{tr('Sign out of all devices')}</button>
        </>}
    </div>
  </Sheet>;
}
