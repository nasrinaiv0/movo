import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import MarketChart from './MarketChart';

global.IS_REACT_ACT_ENVIRONMENT = true;
const points = [5, 4, 7, 6, 8].map((value, index) => ({ date: `2026-11-0${index + 1}`, value }));
let host, root;
const show = props => act(() => root.render(<MarketChart points={points} label="Price chart" locale="en-US" formatValue={value => `P${value}`} {...props} />));
const reading = () => host.querySelector('.mk-readout').textContent;
const pointer = (type, clientX, pointerType = 'touch') => act(() => {
  const event = new MouseEvent(type, { bubbles: true, clientX });
  Object.defineProperty(event, 'pointerType', { value: pointerType });
  host.querySelector('.mk-scrub').dispatchEvent(event);
});

beforeEach(() => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

test('opens on the latest day and reads another day while a finger drags', () => {
  show();
  expect(reading()).toBe('P8Nov 5, 2026');
  host.querySelector('.mk-scrub').getBoundingClientRect = () => ({ left: 0, width: 112 });
  pointer('pointerdown', 6);
  expect(reading()).toBe('P5Nov 1, 2026');
  expect(host.querySelector('.mk-crosshair')).not.toBeNull();
  pointer('pointermove', 56);
  expect(reading()).toBe('P7Nov 3, 2026');
  pointer('pointerup', 56);
  expect(reading()).toBe('P8Nov 5, 2026');
  expect(host.querySelector('.mk-crosshair')).toBeNull();
});

test('a touch that only passes over the chart does not change the reading', () => {
  show();
  host.querySelector('.mk-scrub').getBoundingClientRect = () => ({ left: 0, width: 112 });
  pointer('pointermove', 6);
  expect(reading()).toBe('P8Nov 5, 2026');
  pointer('pointermove', 6, 'mouse');
  expect(reading()).toBe('P5Nov 1, 2026');
});

test('arrow keys move one day at a time and are announced', () => {
  show();
  const slider = host.querySelector('[role="slider"]');
  act(() => { slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); });
  expect(slider.getAttribute('aria-valuetext')).toBe('Nov 4, 2026: P6');
  act(() => { slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true })); });
  expect(slider.getAttribute('aria-valuenow')).toBe('0');
});

test('one point or a message draws no chart', () => {
  show({ points: points.slice(0, 1), message: 'No history' });
  expect(host.querySelector('[role="img"]')).toBeNull();
  expect(host.querySelector('[role="status"]').textContent).toBe('No history');
  expect(host.querySelector('[role="slider"]')).toBeNull();
});
