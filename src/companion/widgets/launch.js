import { useEffect } from 'react';
import { personal } from '../personal';
import { validLaunch } from './routes';

// A public link opens a review or a navigation surface in the already active
// account. Never switch profile, select an identity or accept an amount here.
export default function useWidgetLaunch(c,request,consume,ready) {
  useEffect(()=>{
    if(!request)return;
    if(!validLaunch(request,c.workspaceEpoch)){consume(null);return;}
    if(!ready||document.hidden||!c.profileCurrent())return;
    consume(null);
    if(request.key==='quick'||request.key==='income'){
      let config;
      try{config=personal(c,'widgets')?.cards?.quick;}catch{return;}
      c.blankEntry(request.key==='income'?'income':'expense',config?.wallet);
      return;
    }
    c.openGallery(request.key);
  },[c,request,consume,ready]);
}
