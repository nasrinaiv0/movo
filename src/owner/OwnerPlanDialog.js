import React, { useLayoutEffect, useRef, useState } from 'react';
import Icon from '../components/Icon';
import { PLAN_LABELS } from '../lib/planAccess';

const grantPlans = ['pro', 'pro_plus'];
const durations = [7, 30, 90, 180, 365];

export default function OwnerPlanDialog({ user, email, currentPlan, source, request, onDismiss, onGranted }) {
  const modal = useRef(null);
  const heading = useRef(null);
  const sending = useRef(false);
  const [tier, setTier] = useState(user.plan === 'pro_plus' ? 'pro_plus' : 'pro');
  const [duration, setDuration] = useState('30');
  const [customDays, setCustomDays] = useState('');
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const days = Number(duration === 'custom' ? customDays : duration);
  const validDays = Number.isInteger(days) && days >= 1 && days <= 366;
  const valid = user.verified && validDays && reason.trim().length >= 5 && reason.length <= 300;
  const proposal = PLAN_LABELS[tier] + (validDays ? ' for ' + days + (days === 1 ? ' day' : ' days') : '');

  useLayoutEffect(() => {
    const dialog = modal.current;
    dialog.showModal();
    heading.current.focus();
    return () => dialog.close();
  }, []);

  const dismiss = () => { if (!sending.current) onDismiss(); };
  async function submit(event) {
    event.preventDefault();
    if (!valid || !confirmed || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await request('grants', {}, {
        action: 'grant', userId: user.id, tier, days, reason: reason.trim(),
      });
      if (result?.ok !== true || !result.id) throw new Error('unconfirmed');
      onGranted('Granted ' + proposal + ' to ' + email + '. Saved in the audit log.');
    } catch (e) {
      setConfirmed(false);
      setError(e.message === 'verified_account_required' || e.message === 'user_not_found'
        ? 'This account is no longer eligible. Close this window and refresh the directory.'
        : 'We couldn’t confirm this grant. Check Plans & Promotions before trying again.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return <dialog ref={modal} className="occ-plan-dialog occ-edit" aria-labelledby="owner-plan-title"
    onCancel={event => { event.preventDefault(); dismiss(); }}
    onClick={event => { if (event.target === modal.current) dismiss(); }}>
    <form className="occ-grant-form" aria-busy={busy} onSubmit={submit}>
      <div className="occ-plan-header">
        <h3 id="owner-plan-title" tabIndex={-1} ref={heading}>Manage plan</h3>
        <button type="button" className="occ-icon-button" aria-label="Close grant form" disabled={busy} onClick={dismiss}>
          <Icon name="close"/>
        </button>
      </div>
      <div className="occ-plan-body">
        <div className="occ-plan-user">
          <Icon name="user" size={23}/>
          <div><strong>{email}</strong><small>Current plan · {currentPlan}{source ? ' · ' + source : ''}</small></div>
          <details><summary>Account ID</summary><code>{user.id}</code></details>
        </div>
        <fieldset className="occ-plan-choice" disabled={busy}>
          <legend>Complimentary access</legend>
          <div>
            {grantPlans.map(plan => <label className={'occ-tier ' + plan} key={plan}>
              <input type="radio" name="grant-plan" value={plan} checked={tier === plan}
                onChange={() => { setTier(plan); setConfirmed(false); }}/>
              <Icon name={plan === 'pro' ? 'star' : 'diamond'} size={20}/>
              <span>{PLAN_LABELS[plan]}</span>
            </label>)}
          </div>
        </fieldset>
        <p className="occ-plan-note">This adds temporary access. Store subscriptions and billing stay unchanged.</p>
        <div className="occ-plan-duration">
          <label>Duration
            <select value={duration} disabled={busy} onChange={event => { setDuration(event.target.value); setConfirmed(false); }}>
              {durations.map(value => <option value={value} key={value}>{value} days</option>)}
              <option value="custom">Custom…</option>
            </select>
          </label>
          {duration === 'custom' && <label>Days (1–366)
            <input type="number" min={1} max={366} step={1} inputMode="numeric" value={customDays} required
              disabled={busy} onChange={event => { setCustomDays(event.target.value); setConfirmed(false); }}/>
          </label>}
        </div>
        <label>Reason for audit log
          <textarea value={reason} rows={2} placeholder="Why are you granting access?" required minLength={5} maxLength={300}
            aria-describedby="owner-reason-length" disabled={busy}
            onChange={event => { setReason(event.target.value); setConfirmed(false); }}/>
          <small id="owner-reason-length" className="occ-counter">At least 5 characters · {reason.length}/300</small>
        </label>
        <label className="occ-check">
          <input type="checkbox" checked={confirmed} disabled={busy || !validDays || !user.verified}
            onChange={event => setConfirmed(event.target.checked)}/>
          <span>I verified this account and approve <strong>{proposal}</strong>.</span>
        </label>
      </div>
      <div className="occ-plan-footer">
        {error && <p role="alert" className="occ-alert">{error}</p>}
        <div>
          <button type="button" className="occ-secondary" onClick={dismiss} disabled={busy}>Cancel</button>
          <button type="submit" className="occ-primary" disabled={!confirmed || !valid || busy}>
            {busy ? 'Saving…' : 'Confirm and grant access'}
          </button>
        </div>
      </div>
    </form>
  </dialog>;
}
