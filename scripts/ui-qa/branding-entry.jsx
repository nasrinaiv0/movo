import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import OwnerBranding from '../../src/owner/OwnerBranding';
import '../../src/owner/OwnerConsole.css';
const sha='a'.repeat(64),old='b'.repeat(64);
const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,1024,1024);ctx.fillStyle='#126f48';ctx.fillRect(240,270,544,480);ctx.fillStyle='#36b97b';ctx.beginPath();ctx.moveTo(240,270);ctx.lineTo(512,510);ctx.lineTo(784,270);ctx.closePath();ctx.fill();ctx.fillStyle='#c12838';ctx.beginPath();ctx.moveTo(650,270);ctx.lineTo(750,100);ctx.lineTo(860,270);ctx.closePath();ctx.fill();
const png=canvas.toDataURL('image/png').split(',')[1];
function Fixture(){
  const scenario=new URLSearchParams(location.search).get('scenario')||'ready';
  const err=scenario==='missing'?'play_version_floor_missing':scenario==='stale'?'play_version_baseline_stale':null;
  const [payload,setPayload]=useState({drafts:[{sha,stage:'drafts',createdAt:'2026-11-30'}],approved:[{sha:old,stage:'approved',createdAt:'2026-10-31'}],dispatchReady:true,playPreflight:err?{mode:'manual',error:err}:{mode:'edit',configured:true,floor:120,verifiedAt:1796000000}});
  async function request(params,action){
    if(!action)return {png,sha:params.sha};
    if(action.action==='branding_upload')return {sha};
    if(action.action==='branding_approve'){setPayload(p=>({...p,approved:[{sha,stage:'approved',createdAt:'2026-11-30'},...p.approved]}));return {sha};}
    if(action.action==='branding_preflight'){window.__brandingPreflight=action;if(err&&!window.__recover)throw Error(err);if(window.__expire)throw Error('play_version_baseline_stale');return {plan:{versionCode:123,playFloor:122,verifiedAt:1796000000,verification:'edit',historicalFloor:120,observedFloor:122}};}
    if(action.action==='branding_prepare'&&((err&&!window.__recover)||window.__expire))throw Error((err&&!window.__recover?err:null)||'play_version_baseline_stale');
    if(action.action==='branding_prepare')return {plan:{sha:action.sha,target:action.target,source:'c'.repeat(40),...(action.target==='android'?{versionCode:123,playFloor:122,verifiedAt:1796000000}:{})}};
    if(action.action==='branding_dispatch'){if(window.__expire)throw Error('play_version_baseline_stale');window.__brandingRequest=action;return {runId:42};}
    throw Error('Unsupported fixture request');
  }
  return <div className="occ-root"><main style={{maxWidth:1040,margin:'auto',padding:16}}><h1>App Branding</h1><p>Synthetic UI acceptance · no provider connection</p><OwnerBranding payload={payload} request={request} refresh={()=>{if(window.__recover)setPayload(p=>({...p,playPreflight:{mode:'edit',configured:true,floor:120,verifiedAt:1796000000}}));}}/></main></div>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);
