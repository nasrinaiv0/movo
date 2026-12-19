import React, { createContext, useContext } from 'react';
import { costumeArt, costumeId, PLUSH_BONNETS, bonnetTransform } from '../lib/christmasBonnet';
import './ChristmasBonnet.css';

export const ChristmasBonnetContext = createContext(false);
// Older callers pass true for an evergreen Christmas bonnet.
export const useChristmasBonnet = () => costumeId(useContext(ChristmasBonnetContext));

// The Christmas bonnet belongs to the classic MOVO ram. Other holiday
// accessories still use each collection's original pose-specific anchors.
export function useZodiacCostume() {
  const id = useChristmasBonnet();
  return id === 'christmas' ? false : id;
}

function Accessory({ id }) {
  return costumeArt(id).map(([Tag, attrs], j) => <Tag key={j} {...attrs} />);
}

export function CostumeSample({ id }) {
  return <svg width="56" height="44" viewBox="-53 -64 120 84" aria-hidden="true" focusable="false">
    <Accessory id={id} />
  </svg>;
}

export function BonnetShapes({ positions }) {
  const id = useZodiacCostume();
  if (!id) return null;
  return (positions || []).map((position, i) => <g key={i} data-mascot-costume={id}
    transform={bonnetTransform(position)} aria-hidden="true">
    <Accessory id={id} />
  </g>);
}

// Keep the original DOM and image sizing completely unchanged while disabled.
export function FestivePortrait({ sign, className = '', ...imageProps }) {
  const enabled = useZodiacCostume();
  if (!enabled || !PLUSH_BONNETS[sign]) return <img className={className} {...imageProps} alt={imageProps.alt || ''} />;
  return <span className={`${className} festive-portrait`} style={{ position: 'relative' }}>
    <img {...imageProps} alt={imageProps.alt || ''} />
    <svg className="festive-portrait-hats" viewBox="0 0 320 320" aria-hidden="true" focusable="false">
      <BonnetShapes positions={PLUSH_BONNETS[sign]} />
    </svg>
  </span>;
}
