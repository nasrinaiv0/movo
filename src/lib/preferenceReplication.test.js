import {checkpointFor,combineArtwork,isOlderSettings,isSettingsDirty,jsonbBytes,preferenceRetryDelay,publishSettings,readAccountSettings,restoreSettings,stickerView} from './preferenceReplication';
import {cloudSafePreferences} from './prefsMerge';
import {persistOwnerArtwork,preferenceScopeKey,readPreferenceScope,savePreferenceScope} from './ownerPreferences';

test('settings use server ordering even in the same millisecond',()=>{
  expect(isOlderSettings('2026-12-09T10:10:10.151001+00:00','2026-12-09T10:10:10.151002Z')).toBe(true);
  expect(isOlderSettings('2026-12-09T10:10:10.151002Z','2026-12-09T10:10:10.151001Z')).toBe(false);
});
const owner='e1210000-0000-4000-8000-000000000001';
const art=id=>({id,name:'Local artwork',src:'data:image/png;base64,QUJD',custom:true});
const device=()=>{
  const map=new Map();
  return {getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)};
};
const initial={user_id:owner,prefs:{theme:'dark',accent:'green',currency:'PHP',plans:[{id:'plan1'}],accountStyles:{a:{style:'gold'}}},stickers:[art('a')],updated_at:'v1'};
const setup=()=>{
  let cloud=initial,ver=1;
  const read=jest.fn(async()=>cloud);
  const save=jest.fn(async(user,prefs,stickers,expected)=>{
    expect(user).toBe(owner);
    if(cloud.updated_at!==expected)return null;
    cloud={user_id:user,prefs,stickers:stickers??cloud.stickers,updated_at:'v'+(++ver)};
    return {updated_at:cloud.updated_at};
  });
  return {read,save,row:()=>cloud,owner,baseline:checkpointFor(readAccountSettings(initial,owner)),current:()=>true,local:initial.prefs,art:initial.stickers};
};

test('two devices sharing an account survive an interrupted edit, new login and a stale write',async()=>{
  const a=device(),b=device(),api=setup();
  savePreferenceScope(owner,initial.prefs,initial.stickers,a,api.baseline);
  savePreferenceScope(owner,initial.prefs,initial.stickers,b,api.baseline);
  const first={...initial.prefs,theme:'light',plans:[...initial.prefs.plans,{id:'plan2'}],biometrics:true,push:true};
  savePreferenceScope(owner,first,initial.stickers,a);
  persistOwnerArtwork(owner,[art('a'),art('offline')],null,a);
  // Restart after the failed connection without another preference edit.
  await expect(publishSettings({...api,local:first,read:async()=>{throw Error('offline');}})).rejects.toThrow('offline');
  const other=readPreferenceScope({},owner,b);
  await publishSettings({...api,local:{...other.prefs,accent:'mint'},art:[art('a'),art('tablet')]});
  const pending=readPreferenceScope({},owner,a);
  expect(pending.confirmed).toEqual(api.baseline);
  expect(isSettingsDirty(pending.confirmed,pending.prefs,pending.stickers,[])).toBe(true);
  const updated=await publishSettings({...api,local:pending.prefs,baseline:pending.confirmed,art:pending.stickers});
  expect(updated.base).toMatchObject({theme:'light',accent:'mint',plans:[{id:'plan1'},{id:'plan2'}]});
  expect(updated.base).not.toHaveProperty('biometrics');
  expect(updated.base).not.toHaveProperty('push');
  expect(new Set(updated.stickerIds)).toEqual(new Set(['a','offline','tablet']));
  const fresh=readAccountSettings(await api.read(owner),owner);
  expect(fresh).toEqual(expect.objectContaining(checkpointFor(updated)));
  const view=restoreSettings({},pending.prefs,cloudSafePreferences(pending.prefs),fresh.base);
  expect(view).toMatchObject({accent:'mint',theme:'light',push:true,biometrics:true});
  expect(isSettingsDirty(checkpointFor(updated),view,updated.art,[])).toBe(false);
  expect(a.getItem(preferenceScopeKey(owner))).not.toContain('offline');
  expect(a.getItem('movo.customStickers.v1')).toBeNull();
});
test('a legacy truncated list never erases artwork, while explicit deletion survives a restart',async()=>{
  const a=device(),api=setup();
  const server=Array.from({length:65},(_,i)=>art('s'+i));
  expect(combineArtwork([],server.slice(0,8),server)).toEqual(server);
  const base=checkpointFor(readAccountSettings({...initial,stickers:server},owner));
  savePreferenceScope(owner,initial.prefs,server,a,base);
  persistOwnerArtwork(owner,server.slice(1),'s0',a);
  const pending=readPreferenceScope({},owner,a);
  expect(pending.removed).toEqual(['s0']);
  const merged=combineArtwork(base.stickerIds,pending.stickers,[...server,art('new')],pending.removed);
  expect(merged).toHaveLength(65);
  expect(merged.find(x=>x.id==='s0')).toBeUndefined();
  expect(merged.at(-1).id).toBe('new');
  expect(combineArtwork(base.stickerIds,server,server.slice(1))).toEqual(server.slice(1));
  await publishSettings({...api,art:[],removed:['a']});
  expect(api.row().stickers).toEqual([]);
  savePreferenceScope(owner,initial.prefs,merged,a,{...base,stickerIds:merged.map(x=>x.id)});
  expect(readPreferenceScope({},owner,a).removed).toBeUndefined();
});
test('a server edit won during upload, so a stale CAS retries against the new settings and artwork',async()=>{
  const api=setup(),save=api.save;
  const stale=jest.fn().mockImplementationOnce(async()=>{
    await save(owner,{...initial.prefs,accent:'sky'},[art('a'),art('b')],'v1');
    return null;
  }).mockImplementation(save);
  const result=await publishSettings({...api,save:stale,local:{...initial.prefs,theme:'light'}});
  expect(stale.mock.calls.map(x=>x[3])).toEqual(['v1','v2']);
  expect(result.base).toMatchObject({theme:'light',accent:'sky'});
  expect(result.art).toEqual([art('a'),art('b')]);
});
test('a removed remote preference and an independent local adjustment are both retained',()=>{
  const base={favorite:'old',theme:'dark',accent:'green',cardStyles:{a:'gold',b:'classic'}};
  expect(restoreSettings({},{...base,accent:'mint',autoLogKey:'local-only'},base,
    {theme:'light',accent:'green',cardStyles:{b:'classic'}}))
    .toMatchObject({theme:'light',accent:'mint',autoLogKey:'local-only',cardStyles:{b:'classic'}});
  expect(restoreSettings({},base,base,{theme:'light'})).not.toHaveProperty('favorite');
});
test('no optimistic retry writes after owner changes, a conflict, or a missing known cloud copy',async()=>{
  const api=setup();
  let ok=true;
  expect(await publishSettings({...api,read:async()=>{ok=false;return initial;},current:()=>ok})).toBeNull();
  for(const row of [null,{...initial,user_id:'other'},{...initial,updated_at:null},{...initial,stickers:[{}]},
    {...initial,stickers:[art('a'),art('a')]},{...initial,stickers:[{...art('a'),src:'data:image/png;base64,QQ=='}]}]){
    await expect(publishSettings({...api,read:async()=>row})).rejects.toThrow();
  }
  expect(api.save).not.toHaveBeenCalled();
  const denied=jest.fn(async()=>null);
  await expect(publishSettings({...api,save:denied,local:{...initial.prefs,accent:'yellow'}})).rejects.toMatchObject({code:'preference_contention'});
  expect(denied).toHaveBeenCalledTimes(4);
  expect([1,2,3,4,9].map(preferenceRetryDelay)).toEqual([2500,5000,10000,20000,120000]);
});
test('oversize artwork stays on the device and an independent settings change preserves every server image',async()=>{
  const api=setup(),oversize={...art('big'),src:'data:image/jpeg;base64,'+'A'.repeat(4194304)};
  const answer=await publishSettings({...api,art:[oversize],local:{...initial.prefs,theme:'light'}});
  expect(answer.oversize).toBe(true);
  expect(api.save.mock.calls[0][2]).toBeUndefined();
  expect(api.row().stickers).toEqual(initial.stickers);
  expect(api.row().prefs.theme).toBe('light');
  expect(jsonbBytes({text:'₱:,'})).toBe(new TextEncoder().encode('{"text": "₱:,"}').length);
});
test('legacy scopes migrate in place and copied ciphertext cannot be used under a different owner',()=>{
  const a=device(),key=preferenceScopeKey(owner);
  const old={version:1,ownerId:owner,prefs:initial.prefs,stickers:initial.stickers};
  a.setItem(key,JSON.stringify(old));
  expect(readPreferenceScope({},owner,a).prefs).toEqual(initial.prefs);
  savePreferenceScope(owner,old.prefs,old.stickers,a);
  expect(a.getItem(key)).not.toContain('accountStyles');
  const other='e1210000-0000-4000-8000-000000000002';
  a.setItem(preferenceScopeKey(other),a.getItem(key));
  expect(()=>readPreferenceScope({},other,a)).toThrow();
  expect(readPreferenceScope({},owner,a).stickers).toEqual(initial.stickers);
  expect(stickerView([{...art('picture'),custom:false}])[0].custom).toBe(true);
});

test('a local QR or large mascot photo cannot remove, upload or replace a cloud image',async()=>{
  const api=setup();
  const prefs={...initial.prefs,legalAccepted:'',legalAcceptedRevision:'',legalAcceptedAt:'',accountQrCodes:{a:'account/a/one.png'},mascot:'aries'};
  const read=async()=>({...api.row(),prefs});
  const local={...prefs,theme:'light',accountQrCodes:{a:'localqr:owner:a'},mascot:'data:image/png;base64,'+'A'.repeat(130000)};
  const result=await publishSettings({...api,local,read,baseline:{...api.baseline,base:prefs}});
  expect(result.base).toEqual({...prefs,theme:'light'});
  expect(result.retiredQr).toEqual([]);
  const current=restoreSettings({},local,prefs,{...prefs,accountQrCodes:{a:'account/a/second.png'}});
  expect(current).toEqual(local);
  expect(isSettingsDirty(result,local,api.art,[])).toBe(false);
});
test('only an acknowledged replacement can retire a QR object',async()=>{
  const api=setup();
  const prefs={...initial.prefs,accountQrCodes:{a:'owner/a/one.png',b:'owner/b/two.png'}};
  const read=async()=>({...api.row(),prefs});
  const local={...prefs,accountQrCodes:{a:'owner/a/three.png',b:'owner/b/two.png'}};
  const opts={...api,local,read,baseline:{...api.baseline,base:prefs}};
  await expect(publishSettings({...opts,save:async()=>null})).rejects.toMatchObject({code:'preference_contention'});
  expect((await publishSettings(opts)).retiredQr).toEqual(['owner/a/one.png']);
});
