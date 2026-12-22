import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { Sheet } from './ui';

let host; let root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div'); host.className = 'movo-app';
  document.body.appendChild(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

const tab = (shiftKey = false) => act(() => {
  document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true }));
});

test('a sheet opens with focus on itself, not on its Close button, and Tab still stays inside', () => {
  act(() => root.render(<Sheet title="Quick add" onClose={() => {}}><button type="button">First</button><button type="button">Last</button></Sheet>));
  const dialog = document.querySelector('[role="dialog"]');
  expect(document.activeElement).toBe(dialog);
  tab();
  expect(document.activeElement.className).toContain('sheet-close');
  dialog.focus();
  tab(true);
  expect(document.activeElement.textContent).toBe('Last');
});

test('only the front sheet receives Escape and Tab, then returns focus to the opener', () => {
  const outer = jest.fn();
  function Nested() {
    const [open, setOpen] = React.useState(false);
    return <Sheet title="Outer" onClose={outer}>
      <button type="button" id="open" onClick={() => setOpen(true)}>Open</button>
      {open && <Sheet title="Inner" onClose={() => setOpen(false)}>
        <button type="button" hidden>Hidden</button>
        <button type="button" id="last">Last</button>
        <div hidden><button type="button">Hidden child</button></div>
      </Sheet>}
    </Sheet>;
  }
  act(() => root.render(<Nested />));
  const trigger = host.querySelector('#open');
  act(() => { trigger.focus(); trigger.click(); });
  const top = host.querySelector('[aria-label="Inner"]');
  expect(document.activeElement).toBe(top);
  tab(true);
  expect(document.activeElement).toBe(host.querySelector('#last'));
  tab();
  expect(document.activeElement).toBe(top.querySelector('.sheet-close'));
  act(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
  expect(outer).not.toHaveBeenCalled();
  expect(top.isConnected).toBe(false);
  expect(document.activeElement).toBe(trigger);
});

test('a handled key or a canceled drag cannot dismiss a sheet', () => {
  const close = jest.fn();
  act(() => root.render(<Sheet title="Entry" onClose={close}><input /></Sheet>));
  const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
  esc.preventDefault();
  act(() => document.dispatchEvent(esc));
  expect(close).not.toHaveBeenCalled();
  const handle = host.querySelector('.sheet-handle');
  for (const [event, clientY] of [['pointerdown', 50], ['pointermove', 200], ['pointercancel', 200]]) {
    act(() => handle.dispatchEvent(new MouseEvent(event, { bubbles: true, clientY })));
  }
  expect(close).not.toHaveBeenCalled();
  expect(host.querySelector('.sheet').style.transform).toBe('');
});

test('closing a sheet cannot fire a stale timer against a replacement screen', () => {
  jest.useFakeTimers();
  const motion = jest.spyOn(require('../lib/motion'), 'canAnimate').mockReturnValue(true);
  try {
    const close = jest.fn();
    act(() => root.render(<Sheet title="Entry" onClose={close} />));
    act(() => host.querySelector('.sheet-close').click());
    act(() => root.render(null));
    act(() => jest.advanceTimersByTime(500));
    expect(close).not.toHaveBeenCalled();
  } finally { motion.mockRestore(); jest.useRealTimers(); }
});
