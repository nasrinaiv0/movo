import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {ConfirmHost} from './ConfirmDialog';
import SessionDevices from './SessionDevices';
import {deviceList,removeDevice} from '../lib/liveSessions';
import {revokeOtherSessions} from '../lib/financeRepository';

jest.mock('../lib/liveSessions',()=>({
  deviceList:jest.fn(),removeDevice:jest.fn(),isRevoked:e=>e.code==='PT401'
}));
jest.mock('../lib/financeRepository',()=>({revokeOtherSessions:jest.fn()}));
const me={id:'self',current:true,type:'iphone'};
const other={id:'other',current:false,type:'android'};
const third={id:'third',current:false,type:'ipad'};
let root,host,props,devices;
const button=label=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent===label);
const click=element=>act(async()=>{element.click();});
const render=()=>act(async()=>{root.render(<ConfirmHost><SessionDevices {...props}/></ConfirmHost>);});
beforeEach(()=>{
  global.IS_REACT_ACT_ENVIRONMENT=true;
  jest.clearAllMocks();
  devices=[me,other,third];
  deviceList.mockImplementation(async()=>devices);
  removeDevice.mockImplementation(async(owner,d)=>{devices=devices.filter(x=>x.id!==d.id);});
  revokeOtherSessions.mockImplementation(async()=>{devices=[me];});
  host=document.createElement('div');document.body.appendChild(host);root=createRoot(host);
  props={owner:'owner',current:()=>true,onRevoked:jest.fn(),onUpdate:jest.fn(),signOutAll:jest.fn(),onClose:jest.fn()};
});
afterEach(()=>{
  act(()=>root.unmount());host.remove();
  delete global.IS_REACT_ACT_ENVIRONMENT;
});
test('the current device has no per-device exit and an unrelated session survives a confirmed sign-out',async()=>{
  await render();
  const rows=document.querySelectorAll('.movo-devices li');
  expect(rows).toHaveLength(3);
  expect(rows[0].textContent).toContain('This device');
  expect(rows[0].querySelector('button')).toBeNull();
  await click(rows[1].querySelector('button'));
  expect(removeDevice).not.toHaveBeenCalled();
  await click(document.querySelector('.confirm-accept'));
  expect(removeDevice).toHaveBeenCalledWith('owner',other);
  expect(revokeOtherSessions).not.toHaveBeenCalled();
  expect(props.signOutAll).not.toHaveBeenCalled();
  expect(props.onUpdate).toHaveBeenLastCalledWith([me,third]);
  expect(document.querySelectorAll('.movo-devices li')).toHaveLength(2);
});
test('cancelling others leaves every device in place and global logout is a separate action',async()=>{
  await render();
  await click(button('Sign out of other devices'));
  await click(document.querySelector('.confirm-cancel'));
  expect(revokeOtherSessions).not.toHaveBeenCalled();
  await click(button('Sign out of other devices'));
  await click(document.querySelector('.confirm-accept'));
  expect(revokeOtherSessions).toHaveBeenCalledTimes(1);
  expect(props.onUpdate).toHaveBeenLastCalledWith([me]);
  expect(props.signOutAll).not.toHaveBeenCalled();
  await click(button('Sign out of all devices'));
  expect(props.signOutAll).toHaveBeenCalledTimes(1);
});
test('a changed session during confirmation blocks the action',async()=>{
  await render();
  await click(button('Sign out of other devices'));
  devices=[{...me,id:'replacement'},other];
  await click(document.querySelector('.confirm-accept'));
  expect(revokeOtherSessions).not.toHaveBeenCalled();
  expect(document.querySelector('.confirm-error')).not.toBeNull();
});
test('a timed out response does not repeat an already completed revocation',async()=>{
  removeDevice.mockImplementationOnce(async()=>{devices=[me,third];throw Error('timeout');});
  await render();
  await click(document.querySelector('.movo-devices li button'));
  await click(document.querySelector('.confirm-accept'));
  expect(document.querySelector('.confirm-error')).not.toBeNull();
  await click(document.querySelector('.confirm-accept'));
  expect(removeDevice).toHaveBeenCalledTimes(1);
  expect(props.onUpdate).toHaveBeenLastCalledWith([me,third]);
});
test('failed device retrieval is recoverable and a revoked current device forces the app gate',async()=>{
  deviceList.mockRejectedValueOnce(Error('timeout')).mockRejectedValueOnce({code:'PT401'});
  await render();
  expect(document.querySelector('.movo-devices [role=alert]')).not.toBeNull();
  await click(button('Try again'));
  expect(props.onRevoked).toHaveBeenCalledTimes(1);
  expect(props.onUpdate).not.toHaveBeenCalled();
});
