import { dayKey } from '../../lib/format';
import { allowances } from '../access';
import { cleanConfig, ids, signs, widgetAccess } from './catalog';
import { widgetModel } from './data';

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
export function widgetPacket(c,f,settings,fallback,protectedDevice=true,now=Date.now()) {
  if(settings?.enabled!==true||!currentFrame(c,f)||f.today!==dayKey(new Date(now))||
      !settings.cards||typeof settings.cards!=='object'||Array.isArray(settings.cards))return null;
  const available=signs.slice(0,allowances(c.entitlement,now).signs);
  const rows=[];
  for(const key of ids) {
    if(!widgetAccess(key,c.entitlement,now)||!Object.prototype.hasOwnProperty.call(settings.cards,key))continue;
    const x=cleanConfig(c,settings.cards[key],now);
    const model=widgetModel(key,c,f,x,available.includes(fallback)?fallback:'aries',now);
    const {title,accent,theme,style,sign}=model;
    const hidden=protectedDevice!==false||x.privacy||model.state!=='ready'||f.offline;
    const row={key,title,accent,theme,style,sign,hidden};
    if(!hidden) {
      const {primary,secondary,detail,points,estimate,pose,garden}=model;
      Object.assign(row,{primary,secondary,detail,points,estimate,pose,garden});
    }
    rows.push(row);
  }
  return rows.length?{version:1,issued:now,expires:leaseEnd(c,now),rows}:null;
}
