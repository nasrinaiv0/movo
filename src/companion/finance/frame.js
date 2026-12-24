import { useMemo } from 'react';
import usePlanning from '../../lib/usePlanning';
import { readBillForecast, renewalsForProjection } from './readBills';
import { postedTransactions } from '../../lib/financeCalculations';
import { amountRemaining, billsSummary } from '../../lib/bills';
import { goalProgress } from '../../lib/accounting';
import { dayKey } from '../../lib/format';
import { categoryMatches } from '../../lib/spendingLimits';
import { civilDay, currencyText, minor, safe, shiftDay, total } from '../units';

export function windowFor(today, period) {
  const month = today.slice(0,7)+'-01';
  const previous = shiftDay(month,-1);
  switch(period) {
    case 'today': return [today,today];
    case 'yesterday': return [shiftDay(today,-1),shiftDay(today,-1)];
    case 'week': return [shiftDay(today,-((civilDay(today)+3)%7+7)%7),today];
    case 'lastWeek': {
      const [monday] = windowFor(today,'week');
      return [shiftDay(monday,-7),shiftDay(monday,-1)];
    }
    case 'lastMonth': return [previous.slice(0,7)+'-01',previous];
    case 'year': return [today.slice(0,4)+'-01-01',today];
    case 'month': return [month,today];
    default: throw new RangeError('unknown_period');
  }
}

export function flow(rows, start, end) {
  const current = rows.filter(row=>row.day>=start && row.day<=end);
  const income = total(current.filter(row=>row.type==='income').map(row=>row.amount));
  const spending = total(current.filter(row=>row.type==='expense').map(row=>row.amount));
  return { current, income, spending, net: safe(income-spending) };
}
export function groupSpending(rows, key) {
  const groups=new Map();
  for (const row of rows) {
    if(row.type!=='expense') continue;
    const name=row[key]||'';
    groups.set(name,safe((groups.get(name)||0)+row.amount));
  }
  return Array.from(groups,([name,amount])=>({name,amount})).sort((a,b)=>b.amount-a.amount);
}
// Preserve just the flag. Reference IDs and payment state never enter a report.
const linkedPayment = value => {
  const match = typeof value==='string' && /^movo-subscription:[^:]{1,120}:(\d{4}-\d\d-\d\d):(\d{4}-\d\d-\d\d)$/.exec(value);
  if(!match)return false;
  try { return civilDay(match[2])>civilDay(match[1]); } catch { return false; }
};
const real = value => {
  if (value === '' || value == null || typeof value === 'boolean' || !Number.isFinite(Number(value))) throw new RangeError('missing_amount');
  return Number(value);
};
const when = date => {
  const key = typeof date==='string' && /^\d{4}-\d\d-\d\d$/.test(date) ? date : dayKey(date);
  civilDay(key);
  return key;
};
const nameOf = text => typeof text==='string' ? text.trim().replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,' ').slice(0,120) : '';

/** This projection has no write interface. Keep it local, and never serialize it as an AI prompt. */
export function financialFrame(c,p) {
  if (!c.workspaceReady || !c.show || !p?.loaded || p.error) return null;
  let converted=false;
  const code=c.base, owner=c.session?.user?.id || null;
  const today=c.today;
  civilDay(today);
  const units = v => minor(real(v),code,true);
  const convert = (amount,currency) => {
    const value=real(amount);
    if(currency && currency!==code)converted=true;
    return units(currency && currency!==code ? c.toBase(value,currency) : value);
  };
  const own = row => {
    if (row?.user_id != null && row.user_id!==owner) throw new RangeError('different_owner');
    return row;
  };
  const linked=new Map((c.accountsView||[]).filter(a=>a.account_type==='card'&&a.cardKind==='debit'&&a.linkedAccountId)
    .map(a=>[a.id,a.linkedAccountId]));
  const rows = postedTransactions(c.txs).flatMap(t=>{
    own(t);
    const type=t.type||t.transaction_type;
    if(!['expense','income'].includes(type)) return [];
    if(t.origCurrency && t.origCurrency!==code) converted=true;
    if(t.origAmount!=null) real(t.origAmount);
    const day=when(t.date||t.occurred_at);
    if(day>today) return [];
    if(t.unconvertible || t.currency && t.currency!==code) throw new RangeError('missing_rate');
    const amount=units(t.amount);
    if(amount<0) throw new RangeError('negative_amount');
    return [{id:t.id, day, type, amount, category:nameOf(t.category), categoryId:t.categoryId||t.category_id,
      subscription:type==='expense' && linkedPayment(t.external_reference),
      merchant:nameOf(t.merchant), wallet:linked.get(t.account_id)||t.account_id, source:t.source}];
  }).sort((a,b)=>b.day.localeCompare(a.day));
  const accounts=(p.accounts||[]).map(a=>{
    own(a);
    if(a.available_balance!=null)convert(a.available_balance,a.currency);
    return {id:a.id, name:nameOf(a.name), type:a.account_type, balance:convert(a.balance,a.currency)};
  });
  // The legacy Home summary intentionally counts a missing FX rate as zero.
  // Do not present that partial total as a planning or voice answer.
  for(const [list,field] of [[p.loans,'outstanding_principal'],[p.receivables,'outstanding_amount'],
    [p.allocations,'amount'],[p.planAllocations,'amount']]) {
    for(const row of list||[]) {
      own(row);
      if(row.status==='active'||row.status==='allocated') convert(row[field],row.currency);
    }
  }
  const loans=(p.loans||[]).filter(l=>['active','paid_off'].includes(l.status)).map(l=>{
    const original=l.principal_amount ?? l.opening_principal;
    return {id:l.id,name:nameOf(l.name||l.lender||l.title),original:original==null?null:convert(original,l.currency),
      remaining:convert(l.outstanding_principal,l.currency)};
  });
  const {position}=p.summary;
  const cash=units(position.availableMoney);
  (c.subscriptions||[]).forEach(own);
  const renewals=renewalsForProjection(c.subscriptions,today,shiftDay(today,90),p.subscriptionData?.occurrences||[]);
  const seen=new Map();
  const obligations=[...(p.occurrences||[]),...renewals].flatMap(o=>{
    own(o);
    if (['paid','cancelled','canceled','void','skipped'].includes(o.status)) return [];
    const day=when(o.due_date);
    const sub=o.source==='subscription';
    const id=(sub?'subscription':'bill')+'_'+(o.id||o.bill_id+'_'+day);
    const signature=[day,o.expected_amount,o.actual_amount,o.paid_amount,o.late_fee,o.currency].join('/');
    if(seen.has(id)){
      if(seen.get(id)!==signature)throw new RangeError('conflicting_due');
      return [];
    }
    seen.set(id,signature);
    real(o.actual_amount ?? o.expected_amount);
    if (o.late_fee!=null) real(o.late_fee);
    if (o.paid_amount!=null) real(o.paid_amount);
    const due=convert(amountRemaining(o),o.currency);
    return due>0 ? [{id, name:nameOf(o.subscription_name||o.bill_name||o.bills?.name||o.name),
      day, due, sub, estimate:!!o.is_estimate&&o.actual_amount==null}] : [];
  }).sort((a,b)=>a.day.localeCompare(b.day));
  const goals=(p.goals||[]).filter(g=>g.status==='active'||g.status==='completed').map(g=>{
    own(g);
    const progress=goalProgress(g,(p.allocations||[]).filter(item=>item.status==='allocated'));
    return { id:g.id, name:nameOf(g.name), target:convert(progress.target,g.currency),
      saved:convert(progress.saved,g.currency), due:g.target_date||'', type:g.goal_type };
  });
  const plans=(p.plans||[]).map(own).map(g=>({id:g.id,name:nameOf(g.name),target:convert(g.target,g.currency),saved:convert(g.saved,g.currency),due:g.due}));
  const current=flow(rows,...windowFor(today,'month'));
  const budgets=(c.budgetList||[]).filter(b=>b.is_active!==false).map(b=>{
    own(b);
    const category=b.categoryId||b.category;
    const spent=total(current.current.filter(t=>t.type==='expense' && categoryMatches(category,t.categoryId||t.category)).map(t=>t.amount));
    const limit=units(b.monthly_limit);
    return {name:nameOf(b.category),category,limit,spent,left:safe(limit-spent)};
  });
  // The four tiles of Home's Financial planning card. Home reads bills from the last 62 days, so older arrears stay out
  // here too. Without an account only net worth, assets and liabilities exist, as on Home.
  const {loans:debts,receivables:owed,goals:saving}=p.summary;
  let planning=null;
  if(p.cloud&&debts&&owed&&saving) {
    const bills=billsSummary([...(p.occurrences||[]),...(p.subscriptionData?.occurrences||[])]
      .filter(o=>o?.due_date&&dayKey(o.due_date)>=shiftDay(today,-62)),[],today,c.toBase);
    planning={bills:units(bills.dueThisMonth),overdue:bills.overdueCount,next:bills.upcoming[0]?dayKey(bills.upcoming[0].due_date):'',
      loans:units(debts.total),loanCount:debts.count,owed:units(owed.total),owedCount:owed.count,
      saved:units(saving.saved),goalCount:saving.count,percent:Math.round(saving.percent)};
  }
  const data={owner,planning,epoch:c.workspaceEpoch,code, today, converted, rateDate:converted && c.fx?.live && c.fx?.at?new Date(c.fx.at).toISOString().slice(0,10):'', rows, accounts, cash, obligations, goals, plans, loans, budgets, current,
    worth:units(position.netWorth), assets:units(position.assets), debt:units(position.liabilities),
    reserved:units(position.reservedForGoals), offline:!!p.offline||!!p.cachedBills,
    money: value=>currencyText(value,code,c.lang?.locale||'en-PH')};
  return data;
}
export function useFrame(c) {
  const p=usePlanning(c,90,readBillForecast);
  const snapshot=useMemo(()=>{
    if(!c.workspaceReady||!c.show) return {reason:'hidden'};
    if(!p.loaded) return {reason:'loading'};
    if(p.error) return {reason:'incomplete'};
    try { return {data:financialFrame(c,p)}; }
    catch { return {reason:'incomplete'}; }
  },[c,p]);
  return {...snapshot,retry:p.reload};
}

/** Committed bills including arrears, with no assumed income or discretionary spending. */
export function coverage(frame,days) {
  if(![1,7,30,90].includes(days)) throw new RangeError('horizon');
  const end=shiftDay(frame.today,days-1);
  const bills=frame.obligations.filter(o=>o.day<=end);
  const due=total(bills.map(o=>o.due));
  const remaining=safe(frame.cash-due);
  return {bills,due,remaining,end,daily:Math.floor(Math.max(remaining,0)/days)};
}
