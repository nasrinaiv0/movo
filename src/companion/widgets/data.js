import { t as tr } from '../../lib/i18n';
import { categoryMatches } from '../../lib/spendingLimits';
import { cachedMarket } from '../../lib/crypto';
import { normalizeCryptoHolding } from '../../lib/cryptoPortfolio';
import { coverage, flow, groupSpending, windowFor } from '../finance/frame';
import { civilDay, currencyText, digits, safe, shiftDay, total } from '../units';
import { categories, cardIds, cleanConfig, dated, detailed, mixParts, scoped, signs, tilesOf, titleOf, widgetAccess } from './catalog';
import { cardDetail } from './detail';
import { publicCategory, short, tileName } from './text';

const unit=(v,maximum)=>Math.max(0,Math.min(100,Math.round(v*100/Math.max(1,maximum))));
const duration=(from,until)=>civilDay(until)-civilDay(from);
const labelPeriod=p=>({today:tr('Today'),week:tr('This week'),month:tr('This month'),lastMonth:tr('Last month'),year:tr('This year')})[p];
const minus='−';

// Avoid floating multiplication and double-rounding for fractional crypto units and FX.
function parts(value) {
  const match=/^(\d{1,20})(?:\.(\d{1,20}))?(?:e([+-]?\d{1,2}))?$/i.exec(String(value));
  if(!match)throw new RangeError('invalid_ratio');
  let n=BigInt(match[1]+(match[2]||''));
  const power=Number(match[3]||0)-(match[2]?.length||0);
  if(power>0)n*=BigInt(10)**BigInt(power);
  return [n,power<0?BigInt(10)**BigInt(-power):BigInt(1)];
}
export function price(quantity,amount,code) {
  const [a,b]=parts(quantity),[d,e]=parts(amount);
  return safe(Number((a*d*BigInt(10)**BigInt(digits(code))+b*e/BigInt(2))/(b*e)));
}
function formatter(c,f,code) {
  if(!code||code===f.code)return f.money;
  const fx=c.fx;
  if(!fx?.live||!fx.at||!Number.isFinite(fx.rates[code])||!Number.isFinite(fx.rates[f.code]))throw new Error('rate_missing');
  const [a,b]=parts(fx.rates[code]),[d,e]=parts(fx.rates[f.code]);
  if(!a||!d)throw new Error('rate_missing');
  const den=d*b*BigInt(10)**BigInt(digits(f.code));
  return value=>{
    const numerator=BigInt(Math.abs(safe(value)))*a*e*BigInt(10)**BigInt(digits(code));
    const converted=safe(Math.sign(value)*Number((numerator+den/BigInt(2))/den));
    return currencyText(converted,code,c.lang?.locale||'en-PH');
  };
}

function graph(rows,start,end,field,length) {
  const days=duration(start,end)+1;
  const step=Math.max(1,Math.ceil(days/length));
  const points=Array(Math.ceil(days/step)).fill(0);
  for(const t of rows) {
    if(t.type!==field||t.day<start||t.day>end)continue;
    const index=Math.floor(duration(start,t.day)/step);
    points[index]=safe(points[index]+t.amount);
  }
  return points;
}
const progress=(amount,limit)=>limit>0?[unit(amount,limit)]:[];
function item(primary,secondary='',points=[],detail='',local=[]) {
  return {primary,secondary,points,detail,local};
}
function investments(c,f,money) {
  const saved=c.prefs?.cryptoHoldings;
  if(!Array.isArray(saved)||!saved.length)return null;
  const owned=saved.map(normalizeCryptoHolding);
  if(owned.some(r=>!r||r.quote!==f.code))return null;
  const costs=owned.map(r=>r.averageCost==null?null:price(r.quantity,r.averageCost,r.quote));
  const spent=costs.includes(null)?null:total(costs);
  const market=cachedMarket(f.code);
  const coins=owned.map(r=>market?.coins?.find(coin=>coin.id===r.coinId));
  if(coins.some(coin=>!coin?.updatedAt))return spent==null?null:item(money(spent),tr('Cost basis'),[],tr('Crypto market'));
  const date=new Date(Math.min(...coins.map(coin=>Date.parse(coin.updatedAt)))).toISOString().slice(0,10);
  const value=total(owned.map((r,i)=>price(r.quantity,coins[i].price,r.quote)));
  return item(money(value),spent==null?tr('Crypto market'):tr('Gain / loss')+' · '+money(safe(value-spent)),[],date);
}
function challenge(frame,rows) {
  // Count only completed days following an actual record. Empty history is unknown.
  if(!rows.length)return null;
  const days=new Set(rows.filter(t=>t.type==='expense').map(t=>t.day));
  const first=rows.reduce((day,r)=>r.day<day?r.day:day,frame.today);
  let day=shiftDay(frame.today,-1),count=0;
  while(day>=first&&!days.has(day)&&count<3660){count++;day=shiftDay(day,-1);}
  const last7=Array.from({length:7},(_,i)=>shiftDay(frame.today,i-7));
  return item(String(count)+(count===3660?'+':''),tr('Days'),last7.map(day=>day>=first&&!days.has(day)?1:0),tr('Through yesterday'));
}
export function widgetContent(key,c,f,x,apple=false) {
  const money=formatter(c,f,x.currency);
  if(scoped.has(key)&&x.wallet&&!f.accounts.some(a=>a.id===x.wallet))return null;
  const rows=scoped.has(key)&&x.wallet?f.rows.filter(r=>r.wallet===x.wallet):f.rows;
  const chosen=categories.has(key)&&x.category?
    rows.filter(t=>t.type!=='expense'||categoryMatches(x.category,t.categoryId||t.category)):rows;
  const period=dated.has(key)?x.period:'month';
  const [start,end]=windowFor(f.today,period);
  const periodName=labelPeriod(period);
  const income=tr('Income'),expenses=tr('Expenses');
  if(apple) {
    const detail=cardDetail(key,{c,f,x,rows:chosen,start,end,periodName,money});
    if(detail===null)return null;
    if(detail) {
      const plain=['planning','glance'].includes(key)?item(''):widgetContent(key,c,f,x);
      return plain&&{...plain,...detail};
    }
  }
  switch(key) {
    case 'daily': {
      const day=flow(chosen,f.today,f.today);
      return item(money(day.spending),expenses,[day.income,day.spending],income+' · '+money(day.income));
    }
    case 'flow': {
      const month=flow(rows,start,end);
      const outflow=graph(rows,start,end,'expense',7);
      return item(money(month.net),periodName,graph(rows,start,end,'income',7).flatMap((value,i)=>[value,outflow[i]]),income+' '+money(month.income)+' · '+expenses+' '+money(month.spending));
    }
    case 'worth':return item(money(f.worth),tr('Net worth'),[Math.max(0,f.assets),f.debt],tr('Assets')+' '+money(f.assets)+' · '+tr('Debt')+' '+money(f.debt));
    case 'spending':case 'heatmap':{
      const values=graph(chosen,start,end,'expense',key==='heatmap'?35:14);
      return item(money(total(values)),periodName,values,start+' – '+end);
    }
    case 'recent': {
      const recent=flow(rows,start,end).current.slice(0,4);
      if(!recent.length)return null;
      const amounts=recent.map(t=>(t.type==='income'?'+':minus)+money(t.amount));
      return item(amounts[0],recent[0].day,[],amounts.slice(1,3).join(' · '),recent.map((r,i)=>[r.merchant,amounts[i]]));
    }
    case 'quick':return item(tr('Add transaction'),tr('Expense')+' · '+income);
    case 'assets':return item(money(f.assets),f.today,f.accounts.map(a=>Math.max(0,a.balance)).slice(0,12),tr('Net worth')+' · '+money(f.worth));
    case 'goals':case 'plans':{
      const goals=key==='plans'?f.plans:f.goals;
      const requested=x.goal&&x.goal.startsWith(key+'/')?x.goal.slice(key.length+1):'';
      const g=requested?goals.find(g=>g.id===requested):[...goals].sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'))[0];
      if(!g||!(g.target>0))return null;
      if(g.due)civilDay(g.due);
      return item(money(g.saved),'/ '+money(g.target),progress(g.saved,g.target),g.due,[[g.name,money(Math.max(0,g.target-g.saved))]]);
    }
    case 'limits':{
      const b=f.budgets.filter(b=>b.limit>0&&(!x.category||categoryMatches(x.category,b.category)))
        .sort((a,b)=>b.spent/b.limit-a.spent/a.limit)[0];
      return b?item(money(b.left),tr('Remaining')+' · '+publicCategory(b.category),progress(b.spent,b.limit),
        tr('This month')+' · '+money(b.limit)):null;
    }
    case 'bills':case 'renewals':case 'calendar':{
      const list=coverage(f,30).bills.filter(b=>key!=='renewals'||b.sub);
      if(!list.length)return item(money(0),tr('Next 30 days'),[],tr('Bills'));
      const first=list[0];
      const dates=new Set(list.map(b=>b.day));
      return item(key==='calendar'?String(dates.size):money(first.due),first.day,
        key==='calendar'?Array.from({length:30},(_,i)=>dates.has(shiftDay(f.today,i))?100:0):[],
        tr('Next 30 days')+' · '+money(total(list.map(b=>b.due))),list.slice(0,4).map(b=>[b.name||b.day,money(b.due)]));
    }
    case 'debt':return item(money(f.debt),f.today,[],tr('Net worth')+' · '+money(f.worth));
    case 'emergency':{
      const emergency=[...f.goals.map(g=>({...g,key:'goals/'+g.id})),...f.plans.map(g=>({...g,key:'plans/'+g.id}))].find(g=>g.key===x.goal);
      if(!emergency)return null;
      const previous=flow(f.rows,...windowFor(f.today,'lastMonth'));
      const months=previous.spending?safe(Number(BigInt(Math.max(0,emergency.saved))*BigInt(10)/BigInt(previous.spending)))/10:null;
      return item(money(emergency.saved),months==null?tr('Savings'):String(months)+' '+tr('months'),
        progress(emergency.saved,emergency.target),tr('Last month')+' · '+money(previous.spending),[[emergency.name,tr('Savings')]]);
    }
    case 'payday':{
      if(!x.payday)return null;
      const days=duration(f.today,x.payday);
      return days<0?null:item(String(days),tr('Days'),[],x.payday);
    }
    case 'safe':case 'forecast':{
      const days=key==='safe'?7:30;
      const {remaining,daily,due}=coverage(f,days);
      return item(money(key==='safe'?daily:remaining),key==='safe'?tr('Per day')+' · '+tr('Next 7 days'):tr('Estimate')+' · '+tr('Next 30 days'),
        Array.from({length:days},(_,i)=>Math.max(0,safe(f.cash-total(f.obligations.filter(b=>b.day<=shiftDay(f.today,i)).map(b=>b.due))))),
        tr('Bills')+' · '+money(due));
    }
    case 'investments':return investments(c,f,money);
    case 'categories':{
      const groups=groupSpending(flow(chosen,start,end).current,'category');
      const top=groups[0];
      return top?item(money(top.amount),publicCategory(top.name),groups.slice(0,7).map(g=>g.amount),periodName,
        groups.slice(0,4).map(g=>[g.name,money(g.amount)])):null;
    }
    case 'challenge':return challenge(f,chosen);
    case 'insights':{
      if(!x.insights)return null;
      const previous=flow(f.rows,...windowFor(f.today,'lastWeek'));
      const current=flow(f.rows,...windowFor(f.today,'week'));
      if(!previous.current.length||!current.current.length)return null;
      const elapsed=duration(windowFor(f.today,'week')[0],f.today);
      const last=windowFor(f.today,'lastWeek')[0];
      const prior=flow(previous.current,last,shiftDay(last,elapsed));
      return item(money(safe(current.spending-prior.spending)),tr('Spending')+' · '+tr('This week'),[prior.spending,current.spending],tr('Same days last week'));
    }
    case 'companion':{
      const due=coverage(f,7);
      return item(x.garden?tr('Garden'):tr('Living companion'),due.remaining<0?tr('Upcoming bills'):tr('Savings goals'),
        x.garden?progress(f.reserved,Math.max(0,f.assets)):[],f.today);
    }
    default:return null;
  }
}

/** The parts of a mixed widget that this person may see: their own choice, or a balanced start. */
export function mixOf(c,x,now=Date.now()) {
  const allowed=keys=>keys.filter(key=>widgetAccess(key,c.entitlement,now));
  const own=allowed(x.parts);
  if(own.length)return own;
  const start=allowed(['flow','recent','planning','categories','renewals']);
  return start.length>1?start:allowed(mixParts).slice(0,5);
}
export function widgetModel(key,c,f,options,defaultSign,now=Date.now(),apple=detailed()) {
  if(!cardIds(apple).includes(key))throw new Error('widget');
  const x=cleanConfig(c,options,now);
  const title=titleOf(key);
  const sign=x.sign|| (signs.includes(defaultSign)?defaultSign:'aries');
  const shell={key,title,sign,theme:x.theme,accent:x.accent,style:['calendar','heatmap'].includes(key)?'tiles':x.style,garden:key==='companion'&&x.garden,
    ...(key==='glance'?{tiles:tilesOf(x).map(id=>({key:id,label:short(tileName(id),40)}))}:{})};
  if(!widgetAccess(key,c.entitlement,now))return {...shell,state:'locked'};
  if(!c.workspaceReady||!c.show||!c.profileCurrent()||!f||f.owner!==(c.session?.user?.id||null)||
      f.epoch!==c.workspaceEpoch||f.today!==c.today||f.code!==c.base)return {...shell,state:'hidden'};
  if(key==='mix')return {...shell,state:'ready',primary:'',secondary:'',detail:'',points:[],shuffle:x.shuffle,
    parts:mixOf(c,x,now).map(part=>widgetModel(part,c,f,x,sign,now,apple))};
  try {
    const info=widgetContent(key,c,f,x,apple);
    if(!info)return {...shell,state:'empty'};
    const max=Math.max(1,...info.points);
    const points=info.points.length===1&&['limits','plans','goals','companion','emergency'].includes(key)?info.points:
      info.points.map(n=>apple&&n>0?Math.max(1,unit(n,max)):unit(n,max));
    const fx=f.converted||x.currency&&x.currency!==f.code;
    return {...shell,state:'ready',primary:short(info.primary),secondary:short(info.secondary),detail:short(info.detail,94),
      points,local:info.local,estimate:!!fx,asOf:fx?(c.fx?.live&&c.fx?.at?new Date(c.fx.at).toISOString().slice(0,10):f.rateDate||''):'',pose:key==='companion'&&coverage(f,7).remaining<0?'umbrella':'rest',
      ...(apple?{items:info.items||[],labels:info.labels||[],days:info.days||[]}:{})};
  } catch{return {...shell,state:'empty'};}
}
