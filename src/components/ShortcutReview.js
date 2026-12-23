import React, { useState } from 'react';
import TransactionSheet from './TransactionSheet';
import { shortcutAccounts } from '../lib/shortcutDraft';

// Isolate the draft from any earlier manual entry, subscription or attachment.
// Closing the sheet discards it, including any edits made during review.
export default function ShortcutReview({ initial, inputCurrency, accounts, base, ...props }) {
  const [form, setForm] = useState(initial);
  const choices = shortcutAccounts(accounts, inputCurrency);
  const currency = inputCurrency || choices.find(a => a.id === form.account_id)?.currency || base;
  return <TransactionSheet {...props} reviewNote={!!initial.note} form={form} setForm={setForm} accounts={choices} currency={currency} />;
}
