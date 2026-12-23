import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import TransactionSheet from './TransactionSheet';
import { NEEDS_REVIEW } from '../lib/categories';

global.IS_REACT_ACT_ENVIRONMENT = true;

test('expense description re-categorizes on every edit, handles ambiguity and keeps manual choice until text changes', async () => {
  const container=document.createElement('div');document.body.append(container);
  const root=createRoot(container);
  let current;
  const defaultForm={ amount:'15',merchant:'',transaction_type:'expense',category:NEEDS_REVIEW,occurred_at:'2026-11-06',time:'',account_id:'' };
  function Harness(){
    const [form,setForm]=useState(defaultForm);
    current=form;
    return <TransactionSheet form={form} setForm={setForm} accounts={[]} autoCategory
      cloudMode={false} onClose={jest.fn()} onSave={jest.fn()} currency="PHP"/>;
  }
  const edit=async value=>act(async()=>{
    const input=container.querySelector('input[aria-label="Description"]');
    const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
    setter.call(input,value);
    input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  try {
    await act(async()=>root.render(<Harness/>));
    await edit('Meralco electricity bill');
    expect(current.category).toBe('bills:electricity');
    await edit('Grab ride to Makati');
    expect(current.category).toBe('transport:ride_hailing');
    await edit('Unrecognized things');
    expect(current.category).toBe(NEEDS_REVIEW);
    await edit('Netflix');
    expect(current.category).toBe('entertainment:streaming_entertainment');
    await act(async()=>container.querySelector('.tx-chips button[aria-pressed="false"]').click());
    const manual=current.category;
    expect(manual).not.toBe('entertainment:streaming_entertainment');
    await edit('Meralco electricity bill');
    expect(current.category).toBe('bills:electricity');
    await edit('Netflix and Petron fuel');
    expect(current.category).toBe(NEEDS_REVIEW);
  } finally {
    act(()=>root.unmount());container.remove();
  }
});

test('saving the visible keypad amount does not depend on the parent draft catching up first', async () => {
  const container = document.createElement('div'); document.body.append(container);
  const root = createRoot(container); const save = jest.fn();
  const form = { amount: '7.6', merchant: 'Audit purchase', transaction_type: 'expense', category: NEEDS_REVIEW,
    account_id: 'cash', occurred_at: '2026-11-20', time: '' };
  try {
    await act(async () => root.render(<TransactionSheet form={form} setForm={() => {}} accounts={[]}
      cloudMode={false} onClose={() => {}} onSave={save} currency="PHP" />));
    await act(async () => container.querySelector('.tx-pad button[aria-label="6"]').click());
    expect(container.querySelector('[aria-label="Amount"]').textContent).toBe('7.66');
    await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][1]).toMatchObject({ amount: '7.66', merchant: 'Audit purchase', account_id: 'cash' });
  } finally { act(() => root.unmount()); container.remove(); }
});

test('an expense accepts the same free text as a budget and keeps it when the description changes', async () => {
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const save = jest.fn();
  function Expense() {
    const [form, setForm] = useState({ merchant: 'Coffee', amount: '35', category: 'food',
      transaction_type: 'expense', occurred_at: '2026-12-12', time: '', account_id: '' });
    return <TransactionSheet form={form} setForm={setForm} accounts={[]} autoCategory
      categorySuggestions={['የቤት ወጪ']} onClose={jest.fn()} onSave={save} />;
  }
  const input = (label, value) => act(() => {
    const field = host.querySelector('input[aria-label="' + label + '"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  try {
    act(() => root.render(<Expense />));
    const select = host.querySelector('[aria-label="Subcategory"]');
    act(() => { select.value = '__custom__'; select.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(host.querySelector('.tx-save').disabled).toBe(true);
    expect(host.querySelector('datalist option').value).toBe('የቤት ወጪ');
    input('Type a category', '  የቤት  ወጪ  ');
    input('Description', 'Lunch');
    act(() => host.querySelector('.tx-save').click());
    expect(save.mock.calls[0][1]).toMatchObject({ category: 'የቤት ወጪ', amount: '35', merchant: 'Lunch' });
  } finally { act(() => root.unmount()); host.remove(); }
});

describe('one height for Expense, Income and Transfer (owner, 2026-12-23)', () => {
  const css = require('fs').readFileSync(require('path').join(__dirname, '..', 'App.css'), 'utf8');
  const phone = '.movo-app.movo-app.movo-app:not(.layout-tablet, .layout-desktop)';
  const block = css.slice(css.indexOf('/* ---------- Add transaction keeps one height'));

  test('the height follows the screen and never the transaction type', () => {
    expect(block).toContain(`${phone} .sheet.tx-sheet { display: flex; flex-direction: column; height: var(--tx-height); }`);
    expect(block).toMatch(/--tx-height: min\(\d+px, var\(--tx-room\)\);/);
    expect(block).not.toMatch(/tone-(income|transfer|expense)/);
  });

  test('spare room goes around the amount, so the keypad, receipt and Save do not move', () => {
    expect(block).toContain(`${phone} .sheet.tx-sheet > .tx-form { flex: 1 0 auto; }`);
    expect(block).toContain(`${phone} .sheet.tx-sheet > .tx-form > .tx-amount { margin-block: auto; }`);
    // Beside its keypad, the wide sheet reserves the room Expense needs for its categories.
    expect(block).toMatch(/\.tx-form::before \{ content: ''; grid-column: 2; grid-row: 3 \/ span 4; height: \d+px; visibility: hidden; pointer-events: none; \}/);
  });

  test('the fields after Category keep their order, so only the space above them changes', async () => {
    const container = document.body.appendChild(document.createElement('div'));
    const root = createRoot(container);
    const order = async type => {
      const form = { amount: '', merchant: '', transaction_type: type, category: NEEDS_REVIEW, occurred_at: '2026-12-23', time: '', account_id: '' };
      await act(async () => root.render(<TransactionSheet key={type} form={form} setForm={jest.fn()} accounts={[]} cloudMode={false} onClose={jest.fn()} onSave={jest.fn()} currency="PHP" />));
      const all = [...container.querySelector('.tx-form').children].map(node => node.className);
      return all.slice(all.findIndex(name => name.startsWith('tx-meta')));
    };
    const expense = await order('expense');
    expect(expense.slice(0, 2)).toEqual(['tx-meta', 'tx-pad']);
    expect(await order('income')).toEqual(expense);
    expect(await order('transfer')).toEqual(expense);
    await act(async () => root.unmount());
    container.remove();
  });
});
