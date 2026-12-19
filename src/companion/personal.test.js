import { personal, storePersonal, personalKey } from './personal';
import { preserveDeviceCopy } from '../lib/deviceCleanup';
import { sealedFinanceStorageKey } from '../lib/financeVault';

const a='178fe5c9-0f59-4569-8dc2-5087ad94fa06';
const b='cc4955c0-9f0a-4586-9352-a6ea87177739';
const c=id=>({session:id?{user:{id}}:null,workspaceReady:true,profileCurrent:()=>true});
beforeEach(()=>localStorage.clear());
test('three independent profiles, scoped erasure and no readable widget or simulation values',()=>{
  for(const owner of [a,b,null]){
    for(const area of ['widgets','twin','garden']){
      expect(storePersonal(c(owner),area,{name:'Synthetic goal '+owner})).toBe(true);
    }
  }
  expect(JSON.stringify(localStorage)).not.toContain('Synthetic goal');
  for (const owner of [a,b,null]) {
    expect(personal(c(owner),'widgets')).toEqual({name:'Synthetic goal '+owner});
    const key=sealedFinanceStorageKey(personalKey(owner));
    for(const removing of [a,b,null]) expect(preserveDeviceCopy(key,removing)).toBe(owner!==removing);
  }
  expect(storePersonal(c(a),'twin',null)).toBe(true);
  expect(personal(c(a),'twin')).toEqual({});
  expect(personal(c(b),'twin')).toEqual({name:'Synthetic goal '+b});
  expect(personal(c(a),'garden')).toEqual({name:'Synthetic goal '+a});
});
test('rejects raw or moved opt-ins, stale closures, invalid scope and missing authorization',()=>{
  expect(storePersonal(c(a),'widgets',{share:true})).toBe(true);
  const existing=localStorage.getItem(sealedFinanceStorageKey(personalKey(a)));
  localStorage.setItem(sealedFinanceStorageKey(personalKey(b)),existing);
  expect(()=>personal(c(b),'widgets')).toThrow();
  localStorage.setItem(personalKey(null),JSON.stringify({owner:null,version:1,settings:{widgets:{share:true}}}));
  expect(()=>personal(c(null),'widgets')).toThrow();
  expect(storePersonal({...c(a),profileCurrent:()=>false},'widgets',{wallet:'foreign'})).toBe(false);
  expect(storePersonal({...c(a),workspaceReady:false},'twin',{remember:true})).toBe(false);
  expect(storePersonal(c(a),'__proto__',{})).toBe(false);
  expect(storePersonal(c(a),'garden',{data:'a'.repeat(66000)})).toBe(false);
  expect(personal(c(a),'widgets')).toEqual({share:true});
});
