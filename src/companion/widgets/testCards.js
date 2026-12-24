// Test records for the widget cards. Every name in them is made up, and only tests load this file.
import { planningSummary } from '../../lib/usePlanning';
import { subscriptionBillData } from '../../lib/financialPlanningIntegrations';
import { financialFrame } from '../finance/frame';
import { shiftDay } from '../units';

export const instant=new Date(2026,4,13,15).valueOf(),today='2026-05-13';
const expiresAt=new Date(instant+7200000).toISOString();
export const entitlement={active:true,tier:'pro_plus',expiresAt,companion:{edition:'platinum',expiresAt}};
const tx=(day,amount,merchant,category='food',type='expense')=>({id:day+merchant+amount,date:day+'T12:00:00',account_id:'bank',amount,type,merchant,category});
export const txs=[
  tx('2026-05-13',250,'Corner <b>Café</b>'),tx('2026-05-13',900,'Employer','income','income'),tx('2026-05-12',80.5,'Jeepney','transport'),
  tx('2026-05-08',1200,'Landlord','housing'),tx('2026-05-02',300,'Doctor','health'),tx('2026-05-02',45,'Private gifts','My secret category'),
  tx('2026-05-01',60,'Pharmacy','health'),tx('2026-04-30',410,'Boutique','shopping'),tx('2026-04-29',99,'Cinema','entertainment'),
  tx('2026-03-30',700,'Airline','travel'),tx('2025-12-31',55,'School','education'),
];
const occurrence=(id,due_date,expected_amount,extra={})=>({id,bill_id:id,bill_name:'Private bill '+id,due_date,expected_amount,currency:'PHP',status:'scheduled',...extra});
const occurrences=[occurrence('late','2026-05-03',400),occurrence('next','2026-05-20',150.25),occurrence('june','2026-06-04',90),
  occurrence('settled','2026-05-09',70,{status:'paid',paid_amount:70})];
export const subscriptions=[{id:'tv',name:'Private stream',amount:549,currency:'PHP',cycle:'monthly',start:'2026-05-14',status:'active'}];
const records={loans:[{id:'l',status:'active',outstanding_principal:5000,currency:'PHP'},{id:'l2',status:'paid_off',outstanding_principal:0,currency:'PHP'}],
  receivables:[{id:'r',status:'active',outstanding_amount:320,currency:'PHP'}],
  goals:[{id:'g',name:'Private goal',status:'active',target_amount:2000,currency:'PHP'}],
  allocations:[{goal_id:'g',status:'allocated',amount:500,currency:'PHP'}],planAllocations:[],payments:[]};
const accounts=[{id:'bank',name:'Private bank',account_type:'bank',balance:9000,currency:'PHP'}];
export const summary=planningSummary({...records,accounts,plans:[],occurrences:[...occurrences,...subscriptionBillData(subscriptions,today,shiftDay(today,62)).occurrences],today});
export const c={base:'PHP',today,entitlement,workspaceReady:true,profileCurrent:()=>true,workspaceEpoch:1,show:true,toBase:v=>v,
  session:{user:{id:'actor'}},txs,accountsView:accounts,subscriptions,prefs:{},budgetList:[{category:'food',monthly_limit:2000}]};
export const planningData={...records,loaded:true,cloud:true,accounts,plans:[],occurrences:[...occurrences,occurrence('ancient','2025-11-02',10000)],
  subscriptionData:subscriptionBillData(subscriptions,today,shiftDay(today,90)),summary};
export const f=financialFrame(c,planningData);
