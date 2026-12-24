import fs from 'fs';
import { buildFlow } from '../../components/MoneyFlow';
import { financialFrame } from '../finance/frame';
import { shiftDay } from '../units';
import { appleIds, cardIds, cleanConfig, destination, ids, mixParts, titleOf, widgetAccess } from './catalog';
import { flowColumns, shares } from './detail';
import { widgetModel } from './data';
import { widgetPacket } from './packet';
import { c, entitlement, f, instant, planningData, subscriptions, summary, today, txs } from './testCards';

const model=(key,x={},data=f)=>widgetModel(key,c,data,{privacy:false,...x},'aries',instant,true);
const packet=(cards,edit={})=>widgetPacket({...c,...edit},f,{enabled:true,cards},'leo',false,instant,true);
const everything=x=>Object.fromEntries(cardIds(true).map(key=>[key,{privacy:false,...x}]));

test('Android and the web keep their twenty-four cards and their exact packet',()=>{
  expect(cardIds(false)).toBe(ids);
  expect(cardIds()).toHaveLength(24);
  expect(cardIds(true)).toEqual([...ids,...appleIds]);
  const plain=widgetPacket(c,f,{enabled:true,cards:everything({names:true,parts:mixParts})},'leo',false,instant);
  expect(Object.keys(plain)).toEqual(['version','issued','expires','rows']);
  expect(plain.version).toBe(1);
  expect(plain.rows.map(row=>row.key).every(key=>ids.includes(key))).toBe(true);
  for(const row of plain.rows)expect(Object.keys(row)).toHaveLength(row.hidden?7:14);
  expect(()=>widgetModel('mix',c,f,{},'aries',instant,false)).toThrow();
});
test.each([['day',14],['week',8],['month',12]])('Money Flow by %s has the columns and totals of the Home card',(range,count)=>{
  const home=buildFlow(txs,range,new Date(instant),{},new Date(instant));
  const columns=flowColumns(f.rows,range,today,'en-PH');
  expect(columns).toHaveLength(count);
  expect(columns.map(n=>[n.income/100,n.expense/100])).toEqual(home.map(n=>[n.income,n.expense]));
  const m=model('flow',{range});
  const income=home.reduce((n,b)=>n+b.income,0),expense=home.reduce((n,b)=>n+b.expense,0);
  expect(m.items.map(n=>[n.label,n.value,n.tone])).toEqual([['In',f.money(income*100),'in'],['Out',f.money(Math.round(expense*100)),'out']]);
  expect(m.primary).toBe((income<expense?'−':'+')+f.money(Math.round(Math.abs(income-expense)*100)));
  expect(m.points).toHaveLength(count*2);
  expect(m.labels).toHaveLength(count);
  // A small amount beside a large one still leaves a mark, and nothing leaves none.
  m.points.forEach((n,i)=>expect(n>0).toBe((i%2?home[(i-1)/2].expense:home[i/2].income)>0));
});
test('the period of Money Flow reads like Home',()=>{
  expect(model('flow').secondary).toBe('Apr 30 – May 13');
  expect(model('flow').labels).toEqual(['30','1','2','3','4','5','6','7','8','9','10','11','12','13']);
  expect(flowColumns([],'month','2026-01-31','en-PH').map(n=>n.day.slice(0,7))[0]).toBe('2025-02');
});
test('Financial planning shows the figures of the Home card, and only accounts without a sign-in',()=>{
  const money=n=>f.money(Math.round(n*100));
  const m=model('planning');
  expect(m.primary).toBe(money(summary.position.netWorth));
  expect(m.items.map(n=>[n.label,n.value,n.note])).toEqual([
    ['Assets',money(summary.position.assets),''],['Liabilities',money(summary.position.liabilities),''],
    ['Bills due',money(summary.bills.dueThisMonth),summary.bills.overdueCount+' overdue'],
    ['Loans & debts',money(summary.loans.total),'1 active'],['Owed to you',money(summary.receivables.total),'1 active'],
    ['Goals & Plans',money(summary.goals.saved),'25% saved']]);
  expect(summary.bills.overdueCount).toBe(1);
  expect(m.items[2].tone).toBe('alert');
  const guest=financialFrame(c,{...planningData,cloud:false});
  expect(model('planning',{},guest).items.map(n=>n.label)).toEqual(['Assets','Liabilities']);
});
test('the donut has the largest categories, folds the rest and custom names into Other, and adds up to 100',()=>{
  const m=model('categories',{period:'year'});
  expect(m.items).toHaveLength(6);
  expect(m.items[5]).toMatchObject({label:'Other',symbol:'other'});
  expect(m.items.reduce((n,i)=>n+i.share,0)).toBe(100);
  expect(m.primary).toBe(f.money(f.rows.filter(r=>r.type==='expense'&&r.day>='2026').reduce((n,r)=>n+r.amount,0)));
  expect(JSON.stringify(m.items)).not.toMatch(/secret/);
  expect(shares([1,1,1])).toEqual([34,33,33]);
  expect(shares([0,0])).toEqual([0,0]);
  expect(shares([999999,1])).toEqual([100,0]);
  expect(model('categories',{period:'today',wallet:'gone'}).state).toBe('empty');
});
test('names stay inside MOVO until the person asks for them, one card at a time',()=>{
  const without=packet(everything());
  expect(JSON.stringify(without)).not.toMatch(/Private|Caf|Jeepney|Employer|Boutique|secret|actor/);
  const recent=model('recent');
  expect(recent.items[0]).toEqual({label:'Food & Dining',value:'−'+f.money(25000),note:'Today',symbol:'food',tone:'out',share:0});
  expect(recent.items[1]).toMatchObject({label:'Income',value:'+'+f.money(90000),tone:'in'});
  expect(recent.items).toHaveLength(6);
  const named=packet({recent:{privacy:false,names:true},renewals:{privacy:false}});
  expect(JSON.stringify(named.rows[0].items)).toMatch(/Jeepney/);
  expect(JSON.stringify(named.rows[1].items)).not.toMatch(/stream/);
  expect(model('renewals',{names:true}).items[0]).toMatchObject({label:'Private stream',note:'Tomorrow',value:f.money(54900)});
  expect(model('bills').items[0]).toMatchObject({label:'Bill',tone:'alert',note:expect.stringMatching(/^Overdue · /)});
});
test('no shop name can make the widget refuse the packet',()=>{
  const named=packet({recent:{privacy:false,names:true}});
  expect(named.rows[0].items[0].label).toBe('Corner  b Café /b');
  const strange=['\ud83d','\u202eevil','a\nb','<>','\u0007','👨‍👩‍👧‍👦'.repeat(30),'   '];
  const frame={...f,rows:strange.slice(0,6).map((merchant,i)=>({...f.rows[0],id:i,merchant}))};
  const lines=model('recent',{names:true},frame).items;
  expect(lines).toHaveLength(6);
  for(const {label} of lines) {
    expect(label.length).toBeGreaterThan(0);
    expect(Array.from(label).length).toBeLessThanOrEqual(40);
    expect(label).not.toMatch(/[\p{Cc}\p{Cs}<>\u202a-\u202e]/u);
  }
  expect(lines[3].label).toBe('Food & Dining');
});
test('a mixed widget carries only the parts a plan allows, each masked like a card of its own',()=>{
  const parts=['categories','flow','recent'];
  const open=packet({mix:{privacy:false,parts,shuffle:false}});
  expect(open.rows).toEqual([{key:'mix',title:titleOf('mix'),accent:'leaf',theme:'system',style:'bars',sign:'leo',hidden:true,tiles:[]}]);
  expect(open.mix.shuffle).toBe(false);
  expect(open.mix.rows.map(row=>row.key)).toEqual(['flow','recent','categories']);
  expect(open.mix.rows.every(row=>!row.hidden&&row.items.length>1)).toBe(true);
  for(const row of packet({mix:{parts}}).mix.rows)expect(Object.keys(row)).toHaveLength(8);
  for(const row of widgetPacket(c,f,{enabled:true,cards:{mix:{privacy:false}}},'leo',true,instant,true).mix.rows)expect(row.hidden).toBe(true);
  expect(packet({flow:{}}).mix).toBeNull();
  // Money Flow and the donut need a plan. A plan that ends takes them away and leaves what is free.
  const gold={active:true,tier:'pro',expiresAt:entitlement.expiresAt};
  expect(widgetAccess('mix',null,instant)).toBe(false);
  expect(packet({mix:{parts}},{entitlement:gold}).mix.rows.map(row=>row.key)).toEqual(['flow','recent']);
  expect(packet({mix:{}},{entitlement:gold}).mix.rows.map(row=>row.key)).toEqual(['flow','recent','planning','renewals']);
});
test('Week by category has seven days, today first, of the four usual categories or the ones a person chose',()=>{
  const m=model('glance');
  expect(m.tiles).toEqual([{key:'food',label:'Food'},{key:'bills',label:'Bills'},{key:'shopping',label:'Shopping'},{key:'transport',label:'Transport'}]);
  expect(m.days.map(day=>day.label)).toEqual(['Today','Yesterday','May 11','May 10','May 9','May 8','May 7']);
  expect(m.days[0]).toEqual({label:'Today',mark:'13',total:f.money(25000),height:21,
    values:[f.money(25000),f.money(0),f.money(0),f.money(0)],shares:[100,0,0,0]});
  // The tallest bar is the week's highest day, and a day without spending has none.
  expect(m.days.map(day=>[day.mark,day.height])[5]).toEqual(['8',100]);
  expect(m.days.filter(day=>!day.height).every(day=>day.shares.every(n=>n===0))).toBe(true);
  expect(m.days[1].values[3]).toBe(f.money(8050));
  expect([m.primary,m.secondary]).toEqual([f.money(25000),'Out · Today']);
  // Rent on May 8 is in that day's total, and only its own category shows it: the bar leaves it open.
  expect([m.days[5].total,m.days[5].shares]).toEqual([f.money(120000),[0,0,0,0]]);
  const own=model('glance',{tiles:['health','housing','made up']});
  expect(own.tiles.map(tile=>tile.key)).toEqual(['housing','health']);
  expect(own.days[5].shares).toEqual([100,0]);
  expect(cleanConfig(c,{tiles:Array(20).fill('food')},instant).tiles).toEqual(['food']);
  expect(model('glance',{wallet:'gone'}).state).toBe('empty');
});
test('the categories of Week by category outlive its amounts, and say nothing about them',()=>{
  const [row]=packet({glance:{}}).rows;
  expect(row).toEqual({key:'glance',title:'Week by category',accent:'leaf',theme:'system',style:'bars',sign:'leo',hidden:true,
    tiles:model('glance').tiles});
  expect(packet({glance:{privacy:false}}).rows[0].days).toHaveLength(7);
  for(const other of packet(everything({parts:mixParts})).rows)if(other.key!=='glance')expect(other.tiles).toEqual([]);
  expect(widgetPacket(c,f,{enabled:true,cards:{glance:{}}},'leo',false,instant)).toBeNull();
});
test('the widget learns which mascots the plan includes, and nothing else about it',()=>{
  expect(packet({daily:{}}).signs).toHaveLength(12);
  expect(packet({daily:{}},{entitlement:null}).signs).toEqual(['aries']);
  expect(Object.keys(packet(everything({parts:mixParts}))).sort()).toEqual(['expires','issued','mix','rows','signs','version']);
});
test('even the longest text in every card stays under the size the widget reads',()=>{
  const long='ก'.repeat(120);
  const rows=f.rows.map(row=>({...row,merchant:long}));
  const obligations=Array.from({length:12},(_,i)=>({id:'x'+i,name:long,day:shiftDay(today,i),due:99999999999,sub:true}));
  const big={...f,rows,obligations,money:()=>'฿'+'9'.repeat(53)};
  const tiles=['food','transport','housing','bills','shopping','health','personal_care','entertainment'];
  const data=widgetPacket(c,big,{enabled:true,cards:everything({names:true,parts:mixParts,period:'year',tiles})},'leo',false,instant,true);
  expect(data.rows).toHaveLength(27);
  expect(data.mix.rows).toHaveLength(mixParts.length);
  expect(new TextEncoder().encode(JSON.stringify(data)).length).toBeLessThan(49152);
});
test('the Swift tests read exactly what the app writes',()=>{
  // scripts/companion/CardPacketTests.swift opens this file on the Mac. To write it again: UPDATE_WIDGET_PACKET=1
  const file='scripts/companion/packet.fixture.json',data=packet(everything({names:true,parts:mixParts,period:'year'}));
  if(process.env.UPDATE_WIDGET_PACKET)fs.writeFileSync(file,JSON.stringify(data,null,1)+'\n');
  // The hour depends on the time zone of the computer that wrote the file.
  expect({...JSON.parse(fs.readFileSync(file,'utf8')),issued:data.issued,expires:data.expires}).toEqual(data);
});
test('a card opens its own screen',()=>{
  const go=jest.fn();
  destination('planning',{...c,go,entitlement:{...entitlement,expiresAt:'2099-01-01T00:00:00Z',companion:{edition:'platinum',expiresAt:'2099-01-01T00:00:00Z'}}},{});
  expect(go).toHaveBeenCalledWith('FinancialPlanning');
});
