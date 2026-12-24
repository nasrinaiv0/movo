import React, { useEffect, useState } from 'react';
import Icon from './Icon';
import ShortcutPreview from './ShortcutPreview';
import AccountPicker from './AccountPicker';
import { Sheet, Toggle } from './ui';
import { androidAlertRecipe, bankNames, copyAlertRecipe, shortcutRecipe, shortcutPrompt, linkTemplate } from '../lib/autoLog';
import { t as tr } from '../lib/i18n';
import { apiOrigin, apiUrl, appOrigin, nativePlatform } from '../lib/platform';

/*
 * Automatic logging: registration status, the default account for unmatched card names, and the exact iPhone
 * Shortcuts recipe for the chosen setup: bank and e-wallet app notifications (the default; iOS 27 Notification
 * trigger), Wallet payment, or Voice shortcut, each fully automatic or with Log / Skip. The recipe on
 * screen and the copied prompt come from the same source (lib/autoLog.js); generated setup uses a placeholder. Copy key is a
 * separate local action, available only after registration.
 */
const BANK_NOTIFICATIONS = ['notifications', 'bell', 'Bank notifications', 'GCash, Maya and bank apps'];
const BANK_SMS = ['sms', 'message', 'Bank SMS', 'Payment messages from selected senders'];
const MODES = [
  BANK_NOTIFICATIONS,
  ['applepay', 'card', 'Wallet payment', 'Wallet transaction trigger'],
  ['wallet', 'card', 'Wallet alerts', 'Online and in-app payments from wallet notifications'],
  ['applepay-alerts', 'card', 'Card issuer alerts', 'Online and in-app payments reported by your card issuer'],
  BANK_SMS,
  ['voice', 'mic', 'Voice shortcut', 'Say “Log to MOVO”'],
];
/* An app alert says which app sent it, so one setup serves every bank. A text only comes from the sender it names. */
const APP_MODES = ['notifications', 'applepay-alerts'];
const ANDROID_MODES = [BANK_NOTIFICATIONS, ['googlepay', 'card', 'Google Pay', 'Google Wallet notification connector'], BANK_SMS];
// A reopened sheet waits for the preceding sheet's write before reading the device state.
const googlePayWrites = new Map();
export const recipeMode = (source, automatic) => {
  if (source === 'applepay') return automatic ? 'automatic' : 'interactive';
  if (source === 'voice') return automatic ? 'voice' : 'voice-interactive';
  return `${source}${automatic ? '-automatic' : ''}`;
};
const STATUS = {
  ready: ['tone-green', 'check', 'Registered for background logging'],
  registering: ['tone-blue', 'refresh', 'Registering this device…'],
  error: ['tone-red', 'info', 'Could not register this device'],
  'needs-signin': ['tone-gray', 'cloud', 'Sign in with cloud storage to use background logging'],
};

async function googlePayState(token, deviceKey, enabled, signal) {
  const response = await fetch(apiUrl('/api/log'), {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action: 'google_pay', deviceKey, enabled }),
  });
  const result = await response.json();
  if (!response.ok || !result.success || typeof result.enabled !== 'boolean') throw new Error('connector_settings_unavailable');
  return result.enabled;
}

export default function AutoLogSheet({ showBalance = true, prefs, setPref, status, accounts = [], cloudMode, session, notify, onResetKey, onClose }) {
  const [mode, setMode] = useState('notifications');
  const [chosenBank, setChosenBank] = useState('');
  const [connector, setConnector] = useState(null);
  const android = nativePlatform() === 'android';
  const selectedRecipeMode = recipeMode(mode, Boolean(prefs.autoLog));
  const key = prefs.autoLogKey || '';
  const token = session?.access_token;
  useEffect(() => {
    if (!android || status !== 'ready' || !cloudMode || !token || !key) return undefined;
    const request = new AbortController();
    setConnector({ key, token, pending: true });
    Promise.resolve(googlePayWrites.get(key)).catch(() => {}).then(() => {
      if (!request.signal.aborted) return googlePayState(token, key, undefined, request.signal);
      return undefined;
    }).then(enabled => {
      if (!request.signal.aborted) setConnector({ key, token, enabled });
    }).catch(() => {
      if (!request.signal.aborted) setConnector({ key, token, failed: true });
    });
    return () => request.abort();
  }, [android, status, cloudMode, token, key]);
  const current = connector?.key === key && connector?.token === token && status === 'ready' && cloudMode ? connector : null;
  const changeGooglePay = async enabled => {
    const captured = current;
    if (!captured || googlePayWrites.has(key) || captured.pending || typeof captured.enabled !== 'boolean') return;
    const pending = { ...captured, pending: true };
    setConnector(pending);
    const write = googlePayState(token, key, enabled);
    googlePayWrites.set(key, write);
    try {
      const saved = await write;
      setConnector(previous => previous === pending ? { key, token, enabled: saved } : previous);
    } catch {
      setConnector(previous => previous === pending ? { ...captured, failed: true } : previous);
    } finally {
      googlePayWrites.delete(key);
    }
  };
  const origin = appOrigin();
  const backendOrigin = apiOrigin();
  const reviewLink = linkTemplate(origin, mode);
  const banks = bankNames(accounts);
  const texts = mode === 'sms';
  const bank = banks.includes(chosenBank) ? chosenBank : banks[0] || '';
  const named = texts ? [bank] : banks;
  const recipe = android ? androidAlertRecipe(backendOrigin, mode, named) : shortcutRecipe(backendOrigin, selectedRecipeMode, named);
  const manual = android;
  const canCopyKey = status === 'ready' && cloudMode && !!key && (mode !== 'googlepay' || current?.enabled === true);
  const copy = async (text, done) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      notify(tr('Could not copy. Please try again.'));
      return;
    }
    notify(done);
  };
  const [tone, icon, label] = STATUS[status] || STATUS['needs-signin'];
  const cloudAccounts = accounts.filter(a => /^[0-9a-f-]{36}$/i.test(String(a.id)));

  return <Sheet title={tr('Automatic logging')} subtitle={tr('Choose which payment alerts to send to MOVO.')} onClose={onClose} label={tr('Automatic logging')} className="autolog-sheet">
    <section className="card al-card al-status">
      <div className={`al-chip ${tone}`} role="status" aria-live="polite"><Icon name={icon} size={14} strokeWidth={2.4} /> {tr(label)}</div>
      {!android && <div className="al-row"><span className="al-row-text"><strong>{tr('Log without asking')}</strong><small>{prefs.autoLog ? tr('Payments are added instantly.') : tr('MOVO asks you to confirm each payment.')}</small></span><Toggle checked={prefs.autoLog} onChange={v => setPref('autoLog', v)} label={tr('Log without asking')} /></div>}
    </section>

    {cloudMode && cloudAccounts.length > 0 && <section className="al-default">
      <AccountPicker id="al-default-account" label={tr('Default account')} accounts={cloudAccounts} value={prefs.autoLogAccount || ''} showBalance={showBalance} placeholder={tr('Match by bank account')} onChange={v => setPref('autoLogAccount', v)} />
      <small className="al-hint" dir="auto">{tr('Card payments log to the bank account of the same bank. This default is used when none matches.')}</small>
    </section>}

    <div className="al-modes" role="radiogroup" aria-label={tr('Choose automation style')}>
      {(android ? ANDROID_MODES : MODES).map(([id, ic, title, sub]) => <button type="button" role="radio" key={id} aria-checked={mode === id} className={`al-mode${mode === id ? ' selected' : ''}`} onClick={() => setMode(id)}>
        <span className="al-mode-icon"><Icon name={ic} size={18} /></span><strong>{tr(title)}</strong><small>{tr(sub)}</small>
      </button>)}
    </div>

    {!android && <ShortcutPreview key={mode} mode={mode} accounts={accounts} showBalance={showBalance} />}

    <section className="card al-card al-recipe" aria-label={tr('Shortcut steps')}>
      <div className="al-recipe-head"><span className="al-name"><Icon name="spark" size={14} strokeWidth={2.2} /> {recipe.name}</span></div>
      {mode === 'googlepay' && <>
        <div className="al-row"><span className="al-row-text"><strong>{tr('Google Pay connector')}</strong><small>{tr('Controls Google Wallet alerts sent using this device key.')}</small></span><Toggle checked={current?.enabled === true} disabled={current?.pending || typeof current?.enabled !== 'boolean'} onChange={changeGooglePay} label={tr('Google Pay connector')} /></div>
        {current?.failed && <small role="status">{tr('Could not update the Google Pay connector. Reopen the setup and try again.')}</small>}
      </>}
      {APP_MODES.includes(mode) && <p className="al-key-note" dir="auto">{tr('One setup covers all your banks. MOVO finds the account from the app that sent each alert.')}</p>}
      {texts && banks.length > 0 && <label className="al-bank"><span>{tr('Bank or e-wallet')}</span>
        <select className="acct-input" value={bank} onChange={event => setChosenBank(event.target.value)}>{banks.map(name => <option key={name} value={name}>{name}</option>)}</select>
      </label>}
      {android && <p className="al-trigger" dir="ltr">{recipe.trigger}</p>}
      <ol className="al-steps" dir="ltr">
        {recipe.steps.map(step => {
          // "Action — setting · setting · …" reads as the action name with one setting per line.
          const cut = step.indexOf(' — ');
          const action = cut < 0 ? step : step.slice(0, cut); const rest = cut < 0 ? '' : step.slice(cut + 3);
          return <li key={step}><strong className="al-action">{action}</strong>{rest && <span className="al-settings">{rest.replace(/\.$/, '').split(' · ').map(part => <span key={part}>{part}</span>)}</span>}</li>;
        })}
      </ol>
      {/* The trigger is added inside the shortcut, so it comes after the actions. */}
      {!android && <p className="al-trigger" dir="ltr">{recipe.trigger.split('\n').map(line => <span key={line}>{line}</span>)}</p>}
      <p className="al-key-note" dir="auto">{tr(android ? 'Use Copy key to replace the entire Authorization value in the HTTP action. Never paste your key into a prompt.' : 'In Get Contents of URL, open Headers and replace [MOVO AUTHORIZATION] with your key from Copy key. Never paste your key into a prompt.')}</p>
      <div className="al-actions">
        <button type="button" className="primary-button" onClick={() => manual
          ? copy(copyAlertRecipe(recipe), tr('Setup copied.'))
          : copy(shortcutPrompt(backendOrigin, selectedRecipeMode, named), tr('Prompt copied. Paste it into Describe a shortcut.'))}><Icon name="doc" size={16} /> {tr(manual ? 'Copy setup' : 'Copy prompt')}</button>
        <button type="button" className="secondary-button" disabled={!canCopyKey} onClick={() => copy(`Bearer ${key}`, tr('Authorization value copied.'))}><Icon name="lock" size={16} /> {tr('Copy key')}</button>
      </div>
      <small className="al-hint" dir="auto">{tr(android ? 'Set up the rule in an on-device automation app such as MacroDroid or Tasker.' : 'Paste the prompt into Describe a shortcut, or add the steps above yourself. Test with one small payment first.')}</small>
    </section>

    <details className="al-more">
      <summary>{tr('Advanced')}</summary>
      <small className="al-hint" dir="auto">{tr('Review link: opens MOVO to confirm instead of logging in the background.')}</small>
      <code className="al-code" dir="ltr">{reviewLink}</code>
      <div className="al-actions">
        <button type="button" className="secondary-button" disabled={!key} onClick={onResetKey}><Icon name="refresh" size={16} /> {tr('Reset key')}</button>
        <button type="button" className="secondary-button" disabled={!canCopyKey} onClick={() => copy(reviewLink, tr('Review link copied.'))}><Icon name="doc" size={16} /> {tr('Copy review link')}</button>
      </div>
    </details>
  </Sheet>;
}
