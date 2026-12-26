import { civilDay, safe } from '../units';
import { bounded, history, mean, median, rate } from './assumptions';
import { simulate } from './timeMachine';

// A local coincidence detector, not an authorization or a scheduled payment.
// Require repeated names and an actual rhythm. Group amounts by merchant and
// direction and count distinct dates to avoid same-day split transactions.
export function patterns(rows) {
  const groups=new Map();
  for(const row of rows){
    if(!row.merchant||row.amount<=0||!['expense','income'].includes(row.type))continue;
    const name=row.merchant.normalize('NFKC').trim().replace(/\s+/g,' ');
    if(!name)continue;
    const key=row.type+'|'+name.toLowerCase();
    if(!groups.has(key))groups.set(key,{name,type:row.type,dates:new Map()});
    const book=groups.get(key).dates;
    book.set(row.day,safe((book.get(row.day)||0)+row.amount));
  }
  const result=[];
  for(const {name,type,dates} of groups.values()){
    const days=Array.from(dates.keys()).sort().map(civilDay);
    if(days.length<3)continue;
    const gaps=days.slice(1).map((day,i)=>day-days[i]);
    const typical=median(gaps);
    const cadence=[[7,1],[14,2],[30,4],[91,7]].find(([n,tolerance])=>
      Math.abs(typical-n)<=tolerance&&gaps.filter(d=>Math.abs(d-n)<=tolerance).length/gaps.length>=.8);
    if(!cadence)continue;
    result.push({name,type,count:days.length,days:typical,amount:median(Array.from(dates.values()))});
  }
  return result.sort((a,b)=>b.count-a.count||b.amount-a.amount);
}

export function twinProfile(f,prefs){
  if(prefs?.enabled!==true||prefs.code!==f.code)return null;
  const series=history(f,6);
  const sample=series.filter(t=>t.current.length>0);
  if(sample.length<3)return {count:sample.length,limited:true};
  const income=median(sample.map(t=>t.income));
  const spending=median(sample.map(t=>t.spending));
  const net=median(sample.map(t=>t.net));
  const deviation=mean(sample.map(t=>Math.abs(safe(t.net-net))));
  const last=sample.slice(-2);
  const before=sample.slice(0,-2);
  const recent=mean(last.map(t=>t.spending));
  const earlier=mean(before.map(t=>t.spending));
  const recurring=patterns(sample.flatMap(t=>t.current));
  const chosenIncome=prefs.income==null?income:bounded(prefs.income);
  const chosenExpenses=prefs.expenses==null?spending:bounded(prefs.expenses);
  const allocation=prefs.saving==null?0:bounded(prefs.saving);
  const variation=rate(deviation,Math.max(income,spending));
  const inputs={kind:'custom',income:chosenIncome,expenses:chosenExpenses,nextIncome:chosenIncome,
    nextExpenses:chosenExpenses,months:12,after:0,once:0,saving:allocation,inflation:0,spread:0};
  const path=simulate(f,inputs).expected;
  const count=sample.length;
  const confidence=count<5||variation==null||variation>3000?'low':
    count===6&&variation<=1000?'higher':'medium';
  return {count,series,income,spending,net,rate:rate(mean(sample.map(t=>t.net)),mean(sample.map(t=>t.income))),
    deviation,confidence,change:safe(recent-earlier),recurring,positive:sample.filter(t=>t.net>0).length,
    inputs,path,runway:f.cash<0?0:path.firstShortfall===null?null:path.firstShortfall-1};
}
