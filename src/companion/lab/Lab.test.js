import React, {act} from 'react';
import {createRoot} from 'react-dom/client';
import { Tools } from './Lab';
import { personal, storePersonal } from '../personal';
import { readPrice } from '../finance/priceScan';

jest.mock('../finance/priceScan',()=>({readPrice:jest.fn()}));
global.IS_REACT_ACT_ENVIRONMENT=true;
const expiresAt='2099-01-01T00:00:00Z';
const pro={active:true,tier:'pro',expiresAt};
const plus={...pro,tier:'pro_plus'};
const platinum={...plus,companion:{edition:'platinum',expiresAt}};
const ctx={entitlement:platinum,base:'PHP',today:'2026-10-01',can:()=>true,plan:'pro_plus',prefs:{},
  workspaceReady:true,workspaceEpoch:2,show:true,profileCurrent:()=>true,openPlans:jest.fn()};
const frame={owner:null,epoch:2,today:ctx.today,code:'PHP',money:n=>(n/100).toFixed(2),cash:150000,worth:300000,
  reserved:20000,budgets:[],goals:[{id:'a',name:'Trip',target:40000,saved:20000}],plans:[],
  obligations:[{id:'y',day:'2026-10-03',due:20000,name:'Known bill'}],
  rows:Array.from({length:6},(_,i)=>[
    {day:'2026-0'+(i+4)+'-01',type:'income',amount:60000,merchant:'Pay'},
    {day:'2026-0'+(i+4)+'-08',type:'expense',amount:30000,merchant:'Rent'},
  ]).flat()};
let root,node;
beforeEach(()=>{
  localStorage.clear();
  node=document.createElement('div');
  document.body.appendChild(node);
  root=createRoot(node);
});
afterEach(()=>{act(()=>root.unmount());node.remove();});
const draw=async (key,c=ctx,f=frame)=>act(async()=>{
  root.render(<Tools key={key} initial={key} c={c} f={f} onClose={()=>{}}/>);
});
const button=label=>Array.from(node.querySelectorAll('button')).find(b=>b.textContent===label);
const click=async name=>{expect(button(name)).toBeTruthy();await act(async()=>button(name).click());};
const change=async (label,value)=>{
  const element=Array.from(node.querySelectorAll('label')).find(n=>n.firstChild.textContent===label)?.querySelector('input,select');
  expect(element).toBeTruthy();
  await act(async()=>{
    const select=element.tagName==='SELECT';
    Object.getOwnPropertyDescriptor(select?HTMLSelectElement.prototype:HTMLInputElement.prototype,'value').set.call(element,value);
    element.dispatchEvent(new Event(select?'change':'input',{bubbles:true}));
  });
};

test('all three horizons and controlled assumptions show a deficit without changing records',async()=>{
  const before=JSON.stringify(frame);
  await draw('index');
  await click('Money weather');
  expect(node.querySelector('.lab-clouds')).not.toBeNull();
  for(const n of [7,30,90]){
    await click(n+' days');
    expect(node.querySelector('input[type="range"]').max).toBe(String(n));
  }
  await change('Other spending · Per day','100');
  expect(node.querySelector('.lab-storm')).not.toBeNull();
  expect(node.textContent).toContain('-7700.00');
  await change('Expected income','7800');
  expect(node.querySelector('.lab-hero')).toBeNull();
  await change('Payday','2026-12-20');
  expect(node.querySelector('.lab-storm')).not.toBeNull();
  expect(node.textContent).toContain('100.00');
  expect(JSON.stringify(frame)).toBe(before);
});
test('unusable, hidden and mismatched frames never show financial values',async()=>{
  for(const changed of [{show:false},{workspaceReady:false},{workspaceEpoch:3},{profileCurrent:()=>false},
    {today:'2026-10-02'},{base:'JPY'},{session:{user:{id:'b'}}}]){
    await draw('weather',{...ctx,...changed});
    expect(node.querySelector('.lab-hero')).toBeNull();
    expect(node.textContent).not.toContain('Known bill');
  }
});
test('only verified grants unlock forecasts, with explicit horizon and sensitivity controls',async()=>{
  await draw('machine',{...ctx,entitlement:null});
  await click('View plans');
  expect(ctx.openPlans).toHaveBeenCalled();
  for(const entitlement of [pro,plus,{...platinum,companion:{edition:'platinum',expiresAt:'2000-01-01'}}]){
    await draw('machine',{...ctx,entitlement});
    expect(node.querySelector('input[type=range]').max).toBe('12');
    expect(node.querySelectorAll('.lab-variant')).toHaveLength(2);
  }
  await draw('retire');
  expect(node.querySelector('input[type=range]').max).toBe('360');
  expect(node.querySelectorAll('.lab-variant')).toHaveLength(4);
  expect(node.querySelector('.lab-hero').textContent).toContain('-9300.00');
  await click('Yearly');
  expect(node.querySelector('.lab-hero input').max).toBe('3');
  await change('Scenario','raise');
  expect(node.querySelector('.lab-hero')).toBeNull();
  await change('New income','750');
  expect(node.querySelector('.lab-hero').textContent).toContain('17700.00');
  await change('Scenario range (%)','50.01');
  expect(node.querySelector('.lab-hero')).toBeNull();
});
test('simulation profile only saves opt-in and edits. Turn off and erase remain available after expiry',async()=>{
  await draw('twin');
  expect(node.textContent).not.toContain('Cash runway');
  await click('Enable');
  expect(node.textContent).toContain('Cash runway');
  expect(personal(ctx,'twin')).toEqual({enabled:true,code:'PHP'});
  await change('Monthly expenses','625.34');
  await click('Save changes');
  expect(personal(ctx,'twin').expenses).toBe(62534);
  expect(JSON.stringify(localStorage)).not.toContain('62534');
  await draw('twin',{...ctx,entitlement:plus});
  expect(node.textContent).not.toContain('Cash runway');
  await click('Turn off');
  expect(personal(ctx,'twin').enabled).toBe(false);
  await click('Delete profile');
  await click('Cancel');
  expect(personal(ctx,'twin').expenses).toBe(62534);
  await click('Delete profile');
  await click('Delete');
  expect(personal(ctx,'twin')).toEqual({});
  expect(frame.rows).toHaveLength(12);
});
test('bad saved defaults cannot expose a result and can be erased',async()=>{
  storePersonal(ctx,'twin',{enabled:true,code:'PHP',income:-1});
  await draw('twin');
  expect(node.querySelector('.lab-hero')).toBeNull();
  await click('Delete profile');await click('Delete');
  expect(personal(ctx,'twin')).toEqual({});
});
test('OCR needs a separate review. Old callbacks cannot apply a price after a switch',async()=>{
  let valid=true,resolve;
  await draw('purchase',{...ctx,profileCurrent:()=>valid});
  const field=node.querySelector('input[type=file]');
  Object.defineProperty(field,'files',{value:[new File(['data'],'price.png')]});
  readPrice.mockResolvedValueOnce('21.72');
  await act(async()=>field.dispatchEvent(new Event('change',{bubbles:true})));
  expect(node.querySelector('.lab-hero')).toBeNull();
  await click('Use amount');
  expect(node.textContent).toContain('1478.28');
  readPrice.mockImplementationOnce(()=>new Promise(done=>{resolve=done;}));
  await act(async()=>field.dispatchEvent(new Event('change',{bubbles:true})));
  valid=false;
  await act(async()=>resolve('18.99'));
  expect(button('Use amount')).toBeUndefined();
  expect(node.textContent).not.toContain('18.99');
});
