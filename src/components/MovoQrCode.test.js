import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import MovoQrCode from './MovoQrCode';
import { closeTopBackLayer, hasBackLayer } from '../lib/backNavigation';

global.IS_REACT_ACT_ENVIRONMENT = true;

const proto = Object.getPrototypeOf(document.createElement('dialog'));
const originalShow = Object.getOwnPropertyDescriptor(proto, 'showModal');
const originalClose = Object.getOwnPropertyDescriptor(proto, 'close');
beforeEach(() => {
  Object.defineProperty(proto, 'showModal', { configurable: true, value() { this.setAttribute('open', ''); } });
  Object.defineProperty(proto, 'close', { configurable: true, value() { this.removeAttribute('open'); } });
});
afterEach(() => {
  if (originalShow) Object.defineProperty(proto, 'showModal', originalShow);
  else delete proto.showModal;
  if (originalClose) Object.defineProperty(proto, 'close', originalClose);
  else delete proto.close;
});

test.each(['ios', 'android'])('%s download enlarges the same rounded code without moving focus into the sheet', store => {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const root = createRoot(el);
  const url = 'https://movo.nasrinai.com/api/download?platform=' + store;
  try {
    act(() => root.render(<MovoQrCode store={store} value={url} size={156} title="Download MOVO" />));
    const trigger = el.querySelector('button');
    trigger.focus();
    act(() => trigger.click());
    const dialog = el.querySelector('dialog');
    const svg = dialog.querySelector('.movo-qr-dialog-content > svg');
    expect(svg.querySelector('image').getAttribute('href')).toContain('image%2Fpng');
    expect(svg.innerHTML).toBe(trigger.querySelector('svg').innerHTML);
    expect(document.activeElement).toBe(dialog.querySelector('button'));
    act(() => dialog.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(document.activeElement).toBe(trigger);
    expect(el.querySelector('dialog')).toBeNull();
  } finally {
    act(() => root.unmount());
    el.remove();
  }
});

test('enlarges the same branded SVG, dismisses on Back and Escape, and discards a replaced QR', () => {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const root = createRoot(el);
  const render = value => act(() => root.render(<MovoQrCode value={value} size={112} title="Sample QR" buttonClassName="referral-qr-code" />));
  const value = 'https://example.invalid/sample';
  try {
    render(value);
    const trigger = el.querySelector('.referral-qr-code');
    trigger.focus();
    act(() => trigger.click());
    let dialog = el.querySelector('dialog');
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.querySelector('.movo-qr-dialog-content > svg').getAttribute('viewBox')).toBe(trigger.querySelector('svg').getAttribute('viewBox'));
    expect(dialog.querySelector('svg image').getAttribute('href')).toBe(trigger.querySelector('svg image').getAttribute('href'));
    expect(dialog.querySelector('.movo-qr-dialog-content > svg').innerHTML).toBe(trigger.querySelector('svg').innerHTML);
    expect(hasBackLayer()).toBe(true);
    act(() => { closeTopBackLayer(); });
    expect(el.querySelector('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    act(() => trigger.click());
    dialog = el.querySelector('dialog');
    act(() => dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
    expect(el.querySelector('dialog')).toBeNull();
    act(() => trigger.click());
    render('https://example.invalid/replaced');
    expect(el.querySelector('dialog')).toBeNull();
    expect(hasBackLayer()).toBe(false);
  } finally {
    act(() => root.unmount());
    el.remove();
  }
});
