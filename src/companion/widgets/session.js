import { dayKey } from '../../lib/format';
import { newRecordId } from '../../lib/recordId';
import { t as tr } from '../../lib/i18n';
import { allowances } from '../access';
import { minor, prorate, safe, total } from '../units';
import { signs } from './catalog';
import { currentFrame } from './packet';

export const sessionLabels=()=>({
  shopping:tr('Shopping'),grocery:tr('Groceries'),travel:tr('Travel'),challenge:tr('Daily challenge'),
  event:tr('Event'),savings:tr('Savings challenge'),
});
export const minutes=[15,30,60,120,240];
const key=x=>typeof x==='string'&&x.length>0&&x.length<=128&&!/[\p{C}<>]/u.test(x);
const uuid=/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
const sameDay=(time,day)=>Number.isSafeInteger(time)&&time>0&&time<8640000000000000&&dayKey(new Date(time))===day;
function cutoff(time){
  const clock=new Date(time);
  clock.setHours(24,0,0,0);
  return Math.min(time+14400000,clock.getTime());
}

export function validSession(s,now=Date.now()){
  return !!(s&&typeof s.id==='string'&&uuid.test(s.id)&&typeof s.kind==='string'&&
    Object.prototype.hasOwnProperty.call(sessionLabels(),s.kind)&&typeof s.live==='boolean'&&
    typeof s.hidden==='boolean'&&typeof s.code==='string'&&/^[A-Z]{3}$/.test(s.code)&&
    Number.isSafeInteger(s.limit)&&s.limit>0&&sameDay(s.issued,s.day)&&s.issued<=now&&
    Number.isSafeInteger(s.expires)&&now<s.expires&&s.expires<=cutoff(s.issued)&&sameDay(now,s.day)&&
    (s.kind==='savings'?key(s.goal)&&Number.isSafeInteger(s.baseline)&&s.baseline>=0:
      Array.isArray(s.seen)&&s.seen.length<=1024&&s.seen.every(key)&&new Set(s.seen).size===s.seen.length));
}

function expenses(f){
  const items=f.rows.filter(t=>t.type==='expense'&&t.day===f.today);
  if(items.some(t=>!key(t.id)||!Number.isSafeInteger(t.amount)||t.amount<0)||
    new Set(items.map(t=>t.id)).size!==items.length)throw new RangeError('incomplete_session');
  return items;
}

function goalSaved(f,id){
  const matches=f.goals.filter(g=>g.id===id);
  if(matches.length!==1||!Number.isSafeInteger(matches[0].saved)||matches[0].saved<0)throw new RangeError('missing_goal');
  return matches[0].saved;
}

// Observe posted entries only. The encrypted baseline stays on this device.
export function beginSession(c,f,input,now=Date.now()){
  if(!currentFrame(c,f)||!minutes.includes(input.minutes)||!sameDay(now,f.today))throw new RangeError('inactive');
  const kind=input.kind;
  const limit=minor(input.amount,f.code);
  const start=kind==='savings'?{goal:input.goal,baseline:goalSaved(f,input.goal)}:{seen:expenses(f).map(t=>t.id)};
  const session={id:newRecordId(),kind,limit,code:f.code,day:f.today,issued:now,
    expires:Math.min(cutoff(now),now+input.minutes*60000),live:input.live===true,
    hidden:input.live!==true||input.hidden!==false||!!f.offline,...start};
  if(!validSession(session,now))throw new RangeError('invalid_session');
  return session;
}

export function sessionTotals(c,f,s,now=Date.now()){
  if(!currentFrame(c,f)||!validSession(s,now)||s.code!==f.code||s.day!==f.today)return null;
  try {
    let spent;
    if(s.kind==='savings')spent=safe(goalSaved(f,s.goal)-s.baseline);
    else {
      const old=new Set(s.seen);
      spent=total(expenses(f).filter(t=>!old.has(t.id)).map(t=>t.amount));
    }
    const remaining=safe(s.limit-spent);
    const progress=spent>=s.limit?100:spent<=0?0:Math.min(99,prorate(spent,100,s.limit));
    return {spent,remaining,progress};
  } catch {return null;}
}

// A random session UUID is the only identifier crossing this boundary.
export function sessionPacket(c,f,s,sign,protect=true,now=Date.now()){
  if(s?.live!==true)return null;
  const totals=sessionTotals(c,f,s,now);
  if(!totals)return null;
  const {id,kind,issued,expires}=s;
  const hidden=s.hidden||protect!==false||!!f.offline;
  const eligible=signs.slice(0,allowances(c.entitlement,now).signs);
  const row={version:1,id,kind,issued,expires,title:sessionLabels()[kind],sign:eligible.includes(sign)?sign:'aries',hidden};
  if(!hidden){
    row.progress=totals.progress;
    row.spent=f.money(totals.spent);
    row.remaining=f.money(kind==='savings'?Math.max(0,totals.remaining):totals.remaining);
  }
  return row;
}
