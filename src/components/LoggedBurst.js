import React, { useEffect } from 'react';
import { GalaxyPortrait, Particles } from './GalaxyMascots';
import { PlushPortrait, resolveHomeMascot } from './PlushMascots';
import Companion from '../companion/Companion';
import { MovoMark } from './MovoLogo';
import { canAnimate } from '../lib/motion';
import { t as tr } from '../lib/i18n';

/** A short, calm "saved" moment with the Movo wallet mark, shown when a transaction is logged. */
export default function LoggedBurst({ id, label, badge, onDone, scene, prefs, premium, plan, action = 'expense' }) {
  const studio = prefs?.companionMode === 'studio' && !badge;
  useEffect(() => {
    if (!id) return undefined;
    const timer = setTimeout(onDone, canAnimate() ? (badge || studio ? 2600 : 1500) : 900);
    return () => clearTimeout(timer);
  }, [id, badge, onDone, studio]);
  if (!id) return null;
  if (badge) return <div key={id} className="logged-burst badge-burst" role="status" aria-live="polite">
    <span className={`streak-badge earned unlocking tier-${badge.tier || 'standard'}`} style={{ '--badge': badge.color }}><MovoMark size={38} tone="white" /></span>
    <strong>{label}</strong>
  </div>;
  if (studio) return <div key={id} className="logged-burst studio-moment" role="status" aria-live="polite">
    <Companion plan={plan} prefs={prefs} premium={premium} action={action} size={144} />
    <strong>{label || tr('Transaction logged')}</strong>
  </div>;
  const plush = scene && resolveHomeMascot(scene.style, true).plush;
  return <div key={id} className="logged-burst" role="status" aria-live="polite">
    <span className="logged-mark">
      {scene && <Particles />}
      {plush ? <PlushPortrait mascot={plush} expression="happy" />
        : scene ? <GalaxyPortrait sign={scene} pose="happy" /> : <MovoMark size={46} />}
      <svg className="logged-check" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" /><path d="M7 12.5l3.2 3.2L17 9" /></svg></span>
    <strong>{label || tr('Transaction logged')}</strong>
  </div>;
}
