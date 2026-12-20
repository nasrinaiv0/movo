import React, { useState } from 'react';
import { readShortcutDraft, shortcutForm } from '../lib/shortcutDraft';
import { t as tr } from '../lib/i18n';
import { money, shown } from '../lib/format';
import { SAMPLES, SPOKEN, INPUTS, shortcutAction } from '../lib/shortcutSamples';

const TYPE = { expense: 'Expense', income: 'Income', transfer: 'Transfer' };

function Example({ mode, accounts, showBalance }) {
  const [values, setValues] = useState(SAMPLES[mode]);
  const [result, setResult] = useState(null);
  const change = (key, value) => {
    setValues(current => ({ ...current, [key]: value }));
    setResult(null);
  };
  const input = key => ({
    value: values[key], onChange: event => change(key, event.target.value),
    autoComplete: 'off', autoCorrect: 'off', spellCheck: false, dir: 'auto',
  });
  const draft = result?.ok ? shortcutForm(result, accounts) : null;
  const from = accounts.find(a => a.id === draft?.account_id);
  const to = accounts.find(a => a.id === draft?.transfer_to_account_id);
  const action = shortcutAction(mode);
  return <div className="al-example">
    <small className="al-hint">{tr('Edit the example to test on this device. Nothing is sent or saved.')}</small>
    {mode === 'voice' && <div className="al-examples">
      {SPOKEN.map(([type, text]) => <button key={type} type="button" aria-pressed={values.text === text} onClick={() => change('text', text)}>{tr(type)}</button>)}
    </div>}
    {mode === 'applepay' ? <>
      <label>{tr('Amount')}<input {...input('amount')} inputMode="decimal" maxLength={12} /></label>
      <label>{tr('Merchant')}<input {...input('merchant')} maxLength={160} /></label>
      <label>{tr('Account')}<input {...input('account')} maxLength={100} /></label>
    </> : <>
      {values.app !== undefined && <label>{tr('Bank or wallet name')}<input {...input('app')} maxLength={60} /></label>}
      <label>{tr(mode === 'voice' ? 'Voice shortcut' : 'Alert text')}<textarea {...input('text')} maxLength={mode === 'voice' ? 300 : 600} rows={3} /></label>
    </>}
    <button className="secondary-button" type="button" onClick={() => setResult(readShortcutDraft({ kind: mode, ...values }))}>{tr('Preview')}</button>
    <div role="status" aria-live="polite">
      {result && (draft ? <>
        <strong>{tr(TYPE[result.type])} · {shown(showBalance, money(result.amount, result.currency || from?.currency))}</strong>
        {result.type !== 'transfer' && <span dir="auto">{result.merchant}</span>}
        <span>{from?.name || tr('Choose an account')}{result.type === 'transfer' && <> → {to?.name || tr('Choose an account')}</>}</span>
      </> : tr('No clear transaction found. Check the amount and description.'))}
    </div>
    <small className="al-hint">{tr('For review without a key, add “{action}” in Shortcuts. Confirm each record in MOVO.', { action })}
      {INPUTS[mode] && <> {tr('Source')} · <bdi>{INPUTS[mode]}</bdi></>}
    </small>
  </div>;
}

export default function ShortcutPreview(props) {
  const [open, setOpen] = useState(false);
  return <details className="al-more al-test" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{tr('Test shortcut')}</summary>
    {open && <Example {...props} />}
  </details>;
}
