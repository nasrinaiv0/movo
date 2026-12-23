import { total, prorate, safe } from '../units';
import { bounded, fixedDues, targetOf } from './assumptions';
import { forecast } from './weather';

type Bill = {id:string; day:string; due:number; sub?:boolean; name?:string; estimate?:boolean};
type Frame = {cash:number; today:string; goals:unknown[]; plans:unknown[]; obligations:Bill[]};
type Scenario = {
  days:7|30|90; essentials?:number; buffer?:number; incoming?:number; payday?:string;
  emergency?:string; extra?:number; priorities?:string[]; pause?:string[];
};
export function recovery(f: Frame, input: Scenario) {
  const {days,essentials=0,buffer=0,incoming=0,payday='',emergency='',extra=0,priorities=[],pause=[]}=input;
  const settings={days,perDay:essentials,reserve:buffer,incoming,payday};
  const baseline=forecast(f,settings);
  const bills: Bill[] = fixedDues(f).filter((o:Bill)=>o.day<=baseline.end);
  const optional=bills.filter(o=>o.sub && o.day>f.today && !priorities.includes(o.id));
  if (pause.some(id=>!optional.some(o=>o.id===id)) || priorities.some(id=>!bills.some(o=>o.id===id)))
    throw Error('stale_bill');
  const due=bills.filter(o=>!pause.includes(o.id));
  const avoided=total(optional.filter(o=>pause.includes(o.id)).map(o=>o.due));
  const scenario=forecast({...f,cash:safe(f.cash-bounded(extra)),obligations:due},settings);
  const goal=targetOf(f,emergency);
  const gap=Math.max(0,-scenario.room);
  const available=goal ? bounded(goal.saved) : 0;
  const needed=Math.min(gap,available);
  const risk=new Set(scenario.timeline.filter(point=>point.cash<buffer).map(point=>point.day));
  const review=bills.map(o=>({...o,priority:priorities.includes(o.id),paused:pause.includes(o.id),
    optional:optional.includes(o),atRisk:!pause.includes(o.id) && risk.has(o.day<f.today ? f.today : o.day)}))
    .sort((a,b)=>Number(b.priority)-Number(a.priority)||a.day.localeCompare(b.day));
  return {review,scenario,baseline,avoided,gap,available,needed,afterFund:safe(gap-needed),
    flexible:Math.max(0,scenario.daily-essentials),firstRisk:f.cash-extra<buffer?f.today:Array.from(risk)[0]||null};
}

// A separate monthly illustration. The caller supplies all terms and there are
// no fees or payments recorded in MOVO. Interest is rounded once each month.
export function payoff(principal:number,annualBps:number,monthly:number) {
  let left=bounded(principal,1), interest=0;
  bounded(annualBps,0,100000);bounded(monthly,1);
  for(let month=1;month<=600;month++){
    const charge=prorate(left,annualBps,120000);
    if(charge>=monthly)return {state:'insufficient'} as const;
    left=safe(left-Math.min(left,monthly-charge));
    interest=safe(interest+charge);
    if(!left)return {state:'paid',months:month,interest,paid:safe(principal+interest)} as const;
  }
  return {state:'long'} as const;
}
