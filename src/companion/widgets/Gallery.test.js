import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import Gallery from './Gallery';
import { ids } from './catalog';
import { personal } from '../personal';
import { dayKey } from '../../lib/format';
import { poseFor, poseStyle } from './poses';
import { signs } from './catalog';

global.IS_REACT_ACT_ENVIRONMENT = true;
let root, node;
beforeEach(()=>{
  localStorage.clear();
  node=document.createElement('div');
  document.body.appendChild(node);
  root=createRoot(node);
});
afterEach(()=>{
  act(()=>root.unmount());
  node.remove();
});
const later='2099-01-01T00:00:00Z';
const entitlement={active:true,tier:'pro_plus',expiresAt:later,companion:{edition:'platinum',expiresAt:later}};
const ctx={
  entitlement,base:'PHP',today:dayKey(new Date()),can:()=>true,prefs:{},plan:'pro_plus',workspaceReady:true,
  workspaceEpoch:3,profileCurrent:()=>true,show:true,txs:[],accountsView:[{id:'cash',name:'Wallet',balance:55,account_type:'cash'}],
};
const click=async el=>{expect(el).toBeTruthy();await act(async()=>{el.click();});};
const button=label=>Array.from(node.querySelectorAll('button')).find(b=>b.textContent===label);
const draw=async c=>{await act(async()=>root.render(<Gallery c={c} onClose={()=>{}}/>));};
test('all 24 cards can be previewed, configured and saved, without publishing or writing a transaction',async()=>{
  const c={...ctx,blankEntry:jest.fn(),openForm:jest.fn()};
  await draw(c);
  expect(node.querySelectorAll('.wg-grid button')).toHaveLength(24);
  await click(node.querySelector('.wg-grid button'));
  for(const key of ids){
    expect(node.querySelectorAll('.wg-size button')).toHaveLength(5);
    expect(node.querySelector('button[aria-label="Show amounts"]').getAttribute('aria-checked')).toBe('false');
    expect(node.querySelector('.wg-pose')).toBeTruthy();
    await click(button('Save'));
    expect(personal(c,'widgets').cards[key].privacy).toBe(true);
    await click(button('Next'));
  }
  expect(Object.keys(personal(c,'widgets').cards)).toEqual(ids);
  expect(personal(c,'widgets').enabled).toBeUndefined();
  expect(c.openForm).not.toHaveBeenCalled();
  expect(c.blankEntry).not.toHaveBeenCalled();
  expect(c.txs).toEqual([]);
});
test('downgrade removes the controls without deleting preferences, a protected guest cannot share values',async()=>{
  await draw(ctx);
  await click(Array.from(node.querySelectorAll('.wg-grid button'))[1]);
  await click(button('Save'));
  await draw({...ctx,entitlement:null});
  expect(button('Save')).toBeFalsy();
  expect(personal(ctx,'widgets').cards.flow).toBeTruthy();
  localStorage.setItem('movo.lock.v1',JSON.stringify({hash:'test-only'}));
  await draw(ctx);
  expect(node.querySelector('button[aria-label="Show amounts"]').disabled).toBe(true);
  expect(node.querySelector('.wg-face').textContent).toContain('••••');
});
test.each(signs)('%s fixed poses have their own coordinates, masked data cannot reveal reactions',sign=>{
  const poses=['rest','wave','celebrate','sleep','umbrella','garden'];
  expect(new Set(poses.map(p=>poseStyle(sign,p).backgroundPosition)).size).toBe(6);
  expect(poseFor({key:'companion',garden:true,pose:'umbrella'},false)).toBe('rest');
  expect(poseFor({key:'companion',garden:true,pose:'umbrella'},true)).toBe('umbrella');
  expect(poseFor({key:'goals',points:[100]},true)).toBe('celebrate');
});
