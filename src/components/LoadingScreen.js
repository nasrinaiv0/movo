import React from 'react';
import { MovoMark } from './MovoLogo';
import SeasonalDecor from './SeasonalDecor';
import { t } from '../lib/i18n';
import { DEFAULT_TAGLINE, DEFAULT_TITLE, splashStyle } from '../lib/loadingScreen';

/*
 * The loading screen shown while a session opens. Matches the first-frame screen in index.html (styles live there):
 *  - Standard (owner, 2026-12-07): an instant app shell, a skeleton of Home in the person's theme and accent. Static
 *    blocks that fade in once, with nothing about the person (no names, numbers or records), so it can never show
 *    another owner's or a guest's copy while the opening sync runs.
 *  - The owner's loading screen (lib/loadingScreen.js), when switched on for today: its name line, tagline, colours
 *    and the live holiday decoration.
 */
export function AppShellSkeleton() {
  return <>
    <div className="mv-sk" aria-hidden="true">
      <div className="mv-sk-head"><i /><span><i /><i /></span><span className="mv-sk-acts"><i /><i /><i /></span></div>
      <i className="mv-sk-hero" />
      <div className="mv-sk-row"><i /><i /><i /></div>
      <i className="mv-sk-title" />
      <i className="mv-sk-card" /><i className="mv-sk-card" />
    </div>
    <i className="mv-sk-nav" aria-hidden="true" />
  </>;
}

export default function LoadingScreen({ screen, theme, status, scene }) {
  const christmas = screen?.season?.id === 'christmas';
  return <div className="movo-brand-splash movo-session-splash" data-mode={screen || scene ? 'brand' : undefined} data-landscape={scene?.landscape} data-festival={scene?.festival} data-theme={theme} data-season={screen?.season?.id} data-palette={screen?.colors ? 'owner' : undefined} style={splashStyle(screen?.colors)} role="status" aria-label={christmas ? `${DEFAULT_TITLE}. ${t('Loading…')} ${t('Merry Christmas')}` : undefined}>
    {scene?.animate && <div className="mv-weather" aria-hidden="true" data-weather={scene.landscape} />}
    {screen?.season && !christmas && !scene && <SeasonalDecor season={screen.season} className="movo-splash-decor" viewBox="200 0 200 100" aspect="xMidYMin meet" flat />}
    <MovoMark animatePalette size={92} />
    <span className="w">{christmas ? DEFAULT_TITLE : (screen?.title || DEFAULT_TITLE)}</span>
    <span className="s">{christmas ? 'Merry Christmas' : (screen?.tagline || DEFAULT_TAGLINE)}</span>
    {!scene && !screen && <AppShellSkeleton />}
    <span className="movo-splash-status">{status}</span>
  </div>;
}
