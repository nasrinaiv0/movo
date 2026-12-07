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
import SeasonalDecor from './SeasonalDecor';
// eslint-disable-next-line import/first
import { SEASONS } from '../lib/seasonalThemes';

const christmas = { id: 'christmas', ...SEASONS.christmas };
afterEach(() => { mockAnimate = true; });

test('Christmas renders depth layers, swinging ornaments and shaded baubles', () => {
  const { container } = render(<SeasonalDecor season={christmas} />);
  const svg = container.querySelector('svg.season-decor');
  expect(svg.getAttribute('aria-hidden')).toBe('true');
  expect(svg.classList.contains('sd-live')).toBe(true);
  expect(svg.querySelector('.sd-far')).not.toBeNull();
  expect(svg.querySelectorAll('.sd-swing').length).toBe(2);
  expect([...svg.querySelectorAll('circle')].filter(c => /^url\(#sd-gloss-/.test(c.getAttribute('fill') || '')).length).toBeGreaterThan(0);
});

test('flat and reduced-motion decorations do not move', () => {
  const flat = render(<SeasonalDecor season={christmas} flat />).container.querySelector('svg');
  expect(flat.classList.contains('sd-live')).toBe(false);
  mockAnimate = false;
  const still = render(<SeasonalDecor season={christmas} />).container.querySelector('svg');
  expect(still.classList.contains('sd-live')).toBe(false);
});

test('an unknown season draws nothing', () => {
  const { container } = render(<SeasonalDecor season={{ id: 'nope' }} />);
  expect(container.firstChild).toBeNull();
});
