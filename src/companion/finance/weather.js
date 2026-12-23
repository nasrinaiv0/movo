import { safe, shiftDay, total } from '../units';
import { bounded, fixedDues, targetOf } from './assumptions';

export function forecast(f,input){
  const {days,perDay=0,reserve=0,incoming=0,payday='',goal=''}=input;
  if(![7,30,90].includes(days))throw new RangeError('horizon');
  const end=shiftDay(f.today,days-1);
  bounded(perDay);bounded(incoming);bounded(reserve);
  if(incoming&&(!payday||payday<f.today||payday>end))throw new RangeError('payday');
  const target=targetOf(f,goal);
  const bills=fixedDues(f).filter(o=>o.day<=end);
  const byDay=new Map();
  for(const o of bills){
    const key=o.day<f.today?f.today:o.day;
    byDay.set(key,safe((byDay.get(key)||0)+o.due));
  }
  const timeline=[];
  let cash=safe(f.cash),low=cash,shortage=cash<0?f.today:null,received=0;
  for(let i=0;i<days;i++){
    const day=shiftDay(f.today,i);
    const due=byDay.get(day)||0;
    const pay=day===payday?incoming:0;
    received=safe(received+pay);
    cash=total([cash,pay,-due,-perDay]);
    low=Math.min(low,cash);
    if(cash<0&&!shortage)shortage=day;
    timeline.push({day,due,pay,cash});
  }
  if(received!==incoming)throw new RangeError('invalid_payday');
  const due=total(bills.map(o=>o.due));
  const variable=safe(days*perDay);
  const room=total([low,-reserve]);
  // A future paycheck can never hide an earlier shortfall. The daily cap
  // must fit every prefix of the timeline, not just the final balance.
  let daily=Number.MAX_SAFE_INTEGER;
  timeline.forEach(({cash},i)=>{
    const left=total([cash,safe(perDay*(i+1)),-reserve]);
    daily=Math.min(daily,Math.max(0,Math.floor(left/(i+1))));
  });
  const milestone=target&&target.target>0&&target.remaining===0;
  const condition=shortage?'storm':room<=0||room<=Math.floor(Math.max(0,f.cash)/5)?'rain':
    milestone?'rainbow':due?'clouds':'sun';
  return {days,end,due,bills,variable,received,remaining:cash,low,shortage,daily,condition,timeline,room};
}
