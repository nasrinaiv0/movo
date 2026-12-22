import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {QRCodeCanvas} from 'qrcode.react';
import ReferralSheet from '../../src/components/ReferralSheet';
import OwnerWithdrawals from '../../src/owner/OwnerWithdrawals';
import '../../src/App.css';
import '../../src/Elevation.css';
import '../../src/owner/OwnerConsole.css';
const uid='00000000-0000-4000-8000-000000000701',id='00000000-0000-4000-8000-000000000702';
const session={user:{id:uid},access_token:'synthetic-only'};
const prefix='00020101021126080004TEST53036085802PH6304';
let crc=65535;for(const ch of prefix){crc^=ch.charCodeAt(0)<<8;for(let i=0;i<8;i++)crc=((crc<<1)^((crc&32768)?4129:0))&65535;}
const qr=prefix+crc.toString(16).toUpperCase().padStart(4,'0');
let requests=[],points=2500;
window.fetch=async(input,opts={})=>{
 const pathname=new URL(typeof input==='string'?input:input.url,location.origin).pathname;
 if(pathname==='/api/referrals/status')return new Response(JSON.stringify({pointsEnabled:true,rewardCodesEnabled:true,withdrawalsEnabled:true,canClaim:true,referralCode:'M78038',points,referredUsers:5,paidUpgrades:2}),{status:200});
 if(pathname==='/api/referrals/withdrawal'){
  if(opts.method==='POST'){
   const body=JSON.parse(opts.body);
   if(body.qr!==qr||body.points!==1000||Object.keys(body).sort().join(',')!=='points,qr,requestId')throw Error('unexpected synthetic request');
   points-=body.points;requests=[{id:body.requestId,points:body.points,amount_centavos:10000,state:'pending'}];
   return new Response(JSON.stringify({id:body.requestId,points,state:'pending'}),{status:200});
  }
  return new Response(JSON.stringify({requests}),{status:200});
 }
 throw Error('Unexpected external fetch');
};
function Fixture(){
 const [owner,setOwner]=useState([{id,user_id:uid,points:1000,amount_centavos:10000,state:'pending'}]);
 const params=new URLSearchParams(location.search);
 if(params.has('owner'))return <div className="occ-root"><main style={{padding:16}}><OwnerWithdrawals actor={uid} payload={{requests:owner}} refresh={()=>{}} request={async(query,body)=>{if(!body)return {qr};setOwner(rows=>rows.map(row=>({...row,state:body.action==='withdrawal_approve'?'approved':'processing',processing_actor:uid})));return {ok:true};}}/></main></div>;
 return <div className="movo-app" data-theme={params.has('dark')?'dark':'light'}><div style={{position:'absolute',left:-2000,top:0}} className="fixture-qr"><QRCodeCanvas value={qr} size={320} marginSize={4}/></div><ReferralSheet session={session} onClose={()=>{}}/></div>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);
