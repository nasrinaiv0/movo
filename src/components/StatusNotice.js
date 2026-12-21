import React,{useLayoutEffect,useRef} from 'react';
import {nativePlatform} from '../lib/platform';
import {MovoNative} from '../lib/native';

let nextNotice=0;

export function presentStatus(node,bridge=MovoNative){
  if(!node||typeof bridge?.setStatusNotice!=='function')return;
  const message=node.textContent?.trim();
  if(!message||message.length>400)return;
  const id=String(++nextNotice);
  let stopped=false,sequence=0;
  const show=async()=>{
    const request=++sequence;
    const bottom=parseFloat(getComputedStyle(node).bottom);
    try{
      const result=await bridge.setStatusNotice({
        id,message,bottom:Number.isFinite(bottom)?bottom:80,width:window.innerWidth
      });
      if(!stopped&&request===sequence)node.toggleAttribute('data-glass-notice',result?.shown===true);
    }catch{
      if(!stopped&&request===sequence)node.removeAttribute('data-glass-notice');
    }
  };
  show();
  window.addEventListener('resize',show);
  return ()=>{
    stopped=true;
    window.removeEventListener('resize',show);
    node.removeAttribute('data-glass-notice');
    // Never clear a newer message when the previous status leaves the tree.
    try{Promise.resolve(bridge.setStatusNotice({id,hide:true})).catch(()=>{});}catch{/* older bridge */}
  };
}

export default function StatusNotice({message,raised,composer}){
  const node=useRef(null);
  useLayoutEffect(()=>{
    if(nativePlatform()==='ios')return presentStatus(node.current);
  },[message,raised,composer]);
  return <div ref={node} className={'toast'+(raised?' raised':'')+(composer?' over-composer':'')}
    role="status" aria-live="polite" aria-atomic="true">{message}</div>;
}
