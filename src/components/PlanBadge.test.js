import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import PlanBadge, { planBadge } from './PlanBadge';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
function render(ui) {
  const node = document.createElement('div'); document.body.appendChild(node);
  const root = createRoot(node);
  act(() => root.render(ui));
  return { node, cleanup: () => { act(() => root.unmount()); node.remove(); } };
}
const artwork = node => node.querySelector('svg.movo-mark image').getAttribute('href');

test('Gold wears the gold MOVO logo, Platinum the platinum one, the free month the white one; Free shows none', () => {
  expect(planBadge('pro')).toEqual(expect.objectContaining({ tone: 'gold', label: 'Gold', plan: 'Gold' }));
  expect(planBadge('pro_plus')).toEqual(expect.objectContaining({ tone: 'platinum', label: 'Platinum', plan: 'Platinum' }));
  expect(planBadge('pro', true)).toEqual(expect.objectContaining({ tone: 'white', label: 'Free month' }));
  expect(planBadge('free')).toBeNull();
  expect(planBadge(undefined)).toBeNull();
});

test('renders the toned MOVO mark with an accessible name', () => {
  const pro = render(<PlanBadge plan="pro" />);
  const mark = pro.node.querySelector('.plan-badge-mark.tone-gold');
  // The mark uses the whole badge area now that it has no backing tile.
  expect(mark.querySelector('.movo-mark').getAttribute('width')).toBe('26');
  expect(mark.getAttribute('aria-label')).toBe('Gold');
  expect(artwork(pro.node)).toMatch(/\/shadow\/gold-mark\.png$/);
  pro.cleanup();
  const plus = render(<PlanBadge plan="pro_plus" label />);
  expect(plus.node.querySelector('.tone-platinum')).not.toBeNull();
  expect(plus.node.textContent).toBe('Platinum');
  plus.cleanup();
  const trial = render(<PlanBadge plan="pro" trial label />);
  expect(trial.node.querySelector('.tone-white')).not.toBeNull();
  expect(trial.node.textContent).toBe('GoldFree month');
  trial.cleanup();
  const free = render(<PlanBadge plan="free" label />);
  expect(free.node.innerHTML).toBe('');
  free.cleanup();
});
