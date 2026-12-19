import React from 'react';
import Stage from './Stage';
import AriesMascot from '../components/AriesMascot';
import { resolveHomeMascot, PlushPortrait } from '../components/PlushMascots';
import { GalaxyPortrait } from '../components/GalaxyMascots';
import { resolveGalaxy } from '../lib/mascotTheme';
import { companionSettings } from './policy';

export function signFor(prefs, premium, plan) {
  return resolveGalaxy(prefs?.mascotStyle, premium)?.id ||
    resolveHomeMascot(prefs?.mascotStyle, premium, plan).plush?.id || 'aries';
}
export default function Companion({ prefs, premium = false, plan, action, size = 128, play, suspended, label }) {
  const { name, enabled } = companionSettings(prefs);
  const galaxy = resolveGalaxy(prefs?.mascotStyle, premium);
  const { plush, mode } = resolveHomeMascot(prefs?.mascotStyle, premium, plan);
  const expression = ['angry','sad','duplicate','umbrella'].includes(action) ? 'concerned' :
    ['happy','challenge','saving','celebrate','income','upgrade'].includes(action) ? 'happy' : 'calm';
  const photo = mode === 'photo' && typeof prefs?.mascot === 'string' && /^data:image\/(?:jpeg|png|webp);base64,/.test(prefs.mascot);
  return <span className="companion-portrait" style={{ width: size }} role={label ? 'img' : undefined}
    aria-label={label ? (enabled && name ? name + ' · ' + label : label) : undefined} aria-hidden={!label}>
    {photo ? <img src={prefs.mascot} alt="" /> :
      <Stage prefs={prefs} classic={!plush && !galaxy} sign={galaxy?.id || plush?.id || 'aries'} action={action} size={size} play={play} suspended={suspended}>
        {galaxy ? <GalaxyPortrait sign={galaxy} pose={expression} /> :
          plush ? <PlushPortrait mascot={plush} expression={expression} /> :
            <AriesMascot state={expression === 'concerned' ? 'sad' : expression === 'happy' ? 'happy' : action} size={size} animated={false} />}
      </Stage>}
  </span>;
}
