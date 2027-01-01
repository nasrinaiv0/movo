import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useUnderHeader } from './useUnderHeader';

global.IS_REACT_ACT_ENVIRONMENT = true;
const html = document.documentElement;
let observers;
beforeEach(() => {
  observers = [];
  global.IntersectionObserver = class {
    constructor(callback, options) { this.callback = callback; this.options = options; this.active = true; observers.push(this); }
    observe() {}
    disconnect() { this.active = false; }
  };
});
afterEach(() => { delete global.IntersectionObserver; html.className = ''; document.body.innerHTML = ''; });

function Pill() { return <main style={{ paddingTop: 124 }}><button ref={useUnderHeader()}>December</button></main>; }
const show = () => {
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  act(() => root.render(<Pill />));
  return { root, button: host.querySelector('button') };
};
const pass = (observer, top, ratio) => observer.callback([{ intersectionRatio: ratio, boundingClientRect: { top } }]);

test('the pill hides only while it is behind the native header', () => {
  html.className = 'native-chrome';
  const { root, button } = show();
  expect(observers[0].options).toEqual({ rootMargin: '-124px 0px 0px 0px', threshold: 1 });
  pass(observers[0], 127, 0.75); expect(button.hasAttribute('data-under-header')).toBe(false);
  pass(observers[0], 222, 1); expect(button.hasAttribute('data-under-header')).toBe(false);
  pass(observers[0], 120, 0.6); expect(button.hasAttribute('data-under-header')).toBe(true);
  // Below the screen it is only out of view, not under the header.
  pass(observers[0], 860, 0); expect(button.hasAttribute('data-under-header')).toBe(false);
  act(() => root.unmount());
  expect(observers[0].active).toBe(false);
});

test('a late frame from a previous bar size cannot hide the restored month', async () => {
  html.className = 'native-chrome';
  const { root, button } = show();
  button.parentNode.style.paddingTop = '84px';
  html.classList.add('ios-interface');
  await act(async () => {});
  pass(observers[1], 110, 1);
  pass(observers[0], 28, 0);
  expect(button.hasAttribute('data-under-header')).toBe(false);
  act(() => root.unmount());
});

test('the web and Android never hide it, and it follows the native bar when that appears or goes', async () => {
  const { root, button } = show();
  expect(observers).toHaveLength(0);
  html.className = 'native-chrome';
  await act(async () => {});
  expect(observers).toHaveLength(1);
  pass(observers[0], 100, 0);
  html.className = '';
  await act(async () => {});
  expect(button.hasAttribute('data-under-header')).toBe(false);
  expect(observers[0].active).toBe(false);
  act(() => root.unmount());
});
