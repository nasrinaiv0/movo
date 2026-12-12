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
