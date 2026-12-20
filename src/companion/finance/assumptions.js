import { civilDay, minor, prorate, safe, shiftDay, total } from '../units';
import { flow } from './frame';

export function bounded(n,min=0,max=Number.MAX_SAFE_INTEGER) {
  if (safe(n)<min || n>max)throw new RangeError('out_of_range');
  return n;
}
export const natural=(text,min,max)=>{
  if(!/^\d{1,8}$/.test(String(text).trim()))throw new RangeError('invalid_count');
  return bounded(Number(text),min,max);
};
export function localNumber(value,locale='en-PH'){
  if(typeof value!=='string'&&typeof value!=='number')throw new RangeError('invalid_number');
  const fmt=new Intl.NumberFormat(locale,{useGrouping:false});
  const point=fmt.formatToParts(1.1).find(p=>p.type==='decimal')?.value;
  let s=String(value).trim();
  if(point&&point!=='.')s=s.replace(point,'.');
  for(let i=0;i<10;i++){
    const digit=fmt.format(i);
    if(digit!==String(i))s=s.split(digit).join(String(i));
  }
  if(!/^-?\d+(?:\.\d+)?$/.test(s))throw new RangeError('invalid_number');
  return s;
}
export const amountInput=(value,code,locale,minimum=0)=>bounded(minor(localNumber(value,locale),code),minimum);
export function basisPoints(value,locale,minimum=0,maximum=10000){
  const raw=localNumber(value,locale);
  const m=/^(-?)(\d{1,3})(?:\.(\d{1,2}))?$/.exec(raw);
  if(!m)throw new RangeError('invalid_rate');
  return bounded(Number(m[1]+m[2]+(m[3]||'').padEnd(2,'0')),minimum,maximum);
}
export function ceiling(value,numerator,denominator){
  const d=BigInt(bounded(denominator,1));
  return safe(Number((BigInt(bounded(value))*BigInt(bounded(numerator))+d-BigInt(1))/d));
}
export const rate=(n,base)=>base>0?prorate(n,10000,base):null;
export const mean=values=>values.length?prorate(total(values),1,values.length):null;
export function median(values){
  const a=values.map(safe).sort((x,y)=>x-y);
  if(!a.length)return null;
  const i=Math.floor(a.length/2);
  return a.length%2===1?a[i]:mean([a[i-1],a[i]]);
}

// Civil anniversaries keep the original day anchor even after February.
// Never let Date.setMonth roll Jan 31 over into March.
export function monthDate(day,offset) {
  civilDay(day);
  const [y,m,d]=day.split('-').map(Number);
  const index=y*12+m-1+bounded(offset,-1200,1200);
  const first=delta=>String(Math.floor((index+delta)/12)).padStart(4,'0')+'-'+String(((index+delta)%12)+1).padStart(2,'0')+'-01';
  const last=Number(shiftDay(first(1),-1).slice(-2));
  return shiftDay(first(0),Math.min(last,d)-1);
}
export function monthsBetween(start,finish){
  civilDay(start);civilDay(finish);
  return (Number(finish.slice(0,4))-Number(start.slice(0,4)))*12+Number(finish.slice(5,7))-Number(start.slice(5,7));
}

export function history(frame,n=6,offset=0) {
  const first=frame.today.slice(0,7)+'-01';
  const count=bounded(n,1,24);
  bounded(offset,0,120);
  return Array.from({length:count},(_,i)=>{
    const start=monthDate(first,i-count-offset);
    const end=shiftDay(monthDate(start,1),-1);
    return {start,end,...flow(frame.rows,start,end)};
  });
}

export const targetList=f=>['goals','plans'].flatMap(area=>f[area].map(g=>({...g,key:area+'/'+g.id})));
export function targetOf(f,id){
  if(!id)return null;
  const matches=targetList(f).filter(g=>g.key===id);
  if(matches.length!==1)throw new RangeError('missing_goal');
  const g=matches[0];
  return {...g,remaining:Math.max(0,bounded(g.target)-bounded(g.saved))};
}

export function suggested(frame) {
  // Only suggest figures for populated, closed months. Empty history stays empty.
  const populated=history(frame,3).filter(m=>m.current.length);
  return {count:populated.length,income:mean(populated.map(m=>m.income)),spending:mean(populated.map(m=>m.spending))};
}

export function fixedDues(f) {
  const unique=new Map();
  for(const o of f.obligations){
    civilDay(o.day);bounded(o.due,1);
    if(!o.id)throw new RangeError('missing_due');
    const same=unique.get(o.id);
    if(same&&(o.day!==same.day||o.due!==same.due))throw new RangeError('conflicting_due');
    unique.set(o.id,o);
  }
  return Array.from(unique.values()).sort((a,b)=>a.day.localeCompare(b.day));
}
