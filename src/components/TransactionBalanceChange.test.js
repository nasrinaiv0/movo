import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TransactionBalanceChange } from './ui';

global.IS_REACT_ACT_ENVIRONMENT = true;

let host;
let root;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; });
function render(element) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(element));
  return host;
}
const groupLabels = () => [...host.querySelectorAll('[role="group"]')].map(node => node.getAttribute('aria-label'));

const entries = [
  { accountId: 'bank-1', accountName: 'Everyday Bank', currency: 'PHP', kind: 'balance', label: 'Balance after', beforeLabel: 'Balance before', before: 1000, value: 750 },
  { accountId: 'card-1', accountName: 'Travel Card', currency: 'PHP', kind: 'credit', label: 'Credit left', beforeLabel: 'Credit left before', before: 500, value: 420 },
];

test('shows the balance before and after for each affected account', () => {
  const node = render(<TransactionBalanceChange entries={entries} show />);
  const region = node.querySelector('section[aria-label="Balance change"]');
  expect(region.textContent).toContain('Everyday Bank');
  expect(region.textContent).toContain('Balance before');
  expect(region.textContent).toContain('Credit left before');
  const labels = groupLabels();
  expect(labels).toHaveLength(2);
  expect(labels[0]).toMatch(/Everyday Bank: Balance before .*1,000.*Balance after .*750/);
  expect(labels[1]).toMatch(/Credit left before .*500.*Credit left .*420/);
});

test('hidden amounts stay masked on screen and out of the spoken label', () => {
  const node = render(<TransactionBalanceChange entries={entries} show={false} />);
  expect(node.textContent).not.toContain('1,000');
  expect(node.textContent).not.toContain('750');
  expect(groupLabels()).toEqual(['Everyday Bank', 'Travel Card']);
});

test('renders nothing when no account has a known before and after value', () => {
  expect(render(<TransactionBalanceChange entries={[{ accountId: 'x', accountName: 'Unknown', label: 'Balance after', before: NaN, value: 10 }]} show />).innerHTML).toBe('');
  act(() => root.unmount()); host.remove(); root = null;
  expect(render(<TransactionBalanceChange entries={undefined} show />).innerHTML).toBe('');
});
