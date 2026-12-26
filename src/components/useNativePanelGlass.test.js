import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ConfirmHost, useConfirm } from './ConfirmDialog';
import { configureSheetGlass } from '../lib/nativeSheetGlass';

jest.mock('../lib/motion', () => ({ canAnimate: jest.fn(() => false) }));

global.IS_REACT_ACT_ENVIRONMENT = true;

const flush = () => act(async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve(); });

function bridge() {
  return {
    captureSheetBackdrop: jest.fn(async () => ({ captured: true })),
    showSheetGlass: jest.fn(async () => ({ shown: true })),
    updateSheetGlass: jest.fn(async () => {}),
    hideSheetGlass: jest.fn(async () => {}),
    releaseSheetBackdrop: jest.fn(async () => {}),
  };
}

let confirm; let app; let root;
function Probe() { confirm = useConfirm(); return null; }

beforeEach(async () => {
  app = document.createElement('div');
  app.className = 'movo-app glass-on'; app.setAttribute('data-appearance', 'light');
  document.body.appendChild(app);
  root = createRoot(app);
  await act(async () => root.render(<ConfirmHost><Probe /></ConfirmHost>));
});
afterEach(() => { act(() => root.unmount()); app.remove(); configureSheetGlass(null); document.documentElement.className = ''; });

test('iOS: a confirmation is captured, then opens over the native glass and gives it back on close', async () => {
  const native = bridge();
  configureSheetGlass({ platform: 'ios', bridge: native });
  let answer;
  act(() => { answer = confirm({ title: 'Delete record?' }); });
  // Hidden for the capture, so the snapshot never contains the dialog itself.
  const layer = document.querySelector('.confirm-layer');
  expect(layer.hasAttribute('data-glass-capture')).toBe(true);
  await flush();
  expect(native.captureSheetBackdrop).toHaveBeenCalledTimes(1);
  expect(layer.hasAttribute('data-glass-capture')).toBe(false);
  expect(native.showSheetGlass).toHaveBeenCalledWith(expect.objectContaining({ id: expect.stringMatching(/^sheet-\d+$/), tintAlpha: expect.any(Number) }));
  expect(document.querySelector('.confirm-backdrop').hasAttribute('data-glass-active')).toBe(true);
  expect(document.documentElement.classList.contains('native-sheet-glass')).toBe(true);

  await act(async () => { document.querySelector('.confirm-cancel').dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  await flush();
  expect(await answer).toBe(false);
  expect(native.hideSheetGlass).toHaveBeenCalled();
  expect(native.releaseSheetBackdrop).toHaveBeenCalled();
  expect(document.documentElement.classList.contains('native-sheet-glass')).toBe(false);
});

test('web, Android and Reduce Transparency keep the opaque dialog without calling the bridge', async () => {
  const native = bridge();
  configureSheetGlass({ platform: 'web', bridge: native });
  await act(async () => { confirm({ title: 'Log out?' }); });
  await flush();
  expect(document.querySelector('.confirm-layer').hasAttribute('data-glass-capture')).toBe(false);
  expect(native.captureSheetBackdrop).not.toHaveBeenCalled();
  expect(document.querySelector('.confirm-backdrop').hasAttribute('data-glass-active')).toBe(false);
});
