import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Sheet } from './ui';
import AccountPicker from './AccountPicker';
import { postWithReceipt, ProofPicker, ProofRetry, useProofAccess } from './ReceivableSave';
import Icon from './Icon';
import { t as tr } from '../lib/i18n';
import { listScheduledTransactions, logScheduledTransaction } from '../lib/scheduledTransactions';
import { listBills, listOccurrences, recordBillPayment } from '../lib/billsRepository';
import { amountRemaining, occurrenceState, paymentKey, validateBillSplits } from '../lib/bills';
import { snoozeSchedule, getReminderPreferences, listReminderEvents, recordReminderEvent, snoozeObligation, reminderActionKey, isReminderActioned, reminderOccurrenceAllowsDisplay } from '../lib/paymentReminderCenter';
import { applyCardPayments } from '../lib/creditCard';
import { syncPaymentNotifications, inQuietHours, canSchedulePaymentNotifications } from '../lib/paymentNotifications';
import { recordPaymentAttempt } from '../lib/paymentAttempts';
import { amountLeft, dueStatus, exceedsBalance } from '../lib/dueReminder';
import { listLoans, listReceivables, recordLoanEvent, recordReceivableEvent } from '../lib/obligationsRepository';
import { getFormatLocale } from '../lib/format';

const today = () => new Date().toLocaleDateString('en-CA');
const shift = (date, days) => { const value=new Date(`${date}T12:00:00Z`); value.setUTCDate(value.getUTCDate()+days); return value.toISOString().slice(0,10); };
const money2 = value => Number(value || 0).toLocaleString(getFormatLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nonce = () => window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function ScheduledDuePrompt({ session, receiptContext, accountsView = [], subscriptions = [], cardStyles = {}, cardPayments = {}, onSubscriptionLog, onCreditCardLog, onLogged, onOpenChange, showBalance = true }) {
  const [entry,setEntry]=useState(null);
  const [attachment,setAttachment]=useState({});
  const [retry,setRetry]=useState(null);
  const access=useProofAccess(receiptContext||{},!receiptContext?.cloudMode);
  const [account,setAccount]=useState('');
  const [destination,setDestination]=useState('');
  const [amount,setAmount]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [attemptNote,setAttemptNote]=useState('');
  const [splits,setSplits]=useState([]);
  const [localSnoozes]=useState(()=>{try{return JSON.parse(window.localStorage.getItem('movo.localPaymentSnoozes.v1')||'{}');}catch{return {};}});
  const [localActions,setLocalActions]=useState(()=>{try{return JSON.parse(window.localStorage.getItem('movo.localPaymentReminderActions.v1')||'{}');}catch{return {};}});
  const dismissedThisSession=useRef(new Set());
  const submitting=useRef(false);
  const accounts=accountsView.filter(a=>!a.is_archived&&['bank','e_wallet','cash'].includes(a.account_type));
  // Tells the app when this reminder is on screen, so an update sheet never opens under or over it.
  const promptOpen=!!(entry||retry);
  useEffect(()=>{if(!promptOpen||!onOpenChange)return undefined;onOpenChange(true);return()=>onOpenChange(false);},[promptOpen,onOpenChange]);
  const loadDue = useCallback(async (markShown=true) => {
    const date=today();
    const userId=session?.user?.id;
    let schedules=[], bills=[], occurrences=[], loans=[], receivables=[];
    let schedulesDue=[], billsDue=[], loansDue=[], receivablesDue=[], cardsDue=[];
    let billMap=new Map();
    let preferences={enabled:true,reminder_days:[0,1,3],timezone:'Asia/Manila'};
    let events=[];
    preferences=await getReminderPreferences(userId);
    if(userId){
      const result=await Promise.all([
        listScheduledTransactions(),listBills(),listOccurrences(shift(date,31),shift(date,-365)),
        getReminderPreferences(userId),listReminderEvents(userId,100),listLoans(),listReceivables(),
      ]);
      [schedules,bills,occurrences,preferences,events,loans,receivables]=result;
      preferences=preferences||{enabled:true,reminder_days:[0,1,3],timezone:'Asia/Manila'};
      events=events||[];billMap=new Map(bills.map(b=>[b.id,b]));
      schedulesDue=schedules.filter(row=>row.status==='scheduled'&&(!row.snoozed_until||row.snoozed_until<=new Date().toISOString())).map(row=>({kind:'scheduled',item:row,date:row.scheduled_for}));
      billsDue=occurrences.filter(o=>amountRemaining(o)>0&&occurrenceState(o,date)!=='cancelled'&&!billMap.get(o.bill_id)?.is_archived&&billMap.get(o.bill_id)?.status!=='archived').map(o=>({kind:'bill',item:o,bill:billMap.get(o.bill_id),date:o.due_date}));
      loansDue=loans.filter(x=>!x.is_archived&&x.status!=='archived'&&Number(x.outstanding_principal)>0&&x.due_date).map(x=>({kind:'loan',item:x,date:x.due_date}));
      receivablesDue=receivables.filter(x=>!x.is_archived&&x.status!=='archived'&&Number(x.outstanding_amount)>0&&x.due_date).map(x=>({kind:'receivable',item:x,date:x.due_date}));
    }
      cardsDue=accountsView.filter(x=>!x.is_archived&&x.account_type==='card'&&x.cardKind==='credit').map(card=>{
        const style=cardStyles[card.id]||{};
        const owed=Math.max(0,-Number(applyCardPayments(card,cardPayments[card.id]||[]).balance||0));
        const minimum=Math.min(owed,Math.max(0,Number(style.minimumDue)||owed));
        return {kind:'credit_card',item:{...card,title:card.institution_name||card.name,amount:minimum,owed,currency:card.currency||'PHP'},date:style.paymentDueDate||''};
      }).filter(x=>x.date&&Number(x.item.owed)>0);
    const subscriptionsDue=subscriptions.filter(s=>s.status==='active'&&/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s.next||s.next_date||s.start||'')).map(s=>({kind:'subscription',item:s,date:s.next||s.next_date||s.start}));
    const candidates=[...schedulesDue,...billsDue,...subscriptionsDue,...loansDue,...receivablesDue,...cardsDue];
    const daysUntil=value=>Math.floor((new Date(value+'T12:00:00Z').getTime()-new Date(date+'T12:00:00Z').getTime())/86400000);
    const quietNow=inQuietHours(new Date(),preferences.quiet_start,preferences.quiet_end,preferences.timezone);
    const eligible=(preferences.enabled===false||quietNow?[]:candidates.filter(entry=>{
      const actionKey=reminderActionKey(entry);
      if(isReminderActioned(entry,localActions)||dismissedThisSession.current.has(actionKey))return false;
      if((localSnoozes[actionKey]||0)>Date.now())return false;
      const offset=daysUntil(entry.date);
      const allowed=Array.isArray(entry.item.reminder_days)?entry.item.reminder_days:(preferences.reminder_days||[0,1,3]);
      if(offset>0&&!allowed.includes(offset))return false;
      if(offset<0&&offset < -30)return false;
      return reminderOccurrenceAllowsDisplay(events,entry,Math.max(0,offset));
    })).sort((a,b)=>a.date.localeCompare(b.date));
    const queue=eligible.map(entry=>({...entry,reminderOffset:Math.max(0,daysUntil(entry.date))}));
    let notificationEvents=[...events,...Object.entries(localSnoozes).map(([key,until])=>{const [source_type,source_id,occurrence_date]=key.split(':');return {source_type,source_id,occurrence_date,reminder_offset:Math.max(0,daysUntil(occurrence_date)),channel:'push',status:'dismissed',snoozed_until:new Date(until).toISOString()};})];
    if(userId&&markShown&&queue.length){
      const first=queue[0];
      const saved=await recordReminderEvent(userId,{source_type:first.kind,source_id:String(first.item.id),occurrence_date:first.date,reminder_offset:first.reminderOffset,status:'sent'}).catch(()=>null);
      if(saved)notificationEvents=[...notificationEvents.filter(e=>!(e.channel==='in_app'&&e.source_type===saved.source_type&&e.source_id===saved.source_id&&e.occurrence_date===saved.occurrence_date&&Number(e.reminder_offset)===Number(saved.reminder_offset))),saved];
      if(preferences.push_enabled===true&&await canSchedulePaymentNotifications()){
        const pushSaved=await recordReminderEvent(userId,{source_type:first.kind,source_id:String(first.item.id),occurrence_date:first.date,reminder_offset:first.reminderOffset,channel:'push',status:'sent'}).catch(()=>null);
        if(pushSaved)notificationEvents=[...notificationEvents.filter(e=>!(e.channel==='push'&&e.source_type===pushSaved.source_type&&e.source_id===pushSaved.source_id&&e.occurrence_date===pushSaved.occurrence_date&&Number(e.reminder_offset)===Number(pushSaved.reminder_offset))),pushSaved];
      }
    }
    await syncPaymentNotifications({
      schedules,bills:occurrences.filter(o=>amountRemaining(o)>0&&occurrenceState(o,date)!=='cancelled').map(o=>({...o,title:billMap.get(o.bill_id)?.name||tr('Bill')})),
      subscriptions,loans,receivables,cards:cardsDue.map(x=>({...x.item,due_date:x.date})),preferences,events:notificationEvents,
    }).catch(()=>null);
    return queue;
  },[session?.user?.id,subscriptions,accountsView,cardStyles,cardPayments,localSnoozes,localActions]);
  const setActive = useCallback(next => {
    setEntry(next||null);
    setAttachment({});
    const item=next?.item;
    const billAccount=next?.kind==='bill'?next.bill?.account_id:'';
    const preferred=next?.kind==='scheduled'?item?.account_id:billAccount;
    setAccount(preferred||'');
    setDestination(item?.transfer_to_account_id||'');
    const dueAmount=next?.kind==='bill'?amountRemaining(item):next?.kind==='loan'?item?.outstanding_principal:next?.kind==='receivable'?item?.outstanding_amount:item?.amount||'';
    setAmount(String(dueAmount));
    setSplits(next?.kind==='bill'?[{id:'split-1',key:paymentKey(item.id,nonce()),account_id:billAccount||'',amount:Number(dueAmount).toFixed(2)}]:[]);
    setError('');
    setAttemptNote('');
  },[]);
  useEffect(() => {
    let live=true;
    const refresh=()=>{if(entry||retry)return;return loadDue().then(queue=>{if(live&&queue.length)setActive(queue[0]);})
      .catch(err=>{if(live)setError(err.message||tr('Could not load due reminders.'));});};
    const onVisible=()=>{if(document.visibilityState==='hidden'){dismissedThisSession.current.clear();return;}refresh();};
    refresh();
    window.addEventListener('movo:payment-reminders-updated',refresh);
    document.addEventListener('visibilitychange',onVisible);
    const interval=window.setInterval(refresh,60000);
    return()=>{live=false;window.clearInterval(interval);window.removeEventListener('movo:payment-reminders-updated',refresh);document.removeEventListener('visibilitychange',onVisible);};
  },[loadDue,setActive,entry,retry]);
  const close=()=>{if(submitting.current)return;if(entry)dismissedThisSession.current.add(reminderActionKey(entry));setActive(null);};
  const skip=async()=>{
    if(!entry)return;
    const current=entry;const key=reminderActionKey(current);
    const offset=Math.max(0,Math.floor((new Date(`${current.date}T12:00:00Z`).getTime()-new Date(`${today()}T12:00:00Z`).getTime())/86400000));
    setBusy(true);setError('');
    try{
      if(session?.user?.id)await recordReminderEvent(session.user.id,{source_type:current.kind,source_id:String(current.item.id),occurrence_date:current.date,reminder_offset:offset,status:'dismissed'});
      else{const next={...localActions,[key]:{status:'skipped',at:new Date().toISOString()}};window.localStorage.setItem('movo.localPaymentReminderActions.v1',JSON.stringify(next));setLocalActions(next);}
      dismissedThisSession.current.add(key);
      const queue=await loadDue();setActive(queue[0]||null);
    }catch(err){setError(err.message||tr('Could not skip this reminder. Please try again.'));}
    finally{setBusy(false);}
  };
  const markIssue=async()=>{
    if(!entry||!session?.user?.id)return;
    setBusy(true);setError('');
    try{
      await recordPaymentAttempt(session.user.id,{
        source_type:entry.kind,source_id:String(item.id),due_date:entry.date,status:'failed',
        amount:Number(amount||item.amount||0)||null,currency:billCurrency,account_id:account||null,note:attemptNote,
      });
      const until=new Date(Date.now()+86400000).toISOString();
      if(entry.kind==='scheduled')await snoozeSchedule(item.id,session.user.id,until);
      const offset=Math.max(0,Math.floor((new Date(`${entry.date}T12:00:00Z`).getTime()-new Date(`${today()}T12:00:00Z`).getTime())/86400000));
      await snoozeObligation(session.user.id,{source_type:entry.kind,source_id:String(item.id),occurrence_date:entry.date,reminder_offset:offset},until);
      const queue=await loadDue();setActive(queue[0]||null);
    }catch(err){setError(err.message||tr('Could not save the payment issue.'));}
    finally{setBusy(false);}
  };
  const log=async event=>{
    event.preventDefault();if(!entry||submitting.current)return;
    if(entry.kind==='subscription'){dismissedThisSession.current.add(reminderActionKey(entry));onSubscriptionLog?.(entry.item);setActive(null);return;}
    submitting.current=true;setBusy(true);setError('');
    let collectionSaved=false;
    let loggedAmount=Number(amount||item.amount||0);
    let loggedAccountId=account||null;
    let attemptNoteForLog='Payment recorded in MOVO';
    try{
      if(entry.kind==='scheduled') await logScheduledTransaction(entry.item,account,destination);
      else if(entry.kind==='bill') {
        const parts=splits;
        const checked=validateBillSplits(parts,Number(amount),choices);
        const total=checked.total;
        let remaining=Number(amount)||amountRemaining(item);
        const startingBalance=remaining;
        if(!checked.valid)throw new Error(tr('Choose a different account for each split and keep the total within the remaining bill balance.'));
        loggedAccountId=parts.length===1?parts[0].account_id:null;
        attemptNoteForLog=parts.length>1?`Split payment recorded across ${parts.length} accounts`:'Payment recorded in MOVO';
        let pending=[...parts];
        for(const part of parts){
          const partAmount=Number(part.amount);
          if(partAmount>remaining+0.005)throw new Error(tr('A split cannot exceed the remaining bill balance.'));
          await recordBillPayment({occurrence_id:item.id,amount:partAmount,method:'recorded',account_id:part.account_id,paid_at:new Date().toISOString(),key:part.key||paymentKey(item.id,nonce())});
          remaining=Math.max(0,Math.round((remaining-partAmount)*100)/100);setAmount(String(remaining));
          pending=pending.filter(x=>x.id!==part.id);
          setSplits(pending);
        }
        loggedAmount=total;
        if(total<startingBalance-0.005){const until=new Date(Date.now()+86400000).toISOString();await snoozeObligation(session.user.id,{source_type:'bill',source_id:String(item.id),occurrence_date:entry.date,reminder_offset:entry.reminderOffset||0},until);}
      }
      else if(entry.kind==='loan') await recordLoanEvent({loan_id:item.id,event_type:'principal_payment',amount,currency:billCurrency,account_id:account,occurred_at:new Date().toISOString(),note:'Payment recorded from MOVO reminder'});
      else if(entry.kind==='receivable'){
        const post=()=>recordReceivableEvent({receivable_id:item.id,event_type:'collected',amount,currency:billCurrency,
          account_id:account,occurred_at:new Date().toISOString(),note:'Collection recorded from MOVO reminder'});
        if(attachment.receipt_file){
          const result=await postWithReceipt(access,attachment.receipt_file,post,{record:item.id,type:'collected'});
          if(!result||!access.current())return;
          if(result.error){
            if(result.uncertain){
              dismissedThisSession.current.add(reminderActionKey(entry));
              setActive(null);
              receiptContext.notify?.(result.error);
              await Promise.resolve(onLogged?.()).catch(()=>{});
            }else setError(result.error);
            return;
          }
          if(result.retry)setRetry(result.retry);
        }else await post();
        collectionSaved=true;
        dismissedThisSession.current.add(reminderActionKey(entry));
        setAttachment({});
      }
      else if(entry.kind==='credit_card') {
        await onCreditCardLog?.(item,Number(amount));
        if(!session?.user?.id) {const key=reminderActionKey(entry);dismissedThisSession.current.add(key);const next={...localActions,[key]:{status:'logged',at:new Date().toISOString()}};window.localStorage.setItem('movo.localPaymentReminderActions.v1',JSON.stringify(next));setLocalActions(next);}
      }
      if(session?.user?.id) await recordPaymentAttempt(session.user.id,{
        source_type:entry.kind,source_id:String(item.id),due_date:entry.date,status:'paid',
        amount:Number(loggedAmount||amount||item.amount||0)||null,currency:billCurrency,account_id:loggedAccountId,note:attemptNoteForLog,
      }).catch(()=>null);
      if(session?.user?.id) await recordReminderEvent(session.user.id,{source_type:entry.kind,source_id:String(item.id),occurrence_date:entry.date,reminder_offset:entry.reminderOffset||0,status:'dismissed'}).catch(()=>null);
      await onLogged?.();
      const queue=await loadDue();
      setActive(queue[0]||null);
    }catch(err){
      if(collectionSaved){
        setActive(null);
        receiptContext?.notify?.(tr('Saved. Refresh to see the latest balance.'));
      }else setError(err.message||tr('Could not log this transaction.'));
    }
    finally{submitting.current=false;setBusy(false);}
  };
  if(retry)return <ProofRetry c={receiptContext} sheet={retry} saving={busy}
    offline={!receiptContext?.cloudMode} close={()=>{if(!busy)setRetry(null);}}/>;
  if(!entry)return null;
  const item=entry.item;
  const billCurrency=item.currency||entry.bill?.currency||'PHP';
  const choices=accounts.filter(a=>a.currency===billCurrency);
  const splitCheck=validateBillSplits(splits,Number(amount),choices);
  const suggested=choices.filter(a=>Number(a.balance||0)>=Number(amount||item.amount||0)).sort((a,b)=>Number(b.balance||0)-Number(a.balance||0))[0];
  const title=entry.kind==='scheduled'?'Scheduled transaction due':entry.kind==='bill'?'Bill payment due':entry.kind==='subscription'?'Subscription renewal due':entry.kind==='loan'?'Loan payment due':entry.kind==='receivable'?'Collection due':'Credit card payment due';
  const description=entry.kind==='bill'?(entry.bill?.name||tr('Bill')):item.title||item.name;
  const due=dueStatus(entry.date,today());
  const shownAmount=entry.kind==='subscription'?item.amount:amount;
  // Count what the person typed, even before each split has an account.
  const entered=splits.reduce((sum,part)=>sum+(Number(part.amount)>0?Number(part.amount):0),0);
  const left=amountLeft(amount,entered);
  const overBill=entered>Number(amount)+0.005;
  const canSplit=splits.length<choices.length;
  return <Sheet title={tr(title)} subtitle={description} onClose={close} label={tr('Log due transaction')} className="scheduled-due-prompt" center>
    <form className="sheet-form reminder-form" onSubmit={log}>
      <fieldset className="reminder-fields" disabled={busy}>
      {error&&<p className="app-alert" role="alert">{error}</p>}
      <div className="reminder-hero">
        <strong className="reminder-amount">{(entry.kind==='subscription'?item.currency:billCurrency)} {money2(shownAmount)}</strong>
        {due&&<span className={`reminder-due is-${due.tone}`}>{due.label}</span>}
      </div>
      {entry.kind==='subscription'?<>
        <p className="form-note">{tr('Your subscription renewal is due. Review it, then choose Log payment to select an account and record it.')}</p>
        <button className="primary-button">{tr('Log payment')}</button>
      </>:<>
        {entry.kind!=='credit_card'&&entry.kind!=='bill'&&<>{!account&&suggested&&<p className="form-note">{tr('Suggested account')}: {suggested.institution_name||suggested.name}</p>}
        {!account&&!suggested&&<p className="form-note">{tr('Check your account balance before confirming this transaction.')}</p>}
        <AccountPicker id="scheduled-account" label={tr('Account to use')} accounts={choices} value={account} onChange={setAccount} showBalance={showBalance} required />
        {entry.kind==='scheduled'&&item.transaction_type==='transfer'&&<AccountPicker id="scheduled-destination" label={tr('Destination account')} accounts={choices.filter(a=>a.id!==account)} value={destination} onChange={setDestination} showBalance={showBalance} required />}</>}
        {entry.kind==='bill'&&<section className="reminder-pay" aria-labelledby="reminder-pay-title">
          <h3 id="reminder-pay-title" className="reminder-pay-title">{tr('Pay from')}</h3>
          {splits.map((part,index)=>{
            const chosen=choices.find(a=>String(a.id)===String(part.account_id));
            const short=showBalance&&exceedsBalance(chosen,part.amount);
            return <div className="reminder-split" key={part.id}>
              <AccountPicker id={`scheduled-split-${part.id}`} label={splits.length>1?tr('Account {number}',{number:index+1}):tr('Account to use')} accounts={choices.filter(a=>String(a.id)===String(part.account_id)||!splits.some(x=>String(x.account_id)===String(a.id)))} value={part.account_id} onChange={v=>setSplits(current=>current.map(x=>x.id===part.id?{...x,account_id:v}:x))} showBalance={showBalance} required />
              <div className="reminder-split-row">
                <label className="reminder-split-amount"><span aria-hidden="true">{billCurrency}</span><input aria-label={tr('Amount for account {number}',{number:index+1})} inputMode="decimal" required type="number" min="0.01" step="0.01" value={part.amount} onChange={e=>setSplits(current=>current.map(x=>x.id===part.id?{...x,amount:e.target.value}:x))}/></label>
                {splits.length>1&&<button type="button" className="reminder-remove" aria-label={tr('Remove split')} title={tr('Remove split')} onClick={()=>setSplits(current=>current.filter(x=>x.id!==part.id))}><Icon name="close" size={16} strokeWidth={2.2} /></button>}
              </div>
              {short&&<p className="reminder-hint" role="status"><Icon name="info" size={14} strokeWidth={2} />{tr('More than this account’s balance')}</p>}
            </div>;
          })}
          {canSplit&&<button type="button" className="reminder-add" onClick={()=>setSplits(current=>[...current,{id:nonce(),key:paymentKey(item.id,nonce()),account_id:'',amount:left>0?left.toFixed(2):''}])}><Icon name="plus" size={16} strokeWidth={2.2} />{tr('Split with another account')}</button>}
          {overBill?<p className="reminder-hint is-error" role="alert">{tr('Choose a different account for each split and keep the total within the remaining bill balance.')}</p>
            :(splits.length>1||left>0)&&<p className="form-note reminder-total">{left>0?`${tr('{amount} left after this payment',{amount:`${billCurrency} ${money2(left)}`})} · ${tr('Partial payments are allowed.')}`:tr('Covers the full bill')}</p>}
        </section>}
        {entry.kind!=='scheduled'&&entry.kind!=='bill'&&<label>{tr(entry.kind==='credit_card'?'Amount to record':entry.kind==='receivable'?'Amount received':'Amount paid')}<input required type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></label>}
        {entry.kind==='receivable'&&receiptContext&&<ProofPicker c={receiptContext} offline={!receiptContext.cloudMode}
          busy={busy} form={attachment} setForm={setAttachment} sent={false}/>}
        <div className="reminder-confirm">
          <button className="primary-button" disabled={busy||((entry.kind!=='credit_card'&&entry.kind!=='bill')&&!account)||(entry.kind==='bill'&&!splitCheck.valid)||(entry.kind==='scheduled'&&item.transaction_type==='transfer'&&!destination)}>{tr(entry.kind==='credit_card'?'Record card payment':entry.kind==='receivable'?'Record collection':'Confirm & log transaction')}</button>
          <p className="reminder-footnote">{tr('Review and confirm to add this transaction to your records. MOVO will not move money.')}</p>
        </div>
      </>}
      <details className="reminder-issue"><summary>{tr('Record payment issue')}<Icon name="chevron" size={14} strokeWidth={2.2} className="reminder-issue-chevron" /></summary><div className="reminder-issue-fields">
      <label>{tr('Payment issue note')}<textarea rows="2" maxLength="500" value={attemptNote} onChange={e=>setAttemptNote(e.target.value)} placeholder={tr('Optional: declined, insufficient balance, service unavailable…')}/></label>
      <button type="button" className="secondary-button" disabled={busy||!session?.user?.id} onClick={markIssue}>{tr('Record payment issue & retry tomorrow')}</button>
      </div></details>
      <div className="reminder-dismiss"><button type="button" className="link-button" disabled={busy} onClick={skip}>{tr('Skip this reminder')}</button>
      <button type="button" className="link-button" onClick={close}>{tr('Remind me later')}</button></div>
      </fieldset>
    </form>
  </Sheet>;
}
