import React,{useLayoutEffect,useRef} from 'react';
import {nativePlatform} from '../lib/platform';
import {MovoNative} from '../lib/native';

let nextNotice=0;

export function presentStatus(node,bridge=MovoNative,progress=false){
  if(!node||typeof bridge?.setStatusNotice!=='function')return;
  const message=Array.from(node.childNodes,child=>child.textContent?.trim()).filter(Boolean).join('\n');
  if(!message||message.length>400)return;
  const id=String(++nextNotice);
  let stopped=false,sequence=0;
  const show=async()=>{
    const request=++sequence;
    const bottom=parseFloat(getComputedStyle(node).bottom);
    try{
      const result=await bridge.setStatusNotice({
        id,message,progress,bottom:Number.isFinite(bottom)?bottom:80,width:window.innerWidth
      });
      if(!stopped&&request===sequence)node.toggleAttribute('data-glass-notice',result?.shown===true);
    }catch{
      if(!stopped&&request===sequence)node.removeAttribute('data-glass-notice');
    }
  };
  const hide=()=>{
    try{Promise.resolve(bridge.setStatusNotice({id,hide:true})).catch(()=>{});}catch{/* older bridge */}
  };
  const refresh=()=>{
    if(document.hidden){
      ++sequence;
      hide();
      node.removeAttribute('data-glass-notice');
    }else show();
  };
  refresh();
  // A long upload owns the indicator until its actual completion. The
  // native expiry still protects a crashed or suspended WebView.
  const renewal=progress?window.setInterval(()=>{if(!document.hidden)show();},6000):null;
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('resize',refresh);
  return ()=>{
    stopped=true;
    if(renewal!==null)window.clearInterval(renewal);
    document.removeEventListener('visibilitychange',refresh);
    window.removeEventListener('resize',refresh);
    node.removeAttribute('data-glass-notice');
    // Never clear a newer message when the previous status leaves the tree.
    hide();
  };
}

export default function StatusNotice({message,progress,composer}){
  const node=useRef(null);
  useLayoutEffect(()=>{
    if(nativePlatform()==='ios')return presentStatus(node.current,MovoNative,!!progress);
  },[message,progress,composer]);
  return <div ref={node} className={(message?'toast':'sync-indicator')+(composer?' over-composer':'')}
    role="status" aria-live="polite" aria-atomic="true">
    {message && <span>{message}</span>}
    {progress && <span className="notice-progress"><span className="spinner" aria-hidden="true" /> {progress}</span>}
  </div>;
}
