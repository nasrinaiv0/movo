import React, { createContext, useContext } from 'react';
import { BONNET_ART, PLUSH_BONNETS, bonnetTransform } from '../lib/christmasBonnet';
import './ChristmasBonnet.css';

export const ChristmasBonnetContext = createContext(false);
export const useChristmasBonnet = () => useContext(ChristmasBonnetContext) === true;

export function BonnetShapes({ positions }) {
  return (positions || []).map((position, i) => <g key={i} data-christmas-bonnet="true" transform={bonnetTransform(position)} aria-hidden="true">
    {BONNET_ART.map(([Tag, attrs], j) => <Tag key={j} {...attrs} />)}
  </g>);
}

// Keep the original DOM and image sizing completely unchanged while disabled.
export function FestivePortrait({ sign, className = '', ...imageProps }) {
  const enabled = useChristmasBonnet();
  if (!enabled || !PLUSH_BONNETS[sign]) return <img className={className} {...imageProps} alt={imageProps.alt || ''} />;
  return <span className={`${className} festive-portrait`} style={{ position: 'relative' }}>
    <img {...imageProps} alt={imageProps.alt || ''} />
    <svg className="festive-portrait-hats" viewBox="0 0 320 320" aria-hidden="true" focusable="false">
      <BonnetShapes positions={PLUSH_BONNETS[sign]} />
    </svg>
  </span>;
}
