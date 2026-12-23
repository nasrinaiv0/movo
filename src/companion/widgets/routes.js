// Deliberately no path, query, fragment, amount, wallet or identity parameters.
export const ids=['daily','flow','worth','spending','recent','quick','assets','goals','limits','plans','bills','renewals',
  'debt','emergency','payday','safe','investments','calendar','categories','heatmap','challenge','insights','forecast','companion'];
// Cards only the iPhone and iPad widget can draw. An Android widget refuses a packet with a card it does not know.
export const appleIds=['planning','mix'];
export const actions=[...ids,...appleIds,'income','gallery','session'];
export function widgetRoute(url) {
  const key=typeof url==='string' && /^movo:\/\/widget\/([a-z]+)$/.exec(url)?.[1];
  return key&&actions.includes(key)?{kind:'widget',key}:null;
}
export const validLaunch=(request,epoch,time=Date.now())=>!!request&&actions.includes(request.key)&&
  (request.epoch==null||request.epoch===epoch)&&Number.isSafeInteger(request.at)&&time>=request.at&&time-request.at<120000;
