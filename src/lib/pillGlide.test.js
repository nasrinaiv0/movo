import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { pillEdges, pillFrames, usePillGlide } from './pillGlide';
import { canAnimate } from './motion';

jest.mock('./motion', () => ({ canAnimate: jest.fn() }));
global.IS_REACT_ACT_ENVIRONMENT = true;

const A = { left: 4, right: 104 };
const B = { left: 304, right: 384 };

test('the pill starts and ends exactly on the two choices and never leaves the space between them', () => {
  [[A, B], [B, A]].forEach(([from, to]) => {
    expect(pillEdges(from, to, 0)).toEqual(from);
    expect(pillEdges(from, to, 1)).toEqual(to);
    let before = from;
    for (let p = 0.02; p <= 1; p += 0.02) {
      const now = pillEdges(from, to, p);
      expect(now.left).toBeGreaterThanOrEqual(4);
      expect(now.right).toBeLessThanOrEqual(384);
      expect(now.right).toBeGreaterThan(now.left);
      // Neither edge ever moves backwards, so there is no bounce.
      const direction = Math.sign(to.left - from.left);
      expect((now.left - before.left) * direction).toBeGreaterThanOrEqual(-1e-9);
      expect((now.right - before.right) * direction).toBeGreaterThanOrEqual(-1e-9);
      before = now;
    }
  });
});

test('the pill is longer on the way than at rest, and round at both ends', () => {
  const middle = pillEdges(A, { left: 304, right: 404 }, 0.5);
  expect(middle.right - middle.left).toBeCloseTo(135);
  const frames = pillFrames(A, B, '10px');
  expect(frames[0]).toEqual({ clipPath: 'inset(0px 280px 0px 0px round 10px)' });
  expect(frames[frames.length - 1]).toEqual({ clipPath: 'inset(0px 0px 0px 300px round 10px)' });
});

let host, root, animations;
const Row = ({ value, keys = ['a', 'b', 'c'] }) => {
  const row = usePillGlide(value);
  return <div ref={row}>{keys.map(key => <button key={key} aria-pressed={value === key}>{key}</button>)}</div>;
};
const show = props => act(() => root.render(<Row {...props} />));
const row = () => host.firstChild;
const pills = () => host.querySelectorAll('.pill-glide');

beforeEach(() => {
  canAnimate.mockReturnValue(true);
  animations = [];
  Element.prototype.animate = function animate(frames, options) {
    const animation = { target: this, frames, options, cancel: jest.fn(), effect: { getComputedTiming: () => ({ progress: 0.5 }) } };
    animations.push(animation);
    return animation;
  };
  const place = el => Array.from(el.parentNode.querySelectorAll('button')).indexOf(el);
  jest.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function left() { return 4 + 100 * place(this); });
  jest.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => 100);
  host = document.createElement('div');
  document.head.innerHTML = '<style>button { background-color: rgba(0, 0, 0, 0); } button[aria-pressed="true"] { background-color: rgb(255, 255, 255); }</style>';
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.head.innerHTML = '';
  delete Element.prototype.animate;
  jest.restoreAllMocks();
});

test('a new choice moves one hidden pill and leaves no trace when it arrives', () => {
  show({ value: 'a' });
  expect(pills()).toHaveLength(0);
  show({ value: 'c' });
  expect(pills()).toHaveLength(1);
  expect(pills()[0].getAttribute('aria-hidden')).toBe('true');
  const [, , last] = host.querySelectorAll('button');
  expect(last.style.getPropertyValue('background')).toBe('transparent');
  act(() => animations[0].onfinish());
  expect(pills()).toHaveLength(0);
  expect(row().hasAttribute('data-pill-glide')).toBe(false);
  host.querySelectorAll('button').forEach(button => expect(button.style).toHaveLength(0));
});

test('chips with a fill of their own keep it under the pill', () => {
  document.head.innerHTML = '<style>button { background-color: rgb(230, 230, 235); } button[aria-pressed="true"] { background-color: rgb(6, 110, 60); }</style>';
  show({ value: 'a' });
  show({ value: 'b' });
  expect(Array.from(host.querySelectorAll('.pill-rest'), box => box.style.backgroundColor)).toEqual(Array(3).fill('rgb(230, 230, 235)'));
  expect(pills()[0].style.backgroundColor).toBe('rgb(6, 110, 60)');
  act(() => animations[0].onfinish());
  expect(host.querySelectorAll('span')).toHaveLength(0);
  host.querySelectorAll('button').forEach(button => expect(button.style).toHaveLength(0));
});

test('a second choice on the way takes over from where the pill is', () => {
  show({ value: 'a' });
  show({ value: 'c' });
  show({ value: 'a' });
  expect(pills()).toHaveLength(1);
  const { left, right } = pillEdges({ left: 4, right: 104 }, { left: 204, right: 304 }, 0.5);
  const moves = animations.filter(a => a.target.className === 'pill-glide');
  expect(moves[1].frames[0].clipPath).toBe(`inset(0px 0px 0px ${left - 4}px round 0px)`);
  expect(right).toBeGreaterThan(left);
});

test('nothing glides without motion, on a rerender, in a wrapped row, or after the page is gone', () => {
  show({ value: 'a' });
  show({ value: 'a' });
  canAnimate.mockReturnValue(false);
  show({ value: 'b' });
  expect(animations).toHaveLength(0);
  canAnimate.mockReturnValue(true);
  jest.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function top() { return this.textContent === 'c' ? 40 : 0; });
  show({ value: 'c' });
  expect(animations).toHaveLength(0);
  expect(row().hasAttribute('data-pill-glide')).toBe(false);
  show({ value: 'b' });
  expect(pills()).toHaveLength(0);
});

test('leaving the page during a glide ends it', () => {
  show({ value: 'a' });
  show({ value: 'b' });
  const [move] = animations;
  act(() => root.render(null));
  expect(move.cancel).toHaveBeenCalled();
});
