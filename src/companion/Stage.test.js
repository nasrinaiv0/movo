import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { mountStage, photograph } from './rig/stage';
import Stage from './Stage';

jest.mock('./rig/stage', () => ({ mountStage: jest.fn(), photograph: jest.fn(), loadLight: jest.fn() }));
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
  photograph.mockReset().mockReturnValue(null);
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

test('the last 3D picture stays while a sheet is open, without another drawing over it', async () => {
  const picture = document.createElement('canvas');
  cleanup.mockReturnValue(picture);
  render();
  show(true);
  await flush();
  render({ suspended: true });
  expect(node.querySelector('.companion-view').firstChild).toBe(picture);
  expect(node.querySelector('.companion-fallback')).toBeNull();
  expect(node.querySelector('[data-render="suspended"]')).not.toBeNull();
  render();
  show(true);
  await flush();
  expect(mountStage).toHaveBeenCalledTimes(2);
  expect(node.querySelector('[data-render="3d"]')).not.toBeNull();
});

test('reduced motion shows one settled picture per expression and starts no loop', async () => {
  const picture = document.createElement('canvas');
  photograph.mockReturnValue(picture);
  render({ paused: true, action: 'sad' });
  show(true);
  await act(async () => { jest.advanceTimersByTime(80); });
  expect(mountStage).not.toHaveBeenCalled();
  expect(photograph).toHaveBeenCalledTimes(1);
  expect(photograph.mock.calls[0].slice(1, 4)).toEqual(['aries', { accent: 'leaf', costume: false }, 'sad']);
  expect(node.querySelector('.companion-view').firstChild).toBe(picture);
  expect(node.querySelector('.companion-fallback')).toBeNull();
  render({ paused: true, action: 'happy' });
  await act(async () => { jest.advanceTimersByTime(80); });
  expect(photograph).toHaveBeenCalledTimes(2);
});

test('a device without graphics keeps the drawn artwork when motion is reduced', async () => {
  photograph.mockImplementation(() => { throw new Error('no_acceleration'); });
  render({ paused: true });
  show(true);
  await act(async () => { jest.advanceTimersByTime(80); });
  expect(node.querySelector('.companion-fallback img')).not.toBeNull();
});

test('a device that cannot keep up settles on the last picture and never starts another loop', async () => {
  const picture = document.createElement('canvas');
  render();
  show(true);
  await flush();
  act(() => mountStage.mock.calls[0][4]('slow', picture));
  show(true);
  await act(async () => { jest.advanceTimersByTime(80); });
  expect(node.querySelector('.companion-view').firstChild).toBe(picture);
  expect(node.querySelector('[data-render="still"][data-framing="studio"]')).not.toBeNull();
  act(() => root.render(null));
  render();
  show(true);
  await act(async () => { jest.advanceTimersByTime(80); });
  expect(mountStage).toHaveBeenCalledTimes(1);
});
