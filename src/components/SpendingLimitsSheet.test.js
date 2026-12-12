import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { SpendingLimitsSheet, BudgetsSheet, budgetProgress } from './Budgets';

global.IS_REACT_ACT_ENVIRONMENT = true;
jest.mock('./Icon', () => ({ __esModule: true, default: () => null }));
jest.mock('./ui', () => {
  const React = require('react');
  return {
    Sheet: ({ children }) => React.createElement('div', null, children),
    Money: ({ value }) => React.createElement('span', null, String(value)),
  };
});

let root, host;
beforeEach(() => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

const field = (label) => {
  const el = [...host.querySelectorAll('label')].find(l => l.textContent.trim().startsWith(label));
  if (!el) throw new Error(`No field ${label}`);
  return el.querySelector('select, input');
};
const set = (label, value) => act(() => {
  const el = field(label);
  const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
});
const button = (text) => [...host.querySelectorAll('button')].find(b => b.textContent.includes(text));
const open = (props = {}) => {
  const onSave = jest.fn(() => Promise.resolve());
  act(() => root.render(<SpendingLimitsSheet limits={[]} accounts={[]} show onSave={onSave} onDelete={jest.fn()} onClose={jest.fn()} {...props} />));
  act(() => button('Add spending limit').click());
  return onSave;
};
const save = async () => { await act(async () => { button('Save').click(); }); };

test('saves a weekly limit on a category typed under Other, with suggestions from the person\'s own categories', async () => {
  const onSave = open({ categorySuggestions: ['Coffee runs'] });
  set('Scope', 'category');
  set('Category', '__custom__');
  expect([...host.querySelectorAll('datalist option')].map(o => o.value)).toEqual(['Coffee runs']);
  set('Type a category', '  Coffee   runs ');
  set('Period', 'weekly');
  set('Limit', '1500');
  await save();
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ scope: 'category', category: 'Coffee runs', period: 'weekly', monthly_limit: 1500, merchant: '', account_id: '' }));
});

test('a typed name that matches a known category is saved as its id', async () => {
  const onSave = open();
  set('Scope', 'category');
  set('Category', '__custom__');
  set('Type a category', 'groceries');
  set('Period', 'daily');
  set('Limit', '500');
  await save();
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ category: 'food:groceries', period: 'daily' }));
});

test('a listed category saves its id and new limits default to monthly', async () => {
  const onSave = open();
  set('Scope', 'category');
  set('Category', 'transport');
  set('Limit', '900');
  await save();
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ category: 'transport', period: 'monthly' }));
});

test('asks for a category name when Other is left empty', async () => {
  const onSave = open();
  set('Scope', 'category');
  set('Category', '__custom__');
  set('Limit', '100');
  await save();
  expect(host.querySelector('[role="alert"]').textContent).toBe('Enter a category.');
  expect(onSave).not.toHaveBeenCalled();
});

test('lists each limit with its name and period', () => {
  act(() => root.render(<SpendingLimitsSheet show onSave={jest.fn()} onDelete={jest.fn()} onClose={jest.fn()}
    limits={[{ id: 'a', scope: 'category', category: 'transport', period: 'yearly', spent: 50, monthly_limit: 100, percent: 50, level: 'ok' },
      { id: 'b', scope: 'category', category: 'Coffee runs', spent: 10, monthly_limit: 100, percent: 10, level: 'ok' }]} />));
  expect(host.textContent).toContain('Transportation');
  expect(host.textContent).toContain('Yearly');
  expect(host.textContent).toContain('Coffee runs');
  expect(host.textContent).toContain('Monthly');
});

test('free-text budgets preserve a name and do not collapse into other expenses', async () => {
  const onSaveBudget = jest.fn();
  act(() => root.render(<BudgetsSheet progress={[]} plans={[]} categorySuggestions={['Café runs']} onSaveBudget={onSaveBudget} />));
  act(() => button('Add budget').click());
  set('Category', '__custom__');
  set('Monthly limit', '1200');
  await save();
  expect(onSaveBudget).not.toHaveBeenCalled();
  set('Type a category', '  Café   runs  ');
  await save();
  expect(onSaveBudget).toHaveBeenCalledWith(expect.objectContaining({ category: 'Café runs', monthly_limit: 1200 }));
  const [row, groceries] = budgetProgress([{ category: 'Café runs', monthly_limit: 1200 },
    { category: 'Groceries', categoryId: 'food:groceries', monthly_limit: 500 }], [
    { type: 'expense', category: 'Cafe runs!', amount: 10 },
    { type: 'expense', category: 'Gifts for Nana', amount: 20 },
    { type: 'expense', category: 'Food & Dining', categoryId: 'food:groceries', amount: 40 },
    { type: 'expense', category: 'Food & Dining', categoryId: 'food:restaurants', amount: 80 },
    { type: 'transfer', category: 'Café runs', amount: 160 },
  ]);
  expect(row.spent).toBe(10);
  expect(groceries.spent).toBe(40);
});

test('rejects a duplicate custom budget and keeps the draft open', async () => {
  const onSaveBudget = jest.fn();
  act(() => root.render(<BudgetsSheet progress={[{ id: 'a', category: '旅行費', monthly_limit: 100 }]} plans={[]} onSaveBudget={onSaveBudget} />));
  act(() => button('Add budget').click());
  set('Category', '__custom__');
  set('Type a category', '旅行費');
  set('Monthly limit', '1200');
  await save();
  expect(host.querySelector('[role=alert]').textContent).toContain('already has a budget');
  expect(onSaveBudget).not.toHaveBeenCalled();
});
