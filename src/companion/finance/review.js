import { civilDay, safe, shiftDay, total } from '../units';
import { categoryMatches } from '../../lib/spendingLimits';
import { flow, groupSpending } from './frame';
import { bounded, median, monthDate, rate } from './assumptions';
import { patterns } from './twin';

const monthStart=day=>day.slice(0,7)+'-01';
const payments=rows=>total(rows.filter(t=>t.type==='expense'&&t.subscription===true).map(t=>t.amount));
const category=row=>row.categoryId||row.category;
const isWeekend=t=>{
  const weekday=((civilDay(t.day)+4)%7+7)%7;
  return weekday===0||weekday===6;
};
const key=name=>name?.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();

export function monthLimits(f,rows){
  return f.budgets.filter(b=>b.limit>0).map(b=>{
    const spent=total(rows.filter(t=>t.type==='expense'&&categoryMatches(b.category,category(t))).map(t=>t.amount));
    return {...b,spent,left:safe(b.limit-spent)};
  });
}
function outliers(history,expenses) {
  const groups=new Map(),typical=new Map();
  for(const t of history){
    if(t.type!=='expense'||!category(t)||t.amount<=0)continue;
    const id=category(t);
    if(!groups.has(id))groups.set(id,[]);
    groups.get(id).push(t.amount);
  }
  for(const [id,values] of groups)if(values.length>=4)typical.set(id,median(values));
  return expenses.flatMap(t=>{
    const usual=typical.get(category(t));
    return usual>0&&Math.floor(t.amount/3)>=usual?[{day:t.day,name:t.merchant||t.category,amount:t.amount,usual}]:[];
  }).sort((a,b)=>b.amount-a.amount);
}

// Store only an explicit dated check-in. Cash flow cannot reconstruct historic
// balances, loan write-downs, FX movements or a start-of-month net worth.
export function snapshot(f,records=[]){
  civilDay(f.today);
  if(f.offline)throw Error('offline');
  const row={day:f.today,code:f.code,worth:safe(f.worth)};
  const keep=records.filter(r=>r.code!==f.code||r.day!==f.today);
  return [...keep,row].sort((a,b)=>b.day.localeCompare(a.day)).slice(0,120);
}
function worthChange(f,start,end,previous,through,records){
  const last=(from,to)=>records.filter(r=>r.code===f.code&&r.day>=from&&r.day<=to)
    .map(r=>{civilDay(r.day);return {day:r.day,worth:safe(r.worth)};}).sort((a,b)=>b.day.localeCompare(a.day))[0];
  const before=last(previous,through);
  const after=end===f.today?{day:f.today,worth:safe(f.worth)}:last(start,end);
  return {before,after,difference:before&&after?safe(after.worth-before.worth):null};
}

export function monthly(f,offset=0,records=[]){
  const start=monthDate(monthStart(f.today),-bounded(offset,0,12));
  const end=offset===0?f.today:shiftDay(monthDate(start,1),-1);
  const previous=monthDate(start,-1);
  const through=offset===0&&shiftDay(end,1)!==monthDate(start,1)?monthDate(end,-1):shiftDay(start,-1);
  const result=flow(f.rows,start,end);
  const prior=flow(f.rows,previous,through);
  const older=f.rows.filter(t=>t.day>=monthDate(start,-6)&&t.day<start);
  const expenses=result.current.filter(t=>t.type==='expense');
  const active=new Set(expenses.map(t=>key(t.merchant)).filter(Boolean));
  const recurring=patterns([...older,...expenses].filter(t=>t.type==='expense')).filter(p=>active.has(key(p.name)));
  const trend=Array.from({length:6},(_,i)=>{
    const from=monthDate(start,i-5);
    const to=i===5?end:shiftDay(monthDate(from,1),-1);
    const month=flow(f.rows,from,to);
    return {from,to,income:month.income,spending:month.spending,count:month.current.length};
  });
  return {start,end,previous,through,...result,prior,trend,recurring,
    savingsRate:rate(result.net,result.income),priorRate:rate(prior.net,prior.income),
    weekend:total(expenses.filter(isWeekend).map(t=>t.amount)),
    subscriptions:payments(result.current),priorSubscriptions:payments(prior.current),
    unusual:outliers(older,expenses),budgets:monthLimits(f,expenses),
    categories:groupSpending(expenses,'category'),merchants:groupSpending(expenses,'merchant'),
    worth:worthChange(f,start,end,previous,through,records)};
}
