import { dayKey } from '../../lib/format';
import { allowances } from '../access';
import { cardIds, cleanConfig, detailed, signs, widgetAccess } from './catalog';
import { mixOf, widgetModel } from './data';

export function currentFrame(c,f) {
  return !!(f && f.owner===(c.session?.user?.id||null) && f.epoch===c.workspaceEpoch && f.today===c.today &&
    f.code===c.base && c.show && c.workspaceReady && c.profileCurrent());
}

export function leaseEnd(c,now) {
  const midnight=new Date(now);
  midnight.setHours(24,0,0,0);
  const access=allowances(c.entitlement,now);
  const deadlines=[now+3600000,midnight.getTime()];
  if(access.edition!=='free')deadlines.push(Date.parse(c.entitlement.expiresAt));
  if(access.platinum)deadlines.push(Date.parse(c.entitlement.companion.expiresAt));
  return Math.min(...deadlines);
}

// Only explicitly selected, allow-listed display fields cross the native boundary.
// Never copy a model, a function, identifiers, settings or free text into this packet.
// The iPhone packet (version 2) adds labelled lines and the parts of a mixed widget. Android keeps version 1 as it is.
export function widgetPacket(c,f,settings,fallback,protectedDevice=true,now=Date.now(),apple=detailed()) {
  if(settings?.enabled!==true||!currentFrame(c,f)||f.today!==dayKey(new Date(now))||
      !settings.cards||typeof settings.cards!=='object'||Array.isArray(settings.cards))return null;
  const available=signs.slice(0,allowances(c.entitlement,now).signs);
  const own=available.includes(fallback)?fallback:'aries';
  const project=(key,x)=>{
    const model=widgetModel(key,c,f,x,own,now,apple);
    const {title,accent,theme,style,sign}=model;
    // A mixed widget has no figure of its own. Its parts carry theirs, each with its own check.
    const hidden=protectedDevice!==false||x.privacy||model.state!=='ready'||f.offline||key==='mix';
    const row={key,title,accent,theme,style,sign,hidden};
    // The chosen categories say nothing about spending, so they stay when the amounts go.
    if(apple)row.tiles=model.tiles||[];
    if(!hidden) {
      const {primary,secondary,detail,points,estimate,pose,garden}=model;
      Object.assign(row,{primary,secondary,detail,points,estimate,pose,garden});
      if(apple)Object.assign(row,{items:model.items,labels:model.labels,days:model.days});
    }
    return row;
  };
  const rows=[];
  let mix=null;
  for(const key of cardIds(apple)) {
    if(!widgetAccess(key,c.entitlement,now)||!Object.prototype.hasOwnProperty.call(settings.cards,key))continue;
    const x=cleanConfig(c,settings.cards[key],now);
    rows.push(project(key,x));
    if(key==='mix')mix={shuffle:x.shuffle,rows:mixOf(c,x,now).map(part=>project(part,x))};
  }
  if(!rows.length)return null;
  const issued={issued:now,expires:leaseEnd(c,now),rows};
  return apple?{version:2,...issued,signs:available,mix}:{version:1,...issued};
}
