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
