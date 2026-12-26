import { safe, shiftDay, total, prorate } from '../units';
import { bounded, fixedDues, monthDate, targetOf } from './assumptions';

export const scenarios=['stop','raise','car','move','home','business','save','retire','custom'];

function datedPeriods(f,count){
  const bills=fixedDues(f);
  const late=bills.filter(b=>b.day<f.today);
  let pos=late.length;
  return Array.from({length:count},(_,index)=>{
    const start=monthDate(f.today,index);
    const end=shiftDay(monthDate(f.today,index+1),-1);
    let due=0;
    while(pos<bills.length&&bills[pos].day<=end){
      due=safe(due+bills[pos].due);
      pos++;
    }
    return {start,end,due,arrears:index===0?total(late.map(b=>b.due)):0};
  });
}

function years(months){
  const rows=[];
  for(let i=0;i<months.length;i+=12){
    const part=months.slice(i,i+12);
    const end=part[part.length-1];
    const sum=field=>total(part.map(t=>t[field]));
    rows.push({...end,start:part[0].start,income:sum('income'),expenses:sum('expenses'),allocated:sum('allocated'),
      once:sum('once'),planned:sum('planned'),due:sum('due'),arrears:sum('arrears'),net:sum('net')});
  }
  return rows;
}

// One purposefully limited forecast of spendable cash. Moving money into a goal
// reduces spendable cash but is never treated as an expense or a change in worth.
function path(f,input,dates,target,variant){
  const base=variant==='current';
  const spread=variant==='lower'?-input.spread:variant==='upper'?input.spread:0;
  let cash=safe(f.cash),funded=0,firstShortfall=null,reached=target?.remaining===0?0:null;
  let planned=input.expenses,changed=input.nextExpenses;
  const months=dates.map(({start,end,due,arrears},index)=>{
    const adjusted=!base&&index>=input.after;
    if(index&&index%12===0){
      planned=prorate(planned,10000+input.inflation,10000);
      changed=prorate(changed,10000+input.inflation,10000);
    }
    const income=prorate(adjusted?input.nextIncome:input.income,10000+spread,10000);
    const estimate=prorate(adjusted?changed:planned,10000-spread,10000);
    // The monthly envelope INCLUDES regular bills. Use scheduled obligations
    // as a floor. Past-due items are added once and cannot silently disappear.
    const expenses=safe(Math.max(estimate,due)+arrears);
    const once=adjusted&&index===input.after?input.once:0;
    const before=total([cash,income,-expenses,-once]);
    const allocated=adjusted?Math.min(input.saving,Math.max(0,before)):0;
    const net=total([income,-expenses,-once,-allocated]);
    cash=safe(before-allocated);
    funded=safe(funded+allocated);
    if(cash<0&&firstShortfall===null)firstShortfall=index+1;
    if(target&&reached===null&&funded>=target.remaining)reached=index+1;
    return {start,end,number:index+1,income,expenses,planned:estimate,due,arrears,once,allocated,net,cash,funded};
  });
  return {variant,months,years:years(months),cash,funded,firstShortfall,reached,
    goalLeft:target?Math.max(0,target.remaining-funded):null};
}

export function simulate(f,input){
  if(!scenarios.includes(input.kind))throw new RangeError('scenario');
  bounded(input.months,1,360);
  bounded(input.after,0,input.months-1);
  bounded(input.spread,0,5000);
  bounded(input.inflation,-1000,5000);
  for(const key of ['income','expenses','nextIncome','nextExpenses','once','saving'])bounded(input[key]);
  const target=targetOf(f,input.goal);
  const periods=datedPeriods(f,input.months);
  const [current,lower,expected,upper]=['current','lower','expected','upper'].map(v=>path(f,input,periods,target,v));
  return {current,lower,expected,upper,target,change:safe(expected.cash-current.cash)};
}
