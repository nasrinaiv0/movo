import React, { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import timeline from './guideTimeline.json';
import JadeCards from './JadeCards';
import LegalLinks from './LegalLinks';
import { isTopBackLayer, pushBackLayer } from '../lib/backNavigation';
import { canAnimate } from '../lib/motion';
import { useDocumentVisible } from '../lib/useDocumentVisible';
import AriesMascot from './AriesMascot';
import { t as tr } from '../lib/i18n';
import { parseImportFile, IMPORT_MAX_BYTES } from '../lib/dataImport';

const reel = (process.env.PUBLIC_URL || '') + '/movo-welcome-v1';
const allowReel = () => canAnimate() && !navigator.connection?.saveData;

// This silent montage is decorative. Keep the still visible until inline playback
// succeeds, including when Low Power Mode, data saving or offline use prevents it.
function WelcomeVideo() {
  const media = useRef(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const video = media.current;
    video.src = reel + '.mp4';
    return () => {
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, []);
  return <video ref={media} muted autoPlay loop playsInline
    disablePictureInPicture disableRemotePlayback data-playing={playing}
    onPlaying={() => setPlaying(true)} onError={() => setPlaying(false)} />;
}

function WelcomeArtwork() {
  const visible = useDocumentVisible();
  const [allowed, setAllowed] = useState(allowReel);
  useEffect(() => {
    const preference = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setAllowed(allowReel());
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    preference?.addEventListener?.('change', update);
    navigator.connection?.addEventListener?.('change', update);
    update();
    return () => {
      observer.disconnect();
      preference?.removeEventListener?.('change', update);
      navigator.connection?.removeEventListener?.('change', update);
    };
  }, []);
  return <div className="intro-art" aria-hidden="true" dir="ltr">
    <div className="intro-reel">
      <img src={reel + '.webp'} alt="" />
      {visible && allowed && <WelcomeVideo />}
    </div>
    <JadeCards animated={visible && allowed} />
    <Icon name="spark" size={18} />
    <AriesMascot pose="hello" size={188} />
  </div>;
}

const PREVIEW_COUNTS = {
  accounts: '{n} accounts', transactions: '{n} transactions', subscriptions: '{n} subscriptions', budgets: '{n} budgets',
  plans: '{n} plans', loans: '{n} loans', receivables: '{n} receivables', bills: '{n} bills',
};

// The tutorial is optional. Opening it never commits a setup choice or an import.
export default function Walkthrough({ onGuide, onDone, onAccount, onImport, onOpenLegal }) {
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
      if(file.size>IMPORT_MAX_BYTES)throw Error(tr('The file must be 5 MB or smaller.'));
      const parsed=parseImportFile(file.name,await file.text());
      if(parsed.errors?.length)throw Error(tr(parsed.errors[0]));
      const counts=Object.fromEntries(['accounts','transactions','subscriptions','budgets','plans','loans','receivables','bills']
        .map(key=>[key,Array.isArray(parsed[key])?parsed[key].length:0]));
      if(!Object.values(counts).some(Boolean))throw Error(tr('No supported records found in the file.'));
      setPreview({file,counts});
    }catch(cause){setResult({ok:false,message:cause.message||tr('Could not review this file.')});}
    finally{setImporting(false);}
  };
  const decide = async () => {
    if(!preview||!pendingChoice||importing)return;
    if(pendingChoice==='discard'){
      setPreview(null);setPendingChoice('');
      setResult({ok:true,message:tr('File preview discarded. No existing MOVO records changed.')});
      return;
    }
    setImporting(true);setPendingChoice('');
    try{setResult(await onImport(preview.file));}
    catch{setResult({ok:false,message:tr('Could not save these local records. Please retry.')});}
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
        {preview && <section role="region" aria-label={tr('Uploaded file preview')} className="movo-backup-confirm">
          <strong>{preview.file.name}</strong>
          <p>{Object.entries(preview.counts).filter(([,n])=>n).map(([name,n])=>tr(PREVIEW_COUNTS[name],{n})).join(' · ')}</p>
          <small>{tr('Preview only. No data has been saved. Unsupported cloud-linked records will not be automatically imported.')}</small>
          <div className="sheet-actions">
            <button type="button" className="secondary-button" onClick={()=>setPendingChoice('discard')}>{tr('Discard records')}</button>
            <button type="button" className="primary-button" onClick={()=>setPendingChoice('save')}>{tr('Save records')}</button>
          </div>
          {pendingChoice && <div role="alertdialog" aria-label={pendingChoice==='save'?tr('Confirm local onboarding import'):tr('Confirm onboarding discard')}>
            <p>{pendingChoice==='save'?tr('Save the selected supported records to this device only?'):tr('Discard this file preview? Your saved MOVO data will remain untouched.')}</p>
            <div className="sheet-actions">
              <button type="button" className="secondary-button" onClick={()=>setPendingChoice('')}>{tr('Keep preview')}</button>
              <button type="button" className="primary-button" disabled={importing} onClick={decide}>{pendingChoice==='save'?tr('Confirm save locally'):tr('Confirm discard')}</button>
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
      <div className="intro-tools">
        {onGuide && <button type="button" className="intro-play" onClick={onGuide}>
          <Icon name="play" size={15} /><span>{tr('MOVO guide')}</span><small dir="ltr">{Math.floor(duration / 60)}:{String(Math.floor(duration % 60)).padStart(2, '0')}</small>
        </button>}
        <button type="button" className="link-button intro-skip" onClick={onDone}>{tr('Skip')}</button>
      </div>
      <div className="intro-lead">
        <WelcomeArtwork />
        <h2 id="tour-title">{tr('Welcome to MOVO')}</h2>
        <p>{tr('A private place to track your money. Your records stay on this device unless you sign in.')}</p>
      </div>
      <div className="intro-actions">
        <section className="intro-options" aria-labelledby="intro-start">
          <h3 id="intro-start">{tr('Get started')}</h3>
          {onAccount && <>
            <button type="button" className="intro-signup" onClick={() => onAccount('signup')}>
              <Icon name="userPlus" size={22} strokeWidth={1.9} /><span>{tr('Sign up')}</span>
            </button>
            <button type="button" className="intro-signin" onClick={() => onAccount('signin')}>
              <Icon name="key" size={22} strokeWidth={1.9} /><span>{tr('Sign in')}</span>
            </button>
          </>}
          <button type="button" className="intro-device" onClick={() => (onImport ? setLocal(true) : onDone())}>
            <Icon name="phone" size={22} />
            <span>{tr('Continue with this device only')}
              {onImport && <small>{tr('Keep everything on this device, import a file if you like')}</small>}
            </span>
            {onImport && <Icon name="arrow" size={18} />}
          </button>
        </section>
        <LegalLinks onOpenLegal={onOpenLegal} />
      </div>
    </div>
  </div>;
}
