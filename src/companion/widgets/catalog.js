import { t as tr } from '../../lib/i18n';
import { allowances } from '../access';

import { nativePlatform } from '../../lib/platform';
import { ids, appleIds, tileIds } from './routes';
export { ids, appleIds, tileIds };
/** The iPhone and iPad app draws the detailed cards. Everywhere else the cards stay as they were. */
export const detailed=()=>nativePlatform()==='ios';
export const cardIds=(apple=detailed())=>apple?[...ids,...appleIds]:ids;
const free=new Set(['daily','recent','quick','bills','companion']);
const standard=new Set([...ids.slice(0,13),'calendar','companion',...appleIds]);
export const widgetTier=id=>free.has(id)?'free':standard.has(id)?'pro':'platinum';
export function widgetAccess(id,entitlement,now=Date.now()) {
  const access=allowances(entitlement,now);
  return (ids.includes(id)||appleIds.includes(id)) && (free.has(id)||access.platinum||(access.widgets>=15 && standard.has(id)));
}
export const labels=()=>({
  daily:tr('Daily summary'),flow:tr('Money flow'),worth:tr('Net worth'),spending:tr('Spending graph'),
  recent:tr('Recent transactions'),quick:tr('Quick add'),assets:tr('Assets'),goals:tr('Savings goals'),
  limits:tr('Budget limits'),plans:tr('Financial plans'),bills:tr('Upcoming bills'),renewals:tr('Subscriptions'),
  debt:tr('Debt tracker'),emergency:tr('Emergency fund'),payday:tr('Payday countdown'),safe:tr('Safe to spend'),
  investments:tr('Investments'),calendar:tr('Financial calendar'),categories:tr('Spending by category'),
  heatmap:tr('Spending heatmap'),challenge:tr('No-spend challenge'),insights:tr('NasrinAI insights'),
  forecast:tr('Future balance'),companion:tr('Living companion'),
});
export const appleLabels=()=>({planning:tr('Financial planning'),mix:tr('Mixed widget'),glance:tr('Week by category')});
export const titleOf=id=>({...labels(),...appleLabels()})[id];
/** What a mixed widget can put together, in the order it is offered. */
export const mixParts=['flow','recent','planning','categories','renewals','bills','spending','limits','goals','daily'];
/** Most categories in Week by category (glance). The medium size has room for the first four. */
export const mostTiles=8;
export const ranges=['day','week','month'];
/** Cards that can write a shop, bill or subscription name on the Home Screen, if the person asks for it. */
export const named=new Set(['recent','bills','renewals']);
export const signs=['aries','taurus','gemini','cancer','leo','virgo','libra','scorpio','sagittarius','capricorn','aquarius','pisces'];
export const accents={leaf:'#0a7149',sky:'#215eb5',berry:'#843d83',clay:'#9d492c'};
export const themes=['system','light','dark','tinted','transparent'];
export const sizes=['small','medium','large','extra','lock'];
export const periods=['today','week','month','lastMonth','year'];
export const scoped=new Set(['daily','flow','spending','recent','quick','categories','heatmap','challenge','glance']);
export const categories=new Set(['daily','spending','categories','heatmap','challenge']);
export const dated=new Set(['flow','spending','recent','categories','heatmap']);
export const patterns=['bars','line','tiles'];
export const startingConfig={privacy:true,theme:'system',accent:'leaf',period:'month',style:'bars',wallet:'',category:'',goal:'',
  sign:'',currency:'',payday:'',garden:false,insights:false,range:'day',names:false,parts:[],shuffle:true,tiles:[]};
const choice=(v,set,other)=>typeof v==='string'&&set.includes(v)?v:other;
export function cleanConfig(c,input,now=Date.now()) {
  const x=input||{};
  const bounded=v=>typeof v==='string'&&v.length<=128&&!/[\p{C}<>]/u.test(v)?v:'';
  return {
    privacy:x.privacy!==false,theme:choice(x.theme,themes,'system'),accent:choice(x.accent,Object.keys(accents),'leaf'),
    period:choice(x.period,periods,'month'),style:choice(x.style,patterns,'bars'),
    wallet:bounded(x.wallet),category:bounded(x.category),goal:bounded(x.goal),
    sign:choice(x.sign,signs.slice(0,allowances(c.entitlement,now).signs),''),
    currency:/^[A-Z]{3}$/.test(x.currency)?x.currency:'',
    payday:bounded(x.payday),garden:x.garden===true,insights:x.insights===true,
    range:choice(x.range,ranges,'day'),names:x.names===true,shuffle:x.shuffle!==false,
    parts:Array.isArray(x.parts)?mixParts.filter(key=>x.parts.includes(key)):[],
    tiles:Array.isArray(x.tiles)?tileIds.filter(key=>x.tiles.includes(key)).slice(0,mostTiles):[],
  };
}
/** The categories of Week by category: the person's own, or the four most people use. Never the ones they spent most on,
 * because the tiles stay on the Home Screen when the amounts are hidden. */
export const tilesOf=x=>x.tiles.length?x.tiles:tileIds.slice(0,4);
export function destination(key,c,config,type='expense') {
  if (!c.workspaceReady||!c.show||!c.profileCurrent()||document.hidden||!widgetAccess(key,c.entitlement)) return;
  if (key==='quick') {
    const wallet=c.accountsView.find(a=>a.id===config?.wallet&&!a.is_archived);
    if(config?.wallet&&!wallet){c.notify(tr('Choose an account'));return;}
    c.blankEntry(type==='income'?'income':'expense',wallet?.id);
  } else if (key==='limits')c.openBudgets();
  else if (key==='plans')c.openBudgets('plans');
  else if(key==='companion'&&config?.garden&&c.openLab)c.openLab('garden');
  else if(key==='insights')c.openVoice?.();
  else if(['forecast','safe'].includes(key)&&c.openLab)c.openLab('weather');
  else c.go(({flow:'Transactions',worth:'FinancialPlanning',recent:'Transactions',daily:'Transactions',spending:'Transactions',
    assets:'Wallet',renewals:'Subscriptions',investments:'CryptoMarket',categories:'Transactions',heatmap:'Transactions',
    challenge:'Transactions',glance:'Transactions',companion:'Home'})[key]||'FinancialPlanning');
}
