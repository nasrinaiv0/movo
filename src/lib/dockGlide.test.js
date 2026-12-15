import { glideFrames, glideOrigin, glideDockPill } from './dockGlide';

describe('dock glide', () => {
  test('no movement has no frames', () => {
    expect(glideFrames(0)).toEqual([]);
    expect(glideFrames(undefined)).toEqual([]);
  });

  test('stretch grows with distance, is capped, and returns to rest without overshoot', () => {
    const one = glideFrames(1); const three = glideFrames(-3); const far = glideFrames(9);
    const peak = frames => Number(frames[1].scale.split(' ')[0]);
    expect(one[0].scale).toBe('1 1');
    expect(one[2].scale).toBe('1 1');
    expect(peak(one)).toBeGreaterThan(1);
    expect(peak(three)).toBeGreaterThan(peak(one));
    expect(peak(far)).toBeLessThanOrEqual(1.42);
    for (const frames of [one, three, far]) frames.forEach(f => expect(Number(f.scale.split(' ')[0])).toBeGreaterThanOrEqual(1));
  });

  test('stretches from the leading edge, mirrored for right-to-left', () => {
    expect(glideOrigin(0, 3, false)).toBe('right center');
    expect(glideOrigin(3, 0, false)).toBe('left center');
    expect(glideOrigin(0, 3, true)).toBe('left center');
  });

  test('moves the highlight but does not animate in tests', () => {
    const pill = document.createElement('span');
    pill.animate = jest.fn();
    pill.style.setProperty('--idx', '0');
    glideDockPill(pill, 3);
    expect(pill.style.getPropertyValue('--idx')).toBe('3');
    expect(pill.dataset.glideAt).toBe('3');
    expect(pill.animate).not.toHaveBeenCalled();
    expect(pill.classList.contains('is-gliding')).toBe(false);
    glideDockPill(pill, -1);
    expect(pill.style.getPropertyValue('--idx')).toBe('3');
  });
});

test('any highlight moves without the glide in tests', () => {
  const { glideHighlight } = require('./dockGlide');
  const el = document.createElement('span');
  glideHighlight(el, 0, 3);
  expect(el.classList.contains('is-gliding')).toBe(false);
});
