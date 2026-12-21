import {cloudSafePreferences,mergePreferences,mergePreferencesThreeWay,sameValue} from './prefsMerge';
import {CLOUD_READ_TIMEOUT_MS,CLOUD_WRITE_TIMEOUT_MS,withTimeout} from './networkFailure';

const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const fail=code=>{throw Object.assign(Error(code),{code});};
// Avoid backtracking through megabytes of base64 on a mobile JS stack.
const bitmap=/^data:image\/(?:jpeg|png|webp);base64,/;
function stickerSource(src){
  if(typeof src!=='string')return false;
  const start=src.match(bitmap)?.[0].length;
  return !!start&&src.length>start&&!/[^A-Za-z0-9+/=]/.test(src.slice(start));
}
export const validSticker=s=>object(s)&&typeof s.id==='string'&&s.id.length>0&&s.id.length<=200
  &&stickerSource(s.src);
export const stickerView=list=>list.filter(validSticker).map(s=>({...s,custom:true}));
const indexed=rows=>{
  if(!Array.isArray(rows))fail('preference_format');
  const map=new Map();
  for(const row of rows){
    if(!validSticker(row)||map.has(row.id))fail('sticker_conflict');
    map.set(row.id,row);
  }
  return map;
};

// Only a recorded removal can remove a remote sticker. Older builds silently
// trimmed their cache to eight items, so absence on a device is not a deletion.
export function combineArtwork(known=[],local=[],remote=[],removed=[]){
  const baseline=new Set(known),deleted=new Set(removed);
  const current=indexed(local),server=indexed(remote),fresh=[];
  for(const [id,art] of current){
    if(deleted.has(id))continue;
    if(server.has(id)){
      if(server.get(id).src!==art.src)fail('sticker_conflict');
    }else if(!baseline.has(id))fresh.push(art);
  }
  return [...fresh,...remote.filter(row=>!deleted.has(row.id))];
}

// PostgreSQL supplies microseconds, whereas Date.parse returns milliseconds.
// A stale replica response must not undo a more recent, acknowledged CAS.
export function isOlderSettings(stamp,known){
  if(!stamp||!known)return false;
  const time=value=>{
    const milliseconds=Date.parse(value);
    const fraction=String(value).match(/[.]([0-9]{1,6})(?:Z|[+-])/i)?.[1]||'';
    return milliseconds*1000+Number(fraction.padEnd(6,'0').slice(3,6));
  };
  return time(stamp)<time(known);
}

export function readAccountSettings(row,owner){
  if(row==null)return {base:null,stickerIds:[],stamp:null,art:[]};
  if(!object(row.prefs)||(row.user_id&&row.user_id!==owner))fail('preference_format');
  const art=row.stickers??[];
  const stickerIds=[...indexed(art).keys()];
  return {base:cloudSafePreferences(row.prefs),stickerIds,stamp:row.updated_at||null,art};
}
export const checkpointFor=({base,stickerIds,stamp})=>({base,stickerIds,stamp});

// Pending QR uploads and large photo mascots are local. An edit to another
// field must not delete their last acknowledged remote values or publish them.
const pendingImages=prefs=>Object.entries(prefs?.accountQrCodes||{}).filter(([,value])=>
  typeof value==='string'&&(value.startsWith('data:')||value.startsWith('localqr:')));
const devicePhoto=prefs=>typeof prefs?.mascot==='string'&&prefs.mascot.length>120000;
export function shareSettings(prefs,base){
  const shared=cloudSafePreferences(prefs);
  if(devicePhoto(prefs)){
    if(Object.hasOwn(base||{},'mascot'))shared.mascot=base.mascot;
    else delete shared.mascot;
  }
  for(const [id] of pendingImages(prefs)){
    if(Object.hasOwn(base?.accountQrCodes||{},id))shared.accountQrCodes[id]=base.accountQrCodes[id];
  }
  return shared;
}

// Replace removed keys too. Device permissions, in-progress QR uploads and
// account-local secrets never join the server change set.
export function restoreSettings(defaults,local,base,remote){
  if(!remote)return local;
  const shared=shareSettings(local,base);
  const restored=base?mergePreferencesThreeWay(base,shared,remote):mergePreferences(defaults,local,remote);
  if(devicePhoto(local))restored.mascot=local.mascot;
  const pending=pendingImages(local);
  if(pending.length)restored.accountQrCodes={...restored.accountQrCodes,...Object.fromEntries(pending)};
  const next={...local};
  for(const key of Object.keys(shared)){
    if(Object.hasOwn(restored,key))continue;
    if(Object.hasOwn(defaults,key))next[key]=defaults[key];
    else delete next[key];
  }
  return {...next,...restored};
}

export function isSettingsDirty(snapshot,prefs,art,removed){
  if(!snapshot?.base)return true;
  return !sameValue(shareSettings(prefs,snapshot.base),snapshot.base)||
    !sameValue(art.map(s=>s.id).sort(),[...snapshot.stickerIds].sort())||
    removed.some(id=>snapshot.stickerIds.includes(id));
}

// jsonb::text uses spaces after commas and colons. Compute that size, not a
// JavaScript character limit. Never replace a larger remote collection with
// the first N local images when one upload exceeds its limit.
export function jsonbBytes(value){
  const raw=JSON.stringify(value);
  let quoted=false,escape=false,spaces=0;
  for(const ch of raw){
    if(escape){escape=false;continue;}
    if(ch==='\\'&&quoted)escape=true;
    else if(ch==='"')quoted=!quoted;
    else if(!quoted&&(ch===','||ch===':'))spaces++;
  }
  return new TextEncoder().encode(raw).byteLength+spaces;
}
export async function publishSettings({owner,baseline,local,art,removed=[],current,read,save}){
  const shared=shareSettings(local,baseline?.base);
  for(let attempt=0;attempt<4&&current();attempt++){
    const row=await withTimeout(read(owner),CLOUD_READ_TIMEOUT_MS);
    if(!current())return null;
    const latest=readAccountSettings(row,owner);
    if(isOlderSettings(latest.stamp,baseline?.stamp))fail('preference_contention');
    if((row&&!latest.stamp)||(!row&&baseline?.base))fail('preference_revision');
    const prefs=!latest.base?shared:baseline?.base?
      mergePreferencesThreeWay(baseline.base,shared,latest.base):
      cloudSafePreferences(mergePreferences({},shared,latest.base));
    const images=combineArtwork(baseline?.stickerIds,art,latest.art,removed);
    const sameArt=sameValue(images.map(x=>x.id),latest.stickerIds);
    const savedPrefs=latest.base&&sameValue(prefs,latest.base);
    if(savedPrefs&&sameArt)return latest;
    const oversize=!sameArt&&jsonbBytes(images)>4194304;
    if(jsonbBytes(prefs)>262144)fail('preference_quota');
    // A full artwork column must not block a theme, goal or payment edit.
    // Omitting stickers leaves the column untouched on a settings-only CAS.
    if(oversize&&savedPrefs)fail('sticker_quota');
    if(!current())return null;
    const ack=await withTimeout(save(owner,prefs,sameArt||oversize?undefined:images,latest.stamp),CLOUD_WRITE_TIMEOUT_MS);
    if(!current())return null;
    if(!ack)continue; // stale revision, merge again against the winner
    if(!ack.updated_at||ack.updated_at===latest.stamp||isOlderSettings(ack.updated_at,latest.stamp))fail('preference_revision');
    const result=oversize?latest.art:images;
    // Only this successful CAS displaced these immutable, private paths.
    // Failed saves, stale responses and unrelated rows cannot retire media.
    const inUse=new Set(Object.values(prefs.accountQrCodes||{}));
    const retiredQr=Object.values(latest.base?.accountQrCodes||{}).filter(path=>!inUse.has(path));
    return {base:prefs,retiredQr,art:result,stamp:ack.updated_at,stickerIds:result.map(row=>row.id),oversize};
  }
  if(current())fail('preference_contention');
  return null;
}
export const preferenceRetryDelay=count=>Math.min(120000,2500*2**Math.min(6,Math.max(0,count-1)));
