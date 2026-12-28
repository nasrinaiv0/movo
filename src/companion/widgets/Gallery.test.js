import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import Gallery from './Gallery';
import * as bridge from './bridge';
import { cardIds, ids } from './catalog';
import { nativePlatform } from '../../lib/platform';
import { personal } from '../personal';
import { dayKey } from '../../lib/format';
import { poseFor, poseStyle } from './poses';
import { signs } from './catalog';

jest.mock('./bridge',()=>{
  const actual=jest.requireActual('./bridge');
  return {...actual,supportsWidgets:jest.fn(),getSurfaceStatus:jest.fn()};
});
jest.mock('../../lib/platform',()=>({...jest.requireActual('../../lib/platform'),nativePlatform:jest.fn()}));
global.IS_REACT_ACT_ENVIRONMENT = true;
let root, node;
beforeEach(()=>{
  localStorage.clear();
  nativePlatform.mockReturnValue('web');
  bridge.supportsWidgets.mockReturnValue(false);
  bridge.getSurfaceStatus.mockResolvedValue({});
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
test('one button takes a card to the Home Screen, and later saves keep the person\'s own switch',async()=>{
  bridge.supportsWidgets.mockReturnValue(true);
  bridge.getSurfaceStatus.mockResolvedValue({widget:true});
  await act(async()=>root.render(<Gallery c={ctx} initial="bills" onClose={()=>{}}/>));
  expect(button('Save')).toBeFalsy();
  await click(button('Show on Home Screen'));
  expect(personal(ctx,'widgets')).toMatchObject({enabled:true,cards:{bills:{privacy:true}}});
  expect(node.querySelector('[role=status]').textContent).toMatch(/^Hold the Home Screen/);
  expect(button('Show on Home Screen')).toBeFalsy();
  await click(button('Save'));
  expect(node.querySelector('[role=status]').textContent).toBe('Saved on this device');
  expect(personal(ctx,'widgets').enabled).toBe(true);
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
  const amounts=node.querySelector('button[aria-label="Show amounts"]');
  expect(amounts.disabled).toBe(false);
  await click(amounts);
  expect(amounts.getAttribute('aria-checked')).toBe('true');
  await click(button('Save'));
  expect(personal(ctx,'widgets').cards.flow.privacy).toBe(false);
  expect(node.querySelector('.wg-face').textContent).toContain('••••');
  expect(node.querySelector('.wg-more')).toBeNull();
});
test.each(signs)('%s fixed poses have their own coordinates, masked data cannot reveal reactions',sign=>{
  const poses=['rest','wave','celebrate','sleep','umbrella','garden'];
  expect(new Set(poses.map(p=>poseStyle(sign,p).backgroundPosition)).size).toBe(6);
  expect(poseFor({key:'companion',garden:true,pose:'umbrella'},false)).toBe('rest');
  expect(poseFor({key:'companion',garden:true,pose:'umbrella'},true)).toBe('umbrella');
  expect(poseFor({key:'goals',points:[100]},true)).toBe('celebrate');
});

test('enter, resume and end a private spending session without any financial write',async()=>{
  const c={...ctx,blankEntry:jest.fn()};
  await draw(c);
  await click(node.querySelector('.wg-gallery-links > button'));
  await click(button('Travel'));
  const amount=node.querySelector('input');
  const type=async value=>act(async()=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(amount,value);
    amount.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await type('1.993');
  await click(button('Start'));
  expect(node.querySelector('[role=alert]')).toBeTruthy();
  expect(personal(c,'activities')).toEqual({});
  await type('32.19');
  await click(button('Start'));
  expect(personal(c,'activities')).toMatchObject({kind:'travel',limit:3219,live:false,hidden:true});
  expect(node.querySelector('progress').value).toBe(0);
  expect(c.blankEntry).not.toHaveBeenCalled();
  await act(async()=>root.render(null));
  await act(async()=>root.render(<Gallery c={c} initial="session" onClose={()=>{}}/>));
  await click(button('Add transaction'));
  expect(c.blankEntry).toHaveBeenCalledWith('expense');
  await click(button('End session'));
  expect(personal(c,'activities')).toEqual({});
  expect(node.querySelector('progress')).toBeNull();
});

const at=label=>node.querySelector('button[aria-label="'+label+'"]');
const records=[
  {id:'a',type:'expense',amount:250,date:dayKey(new Date()),account_id:'cash',category:'food',merchant:'Private shop'},
  {id:'b',type:'income',amount:900,date:dayKey(new Date()),account_id:'cash',category:'income',merchant:'Employer'},
  {id:'c',type:'expense',amount:80,date:dayKey(new Date()),account_id:'cash',category:'transport',merchant:'Jeepney'},
];
test('iPhone adds Financial planning and the mixed widget, and draws the detailed cards',async()=>{
  nativePlatform.mockReturnValue('ios');
  const c={...ctx,txs:records,toBase:n=>n};
  await act(async()=>root.render(<Gallery c={c} initial="flow" onClose={()=>{}}/>));
  expect(node.querySelector('.wg-nav').textContent).toContain('2 / 27');
  expect(cardIds()).toHaveLength(27);
  // A new card hides its amounts, here too.
  expect(node.querySelector('.wd-face')).toBeNull();
  expect(node.querySelector('.wg-face').textContent).toContain('••••');
  await click(at('Show amounts'));
  expect(node.querySelectorAll('.wd-bars > i')).toHaveLength(14);
  const range=node.querySelector('option[value="week"]').closest('select');
  await act(async()=>{Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(range,'month');
    range.dispatchEvent(new Event('change',{bubbles:true}));});
  expect(node.querySelectorAll('.wd-bars > i')).toHaveLength(12);
  await click(button('Save'));
  expect(personal(c,'widgets').cards.flow).toMatchObject({range:'month',privacy:false,names:false});
});
test('names of shops stay off until the switch, and the web has no such switch',async()=>{
  const c={...ctx,txs:records,toBase:n=>n};
  await act(async()=>root.render(<Gallery c={c} initial="recent" onClose={()=>{}}/>));
  await click(at('Show amounts'));
  expect(at('Show names of shops and bills')).toBeNull();
  expect(node.querySelector('.wd-face')).toBeNull();
  nativePlatform.mockReturnValue('ios');
  await act(async()=>root.render(<Gallery key="ios" c={c} initial="recent" onClose={()=>{}}/>));
  await click(at('Show amounts'));
  expect(node.querySelector('.wd-lines').textContent).toMatch(/Food & Dining/);
  expect(node.querySelector('.wd-lines').textContent).not.toMatch(/Private shop/);
  await click(at('Show names of shops and bills'));
  expect(node.querySelector('.wd-lines').textContent).toMatch(/Private shop/);
});
test('a mixed widget keeps at least one part, and remembers the parts and the shuffle',async()=>{
  nativePlatform.mockReturnValue('ios');
  const c={...ctx,txs:records,toBase:n=>n};
  await act(async()=>root.render(<Gallery c={c} initial="mix" onClose={()=>{}}/>));
  const parts=()=>Array.from(node.querySelectorAll('.wg-parts button'));
  const on=()=>parts().filter(b=>b.getAttribute('aria-pressed')==='true');
  expect(parts()).toHaveLength(10);
  while(on().length>1)await click(on()[0]);
  expect(on()[0].disabled).toBe(true);
  await click(parts().find(b=>b.textContent==='Money flow'));
  await click(at('Shuffle'));
  await click(button('Save'));
  expect(personal(c,'widgets').cards.mix).toMatchObject({shuffle:false,privacy:true});
  expect(personal(c,'widgets').cards.mix.parts).toHaveLength(2);
  expect(personal(c,'widgets').cards.mix.parts[0]).toBe('flow');
});
test('Week by category starts with four categories, takes eight at most, and a tap on a bar shows that day',async()=>{
  nativePlatform.mockReturnValue('ios');
  const c={...ctx,txs:records,toBase:n=>n};
  await act(async()=>root.render(<Gallery c={c} initial="glance" onClose={()=>{}}/>));
  const shown=()=>Array.from(node.querySelectorAll('.wd-picks > span'));
  const bars=()=>Array.from(node.querySelectorAll('.wd-week button'));
  const picks=()=>Array.from(node.querySelectorAll('.wg-parts button'));
  const on=()=>picks().filter(b=>b.getAttribute('aria-pressed')==='true');
  // Without amounts the categories stay: they still open an expense. The bars say nothing.
  expect(shown().map(t=>t.firstChild.textContent)).toEqual(['Food','Bills','Shopping','Transport']);
  expect(node.querySelector('.wd-face').textContent).not.toMatch(/250|80/);
  expect(bars()).toHaveLength(0);
  expect(node.querySelectorAll('.wd-week .wd-stack[data-empty]')).toHaveLength(7);
  await click(at('Show amounts'));
  expect(node.querySelector('.wd-head').textContent).toMatch(/330.*Out · Today/);
  expect(shown()[0].textContent).toMatch(/250/);
  // Seven days, today last and chosen. Its bar is 76% food and 24% transport, with nothing left over.
  expect(bars()).toHaveLength(7);
  expect(bars().map(b=>b.getAttribute('aria-pressed')==='true')).toEqual([false,false,false,false,false,false,true]);
  expect(Array.from(bars()[6].querySelectorAll('i'),i=>i.style.flexGrow)).toEqual(['76','0','0','24','0']);
  await click(bars()[5]);
  expect(node.querySelector('.wd-head').textContent).toMatch(/Yesterday/);
  expect(shown()[0].textContent).not.toMatch(/250/);
  expect(picks()).toHaveLength(12);
  for(const more of picks().slice(4,8))await click(more);
  expect(on()).toHaveLength(8);
  expect(picks().filter(b=>b.disabled)).toHaveLength(4);
  await click(button('Save'));
  expect(personal(c,'widgets').cards.glance.tiles).toHaveLength(8);
});
test('only the iPhone gallery says what to ask Siri',async()=>{
  await act(async()=>root.render(<Gallery c={ctx} initial="gallery" onClose={()=>{}}/>));
  expect(node.querySelector('.wg-siri')).toBeNull();
  nativePlatform.mockReturnValue('ios');
  await act(async()=>root.render(<Gallery key="ios" c={ctx} initial="gallery" onClose={()=>{}}/>));
  expect(node.querySelector('.wg-siri').getAttribute('lang')).toBe('en');
  expect(node.querySelectorAll('.wg-siri li')).toHaveLength(6);
});
