import { t as tr } from '../../lib/i18n';
import { categoryOf } from '../../lib/categories';
import { coverage, flow, windowFor } from '../finance/frame';
import { civilDay, safe, shiftDay, total } from '../units';
import { tilesOf } from './catalog';
import { dateParts, dateText, publicCategory, short } from './text';

// The iPhone cards with a layout of their own: labelled lines and named bars, from the same figures as Home.
// A line is only ever display text. Names of shops, bills and subscriptions need the person's own choice.
const MOST=6;
const line=(label,value,{note='',symbol='',tone='plain',share=0}={})=>
  ({label:short(label,40),value:short(value),note:short(note,40),symbol,tone,share});
const localeOf=c=>c.lang?.locale||'en-PH';

function near(day,today,locale) {
  const days=civilDay(day)-civilDay(today);
  return days===0?tr('Today'):days===-1?tr('Yesterday'):days===1?tr('Tomorrow'):dateText(day,locale);
}
const dayMark=(day,locale)=>dateParts(day,locale,{day:'numeric'}).find(part=>part.type==='day').value;
/** Days, weeks or months ending today, as in Home's Money Flow. */
export function flowColumns(rows,range,today,locale) {
  let keys,label,indexOf;
  if(range==='month') {
    const [year,month]=today.split('-').map(Number);
    keys=Array.from({length:12},(_,i)=>new Date(Date.UTC(year,month-12+i,1)).toISOString().slice(0,10));
    label=day=>dateText(day,locale,{month:'narrow'});
    indexOf=day=>keys.indexOf(day.slice(0,7)+'-01');
  } else {
    const step=range==='week'?7:1,count=range==='week'?8:14;
    const last=range==='week'?windowFor(today,'week')[0]:today;
    keys=Array.from({length:count},(_,i)=>shiftDay(last,(i-count+1)*step));
    label=range==='week'?day=>dateText(day,locale,{month:'numeric',day:'numeric'}):
      day=>dayMark(day,locale);
    indexOf=day=>Math.floor((civilDay(day)-civilDay(keys[0]))/step);
  }
  const columns=keys.map(day=>({day,label:label(day),income:0,expense:0}));
  for(const row of rows) {
    const column=row.day<=today&&columns[indexOf(row.day)];
    if(column)column[row.type]=safe(column[row.type]+row.amount);
  }
  return columns;
}

/** Whole percentages that add up to exactly 100. */
export function shares(amounts) {
  const all=total(amounts);
  if(!(all>0))return amounts.map(()=>0);
  const exact=amounts.map(n=>n*100/all),whole=exact.map(Math.floor);
  const order=exact.map((n,i)=>[n-whole[i],i]).sort((a,b)=>b[0]-a[0]||a[1]-b[1]);
  for(let left=100-whole.reduce((a,b)=>a+b,0),i=0;left>0;left--,i++)whole[order[i][1]]++;
  return whole;
}

const cards={
  flow({c,f,x,rows,money}) {
    const locale=localeOf(c),columns=flowColumns(rows,x.range,f.today,locale);
    const income=total(columns.map(n=>n.income)),expense=total(columns.map(n=>n.expense)),net=safe(income-expense);
    const month=x.range==='month'?{month:'short',year:'numeric'}:undefined;
    return {primary:(net<0?'−':'+')+money(Math.abs(net)),
      secondary:dateText(columns[0].day,locale,month)+' – '+dateText(x.range==='day'?f.today:columns[columns.length-1].day,locale,month),
      points:columns.flatMap(n=>[n.income,n.expense]),labels:columns.map(n=>short(n.label,8)),
      items:[line(tr('In'),money(income),{tone:'in'}),line(tr('Out'),money(expense),{tone:'out'})]};
  },
  recent({c,f,x,rows,money}) {
    // The latest records, like Home. A month that has just begun must not empty the card.
    const recent=flow(rows,'0001-01-01',f.today).current.slice(0,MOST);
    if(!recent.length)return null;
    return {items:recent.map(row=>{
      const kind=row.type==='income'?tr('Income'):publicCategory(row.categoryId||row.category);
      const name=x.names&&short(row.merchant).trim();
      const day=near(row.day,f.today,localeOf(c));
      return line(name||kind,(row.type==='income'?'+':'−')+money(row.amount),{note:name?kind+' · '+day:day,
        symbol:row.type==='income'?'income':categoryOf(row.categoryId||row.category).primary,tone:row.type==='income'?'in':'out'});
    })};
  },
  glance,
  bills:upcoming,
  renewals:upcoming,
  planning({c,f,money}) {
    const p=f.planning,active=n=>tr('{n} active',{n});
    return {primary:money(f.worth),secondary:tr('Net worth'),detail:'',points:[],items:[
      line(tr('Assets'),money(f.assets),{symbol:'wallet'}),
      line(tr('Liabilities'),money(f.debt),{symbol:'layers'}),
      ...(p?[
        line(tr('Bills due'),money(p.bills),{symbol:'calendar',tone:p.overdue?'alert':'plain',
          note:p.overdue?tr('{n} overdue',{n:p.overdue}):p.next?tr('Next due {date}',{date:dateText(p.next,localeOf(c))}):tr('This month')}),
        line(tr('Loans & debts'),money(p.loans),{symbol:'bank',note:active(p.loanCount)}),
        line(tr('Owed to you'),money(p.owed),{symbol:'person',note:active(p.owedCount)}),
        line(tr('Goals & Plans'),money(p.saved),{symbol:'target',note:p.goalCount?tr('{n}% saved',{n:p.percent}):active(0),share:p.percent}),
      ]:[]),
    ]};
  },
  categories({rows,start,end,periodName,money}) {
    const groups=new Map();
    for(const row of flow(rows,start,end).current) {
      if(row.type!=='expense')continue;
      const key=categoryOf(row.categoryId||row.category).primary;
      groups.set(key,safe((groups.get(key)||0)+row.amount));
    }
    if(!groups.size)return null;
    // A person's own category names count under Other, which is always last.
    const ranked=[...groups].filter(([key])=>key!=='other').sort((a,b)=>b[1]-a[1]);
    const rest=safe(total(ranked.slice(MOST-1).map(([,n])=>n))+(groups.get('other')||0));
    const slices=[...ranked.slice(0,MOST-1),...(rest>0?[['other',rest]]:[])];
    const percent=shares(slices.map(([,n])=>n));
    return {primary:money(total(slices.map(([,n])=>n))),secondary:periodName,detail:'',points:[],
      items:slices.map(([key,n],i)=>line(publicCategory(key),money(n),{note:(percent[i]||'<1')+'%',symbol:key,share:percent[i]}))};
  },
};
/** The last seven days, today first: what went out, and how much of it each chosen category took. */
function glance({c,f,x,rows,money}) {
  const locale=localeOf(c),keys=tilesOf(x);
  const week=Array.from({length:7},(_,i)=>{
    const day=shiftDay(f.today,-i),{current,spending}=flow(rows,day,day);
    return {day,spending,sums:keys.map(key=>total(current.filter(row=>row.type==='expense'&&
      categoryOf(row.categoryId||row.category).primary===key).map(row=>row.amount)))};
  });
  const most=Math.max(...week.map(day=>day.spending));
  const days=week.map(({day,spending,sums})=>({label:short(near(day,f.today,locale),20),mark:short(dayMark(day,locale),8),
    total:short(money(spending)),height:spending>0?Math.max(4,Math.round(spending*100/most)):0,values:sums.map(n=>short(money(n))),
    // What the shares leave open is everything else.
    shares:shares([...sums,Math.max(0,safe(spending-total(sums)))]).slice(0,-1)}));
  return {primary:days[0].total,secondary:tr('Out')+' · '+tr('Today'),detail:'',points:[],items:[],days};
}
function upcoming({key,c,f,x,money}) {
  const list=coverage(f,30).bills.filter(b=>key==='bills'||b.sub);
  return {primary:money(total(list.map(b=>b.due))),secondary:tr('Next 30 days'),detail:'',points:[],
    items:list.slice(0,MOST).map(b=>{
      const late=b.day<f.today,day=near(b.day,f.today,localeOf(c));
      return line(x.names&&short(b.name).trim()||(b.sub?tr('Subscription'):tr('Bill')),money(b.due),
        {note:late?tr('Overdue')+' · '+day:day,symbol:b.sub?'renew':'calendar',tone:late?'alert':'plain'});
    })};
}
/** Undefined for a card without a layout of its own, null when there is nothing to show yet. */
export const cardDetail=(key,data)=>Object.hasOwn(cards,key)?cards[key]({...data,key}):undefined;
