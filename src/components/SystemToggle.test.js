import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Toggle, ToggleRow } from './ui';
import { nativePlatform } from '../lib/platform';

jest.mock('../lib/platform', () => ({ ...jest.requireActual('../lib/platform'), nativePlatform: jest.fn() }));
global.IS_REACT_ACT_ENVIRONMENT = true;

let host, root, change;
beforeEach(() => {
  // iOS 17.4 and later: WebKit offers the system's switch.
  Object.defineProperty(HTMLInputElement.prototype, 'switch', { value: true, configurable: true });
  nativePlatform.mockReturnValue('ios');
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  change = jest.fn();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  delete HTMLInputElement.prototype.switch;
});

const input = () => host.querySelector('input[type="checkbox"][switch]');
const area = () => host.querySelector('label.toggle');
test('a caption and the system switch have independent labels that activate only once', () => {
  act(() => root.render(<ToggleRow label="Auto for card" caption="Auto" checked={false} onChange={change} />));
  expect(host.querySelector('label label')).toBeNull();
  const caption = host.querySelector('label[for]');
  expect(caption.control).toBe(input());
  expect(caption.textContent).toBe('Auto');
  act(() => caption.click());
  expect(change).toHaveBeenCalledTimes(1);
  expect(change).toHaveBeenCalledWith(true);
  expect(input().checked).toBe(false);
});
const render = props => act(() => root.render(<Toggle label="Reminders" checked={false} onChange={change} {...props} />));
test('the shared toggle exposes only its current position for a UIKit face on every iOS generation', () => {
  render({ checked:true });
  expect(area().dataset.iosSwitch).toBe('true');
  render({ checked:false });
  expect(area().dataset.iosSwitch).toBe('false');
  delete HTMLInputElement.prototype.switch;
  render({ checked:true });
  expect(host.querySelector('[role="switch"]').dataset.iosSwitch).toBe('true');
});
function pointer(type, x, y = 12, detail = 1) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, detail });
  Object.defineProperty(event, 'pointerId', { value: 1 });
  act(() => { area().dispatchEvent(event); });
}

test('the iPhone app uses the system switch with the same name, note and state', () => {
  render({ describedBy: 'detail', checked: true });
  expect(input().getAttribute('role')).toBe('switch');
  expect(input().getAttribute('aria-label')).toBe('Reminders');
  expect(input().getAttribute('aria-describedby')).toBe('detail');
  expect(input().checked).toBe(true);
  expect(area().hasAttribute('data-no-edge-swipe')).toBe(true);
  expect(host.querySelector('button')).toBeNull();
});

test.each([['the web', 'web', true], ['Android', 'android', true], ['an iPhone before iOS 17.4', 'ios', false]])(
  '%s keeps the drawn switch', (name, platform, supported) => {
    nativePlatform.mockReturnValue(platform);
    if (!supported) delete HTMLInputElement.prototype.switch;
    render();
    expect(input()).toBeNull();
    expect(host.querySelector('button[role="switch"]').getAttribute('aria-checked')).toBe('false');
  });

test('one tap asks once, and a refused change leaves the switch as it was', () => {
  render();
  pointer('pointerdown', 20);
  pointer('pointerup', 21);
  pointer('click', 21);
  expect(change.mock.calls).toEqual([[true]]);
  expect(input().checked).toBe(false); // for example a device permission that was declined
  render({ checked: true });
  expect(input().checked).toBe(true);
  act(() => input().click()); // VoiceOver and a keyboard press the switch itself
  expect(change.mock.calls).toEqual([[true], [false]]);
});

test.each([['ltr', 1], ['rtl', -1]])('a %s slide shows the new state and asks once at the end', (dir, sign) => {
  host.dir = dir;
  render();
  pointer('pointerdown', 32);
  pointer('pointermove', 32 + 18 * sign);
  expect(input().checked).toBe(true);
  expect(change).not.toHaveBeenCalled();
  pointer('pointerup', 32 + 18 * sign);
  pointer('click', 32 + 18 * sign);
  expect(change.mock.calls).toEqual([[true]]);
  expect(input().checked).toBe(false); // the owner has not accepted it yet
});

test('sliding back, or a cancelled slide, changes nothing', () => {
  render();
  pointer('pointerdown', 32);
  pointer('pointermove', 50);
  pointer('pointermove', 33);
  expect(input().checked).toBe(false);
  pointer('pointerup', 33);
  pointer('click', 33);
  pointer('pointerdown', 32);
  pointer('pointermove', 50);
  pointer('pointercancel', 50);
  expect(input().checked).toBe(false);
  expect(change).not.toHaveBeenCalled();
});

test('scrolling from a switch never changes it', () => {
  render();
  pointer('pointerdown', 20, 12);
  pointer('pointermove', 22, 40);
  pointer('pointerup', 22, 60);
  pointer('click', 22, 60);
  expect(change).not.toHaveBeenCalled();
  expect(input().checked).toBe(false);
});

test('a disabled switch gives its reason and cannot change', () => {
  render({ disabled: true, reason: 'Unavailable' });
  expect(input().disabled).toBe(true);
  expect(area().title).toBe('Unavailable');
  pointer('pointerdown', 10);
  pointer('pointermove', 40);
  pointer('pointerup', 40);
  pointer('click', 40);
  act(() => input().click());
  expect(change).not.toHaveBeenCalled();
});

test('a row label around the switch changes it once', () => {
  function Row() {
    const [on, setOn] = useState(false);
    return <label className="row"><span>Reminders</span>
      <Toggle label="Reminders" checked={on} onChange={value => { change(value); setOn(value); }} /></label>;
  }
  act(() => root.render(<Row />));
  act(() => host.querySelector('.row > span').click());
  expect(change.mock.calls).toEqual([[true]]);
  pointer('click', 20);
  expect(change.mock.calls).toEqual([[true], [false]]);
  expect(input().checked).toBe(false);
});
