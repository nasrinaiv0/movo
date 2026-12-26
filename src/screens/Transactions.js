import React, { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { RootHeader, Chips, SectionTitle, Bars, Donut, Legend, TransactionRow, Money, Trend } from '../components/ui';
import { money, shown, monthLabel, dayKey, monthKey, relativeDay, longDate, formatDate } from '../lib/format';
import { t as tr } from '../lib/i18n';
import { activityNetAmount } from '../lib/financeCalculations';
import { allCycleSpending, dailyCycleSpending, spendingVsPreviousCycle } from '../lib/billingCycleSpending';
import { percentLabel } from '../lib/trend';

/** Rows rendered per page in long lists (progressive rendering). */
const ROW_PAGE = 150;

const FILTERS = ['All', 'Income', 'Expenses', 'Transfers'];
const SORTS = { Expenses: ['Date', 'Amount', 'Category', 'Merchant'], Transfers: ['Date', 'Amount', 'From/To', 'Account'], Income: ['Date', 'Amount', 'Account'], All: ['Date', 'Amount', 'Category', 'Merchant'] };

export function sortList(list, sort) {
  const copy = list.slice();
  if (sort === 'Amount') return copy.sort((a, b) => b.amount - a.amount);
  if (sort === 'Category') return copy.sort((a, b) => (a.category || '').localeCompare(b.category || ''));
  if (sort === 'From/To') return copy.sort((a, b) => `${a.accountName || ''} ${a.transferToAccountName || ''}`.localeCompare(`${b.accountName || ''} ${b.transferToAccountName || ''}`));
  if (sort === 'Merchant') return copy.sort((a, b) => a.merchant.localeCompare(b.merchant));
  if (sort === 'Account') return copy.sort((a, b) => (a.accountName || '').localeCompare(b.accountName || ''));
  return copy;
}
const net = (list) => list.reduce((sum, transaction) => sum + (transaction.type === 'allocation' ? Number(transaction.amount) || 0 : activityNetAmount(transaction)), 0);

export function billingCycleOptions(months = [], currentMonth) {
  const monthNames = months.map(value => monthLabel(value).replace(/\s+\d{4}$/, ''));
  const duplicateNames = new Set(monthNames.filter((name, index) => monthNames.indexOf(name) !== index));
  return [{ value: 'all', label: 'All' }, ...months.map((value, index) => ({
    value,
    label: value === currentMonth ? 'Present' : duplicateNames.has(monthNames[index]) ? monthLabel(value) : monthNames[index],
  }))];
}

const dayLabel = key => formatDate(`${key}T12:00:00Z`, { month: 'short', day: 'numeric', timeZone: 'UTC' }, 'monthDay');

/**
 * Spending graph under Total Spent. It follows the billing-cycle filter: one bar per day of the chosen cycle
 * ("Nov 2026" runs Nov 1 to Nov 30), or one bar per cycle for "All" (every cycle there is data for).
 * `rows` are { key, amount } with day keys (YYYY-MM-DD) or cycle keys (YYYY-MM); `selectedKey` marks one bar.
 */
export function BillingCycleChart({ cycles, visible = true, title, selectedKey }) {
  const rows = cycles || [];
  const max = Math.max(0, ...rows.map(row => Number(row.amount) || 0));
  const first = rows[0]?.key;
  const last = rows[rows.length - 1]?.key;
  const label = key => (!key ? '' : key.length > 7 ? dayLabel(key) : monthLabel(key));
  const marked = selectedKey === undefined ? last : selectedKey;
  return <div className="billing-cycle-chart" role="group" aria-label={title || tr('Billing cycles')}>
    <div className="billing-cycle-chart-title">{title || tr('Billing cycles')}</div>
    <div className={'billing-cycle-chart-plot' + (rows.length > 16 ? ' dense' : '')} aria-hidden="true">
      {rows.map(row => {
        const amount = visible ? Math.max(0, Number(row.amount) || 0) : 0;
        const height = max > 0 && amount > 0 ? Math.max(9, amount / max * 100) : 5;
        return <span key={row.key} className={'billing-cycle-chart-column' + (row.key === marked ? ' selected' : '')}>
          <span className="billing-cycle-chart-bar" style={{ height: height + '%' }} />
        </span>;
      })}
    </div>
    <div className="billing-cycle-chart-axis">
      <span>{label(first)}</span>
      <span>{first === last ? '' : label(last)}</span>
    </div>
  </div>;
}

export default function Transactions({ c }) {
  const { show, setShow, txFilter, setTxFilter, month, setMonth, months, sortKey, setSortKey, monthTxs, monthStats, breakdown, refDate, expanded, setExpanded, deltas } = c;
  // Offline the initial filter follows the last entry, even if it is months old.
  // Relative labels and the graph's day marker always follow the device calendar.
  const initialCycle = monthKey(refDate);
  const today = dayKey(new Date());
  const currentCycle = today.slice(0, 7);
  const calendarDate = useMemo(() => new Date(today + 'T12:00:00'), [today]);
  const selectedCycle = month === 'all' ? 'all' : (month || initialCycle);
  const cycleLabel = selectedCycle === 'all' ? tr('All') : selectedCycle === currentCycle ? tr('Present') : monthLabel(selectedCycle);
  /* Month-over-month indicators describe the current month only; older months show their totals alone. */
  const isCurrent = selectedCycle === currentCycle;
  // The graph follows the filter: the days of the chosen cycle, or every cycle with data for "All".
  const chartCycles = useMemo(
    () => (selectedCycle === 'all' ? allCycleSpending(c.txs || [], currentCycle) : dailyCycleSpending(c.txs || [], selectedCycle)),
    [c.txs, selectedCycle, currentCycle]
  );
  const chartTitle = selectedCycle === 'all' ? tr('All') : monthLabel(selectedCycle);
  // Today is marked in the current cycle, the latest cycle in "All"; a past cycle marks no single day.
  const chartSelected = selectedCycle === 'all' ? undefined : isCurrent ? today : '';
  const previousSpendTrend = selectedCycle === 'all'
    ? null
    : isCurrent ? deltas.spent : spendingVsPreviousCycle(c.txs || [], selectedCycle);
  const sorts = SORTS[txFilter];
  const sort = sorts.includes(sortKey) ? sortKey : 'Date';
  const sorted = useMemo(() => sortList(monthTxs, sort), [monthTxs, sort]);
  const groups = useMemo(() => {
    if (sort !== 'Date') return null;
    const map = new Map();
    for (const transaction of sorted) {
      const key = dayKey(transaction.date);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(transaction);
    }
    return map;
  }, [sorted, sort]);
  /* Long histories render progressively: the first rows at once, the next page as the end of the list comes into
     view (or on Show more). Without IntersectionObserver (old browsers, tests) every row renders, as before. */
  const page = typeof IntersectionObserver === 'undefined' ? Infinity : ROW_PAGE;
  const [shownRows, setShownRows] = useState(page);
  useEffect(() => { setShownRows(page); }, [page, txFilter, selectedCycle, sort, expanded]);
  const limit = txFilter === 'All' && !expanded ? 4 : shownRows;
  const moreRows = Number.isFinite(limit) ? Math.max(0, monthTxs.length - limit) : 0;
  const moreRef = useRef(null);
  useEffect(() => {
    const el = moreRef.current;
    if (!moreRows || !el || typeof IntersectionObserver === 'undefined' || (txFilter === 'All' && !expanded)) return undefined;
    const io = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setShownRows(n => n + ROW_PAGE); }, { rootMargin: `${900}px 0px` /* load the next page well before the end is visible */ });
    io.observe(el);
    return () => io.disconnect();
  }, [moreRows, txFilter, expanded]);
  const visibleGroups = useMemo(() => {
    if (!groups) return sorted.length ? [{ key: 'all', items: sorted.slice(0, limit) }] : [];
    // A page can end mid-day. Keep the full day's net, but only format headings
    // for days on screen and only slice the group that crosses the page boundary.
    const visible = [];
    let remaining = limit;
    for (const [key, items] of groups) {
      if (remaining <= 0) break;
      const date = items[0].date;
      visible.push({
        key, label: relativeDay(date, calendarDate), date: longDate(date), total: net(items),
        items: items.length > remaining ? items.slice(0, remaining) : items,
      });
      remaining -= items.length;
    }
    return visible;
  }, [groups, sorted, limit, calendarDate]);
  const cycleFilter = (
    <label className={'tx-period-filter icon-only' + (isCurrent ? '' : ' is-set')} aria-label={`${tr('Filter by billing cycle')}: ${cycleLabel}`} title={cycleLabel}>
      <Icon name="filterBars" size={18} />
      <select aria-label={tr('Select billing cycle')} value={selectedCycle} onChange={e => setMonth(e.target.value === initialCycle ? '' : e.target.value)}>
        <option value="all">{tr('All')}</option>
        {billingCycleOptions(months, currentCycle).slice(1).map(option => <option key={option.value} value={option.value}>{tr(option.label)}</option>)}
      </select>
    </label>
  );

  return <>
    <RootHeader title={tr('Transactions')} className="transactions-header" headerActions={[
      { icon: 'search', label: tr('Search'), onClick: c.openSearch, size: 21, className: 'transaction-header-search' },
      { icon: 'quickActionShare', label: tr('Quick actions'), onClick: () => c.setSheet({ name: 'actions' }), size: 21, className: 'transaction-header-filter' },
      { icon: 'plus', label: tr('Add transaction'), onClick: () => c.openForm('expense'), size: 23, className: 'transaction-header-add' },
    ]} />
    <div className="chip-bar tx-chip-bar"><Chips adaptive label={tr('Filter transactions by type')} items={FILTERS.map(key => ({ key, label: tr(key) }))} value={txFilter} onChange={setTxFilter} />{cycleFilter}</div>
    {c.search && <p className="search-note">{tr('Showing results for “{query}”', { query: c.search })} <button type="button" className="link-button" onClick={() => c.setSearch('')}>{tr('Clear')}</button></p>}

    <div className="adaptive-transaction-summary">
      {txFilter === 'All' && <>
        <section className="card total-card billing-cycle-summary" aria-label={tr('Total spent')}>
          <div className="billing-cycle-summary-head">
            <div className="balance-label">{tr('Total Spent')} <button type="button" className="plain-icon" aria-label={show ? tr('Hide balances') : tr('Show balances')} onClick={() => setShow(!show)}><Icon name="eye" size={17} /></button></div>
            <div className="balance-amount md"><Money value={monthStats.expenses} show={show} /></div>
            {show && selectedCycle !== 'all' && (
              <div className={'billing-cycle-summary-compare' + (previousSpendTrend ? ' ' + previousSpendTrend.tone : '')}
                aria-label={previousSpendTrend ? (previousSpendTrend.direction + ' ' + percentLabel(previousSpendTrend.percent) + ' ' + tr('vs previous cycle')) : tr('No previous cycle')}>
                {previousSpendTrend ? <><Icon name={previousSpendTrend.direction === 'up' ? 'arrowUp' : previousSpendTrend.direction === 'down' ? 'arrowDown' : 'minus'} size={12}/><strong>{percentLabel(previousSpendTrend.percent)}</strong><span>{tr('vs previous cycle')}</span></> : <span>{tr('No previous cycle')}</span>}
              </div>
            )}
          </div>
          <BillingCycleChart cycles={chartCycles} visible={show} title={chartTitle} selectedKey={chartSelected}/>
        </section>
        <section className="stat-grid" aria-label={tr('Income, expenses and transfers')}>
          {[['Income', 'arrowDown', 'green', monthStats.income, deltas.income], ['Expenses', 'arrowUp', 'red', monthStats.expenses, deltas.expenses], ['Transfers', 'transfer', 'blue', monthStats.transfers, deltas.transfers]].map(([label, icon, tone, value, d]) =>
            <button type="button" className={`card stat-card is-link tint-${tone}${value ? '' : ' is-zero'}${txFilter === label ? ' is-active' : ''}`} key={label} aria-pressed={txFilter === label} onClick={() => setTxFilter(label)}><div className="stat-head"><span className={`stat-icon tone-${tone}`}><Icon name={icon} size={15} strokeWidth={2.2} /></span><span>{tr(label)}</span></div>
              <strong><Money value={value} show={show} /></strong>{isCurrent && <Trend value={d} />}</button>)}
        </section>
      </>}

      {txFilter === 'Expenses' && <section className="card breakdown-card" aria-label={tr('Expenses breakdown')}>
        <div className="breakdown-head"><h2>{tr('Expenses Breakdown')}</h2></div>
        {breakdown.data.length ? <div className="breakdown-body"><Donut data={breakdown.data} total={breakdown.total} caption={tr('Total Spent')} show={show} size={124} /><Legend data={breakdown.data} /></div> : <p className="empty">{tr('No expenses in this month.')}</p>}
      </section>}

      {txFilter === 'Transfers' && <section className="card transfer-card" aria-label={tr('Total transfers')}>
        <span className="tile tone-blue big"><Icon name="transfer" size={26} /></span>
        <div><small>{tr('Total Transfers')}</small><div className="balance-amount md">{shown(show, money(monthStats.transfers))}</div><small>{tr('{n} transactions', { n: monthStats.transferCount })}</small></div>
        <Bars values={monthStats.bars.slice(-6)} />
      </section>}

      {txFilter === 'Income' && <section className="card transfer-card income" aria-label={tr('Total income')}>
        <span className="tile tone-green big"><Icon name="arrowDown" size={26} /></span>
        <div><small>{tr('Total Income')}</small><div className="balance-amount md">{shown(show, money(monthStats.income))}</div><small>{tr('{n} transactions', { n: monthStats.incomeCount })}</small></div>
      </section>}

    </div>
    {txFilter !== 'All' && <div className="tx-sort-bar" style={{ '--tx-sort-count': sorts.length }}>
      <Chips adaptive label={tr('Sort transactions')} items={sorts.map(key => ({ key, label: tr(key) }))} value={sort} onChange={setSortKey} />
    </div>}
    {txFilter === 'All' ? <SectionTitle action={expanded ? tr('Show less') : tr('See All')} onAction={() => setExpanded(!expanded)}>{tr('Recent Transactions')}</SectionTitle>
      : sort === 'Date' && <div className="month-total"><span>{month === 'all' ? tr('All billing cycles') : cycleLabel}</span><b>{shown(show, (txFilter === 'Expenses' ? '−' : '') + money(txFilter === 'Expenses' ? monthStats.expenses : txFilter === 'Income' ? monthStats.income : monthStats.transfers))}</b></div>}

    <div className="tx-groups">
      {visibleGroups.map(g => <section key={g.key}>
        {g.label && <div className="group-head"><span><b>{g.label}</b>{g.label !== g.date && <> · {g.date}</>}</span><span>{shown(show, `${txFilter === 'Transfers' ? '' : g.total < 0 ? '−' : '+'}${money(Math.abs(g.total))}`)}</span></div>}
        <div className="card list-card">{g.items.map(t => <TransactionRow key={t.id} t={t} afterBalances={c.prefs?.showBalanceAfterTransaction !== false ? c.transactionBalances?.get(t.id) : undefined} show={show} refDate={calendarDate} chip timeOnly={sort === 'Date'} accountLabel={txFilter === 'Transfers' ? `${t.accountName} → ${t.transferToAccountName || 'Unknown account'}` : t.type === 'allocation' ? t.accountName : undefined} selected={c.columnTxId === t.id} onOpen={c.openTx} />)}</div>
      </section>)}
      {moreRows > 0 && !(txFilter === 'All' && !expanded) && <div ref={moreRef} className="tx-more"><button type="button" className="link-button" onClick={() => setShownRows(n => n + ROW_PAGE)}>{tr('Show more ({n} left)', { n: moreRows })}</button></div>}
      {!monthTxs.length && <EmptyState mascot={c.txs?.length ? 'thinking' : 'waving'} title={tr(c.txs?.length ? 'No transactions' : 'No transactions yet')} body={c.txs?.length > 0 ? tr('Nothing matches this view. Try another month or filter, or add a record.') : undefined}><button type="button" className="primary-button" onClick={() => c.openForm('expense')}><Icon name="plus" size={16} /> {tr('Add transaction')}</button></EmptyState>}
    </div>
  </>;
}
