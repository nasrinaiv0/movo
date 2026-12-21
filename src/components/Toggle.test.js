import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Toggle } from './ui';

global.IS_REACT_ACT_ENVIRONMENT = true;

let host, root, change;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  change = jest.fn();
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

function render(props) {
  act(() => root.render(<Toggle label="Reminders" checked={false} onChange={change} {...props} />));
  return host.querySelector('[role="switch"]');
}

function pointer(button, type, x, y = 12, id = 1) {
  const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, detail: 1 });
  Object.defineProperty(event, 'pointerId', { value: id });
  act(() => { button.dispatchEvent(event); });
}

test('the switch stays controlled and accepts one button activation at a time', () => {
  const button = render({ describedBy: 'detail' });
  expect(button.type).toBe('button');
  expect(button.getAttribute('aria-label')).toBe('Reminders');
  expect(button.getAttribute('aria-describedby')).toBe('detail');
  expect(button.querySelector('.toggle-track').getAttribute('aria-hidden')).toBe('true');
  pointer(button, 'pointerdown', 8);
  pointer(button, 'pointerup', 9);
  pointer(button, 'click', 9);
  expect(change.mock.calls).toEqual([[true]]);
  // A device permission prompt can decline the change.
  expect(button.getAttribute('aria-checked')).toBe('false');
  render({ checked: true });
  act(() => button.click());
  expect(change.mock.calls).toEqual([[true], [false]]);
});

test.each([['ltr', 1], ['rtl', -1]])('a %s slide commits once, a slide back cancels', (dir, sign) => {
  host.dir = dir;
  const button = render();
  pointer(button, 'pointerdown', 32);
  pointer(button, 'pointermove', 32 + 18 * sign);
  expect(button.hasAttribute('data-dragging')).toBe(true);
  pointer(button, 'pointerup', 32 + 18 * sign);
  pointer(button, 'click', 32 + 18 * sign);
  expect(button.hasAttribute('data-dragging')).toBe(false);
  expect(change.mock.calls).toEqual([[true]]);
  render({ checked: true });
  pointer(button, 'pointerdown', 32);
  pointer(button, 'pointermove', 32 - 18 * sign);
  pointer(button, 'pointerup', 32 - 2 * sign);
  pointer(button, 'click', 32 - 2 * sign);
  expect(change.mock.calls).toEqual([[true]]);
  // Keyboard and assistive clicks are independent of pointer suppression.
  act(() => button.click());
  expect(change.mock.calls).toEqual([[true], [false]]);
});

test('scroll, cancelled gestures and disabled controls cannot change a preference', () => {
  const button = render();
  pointer(button, 'pointerdown', 14);
  pointer(button, 'pointermove', 18, 34);
  pointer(button, 'pointerup', 18, 34);
  pointer(button, 'click', 18, 34);
  pointer(button, 'pointerdown', 14);
  pointer(button, 'pointermove', 31);
  pointer(button, 'pointercancel', 33);
  expect(button.hasAttribute('data-dragging')).toBe(false);
  render({ disabled: true, reason: 'Unavailable' });
  expect(button.disabled).toBe(true);
  expect(button.title).toBe('Unavailable');
  pointer(button, 'pointerdown', 10);
  pointer(button, 'pointermove', 30);
  pointer(button, 'pointerup', 30);
  act(() => button.click());
  expect(change).not.toHaveBeenCalled();
});

describe('switch styling', () => {
  const fs = require('fs');
  const path = require('path');
  const postcss = require('postcss');
  const selectors = file => {
    const found = [];
    postcss.parse(fs.readFileSync(file, 'utf8')).walkRules(rule => found.push(...rule.selectors));
    return found;
  };

  it('leaves the switch to Toggle.css so no older rule moves or resizes its track', () => {
    // The pre-Toggle rules translated `.toggle > span`, which is now the whole
    // track: the knob slid out of the pill on iPad and iPhone.
    const app = selectors(path.join(__dirname, '..', 'App.css'));
    expect(app.filter(sel => /\.toggle(?![\w-])/.test(sel) && !/:not\(\.toggle\)|:has\(> \.toggle\)/.test(sel))).toEqual([]);
  });

  it('moves the knob with a calm ease-out, never an overshooting curve', () => {
    const css = fs.readFileSync(path.join(__dirname, 'Toggle.css'), 'utf8');
    const curves = [...css.matchAll(/cubic-bezier\(([^)]+)\)/g)].map(m => m[1].split(',').map(Number));
    expect(curves.length).toBeGreaterThan(0);
    curves.forEach(([, y1, , y2]) => { expect(y1).toBeLessThanOrEqual(1); expect(y2).toBeLessThanOrEqual(1); });
  });
});
