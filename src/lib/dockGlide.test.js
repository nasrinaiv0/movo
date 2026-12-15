import { glideFrames, liftFrames, glideOrigin, glidePivot, glideDockPill } from './dockGlide';

describe('dock glide', () => {
  test('no movement has no frames', () => {
    expect(glideFrames(0)).toEqual([]);
    expect(glideFrames(undefined)).toEqual([]);
  });

  test('stretch grows with distance, is capped, and returns to rest without overshoot', () => {
    const one = glideFrames(1); const three = glideFrames(-3); const far = glideFrames(9);
    const peak = frames => Number(frames[1].scale.split(' ')[0]);
    expect(one[0].scale).toBe('1 1');
    expect(one[one.length - 1].scale).toBe('1 1');
    // The lens fades in and back out, so the highlight never snaps between its resting tint and the lens.
    expect(one[0]['--glide']).toBe(0);
    expect(one[1]['--glide']).toBe(1);
    expect(one[one.length - 1]['--glide']).toBe(0);
    one.forEach((f, i) => i && expect(f.offset).toBeGreaterThan(one[i - 1].offset));
    expect(peak(one)).toBeGreaterThan(1);
    expect(peak(three)).toBeGreaterThan(peak(one));
    expect(peak(far)).toBeLessThanOrEqual(1.3);
    for (const frames of [one, three, far]) frames.filter(f => f.scale).forEach(f => expect(Number(f.scale.split(' ')[0])).toBeGreaterThanOrEqual(1));
  });

  test('the bottom bar drop swells out of the bar, holds while travelling and deflates into the tab', () => {
    expect(liftFrames(0)).toEqual([]);
    const near = liftFrames(1), far = liftFrames(4);
    const size = (frames, i) => frames[i].scale.split(' ').map(Number);
    expect(near[0].scale).toBe('1 1');
    expect(near[near.length - 1].scale).toBe('1 1');
    const [x, y] = size(near, 1);
    expect(y).toBeGreaterThan(1.3);
    expect(x).toBeGreaterThan(1.2);
    expect(near[2].scale).toBe(near[1].scale);
    expect(size(far, 1)[0]).toBeGreaterThan(x);
    expect(size(liftFrames(40), 1)[0]).toBeLessThanOrEqual(1.42 + 1e-9);
    expect(near.map(f => f['--glide'])).toEqual([0, 1, 1, 0]);
    near.forEach((f, i) => i && expect(f.offset).toBeGreaterThan(near[i - 1].offset));
  });

  test('stretches from the leading edge, mirrored for right-to-left', () => {
    expect(glideOrigin(0, 3, false)).toBe('right center');
    expect(glideOrigin(3, 0, false)).toBe('left center');
    expect(glideOrigin(0, 3, true)).toBe('left center');
  });

  test('the stretch pivots on the destination edge, so the lens never passes where it lands', () => {
    // CSS applies `scale` around the origin on top of `translateX`: screen x = o + s * (p + tx - o).
    const land = { x: 282, width: 82 };
    const pivot = glidePivot(2, 3, false, land);
    expect(pivot).toBe('364px 50%');
    const o = parseFloat(pivot); const s = Number(glideFrames(1)[1].scale.split(' ')[0]);
    for (const tx of [190, 240, 282]) expect(o + s * (land.width + tx - o)).toBeLessThanOrEqual(land.x + land.width + 1e-9);
    expect(glidePivot(3, 0, false, { x: 18, width: 60 })).toBe('18px 50%');
    expect(glidePivot(0, 3, true, { x: -300, width: 100 })).toBe('-300px 50%');
    expect(glidePivot(0, 3, false)).toBe('right center');
    expect(glidePivot(0, 3, false, { x: 10, width: 0 })).toBe('right center');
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
