import { bounded, history, rate, targetList, targetOf } from './assumptions';
import { monthLimits } from './review';

export const ornaments=['bench','lantern','bridge','kite','arch','monument'];
export const seasons=['spring','summer','autumn','winter'];
export function landscape(date,hour,season,light) {
  const month=Number(date.slice(5,7));
  const chosen=seasons.includes(season)?season:seasons[Math.floor(((month+9)%12)/3)];
  const night=light==='night'||(light!=='day'&&(hour<6||hour>=18));
  return {season:chosen,night};
}

// High-water marks are counts, never a second copy of an account balance.
// Reopening with a smaller balance cannot remove a tree, flower or collectible.
export function growing(f,settings={}) {
  const goals=targetList(f);
  const months=history(f,12).filter(m=>m.current.length);
  const full=goals.filter(g=>g.target>0&&g.saved>=g.target).length;
  const growingGoals=goals.filter(g=>g.saved>0);
  const shelter=goals.some(g=>g.key===settings.shelter)?targetOf(f,settings.shelter):null;
  const budgeted=months.filter(m=>{
    const limits=monthLimits(f,m.current);
    return limits.some(b=>b.spent>0)&&limits.every(b=>b.left>=0);
  });
  const repaid=(f.loans||[]).filter(l=>l.original>0&&l.remaining>=0&&l.remaining<l.original);
  const live={
    trees:Math.min(9,growingGoals.reduce((sum,g)=>sum+1+
      (g.target>0&&rate(Math.min(g.target,g.saved),g.target)>=5000?1:0),0)+months.filter(m=>m.net>0).length),
    houses:Math.min(3,full),flowers:budgeted.length,
    shelter:shelter?.saved>0?shelter.remaining===0?2:1:0,
    restored:Math.min(4,repaid.reduce((sum,l)=>sum+(l.remaining===0?2:1),0)),
  };
  const earned={};
  for(const [k,n] of Object.entries(live))earned[k]=Math.max(n,bounded(settings.earned?.[k]??0,0,12));
  const score=Object.values(earned).reduce((s,n)=>s+n,0);
  const trophies=ornaments.filter((_,i)=>score>=[1,2,4,6,8,12][i]);
  const chosen=trophies.filter(id=>!(settings.hidden||[]).includes(id));
  const changed=Object.keys(earned).some(k=>earned[k]>(settings.earned?.[k]||0));
  return {earned,changed,live,trophies,chosen,score,goals};
}
