import React, { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import timeline from './guideTimeline.json';
import JadeCards from './JadeCards';
import { isTopBackLayer, pushBackLayer } from '../lib/backNavigation';
import AriesMascot from './AriesMascot';
import { t as tr } from '../lib/i18n';
import { parseImportFile, IMPORT_MAX_BYTES } from '../lib/dataImport';

// Echo the engraved lines on the MOVO card, using the current accent.
function WelcomeWaves() {
  return <svg className="intro-waves" aria-hidden="true" focusable="false" viewBox="0 0 460 230" preserveAspectRatio="none" fill="none" stroke="currentColor">
    {Array.from({ length: 21 }, (_, i) => <path key={i} strokeWidth=".75"
      d={`M-10 ${60 + i * 5} C116 ${72 - i * 3} 190 ${290 - i * 4} 314 ${138 + i * 2} S436 ${34 + i * 6} 476 ${46 + i * 6}`} />)}
  </svg>;
}

// The tutorial is optional. Opening it never commits a setup choice or an import.
export default function Walkthrough({ onGuide, onDone, onAccount, onImport }) {
  const { duration } = timeline;
  const [local, setLocal] = useState(false);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState(null);
  const [preview, setPreview] = useState(null);
  const [pendingChoice, setPendingChoice] = useState('');
  const fileRef = useRef(null);
  const welcome = useRef(null);
  useEffect(() => {
    // Browser Back can restore focus to the guide button before Welcome's effect runs.
    const dialog = welcome.current;
    if (!local && dialog && !dialog.contains(document.activeElement)) dialog.focus({ preventScroll: true });
  }, [local]);
  useEffect(() => {
    const back = () => {
      if (importing) return;
      if (local) { setLocal(false); setPreview(null); setResult(null); setPendingChoice(''); }
      else onDone();
    };
    const off = pushBackLayer(back);
    const esc = e => {
      if (isTopBackLayer(off) && !e.defaultPrevented && !e.isComposing && e.key === 'Escape') {
        e.preventDefault();
        back();
      }
    };
    window.addEventListener('keydown', esc);
    return () => { off(); window.removeEventListener('keydown', esc); };
  }, [onDone, local, importing]);

  const pickFile = async (e) => {
    const file=e.target.files?.[0];e.target.value='';
    if(!file||!onImport)return;
    setImporting(true);setResult(null);setPreview(null);setPendingChoice('');
    try{
      if(file.size>IMPORT_MAX_BYTES)throw Error('The file must be 5 MB or smaller.');
      const parsed=parseImportFile(file.name,await file.text());
      if(parsed.errors?.length)throw Error(parsed.errors[0]);
      const counts=Object.fromEntries(['accounts','transactions','subscriptions','budgets','plans','loans','receivables','bills']
        .map(key=>[key,Array.isArray(parsed[key])?parsed[key].length:0]));
      if(!Object.values(counts).some(Boolean))throw Error('No supported records found in the file.');
      setPreview({file,counts});
    }catch(cause){setResult({ok:false,message:cause.message||'Could not review this file.'});}
    finally{setImporting(false);}
  };
  const decide = async () => {
    if(!preview||!pendingChoice||importing)return;
    if(pendingChoice==='discard'){
      setPreview(null);setPendingChoice('');
      setResult({ok:true,message:'File preview discarded. No existing MOVO records changed.'});
      return;
    }
    setImporting(true);setPendingChoice('');
    try{setResult(await onImport(preview.file));}
    catch{setResult({ok:false,message:'Could not save these local records. Please retry.'});}
    finally{setImporting(false);setPreview(null);}
  };

  if (local) {
    return <div className="tour-backdrop" role="presentation">
      <div className="tour-welcome welcome-local" role="dialog" aria-modal="true" aria-labelledby="welcome-local-title" aria-describedby="welcome-local-text">
        <span className="welcome-badge" aria-hidden="true"><Icon name="list" size={26} strokeWidth={1.8} /></span>
        <h2 id="welcome-local-title">{tr('Bring your money data')}</h2>
        <p id="welcome-local-text">{tr('Upload a CSV or JSON file from MOVO or another app. MOVO reads transactions, accounts, cards, balances, subscriptions, budgets and goals on this device; the file is not uploaded.')}</p>
        <input ref={fileRef} type="file" accept=".csv,.json,text/csv,application/json" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={pickFile} />
        <button type="button" className="welcome-drop" onClick={() => fileRef.current?.click()} disabled={importing} aria-busy={importing}>
          <Icon name="upload" size={20} /><span><strong>{importing ? tr('Reading your file…') : tr('Choose a CSV or JSON file')}</strong><small>{tr('Up to 5 MB')}</small></span>
        </button>
        {preview && <section role="region" aria-label="Uploaded file preview" className="movo-backup-confirm">
          <strong>{preview.file.name}</strong>
          <p>{Object.entries(preview.counts).filter(([,n])=>n).map(([name,n])=>String(n)+' '+name).join(' · ')}</p>
          <small>Preview only. No data has been saved. Unsupported cloud-linked records will not be automatically imported.</small>
          <div className="sheet-actions">
            <button type="button" className="secondary-button" onClick={()=>setPendingChoice('discard')}>Discard records</button>
            <button type="button" className="primary-button" onClick={()=>setPendingChoice('save')}>Save records</button>
          </div>
          {pendingChoice && <div role="alertdialog" aria-label={pendingChoice==='save'?'Confirm local onboarding import':'Confirm onboarding discard'}>
            <p>{pendingChoice==='save'?'Save the selected supported records to this device only?':'Discard this file preview? Your saved MOVO data will remain untouched.'}</p>
            <div className="sheet-actions">
              <button type="button" className="secondary-button" onClick={()=>setPendingChoice('')}>Keep preview</button>
              <button type="button" className="primary-button" disabled={importing} onClick={decide}>{pendingChoice==='save'?'Confirm save locally':'Confirm discard'}</button>
            </div>
          </div>}
        </section>}
        {result && <p className={`welcome-result${result.ok ? ' is-ok' : ' is-error'}`} role="status">{result.message}</p>}
        <div className="sheet-actions"><button type="button" className="secondary-button" disabled={importing} onClick={() => { setLocal(false); setResult(null); setPreview(null); setPendingChoice(''); }}>{tr('Back')}</button><button type="button" className="primary-button" onClick={onDone} disabled={importing} autoFocus>{result?.ok ? tr('Continue') : tr('Start without a file')}</button></div>
      </div>
    </div>;
  }

  return <div className="movo-intro" role="dialog" ref={welcome} tabIndex={-1} aria-modal="true" aria-labelledby="tour-title">
    <div className="intro-layout">
      <div className="intro-lead">
        <div className="intro-art" aria-hidden="true">
          <WelcomeWaves />
          <JadeCards />
          <Icon name="spark" size={18} />
          <AriesMascot pose="hello" size={188} />
        </div>
        <h2 id="tour-title">{tr('Welcome to MOVO')}</h2>
        <p>{tr('A private place to track your money. Your records stay on this device unless you sign in.')}</p>
        {onGuide && <button type="button" className="intro-play" onClick={onGuide}>
          <Icon name="play" size={16} /><span>{tr('Watch the video tutorial')}</span><small dir="ltr">{Math.floor(duration / 60)}:{String(Math.floor(duration % 60)).padStart(2, '0')}</small>
        </button>}
      </div>
      <section className="intro-options" aria-labelledby="intro-start">
        <h3 id="intro-start">{tr('Get started')}</h3>
        {onAccount && <div className="intro-account">
          <button type="button" className="intro-signin" onClick={() => onAccount('signin')}><Icon name="user" size={19} /><span>{tr('Sign in')}</span></button>
          <button type="button" onClick={() => onAccount('signup')}><Icon name="spark" size={19} /><span>{tr('Sign up')}</span></button>
        </div>}
        <button type="button" className="intro-device" onClick={() => (onImport ? setLocal(true) : onDone())}>
          <span><Icon name="lock" size={17} />{tr('Continue with this device only')}</span>
          <small>{tr('Keep everything on this device, import a file if you like')}</small>
        </button>
        <button type="button" className="link-button intro-skip" onClick={onDone}>{tr('Skip')}</button>
      </section>
    </div>
  </div>;
}
