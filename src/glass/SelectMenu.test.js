import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import SelectMenus from './SelectMenu';
import { hasAppleMenus, nextItem, placeMenu } from './menuModel';
import { closeTopBackLayer, hasBackLayer } from '../lib/backNavigation';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root, changed;
function Form(props) {
  const [value, setValue] = useState('b');
  return <div className="movo-app"><SelectMenus /><label>Repeats<select value={value} {...props} onChange={e => { changed(e.target.value); setValue(e.target.value); }}>
    <option value="a">Weekly</option><option value="b">Monthly</option><optgroup label="Less often"><option value="c" disabled>Quarterly</option><option value="d">Yearly</option></optgroup>
  </select></label></div>;
}
const press = () => { const e = new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }); act(() => { host.querySelector('select').dispatchEvent(e); }); return e; };
const key = name => act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })); });
const menu = () => host.querySelector('[role="listbox"]');
beforeEach(() => { changed = jest.fn(); host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

test('a press opens the menu with the field name, its choices and the current one marked', () => {
  act(() => root.render(<Form />));
  expect(press().defaultPrevented).toBe(true);
  expect(menu().getAttribute('aria-label')).toBe('Repeats');
  expect([...menu().children].map(e => e.textContent)).toEqual(['Weekly', 'Monthly', 'Less often', 'Quarterly', 'Yearly']);
  expect(menu().querySelector('[aria-selected="true"]').textContent).toBe('Monthly');
});

test('choosing runs the screen\'s own change handler once and closes the menu', () => {
  act(() => root.render(<Form />)); press();
  act(() => menu().lastChild.click());
  expect(changed.mock.calls).toEqual([['d']]);
  expect(host.querySelector('select').value).toBe('d');
  expect(menu()).toBeNull();
  expect(document.activeElement).toBe(host.querySelector('select'));
});

test('choosing the current or a disabled option changes nothing', () => {
  act(() => root.render(<Form />)); press();
  act(() => menu().children[3].click());
  expect(menu()).not.toBeNull();
  act(() => menu().children[1].click());
  expect(menu()).toBeNull();
  expect(changed).not.toHaveBeenCalled();
});

test('the keyboard moves past headings and disabled options, and Back or Escape closes only the menu', () => {
  act(() => root.render(<Form />)); press();
  key('ArrowDown');
  expect(menu().querySelector('[data-active]').textContent).toBe('Yearly');
  key('Escape');
  expect(menu()).toBeNull();
  press(); expect(hasBackLayer()).toBe(true);
  act(() => { closeTopBackLayer(); });
  expect(menu()).toBeNull();
  expect(hasBackLayer()).toBe(false);
  press(); key('w'); key('Enter');
  expect(changed.mock.calls).toEqual([['a']]);
});

test('a disabled field and Apple phones keep the system behaviour', () => {
  act(() => root.render(<Form disabled />));
  expect(press().defaultPrevented).toBe(false);
  expect(menu()).toBeNull();
  expect(hasAppleMenus({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)' })).toBe(true);
  expect(hasAppleMenus({ userAgent: 'Mozilla/5.0 (Macintosh)', maxTouchPoints: 5 })).toBe(true);
  expect(hasAppleMenus({ userAgent: 'Mozilla/5.0 (Linux; Android 16)', maxTouchPoints: 5 })).toBe(false);
});

test('the menu opens on the roomier side and stays on the screen, down to 320px', () => {
  const view = { top: 0, width: 320, height: 600 };
  const low = placeMenu({ left: 150, right: 310, top: 520, bottom: 564, width: 160 }, 900, view);
  expect(low.top).toBeGreaterThanOrEqual(12);
  expect(low.top + low.height).toBeLessThanOrEqual(514);
  expect(low.left).toBeGreaterThanOrEqual(12);
  expect(low.left + low.width).toBeLessThanOrEqual(308);
  expect(low.origin).toBe('right bottom');
  expect(placeMenu({ left: 16, right: 304, top: 80, bottom: 124, width: 288 }, 200, view)).toEqual({ left: 16, top: 130, width: 288, height: 200, origin: 'left top' });
  expect(nextItem([{ heading: 'x' }], -1, 'ArrowDown')).toBeNull();
});
