import React, { useLayoutEffect, useRef, useState } from 'react';
import { printDocument } from './printDocument';
import { t as tr } from '../../lib/i18n';
import { MovoNative } from '../../lib/native';
import { isNativeApp } from '../../lib/platform';
import { startDeviceSpeech } from '../../lib/deviceSpeech';
import { currentFrame } from '../widgets/packet';
import { printRows } from './report';
import './report.css';

export function ReportActions({c,f,report,speaking,setSpeaking}){
  const controller=useRef(null);
  const mounted=useRef(false);
  const [error,fail]=useState(false);
  const job=useRef(null);
  const [confirm,ask]=useState(false);
  const clear=()=>{
    controller.current?.cancel();
    controller.current=null;
  };
  const stop=()=>{clear();setSpeaking(false);};
  useLayoutEffect(()=>{
    mounted.current=true;
    const hide=()=>{if(document.hidden){clear();setSpeaking(false);ask(false);job.current?.();}};
    document.addEventListener('visibilitychange',hide);
    return ()=>{
      mounted.current=false;
      clear();
      document.removeEventListener('visibilitychange',hide);
      job.current?.();
    };
  },[setSpeaking]);
  const listen=()=>{
    if(speaking){stop();return;}
    if(!currentFrame(c,f)||document.hidden)return;
    fail(false);
    const done=failed=>{
      if(!mounted.current||!currentFrame(c,f))return;
      controller.current=null;
      setSpeaking(false);fail(failed);
    };
    try{
      setSpeaking(true);
      controller.current=startDeviceSpeech(report.speech,{localOnly:true,
        language:(c.lang?.locale||'en-US').split('-u-')[0],onEnd:()=>done(false),onError:()=>done(true)});
      if(!controller.current)done(true);
    }catch{done(true);}
  };
  const exportPDF=async()=>{
    stop();ask(false);fail(false);
    if(document.hidden||!currentFrame(c,f))return;
    try{
      const data=printRows(report);
      if(isNativeApp()){
        await MovoNative.printMonthlyReview({rows:data,rtl:c.lang?.dir==='rtl'});
      }else{
        job.current?.();
        job.current=printDocument(data,c.lang,()=>mounted.current&&currentFrame(c,f));
      }
    }catch{
      if(mounted.current&&currentFrame(c,f))fail(true);
    }
  };
  return <>
    <div className="lab-actions">
      <button type="button" className="lab-simple" onClick={listen}>
        {speaking?tr('Stop'):tr('Read summary aloud')}</button>
      <button className="secondary-button" type="button" onClick={()=>{stop();ask(true);}}>{tr('Export PDF')}</button>
    </div>
    {confirm&&<div className="lab-stack">
      <p>{tr('The report includes financial amounts and merchant names. Choose a private destination in the print dialog.')}</p>
      <div className="lab-actions">
        <button type="button" className="secondary-button" onClick={()=>ask(false)}>{tr('Cancel')}</button>
        <button type="button" className="primary-button" onClick={exportPDF}>{tr('Print or save PDF')}</button>
      </div>
    </div>}
    {error&&<p role="alert">{tr('Could not complete this action on this device.')}</p>}
  </>;
}
