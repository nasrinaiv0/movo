import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { mountStage } from './rig/stage';
import Stage from './Stage';

jest.mock('./rig/stage', () => ({ mountStage: jest.fn() }));
global.IS_REACT_ACT_ENVIRONMENT = true;

const prefs = { companionMode: 'studio' };
let node, root, visibility, cleanup, disconnect;
const flush = () => act(async () => { jest.advanceTimersByTime(22); });
const render = (changes = {}) => act(() => root.render(
  <Stage prefs={prefs} {...changes}><i>classic</i></Stage>));
const show = visible => act(() => visibility([{ isIntersecting: visible }]));
beforeEach(() => {
  jest.useFakeTimers();
  node = document.createElement('div');
  document.body.appendChild(node);
  root = createRoot(node);
  cleanup = jest.fn();
  disconnect = jest.fn();
  mountStage.mockReset().mockReturnValue(cleanup);
  global.IntersectionObserver = class {
    constructor(callback) { visibility = callback; }
    observe() {}
    disconnect() { disconnect(); }
  };
});
afterEach(() => {
  act(() => root.unmount());
  node.remove();
  delete global.IntersectionObserver;
  document.documentElement.classList.remove('movo-low-power', 'ios-reduce-motion');
  jest.useRealTimers();
});

test('no graphics setup until opted in and visible, changes in action reuse the actor', async () => {
  render({ prefs: {} });
  expect(node.textContent).toBe('classic');
  render();
  await flush();
  expect(mountStage).not.toHaveBeenCalled();
  show(true);
  await flush();
  expect(mountStage).toHaveBeenCalledTimes(1);
  render({ action: 'speaking', play: 2 });
  expect(mountStage.mock.calls[0][3].current).toMatchObject({ action: 'speaking', restart: 2 });
  show(false);
  expect(cleanup).toHaveBeenCalledTimes(1);
  show(true);
  await flush();
  act(() => window.dispatchEvent(new Event('pagehide')));
  expect(cleanup).toHaveBeenCalledTimes(2);
  act(() => window.dispatchEvent(new Event('pageshow')));
  await flush();
  render({ suspended: true });
  expect(cleanup).toHaveBeenCalledTimes(3);
  expect(disconnect).toHaveBeenCalled();
});

test.each(['movo-low-power','ios-reduce-motion'])('power and motion flags stop a visible renderer (%s)', async flag => {
  render();
  show(true);
  await flush();
  await act(async () => { document.documentElement.classList.add(flag); });
  expect(cleanup).toHaveBeenCalledTimes(1);
  expect(node.querySelector('[data-render="still"]')).not.toBeNull();
  await act(async () => { document.documentElement.classList.remove(flag); });
  await flush();
  expect(mountStage).toHaveBeenCalledTimes(2);
});

test('late idle callbacks are cancelled and unsupported graphics retain their fallback', async () => {
  render();
  show(true);
  render({ paused: true });
  await flush();
  expect(mountStage).not.toHaveBeenCalled();
  mountStage.mockImplementation(() => { throw new Error('no_acceleration'); });
  render();
  show(true);
  await flush();
  expect(node.querySelector('[data-render="fallback"] img')).not.toBeNull();
  act(() => node.querySelector('img').dispatchEvent(new Event('error')));
  expect(node.textContent).toBe('classic');
});
