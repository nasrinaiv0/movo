import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from '../components/Icon';
import BrandLogo from '../components/BrandLogo';
import { RootHeader, SectionTitle, Sheet, Toggle } from '../components/ui';
import { money, shown, getFormatLocale } from '../lib/format';
import { t as tr } from '../lib/i18n';
import { cancelScheduledTransaction, createScheduledTransaction, listScheduledTransactions, logScheduledTransaction } from '../lib/scheduledTransactions';
import { setScheduleState, skipScheduleOccurrence, snoozeSchedule, snoozeObligation, clearReminderSnooze, clearScheduleSnooze, updateSchedule, getReminderPreferences, saveReminderPreferences, listReminderEvents } from '../lib/paymentReminderCenter';
import { requestPaymentNotificationPermission } from '../lib/paymentNotifications';
import { listPaymentAttempts, recordPaymentAttempt } from '../lib/paymentAttempts';
import { listBills, listOccurrences } from '../lib/billsRepository';
import { amountRemaining, occurrenceState } from '../lib/bills';
import { listLoans, listReceivables } from '../lib/obligationsRepository';
import { usePillGlide } from '../lib/pillGlide';

const day = () => new Date().toLocaleDateString('en-CA');
const shiftDate = (date,days) => { const value=new Date(date+'T12:00:00Z');value.setUTCDate(value.getUTCDate()+days);return value.toISOString().slice(0,10); };
const blank = currency => ({ title:'', transaction_type:'expense', amount:'', currency, account_id:'', transfer_to_account_id:'', scheduled_for:day(), frequency:'once', category:'Other', notes:'', reminder_days:[0,1,3], timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||'Asia/Manila', ends_on:'' });
// Monday first, matching the offset below; 2024-01-01 was a Monday.
const WEEK = [1, 2, 3, 4, 5, 6, 7];
const weekdayInitial = day => new Date(2024, 0, day).toLocaleDateString(getFormatLocale(), { weekday: 'narrow' });
const dateLabel = value => new Date(`${value}T12:00:00`).toLocaleDateString(getFormatLocale(),{month:'short',day:'numeric',year:'numeric'});
// One set of reminder choices for a single schedule and for the general reminder settings, so both stay laid out alike.
const REMINDER_DAYS = [[0, 'On due date'], [1, '1 day before'], [2, '2 days before'], [3, '3 days before'], [5, '5 days before'], [7, '7 days before'], [14, '14 days before'], [30, '30 days before']];
function ReminderDays({ legend, value, onChange }) {
  const chosen = value || [];
  return <fieldset className="reminder-settings-days">
    <legend>{legend}</legend>
    <div className="reminder-settings-days-grid">{REMINDER_DAYS.map(([days, label]) => (
      <label key={days} className="reminder-settings-day">
        <input type="checkbox" checked={chosen.includes(days)} onChange={e => onChange(e.target.checked ? [...chosen, days] : chosen.filter(n => n !== days))} />
        <span>{tr(label)}</span>
      </label>
    ))}</div>
  </fieldset>;
}

export default function ScheduledTransactions({ c }) {
  const { accountsView=[], session, show, base='PHP', go, notify } = c;
  const accounts=accountsView.filter(a=>!a.is_archived && ['bank','e_wallet','cash'].includes(a.account_type));
  const [items,setItems]=useState([]); const [obligations,setObligations]=useState([]); const [sheet,setSheet]=useState(null); const [form,setForm]=useState(()=>blank(base));
  const [busy,setBusy]=useState(false); const [error,setError]=useState(''); const [notice,setNotice]=useState('');
  const [month,setMonth]=useState(()=>new Date()); const [calendar,setCalendar]=useState(false);
  const tabRow=usePillGlide(calendar);
  const [requestingPermission, setRequestingPermission] = useState(false);
  const [reminderPrefs,setReminderPrefs]=useState({enabled:true,reminder_days:[0,1,3],quiet_start:'',quiet_end:''});
  const [reminderEvents,setReminderEvents]=useState([]); const [paymentAttempts,setPaymentAttempts]=useState([]); const [attemptNote,setAttemptNote]=useState('');
  const reload=useCallback(async()=>setItems(await listScheduledTransactions()),[]);
  const loadObligations=useCallback(async()=>{
    const today=day();let rows=[];
    if(session?.user?.id){
      const [bills,occurrences,loans,receivables]=await Promise.all([
        listBills(),listOccurrences(shiftDate(today,31),shiftDate(today,-365)),listLoans(),listReceivables(),
      ]);
      const billMap=new Map(bills.map(b=>[b.id,b]));
      rows.push(...occurrences.filter(o=>amountRemaining(o)>0&&occurrenceState(o,today)!=='cancelled').map(o=>({
        id:o.id,kind:'bill',name:billMap.get(o.bill_id)?.name||tr('Bill'),date:o.due_date,
        amount:amountRemaining(o),currency:o.currency,
      })));
      rows.push(...loans.filter(x=>Number(x.outstanding_principal)>0&&x.due_date).map(x=>({
        id:x.id,kind:'loan',name:x.name,date:x.due_date,amount:x.outstanding_principal,currency:x.currency,
      })));
      rows.push(...receivables.filter(x=>Number(x.outstanding_amount)>0&&x.due_date).map(x=>({
        id:x.id,kind:'receivable',name:x.name,date:x.due_date,amount:x.outstanding_amount,currency:x.currency,
      })));
    }
    rows.push(...(c.subscriptions||[]).filter(x=>x.status==='active'&&/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(x.start||'')).map(x=>({
      id:x.id,kind:'subscription',name:x.name,date:x.start,amount:Number(x.amount)||0,currency:x.currency||base,
    })));
    const styles=c.prefs?.accountStyles||{};
    rows.push(...accountsView.filter(x=>!x.is_archived&&x.account_type==='card'&&x.cardKind==='credit').map(card=>{
      const style=styles[card.id]||{};const owed=Math.max(0,-Number(card.balance||0));
      return {id:card.id,kind:'credit_card',name:card.institution_name||card.name,date:style.paymentDueDate||'',amount:Number(style.minimumDue)||owed,owed,currency:card.currency||base};
    }).filter(x=>x.date&&x.owed>0));
    setObligations(rows.filter(x=>x.date).sort((a,b)=>a.date.localeCompare(b.date)));
  },[session?.user?.id,c.subscriptions,c.prefs?.accountStyles,accountsView,base]);
  useEffect(()=>{reload().catch(e=>setError(e.message||tr('Could not load schedules.')));},[reload]);
  useEffect(()=>{loadObligations().catch(e=>setError(e.message||tr('Could not load payment obligations.')));},[loadObligations]);
  useEffect(()=>{getReminderPreferences(session?.user?.id).then(setReminderPrefs).catch(e=>setError(e.message||tr('Could not load reminder settings.')));listReminderEvents(session?.user?.id,12).then(setReminderEvents).catch(()=>setReminderEvents([]));listPaymentAttempts(session?.user?.id,12).then(setPaymentAttempts).catch(()=>setPaymentAttempts([]));},[session?.user?.id]);
  const due=useMemo(()=>items.filter(x=>x.status==='scheduled'&&x.scheduled_for<=day()&&(!x.snoozed_until||x.snoozed_until<=new Date().toISOString())),[items]);
  const cash=(amount,currency)=>shown(show,money(amount,currency));
  const setDeviceNotifications = async enabled => {
    setError('');
    if (enabled) {
      setRequestingPermission(true);
      try {
        const permission = await requestPaymentNotificationPermission();
        if (!permission.granted) {
          setError(tr(permission.supported ? 'Allow notifications in iPhone Settings to enable reminders.' : 'Device notifications require the MOVO iOS app.'));
          return;
        }
      } catch {
        setError(tr('Could not request notification permission. Check iPhone Settings and try again.'));
        return;
      } finally {
        setRequestingPermission(false);
      }
    }
    setReminderPrefs(current => ({...current, push_enabled: enabled}));
  };
  const startCreate=()=>{setForm(blank(base));setError('');setSheet({kind:'create'});};
  const run=async fn=>{setBusy(true);setError('');try{await fn();await reload();setNotice(tr('Changes saved.'));}catch(e){setError(e.message||tr('Could not save changes.'));}finally{setBusy(false);}};
  const save=async e=>{e.preventDefault();await run(async()=>{if(sheet?.kind==='edit')await updateSchedule(sheet.item.id,session?.user?.id,form);else await createScheduledTransaction(form,session?.user?.id);setSheet(null);});};
  const log=async(item,accountId,transferTo,amount=item.amount,title=item.title)=>run(async()=>{await logScheduledTransaction({...item,amount,title},accountId,transferTo);setSheet(null);notify?.(tr('Transaction logged.'));});
  const action=async(item,kind)=>run(async()=>{if(kind==='pause'||kind==='resume'||kind==='cancel')await setScheduleState(item.id,session?.user?.id,kind);if(kind==='skip')await skipScheduleOccurrence(item,session?.user?.id);if(kind==='snooze'){const until=new Date(Date.now()+24*60*60*1000).toISOString();await snoozeSchedule(item.id,session?.user?.id,until);if(session?.user?.id)await snoozeObligation(session.user.id,{source_type:'scheduled',source_id:String(item.id),occurrence_date:item.scheduled_for,reminder_offset:0},until);window.dispatchEvent(new Event('movo:payment-reminders-updated'));}setSheet(null);});
  const edit=item=>{setForm({...item,amount:String(item.amount),reminder_days:item.reminder_days||[0,1,3],ends_on:item.ends_on||''});setError('');setSheet({kind:'edit',item});};
  const retryAttempt=attempt=>run(async()=>{const event={source_type:attempt.source_type,source_id:String(attempt.source_id),occurrence_date:attempt.due_date,reminder_offset:0};await clearReminderSnooze(session?.user?.id,event);if(attempt.source_type==='scheduled'){const scheduled=items.find(x=>String(x.id)===String(attempt.source_id));if(scheduled?.status==='scheduled')await clearScheduleSnooze(scheduled.id,session.user.id);}window.dispatchEvent(new Event('movo:payment-reminders-updated'));});
  const monthStart=new Date(month.getFullYear(),month.getMonth(),1); const offset=(monthStart.getDay()+6)%7;
  const days=Array.from({length:new Date(month.getFullYear(),month.getMonth()+1,0).getDate()},(_,i)=>i+1);
  const monthKey=`${month.getFullYear()}-${String(month.getMonth()+1).padStart(2,'0')}-`;
  return <>
    <RootHeader title={tr('Scheduled')} onBack={() => go('Menu')} onSearch={c.openSearch} onBell={()=>go('Notifications')} onSettings={()=>go('Settings')} unread={c.unread} action={{icon:'plus',label:tr('Schedule transaction'),onClick:startCreate}}/>
    <section className="card scheduled-hero" aria-label={tr('Due to log')}><div className="scheduled-hero-count"><span>{tr('Due to log')}</span><strong>{due.length+obligations.filter(x=>x.date<=day()).length}</strong></div><p>{tr('Review and confirm each due item. MOVO never initiates a payment or transfer.')}</p></section>
    <div className="scheduled-toolbar"><div className="scheduled-tabs" ref={tabRow} role="tablist" aria-label={tr('Scheduled')}><button type="button" role="tab" aria-selected={calendar} className={calendar?'is-active':''} onClick={()=>setCalendar(true)}>{tr('Calendar')}</button><button type="button" role="tab" aria-selected={!calendar} className={!calendar?'is-active':''} onClick={()=>setCalendar(false)}>{tr('List')}</button></div><button type="button" className="scheduled-reminder-button" onClick={()=>setSheet({kind:'reminders'})}><Icon name="bell" size={15}/><span>{tr('Reminder settings')}</span></button></div>
    {calendar&&<section className="card pad">
      <div className="detail-row scheduled-calendar-head"><button className="round-button flat" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))} aria-label={tr('Previous month')}><Icon name="back"/></button><strong>{month.toLocaleDateString(getFormatLocale(),{month:'long',year:'numeric'})}</strong><button className="round-button flat" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))} aria-label={tr('Next month')}><Icon name="chevron"/></button></div>
      <div className="schedule-calendar">{WEEK.map(day=><small key={day}>{weekdayInitial(day)}</small>)}{Array.from({length:offset},(_,i)=><span key={'e'+i}/>)}{days.map(d=>{const date=monthKey+String(d).padStart(2,'0');const matches=items.filter(x=>x.scheduled_for===date);const dueItems=obligations.filter(x=>x.date===date);return <button type="button" key={date} className={matches.length||dueItems.length?'has-schedule':''} onClick={()=>matches[0]?setSheet({kind:'actions',item:matches[0]}):dueItems[0]&&go(dueItems[0].kind==='subscription'?'Subscriptions':'FinancialPlanning')}>{d}{matches.length+dueItems.length>0&&<i/>}</button>;})}</div>
      <p className="form-note">{tr('Select a marked date to view a scheduled item or its financial section.')}</p>
    </section>}
    {!calendar&&<><SectionTitle action={tr('Schedule')} onAction={startCreate}>{tr('Upcoming & due')}</SectionTitle>
    <div className="card list-card">{items.length?items.map(item=><article className="fp-row scheduled-obligation-row" key={item.id}>
      <BrandLogo name={item.title} size={42} className="scheduled-brand-logo" fallback={<span className={`stat-icon tone-${item.transaction_type==='transfer'?'blue':'orange'}`}><Icon name={item.transaction_type==='transfer'?'transfer':'calendar'} size={17}/></span>} />
      <span className="fp-main"><strong>{item.title}</strong><small>{dateLabel(item.scheduled_for)} · {tr(item.frequency==='once'?'One time':item.frequency==='weekly'?'Weekly':item.frequency==='monthly'?'Monthly':'Yearly')}</small><small>{item.status==='paused'?tr('Paused'):accounts.find(a=>a.id===item.account_id)?.name||tr('Account not available')}</small></span>
      <span className="fp-amount"><b>{cash(item.amount,item.currency)}</b><button type="button" className="link-button" onClick={()=>setSheet({kind:'actions',item})}>{tr('Manage')}</button></span>
    </article>):<p className="form-note">{tr('No scheduled payments or transfers yet.')}</p>}</div></>}
    <SectionTitle>{tr('Upcoming & overdue obligations')}</SectionTitle>
    <div className="card list-card">{obligations.length?obligations.slice(0,20).map(item=><button type="button" className="fp-row scheduled-obligation-row" key={item.kind+'-'+item.id} onClick={()=>go(item.kind==='subscription'?'Subscriptions':'FinancialPlanning')}>
      <BrandLogo name={item.name} size={42} className="scheduled-brand-logo" fallback={<span className={'stat-icon tone-'+(item.date<day()?'red':item.kind==='subscription'?'purple':'orange')}><Icon name={item.kind==='subscription'?'renew':item.kind==='credit_card'?'card':item.kind==='loan'?'bank':item.kind==='receivable'?'coin':'receipt'} size={17}/></span>} />
      <span className="fp-main"><strong>{item.name}</strong><small>{tr(item.kind==='credit_card'?'Credit card':item.kind==='receivable'?'Owed to you':item.kind==='subscription'?'Subscription renewal':item.kind==='loan'?'Loan / debt':'Bill')} · {dateLabel(item.date)}</small></span>
      <span className="fp-amount"><b>{cash(item.amount,item.currency)}</b><small>{tr(item.date<day()?'Overdue':item.date===day()?'Due today':'Upcoming')}</small></span>
    </button>):<p className="form-note">{tr('No upcoming or overdue bills, loans, subscriptions or card payments.')}</p>}</div>
    {(sheet?.kind==='create'||sheet?.kind==='edit')&&<Sheet title={tr(sheet.kind==='edit'?'Edit schedule':'Schedule payment or transfer')} subtitle={tr('Choose the account now. MOVO will ask you to confirm when it is due.')} onClose={()=>setSheet(null)} label={tr('Schedule transaction')}>
      <form className="sheet-form reminder-settings-form" onSubmit={save}>
        {error&&<p className="app-alert" role="alert">{error}</p>}
        <label>{tr('Type')}<select value={form.transaction_type} onChange={e=>setForm({...form,transaction_type:e.target.value,transfer_to_account_id:''})}><option value="expense">{tr('Payment')}</option><option value="transfer">{tr('Transfer')}</option></select></label>
        <label>{tr('Description')}<input required maxLength="160" value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
        <label>{tr('Amount')}<input required type="number" min="0.01" step="0.01" value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})}/></label>
        <label>{tr('Pay from')}<select required value={form.account_id} onChange={e=>{const a=accounts.find(x=>x.id===e.target.value);setForm({...form,account_id:e.target.value,currency:a?.currency||form.currency,transfer_to_account_id:''});}}><option value="">{tr('Choose account')}</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.institution_name||a.name} · {a.currency}</option>)}</select></label>
        {form.transaction_type==='transfer'&&<label>{tr('Transfer to')}<select required value={form.transfer_to_account_id} onChange={e=>setForm({...form,transfer_to_account_id:e.target.value})}><option value="">{tr('Choose destination')}</option>{accounts.filter(a=>a.id!==form.account_id&&a.currency===form.currency).map(a=><option key={a.id} value={a.id}>{a.institution_name||a.name}</option>)}</select></label>}
        <label>{tr('Date')}<input required type="date" min={sheet.kind==='edit'?undefined:day()} value={form.scheduled_for} onChange={e=>setForm({...form,scheduled_for:e.target.value})}/></label>
        <label>{tr('Repeat')}<select value={form.frequency} onChange={e=>setForm({...form,frequency:e.target.value})}><option value="once">{tr('One time')}</option><option value="weekly">{tr('Weekly')}</option><option value="monthly">{tr('Monthly')}</option><option value="yearly">{tr('Yearly')}</option></select></label>
        {form.frequency!=='once'&&<label>{tr('End date (optional)')}<input type="date" min={form.scheduled_for} value={form.ends_on||''} onChange={e=>setForm({...form,ends_on:e.target.value})}/></label>}
        <label>{tr('Category')}<input maxLength="60" value={form.category} onChange={e=>setForm({...form,category:e.target.value})}/></label>
        <ReminderDays legend={tr('Reminder intervals')} value={form.reminder_days} onChange={reminder_days=>setForm({...form,reminder_days})}/>
        <button className="primary-button" disabled={busy}>{tr(sheet.kind==='edit'?'Save changes':'Save schedule')}</button>
      </form>
    </Sheet>}
    {sheet?.kind==='reminders'&&<Sheet title={tr('Reminder settings')} subtitle={tr('Choose when MOVO shows in-app payment reminders.')} onClose={()=>setSheet(null)} label={tr('Reminder settings')} className="reminder-settings-sheet">
      <form className="sheet-form reminder-settings-form" onSubmit={async e=>{e.preventDefault();await run(async()=>{await saveReminderPreferences(session?.user?.id,reminderPrefs);window.dispatchEvent(new Event('movo:payment-reminders-updated'));setSheet(null);});}}>
        <label className="reminder-settings-toggle">
          <span>{tr('Payment reminders')}</span>
          <Toggle label={tr('Payment reminders')} checked={reminderPrefs.enabled !== false}
            onChange={enabled => setReminderPrefs(current => ({...current, enabled}))} />
        </label>
        <label className="reminder-settings-toggle reminder-settings-toggle-detail">
          <span>{tr('Device notifications')}<small id="reminder-notifications-detail">{tr('Schedule local reminders on this device, including when MOVO is closed.')}</small></span>
          <Toggle label={tr('Device notifications')} describedBy="reminder-notifications-detail"
            checked={reminderPrefs.push_enabled === true} disabled={requestingPermission}
            onChange={setDeviceNotifications} />
        </label>
        <ReminderDays legend={tr('Remind me')} value={reminderPrefs.reminder_days} onChange={reminder_days=>setReminderPrefs({...reminderPrefs,reminder_days})}/>
        <div className="reminder-settings-quiet"><label>{tr('Quiet hours start')}<input type="time" value={reminderPrefs.quiet_start||''} onChange={e=>setReminderPrefs({...reminderPrefs,quiet_start:e.target.value||null})}/></label>
        <label>{tr('Quiet hours end')}<input type="time" value={reminderPrefs.quiet_end||''} onChange={e=>setReminderPrefs({...reminderPrefs,quiet_end:e.target.value||null})}/></label></div>
        <p className="form-note reminder-settings-note">{tr('Quiet hours delay in-app prompts and local device notifications until the next allowed time.')}</p>
        {error&&<p className="app-alert" role="alert">{error}</p>}<button className="primary-button reminder-settings-save" disabled={busy || requestingPermission}>{tr('Save reminder settings')}</button>
      </form>
    </Sheet>}
    {sheet?.kind==='failure'&&<Sheet title={tr('Record payment issue')} subtitle={tr('Record an unsuccessful attempt. MOVO will not retry or send money automatically. You can retry manually after resolving the issue.')} onClose={()=>setSheet(null)} label={tr('Record payment issue')}>
      <form className="sheet-form" onSubmit={async e=>{e.preventDefault();await run(async()=>{await recordPaymentAttempt(session?.user?.id,{source_type:'scheduled',source_id:sheet.item.id,due_date:sheet.item.scheduled_for,status:'failed',amount:sheet.item.amount,currency:sheet.item.currency,account_id:sheet.item.account_id,note:attemptNote});const until=new Date(Date.now()+24*60*60*1000).toISOString();await snoozeSchedule(sheet.item.id,session.user.id,until);await snoozeObligation(session.user.id,{source_type:'scheduled',source_id:String(sheet.item.id),occurrence_date:sheet.item.scheduled_for,reminder_offset:0},until);window.dispatchEvent(new Event('movo:payment-reminders-updated'));setPaymentAttempts(await listPaymentAttempts(session?.user?.id,12));setSheet(null);});}}>
        <label>{tr('What happened?')}<textarea maxLength="500" rows="3" value={attemptNote} onChange={e=>setAttemptNote(e.target.value)} placeholder={tr('Optional note, e.g. insufficient balance or card declined')}/></label>
        {error&&<p className="app-alert" role="alert">{error}</p>}<button className="primary-button" disabled={busy}>{tr('Save payment issue')}</button>
      </form>
    </Sheet>}
    {sheet?.kind==='due'&&<DueSheet item={sheet.item} accounts={accounts} busy={busy} error={error} onClose={()=>setSheet(null)} onLog={log}/>}
    {sheet?.kind==='actions'&&<Sheet title={sheet.item.title} subtitle={dateLabel(sheet.item.scheduled_for)} onClose={()=>setSheet(null)} label={tr('Manage schedule')}><div className="sheet-menu">
      {sheet.item.status==='scheduled'&&sheet.item.scheduled_for<=day()&&<button onClick={()=>setSheet({kind:'due',item:sheet.item})}><Icon name="checkCircle"/>{tr('Log now')}</button>}
      <button onClick={()=>edit(sheet.item)}><Icon name="edit"/>{tr('Edit schedule')}</button>
      <button onClick={()=>action(sheet.item,sheet.item.status==='paused'?'resume':'pause')}><Icon name="pause"/>{tr(sheet.item.status==='paused'?'Resume schedule':'Pause schedule')}</button>
      {sheet.item.status==='scheduled'&&<button onClick={()=>action(sheet.item,'skip')}><Icon name="skip"/>{tr('Skip this occurrence')}</button>}
      <button onClick={()=>{setAttemptNote('');setSheet({kind:'failure',item:sheet.item});}}><Icon name="alert"/>{tr('Record payment issue')}</button>
      <button onClick={()=>action(sheet.item,'snooze')}><Icon name="clock"/>{tr('Remind me tomorrow')}</button>
      <button onClick={()=>action(sheet.item,'cancel')}><Icon name="close"/>{tr('Cancel schedule')}</button>
    </div>{error&&<p className="app-alert">{error}</p>}</Sheet>}
    <SectionTitle>{tr('Recent reminder activity')}</SectionTitle>
    <div className="card list-card">{reminderEvents.length?reminderEvents.filter(event=>event.channel==='in_app').slice(0,8).map(event=><article className="fp-row" key={event.id}>
      <span className="stat-icon tone-blue"><Icon name="bell" size={17}/></span>
      <span className="fp-main"><strong>{tr(event.source_type==='scheduled'?'Scheduled payment':event.source_type==='bill'?'Bill reminder':event.source_type==='subscription'?'Subscription renewal':event.source_type)}</strong><small>{dateLabel(event.occurrence_date)} · {event.reminder_offset===0?tr('Due date'):tr('{n} day(s) before',{n:event.reminder_offset})}</small></span>
      <span className="fp-amount"><small>{tr(event.status==='dismissed'?'Snoozed':event.status==='sent'?'Shown':event.status)}</small></span>
    </article>):<p className="form-note">{tr('No reminder activity yet.')}</p>}</div>
    {paymentAttempts.length>0&&<><SectionTitle>{tr('Payment attempts')}</SectionTitle><div className="card list-card">{paymentAttempts.slice(0,8).map(attempt=><article className="fp-row" key={attempt.id}>
      <span className="stat-icon tone-red"><Icon name="alert" size={17}/></span><span className="fp-main"><strong>{tr(attempt.status==='failed'?'Payment issue recorded':attempt.status)}</strong><small>{dateLabel(attempt.due_date)} · {attempt.note||tr('No note added')}</small></span><span className="fp-amount"><small>{attempt.currency} {Number(attempt.amount||0).toLocaleString(getFormatLocale())}</small>{attempt.status==='failed'&&(attempt.source_type!=='scheduled'||items.some(x=>String(x.id)===String(attempt.source_id)&&x.status==='scheduled'))&&<button type="button" className="link-button" onClick={()=>retryAttempt(attempt)}>{tr('Log now')}</button>}</span>
    </article>)}</div></>}
    {notice&&<p className="form-note" role="status">{notice}</p>}
  </>;
}
function DueSheet({item,accounts,busy,error,onClose,onLog}) {
  const [account,setAccount]=useState(item.account_id||''); const [destination,setDestination]=useState(item.transfer_to_account_id||'');
  const [amount,setAmount]=useState(String(item.amount)); const [merchant,setMerchant]=useState(item.title);
  const available=accounts.filter(a=>a.currency===item.currency);
  return <Sheet title={tr('This transaction is due')} subtitle={item.title} onClose={onClose} label={tr('Log due transaction')}>
    <form className="sheet-form" onSubmit={e=>{e.preventDefault();onLog(item,account,destination,Number(amount),merchant);}}>
      {error&&<p className="app-alert" role="alert">{error}</p>}
      <p className="form-note">{tr('Review the details, then confirm to add this to Transactions. MOVO will not move money.')}</p>
      <label>{tr('Description')}<input required maxLength="160" value={merchant} onChange={e=>setMerchant(e.target.value)}/></label>
      <label>{tr('Amount')}<input required type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
      <label>{tr('Account to use')}<select required value={account} onChange={e=>setAccount(e.target.value)}><option value="">{tr('Choose account')}</option>{available.map(a=><option key={a.id} value={a.id}>{a.institution_name||a.name}</option>)}</select></label>
      {item.transaction_type==='transfer'&&<label>{tr('Destination account')}<select required value={destination} onChange={e=>setDestination(e.target.value)}><option value="">{tr('Choose destination')}</option>{available.filter(a=>a.id!==account).map(a=><option key={a.id} value={a.id}>{a.institution_name||a.name}</option>)}</select></label>}
      <button className="primary-button" disabled={busy||!account||(item.transaction_type==='transfer'&&!destination)}>{tr('Confirm & log transaction')}</button>
      <button type="button" className="link-button" onClick={onClose}>{tr('Remind me later')}</button>
    </form>
  </Sheet>;
}
