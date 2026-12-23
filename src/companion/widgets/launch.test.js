import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import useWidgetLaunch from './launch';
import { personal, storePersonal } from '../personal';
import { nativePlatform } from '../../lib/platform';

jest.mock('../../lib/platform',()=>({...jest.requireActual('../../lib/platform'),nativePlatform:jest.fn()}));
global.IS_REACT_ACT_ENVIRONMENT=true;
let root;
beforeEach(()=>{localStorage.clear();nativePlatform.mockReturnValue('ios');root=createRoot(document.createElement('div'));});
afterEach(()=>act(()=>root.unmount()));

const later='2099-01-01T00:00:00Z';
const plan={active:true,tier:'pro_plus',expiresAt:later,companion:{edition:'platinum',expiresAt:later}};
function open(key,cards,edit={},link={}) {
  const c={entitlement:plan,workspaceReady:true,workspaceEpoch:3,profileCurrent:()=>true,show:true,accountsView:[],
    go:jest.fn(),openGallery:jest.fn(),openBudgets:jest.fn(),blankEntry:jest.fn(),...edit};
  storePersonal(c,'widgets',{enabled:true,cards});
  expect(personal(c,'widgets').cards).toEqual(cards);
  const consume=jest.fn(),request={key,...link,at:Date.now(),epoch:3};
  const Probe=()=>{useWidgetLaunch(c,request,consume,true);return null;};
  act(()=>root.render(<Probe/>));
  expect(consume).toHaveBeenCalledWith(null);
  return c;
}
test.each([['flow','Transactions'],['recent','Transactions'],['categories','Transactions'],['planning','FinancialPlanning'],
  ['renewals','Subscriptions'],['bills','FinancialPlanning']])('a tap on %s opens %s, also from a mixed widget',(key,screen)=>{
  expect(open(key,{[key]:{privacy:true}}).go).toHaveBeenCalledWith(screen);
  const c=open(key,{mix:{}});
  expect(c.go).toHaveBeenCalledWith(screen);
  expect(c.openGallery).not.toHaveBeenCalled();
});
test.each([
  ['is not set up','flow',{bills:{}},{}],['is not in the plan','categories',{categories:{}},{entitlement:null}],
  ['has hidden balances','flow',{flow:{}},{show:false}],['mixes others','mix',{mix:{}},{}],
])('a card that %s opens its page in the gallery',(_,key,cards,edit)=>{
  const c=open(key,cards,edit);
  expect(c.openGallery).toHaveBeenCalledWith(key);
  expect(c.go).not.toHaveBeenCalled();
});
test('a widget added from the list of iOS opens its setup page, also when a mixed widget shows that card',()=>{
  const empty=open('flow',{mix:{}},{},{setup:true});
  expect(empty.openGallery).toHaveBeenCalledWith('flow');
  expect(empty.go).not.toHaveBeenCalled();
  // Set up in the meantime: nothing left to do on that page.
  expect(open('flow',{flow:{},mix:{}},{},{setup:true}).go).toHaveBeenCalledWith('Transactions');
});
test('Android keeps opening the gallery',()=>{
  nativePlatform.mockReturnValue('android');
  expect(open('flow',{flow:{}}).openGallery).toHaveBeenCalledWith('flow');
});
test('a category tile opens a blank expense in that category, whether or not the card shows amounts',()=>{
  expect(open('log',{glance:{wallet:'cash'}},{},{category:'transport'}).blankEntry).toHaveBeenCalledWith('expense','cash','transport');
  expect(open('log',{},{entitlement:null},{category:'food'}).blankEntry).toHaveBeenCalledWith('expense',undefined,'food');
});
test('quick add opens a blank entry and never fills in an amount',()=>{
  expect(open('income',{quick:{wallet:'cash'}}).blankEntry).toHaveBeenCalledWith('income','cash');
});
