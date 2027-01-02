import React from 'react';
import GlassSurface, { GlassScene, material } from './GlassSurface';

// Trace the continuous corners and V fold of MOVO's original green wallet.
export const paths = {
  "outline": "M113 677V347C113 244 166 191 269 191H755C858 191 911 244 911 347V677C911 780 858 833 755 833H269C166 833 113 780 113 677Z",
  "clasp": "M654 661C654 603 682 575 740 575H854C912 575 940 603 940 661C940 719 912 747 854 747H740C682 747 654 719 654 661Z",
  "flap": "M113 476V347C113 244 166 191 269 191H327L512 452L697 191H755C858 191 911 244 911 347V476C911 505 897 519 868 519H156C127 519 113 505 113 476Z"
};

const panes = [
  [paths.outline, 113, 191, 798, 642, 156, .54, 'rgba(14,118,85,.38)'],
  [paths.flap, 113, 191, 798, 328, 43, .56, 'rgba(47,189,126,.32)'],
  [paths.clasp, 654, 575, 286, 172, 86, .5, 'rgba(23,173,112,.38)'],
  ['M718 661a36 36 0 1 0 72 0a36 36 0 1 0 -72 0Z', 718, 625, 72, 72, 36, .65, 'rgba(111,220,161,.35)'],
];

// The body and strap must stay separate so the right edge can refract under the clasp.
// Use an unscaled stage to obtain the same shape at any export pixel ratio.
export function WalletStage({ background, texture, children }) {
  return (
    <GlassScene appearance="light" adaptive={false} specular={false}
      tintAmount={material.tintOpacity} backdrop={background}
      style={{ width: 1024, height: 1024, position: 'relative', overflow: 'hidden', background }}>
      {texture && <div style={{ position: 'absolute', inset: 0, clipPath: 'path("' + paths.outline + paths.clasp + '")' }}>
        <img alt="" src={texture} width="1024" height="1024" style={{ opacity: .14, filter: 'blur(6px)' }} />
      </div>}
      {panes.map(([path, left, top, width, height, radius, opacity, tint]) =>
        <div key={path} style={{ position: 'absolute', inset: 0, clipPath: 'path("' + path + '")' }}>
          <GlassSurface
            {...material} width={width} height={height} borderRadius={radius} tint={tint}
            style={{ position: 'absolute', left, top, opacity }}
          />
        </div>
      )}
      {children}
    </GlassScene>
  );
}
