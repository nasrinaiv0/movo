import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Sheet } from '../../components/ui';
import Icon from '../../components/Icon';
import { t as tr } from '../../lib/i18n';
import { startDeviceSpeech } from '../../lib/deviceSpeech';
import Companion from '../Companion';
import { useFrame } from '../finance/frame';
import { hasQuestionReader, readQuestion } from '../../lib/questionReader';
import { answerChoice, answerQuestion, quickQuestions, spokenAnswer } from './answer';
import { dictate, privateUtterance } from './dictation';
import './voice.css';

function Reply({reply, onAction, money, latest}) {
  const max = Math.max(1,...(reply.chart||[]).map(d=>d.amount));
  return <article className="voice-answer">
    <strong>{reply.title}</strong>
    {reply.message && <p>{reply.message}</p>}
    <dl>{[...reply.rows,...(reply.details||[])].map((row,i)=><div key={i}>
      <dt dir="auto">{row.label}</dt><dd><bdi>{row.value}</bdi></dd>
    </div>)}</dl>
    {!!reply.chart?.length && <ul className="voice-plot" dir="ltr" aria-label={reply.title}>
      {reply.chart.map(d=><li key={d.date} title={money(d.amount)}>
        <span className="sr-only">{d.date} · {money(d.amount)}</span>
        <i aria-hidden="true" style={{height:(d.amount/max*46)+'px'}}/><small aria-hidden="true">{d.date.slice(-2)}</small>
      </li>)}
    </ul>}
    {latest && reply.action && <button type="button" className="link-button" onClick={()=>onAction(reply)}>{reply.actionLabel} <Icon name="chevron" size={16}/></button>}
  </article>;
}

export default function VoiceRoom({c,initial,onClose,onReview}) {
  const {data,reason,retry}=useFrame(c);
  const [mode,setMode]=useState('curious');
  const [muted,setMuted]=useState(true);
  const [memory,setMemory]=useState(true);
  const [history,setHistory]=useState([]);
  const [input,setInput]=useState('');
  const [warning,setWarning]=useState('');
  const labels=quickQuestions();
  const active=useRef(null);
  const counter=useRef(0);
  const seen=useRef(false);
  const current=useRef(null);
  const bottom=useRef(null);
  const locale=(c.lang?.locale||'en-US').split('-u-')[0];
  const stop=useCallback(()=>{
    counter.current++;
    active.current?.cancel();
    active.current=null;
    setMode('curious');
  },[]);
  const clear=useCallback(()=>{
    stop();
    setHistory([]);
    setInput('');
    setWarning('');
  },[stop]);
  useLayoutEffect(()=>{
    current.current=data;
    if (!data) clear();
    return ()=>{current.current=null;};
  },[data,clear]);
  useLayoutEffect(()=>{
    const hide=()=>{if(document.hidden)clear();};
    document.addEventListener('visibilitychange',hide);
    window.addEventListener('pagehide',clear);
    return ()=>{
      document.removeEventListener('visibilitychange',hide);
      window.removeEventListener('pagehide',clear);
      counter.current++;
      active.current?.cancel();
    };
  },[clear]);
  const valid=turn=>turn===counter.current && !!current.current && !document.hidden && c.profileCurrent();
  const speak=reply=>{
    const text=spokenAnswer(reply);
    if(!text)return;
    stop();
    const turn=counter.current;
    setMode('thinking');
    const finish=failed=>{
      if(!valid(turn))return;
      active.current=null;
      setMode('curious');
      if(failed)setWarning(tr('No offline voice is available.'));
    };
    const handle=startDeviceSpeech(text,{language:locale,localOnly:true,
      onStart:()=>{if(valid(turn))setMode('speaking');},onEnd:()=>finish(false),onError:()=>finish(true)});
    if(handle){
      active.current=handle;
      // Android resolves on completion and uses an installed offline voice.
      if(valid(turn)) setMode('speaking');
    } else finish(true);
  };
  const ask=text=>{
    stop();
    setWarning('');
    const turn=counter.current;
    if(!valid(turn))return;
    if(!privateUtterance(text)){
      setWarning(tr('Try a topic below or describe one transaction.'));
      return;
    }
    const question=text.trim();
    setMode('thinking');
    setInput('');
    const show=reply=>{
      active.current=null;
      setHistory(previous=>[...(memory?previous.slice(-9):[]),{question,reply,id:turn}]);
      setMode(reply.topic==='draft'?'reading':'curious');
      if(!muted)speak(reply);
    };
    const failed=()=>{
      active.current=null;
      setWarning(tr('Data unavailable'));
      setMode('curious');
    };
    const timer=setTimeout(()=>{
      if(!valid(turn))return;
      try {
        const reply=answerQuestion(current.current,question,memory?history.at(-1)?.reply:null);
        if(reply.topic||!hasQuestionReader()){show(reply);return;}
        // MOVO's own word lists come first. The model on this iPhone only sorts what they do not know.
        const reader=readQuestion(question,locale);
        active.current=reader;
        reader.answer.then(choice=>{
          if(!valid(turn))return;
          // The records may have changed meanwhile, so the figures are read now.
          try { show(answerChoice(current.current,choice)||reply); } catch { failed(); }
        });
      } catch { failed(); }
    },80);
    active.current={cancel:()=>clearTimeout(timer)};
  };
  const askRef=useRef(null);
  useLayoutEffect(()=>{askRef.current=ask;});
  useEffect(()=>{
    if(seen.current||!data||document.hidden)return;
    const q=initial.kind==='ask'?initial.question:quickQuestions()[initial.kind];
    if(q){
      const id=setTimeout(()=>{seen.current=true;askRef.current(q);},0);
      return ()=>clearTimeout(id);
    }
    seen.current=true;
    return undefined;
  },[data,initial]);
  useEffect(()=>{bottom.current?.scrollIntoView?.({block:'nearest'});},[history]);
  const listen=()=>{
    const wasListening=mode==='listening';
    stop();
    setWarning('');
    if(wasListening)return;
    const turn=counter.current;
    if(!valid(turn))return;
    setMode('listening');
    const fail=()=>{
      if (!valid(turn))return;
      setMode('curious');
      setWarning(tr('On-device dictation is unavailable. Type instead.'));
    };
    const handle=dictate(locale,text=>{
      if(valid(turn))askRef.current(text);
    },fail);
    if(!handle)fail();
    else active.current=handle;
  };
  const navigate=reply=>{
    stop();
    if (!c.profileCurrent()||!data)return;
    if(reply.action==='review'){onReview(reply.text);return;}
    onClose();
    if(reply.action==='accounts'){if(c.openProfiles)c.openProfiles();else c.go('Profile');return;}
    if(reply.action==='budget'){c.openBudgets();return;}
    if(c.openLab&&['weather','purchase','retire'].includes(reply.action)){c.openLab(reply.action);return;}
    c.go('FinancialPlanning');
  };
  const status=mode==='listening'?tr('Listening…'):mode==='speaking'?tr('Speaking…'):
    mode==='thinking'?tr('Thinking…'):tr('On this device');
  const latest=history.at(-1);
  return <Sheet title={tr('Voice companion')} className="voice-room" onClose={()=>{stop();onClose();}}>
    <div className="voice-stage">
      <Companion prefs={c.prefs} premium={c.can?.('premiumMascots')} plan={c.plan} action={mode} size={116}
        label={status}/>
      <div><strong role="status">{status}</strong>
        <p>{tr('Local speech only. History clears when you close this screen.')}</p>
        {data?.offline && <small>{tr('Offline copy')}</small>}
      </div>
    </div>
    {reason ? <div role="status">{reason==='loading'?tr('Loading…'):tr('Data unavailable')}
      {reason==='incomplete' && <button type="button" className="link-button" onClick={retry}>{tr('Retry')}</button>}</div>
      : <>
        <div className="voice-toggles">
          <button type="button" aria-pressed={!muted} onClick={()=>{stop();setMuted(!muted);if(muted&&latest)speak(latest.reply);}}>
            <Icon name="speaker" size={16}/>{muted?tr('Read aloud'):tr('Mute')}</button>
          <button type="button" aria-pressed={memory} onClick={()=>{clear();setMemory(!memory);}}>{tr('Chat history')}</button>
          <button type="button" onClick={clear}>{tr('Clear')}</button>
        </div>
        <div className="voice-transcript" role="log" aria-live="polite" aria-label={tr('Conversation')}>
          {history.map(turn=><div key={turn.id} className="voice-turn">
            <p dir="auto">{turn.question}</p>
            <Reply reply={turn.reply} onAction={navigate} money={data.money} latest={turn===latest}/>
          </div>)}
          <span ref={bottom}/>
        </div>
        <div className="voice-suggestions" role="group" aria-label={tr('Ask on this device')}>
          {Object.values(labels).map(label=><button key={label} type="button" onClick={()=>ask(label)}>{label}</button>)}
        </div>
        {warning&&<p role="alert">{warning}</p>}
        <form className="voice-entry" onSubmit={e=>{e.preventDefault();ask(input);}}>
          <button type="button" className="voice-mic" onClick={listen} aria-pressed={mode==='listening'}
            aria-label={mode==='listening'?tr('Stop'):tr('Talk with NasrinAI')}>
            <Icon name={mode==='listening'?'stop':'mic'} size={20}/></button>
          <input value={input} maxLength={300} autoComplete="off" placeholder={tr('Ask on this device')}
            aria-label={tr('Ask on this device')} onChange={e=>setInput(e.target.value)}/>
          {['speaking','thinking'].includes(mode)&&!input.trim()?<button type="button" aria-label={tr('Stop')} onClick={stop}>
            <Icon name="stop" size={18}/></button>:
            <button type="submit" aria-label={tr('Send message')} disabled={!input.trim()}><Icon name="arrowUp" size={20}/></button>}
        </form>
      </>}
  </Sheet>;
}
