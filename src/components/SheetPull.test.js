import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Sheet } from './ui';
import { rubberBand } from '../lib/sheetPull';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root, close;
beforeEach(() => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); close = jest.fn(); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

const touch = (type, target, y, x = 100) => {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : [{ clientX: x, clientY: y }] });
  act(() => { target.dispatchEvent(event); });
  return event;
};
const drag = (target, ...ys) => { touch('touchstart', target, ys[0]); const moves = ys.slice(1).map(y => touch('touchmove', target, y)); touch('touchend', target, 0); return moves; };
const show = (children, props) => act(() => root.render(<Sheet title="Entry" onClose={close} {...props}>{children}</Sheet>));
const offset = () => host.querySelector('.sheet').style.transform;

test('a sheet follows a pull on its content and closes past the dismissal distance', () => {
  show(<p>Row</p>);
  const row = host.querySelector('p');
  touch('touchstart', row, 100);
  expect(touch('touchmove', row, 160).defaultPrevented).toBe(true);
  touch('touchmove', row, 190);
  expect(offset()).toBe('translateY(30px)');
  touch('touchmove', row, 290);
  touch('touchend', row, 0);
  expect(close).toHaveBeenCalledTimes(1);
});

test('content that is scrolled down, pushed up or moved sideways scrolls as usual', () => {
  show(<div className="list"><p>Row</p></div>);
  const list = host.querySelector('.list'), row = host.querySelector('p');
  Object.defineProperty(list, 'scrollTop', { value: 40, configurable: true });
  expect(drag(row, 100, 300)[0].defaultPrevented).toBe(false);
  Object.defineProperty(list, 'scrollTop', { value: 0 });
  expect(drag(row, 100, 60, 400)[0].defaultPrevented).toBe(false);
  touch('touchstart', row, 100, 100);
  expect(touch('touchmove', row, 110, 200).defaultPrevented).toBe(false);
  touch('touchend', row, 0);
  expect(close).not.toHaveBeenCalled();
  expect(offset()).toBe('');
});

test('a form gives a little and comes back, so a stray pull cannot lose what was typed', () => {
  show(<><input /><p>Row</p></>);
  const row = host.querySelector('p');
  touch('touchstart', row, 100);
  touch('touchmove', row, 110);
  touch('touchmove', row, 700);
  const moved = Number(offset().match(/[\d.]+/)[0]);
  expect(moved).toBeGreaterThan(20);
  expect(moved).toBeLessThan(64);
  touch('touchend', row, 0);
  expect(close).not.toHaveBeenCalled();
  expect(offset()).toBe('');
});

test('sliders and centred dialogs keep their own gestures', () => {
  show(<input type="range" />);
  expect(drag(host.querySelector('input'), 100, 300)[0].defaultPrevented).toBe(false);
  show(<p>Question</p>, { center: true });
  expect(drag(host.querySelector('p'), 100, 400)[0].defaultPrevented).toBe(false);
  expect(close).not.toHaveBeenCalled();
});

test('the grabber resists an upward pull and returns', () => {
  show(<p>Row</p>);
  const handle = host.querySelector('.sheet-handle');
  const send = (type, clientY) => act(() => { handle.dispatchEvent(new MouseEvent(type, { bubbles: true, clientY })); });
  send('pointerdown', 300); send('pointermove', 100);
  const moved = Number(offset().match(/-?[\d.]+/)[0]);
  expect(moved).toBeLessThan(-8);
  expect(moved).toBeGreaterThan(-18);
  send('pointerup', 100);
  expect(offset()).toBe('');
  expect(close).not.toHaveBeenCalled();
});

test('the rubber band never passes its limit', () => {
  expect(rubberBand(0, 18)).toBe(0);
  expect(rubberBand(10, 18)).toBeGreaterThan(3);
  expect(rubberBand(1e6, 18)).toBeLessThanOrEqual(18);
});
