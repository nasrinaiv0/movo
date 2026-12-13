import React from 'react';

// Displace only the perimeter, with a neutral middle. A static, local map
// avoids a canvas render loop and requires no access to the page's contents.
const edge = (high, low) => `<stop stop-color="${high}"/><stop offset=".2" stop-color="#808080"/><stop offset=".8" stop-color="#808080"/><stop offset="1" stop-color="${low}"/>`;
const map = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="128" height="64" viewBox="0 0 128 64" preserveAspectRatio="none">
  <linearGradient id="x">${edge("#ff8080", "#008080")}</linearGradient>
  <linearGradient id="y" x2="0" y2="1">${edge("#80ff80", "#800080")}</linearGradient>
  <rect width="128" height="64" fill="url(#x)"/>
  <rect width="128" height="64" fill="url(#y)" opacity=".5"/>
</svg>`);

export default function DockRefraction() {
  return <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute', pointerEvents: 'none' }}>
    <defs>
      <filter id="movo-lens" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feImage href={map} result="rim" preserveAspectRatio="none" width="100%" height="100%" />
        <feDisplacementMap in="SourceGraphic" in2="rim" scale="12" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </defs>
  </svg>;
}
