import { useEffect } from 'react';
import { personal } from '../personal';
import { destination, detailed, widgetAccess } from './catalog';
import { validLaunch } from './routes';

// A public link opens a review or a navigation surface in the already active
// account. Never switch profile, select an identity or accept an amount here.
export default function useWidgetLaunch(c,request,consume,ready) {
  useEffect(()=>{
    if(!request)return;
    if(!validLaunch(request,c.workspaceEpoch)){consume(null);return;}
    if(!ready||document.hidden||!c.profileCurrent())return;
    consume(null);
    let cards;
    try{cards=personal(c,'widgets')?.cards||{};}catch{return;}
    if(request.key==='quick'||request.key==='income'){
      c.blankEntry(request.key==='income'?'income':'expense',cards.quick?.wallet);
      return;
    }
    if(request.key==='log'){c.blankEntry('expense',cards.glance?.wallet,request.category);return;}
    // On iPhone a card in use opens its own screen. One that is not set up, not in the plan or hidden opens its gallery page.
    // A part of a mixed widget has no card of its own. A widget with no card says so (setup), or it would stay empty.
    const used=detailed()&&c.show&&(cards[request.key]||(!request.setup&&cards.mix));
    if(used&&request.key!=='mix'&&widgetAccess(request.key,c.entitlement))destination(request.key,c,cards[request.key]);
    else c.openGallery(request.key);
  },[c,request,consume,ready]);
}
