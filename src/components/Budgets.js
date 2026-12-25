import React, { useState } from 'react';
import Icon from './Icon';
import { Sheet, Money } from './ui';
import { CATEGORY_ICONS } from './TransactionSheet';
import { PRIMARY, categoryId, categoryOf, typedCategory } from '../lib/categories';
import { LIMIT_PERIODS, categoryMatches, limitCategoryName, limitName, limitPeriod } from '../lib/spendingLimits';
import { evaluate } from '../lib/calc';
import { positiveMoney } from '../lib/moneyMath';
import { baseCurrency } from '../lib/format';
import { estimateSavingsGrowth } from '../lib/savingsProjection';
import { t as tr, rich } from '../lib/i18n';
import { usePillGlide } from '../lib/pillGlide';

// A budget's category may be a compact id or an older label; both resolve to the compact category.
const budgetValue = b => b.categoryId || b.category;
const budgetName = cat => categoryOf(cat).custom ? cat : tr(limitCategoryName(cat));
const pct = (a, b) => (b > 0 ? Math.min(999, Math.round((a / b) * 100)) : 0);
const level = (p) => (p >= 100 ? 'over' : p >= 80 ? 'warn' : 'ok');
const monthsLeft = (due) => { if (!due) return 0; const d = new Date(`${due}T00:00:00`); const n = new Date(); return Math.max(1, (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth()); };

/** Monthly spending limits per category, with live progress from this month's expenses. */
export function budgetProgress(budgets, monthList) {
  return budgets.map(b => {
    const spent = monthList.filter(t => t.type === 'expense' && categoryMatches(budgetValue(b), t.categoryId || t.category)).reduce((s, t) => s + t.amount, 0);
    const p = pct(spent, b.monthly_limit);
    return { ...b, spent, left: b.monthly_limit - spent, percent: p, level: level(p) };
  });
}

const ROWS = { S: [1, 1], M: [3, 2], L: [8, 5] };

/** Size S shows the single most urgent row, M the top three budgets and two plans, L nearly everything. */
export function BudgetsCard({ progress, plans, show, onOpen, size = 'M' }) {
  const [budgetRows, planRows] = ROWS[size] || ROWS.M;
  const watch = [...progress].sort((a, b) => b.percent - a.percent).slice(0, budgetRows);
  const planList = plans.slice(0, size === 'S' && watch.length ? 0 : planRows);
  return <section className="card budget-card" aria-label={tr('Budgets and plans')}>
    <div className="budget-head"><h2>{tr('Budgets & Plans')}</h2><button type="button" className="link-button" onClick={onOpen}>{tr('Manage')} <Icon name="chevron" size={14} /></button></div>
    {!progress.length && !plans.length && <button type="button" className="budget-empty" onClick={onOpen}><Icon name="target" size={20} /><span><strong>{tr('Set a monthly limit')}</strong><small>{tr('Get a heads-up before a category runs over, and plan savings goals.')}</small></span></button>}
    {watch.map(b => { const { icon, tone } = categoryOf(budgetValue(b)); return <div className={`budget-row ${b.level}`} key={b.id}>
      <span className={`tx-chip-icon tone-${tone}`}><Icon name={icon} size={14} strokeWidth={2} /></span>
      <span className="budget-main"><span><strong>{budgetName(budgetValue(b))}</strong><small>{b.level === 'over' ? `${tr('Over by')} ` : ''}<Money value={Math.abs(b.left)} show={show} />{b.level === 'over' ? '' : ` ${tr('left')}`}</small></span><span className="budget-meter"><i style={{ width: `${Math.min(100, b.percent)}%` }} /></span></span>
      <b>{b.percent}%</b>
    </div>; })}
    {planList.map(p => <div className="budget-row plan" key={p.id}>
      <span className="tx-chip-icon tone-blue"><Icon name="target" size={14} strokeWidth={2} /></span>
      <span className="budget-main"><span><strong>{p.name}</strong><small><Money value={p.saved} show={show} /> {tr('of')} <Money value={p.target} show={show} /></small></span><span className="budget-meter"><i style={{ width: `${Math.min(100, pct(p.saved, p.target))}%` }} /></span></span>
      <b>{pct(p.saved, p.target)}%</b>
    </div>)}
  </section>;
}

export function BudgetsSheet({ categorySuggestions = [], progress, plans, show, cloudMode, onSaveBudget, onDeleteBudget, onSavePlan, onDeletePlan, onOpenLimits, onClose, initialTab = 'budgets' }) {
  const [tab, setTab] = useState(initialTab === 'plans' ? 'plans' : 'budgets');
  const tabRow = usePillGlide(tab);
  const [draft, setDraft] = useState(null);
  const [err, setErr] = useState('');
  const used = new Set(progress.map(b => categoryId(budgetValue(b))).filter(Boolean));
  const save = async (e) => {
    e.preventDefault(); setErr('');
    try {
      if (tab === 'budgets') {
        const limit = positiveMoney(draft.limit);
        if (!Number.isFinite(limit)) throw new Error(tr('Enter a monthly limit greater than zero.'));
        const category = draft.category === CUSTOM_CATEGORY ? typedCategory(draft.custom_category) : draft.category;
        if (!category) throw new Error(tr('Enter a category.'));
        if (progress.some(b => b.id !== draft.id && (categoryOf(category).custom
          ? categoryMatches(category, budgetValue(b)) : categoryId(budgetValue(b)) === category))) {
          throw new Error(tr('This category already has a budget.'));
        }
        await onSaveBudget({ id: draft.id, category, monthly_limit: limit });
      } else {
        const target = evaluate(String(draft.target || '')); const saved = evaluate(String(draft.saved || '0'));
        if (!draft.name.trim()) throw new Error(tr('Name your plan.'));
        if (!(target > 0) || !(saved >= 0)) throw new Error(tr('Enter a target above zero and a saved amount of zero or more.'));
        onSavePlan({ id: draft.id, name: draft.name.trim().slice(0, 60), target, saved, due: draft.due || '', annual_rate: Math.max(0, Math.min(100, Number(draft.annual_rate) || 0)), compounding: draft.compounding || 'monthly' });
      }
      setDraft(null);
    } catch (cause) { setErr(tr(cause.message || 'Could not save. Please try again.')); }
  };
  return <Sheet className="planning-limits-sheet" title={tr('Plans & limits')} subtitle={tab === 'budgets' ? (cloudMode ? tr('Monthly limits per category, synced to your account.') : tr('Monthly limits per category, saved on this device.')) : tr('Savings goals with a target and optional date, saved on this device.')} onClose={onClose} size="wide" label={tr('Budgets and plans')} center>
    <div className="seg-control two" ref={tabRow} role="group" aria-label={tr('Section')}>{[['plans', 'Plans'], ['budgets', 'Limits']].map(([k, l]) => <button type="button" data-guide-budget={k} key={k} className={tab === k ? 'selected' : ''} aria-pressed={tab === k} onClick={() => { setTab(k); setDraft(null); setErr(''); }}>{tr(l)}</button>)}</div>
    {tab === 'budgets' && onOpenLimits && <button type="button" className="link-button" onClick={onOpenLimits}><Icon name="limits" size={16} /> {tr('Account & merchant limits')}</button>}
    {!draft && <div className="sheet-list">
      {tab === 'budgets' && progress.map(b => { const { icon, tone } = categoryOf(budgetValue(b)); return <button type="button" key={b.id} className={`sheet-card budget-item ${b.level}`} onClick={() => setDraft({ id: b.id, category: PRIMARY.some(p => p.id === categoryId(budgetValue(b))) ? categoryId(budgetValue(b)) : CUSTOM_CATEGORY,
        custom_category: limitCategoryName(budgetValue(b)), limit: String(b.monthly_limit) })}>
        <span className={`tx-chip-icon tone-${tone}`}><Icon name={icon} size={14} strokeWidth={2} /></span>
        <span className="budget-main"><span><strong>{budgetName(budgetValue(b))}</strong><small><Money value={b.spent} show={show} /> {tr('of')} <Money value={b.monthly_limit} show={show} /></small></span><span className="budget-meter"><i style={{ width: `${Math.min(100, b.percent)}%` }} /></span></span>
        <b>{b.percent}%</b></button>; })}
      {tab === 'plans' && plans.map(p => { const need = Math.max(0, p.target - p.saved); const m = monthsLeft(p.due); const horizon = m || 12; const projection = Number(p.annual_rate) > 0 ? estimateSavingsGrowth(p.saved, need / horizon, p.annual_rate, horizon, p.compounding || 'monthly') : null; return <button type="button" key={p.id} className="sheet-card budget-item" onClick={() => setDraft({ ...p, target: String(p.target), saved: String(p.saved), annual_rate: String(p.annual_rate || ''), compounding: p.compounding || 'monthly' })}>
        <span className="tx-chip-icon tone-blue"><Icon name="target" size={14} strokeWidth={2} /></span>
        <span className="budget-main"><span><strong>{p.name}</strong><small>{need ? (m ? rich('Save {amount}/month to reach it', { amount: <Money value={need / m} show={show} /> }) : <><Money value={need} show={show} /> {tr('to go')}</>) : tr('Goal reached')}</small>{projection && <small>{rich('Estimated interest over {months} months: {amount}', { months: horizon, amount: <Money value={projection.interestEarned} show={show} /> })}</small>}</span><span className="budget-meter"><i style={{ width: `${Math.min(100, pct(p.saved, p.target))}%` }} /></span></span>
        <b>{pct(p.saved, p.target)}%</b></button>; })}
      <button type="button" className="manage-button" onClick={() => setDraft(tab === 'budgets' ? { category: CATEGORY_ICONS.find(c => !used.has(c[0]))?.[0] || CUSTOM_CATEGORY, custom_category: '', limit: '' }  : { name: '', target: '', saved: '', due: '', annual_rate: '', compounding: 'monthly' })}><Icon name="plus" size={18} /> {tab === 'budgets' ? tr('Add budget') : tr('Add plan')}</button>
    </div>}
    {draft && <form className="sheet-form" onSubmit={save}>
      {tab === 'budgets' ? <>
        <CategoryField value={draft.category} choices={PRIMARY.filter(p => p.id === draft.category || !used.has(p.id))}
          onPick={category => setDraft({ ...draft, category })} text={draft.custom_category}
          onText={custom_category => setDraft({ ...draft, custom_category })} suggestions={categorySuggestions} />
        <label>{tr('Monthly limit ({code})', { code: baseCurrency() })}<input inputMode="decimal" autoFocus value={draft.limit} onChange={e => setDraft({ ...draft, limit: e.target.value.replace(/[^\d.]/g, '') })} placeholder="e.g. 5000" /></label>
      </> : <>
        <label>{tr('Plan name')}<input autoFocus maxLength={60} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} placeholder={tr('e.g. Emergency fund, Japan trip')} /></label>
        <div className="form-grid"><label>{tr('Target ({code})', { code: baseCurrency() })}<input inputMode="decimal" value={draft.target} onChange={e => setDraft({ ...draft, target: e.target.value.replace(/[^\d.]/g, '') })} placeholder="50000" /></label>
          <label>{tr('Saved so far')}<input inputMode="decimal" value={draft.saved} onChange={e => setDraft({ ...draft, saved: e.target.value.replace(/[^\d.]/g, '') })} placeholder="0" /></label></div>
        <label>{tr('Estimated annual interest (%)')}<input inputMode="decimal" value={draft.annual_rate || ''} onChange={e => setDraft({ ...draft, annual_rate: e.target.value.replace(/[^\d.]/g, '') })} placeholder="e.g. 4.5" /></label>
        <label>{tr('Compounding')}<select value={draft.compounding || 'monthly'} onChange={e => setDraft({ ...draft, compounding: e.target.value })}><option value="monthly">{tr('Monthly')}</option><option value="quarterly">{tr('Quarterly')}</option><option value="annually">{tr('Annually')}</option></select></label>
        <label>{tr('Target date (optional)')}<input type="date" value={draft.due} onChange={e => setDraft({ ...draft, due: e.target.value })} /></label>
      </>}
      {err && <p className="form-error" role="alert">{err}</p>}
      <div className="sheet-actions">
        {draft.id ? <button type="button" className="danger-button" onClick={async () => { try { const removed = tab === 'budgets' ? await onDeleteBudget(draft.id) : await onDeletePlan(draft.id); if (removed !== false) setDraft(null); } catch { setErr(tr('Could not remove it. Please try again.')); } }}>{tr('Remove')}</button> : <button type="button" className="secondary-button" onClick={() => setDraft(null)}>{tr('Cancel')}</button>}
        <button type="submit" className="primary-button">{tr('Save')}</button>
      </div>
    </form>}
  </Sheet>;
}


const LIMIT_PERIOD_LABELS = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' };
const CUSTOM_CATEGORY = '__custom__';
function CategoryField({ value, choices, onPick, text, onText, suggestions }) {
  return <>
    <label>{tr('Category')}<select value={value} onChange={e => onPick(e.target.value)}>
      <option value={CUSTOM_CATEGORY}>{tr('Other (type your own)')}</option>
      {choices.map(p => <option key={p.id} value={p.id}>{tr(p.label)}</option>)}
    </select></label>
    {value === CUSTOM_CATEGORY && <label>{tr('Type a category')}
      <input autoFocus dir="auto" maxLength={60} list="limit-category-suggestions" value={text}
        onChange={e => onText(e.target.value)} placeholder={tr('Type a category')} />
      <datalist id="limit-category-suggestions">{suggestions.map(name => <option key={name} value={name} />)}</datalist>
    </label>}
  </>;
}

export function SpendingLimitsSheet({ limits = [], accounts = [], categorySuggestions = [], show, onSave, onDelete, onClose }) {
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const startDraft = (row = null) => {
    setError('');
    if (row) {
      const picked = row.scope === 'category' && PRIMARY.some(p => p.id === row.category) ? row.category : CUSTOM_CATEGORY;
      setDraft({ ...row, period: limitPeriod(row.period), category_pick: picked, custom_category: picked === CUSTOM_CATEGORY ? limitCategoryName(row.category) : '', limit: String(row.monthly_limit), alert_percent: String(row.alert_percent || 80) });
      return;
    }
    setDraft({ scope: accounts.length ? 'account' : 'merchant', account_id: accounts[0]?.id || '', merchant: '', category_pick: PRIMARY[0].id, custom_category: '', period: 'monthly', limit: '', alert_percent: '80' });
  };
  const save = async (event) => {
    event.preventDefault(); setError('');
    const amount = positiveMoney(draft.limit);
    const threshold = Number(draft.alert_percent || 80);
    // A typed name that matches a known category ("Groceries", "Other") is saved as its id, so it follows that category.
    const category = draft.scope !== 'category' ? '' : draft.category_pick === CUSTOM_CATEGORY ? typedCategory(draft.custom_category) : draft.category_pick;
    if (!Number.isFinite(amount)) { setError(tr('Enter a limit greater than zero.')); return; }
    if (!(threshold >= 1 && threshold <= 100)) { setError(tr('Alert threshold must be between 1 and 100.')); return; }
    if (draft.scope === 'account' && !draft.account_id) { setError(tr('Choose an account.')); return; }
    if (draft.scope === 'merchant' && !String(draft.merchant || '').trim()) { setError(tr('Enter a merchant name')); return; }
    if (draft.scope === 'category' && !category) { setError(tr('Enter a category.')); return; }
    await onSave({ id: draft.id, scope: draft.scope, period: limitPeriod(draft.period), account_id: draft.scope === 'account' ? draft.account_id : '', merchant: draft.scope === 'merchant' ? String(draft.merchant).trim().slice(0, 100) : '', category, monthly_limit: amount, alert_percent: threshold });
    setDraft(null);
  };
  const nameOf = limit => (limit.scope === 'account' ? (limit.account_name || tr('Account')) : limit.scope === 'category' ? (categoryOf(limit.category).custom ? limitName(limit) : tr(limitName(limit))) : limit.merchant);
  return <Sheet title={tr('Spending limits')} subtitle={tr('Set daily, weekly, monthly or yearly caps for an account, merchant or category.')} onClose={onClose} label={tr('Spending limits')} center>
    {!draft && <div className="sheet-list">
      {limits.map(limit => <button type="button" key={limit.id} className={`sheet-card budget-item ${limit.level}`} onClick={() => startDraft(limit)}>
        <span className="tx-chip-icon tone-blue"><Icon name="limits" size={14} /></span>
        <span className="budget-main"><span><strong>{nameOf(limit)}</strong><small><Money value={limit.spent} show={show} /> {tr('of')} <Money value={limit.monthly_limit} show={show} /> · {tr(LIMIT_PERIOD_LABELS[limitPeriod(limit.period)])}</small></span><span className="budget-meter"><i style={{ width: `${Math.min(100, limit.percent)}%` }} /></span></span>
        <b>{limit.percent}%</b>
      </button>)}
      {!limits.length && <p className="empty-state">{tr('No spending limits yet.')}</p>}
      <button type="button" className="manage-button" onClick={() => startDraft()}><Icon name="plus" size={18} /> {tr('Add spending limit')}</button>
    </div>}
    {draft && <form className="sheet-form" onSubmit={save}>
      <label>{tr('Scope')}<select value={draft.scope} onChange={e => setDraft({ ...draft, scope: e.target.value })}><option value="account">{tr('Account')}</option><option value="merchant">{tr('Merchant')}</option><option value="category">{tr('Category')}</option></select></label>
      {draft.scope === 'account' && <label>{tr('Select an account')}<select value={draft.account_id} onChange={e => setDraft({ ...draft, account_id: e.target.value })}><option value="">{tr('Select an account')}</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
      {draft.scope === 'merchant' && <label>{tr('Enter a merchant name')}<input autoFocus maxLength={100} value={draft.merchant} onChange={e => setDraft({ ...draft, merchant: e.target.value })} placeholder={tr('e.g. Grocery store')} /></label>}
      {draft.scope === 'category' && <CategoryField value={draft.category_pick} choices={PRIMARY}
        onPick={category_pick => setDraft({ ...draft, category_pick })} text={draft.custom_category}
        onText={custom_category => setDraft({ ...draft, custom_category })} suggestions={categorySuggestions} />}
      <label>{tr('Period')}<select value={draft.period} onChange={e => setDraft({ ...draft, period: e.target.value })}>{LIMIT_PERIODS.map(p => <option key={p} value={p}>{tr(LIMIT_PERIOD_LABELS[p])}</option>)}</select></label>
      <label>{tr('Limit ({code})', { code: baseCurrency() })}<input inputMode="decimal" value={draft.limit} onChange={e => setDraft({ ...draft, limit: e.target.value.replace(/[^\d.]/g, '') })} placeholder="e.g. 5000" /></label>
      <label>{tr('Alert threshold (%)')}<input inputMode="numeric" type="number" min="1" max="100" value={draft.alert_percent} onChange={e => setDraft({ ...draft, alert_percent: e.target.value })} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="sheet-actions">
        {draft.id ? <button type="button" className="danger-button" onClick={async () => { if (await onDelete(draft.id) !== false) setDraft(null); }}>{tr('Remove')}</button> : <button type="button" className="secondary-button" onClick={() => setDraft(null)}>{tr('Cancel')}</button>}
        <button type="submit" className="primary-button">{tr('Save')}</button>
      </div>
    </form>}
  </Sheet>;
}
