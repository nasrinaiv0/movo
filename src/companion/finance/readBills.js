import { supabase } from '../../lib/supabaseClient';
import { cachedList } from '../../lib/offlineReadCache';
import { billingDate } from '../../lib/subscriptions';
import { civilDay, shiftDay } from '../units';

const recurring = new Map([['weekly','weekly'],['monthly','monthly'],['quarterly','quarterly'],
  ['semiannual','monthly'],['annual','yearly']]);
const statuses=['paid','cancelled','partially_paid','scheduled'];
const present=key=>typeof key==='string'&&key.length>0;
const dates=(first,frequency,index)=>billingDate(first,recurring.get(frequency),frequency==='semiannual'?index*6:index);
const fields={
  financial_bills:'id,user_id,name,amount,amount_type,currency,frequency,first_due_date,status',
  bill_occurrences:'id,user_id,bill_id,due_date,expected_amount,is_estimate,actual_amount,late_fee,paid_amount,currency,status',
};

// This path deliberately has no RPC, insert or update. Read every stored
// exception, including old arrears and settled one-time bills. Never silently
// accept a capped, unstable or differently scoped response.
async function readPages(client,owner,name) {
  const rows=[];
  const seen=new Set();
  let expected;
  do {
    const {data,error,count}=await client.from(name).select(fields[name],{count:'exact'})
      .eq('user_id',owner).order('id').range(rows.length,rows.length+499);
    if(error)throw error;
    if(!Array.isArray(data)||!Number.isSafeInteger(count)||count<0||count>20000||
      (expected!==undefined&&count!==expected)||rows.length+data.length>count||
      (!data.length&&count>rows.length))throw new Error('partial_bill_data');
    expected=count;
    for(const row of data){
      if(!present(row?.id)||row.user_id!==owner||seen.has(row.id))throw new Error('invalid_bill_data');
      seen.add(row.id);
      rows.push(row);
    }
  }while(rows.length<expected);
  return rows;
}

export async function billSources(client,owner) {
  if(!present(owner))throw new Error('missing_owner');
  const [bills,occurrences]=await Promise.all(Object.keys(fields).map(name=>readPages(client,owner,name)));
  return {owner,bills,occurrences};
}

// Match the recurrence anchors and 31-day backfill rule of
// 20261101120000_bills_payments.sql. Materialize only in memory. Rows already
// stored by the bill editor are authoritative, including cancellation and fees.
export function billSchedule(source,owner,today,until) {
  if(!present(owner)||source?.owner!==owner||!Array.isArray(source.bills)||!Array.isArray(source.occurrences))
    throw new Error('invalid_bill_scope');
  const horizon=civilDay(until)-civilDay(today);
  if(horizon<0||horizon>400)throw new RangeError('invalid_horizon');
  const earliest=shiftDay(today,-31);
  const definitions=new Map(),seen=new Set(),due=[];
  for(const bill of source.bills){
    if(!present(bill?.id)||bill.user_id!==owner||definitions.has(bill.id)||
      !['active','paused','cancelled'].includes(bill.status))throw new Error('invalid_bill');
    civilDay(bill.first_due_date);
    definitions.set(bill.id,bill);
  }
  for(const row of source.occurrences){
    const bill=definitions.get(row?.bill_id);
    if(!bill||row.user_id!==owner||!statuses.includes(row.status))throw new Error('invalid_occurrence');
    civilDay(row.due_date);
    const key=row.bill_id+'/'+row.due_date;
    if(seen.has(key))throw new Error('duplicate_occurrence');
    seen.add(key);
    if(row.due_date<=until&&!['paid','cancelled'].includes(row.status)){
      due.push({...row,bill_name:bill.name});
    }
  }
  for(const b of definitions.values()){
    if(b.status!=='active'||b.first_due_date>until)continue;
    const once=b.frequency==='one_time';
    if(!once&&!recurring.has(b.frequency))throw new Error('invalid_frequency');
    // Locate the first relevant occurrence without a loop over historical years.
    let left=0,right=5000;
    if(!once&&b.first_due_date<earliest){
      while(left<right){
        const n=Math.floor((left+right)/2);
        if(dates(b.first_due_date,b.frequency,n)<earliest)left=n+1;
        else right=n;
      }
    }
    for(let n=left;n<5000;n++){
      const day=once?b.first_due_date:dates(b.first_due_date,b.frequency,n);
      if(day>until)break;
      const key=b.id+'/'+day;
      if(!seen.has(key))due.push({id:'projection-'+key,user_id:owner,bill_id:b.id,due_date:day,bill_name:b.name,
        expected_amount:b.amount,is_estimate:b.amount_type==='variable',currency:b.currency,status:'scheduled'});
      if(once)break;
    }
  }
  return due.sort((a,b)=>a.due_date.localeCompare(b.due_date));
}

export async function readBillForecast(owner,today,until){
  let online=false;
  const data=await cachedList('projectionBills',async()=>{
    const raw=await billSources(supabase,owner);
    online=true;
    return raw;
  });
  return {rows:billSchedule(data,owner,today,until),offline:!online};
}

// The existing Bills view shows one missed subscription. Include that exact
// arrear once, plus each future renewal anchored to the original due day.
export function renewalsForProjection(subscriptions,today,until,existing){
  const rows=existing.slice();
  const keys=new Set(rows.map(r=>r.id));
  for(const sub of subscriptions||[]){
    if(!sub||['paused','cancelled'].includes(sub.status)||sub.start>=today)continue;
    civilDay(sub.start);
    if(!sub.id||!['weekly','monthly','quarterly','yearly'].includes(sub.cycle))throw new Error('invalid_subscription');
    const first=existing.find(o=>o.subscription_id===sub.id&&o.due_date===sub.start);
    if(!first)throw new Error('missing_subscription');
    let left=0,right=1;
    while(right<8192&&billingDate(sub.start,sub.cycle,right)<today)right*=2;
    while(left<right){
      const mid=Math.floor((left+right)/2);
      if(billingDate(sub.start,sub.cycle,mid)<today)left=mid+1;
      else right=mid;
    }
    for(let i=left;i<left+65;i++){
      const day=billingDate(sub.start,sub.cycle,i);
      if(day>until)break;
      if(day<today)throw new Error('invalid_subscription');
      const id=first.bill_id+'-'+day;
      if(!keys.has(id))rows.push({...first,id,due_date:day,is_estimate:true});
      keys.add(id);
    }
  }
  return rows;
}
