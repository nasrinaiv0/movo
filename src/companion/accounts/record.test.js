import { validSession, ownedDirectory, activeSession, addVerified, authorize, permitted, choose,
  directory, encode, writeActive, serialized, sealRenderer } from './record';
const now = 1800000000000;
const session = n => ({
  user:{id:'00000000-0000-4000-8000-00000000000'+n, email:n+'example@example.invalid'},
  expires_at: now/1000+3600, access_token:'access-'+n, refresh_token:'refresh-'+n,
});
const [a,b,c,d] = [1,2,3,4].map(session);
const ids = [a,b,c].map(s=>s.user.id);
const make = () => {
  const profile = ownedDirectory(JSON.stringify(a),ids[0]);
  addVerified(profile,b); addVerified(profile,c);
  authorize(profile,{users:ids,until:now+900000},now);
  return profile;
};
test('three separate sessions, no leakage, distinct refresh tokens, no fourth identity',()=>{
  const data = make();
  expect(()=>addVerified(data,d)).toThrow('account_limit');
  expect(()=>addVerified(data,b)).toThrow('already_added');
  for (const id of [ids[1],ids[2],ids[0]]) {
    choose(data,id,true,now);
    const visible = JSON.parse(activeSession(encode(data)));
    expect(visible.user.id).toBe(id);
    expect(visible.refresh_token).toBe([a,b,c].find(s=>s.user.id===id).refresh_token);
    expect(visible.slots).toBeUndefined();
  }
  choose(data,ids[2],false,now);
  const changed = writeActive(encode(data),JSON.stringify({...c,refresh_token:'rotated'}));
  expect(directory(changed).slots.map(s=>s.session.refresh_token)).toEqual(['refresh-1','refresh-2','rotated']);
  expect(()=>writeActive(changed,JSON.stringify(a))).toThrow('account_changed');
});
test('a protected profile, a rolled back clock, expiry and wrong server evidence deny the switch',()=>{
  const data = make();
  data.slots[1].biometric = true;
  expect(()=>choose(data,ids[1],false,now)).toThrow('authentication_required');
  expect(()=>authorize(data,{users:[ids[0],ids[2],ids[1]],until:now+250},now)).toThrow();
  expect(permitted(data,now-1)).toBe(false);
  expect(permitted(data,now+900000)).toBe(false);
  expect(()=>choose(data,ids[2],true,now+900000)).toThrow('platinum_required');
  choose(data,ids[1],true,now);
  choose(data,ids[0],false,now+920000);
  expect(data.slots).toHaveLength(3);
});
test('sign out clears only active credentials, a fresh outsider sees no directory',()=>{
  const data = make();
  const cleared = writeActive(encode(data),null);
  expect(activeSession(cleared)).toBeNull();
  expect(directory(cleared).slots[0].session).toBeNull();
  const outsider = writeActive(cleared,JSON.stringify(d));
  expect(JSON.parse(activeSession(outsider))).toEqual(d);
  expect(()=>ownedDirectory(outsider,d.user.id)).toThrow('account_changed');
  const again = writeActive(writeActive(outsider,null), JSON.stringify(a));
  expect(ownedDirectory(again,a.user.id).slots[2].session).toEqual(c);
  expect(permitted(directory(again),now)).toBe(false);
});
test('rejects swapped, malformed and anonymous sessions, and a mismatched OTP',()=>{
  const data = make();
  expect(()=>addVerified(data,c,ids[1])).toThrow();
  data.slots[2].session=b;
  expect(()=>encode(data)).toThrow('account_vault_invalid');
  expect(validSession({...a,user:{...a.user,is_anonymous:true}})).toBe(false);
  expect(()=>ownedDirectory('{bad',ids[0])).toThrow('reauthenticate');
});
test('a completed handoff rejects queued work in the retiring webview',async()=>{
  const closing = serialized(async () => sealRenderer());
  const stale = jest.fn();
  const later = serialized(stale);
  await closing;
  await expect(later).rejects.toThrow('account_changed');
  expect(stale).not.toHaveBeenCalled();
});
