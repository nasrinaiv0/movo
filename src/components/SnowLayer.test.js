import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

global.IS_REACT_ACT_ENVIRONMENT = true;
const mounted = [];
const render = element => {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  act(() => root.render(element));
  mounted.push([root, container]);
  return { container };
};
afterEach(() => { while (mounted.length) { const [root, container] = mounted.pop(); act(() => root.unmount()); container.remove(); } });

let mockAnimate = true;
jest.mock('../lib/motion', () => ({ canAnimate: () => mockAnimate }));
// eslint-disable-next-line import/first
import SnowLayer, { snowFlakes } from './SnowLayer';

afterEach(() => { mockAnimate = true; });

test('flakes come in three depths and are the same on every render', () => {
  const flakes = snowFlakes();
  expect(new Set(flakes.map(f => f.depth))).toEqual(new Set(['far', 'mid', 'near']));
  expect(snowFlakes()).toEqual(flakes);
  for (const { style } of flakes) {
    expect(JSON.stringify(style)).not.toMatch(/NaN|Infinity|url\(/);
    expect(parseFloat(style['--x'])).toBeGreaterThanOrEqual(0);
    expect(parseFloat(style['--x'])).toBeLessThanOrEqual(100);
  }
  const size = depth => flakes.filter(f => f.depth === depth).map(f => parseFloat(f.style['--size']));
  expect(Math.max(...size('far'))).toBeLessThan(Math.min(...size('near')));
});

test('snow is decorative and takes no taps', () => {
  const { container } = render(<SnowLayer />);
  const layer = container.querySelector('.movo-snow');
  expect(layer.getAttribute('aria-hidden')).toBe('true');
  expect(layer.querySelectorAll('.flake').length).toBe(snowFlakes().length);
});

test('no snow is drawn when motion is reduced', () => {
  mockAnimate = false;
  const { container } = render(<SnowLayer />);
  expect(container.querySelector('.movo-snow')).toBeNull();
});
