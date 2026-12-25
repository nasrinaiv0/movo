import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Toggle } from '../components/ui';
import { SQUASH } from './toggleSquash';
import { canAnimate } from './motion';

jest.mock('./motion', () => ({ ...jest.requireActual('./motion'), canAnimate: jest.fn() }));
global.IS_REACT_ACT_ENVIRONMENT = true;

let host, root, animate;
const show = checked => act(() => root.render(<Toggle label="Reminders" checked={checked} onChange={() => {}} />));
beforeEach(() => {
  canAnimate.mockReturnValue(true);
  animate = jest.fn(() => ({ cancel: jest.fn() }));
  Element.prototype.animate = animate;
  window.CSS = { supports: () => true };
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); delete Element.prototype.animate; delete window.CSS; });

test('the knob squashes once when the setting changes, never when the page opens or a tap is refused', () => {
  show(true);
  act(() => host.querySelector('button').click()); // the parent keeps the old value
  show(true);
  expect(animate).not.toHaveBeenCalled();
  show(false);
  expect(animate).toHaveBeenCalledTimes(1);
  expect(animate.mock.calls[0][1]).toMatchObject({ pseudoElement: '::after' });
});

test('reduced motion and browsers without a separate travel keep the plain knob', () => {
  canAnimate.mockReturnValue(false);
  show(true); show(false);
  canAnimate.mockReturnValue(true);
  window.CSS.supports = () => false;
  show(true);
  expect(animate).not.toHaveBeenCalled();
});

test('the knob starts and ends at its own shape and only gets wider and flatter in between', () => {
  expect([SQUASH[0].scale, SQUASH[SQUASH.length - 1].scale]).toEqual(['1 1', '1 1']);
  const [x, y] = SQUASH[1].scale.split(' ').map(Number);
  expect(x).toBeGreaterThan(1);
  expect(y).toBeLessThan(1);
});
