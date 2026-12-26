import { safe, shiftDay, total, prorate } from '../units';
import { bounded, ceiling, fixedDues, monthDate, targetOf } from './assumptions';

// Evaluate an offer from the user's quoted payment, term, down payment and fees.
// No inferred APR or market return. The first installment is due at purchase.
export function purchaseImpact(f,input){
  const {price,terms,rate=null,years=1,hourly=null,budget=null,goal='',contribution=null,
    essentials=null,emergency='',monthlyIncome=null,monthlyExpenses=null}=input;
  bounded(price,1);
  let upfront=price,payment=0,periods=0;
  if(terms!=null){
    periods=bounded(terms.count,1,360);
    payment=bounded(terms.payment,1);
    upfront=safe(bounded(terms.down,0,price)+bounded(terms.fees));
  }
  const cost=safe(upfront+safe(periods*payment));
  const now=safe(upfront+payment);
  const premium=safe(cost-price);
  const after=safe(f.cash-now);
  const end=shiftDay(f.today,29);
  const dues=fixedDues(f).filter(o=>o.day<=end);
  const bills=total(dues.map(b=>b.due));
  const due30=terms&&periods>1&&monthDate(f.today,1)<=end?safe(now+payment):now;
  const remaining=total([f.cash,-due30,-bills]);
  const covered=remaining>=0;
  const minutes=hourly==null?null:ceiling(cost,60,bounded(hourly,1));
  const limitLeft=budget==null?null:safe(safe(budget)-now);
  const target=targetOf(f,goal);
  const fund=targetOf(f,emergency);
  const buffer=fund?fund.saved:Math.max(0,f.cash);
  const afterBuffer=fund?buffer:Math.max(0,after);
  const reserveMonths=essentials==null?null:{
    before:prorate(buffer,100,bounded(essentials,1)),after:prorate(afterBuffer,100,essentials),
    // A designated goal stays reserved. This is an optional hypothetical draw.
    ifUsed:prorate(Math.max(0,buffer-now),100,essentials),
  };
  let delay=null,saveFirst=null;
  if(contribution!=null){
    bounded(contribution,1);
    saveFirst=ceiling(price,1,contribution);
    if(target)delay=target.remaining===0?0:ceiling(safe(target.remaining+cost),1,contribution)-
      ceiling(target.remaining,1,contribution);
  }
  let projected=null;
  if(rate!=null){
    bounded(rate,0,10000);bounded(years,1,40);
    let cash=price;
    for(let i=0;i<years;i++)cash=prorate(cash,10000+rate,10000);
    projected={value:cash,interest:safe(cash-price)};
  }
  let next=null;
  if(monthlyIncome!=null&&monthlyExpenses!=null){
    const base=safe(bounded(monthlyIncome)-bounded(monthlyExpenses));
    next={base,first:safe(base-now),later:safe(base-(periods>1?payment:0))};
  }
  return {cost,now,premium,payment,periods,after,bills,due30,remaining,covered,minutes,limitLeft,
    target,delay,saveFirst,projected,reserveMonths,fund,next};
}
