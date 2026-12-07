import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import GlassLens, { LENS, lensAt } from './GlassLens';

global.IS_REACT_ACT_ENVIRONMENT = true;
let container; let root;
beforeEach(() => { container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container); });
afterEach(() => { act(() => root.unmount()); container.remove(); });

test('without a canvas (tests) the still CSS lens stands in, hidden from assistive technology', () => {
  act(() => root.render(<GlassLens dark />));
  const lens = container.querySelector('.glass-lens');
  expect(lens.getAttribute('aria-hidden')).toBe('true');
  expect(lens.className).toContain('is-css');
  expect(lens.className).toContain('is-dark');
  expect(container.querySelector('canvas')).toBeNull();
  expect(container.querySelector('.glass-lens-drop')).not.toBeNull();
  expect(container.querySelector('.glass-lens-aries')).not.toBeNull();
});

test('the lens rests in the centre when still, and drifts slowly without leaving the stage', () => {
  const rest = lensAt(0, 400, 300, true);
  expect(rest).toEqual({ x: 200, y: 150, r: 300 * LENS.radius });
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
  for (let ms = 0; ms < 60000; ms += 50) {
    const p = lensAt(ms, 400, 300);
    minX = Math.min(minX, p.x - p.r); maxX = Math.max(maxX, p.x + p.r);
    minY = Math.min(minY, p.y - p.r); maxY = Math.max(maxY, p.y + p.r);
    // Calm: the centre moves at most a few pixels per frame.
    const next = lensAt(ms + 16, 400, 300);
    expect(Math.hypot(next.x - p.x, next.y - p.y)).toBeLessThan(1.5);
  }
  expect(minX).toBeGreaterThanOrEqual(0); expect(maxX).toBeLessThanOrEqual(400);
  expect(minY).toBeGreaterThanOrEqual(0); expect(maxY).toBeLessThanOrEqual(300);
  // It does move.
  expect(maxX - minX).toBeGreaterThan(2 * rest.r + 40);
});

test('a tiny stage still gets a usable lens', () => {
  expect(lensAt(0, 40, 40, true).r).toBe(24);
});
