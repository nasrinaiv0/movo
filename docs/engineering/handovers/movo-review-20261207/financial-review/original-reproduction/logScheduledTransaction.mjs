// Exact function body extracted from src/lib/scheduledTransactions.js at main ab1e3ba5.
// Dependencies substituted by a synthetic in-memory test adapter, not a production DB.
import { nextScheduledDate } from './scheduleDates.mjs';
let client, createTransaction;
const unwrap = ({ data, error }) => { if (error) throw error; return data; };
export function injectAdapter(deps) { ({ client, createTransaction } = deps); }
export async function logScheduledTransaction(item, accountId = item.account_id, transferTo = item.transfer_to_account_id, now = new Date()) {
  if (!item?.id) throw new Error('Scheduled transaction not found.');
  const occurrence = item.scheduled_for;
  // One log per occurrence, found by its reference (unique per account), never by its time: the time is the moment
  // it was logged on this device (owner, 2026-11-11), not a fixed noon UTC on the due date.
  const reference = `movo-schedule:${item.id}:${occurrence}`;
  const findLogged = async () => unwrap(await client().from('transactions').select('id').eq('schedule_id',item.id).eq('external_reference',reference).maybeSingle());
  let transaction = await findLogged();
  if (!transaction) {
    try {
      transaction = await createTransaction({
        transaction_type:item.transaction_type,amount:item.amount,currency:item.currency,merchant:item.title,
        category:item.category||'Other',account_id:accountId,transfer_to_account_id:item.transaction_type==='transfer'?transferTo:null,
        occurred_at:now.toISOString(),source:'manual',external_reference:reference,schedule_id:item.id,
        note:item.notes||null,
      }, item.user_id);
    } catch (error) {
      // A concurrent tap may have won the unique reference index. Reuse that log.
      const existing = await findLogged();
      if (!existing) throw error;
      transaction = existing;
    }
  }
  const nextDate = nextScheduledDate(occurrence,item.frequency);
  const recurring=item.frequency!=='once' && (!item.ends_on || nextDate<=item.ends_on);
  const updated=await client().from('scheduled_transactions').update({
    scheduled_for:recurring?nextDate:occurrence,
    status:recurring?'scheduled':'completed',last_logged_at:new Date().toISOString(),last_transaction_id:transaction.id,snoozed_until:null,updated_at:new Date().toISOString(),
  }).eq('id',item.id).eq('status','scheduled').select().single();
  if(updated.error) throw updated.error;
  return transaction;
}
