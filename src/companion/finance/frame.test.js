import { financialFrame, coverage, windowFor, flow, groupSpending } from './frame';
const c={workspaceReady:true,show:true,today:'2026-03-01',base:'PHP',session:{user:{id:'a'}},
  toBase:(n,code)=>code==='USD'?n*50:NaN,txs:[
    {date:'2026-02-28',amount:.1,type:'expense',category:'food',merchant:'A',id:'one'},
    {date:'2026-02-28',amount:.1,type:'expense',category:'food',merchant:'A',id:'one'},
    {date:'2026-02-28',amount:.2,type:'expense',category:'food',merchant:'B',id:'two'},
    {date:'2026-03-01',amount:4,type:'income'},
    {date:'2026-03-01',amount:888,type:'allocation'},
    {date:'2026-03-01',amount:100,type:'transfer'},
    {date:'2026-03-01',amount:1,type:'income',status:'pending'},
    {date:'2026-03-02',amount:1,type:'income'},
  ]};
const p={loaded:true,accounts:[{balance:'50.30',currency:'PHP'}],
  summary:{position:{availableMoney:50.30,assets:85,liabilities:30,netWorth:55,reservedForGoals:10}},
  occurrences:[
    {id:'a',expected_amount:20,paid_amount:15,due_date:'2026-02-28'},
    {id:'b',expected_amount:1,currency:'USD',due_date:'2026-03-07'},
    {id:'b',expected_amount:1,currency:'USD',due_date:'2026-03-07'},
    {id:'c',expected_amount:2,due_date:'2026-03-08'},
    {id:'d',expected_amount:2,due_date:'2026-03-07',status:'cancelled'},
  ]};
test('minor units, deduplication, civil months and posted-only spending',()=>{
  const frame=financialFrame(c,p);
  expect(frame.current).toMatchObject({income:400, spending:0});
  expect(flow(frame.rows,...windowFor(c.today,'lastMonth')).spending).toBe(30);
  expect(groupSpending(frame.rows,'category')).toEqual([{name:'food',amount:30}]);
  expect(coverage(frame,7)).toMatchObject({due:5500,remaining:-470,daily:0});
  expect(coverage(frame,30).due).toBe(5700);
  expect(windowFor('2026-03-02','week')).toEqual(['2026-03-02','2026-03-02']);
  expect(windowFor('2026-03-01','lastWeek')).toEqual(['2026-02-16','2026-02-22']);
  expect(windowFor('2024-03-15','lastMonth')).toEqual(['2024-02-01','2024-02-29']);
});
test('lock, owner, FX and partial cloud boundaries prevent fabricated totals',()=>{
  expect(financialFrame({...c,show:false},p)).toBeNull();
  expect(financialFrame(c,{...p,error:'partial'})).toBeNull();
  expect(()=>financialFrame({...c,txs:[{user_id:'b'}]},p)).toThrow('different_owner');
  expect(()=>financialFrame({...c,txs:[{...c.txs[0],unconvertible:true}]},p)).toThrow('missing_rate');
  expect(()=>financialFrame(c,{...p,accounts:[{balance:1,currency:'GBP'}]})).toThrow('missing_amount');
});
