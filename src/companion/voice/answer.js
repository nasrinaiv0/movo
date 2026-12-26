import { t as tr } from '../../lib/i18n';
import { coverage, flow, groupSpending, windowFor } from '../finance/frame';
import { categoryMatches } from '../../lib/spendingLimits';
import { categoryOf } from '../../lib/categories';
import { shiftDay, safe } from '../units';
import { spokenEntry } from './spoken';

export const quickQuestions = () => ({
  spending:tr('Spending')+' · '+tr('Today'),
  allowance:tr('Safe to spend')+' · '+tr('Next 7 days'),
  bills:tr('Upcoming bills'),
  savings:tr('Savings goals'),
  debt:tr('Debt'),
  budget:tr('Spending limits'),
  purchase:tr('Purchase impact'),
  planning:tr('Financial planning'),
});
const periods = [
  ['lastMonth',/last month|previous month|nakaraang buwan|noong isang buwan|mes pasado|mese scorso|mois dernier|letzten monat|mês passado|الشهر الماضي|上个?月|先月|지난달|पिछले महीने/i],
  ['lastWeek',/last week|nakaraang linggo|semana pasada|settimana scorsa|letzte woche|semaine dernière|semana passada|الأسبوع الماضي|上周|先週|지난주|पिछले सप्ताह/i],
  ['yesterday',/yesterday|kahapon|ayer|ieri|gestern|hier\b|ontem|أمس|昨天|昨日|어제|कल/i],
  ['today',/today|ngayong araw|ngayon\b|hoy|oggi|heute|aujourd.hui|hoje|اليوم|今天|今日|오늘|आज/i],
  ['week',/week|linggo|semana|settimana|woche|semaine|أسبوع|الأسبوع|本周|今週|이번 주|सप्ताह/i],
  ['year',/this year|taong ito|ngayong taon|este año|quest.anno|dieses jahr|cette année|este ano|هذا العام|今年|올해|इस साल/i],
  ['month',/month|buwan|mes\b|mese|monat|mois|mês|الشهر|本月|今月|이번 달|महीने/i],
];
const periodTitle = period => ({
  today:tr('Today'),yesterday:tr('Yesterday'),week:tr('This week'),lastWeek:tr('Last week'),
  month:tr('This month'),lastMonth:tr('Last month'),year:tr('This year'),
})[period];
const events = [
  ['accounts',/(?:open|switch|buksan|lumipat).*(?:account|profile)|cambiar cuenta|cambia account|konto wechseln|changer de compte|trocar de conta|تبديل الحساب|切换账户|アカウント切替|계정 전환|खाता बदल/i],
  ['purchase',/afford|buy|purchase|kaya (?:ko|ba)|bibili|comprar|acquistare|kaufen|acheter|أشتري|买得起|買える|구매|खरीद/i],
  ['allowance',/safe|allowance|can (?:i|we) spend|can (?:i|we) still spend|left to spend|may gastusin|pwedeng gastusin|puwede.*gastusin|kayang gastusin|puedo gastar|posso spendere|ausgeben|puis.je dépenser|posso gastar|يمكنني إنفاق|还能花|使える|쓸 수|खर्च कर सकता/i],
  ['bills',/bill|upcoming|renewal|subscription|bayarin|babayaran|singil|factura|bollett|rechnung|facture|fatura|فاتور|فواتير|账单|請求|청구|बिल/i],
  ['debt',/debt|loan|utang|pautang|deuda|debito|schulden|dette|dívida|دين|ديون|债务|借金|부채|कर्ज/i],
  ['retire',/retire|resign|stop working|financial independence|magretiro|pagreretiro|jubilación|pensione|rente\b|retraite|aposentadoria|تقاعد|退休|老後|은퇴|सेवानिवृत्ति/i],
  ['weather',/projection|cash.?flow|forecast|weather|daloy ng pera|pronóstico|prevision|prognose|prévision|previsão|توقع|预测|予測|예측|पूर्वानुमान/i],
  ['savings',/saving|emergency|ipon|naipon|ahorro|risparmi|ersparnis|épargne|poupança|ادخار|مدخر|存款|储蓄|貯金|저축|बचत/i],
  ['budget',/budget|badyet|presupuesto|bilancio|orçamento|ميزاني|预算|予算|예산|बजट/i],
  ['balance',/balance|worth|balanse|natitira|saldo|kontostand|solde|رصيد|余额|残高|잔액|शेष/i],
  ['income',/income|earned|received|kita|sahod|suweldo|sweldo|ingresos|entrate|einnahmen|revenu|renda|دخل|收入|収入|수입|आय/i],
  ['spending',/spend|spent|expense|gastos|ginasta|nagbayad|gaste|gasté|gasto|spes[eo]|ausgab|dépens|مصروف|أنفق|花了|支出|使った|지출|खर्च/i],
  ['planning',/plan|goal|travel|household|business|pamilya|negosyo|viagem|planung|خطة|计划|計画|계획|योजना/i],
];
export function localQuestion(text, previous) {
  const q = text.trim().normalize('NFC');
  const labels = quickQuestions();
  const quick = Object.keys(labels).find(k => labels[k] === q);
  const period = quick === 'spending' ? 'today' : periods.find(([,pattern])=>pattern.test(q))?.[0];
  const dated = period || /(?:^|\s)(?:7|30|90)\s*(?:days?|araw)\b/i.test(q);
  const named = quick || events.find(([,pattern])=>pattern.test(q))?.[0];
  const topic = named ||
    ((period && ['income','spending'].includes(previous?.topic) || dated && ['allowance','weather','bills'].includes(previous?.topic)) ? previous.topic : null);
  const days = /90|ninety/i.test(q) ? 90 : /30|thirty/i.test(q) || period === 'month' ? 30 :
    /7|seven/i.test(q) || period === 'week' || quick === 'allowance' ? 7 : topic === 'allowance' ? 7 : 30;
  return { topic, period:period || (previous?.topic === topic ? previous?.period : '') || 'month', days,
    // "And last month?" is still about the same kind of spending.
    category:!named && topic==='spending' && previous?.category || '' };
}

const row=(label,value)=>({label,value});
export function answerQuestion(frame, input, previous, now = new Date()) {
  const q = typeof input === 'string' ? input.trim() : '';
  const empty={topic:null,title:tr('Ask on this device'),rows:[],message:tr('Try a topic below or describe one transaction.')};
  if (!q || q.length>300 || /[\p{Cc}<>\u202a-\u202e\u2066-\u2069]/u.test(q)) return empty;
  const { money } = frame;
  const draft=spokenEntry(q,now);
  if (draft.ok) return {
    title:tr('Review transaction'), topic:'draft', rows:[row(draft.merchant, draft.amount+' '+(draft.currency||''))],
    action:'review', actionLabel:tr('Review transaction'), text:q,
  };
  return answerTopic(frame,localQuestion(q,previous))||empty;
}

/* The words the iPhone's own model picks (lib/questionReader.js) and what they are called here. */
const CHOICE_TOPIC={safeToSpend:'allowance',topCategories:'spending'};
const CHOICE_PERIOD={thisWeek:'week',thisMonth:'month',thisYear:'year'};
/** Answers a question the model on this iPhone sorted. Every figure still comes from the frame. */
export function answerChoice(frame, choice) {
  if(!choice) return null;
  const topic=CHOICE_TOPIC[choice.topic]||choice.topic;
  const days=choice.period==='today'?1:choice.period==='thisMonth'?30:choice.period==='thisWeek'||topic==='allowance'?7:30;
  return answerTopic(frame,{topic,period:CHOICE_PERIOD[choice.period]||choice.period||'month',days,category:choice.category||''});
}

function answerTopic(frame, context) {
  const { money } = frame;
  const {topic, period, days, category}=context;
  const rows=category&&topic==='spending'?frame.rows.filter(t=>categoryMatches(category,t.categoryId||t.category)):frame.rows;
  const answer={...context, title:quickQuestions()[topic]||tr('Financial planning'),rows:[]};
  if (topic==='spending' || topic==='income') {
    const isIncome=topic==='income';
    const [start,end]=windowFor(frame.today,period);
    const summary=flow(rows,start,end);
    const chart=[];
    const byDay=new Map();
    summary.current.forEach(item=>{
      if(item.type!==(isIncome?'income':'expense')) return;
      byDay.set(item.day,safe((byDay.get(item.day)||0)+item.amount));
    });
    for(let i=0;i<7;i++){
      const date=shiftDay(end,i-6);
      if(date>=start) chart.push({date,amount:byDay.get(date)||0});
    }
    const value=summary[topic];
    const labels=[row(periodTitle(period),money(value))];
    const groups=isIncome?[]:groupSpending(summary.current,'category');
    return {...answer,title:isIncome?tr('Income'):tr('Spending')+(category?' · '+tr(categoryOf(category).label):''),rows:labels,
      message:start===end?start:start+' – '+end,
      details:(category&&groups.length<2?[]:groups).slice(0,4).map(g=>row(tr(g.name||'Other'),money(g.amount))),
      chart:chart.length>1?chart:[]};
  }
  if (topic==='summary') {
    const [start,end]=windowFor(frame.today,period);
    const {income,spending,net}=flow(rows,start,end);
    return {...answer,title:periodTitle(period),message:start===end?start:start+' – '+end,
      rows:[row(tr('Income'),money(income)),row(tr('Spending'),money(spending)),row(tr('Net'),money(net))]};
  }
  // Names stay in the details, which are never read aloud.
  if (topic==='latest') return {...answer,title:tr('Recent transactions'),message:rows.length?undefined:tr('No transactions yet.'),
    details:rows.slice(0,3).map(t=>row(t.day+' · '+(t.merchant||tr(t.category||'Other')),(t.type==='income'?'+':'−')+money(t.amount)))};
  if (['allowance','bills','weather'].includes(topic)) {
    const {due,remaining,bills,daily,end}=coverage(frame,days);
    const horizon=days===1 ? tr('Today') : days===7 ? tr('Next 7 days') : days===90 ? tr('Next 90 days') : tr('Next 30 days');
    const amounts=[row(tr('Available money'),money(frame.cash)),row(tr('Bills'),money(due)),
      row(tr('Remaining'),money(remaining)),row(tr('Per day'),money(daily))];
    return {...answer,title:topic==='bills'?tr('Upcoming bills'):tr('Estimate')+' · '+horizon,
      message:topic==='bills'?horizon+' · '+end:tr('Available money less recorded bills. No future income or other spending included.'),
      rows:topic==='bills'?[row(tr('Bills'),money(due))]:amounts,
      details:bills.slice(0,6).map(b=>row(b.day+' · '+(b.name||tr('Bills')),money(b.due))),
      action:topic==='weather'?'weather':'planning',actionLabel:topic==='weather'?tr('Money weather'):tr('Financial planning')};
  }
  if(topic==='balance') return {...answer,title:tr('Net worth'),rows:[row(tr('Net worth'),money(frame.worth)),row(tr('Available money'),money(frame.cash))]};
  if(topic==='debt') return {...answer,rows:[row(tr('Debt'),money(frame.debt))],action:'planning',actionLabel:tr('Financial planning')};
  if(topic==='savings') return {...answer,rows:[row(tr('Savings'),money(frame.reserved))],
    details:[...frame.goals,...frame.plans].slice(0,5).map(g=>row(g.name,money(g.saved)+' / '+money(g.target))),action:'planning',actionLabel:tr('Financial planning')};
  const budgets=topic==='budget'&&category?frame.budgets.filter(b=>categoryMatches(category,b.category)):frame.budgets;
  if(topic==='budget'&&category&&!budgets.length) return null;
  if(topic==='budget') return {...answer,rows:budgets.slice(0,5).map(b=>row(b.name,money(b.left))),
    message:tr('Remaining')+' · '+tr('This month'),action:'budget',actionLabel:tr('Spending limits')};
  if(topic==='accounts') return {...answer,title:tr('MOVO accounts'), action:'accounts',actionLabel:tr('Switch account')};
  if(['planning','retire','purchase'].includes(topic)) return {...answer,rows:[row(tr('Available money'),money(frame.cash)),
    row(tr('Income')+' · '+tr('This month'),money(frame.current.income)),row(tr('Spending')+' · '+tr('This month'),money(frame.current.spending))],
    action:topic,actionLabel:topic==='purchase'?tr('Purchase impact'):tr('Financial planning')};
  return null;
}

export function spokenAnswer(answer) {
  if (!answer || answer.topic==='draft') return '';
  // Only speak localized labels and numerical values. Free-form merchant,
  // category, goal and bill names can contain sensitive or hostile text.
  return [answer.title, ...(answer.topic==='budget'?[]:answer.rows.map(r=>r.label+' '+r.value)),answer.message].filter(Boolean).join('. ');
}
