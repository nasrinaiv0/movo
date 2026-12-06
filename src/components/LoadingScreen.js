import React from 'react';
import { MovoMark } from './MovoLogo';
import SeasonalDecor from './SeasonalDecor';
import { DEFAULT_TAGLINE, DEFAULT_TITLE, splashStyle } from '../lib/loadingScreen';

/*
 * The loading screen shown while a session opens: MOVO's standard one, or the owner's (lib/loadingScreen.js) with its
 * own name line, tagline, colours and the live holiday decoration. Matches the first-frame screen in index.html.
 */
export default function LoadingScreen({ screen, theme, status }) {
  return <div className="movo-brand-splash movo-session-splash" data-theme={theme} data-season={screen?.season?.id} data-palette={screen?.colors ? 'owner' : undefined} style={splashStyle(screen?.colors)} role="status">
    {screen?.season && <SeasonalDecor season={screen.season} className="movo-splash-decor" viewBox="200 0 200 100" aspect="xMidYMin meet" />}
    <MovoMark size={92} />
    <span className="w">{screen?.title || DEFAULT_TITLE}</span>
    <span className="s">{screen?.tagline || DEFAULT_TAGLINE}</span>
    <span className="movo-splash-status">{status}</span>
  </div>;
}
