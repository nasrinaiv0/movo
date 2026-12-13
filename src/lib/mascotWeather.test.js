import { drawWeather, runWeather } from './mascotWeather';

function surface() {
  const log = [];
  const context = new Proxy({}, {
    get: (obj, key) => Object.hasOwn(obj,key) ? obj[key] : (...args) => {
      log.push([key,...args]);
      return { addColorStop(...values) { log.push([key,...values]); } };
    },
    set: (obj, key, value) => { obj[key] = value; log.push([key, typeof value === 'object' ? 'gradient' : value]); return true; },
  });
  return { log, context };
}

test.each(['water', 'dunes', 'garden', 'sky', 'ember', 'nebula'])('%s has its own evolving, deterministic geometry', effect => {
  const draw = t => {
    const {log, context} = surface();
    drawWeather(context, effect, 390, 280, t);
    return log;
  };
  const start = draw(0), later = draw(1.3);
  expect(start.length).toBeGreaterThan(12);
  expect(start).toEqual(draw(0));
  expect(later).not.toEqual(start);
  expect(later.flat().filter(n => typeof n === 'number').every(Number.isFinite)).toBe(true);
});

test('the renderer sleeps outside the viewport, caps backing resolution and releases both observers and animation frames', () => {
  let visible, resized, frame;
  const disconnect = jest.fn();
  const original = Object.fromEntries(['IntersectionObserver','ResizeObserver','requestAnimationFrame','cancelAnimationFrame','devicePixelRatio'].map(k=>[k,window[k]]));
  const {log,context} = surface();
  const canvas = { getContext: () => context, clientWidth: 390, clientHeight: 255 };
  try {
    window.devicePixelRatio = 4;
    window.IntersectionObserver = class { constructor(cb) { visible = cb; } observe() {} disconnect() { disconnect(); } };
    window.ResizeObserver = class { constructor(cb) { resized = cb; } observe() {} disconnect() { disconnect(); } };
    window.requestAnimationFrame = jest.fn(cb => { frame=cb; return 9; });
    window.cancelAnimationFrame = jest.fn();
    const stop = runWeather(canvas, 'dunes');
    visible([{ isIntersecting:true }]);
    frame(10);
    expect(canvas.width).toBe(780);
    const count = log.length;
    frame(18);
    expect(log.length).toBe(count);
    frame(80);
    expect(log.length).toBeGreaterThan(count);
    canvas.clientWidth = 720;
    resized();
    expect(canvas.width).toBe(1440);
    visible([{ isIntersecting:false }]);
    expect(window.cancelAnimationFrame).toHaveBeenCalledWith(9);
    visible([{ isIntersecting:true }]);
    stop();
    expect(disconnect).toHaveBeenCalledTimes(2);
    expect(window.cancelAnimationFrame).toHaveBeenCalledTimes(2);
  } finally { Object.assign(window,original); }
});

test('a missing canvas renderer leaves the base artwork intact', () => {
  expect(runWeather({getContext: () => null}, 'water')).toBeUndefined();
});
