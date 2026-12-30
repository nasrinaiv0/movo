import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import SearchOverlay from './SearchOverlay';
import { closeTopBackLayer } from '../lib/backNavigation';

global.IS_REACT_ACT_ENVIRONMENT = true;

const transactions = [
  { id: 'expense-1', merchant: 'Clothes', amount: 50000, currency: 'PHP', type: 'expense', category: 'shopping', accountName: 'Asia United Bank (AUB)', date: '2026-11-05' },
  { id: 'income-1', merchant: 'Cashback', amount: 56, currency: 'PHP', type: 'income', category: 'income', accountName: 'BPI', date: '2026-11-05' },
  { id: 'transfer-1', merchant: 'Savings move', amount: 1000, currency: 'PHP', type: 'transfer', category: 'transfer', accountName: 'BPI', date: '2026-11-05' },
];

test('uses the MOVO mark and a category icon instead of merchant initials for every recent transaction', async () => {
  const el = document.createElement('div'); document.body.appendChild(el);
  const root = createRoot(el);
  await act(async () => root.render(<SearchOverlay txs={transactions} show refDate={new Date('2026-11-05T12:00:00Z')} onOpen={() => {}} onClose={() => {}} />));
  const rows = [...el.querySelectorAll('.search-row')];
  expect(rows).toHaveLength(3);
  rows.forEach(row => {
    expect(row.querySelector('.search-result-icon .movo-mark')).not.toBeNull();
    expect(row.querySelector('.search-result-category .movo-icon')).not.toBeNull();
    expect(row.querySelector('.tile.mono')).toBeNull();
  });
  expect(rows[0].querySelector('.search-result-category').classList.contains('tone-amber')).toBe(true);
  expect(rows[1].querySelector('.search-result-category').classList.contains('tone-green')).toBe(true);
  expect(rows[2].querySelector('.search-result-category').classList.contains('tone-gray')).toBe(true);
  await act(async () => root.unmount()); el.remove();
});

test('wraps keyboard focus and restores the opener after each way of closing Search', () => {
  const host = document.createElement('div');
  const opener = document.createElement('button');
  const background = document.createElement('button');
  document.body.append(opener, background, host);
  const root = createRoot(host);
  const close = () => root.render(null);
  const openResult = jest.fn();
  const open = () => act(() => root.render(<SearchOverlay txs={transactions} show refDate={new Date('2026-11-05T12:00:00Z')}
    opener={opener} onOpen={openResult} onClose={close} />));
  const press = (key, shiftKey = false) => act(() => document.activeElement.dispatchEvent(
    new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true })
  ));

  try {
    background.focus();
    open();
    const input = host.querySelector('input');
    const lastResult = host.querySelector('.search-row:last-child');
    expect(document.activeElement).toBe(input);
    press('Tab', true);
    expect(document.activeElement).toBe(lastResult);
    press('Tab');
    expect(document.activeElement).toBe(input);
    press('Escape');
    expect(document.activeElement).toBe(opener);

    open();
    act(() => expect(closeTopBackLayer()).toBe(true));
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(opener);

    open();
    act(() => host.querySelector('.search-cancel').click());
    expect(document.activeElement).toBe(opener);

    open();
    openResult.mockImplementation(() => expect(document.activeElement).toBe(opener));
    act(() => host.querySelector('.search-row').click());
    expect(openResult).toHaveBeenCalledWith(transactions[0]);
  } finally {
    act(() => root.unmount());
    opener.remove();
    background.remove();
    host.remove();
  }
});

test('clear is a separate touch target that restores the input and recent transactions', () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(<SearchOverlay txs={transactions} show refDate={new Date()} onOpen={() => {}} onClose={() => {}} />));
  const input = host.querySelector('input');
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'nonexistent');
    input.dispatchEvent(new Event('input', { bubbles:true }));
  });
  const clear = host.querySelector('button[aria-label="Clear search"]');
  expect(clear.closest('label')).toBeNull();
  act(() => { clear.focus(); clear.click(); });
  expect(document.activeElement).toBe(input);
  expect(input.value).toBe('');
  expect(host.querySelectorAll('.search-row')).toHaveLength(transactions.length);
  act(() => root.unmount());
  host.remove();
});
