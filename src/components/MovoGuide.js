import React, { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import GuideArt from './GuideArt';
import { GUIDE_DECKS } from './guideSlides';
import { canAnimate } from '../lib/motion';
import { pushBackLayer } from '../lib/backNavigation';
import { t as tr } from '../lib/i18n';

/*
 * The MOVO guide (owner, 2026-12-07), replacing the narrated screenshot tour (FeatureTour.js, retained but no longer
 * loaded). A full-screen deck of original, code-drawn slides:
 *  - deck "welcome": first run, before the welcome choices; ends with "Get started".
 *  - deck "features": "Explore features" (Get started checklist) and Settings → MOVO guide.
 * Next/Back buttons, a horizontal swipe, the arrow keys, Escape and device Back all work. "Skip" closes the deck and
 * counts as finished (the iOS acceptance test relies on that button name). Motion is a short ease-out slide and a
 * staggered entrance (transform/opacity), skipped with reduced motion and in tests.
 */
const SWIPE_PX = 48;

export default function MovoGuide({ deck = 'welcome', onDone }) {
  const slides = GUIDE_DECKS[deck] || GUIDE_DECKS.welcome;
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const swipe = useRef(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const slide = slides[index];
  const last = index === slides.length - 1;
  const animated = canAnimate();

  const go = useCallback((step) => {
    const next = index + step;
    if (next >= slides.length) { doneRef.current?.(); return; }
    if (next < 0) return;
    setDir(step);
    setIndex(next);
  }, [index, slides.length]);

  useEffect(() => pushBackLayer(() => doneRef.current?.()), []);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'Escape') doneRef.current?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  const onPointerDown = (e) => { swipe.current = { x: e.clientX, y: e.clientY }; };
  const onPointerUp = (e) => {
    const start = swipe.current; swipe.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(e.clientY - start.y)) go(dx < 0 ? 1 : -1);
  };

  return <div className={`movo-guide deck-${deck}${animated ? ' is-animated' : ''}`} role="dialog" aria-modal="true" aria-labelledby="movo-guide-title" aria-describedby="movo-guide-text" data-no-edge-swipe>
    <div className="movo-guide-top">
      <div className="movo-guide-progress" role="progressbar" aria-label={tr('MOVO guide')} aria-valuemin={1} aria-valuemax={slides.length} aria-valuenow={index + 1}>
        <i style={{ transform: `scaleX(${(index + 1) / slides.length})` }} />
      </div>
      {!last && <button type="button" className="link-button movo-guide-skip" onClick={() => doneRef.current?.()}>{tr('Skip')}</button>}
    </div>
    <div className="movo-guide-stage" onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => { swipe.current = null; }}>
      <div key={slide.id + index} className="movo-guide-slide" style={{ '--dir': dir }}>
        <GuideArt art={slide.art} />
        <h2 id="movo-guide-title">{tr(slide.title)}</h2>
        <p id="movo-guide-text">{tr(slide.text)}</p>
      </div>
    </div>
    <div className="movo-guide-actions">
      <button type="button" className="secondary-button movo-guide-back" onClick={() => go(-1)} disabled={index === 0} aria-label={tr('Back')}><Icon name="back" size={20} /></button>
      <button type="button" className="primary-button movo-guide-next" onClick={() => go(1)} autoFocus>{last ? tr(deck === 'welcome' ? 'Get started' : 'Done') : tr('Next')}</button>
    </div>
  </div>;
}
