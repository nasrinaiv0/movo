import { t as tr } from '../../lib/i18n';
import { safe } from '../units';
import { dateText, lengthText, pct } from './ui';

// Structured text only. App-owned headings are separate from arbitrary payee
// labels. These rows feed the screen, native print jobs and web PDF export.
export function reportData(c,f,r){
  const cash=f.money,locale=c.lang?.locale;
  const date=day=>dateText(day,locale,true);
  const span=(from,to)=>date(from)+' – '+date(to);
  const prior=r.prior.current.length>0;
  const amount=(cur,prev)=>[cash(cur),prior?cash(prev):'—'].join(' / ');
  const list=items=>items.map(t=>[t.name||tr('Uncategorized'),cash(t.amount)]);
  const {before,after,difference}=r.worth;
  const balance=row=>row?[tr('Net worth')+' · '+date(row.day),cash(row.worth)]:null;
  const summary=[
    [tr('Income'),cash(r.income)],[tr('Expenses'),cash(r.spending)],
    [tr('Net cash flow'),cash(r.net)],[tr('Savings rate'),pct(r.savingsRate,locale)],
    [tr('Weekend spending'),cash(r.weekend)],
  ];
  const comparisons=[
    [tr('Income'),amount(r.income,r.prior.income)],
    [tr('Expenses'),amount(r.spending,r.prior.spending)],
    [tr('Savings rate'),pct(r.savingsRate,locale)+' / '+(prior?pct(r.priorRate,locale):'—')],
    [tr('Subscription payments'),amount(r.subscriptions,r.priorSubscriptions)],
    prior&&[tr('Change in subscription payments'),cash(safe(r.subscriptions-r.priorSubscriptions))],
    balance(after),balance(before),difference!=null&&[tr('Net worth change'),cash(difference)],
  ].filter(Boolean);
  const over=r.budgets.filter(b=>b.left<0).sort((a,b)=>a.left-b.left);
  const grouped=[
    {title:tr('Summary'),rows:summary},
    {title:tr('Comparison'),note:tr('This period / previous period')+' · '+span(r.previous,r.through),rows:comparisons},
    {title:tr('Categories'),rows:list(r.categories)},
    {title:tr('Merchants'),rows:list(r.merchants)},
    {title:tr('Current limits'),note:tr('Spent / limit'),rows:r.budgets.map(b=>[b.name||tr('Uncategorized'),
      cash(b.spent)+' / '+cash(b.limit)])},
    {title:tr('Unusual expenses'),note:tr('At least three times the category median from four or more earlier expenses in six months.'),
      rows:r.unusual.map(t=>[date(t.day)+' · '+t.name,cash(t.amount)+' / '+cash(t.usual)])},
    {title:tr('Possible recurring costs'),note:tr('Estimated interval and median amount. Only linked payments count as subscriptions.'),
      rows:r.recurring.map(t=>[t.name,lengthText(t.days,'day',locale)+' · '+cash(t.amount)])},
    {title:tr('Monthly trend'),note:tr('Income / expenses'),rows:r.trend.map(m=>[span(m.from,m.to),
      m.count?cash(m.income)+' / '+cash(m.spending):'—'])},
  ];
  const idea=over.length?[tr('Review spending above your current limit'),over[0].name,cash(-over[0].left)]:
    r.net<0?[tr('Review monthly costs'),cash(-r.net)]:r.categories.length?
      [tr('Explore your largest category'),r.categories[0].name,cash(r.categories[0].amount)]:
      [tr('Review your savings goals')];
  const tip=idea.filter(Boolean).join(' · ');
  const period=span(r.start,r.end);
  const title=tr('Monthly review');
  const info=[f.code,period,f.offline&&tr('Offline'),f.converted&&(tr('Exchange rates')+' · '+
    (f.rateDate?date(f.rateDate):tr('Estimated')))].filter(Boolean).join(' · ');
  const speech=[title,period,...summary.map(row=>row.join(' '))].join('. ');
  return {title,info,speech,period,grouped,tip};
}

export function printRows(report){
  const rows=[['title',report.title],['note',report.info]];
  for(const block of report.grouped) {
    rows.push(['heading',block.title]);
    if(block.note)rows.push(['note',block.note]);
    if(!block.rows.length)rows.push(['note',tr('No data yet')]);
    for(const [name,value] of block.rows)rows.push(['row',name,value]);
  }
  rows.push(['heading',tr('Next steps')],['note',report.tip]);
  // Limit pathological input before handing it to a native formatter.
  if(rows.length>3000||rows.reduce((n,row)=>n+row.join('').length,0)>240000||rows.some(row=>row.some(s=>typeof s!=='string'||s.length>800)))
    throw Error('report_size');
  return rows.map(row=>row.map(s=>s.replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g,' ')));
}
