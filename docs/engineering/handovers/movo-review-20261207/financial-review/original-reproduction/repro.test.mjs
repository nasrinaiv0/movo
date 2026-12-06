import assert from 'node:assert/strict';
import test from 'node:test';
import { injectAdapter, logScheduledTransaction } from './logScheduledTransaction.mjs';
import { nextScheduledDate } from './scheduleDates.mjs';
const base = {id:'schedule-1', user_id:'fictional-owner', title:'Synthetic expense',transaction_type:'expense',amount:25.25,currency:'PHP',account_id:'account-a',scheduled_for:'2027-01-31',frequency:'monthly',status:'scheduled'};
function fixture(current = base) {
 const state = {...current}, rows = [];
 const adapter = {
  client: () => ({from(table) {
   const filters = {}; let patch;
   const query = {select:()=>query,eq:(k,v)=>{filters[k]=v;return query;},update:v=>{patch=v;return query;},
    async maybeSingle(){const matches=rows.filter(row=>Object.entries(filters).every(([k,v])=>row[k]===v));return matches.length>1?{error:new Error('Multiple rows')}:{data:matches[0]||null};},
    async single(){if(table!=='scheduled_transactions'||!Object.entries(filters).every(([k,v])=>state[k]===v))return {error:new Error('No matching schedule')};Object.assign(state,patch);return {data:{...state}};}};
   return query;
  }}),
  async createTransaction(payload,user_id) {
   // Enforce the two observed unique indexes; no wider claim about other DB checks.
   if(rows.some(r=>r.user_id===user_id&&((r.account_id===payload.account_id&&r.external_reference===payload.external_reference)||(r.schedule_id===payload.schedule_id&&r.occurred_at===payload.occurred_at)))) throw new Error('Unique violation');
   const row={...payload,user_id,id:'transaction-'+(rows.length+1)};rows.push(row);return row;
  }
 };
 injectAdapter(adapter);return {state,rows};
}
const t1 = new Date('2027-01-31T10:00:00Z'), t2 = new Date('2027-01-31T10:00:01Z');
test('REPRODUCED: two concurrent logs with distinct accounts create duplicate occurrence rows',async()=>{
 const {rows,state}=fixture();
 const result=await Promise.allSettled([logScheduledTransaction({...base},'account-a',null,t1),logScheduledTransaction({...base},'account-b',null,t2)]);
 assert.equal(result.filter(x=>x.status==='fulfilled').length,2);assert.equal(rows.length,2);assert.equal(rows[0].external_reference,rows[1].external_reference);assert.equal(state.scheduled_for,'2027-02-28');
});
test('REPRODUCED: cancelled stale schedule creates a transaction before reporting failure',async()=>{
 const {rows,state}=fixture({...base,status:'cancelled'});
 await assert.rejects(logScheduledTransaction({...base},'account-a',null,t1),/No matching schedule/);
 assert.equal(rows.length,1);assert.equal(state.status,'cancelled');
});
test('REPRODUCED: retry of old occurrence rewinds an already advanced recurring schedule',async()=>{
 const {state,rows}=fixture();
 await logScheduledTransaction({...base},'account-a',null,t1);
 const feb={...state};await logScheduledTransaction(feb,'account-a',null,t2);
 assert.equal(state.scheduled_for,'2027-03-28');
 await logScheduledTransaction({...base},'account-a',null,new Date('2027-03-29T10:00:00Z'));
 assert.equal(rows.length,2);assert.equal(state.scheduled_for,'2027-02-28');
});
test('REPRODUCED: day 31 recurrence loses original calendar anchor after February',()=>{
 assert.equal(nextScheduledDate(nextScheduledDate('2027-01-31','monthly'),'monthly'),'2027-03-28');
 assert.equal(nextScheduledDate('2027-02-28','monthly',31),'2027-03-31');
});
test('CONTROL: same-account concurrent logs reuse one transaction under observed uniqueness',async()=>{
 const {rows}=fixture();await Promise.all([logScheduledTransaction({...base},'account-a',null,t1),logScheduledTransaction({...base},'account-a',null,t2)]);assert.equal(rows.length,1);
});
