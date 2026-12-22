import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Sheet } from './ui';
import SearchOverlay from './SearchOverlay';
import { canAnimate } from '../lib/motion';
import { closeTopBackLayer, hasBackLayer } from '../lib/backNavigation';

jest.mock('../lib/motion', () => ({ ...jest.requireActual('../lib/motion'), canAnimate: jest.fn(() => false) }));
global.IS_REACT_ACT_ENVIRONMENT = true;

let host, root;
beforeEach(() => {
  host = document.createElement('div');
  host.className = 'movo-app';
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  canAnimate.mockReturnValue(false);
  jest.useRealTimers();
  expect(hasBackLayer()).toBe(false);
});
const key = name => act(() => {
  document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key:name, bubbles:true, cancelable:true }));
});

test('Tab, Escape and Back belong to the top sheet, then return to the opener', () => {
  const outer = jest.fn();
  const inner = jest.fn();
  const render = open => act(() => root.render(<>
    <Sheet title="Parent" onClose={outer}><button id="opener">Details</button></Sheet>
    {open && <Sheet title="Child" onClose={inner}><button>Save</button></Sheet>}
  </>));
  render(false);
  const opener = host.querySelector('#opener');
  opener.focus();
  render(true);
  key('Tab');
  expect(document.activeElement).toBe(host.querySelectorAll('.sheet-close')[1]);
  key('Escape');
  expect(inner).toHaveBeenCalledTimes(1);
  expect(outer).not.toHaveBeenCalled();
  render(false);
  expect(document.activeElement).toBe(opener);
  act(() => { closeTopBackLayer(); });
  expect(outer).toHaveBeenCalledTimes(1);
});

test('search over a sheet consumes Escape without dropping the existing edit', () => {
  const outer = jest.fn(), search = jest.fn();
  act(() => root.render(<>
    <Sheet title="Parent" onClose={outer}><input defaultValue="draft" /></Sheet>
    <SearchOverlay txs={[]} show onClose={search} />
  </>));
  key('Escape');
  expect(search).toHaveBeenCalledTimes(1);
  expect(outer).not.toHaveBeenCalled();
});

test('an exit timer cannot dismiss the next sheet after replacement', () => {
  jest.useFakeTimers();
  canAnimate.mockReturnValue(true);
  const close = jest.fn();
  act(() => root.render(<Sheet key="one" title="First" onClose={close} />));
  key('Escape');
  act(() => root.render(<Sheet key="two" title="Next" onClose={close} />));
  act(() => jest.advanceTimersByTime(300));
  expect(close).not.toHaveBeenCalled();
});

test('an open sheet keeps the page still until the last stacked sheet closes; inline sheets do not', () => {
  const locked = () => document.documentElement.classList.contains('movo-scroll-locked');
  act(() => root.render(<Sheet title="Outer" onClose={() => {}}>outer</Sheet>));
  expect(locked()).toBe(true);
  act(() => root.render(<><Sheet title="Outer" onClose={() => {}}>outer</Sheet><Sheet title="Inner" onClose={() => {}}>inner</Sheet></>));
  act(() => root.render(<Sheet title="Outer" onClose={() => {}}>outer</Sheet>));
  expect(locked()).toBe(true);
  act(() => root.render(<Sheet key="embedded" title="Embedded" inline onClose={() => {}}>embedded</Sheet>));
  expect(locked()).toBe(false);
  act(() => root.render(null));
  expect(locked()).toBe(false);
});

test('search keeps the page still while it is open', () => {
  const locked = () => document.documentElement.classList.contains('movo-scroll-locked');
  act(() => root.render(<SearchOverlay txs={[]} show refDate={new Date('2026-12-21T00:00:00Z')} onOpen={() => {}} onClose={() => {}} />));
  expect(locked()).toBe(true);
  act(() => root.render(null));
  expect(locked()).toBe(false);
});
