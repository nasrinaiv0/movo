import { financialFrame } from './frame';
import { journey, updateJourney, types } from './routes';
import { monthly, snapshot } from './review';
import { growing, landscape } from './garden';
import { payoff, recovery } from './rescue';

const f={today:'2024-01-31',cash:10000,rows:[],code:'PHP',worth:5500,loans:[],budgets:[],
  goals:[{id:'trip',target:20000,saved:5000,due:'2024-04-30',name:'Trip'}],plans:[],obligations:[]};
const trip={key:'goals/trip',code:'PHP',kind:'travel',slow:5000,fast:7500,after:''};
const home={key:'custom/'+'2'.repeat(24),code:'PHP',name:'Home',kind:'house',after:trip.key,
  target:3501,saved:500,slow:1000,fast:2000,due:'2024-07-30'};
test('the map resolves dependencies, monthly anniversaries and rounded-up deposits without copying a live balance',()=>{
  const items=updateJourney(f,[],trip.key,{...trip,saved:100000,name:'stale'});
  expect(items[0]).toEqual(trip);
  const [a,b]=journey(f,[home,...items]);
  expect(a).toMatchObject({name:'Trip',progress:2500,early:2,late:3,required:5000,done:false});
  expect(b).toMatchObject({name:'Home',early:4,late:7,start:3,required:1501,done:false});
  expect(journey({...f,goals:[{...f.goals[0],saved:20000}]},[home])[1]).toMatchObject({early:2,late:4,start:0});
  expect(types).toHaveLength(12);
  for(const kind of types)expect(journey(f,[{...trip,kind}])[0].kind).toBe(kind);
});
test('stale, cyclic and wrong-currency milestones cannot create false dates',()=>{
  expect(journey({...f,code:'JPY'},[home,trip])).toHaveLength(1);
  expect(journey({...f,goals:[]},[home])[0]).toMatchObject({missing:true,early:null,late:null,required:null});
  expect(()=>updateJourney(f,[home],trip.key,{...trip,after:home.key})).toThrow('cycle');
  expect(()=>updateJourney(f,[home],trip.key,{...trip,after:'removed'})).toThrow('missing');
  expect(()=>updateJourney(f,[home],trip.key,{...trip,code:'USD'})).toThrow('currency');
  expect(()=>updateJourney(f,[{...trip,after:home.key},{...home,after:''}],home.key,null)).toThrow('dependents');
  expect(()=>journey(f,[{...home,slow:9999}])).toThrow();
  expect(()=>journey(f,[{...home,due:'2023-02-29'}])).toThrow();
  expect(journey(f,[{...home,after:'',due:f.today,slow:0}])[1]).toMatchObject({required:null,early:2,late:null});
});
const bills=[
  {id:'old',day:'2024-01-30',due:8000,sub:true},{id:'soon',day:'2024-02-01',due:1000,sub:true},
  {id:'rent',day:'2024-02-02',due:1400,sub:false}];
test('a free rescue illustration can protect a bill and review a renewal without changing real dues',()=>{
  const frame={...f,obligations:bills};
  const before=JSON.stringify(frame);
  const plan={days:7,essentials:100,buffer:200,priorities:['rent'],pause:['soon'],extra:300,
    incoming:10000,payday:'2024-02-06',emergency:trip.key};
  const r=recovery(frame,plan);
  expect(r).toMatchObject({avoided:1000,gap:500,afterFund:0,needed:500,flexible:0,firstRisk:'2024-02-02'});
  expect(r.review[0]).toMatchObject({id:'rent',priority:true,atRisk:true});
  expect(r.scenario.remaining).toBeGreaterThan(0);
  expect(recovery(f,{days:7,essentials:400,buffer:200}).flexible).toBe(1000);
  for(const row of [{pause:['old']},{pause:['rent']},{pause:['stale']},{priorities:['soon']},{extra:-1}])
    expect(()=>recovery(frame,{...plan,...row})).toThrow();
  expect(JSON.stringify(frame)).toBe(before);
});
test('monthly payoff rounds interest once and refuses a non-amortizing loan',()=>{
  expect(payoff(10000,1200,5100)).toEqual({state:'paid',months:2,interest:150,paid:10150});
  expect(payoff(10000,0,1000)).toMatchObject({months:10,interest:0});
  expect(payoff(10000,1200,100)).toEqual({state:'insufficient'});
  expect(payoff(10000,0,1)).toEqual({state:'long'});
  expect(()=>payoff(-1,0,300)).toThrow();
});
const expense=(day,amount=100)=>({day,merchant:'Bakery',type:'expense',category:'Food',amount});
const history={...f,today:'2024-03-15',budgets:[{category:'Food',limit:500}],
  rows:[expense('2023-12-08'),expense('2024-01-08'),expense('2024-02-08'),expense('2024-02-13'),
    expense('2024-02-29',10),{...expense('2024-03-08',300),subscription:true},expense('2024-03-09',201),
    {...expense('2024-03-10',1000),type:'income'}]};
test('dated monthly review reconciles merchant, weekend, subscription, category and budget totals',()=>{
  const r=monthly(history);
  expect(r).toMatchObject({start:'2024-03-01',end:'2024-03-15',through:'2024-02-15',savingsRate:4990,
    spending:501,weekend:201,subscriptions:300,net:499,income:1000,prior:{spending:200},worth:{difference:null}});
  expect(r.unusual).toEqual([{name:'Bakery',day:'2024-03-08',amount:300,usual:100}]);
  expect(r.categories[0].amount).toBe(r.merchants[0].amount);
  expect(r.budgets[0].left).toBe(-1);
  expect(monthly(history,1)).toMatchObject({end:'2024-02-29',through:'2024-01-31',spending:210,savingsRate:null});
  expect(monthly({...history,today:'2024-02-29'}).through).toBe('2024-01-31');
  const regular={...history,rows:history.rows.filter(t=>t.day.endsWith('-08'))};
  expect(monthly(regular).recurring[0]).toMatchObject({name:'Bakery',count:4});
  expect(monthly(f).savingsRate).toBeNull();
});
test('net worth change needs two dated readings in the same currency and uses the latest eligible date',()=>{
  const saved=snapshot({...history,today:'2024-02-15',worth:4400});
  expect(monthly(history,0,saved).worth.difference).toBe(1100);
  const replaced=snapshot({...history,today:'2024-02-15',worth:4100},saved);
  expect(replaced).toHaveLength(1);
  expect(monthly(history,0,replaced).worth.difference).toBe(1400);
  expect(monthly({...history,code:'USD'},0,replaced).worth.difference).toBeNull();
  expect(()=>snapshot({...history,offline:true})).toThrow('offline');
});
test('garden persists its best counts when money is tight and local seasons fall back gracefully',()=>{
  const rich={...history,goals:[{...f.goals[0],saved:20000}],loans:[{original:12000,remaining:2500}]};
  const {earned,trophies}=growing(rich,{shelter:trip.key});
  expect(earned).toMatchObject({shelter:2,restored:1,houses:1,flowers:3,trees:2});
  const next=growing({...f,goals:[],cash:-23},{earned,hidden:['bench']});
  expect(next).toMatchObject({earned,changed:false,trophies});
  expect(next.chosen).not.toContain('bench');
  expect(landscape('2026-06-08',20)).toEqual({season:'summer',night:true});
  expect(landscape('2026-06-08',20,'winter','day')).toEqual({season:'winter',night:false});
});
test('frame only projects verified-format payment markers, never raw references, and checks loan scope',()=>{
  const c={workspaceReady:true,show:true,today:f.today,base:'PHP',txs:['not-a-payment',
    'movo-subscription:private:2024-01-01:2024-02-01','movo-subscription:private:2024-02-31:2024-03-31']
    .map((external_reference,i)=>({id:String(i),type:'expense',amount:i+1,external_reference,date:f.today}))};
  const p={loaded:true,loans:[{status:'active',outstanding_principal:22,principal_amount:42}],
    summary:{position:{availableMoney:1,netWorth:2,assets:3,liabilities:1,reservedForGoals:0}}};
  const actual=financialFrame(c,p);
  expect(actual.loans[0]).toMatchObject({original:4200,remaining:2200});
  expect(monthly(actual).subscriptions).toBe(200);
  expect(JSON.stringify(actual)).not.toContain('private');
  expect(()=>financialFrame(c,{...p,loans:[{...p.loans[0],user_id:'b'}]})).toThrow('different_owner');
});
