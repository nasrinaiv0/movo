import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import Icon from '../components/Icon';
import Cashback from './Cashback';
import { loadLanguage, setLanguage } from '../lib/i18n';

global.IS_REACT_ACT_ENVIRONMENT = true;

const spark = () => {
  const node = document.createElement('div');
  const root = createRoot(node);
  act(() => root.render(<Icon name="no-such-icon" />));
  const d = node.querySelector('path')?.getAttribute('d');
  act(() => root.unmount());
  return d;
};

test('disclosure chevrons are real arrows, not the spark fallback', () => {
  const fallback = spark();
  for (const name of ['chevron-down', 'chevron-up']) {
    const node = document.createElement('div');
    const root = createRoot(node);
    act(() => root.render(<Icon name={name} />));
    const d = node.querySelector('path')?.getAttribute('d');
    expect(d).toBeTruthy();
    expect(d).not.toBe(fallback);
    act(() => root.unmount());
  }
});

test('Cashback shows records and estimates before rules, with whole-row rule toggles', async () => {
  const node = document.createElement('div');
  document.body.appendChild(node);
  const root = createRoot(node);
  const c = {
    prefs: { membershipCards: [{ id: 'm1', type: 'loyalty', name: 'Synthetic Rewards', points: '10', noExpiry: true }] },
    setPref: jest.fn(),
    accountsView: [{ id: 'b1', name: 'Synthetic bank', institution_name: 'Synthetic Bank', account_type: 'bank', currency: 'PHP' }],
    txs: [], show: true, go: jest.fn(), openSearch: jest.fn(), unread: 0, base: 'PHP',
  };
  await act(async () => root.render(<Cashback c={c} />));
  const titles = [...node.querySelectorAll('.section-title h2')].map(h => h.textContent);
  expect(titles).toEqual(['Manual cashback', 'Estimated automatic cashback', 'Estimated automatic reward points', 'Earning rules']);
  // Presets come after the rules they attach to.
  const rules = node.querySelector('.reward-rules');
  const presets = node.querySelector('.rewards-directory');
  expect(rules.compareDocumentPosition(presets) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

  await act(async () => node.querySelectorAll('.reward-rule-group-toggle')[0].click());
  const row = node.querySelector('.reward-row-toggle');
  expect(row.textContent).toContain('Synthetic Bank');
  expect(row.getAttribute('aria-expanded')).toBe('false');
  await act(async () => row.click());
  expect(row.getAttribute('aria-expanded')).toBe('true');
  expect(node.querySelector('.cashback-rule-fields')).not.toBeNull();
  // The Auto switch stays a separate control outside the row toggle.
  expect(row.querySelector('input[type="checkbox"]')).toBeNull();
  const auto = row.parentElement.querySelector('[role="switch"]');
  expect(auto.getAttribute('aria-label')).toContain('Synthetic bank');
  await act(async () => auto.click());
  expect(c.setPref).toHaveBeenCalledWith('cashbackRules', expect.objectContaining({ b1: expect.objectContaining({ enabled: true }) }));
  expect(row.getAttribute('aria-expanded')).toBe('true');

  await act(async () => root.unmount());
  node.remove();
});

test('a translated status still saves the value the totals use', async () => {
  setLanguage('de');
  await loadLanguage('de');
  const node = document.createElement('div');
  document.body.appendChild(node);
  const root = createRoot(node);
  const c = { prefs: {}, setPref: jest.fn(), accountsView: [], txs: [], show: true, go: jest.fn(), openSearch: jest.fn(), unread: 0, base: 'PHP' };
  try {
    await act(async () => root.render(<Cashback c={c} />));
    await act(async () => [...node.querySelectorAll('.section-title button')].find(b => b.textContent.includes('Cashback hinzufügen')).click());
    const select = [...document.querySelectorAll('select')].find(s => [...s.options].some(o => o.value === 'Redeemed'));
    expect([...select.options].map(o => o.value)).toEqual(['Received', 'Pending', 'Redeemed']);
    expect([...select.options].map(o => o.textContent)).toEqual(['Erhalten', 'Ausstehend', 'Eingelöst']);
  } finally {
    await act(async () => root.unmount());
    node.remove();
    setLanguage('en');
  }
});
