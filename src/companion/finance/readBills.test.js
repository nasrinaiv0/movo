import { billSchedule, billSources, renewalsForProjection } from './readBills';
import { financialFrame } from './frame';
import { subscriptionBillData } from '../../lib/financialPlanningIntegrations';

const owner='owner';
const today='2024-02-29',until='2024-05-30';
const bill={id:'monthly',user_id:owner,frequency:'monthly',first_due_date:'2022-01-31',status:'active',
  name:'Test water',amount:'50.00',amount_type:'variable',currency:'PHP'};
const one={...bill,id:'once',frequency:'one_time',first_due_date:'2022-05-10'};
const scheduled={id:'late',bill_id:bill.id,user_id:owner,due_date:'2023-04-30',expected_amount:100,paid_amount:40,late_fee:10,
  currency:'PHP',status:'partially_paid'};
const data={owner,bills:[bill,one],occurrences:[
  scheduled,{...scheduled,id:'jan',due_date:'2024-01-31',status:'paid'},
  {...scheduled,id:'feb',due_date:today,status:'cancelled'},
  {...scheduled,id:'mar',due_date:'2024-03-31',actual_amount:88,late_fee:2},
]};
const schedule=(source=data)=>billSchedule(source,owner,today,until);
const context={workspaceReady:true,show:true,base:'PHP',session:{user:{id:owner}},today,txs:[]};
const planning={loaded:true,summary:{position:{availableMoney:120,netWorth:150,assets:150,liabilities:0,reservedForGoals:30}}};

test('existing exceptions win, older unpaid items remain, and no simulated occurrence is persisted',()=>{
  const before=JSON.stringify(data);
  const dates=schedule();
  expect(dates.map(o=>o.due_date)).toEqual(['2022-05-10','2023-04-30','2024-03-31','2024-04-30']);
  const f=financialFrame(context,{...planning,occurrences:dates});
  expect(f.obligations.map(o=>o.due)).toEqual([5000,7000,5000,5000]);
  expect(f.obligations[3]).toMatchObject({name:'Test water',estimate:true});
  expect(JSON.stringify(data)).toBe(before);
  const paid={...scheduled,id:'old',bill_id:one.id,due_date:one.first_due_date,status:'paid'};
  expect(schedule({...data,occurrences:[...data.occurrences,paid]})).toHaveLength(3);
});

test.each([['monthly',['2024-01-31','2024-02-29','2024-03-31','2024-04-30']],
  ['quarterly',['2024-01-31','2024-04-30']],['semiannual',['2024-01-31']],['annual',['2024-01-31']]])(
  'uses first due date and 31-day window for %s', (frequency,expected)=>{
    expect(schedule({owner,bills:[{...bill,frequency}],occurrences:[]}).map(o=>o.due_date)).toEqual(expected);
  });
test('long-running weekly dates, owner changes and incomplete drafts',()=>{
  const weekly=schedule({owner,bills:[{...bill,frequency:'weekly',first_due_date:'2000-01-01'}],occurrences:[]});
  expect(weekly[0].due_date).toBe('2024-02-03');
  expect(weekly[weekly.length-1].due_date).toBe('2024-05-25');
  for(const invalid of [{owner:'other'},{bills:[{...bill,user_id:'other'}]},
    {occurrences:[{...scheduled,user_id:'other'}]},{occurrences:[scheduled,scheduled]},
    {bills:[{...bill,frequency:'hourly'}]},{bills:[]}])expect(()=>schedule({...data,...invalid})).toThrow();
  expect(schedule({owner,bills:[{...bill,status:'paused'}],occurrences:[]})).toHaveLength(0);
});
test('the query adapter permits only an owner equality filter and complete, ordered read pages',async()=>{
  const requests=[];
  function client(read=(table,offset)=>({count:table==='financial_bills'?2:1,data:[table==='financial_bills'?offset?one:bill:scheduled]})){
    return {from(table){
      const chain={select(fields,option){
        expect(fields).not.toContain('notes');expect(option).toEqual({count:'exact'});return chain;},
        eq(column,id){expect([column,id]).toEqual(['user_id',owner]);return chain;},
        order(field){expect(field).toBe('id');return chain;},
        range(offset){requests.push([table,offset]);return Promise.resolve(read(table,offset));}};
      return chain;
    }};
  }
  await expect(billSources(client(),owner)).resolves.toEqual({owner,bills:[bill,one],occurrences:[scheduled]});
  expect(requests).toContainEqual(['financial_bills',1]);
  for(const read of [()=>({count:1,data:[]}),()=>({count:null,data:[]}),()=>({count:2,data:[bill]}),
    ()=>({count:1,data:[{...bill,user_id:'other'}]}),()=>({error:new Error('no_access')})]){
    await expect(billSources(client(read),owner)).rejects.toThrow();
  }
});
test('overdue renewal counts once without hiding the next anchored cycles or inventing historical cycles',()=>{
  const sub={id:'s',status:'active',name:'Media',amount:12,currency:'PHP',start:'2023-10-31',cycle:'monthly'};
  const existing=subscriptionBillData([sub],today,until).occurrences;
  expect(existing).toHaveLength(1);
  const rows=renewalsForProjection([sub],today,until,existing);
  expect(rows.map(r=>r.due_date)).toEqual(['2023-10-31','2024-02-29','2024-03-31','2024-04-30']);
  expect(rows.slice(1).every(r=>r.is_estimate)).toBe(true);
  expect(renewalsForProjection([sub],today,until,rows)).toEqual(rows);
  expect(existing).toHaveLength(1);
});
test('duplicated IDs with conflicting dates or amounts and records for another owner cannot enter a forecast',()=>{
  expect(()=>financialFrame(context,{...planning,occurrences:[scheduled,{...scheduled,paid_amount:90}]})).toThrow('conflicting_due');
  expect(()=>financialFrame(context,{...planning,plans:[{user_id:'other'}]})).toThrow('different_owner');
  expect(()=>financialFrame({...context,subscriptions:[{user_id:'other'}]},planning)).toThrow('different_owner');
});
