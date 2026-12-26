import React, { useEffect, useState } from 'react';
import { MovoMark } from './MovoLogo';
import { merchantLogoUrl } from '../lib/merchantFavicons';
import { logoSourceAllowed, thirdPartyArtworkAllowed } from '../lib/assetRights';
import offlineLogos from '../lib/offlineBrandLogos.json';

const LOGO_FETCH_SIZE = 128;

/** The MOVO mark in a neutral app-icon tile: shown wherever a bank, wallet or merchant logo cannot be fetched. */
export function MovoFallback({ className = '', tone }) {
  return <span className={`brand-fallback ${className}`.trim()} aria-hidden="true"><MovoMark size={24} tone={tone} /></span>;
}

/** A remote brand logo that falls back to the MOVO mark (or a given `fallback`) when there is no URL or it fails. */
export default function BrandLogo({ src, name, fallbackSrcs = [], fallback, className = '', size, onMissing }) {
  // `size` is the on-screen size. Always fetch the largest favicon so logos stay sharp on 2x and 3x screens.
  const remoteSources = [src, name ? merchantLogoUrl(name, { size: LOGO_FETCH_SIZE }) : '', ...fallbackSrcs].filter(value => value && logoSourceAllowed(value));
  const bundled = thirdPartyArtworkAllowed() ? offlineLogos : {}; // iPhone builds fetch icons and never carry copies
  const sources = remoteSources.flatMap(value => {
    try {
      const url = new URL(value);
      const domain = url.hostname === 'www.google.com' && url.pathname === '/s2/favicons' ? url.searchParams.get('domain') : '';
      return bundled[domain] ? [bundled[domain], value] : [value];
    } catch { return [value]; }
  }).filter((value, index, all) => Boolean(value) && all.indexOf(value) === index);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => { setAttempt(0); }, [sources.join('|')]);
  const activeSrc = sources[attempt] || '';
  const failed = !activeSrc;
  useEffect(() => { onMissing?.(failed); }, [failed, onMissing]);
  if (failed) return fallback === undefined ? <MovoFallback className={className} /> : fallback;
  return <img className={className} src={activeSrc} alt="" width={size} height={size} loading="lazy" decoding="async" referrerPolicy="no-referrer" draggable="false" onError={() => setAttempt(index => Math.min(index + 1, sources.length))} />;
}
