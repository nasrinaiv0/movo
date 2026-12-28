import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { dayKey } from '../../lib/format';
import { nativePlatform } from '../../lib/platform';
import { financialFrame, useFrame } from '../finance/frame';
import { observeProtection } from '../accounts/protection';
import { encode, ownedDirectory } from '../accounts/record';
import { personal, storePersonal } from '../personal';
import * as bridge from './bridge';
import Gallery from './Gallery';
import Publisher from './Publisher';

jest.mock('./bridge',()=>({...jest.requireActual('./bridge'),openPublisher:jest.fn(),clearWidgetCards:jest.fn(),
  supportsWidgets:()=>true,getSurfaceStatus:async()=>({widget:true}),supportsActivity:()=>false}));
jest.mock('../finance/frame',()=>({...jest.requireActual('../finance/frame'),useFrame:jest.fn()}));
jest.mock('../../lib/platform',()=>({...jest.requireActual('../../lib/platform'),nativePlatform:jest.fn()}));
global.IS_REACT_ACT_ENVIRONMENT=true;

const owner='11111111-1111-4111-8111-111111111111';
const c={session:{user:{id:owner}},base:'PHP',today:dayKey(new Date()),can:()=>false,prefs:{},workspaceReady:true,
  workspaceEpoch:1,profileCurrent:()=>true,show:true,accountsView:[],txs:[
    {type:'income',amount:987,date:dayKey(new Date()),user_id:owner},
  ]};
const data=financialFrame(c,{loaded:true,accounts:[],summary:{position:{
  availableMoney:987,netWorth:987,assets:987,liabilities:0,reservedForGoals:0,
}}});
let root,node,plugin,frame;
const toggle=()=>node.querySelector('[role="switch"][aria-label="Show amounts"]');
const row=()=>toggle().closest('.wg-switch');
const click=async el=>{expect(el).toBeTruthy();await act(async()=>{el.click();});};
const render=async (key='one')=>act(async()=>{root.render(<>
  <Publisher c={c}/><Gallery key={key} c={c} initial="daily" onClose={()=>{}}/>
</>);});
const save=()=>click(node.querySelector('.wg-actions .primary-button'));
const flush=()=>act(async()=>{jest.advanceTimersByTime(250);});
const lastRow=()=>JSON.parse(plugin.publish.mock.calls.at(-1)[0].packet).rows[0];
const lock=async on=>act(async()=>{
  if(on)localStorage.setItem('movo.lock.v1',JSON.stringify({hash:'fixture'}));
  else localStorage.removeItem('movo.lock.v1');
  window.dispatchEvent(new Event('movo-privacy-change'));
});

beforeEach(()=>{
  jest.useFakeTimers();
  localStorage.clear();
  nativePlatform.mockReturnValue('android');
  plugin={clear:jest.fn(async()=>{}),publish:jest.fn(async()=>{})};
  const delivery=bridge.delivery(plugin);
  bridge.openPublisher.mockImplementation(delivery.open);
  bridge.clearWidgetCards.mockImplementation(delivery.reset);
  frame={data,retry:jest.fn(async()=>{})};
  useFrame.mockImplementation(()=>frame);
  node=document.createElement('div');
  document.body.appendChild(node);
  root=createRoot(node);
});
afterEach(async()=>{
  await act(async()=>{root.unmount();});
  observeProtection(null);
  node.remove();
  delete HTMLInputElement.prototype.switch;
  jest.useRealTimers();
});

test.each(['ios','android'])('%s label and switch change only this card and survive reopening',async platform=>{
  nativePlatform.mockReturnValue(platform);
  if(platform==='ios')Object.defineProperty(HTMLInputElement.prototype,'switch',{configurable:true,value:false});
  await render();
  expect(toggle().tagName).toBe(platform==='ios'?'INPUT':'BUTTON');
  expect(node.querySelector('.wg-face').textContent).toContain('••••');
  await click(row().firstElementChild);
  expect(node.querySelector('.wg-face').textContent).toContain('987');
  expect(plugin.publish).not.toHaveBeenCalled();
  await save();await flush();
  expect(personal(c,'widgets')).toMatchObject({enabled:true,cards:{daily:{privacy:false}}});
  expect(lastRow()).toMatchObject({hidden:false});
  await render('again');
  expect(node.querySelector('.wg-face').textContent).toContain('987');
  await click(toggle().closest('.toggle'));
  await save();await flush();
  expect(lastRow().hidden).toBe(true);
  expect(lastRow()).not.toHaveProperty('primary');
  expect(personal(c,'widgets').cards.daily.privacy).toBe(true);
});

test('a signed-in user may choose amounts under App Lock, but only a fresh unprotected widget reveals them',async()=>{
  await lock(true);
  await render();
  expect(toggle().disabled).toBe(false);
  await click(toggle());await save();await flush();
  expect(personal(c,'widgets').cards.daily.privacy).toBe(false);
  expect(node.textContent).toContain('App lock is on.');
  expect(document.getElementById(toggle().getAttribute('aria-describedby')).textContent)
    .toContain('Amounts stay hidden until protection is off and your data is up to date.');
  expect(node.textContent).not.toContain('987');
  expect(lastRow().hidden).toBe(true);
  expect(lastRow()).not.toHaveProperty('primary');
  await lock(false);await flush();
  expect(node.querySelector('.wg-face').textContent).toContain('987');
  expect(lastRow().hidden).toBe(false);
  await lock(true);
  expect(node.textContent).not.toContain('987');
  expect(lastRow().hidden).toBe(true);
  await click(toggle());await save();
  await lock(false);await flush();
  expect(lastRow().hidden).toBe(true);
});

test('an offline appearance edit keeps the prior choice and exposes no cached totals',async()=>{
  storePersonal(c,'widgets',{enabled:true,cards:{daily:{privacy:false},quick:{privacy:true}}});
  frame={...frame,data:{...data,offline:true}};
  await render();
  await click(node.querySelector('.wg-swatches button[aria-label="Blue"]'));
  await save();await flush();
  expect(personal(c,'widgets').cards).toMatchObject({daily:{privacy:false,accent:'sky'},quick:{privacy:true}});
  expect(toggle().disabled).toBe(false);
  expect(node.textContent).toContain('Offline');
  expect(node.textContent).not.toContain('987');
  expect(lastRow().hidden).toBe(true);
  frame={...frame,data};
  await render();await flush();
  expect(lastRow().hidden).toBe(false);
  expect(JSON.parse(plugin.publish.mock.calls.at(-1)[0].packet).rows[1].hidden).toBe(true);
});

test('a transient native rejection clears the widget and does not disable later saves',async()=>{
  plugin.publish.mockRejectedValueOnce(new Error('widget_unavailable'));
  await render();
  const initialClears=plugin.clear.mock.calls.length;
  await save();await flush();
  const clears=plugin.clear.mock.calls.length;
  expect(clears).toBe(initialClears+1);
  await click(toggle());await save();await flush();
  expect(plugin.publish).toHaveBeenCalledTimes(2);
  expect(lastRow().hidden).toBe(false);
  expect(plugin.clear).toHaveBeenCalledTimes(clears);
});

test('a saved choice is sent before leaving the foreground, including turning amounts back off',async()=>{
  await render();await click(toggle());await save();
  expect(lastRow().hidden).toBe(false);
  await click(toggle());await save();
  expect(lastRow().hidden).toBe(true);
  expect(lastRow()).not.toHaveProperty('primary');
});

test('a biometric profile may remember the preference but cannot expose amounts, including in the grid',async()=>{
  const d=ownedDirectory(JSON.stringify({user:{id:owner},access_token:'synthetic',refresh_token:'fixture',expires_at:1800000000}),owner);
  d.slots[0].biometric=true;
  observeProtection(encode(d),true);
  await render();await click(toggle());await save();await flush();
  expect(personal(c,'widgets').cards.daily.privacy).toBe(false);
  expect(lastRow().hidden).toBe(true);
  expect(node.textContent).toContain('Amounts stay hidden until protection is off and your data is up to date.');
  expect(node.textContent).not.toContain('987');
  await click(node.querySelector('.wg-nav button'));
  expect(node.querySelector('.wg-grid').textContent).not.toContain('987');
  expect(node.querySelector('.wg-grid .wg-face').textContent).toContain('••••');
});

test('failed deliveries get just one retry and revocation invalidates even a scheduled write',async()=>{
  plugin.publish.mockRejectedValue(new Error('widget_unavailable'));
  await render();await click(toggle());await save();await flush();
  await act(async()=>{jest.advanceTimersByTime(1200);});
  expect(plugin.publish).toHaveBeenCalledTimes(2);
  await act(async()=>{jest.advanceTimersByTime(3000);});
  expect(plugin.publish).toHaveBeenCalledTimes(2);
  await click(toggle());await save();await flush();
  expect(plugin.publish).toHaveBeenCalledTimes(3);
  await bridge.clearWidgetCards();
  await act(async()=>{jest.advanceTimersByTime(1200);});
  expect(plugin.publish).toHaveBeenCalledTimes(3);
});

test('a retry cannot send visible amounts after the app leaves the foreground',async()=>{
  plugin.publish.mockRejectedValueOnce(new Error('widget_unavailable'));
  await render();await click(toggle());await save();await flush();
  const hidden=jest.spyOn(document,'hidden','get').mockReturnValue(true);
  try {
    await act(async()=>{jest.advanceTimersByTime(1200);});
    expect(plugin.publish).toHaveBeenCalledTimes(1);
  } finally {hidden.mockRestore();}
  await act(async()=>{document.dispatchEvent(new Event('visibilitychange'));});
  await flush();
  expect(plugin.publish).toHaveBeenCalledTimes(2);
  expect(lastRow().hidden).toBe(false);
});
