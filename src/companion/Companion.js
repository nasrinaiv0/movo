import React from 'react';
import AriesMascot from '../components/AriesMascot';
import { resolveHomeMascot, PlushPortrait } from '../components/PlushMascots';
import { GalaxyPortrait } from '../components/GalaxyMascots';
import { resolveGalaxy } from '../lib/mascotTheme';
import './companion.css';

export function signFor(prefs, premium, plan) {
  return resolveGalaxy(prefs?.mascotStyle, premium)?.id ||
    resolveHomeMascot(prefs?.mascotStyle, premium, plan).plush?.id || 'aries';
}
/** MOVO's own drawn mascots: the one the person chose, or Aries. */
export default function Companion({ prefs, premium = false, plan, action, size = 128, label }) {
  const galaxy = resolveGalaxy(prefs?.mascotStyle, premium);
  const { plush, mode } = resolveHomeMascot(prefs?.mascotStyle, premium, plan);
  const expression = ['angry','sad','duplicate','umbrella'].includes(action) ? 'concerned' :
    ['happy','challenge','saving','celebrate','income','upgrade'].includes(action) ? 'happy' : 'calm';
  const photo = mode === 'photo' && typeof prefs?.mascot === 'string' && /^data:image\/(?:jpeg|png|webp);base64,/.test(prefs.mascot);
  return <span className="companion-portrait" style={{ width: size }} role={label ? 'img' : undefined}
    aria-label={label || undefined} aria-hidden={!label}>
    {photo ? <img src={prefs.mascot} alt="" /> :
      galaxy ? <GalaxyPortrait sign={galaxy} pose={expression} /> :
        plush ? <PlushPortrait mascot={plush} expression={expression} /> :
          <AriesMascot state={expression === 'concerned' ? 'sad' : expression === 'happy' ? 'happy' : action} size={size} animated={false} />}
  </span>;
}
