import { dockIndexAt, holdOffset, holdDockPill, trackDockPill, releaseDockPill, SETTLE_MS, clickEndsSlide } from './dockGlide';

jest.mock('./motion', () => ({ canAnimate: () => true }));
jest.mock('./platform', () => ({ nativePlatform: () => 'web' }));

// Five 80px tabs starting at 10px: centres 50, 130, 210, 290, 370.
function bar() {
  const pill = document.createElement('span');
  pill.className = 'nav-pill hidden';
  pill.style.setProperty('--idx', '0');
  Object.defineProperty(pill, 'offsetWidth', { value: 80 });
  const items = [0, 1, 2, 3, 4].map(i => {
    const b = document.createElement('button');
    b.getBoundingClientRect = () => ({ left: 10 + i * 80, width: 80, top: 0, height: 56 });
    return b;
  });
  return { pill, items, centres: [50, 130, 210, 290, 370] };
}

describe('dock hold and slide', () => {
  afterEach(() => jest.useRealTimers());

  test('the nearest tab is found for any point along the bar', () => {
    const { centres } = bar();
    expect(dockIndexAt(centres, 52)).toBe(0);
    expect(dockIndexAt(centres, 255)).toBe(3);
    expect(dockIndexAt(centres, -40)).toBe(0);
    expect(dockIndexAt(centres, 999)).toBe(4);
    expect(dockIndexAt([], 10)).toBe(-1);
    expect(dockIndexAt(centres, NaN)).toBe(-1);
  });

  test('the held drop follows the finger and never leaves the first or last tab', () => {
    const { centres } = bar();
    expect(holdOffset(centres, 0, 200)).toBe(150);
    expect(holdOffset(centres, 1, 0)).toBe(-80);
    expect(holdOffset(centres, 1, 600)).toBe(240);
    expect(holdOffset(centres, 9, 100)).toBe(0);
  });

  test('hold lifts the drop, tracking reports the tab under the finger, release lands there and settles', () => {
    jest.useFakeTimers();
    const { pill, items } = bar();
    expect(holdDockPill(pill, items, 60)).toBe(true);
    expect(pill.classList.contains('hidden')).toBe(false);
    expect([...pill.classList]).toEqual(expect.arrayContaining(['is-gliding', 'is-lifting', 'is-held']));
    expect(pill.style.translate).toBe('10px 0');
    expect(trackDockPill(pill, 285)).toBe(3);
    expect(pill.classList.contains('is-tracking')).toBe(true);
    expect(pill.style.translate).toBe('235px 0');
    releaseDockPill(pill, 3);
    expect(pill.style.getPropertyValue('--idx')).toBe('3');
    expect(pill.dataset.glideAt).toBe('3');
    expect(pill.classList.contains('is-held')).toBe(false);
    expect(pill.classList.contains('is-settling')).toBe(true);
    expect(pill.style.translate).toBe('0px 0');
    expect(trackDockPill(pill, 100)).toBe(-1);
    jest.advanceTimersByTime(SETTLE_MS);
    expect(pill.className).toBe('nav-pill');
    expect(pill.style.translate).toBe('');
    expect(pill.style.transformOrigin).toBe('');
  });

  test('an invalid release goes back to the tab the drop rested on; releasing twice is safe', () => {
    jest.useFakeTimers();
    const { pill, items } = bar();
    pill.style.setProperty('--idx', '1');
    holdDockPill(pill, items, 300);
    releaseDockPill(pill, undefined);
    expect(pill.style.getPropertyValue('--idx')).toBe('1');
    expect(() => releaseDockPill(pill, 2)).not.toThrow();
    expect(pill.style.getPropertyValue('--idx')).toBe('1');
  });

  test('nothing is held without a bar or a resting position', () => {
    const { pill, items } = bar();
    expect(holdDockPill(null, items, 10)).toBe(false);
    expect(holdDockPill(pill, [], 10)).toBe(false);
    pill.style.setProperty('--idx', '7');
    expect(holdDockPill(pill, items, 10)).toBe(false);
  });
});

test('only a click just after a released slide is swallowed, never one right after the page opens', () => {
  // No slide yet: a tap in the first moments after load (performance.now() near 0) still opens its tab.
  expect(clickEndsSlide(100, null)).toBe(false);
  expect(clickEndsSlide(0, undefined)).toBe(false);
  expect(clickEndsSlide(5000, 4800)).toBe(true);
  expect(clickEndsSlide(5000, 4600)).toBe(false);
  expect(clickEndsSlide(4000, 4800)).toBe(false);
});
