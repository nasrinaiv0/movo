import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { t as tr } from '../lib/i18n';
import AriesMascot from './AriesMascot';
import Icon from './Icon';
import { GUIDE_TOPICS, guidedForm, guideStep } from './liveGuideSteps';
import { useGuideAnchor } from './useGuideAnchor';
import './LiveGuide.css';

const films = ['iPhone Shortcuts', 'Google Pay on Android'];

// Some screens (notably Wallet's add picker) own their dialogs locally.
// Let those real dialogs take precedence over the underlying route.
function useFrontDialog() {
  const [front, setFront] = useState(null);
  useLayoutEffect(() => {
    const app = document.querySelector('.movo-app');
    if (!app) return undefined;
    const refresh = () => {
      const dialogs = app.querySelectorAll('[role="dialog"][aria-modal="true"],[role="alertdialog"]');
      setFront(dialogs[dialogs.length - 1] || null);
    };
    const observer = new MutationObserver(refresh);
    // Sheets mount in the root portal. Full-screen films are siblings of
    // the page inside the shell and leave without changing the portal.
    observer.observe(app, { childList: true });
    const shell = app.querySelector('.app-shell');
    if (shell) observer.observe(shell, { childList: true });
    refresh();
    return () => observer.disconnect();
  }, []);
  return front;
}

export default function LiveGuide({ view, sheet, accountType, credit, hasBank, hasAccounts, transactionType, canAutomate, cloud, paused, onWatch, onClose }) {
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState(0);
  const [compact, setCompact] = useState(false);
  const [id, title] = GUIDE_TOPICS[index];
  const choose = useCallback(next => {
    setIndex(next);
    setStep(0);
    setCompact(false);
  }, []);
  const nextTopic = () => index + 1 === GUIDE_TOPICS.length ? onClose() : choose(index + 1);
  const panel = useRef(null), ring = useRef(null);
  const previousForm = useRef('');
  const front = useFrontDialog();
  const picker = front?.classList.contains('new-account-sheet');
  const inForm = guidedForm(id, sheet);
  const matchingDialog = front?.matches('.acct-sheet, .tx-sheet, .loyalty-sheet, .autolog-sheet, .planning-limits-sheet');
  const current = guideStep({ id, view, sheet, picker, step, accountType, credit, hasBank, hasAccounts, transactionType, canAutomate, cloud });
  const active = !paused && !!current && (!front || picker || (inForm && matchingDialog));
  const selector = current?.selector;
  const advance = current?.advance;
  const trigger = current?.event;
  const resume = current?.resume;
  const nextStep = useCallback(() => setStep(n => resume ?? n + 1), [resume]);

  // A failed submission leaves the real form open. Only leaving the matching
  // form advances the lesson. Closing it is always an alternative to saving.
  useLayoutEffect(() => {
    if (inForm) {
      // A screen and its sheet have separate sequences, even within a topic.
      if (previousForm.current !== id) setStep(0);
      previousForm.current = id;
    } else if (!sheet && previousForm.current === id) {
      previousForm.current = '';
      if (index + 1 === GUIDE_TOPICS.length) onClose();
      else choose(index + 1);
    } else if (sheet) previousForm.current = '';
  }, [id, index, inForm, sheet, choose, onClose]);

  useLayoutEffect(() => {
    if (!active || !advance) return undefined;
    const respond = event => {
      const control = event.target.closest?.(advance);
      if (!control || control.matches(':disabled,[aria-disabled="true"]') || (front && !front.contains(control))) return;
      nextStep();
    };
    document.addEventListener(trigger, respond, true);
    return () => document.removeEventListener(trigger, respond, true);
  }, [active, advance, trigger, nextStep, front]);

  useLayoutEffect(() => {
    if (!front || !active) return undefined;
    front.setAttribute('aria-owns', 'live-guide-panel');
    return () => front.removeAttribute('aria-owns');
  }, [front, active]);
  useGuideAnchor(panel, ring, { selector, scope: front, active, compact });
  if (!active) return null;
  const end = index === GUIDE_TOPICS.length - 1;
  return <>
    <div ref={ring} className="live-guide-ring" aria-hidden="true" hidden />
    <aside ref={panel} id="live-guide-panel" className={'live-guide' + (compact ? ' is-compact' : '')} data-topic={id}
      aria-label={tr('Interactive tour')} data-no-edge-swipe>
      <div className="live-guide-bar">
        <button type="button" className="live-guide-avatar" aria-label={compact ? tr('Interactive tour') : tr('Minimize')}
          aria-expanded={!compact} onClick={() => setCompact(!compact)}>
          <AriesMascot state="celebrate" size={42} animated={false} />
        </button>
        {!compact && <>
          <label className="live-guide-topic">
            <span dir="ltr">{index + 1} / {GUIDE_TOPICS.length}</span>
            <strong>{tr(title)} <Icon name="down" size={13} /></strong>
            <select aria-label={tr('Interactive tour')} value={index} disabled={!!front} onChange={e => choose(Number(e.target.value))}>
              {GUIDE_TOPICS.map(([key, label], i) => <option key={key} value={i}>{tr(label)}</option>)}
            </select>
          </label>
          <button type="button" className="live-guide-close" aria-label={tr('Close {name}', { name: tr('Interactive tour') })} onClick={onClose}><Icon name="close" size={18} /></button>
        </>}
      </div>
      {!compact && <>
        <p id="live-guide-tip" aria-live="polite" aria-atomic="true">{current.text}</p>
        {current.films && <div className="live-guide-films">
          {films.map((film, i) => <button key={film} type="button" onClick={() => onWatch(film)}>
            <Icon name="play" size={15} />{i ? 'Google Pay' : tr('iPhone Shortcuts')}
          </button>)}
        </div>}
        <div className="live-guide-foot">
          <span className="live-guide-meter" aria-hidden="true"><i style={{ width: (index + (step + 1) / ((current.count || 1) + 1)) * 100 / GUIDE_TOPICS.length + '%' }} /></span>
          {step > 0 && current.count > 1 && <button type="button" aria-label={tr('Previous')} onClick={() => setStep(n => Math.max(0, n - 1))}><Icon name="back" size={17} /></button>}
          {!front && !current.finish && <button type="button" aria-label={end ? undefined : tr('Skip') + ' · ' + tr(title)}
            onClick={nextTopic}>{end ? tr('Done') : tr('Skip')}</button>}
          {current.next && <button type="button" className="live-guide-next" onClick={current.finish ? nextTopic : nextStep}>{tr('Next')}<Icon name="chevron" size={15} /></button>}
        </div>
      </>}
    </aside>
  </>;
}
