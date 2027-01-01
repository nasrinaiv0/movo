import React from 'react';
import GlassSurface, { GlassScene, material } from './GlassSurface';

export const paths = {
  "outline": "M113 649V375A181 181 0 0 1 294 194H730A181 181 0 0 1 911 375V649A181 181 0 0 1 730 830H294A181 181 0 0 1 113 649Z",
  "clasp": "M737.5 578H856.5A83.5 83.5 0 0 1 856.5 745H737.5A83.5 83.5 0 0 1 737.5 578Z",
  "flap": "M113 475V375A181 181 0 0 1 294 194H326L512 453L698 194H730A181 181 0 0 1 911 375V475A46 46 0 0 1 865 521H159A46 46 0 0 1 113 475Z"
};

const panes = [
  [paths.outline, 113, 194, 798, 636, 181, .40, 'rgba(220,220,220,.055)'],
  [paths.flap, 113, 194, 798, 327, 46, .58, 'rgba(245,245,245,.09)'],
  [paths.clasp, 654, 578, 286, 167, 83.5, .54, 'rgba(226,226,226,.12)'],
  ['M719 661a35 35 0 1 0 70 0a35 35 0 1 0 -70 0Z', 719, 626, 70, 70, 35, .72, 'rgba(244,244,244,.18)'],
];

// The body and strap must stay separate so the right edge can refract under the clasp.
// Use an unscaled stage to obtain the same shape at any export pixel ratio.
export function WalletStage({ background, texture, children }) {
  return (
    <GlassScene appearance="light" adaptive={false} specular={false}
      tintAmount={material.tintOpacity} backdrop={background}
      style={{ width: 1024, height: 1024, position: 'relative', overflow: 'hidden', background }}>
      {texture && <div style={{ position: 'absolute', inset: 0, clipPath: 'path("' + paths.outline + paths.clasp + '")' }}>
        <img alt="" src={texture} width="1024" height="1024" style={{ opacity: .055, filter: 'grayscale(1) blur(6px)' }} />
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
