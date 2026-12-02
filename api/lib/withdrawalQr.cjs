'use strict';
const {createCipheriv,createDecipheriv,createHmac,randomBytes}=require('node:crypto');
const qrKey=value=>typeof value==='string' && /^[A-Za-z0-9+/]{43}=$/.test(value) && Buffer.from(value,'base64').toString('base64')===value ? Buffer.from(value,'base64') : null;
function validQr(value){
  if(typeof value!=='string'||value.length<24||value.length>1024||/[^\x20-\x7e]/.test(value))return false;
  const tags=new Map();let i=0;
  while(i<value.length){const header=value.slice(i,i+4);if(!/^\d{4}$/.test(header))return false;const tag=header.slice(0,2),len=Number(header.slice(2));i+=4;if(!len||i+len>value.length||tags.has(tag))return false;tags.set(tag,value.slice(i,i+len));i+=len;if(tag==='63'&&i!==value.length)return false;}
  if(tags.get('00')!=='01'||tags.get('53')!=='608'||tags.get('58')!=='PH'||(tags.has('01')&&tags.get('01')!=='11')||tags.has('54')||![...tags.keys()].some(t=>Number(t)>=26&&Number(t)<=51)||!/^\p{ASCII_Hex_Digit}{4}$/u.test(tags.get('63')||''))return false;
  let crc=65535;for(const ch of value.slice(0,-4)){crc^=ch.charCodeAt(0)<<8;for(let bit=0;bit<8;bit++)crc=((crc<<1)^((crc&32768)?4129:0))&65535;}
  return tags.get('63').toUpperCase()===crc.toString(16).toUpperCase().padStart(4,'0');
}
const aad=(owner,id)=>Buffer.from('movo-withdrawal:v1:'+owner+':'+id,'utf8');
function sealQr(value,key,owner,id){if(!validQr(value))throw Error('invalid_payment_qr');const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,nonce);cipher.setAAD(aad(owner,id));const ciphertext=Buffer.concat([cipher.update(value,'utf8'),cipher.final()]);return {envelope:Buffer.concat([nonce,cipher.getAuthTag(),ciphertext]).toString('base64'),digest:createHmac('sha256',key).update('movo-withdrawal-digest:v1:').update(aad(owner,id)).update(value).digest('hex')};}
function openQr(envelope,key,owner,id){if(typeof envelope!=='string'||envelope.length>1500)throw Error('invalid_payment_qr');const bytes=Buffer.from(envelope,'base64');if(bytes.length<29)throw Error('invalid_payment_qr');const decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));decipher.setAAD(aad(owner,id));decipher.setAuthTag(bytes.subarray(12,28));const value=Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString('utf8');if(!validQr(value))throw Error('invalid_payment_qr');return value;}
module.exports={validQr,sealQr,openQr,qrKey};
