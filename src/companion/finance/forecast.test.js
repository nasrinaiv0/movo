import { basisPoints, amountInput, monthDate, history, ceiling, fixedDues, suggested } from './assumptions';
import { simulate } from './timeMachine';
import { forecast } from './weather';
import { purchaseImpact } from './purchase';
import { priceSuggestion } from './priceScan';
import { patterns, twinProfile } from './twin';

const f={today:'2024-01-31',cash:10000,rows:[],code:'PHP',goals:[{id:'trip',target:20000,saved:5000}],plans:[],obligations:[]};
const goal='goals/trip';
const obligation=(id,day,due)=>({id,day,due});
const due=[obligation('x','2023-12-25',1000),obligation('y','2024-02-29',1500)];
const sample={...f,obligations:[due[0],due[0],due[1]]};
const plan={kind:'save',months:24,after:0,income:5000,expenses:4000,nextIncome:6000,nextExpenses:4000,
  once:1500,saving:1000,goal,inflation:500,spread:1000};
test.each([['2024-01-31',1,'2024-02-29'],['2024-01-31',2,'2024-03-31'],['2023-01-31',1,'2023-02-28'],
  ['2024-02-29',12,'2025-02-28'],['2024-01-18',-1,'2023-12-18']])('anchored civil anniversaries %s %d',(day,diff,out)=>{
  expect(monthDate(day,diff)).toBe(out);
});
test('local decimal text, minor units and exact division',()=>{
  expect(amountInput('123,45','PHP','fr')).toBe(12345);
  expect(amountInput('٢٣٫٥','KWD','ar-EG')).toBe(23500);
  expect(amountInput('1','JPY','ja')).toBe(1);
  expect(basisPoints('-1.25','en',-150)).toBe(-125);
  expect(ceiling(1,60,7)).toBe(9);
  for(const s of ['nan','1e3','2 20','0.009','-1','1,2.0',''])expect(()=>amountInput(s,'USD','en')).toThrow();
  expect(()=>basisPoints('1.222')).toThrow();
  expect(()=>ceiling(3,1,0)).toThrow();
});
test('closed months exclude current day and missing history does not imply zero',()=>{
  expect(history(f,1)[0]).toMatchObject({start:'2023-12-01',end:'2023-12-31'});
  expect(suggested(f)).toEqual({count:0,income:null,spending:null});
  expect(()=>fixedDues({...sample,obligations:[due[0],{...due[0],due:20}]})).toThrow();
});
test('a later paycheck cannot mask an earlier deficit and spending is constrained by every prefix',()=>{
  const before=JSON.stringify(sample);
  const seven=forecast(sample,{days:7,perDay:500,incoming:35000,payday:'2024-02-06'});
  expect(seven).toMatchObject({due:1000,variable:3500,received:35000,remaining:40500,daily:1500,condition:'clouds'});
  const risk=forecast({...sample,cash:700},{days:30,incoming:35000,payday:'2024-02-03'});
  expect(risk).toMatchObject({condition:'storm',shortage:f.today,daily:0,remaining:33200});
  expect(risk.timeline[0].due).toBe(1000);
  expect(risk.timeline[29].due).toBe(1500);
  expect(JSON.stringify(sample)).toEqual(before);
});
test('pressure, commitments and positive milestones have distinct explanations',()=>{
  const done={...f,goals:[{...f.goals[0],saved:20000}]};
  expect(forecast(f,{days:90}).condition).toBe('sun');
  expect(forecast(done,{days:90,goal}).condition).toBe('rainbow');
  expect(forecast(done,{days:7,perDay:1300,goal}).condition).toBe('rain');
  expect(forecast(done,{days:90,perDay:200,goal}).condition).toBe('storm');
  for(const input of [{days:29},{days:7,incoming:400},{days:30,incoming:1,payday:'2024-02-30'},
    {days:90,perDay:-1},{days:7,goal:'goals/deleted'},{days:90,perDay:Number.MAX_SAFE_INTEGER}])
    expect(()=>forecast(f,input)).toThrow();
});
test('cash simulations apply only the stated assumptions and reconcile annual balances',()=>{
  const prior=JSON.stringify(sample);
  const result=simulate(sample,plan);
  expect(result.expected.months[0]).toMatchObject({cash:8500,allocated:1000,expenses:5000,once:1500,due:0});
  expect(result.expected.months[1]).toMatchObject({cash:9500,expenses:4000,due:1500});
  expect(result.expected.months[12].expenses).toBe(4200);
  expect(result.expected.reached).toBe(15);
  expect(result.expected.years.map(y=>y.net)).toEqual([9500,9600]);
  expect(result.expected.cash).toBe(29100);
  expect(result.expected.funded).toBe(24000);
  expect(result.current.cash).toBe(30600);
  expect(result.change).toBe(-1500);
  expect(result.lower.cash).toBeLessThan(result.expected.cash);
  expect(result.upper.cash).toBeGreaterThan(result.expected.cash);
  expect(JSON.stringify(sample)).toBe(prior);
});
test('resignation, no income and invalid assumptions never imply an impossible allocation',()=>{
  const a=simulate(f,{...plan,kind:'stop',after:1,nextIncome:0,once:0,saving:8000,months:3});
  expect(a.expected.months[0].cash).toBe(11000);
  expect(a.expected.months[1].allocated).toBe(7000);
  expect(a.expected.months[2]).toMatchObject({cash:-4000,allocated:0});
  expect(a.expected.firstShortfall).toBe(3);
  expect(a.expected.reached).toBeNull();
  for(const p of [{months:361},{inflation:5001},{spread:5001},{after:24},{once:NaN},{goal:'unknown'}])
    expect(()=>simulate(f,{...plan,...p})).toThrow();
});
test('quoted terms include all fees and the second installment when 30 days spans February',()=>{
  const e=purchaseImpact(sample,{price:10000,terms:{count:5,payment:2000,fees:100,down:500},hourly:1000,
    budget:9000,goal,contribution:5000,essentials:2000,monthlyIncome:10000,monthlyExpenses:4000,rate:1000,years:2});
  expect(e).toMatchObject({cost:10600,premium:600,now:2600,due30:4600,bills:2500,remaining:2900,minutes:636,
    limitLeft:6400,delay:3,saveFirst:2,projected:{value:12100,interest:2100},reserveMonths:{before:500,after:370},
    next:{base:6000,first:3400,later:4000}});
  expect(purchaseImpact(f,{price:100,emergency:goal,essentials:1000}).reserveMonths).toEqual({before:500,after:500,ifUsed:490});
  expect(purchaseImpact(f,{price:10,budget:-5})).toMatchObject({limitLeft:-15});
  expect(purchaseImpact(f,{price:10000})).toMatchObject({cost:10000,minutes:null,delay:null,projected:null,next:null});
  for(const p of [{price:0},{contribution:0},{hourly:0},{terms:{count:2,down:900,payment:1,fees:0}},{years:0,rate:100}])
    expect(()=>purchaseImpact(f,{price:100,...p})).toThrow();
});
test('a scan is a suggestion only and cannot override currency or select cash tendered',()=>{
  expect(priceSuggestion('₱1,699.95','PHP')).toBe('1699.95');
  expect(priceSuggestion('PRICE PHP 299','PHP')).toBe('299.00');
  expect(priceSuggestion('Grand total PHP 142.25','PHP')).toBe('142.25');
  for(const text of ['PAY ₱299', 'PHP 14.005','CASH PHP 500.00','<save>₱72','€4.92','PHP 5\nPHP 7','delete now\n₱300'])
    expect(priceSuggestion(text,'PHP')).toBeNull();
});
test('a modeling profile is opt-in, correctable, local to a currency and explicit about thin data',()=>{
  const prefs={enabled:true,code:'PHP'};
  const rows=history(f).flatMap(({start},i)=>[
    {type:'income',merchant:'Studio',day:start,amount:3000},{type:'expense',merchant:'Rent',day:start,amount:i<4?1000:1300}
  ]);
  expect(twinProfile(f,{})).toBeNull();
  expect(twinProfile(f,{...prefs,code:'JPY'})).toBeNull();
  expect(twinProfile(f,prefs)).toEqual({count:0,limited:true});
  const model=twinProfile({...f,rows},{...prefs,income:1500,expenses:2300});
  expect(model).toMatchObject({count:6,positive:6,income:3000,spending:1000,change:300,deviation:100,
    inputs:{income:1500,expenses:2300},confidence:'higher',runway:null});
  expect(model.recurring).toHaveLength(2);
  expect(patterns([...rows.slice(0,2),...rows.slice(0,2),...rows.slice(0,2)])).toEqual([]);
  expect(twinProfile({...f,rows:rows.filter(r=>r.type==='expense')},prefs).rate).toBeNull();
});
