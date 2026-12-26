import { t as tr } from '../../lib/i18n';
import { categoryOf } from '../../lib/categories';
import { civilDay } from '../units';

/** Both widgets refuse a whole packet over one unsafe character, so a shop name must never carry one. */
export const short=(text,length=54)=>typeof text==='string'?
  Array.from(text.replace(/[\p{Cc}\p{Cs}<>\u202a-\u202e\u2066-\u2069]/gu,' ')).slice(0,length).join(''):'';
export const publicCategory=entry=>{
  const cat=categoryOf(entry);
  return tr(cat?.custom?'Other':cat?.label||'Other');
};
// A tile has room for one short word where the app has one.
const tileNames=()=>({food:tr('Food'),transport:tr('Transport'),bills:tr('Bills'),health:tr('Health')});
export const tileName=id=>tileNames()[id]||publicCategory(id);
export const dateParts=(day,locale,options)=>new Intl.DateTimeFormat(locale,{timeZone:'UTC',...options})
  .formatToParts(civilDay(day)*86400000);
export const dateText=(day,locale,options={month:'short',day:'numeric'})=>
  dateParts(day,locale,options).map(part=>part.value).join('');
