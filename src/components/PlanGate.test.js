import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import PlanGate from './PlanGate';

global.IS_REACT_ACT_ENVIRONMENT = true;

test('a locked feature shows Aries, its plan, what it unlocks and one action', () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const onAction = jest.fn();
  act(() => root.render(<PlanGate plan="Platinum" planId="pro_plus" title="Scheduled automation" body="Platinum unlocks scheduled logging and device automations." action="View plans" onAction={onAction} />));
  const gate = host.querySelector('section.plan-gate');
  expect(gate.getAttribute('aria-labelledby')).toBe('plan-gate-title');
  expect(host.querySelector('#plan-gate-title').textContent).toBe('Scheduled automation');
  expect(host.querySelector('.plan-gate-pill').textContent).toBe('Platinum');
  expect(host.querySelector('.plan-gate-pill .plan-badge-mark.tone-platinum')).not.toBeNull();
  expect(host.querySelector('svg.aries-mascot').getAttribute('aria-hidden')).toBe('true');
  expect(host.querySelector('.plan-gate-art').getAttribute('aria-hidden')).toBe('true');
  const buttons = host.querySelectorAll('button');
  expect(buttons).toHaveLength(1);
  act(() => buttons[0].click());
  expect(onAction).toHaveBeenCalledTimes(1);
  act(() => root.unmount());
  host.remove();
});
