// Deliberately no path, query, fragment, amount, wallet or identity parameters.
export const ids=['daily','flow','worth','spending','recent','quick','assets','goals','limits','plans','bills','renewals',
  'debt','emergency','payday','safe','investments','calendar','categories','heatmap','challenge','insights','forecast','companion'];
// Cards only the iPhone and iPad widget can draw. An Android widget refuses a packet with a card it does not know.
export const appleIds=['planning','mix','glance'];
/** The twelve categories of lib/categories, in the order "Week by category" offers and stacks them. Neighbours
    in this list have clearly different colours. On a day that skips some, similar ones can meet: the gap between them and
    the names below tell them apart then. */
export const tileIds=['food','bills','shopping','transport','travel','personal_care','housing','financial','education','health','entertainment','other'];
export const actions=[...ids,...appleIds,'income','gallery','session'];
export function widgetRoute(url) {
  const key=typeof url==='string' && /^movo:\/\/widget\/([a-z]+)$/.exec(url)?.[1];
  if(key&&actions.includes(key))return {kind:'widget',key};
  // A category to log an expense in. Still no amount, wallet or text.
  const category=typeof url==='string' && /^movo:\/\/widget\/log\/([a-z_]+)$/.exec(url)?.[1];
  if(category&&tileIds.includes(category))return {kind:'widget',key:'log',category};
  // From a placed widget that holds no card yet.
  const empty=typeof url==='string' && /^movo:\/\/widget\/setup\/([a-z]+)$/.exec(url)?.[1];
  return empty&&(ids.includes(empty)||appleIds.includes(empty))?{kind:'widget',key:empty,setup:true}:null;
}
export const validLaunch=(request,epoch,time=Date.now())=>!!request&&
  (request.key==='log'?tileIds.includes(request.category):actions.includes(request.key))&&
  (request.epoch==null||request.epoch===epoch)&&Number.isSafeInteger(request.at)&&time>=request.at&&time-request.at<120000;
