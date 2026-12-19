import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { App as CapApp } from '@capacitor/app';
import { MovoNative } from './native';
import useShortcutInbox from './useShortcutInbox';

jest.mock('@capacitor/app', () => ({ App: { addListener: jest.fn() } }));
jest.mock('./native', () => ({ MovoNative: { addListener: jest.fn(), consumeShortcutRequest: jest.fn() } }));
global.IS_REACT_ACT_ENVIRONMENT = true;

const income = { kind: 'income', amount: '99', merchant: 'Work' };
const received = jest.fn();
const listeners = {};
const removed = jest.fn();
let root;
function Consumer(props) {
  useShortcutInbox(props);
  return null;
}
const render = props => act(async () => {
  root.render(<React.StrictMode><Consumer enabled ready epoch={1} onRequest={received} {...props} /></React.StrictMode>);
});
beforeEach(() => {
  jest.clearAllMocks();
  const listen = async (name, callback) => {
    listeners[name] = callback;
    return { remove: () => { if (listeners[name] === callback) delete listeners[name]; removed(); } };
  };
  CapApp.addListener.mockImplementation(listen);
  MovoNative.addListener.mockImplementation(listen);
  MovoNative.consumeShortcutRequest.mockResolvedValue({});
  root = createRoot(document.createElement('div'));
});
afterEach(async () => { await act(async () => root.unmount()); });

test('an inactive platform or locked app never pulls financial details', async () => {
  await render({ enabled: false });
  await render({ ready: false });
  expect(MovoNative.addListener).not.toHaveBeenCalled();
  expect(MovoNative.consumeShortcutRequest).not.toHaveBeenCalled();
  MovoNative.consumeShortcutRequest.mockResolvedValueOnce({ request: income });
  await render({});
  expect(received).toHaveBeenCalledTimes(1);
  expect(received).toHaveBeenCalledWith(income);
});

test('a cold launch, foreground signal and resume use only the one-shot inbox', async () => {
  MovoNative.consumeShortcutRequest.mockResolvedValueOnce({ request: income });
  await render({});
  expect(received).toHaveBeenCalledTimes(1);
  const updated = jest.fn();
  await render({ onRequest: updated });
  MovoNative.consumeShortcutRequest.mockResolvedValueOnce({ request: { kind: 'scheduled' } });
  await listeners.shortcutReady({ kind: 'expense', amount: '999' });
  expect(updated).toHaveBeenLastCalledWith({ kind: 'scheduled' });
  await listeners.resume();
  expect(updated).toHaveBeenCalledTimes(1);
  await render({ ready: false });
  expect(listeners).toEqual({});
  expect(removed).toHaveBeenCalled();
});

test('a signal during an empty read gets another read, never two concurrent reads', async () => {
  let finish;
  MovoNative.consumeShortcutRequest.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await render({});
  await listeners.shortcutReady();
  await listeners.resume();
  expect(MovoNative.consumeShortcutRequest).toHaveBeenCalledTimes(1);
  MovoNative.consumeShortcutRequest.mockResolvedValueOnce({ request: income });
  await act(async () => finish({}));
  expect(MovoNative.consumeShortcutRequest).toHaveBeenCalledTimes(2);
  expect(received).toHaveBeenCalledTimes(1);
});

test('owner replacement discards the old native request without delivering it or an in-flight reply', async () => {
  let finish;
  MovoNative.consumeShortcutRequest.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await render({});
  await render({ enabled: false });
  await render({ epoch: 2, ready: false });
  expect(MovoNative.consumeShortcutRequest).toHaveBeenLastCalledWith({ discard: true });
  await act(async () => finish({ request: income }));
  expect(received).not.toHaveBeenCalled();
  await render({ epoch: 2 });
  expect(received).not.toHaveBeenCalled();
});

test('only accepts one delivery of each native request ID, even across resume or an owner switch', async () => {
  const id='b79c2a00-7f47-4c32-94f2-f6e18a363275';
  const request={ ...income,requestID:id };
  MovoNative.consumeShortcutRequest.mockResolvedValue({ request });
  await render({});
  await listeners.resume();
  await listeners.shortcutReady();
  await render({epoch:3});
  await listeners.resume();
  expect(received).toHaveBeenCalledTimes(1);
  MovoNative.consumeShortcutRequest.mockResolvedValue({request:{ ...income,requestID:'not-an-id' }});
  await listeners.resume();
  expect(received).toHaveBeenCalledTimes(1);
});
