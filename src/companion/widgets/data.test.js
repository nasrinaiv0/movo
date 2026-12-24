import { readAppUrl } from '../../lib/native';
import { financialFrame } from '../finance/frame';
import { ids, widgetAccess, cleanConfig, destination } from './catalog';
import { widgetModel, widgetContent, price } from './data';
import { widgetPacket } from './packet';
import { delivery } from './bridge';
import { actions, appleIds, tileIds, validLaunch } from './routes';

const instant=new Date(2026,4,13,15).valueOf();
const expiresAt=new Date(instant+7200000).toISOString();
const entitlement={active:true,tier:'pro_plus',expiresAt,companion:{edition:'platinum',expiresAt}};
const c={base:'PHP',today:'2026-05-13',entitlement,workspaceReady:true,profileCurrent:()=>true,workspaceEpoch:1,
  show:true,session:{user:{id:'sensitive-actor'}},txs:[
    {date:'2026-05-12',account_id:'debit',amount:101,type:'expense',merchant:'Private merchant',category:'Private category'},
    {date:'2026-05-13',account_id:'debit',amount:2,type:'expense',merchant:'Private shop',category:'Private category'},
    {date:'2026-05-13',account_id:'second',amount:5,type:'income'},
    {date:'2026-05-05',account_id:'debit',amount:6,type:'expense',category:'Other'},
    {date:'2026-04-25',account_id:'debit',amount:121,type:'expense',category:'Other'},
  ],
  prefs:{cryptoHoldings:[{id:'h1',coinId:'btc-bitcoin',quote:'PHP',quantity:'0.0025',averageCost:'89000.01'}]},
  accountsView:[{id:'debit',linkedAccountId:'bank',cardKind:'debit',account_type:'card'},{id:'bank'}],
  budgetList:[{category:'Private category',monthly_limit:330}]};
const p={loaded:true,accounts:[{id:'bank',name:'Private bank',balance:500},{id:'second',balance:230}],
  summary:{position:{availableMoney:500,assets:730,liabilities:30,netWorth:700,reservedForGoals:230}},
  occurrences:[{id:'b',bill_name:'Private bill',expected_amount:123,paid_amount:23,due_date:'2026-05-14'}],
  subscriptionData:{occurrences:[{id:'s',source:'subscription',subscription_name:'Private membership',expected_amount:50,due_date:'2026-05-20'}]},
  plans:[{id:'p',name:'Private savings',saved:120,target:1000,due:'2027-06-30'}],
  goals:[{id:'g',name:'Private goal',status:'active',target_amount:1500}],allocations:[]};
const f=financialFrame(c,p);
const options={goal:'plans/p',payday:'2026-05-17',insights:true,privacy:false,sign:'leo',garden:true};
const config={enabled:true,cards:Object.fromEntries(ids.map(key=>[key,options]))};
const render=(key,x=options)=>widgetModel(key,c,f,x,'aries',instant);
const packet=(edit={},protectedDevice=false)=>widgetPacket({...c,...edit},f,config,'leo',protectedDevice,instant);

test('five, fifteen or twenty-four distinct cards, independently authorized',()=>{
  const count=v=>ids.filter(id=>widgetAccess(id,v,instant)).length;
  expect(new Set(ids).size).toBe(24);
  expect(count({badge:'platinum'})).toBe(5);
  expect(count({...entitlement,tier:'pro'})).toBe(15);
  expect(count({...entitlement,companion:null})).toBe(15);
  expect(count(entitlement)).toBe(24);
  expect(count({...entitlement,active:false})).toBe(5);
  expect(count({...entitlement,expiresAt:new Date(instant).toISOString()})).toBe(5);
  expect(count({...entitlement,companion:{...entitlement.companion,expiresAt:'expired'}})).toBe(15);
});
test.each(ids)('%s uses a scoped, populated display model',key=>{
  expect(render(key)).toMatchObject({key,state:'ready',title:expect.any(String),primary:expect.any(String),sign:'leo'});
  expect(render(key).points.every(n=>Number.isInteger(n)&&n>=0&&n<=100)).toBe(true);
});
test('counts settled rows by civil day, wallet and category, with no inferred payday or emergency fund',()=>{
  expect(render('daily',{wallet:'bank'})).toMatchObject({primary:f.money(200),points:[0,100]});
  expect(render('flow',{wallet:'bank'}).primary).toBe(f.money(-10900));
  expect(render('flow',{wallet:'removed'}).state).toBe('empty');
  expect(render('spending',{category:'Private category'}).primary).toBe(f.money(10300));
  expect(render('safe').primary).toBe(f.money(5714));
  expect(render('forecast').primary).toBe(f.money(35000));
  expect(render('payday').primary).toBe('4');
  expect(render('payday',{payday:'2026-02-29'}).state).toBe('empty');
  expect(render('payday',{}).state).toBe('empty');
  expect(render('emergency',{}).state).toBe('empty');
  expect(render('emergency').secondary).toMatch(/^0\.9 /);
  expect(render('insights',{}).state).toBe('empty');
  expect(render('insights').primary).toBe(f.money(9700));
  expect(render('calendar').primary).toBe('2');
  expect(render('bills').primary).toBe(f.money(10000));
  expect(render('renewals').primary).toBe(f.money(5000));
  expect(render('investments').primary).toBe(f.money(22250));
});
test('FX and high precision quotes round exactly once and invalid inputs fail closed',()=>{
  expect(price('0.00000001','500000.0','USD')).toBe(1);
  expect(price('1.2345',1,'KWD')).toBe(1235);
  expect(price('1e-7',5000000,'JPY')).toBe(1);
  expect(()=>price('-1',1,'USD')).toThrow();
  expect(()=>price(1e18,1e18,'USD')).toThrow();
  expect(render('daily',{currency:'JPY'}).state).toBe('empty');
  const withFx={...c,fx:{rates:{JPY:150,PHP:50},live:true,at:instant}};
  expect(widgetContent('daily',withFx,f,{currency:'JPY'}).primary).toMatch(/6$/);
  expect(cleanConfig(c,{period:'bad',wallet:'<bad>',privacy:'false',theme:'url(test)'},instant))
    .toMatchObject({period:'month',wallet:'',privacy:true,theme:'system'});
});
test('native output excludes IDs, even custom category text, merchants, goals, notes, photos and credentials',()=>{
  const result=packet();
  expect(result.rows).toHaveLength(24);
  expect(JSON.stringify(result)).not.toMatch(/Private|sensitive-actor|bank|data:image|plans\/p|btc-bitcoin|session|access_token|local|wallet/i);
  expect(result.expires).toBe(instant+3600000);
  for(const row of result.rows) expect(row.hidden).toBe(false);
  expect(widgetPacket(c,f,{...config,enabled:false},'aries',false,instant)).toBeNull();
  expect(widgetPacket(c,f,{...config,cards:{}},'aries',false,instant)).toBeNull();
  const expiresAt=new Date(instant+7500).toISOString();
  expect(packet({entitlement:{...entitlement,expiresAt}}).expires).toBe(instant+7500);
  const overnight=new Date(2026,4,13,23,59).valueOf();
  expect(widgetPacket(c,f,config,'aries',false,overnight).expires).toBe(overnight+60000);
  expect(packet({entitlement:null}).rows.every(row=>row.sign==='aries')).toBe(true);
});
test('no values, chart, reaction or financial detail in protected, offline, missing or default-private snapshots',()=>{
  const masked=packet({},true);
  for(const row of masked.rows)expect(Object.keys(row).sort()).toEqual(['accent','hidden','key','sign','style','theme','title']);
  expect(widgetPacket(c,{...f,offline:true},config,'leo',false,instant)).toEqual(masked);
  expect(widgetPacket(c,f,config,'leo',undefined,instant)).toEqual(masked);
  expect(widgetPacket(c,f,{enabled:true,cards:{recent:{}}},'leo',false,instant).rows[0].hidden).toBe(true);
  for(const edit of [{session:null},{workspaceEpoch:3},{workspaceReady:false},{show:false},{profileCurrent:()=>false},
      {base:'USD'},{today:'2026-05-14'},{session:{user:{id:'b'}}}]) {
    expect(packet(edit)).toBeNull();
    expect(widgetModel('daily',{...c,...edit},f,{},'aries',instant).state).toBe('hidden');
  }
});
test('deep links are allowlisted, recent, scoped and can never supply a transaction',()=>{
  for(const key of actions)expect(readAppUrl('MOVO://widget/'+key)).toEqual({kind:'widget',key});
  for(const key of ['quick?amount=9','quick#','quick/','../quick','%71uick','send','transfer','quick\n','QUICK','constructor']) {
    expect(readAppUrl('movo://widget/'+key)).toBeNull();
  }
  for(const key of [...ids,...appleIds])expect(readAppUrl('movo://widget/setup/'+key)).toEqual({kind:'widget',key,setup:true});
  for(const bad of ['setup','setup/','setup/log','setup/gallery','setup/session','setup/flow/x','setup/flow?amount=5','setup/other'])
    expect(readAppUrl('movo://widget/'+bad)).toBeNull();
  for(const category of tileIds)expect(readAppUrl('movo://widget/log/'+category)).toEqual({kind:'widget',key:'log',category});
  for(const bad of ['log','log/','log/rent','log/food/','log/food?amount=9','log/food:groceries','log/FOOD','log/constructor']) {
    expect(readAppUrl('movo://widget/'+bad)).toBeNull();
  }
  expect(validLaunch({key:'log',category:'food',at:instant},undefined,instant+1)).toBe(true);
  expect(validLaunch({key:'log',category:'rent',at:instant},undefined,instant+1)).toBe(false);
  expect(readAppUrl('movo-authcheck://widget/quick')).toBeNull();
  const launch={key:'quick',at:instant,epoch:1};
  expect(validLaunch(launch,1,instant+1)).toBe(true);
  expect(validLaunch(launch,1,instant+120000)).toBe(false);
  expect(validLaunch(launch,2,instant)).toBe(false);
  const blankEntry=jest.fn(),notify=jest.fn();
  const ctx={...c,blankEntry,notify};
  destination('quick',ctx,{wallet:'bank'},'income');
  expect(blankEntry).toHaveBeenCalledWith('income','bank');
  destination('quick',ctx,{wallet:'removed'},'expense');
  destination('quick',{...ctx,show:false},{});
  expect(blankEntry).toHaveBeenCalledTimes(1);
});
test('serial, deduplicated delivery clears an in-flight publish before A to B to A and discards queued old writes',async()=>{
  let finish;
  const calls=[];
  const plugin={clear:async()=>{calls.push('clear');},publish:jest.fn(async({packet})=>{
    const owner=JSON.parse(packet).rows[0];
    if(owner==='initial')await new Promise(resolve=>{finish=resolve;});
    calls.push(owner);
  })};
  const q=delivery(plugin),first=q.open();
  const send=(lane,name)=>lane.send(()=>({rows:[name],issued:instant,expires:instant+60000}),()=>true);
  const firstSend=send(first,'initial');
  await Promise.resolve();
  const stale=send(first,'stale');
  const clear=q.reset();
  const other=q.open();
  const second=send(other,'other');
  const staleLate=send(first,'late');
  finish();
  await Promise.all([firstSend,stale,clear,second,staleLate]);
  await send(other,'other');
  await other.close();
  await send(q.open(),'last');
  expect(calls).toEqual(['initial','clear','other','clear','last']);
});
test('coming back to MOVO refills a widget that was emptied from the Home Screen, for the current account only',async()=>{
  const plugin={clear:jest.fn(async()=>{}),publish:jest.fn(async()=>{})};
  const q=delivery(plugin),old=q.open(),lane=q.open();
  const send=()=>lane.send(()=>({rows:['same'],issued:instant,expires:instant+60000}),()=>true);
  await send();await send();
  expect(plugin.publish).toHaveBeenCalledTimes(1);
  old.renew();await send();
  expect(plugin.publish).toHaveBeenCalledTimes(1);
  lane.renew();await send();await send();
  expect(plugin.publish).toHaveBeenCalledTimes(2);
});
