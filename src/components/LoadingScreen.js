import React from 'react';
import { MovoMark } from './MovoLogo';
import SeasonalDecor from './SeasonalDecor';
import { t } from '../lib/i18n';
import { DEFAULT_TAGLINE, DEFAULT_TITLE, splashStyle } from '../lib/loadingScreen';

/*
 * The loading screen shown while a session opens: MOVO's standard one, or the owner's (lib/loadingScreen.js) with its
 * own name line, tagline, colours and the live holiday decoration. Matches the first-frame screen in index.html.
 */
export default function LoadingScreen({ screen, theme, status }) {
  const christmas = screen?.season?.id === 'christmas';
  return <div className="movo-brand-splash movo-session-splash" data-theme={theme} data-season={screen?.season?.id} data-palette={screen?.colors ? 'owner' : undefined} style={splashStyle(screen?.colors)} role="status" aria-label={christmas ? `${DEFAULT_TITLE}. ${t('Loading…')} ${t('Merry Christmas')}` : undefined}>
    {screen?.season && !christmas && <SeasonalDecor season={screen.season} className="movo-splash-decor" viewBox="200 0 200 100" aspect="xMidYMin meet" flat />}
    <MovoMark size={92} />
    <span className="w">{christmas ? DEFAULT_TITLE : (screen?.title || DEFAULT_TITLE)}</span>
    <span className="s">{christmas ? 'Merry Christmas' : (screen?.tagline || DEFAULT_TAGLINE)}</span>
    <span className="movo-splash-status">{status}</span>
  </div>;
}
