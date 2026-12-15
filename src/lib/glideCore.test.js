import { glideHighlight, GLIDE_MS } from './dockGlide';

jest.mock('./motion', () => ({ canAnimate: () => true }));
jest.mock('./platform', () => ({ nativePlatform: () => 'web' }));

// A fake running animation: records its keyframes and options and fires the handlers it was given.
function fakeRun(frames, options) {
  const run = { frames, options, currentTime: 0, onfinish: null, oncancel: null, cancelled: false };
  run.cancel = () => { run.cancelled = true; run.oncancel?.(); };
  run.finish = () => run.onfinish?.();
  return run;
}

// The highlight (stretching, CSS slide running) and its refracting core right after it.
function row({ slide = true } = {}) {
  const parent = document.createElement('div');
  const el = document.createElement('span');
  const core = document.createElement('span');
  core.setAttribute('data-glide-core', '');
  parent.append(el, core);
  Object.defineProperty(el, 'offsetLeft', { value: 4 });
  Object.defineProperty(el, 'offsetTop', { value: 2 });
  Object.defineProperty(el, 'offsetHeight', { value: 36 });
  const runs = [];
  el.animate = jest.fn((frames, options) => { const run = fakeRun(frames, options); runs.push(run); return run; });
  core.animate = jest.fn((frames, options) => { const run = fakeRun(frames, options); runs.push(run); return run; });
  const transition = {
    transitionProperty: 'transform',
    currentTime: 16,
    effect: {
      getKeyframes: () => [{ transform: 'matrix(1, 0, 0, 1, 0, 0)', offset: 0, easing: 'linear' }, { transform: 'matrix(1, 0, 0, 1, 180, 0)', offset: 1, easing: 'linear' }],
      getTiming: () => ({ duration: 440, delay: 0, easing: 'cubic-bezier(.32,.72,0,1)' }),
    },
  };
  el.getAnimations = () => (slide ? [transition] : []);
  return { el, core, runs };
}

describe('the glide lens rides an unscaled core', () => {
  let frames;
  beforeEach(() => {
    frames = [];
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => { frames.push(cb); return frames.length; });
  });
  afterEach(() => jest.restoreAllMocks());

  test('the core follows the highlight’s own slide at the destination size and never scales', () => {
    const { el, core } = row();
    glideHighlight(el, 1, 3, { x: 180, width: 82 });
    // The stretch stays on the highlight; the core waits for the slide the next render starts.
    expect(el.animate).toHaveBeenCalledTimes(1);
    expect(core.classList.contains('is-on')).toBe(false);
    frames.forEach(cb => cb());
    expect(core.classList.contains('is-on')).toBe(true);
    expect([core.style.left, core.style.top, core.style.width, core.style.height]).toEqual(['4px', '2px', '82px', '36px']);
    const [move, fade] = core.animate.mock.calls;
    expect(move[0].map(f => f.transform)).toEqual(['matrix(1, 0, 0, 1, 0, 0)', 'matrix(1, 0, 0, 1, 180, 0)']);
    expect(move[1]).toMatchObject({ duration: 440, easing: 'cubic-bezier(.32,.72,0,1)' });
    expect(fade[1].duration).toBe(GLIDE_MS);
    expect(fade[0].map(f => f.opacity)).toEqual([0, 1, 1, 0]);
    // Only translation and opacity: nothing here may scale the element carrying the SVG lens.
    [...move[0], ...fade[0]].forEach(f => { expect(f.scale).toBeUndefined(); expect(String(f.transform || '')).not.toMatch(/scale/); });
  });

  test('the core goes out when the glide ends or is replaced', () => {
    const { el, core, runs } = row();
    glideHighlight(el, 0, 2, { x: 90, width: 60 });
    frames.forEach(cb => cb());
    expect(core.classList.contains('is-on')).toBe(true);
    runs[0].finish();
    expect(core.classList.contains('is-on')).toBe(false);
    expect(runs.slice(1).every(run => run.cancelled)).toBe(true);
  });

  test('without a running slide or a core the glide still plays, with no core', () => {
    const { el, core } = row({ slide: false });
    glideHighlight(el, 0, 2, { x: 90, width: 60 });
    frames.forEach(cb => cb());
    expect(el.animate).toHaveBeenCalledTimes(1);
    expect(core.animate).not.toHaveBeenCalled();
    expect(core.classList.contains('is-on')).toBe(false);
    const lone = document.createElement('span');
    lone.animate = jest.fn(() => fakeRun());
    expect(() => glideHighlight(lone, 0, 1, { x: 40, width: 40 })).not.toThrow();
  });
});
