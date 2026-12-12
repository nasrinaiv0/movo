import React from 'react';

// A decorative banknote pattern in the empty corner of a flat balance.
// Never replace, distort or animate a non-flat balance chart.
const strokes = Array.from({ length: 22 }, (_, i) => (
  <path key={i} opacity={.09 + i * .005}
    d={`M${5 + i * 5} 146 C${108 + i * 7} 83 ${24 + i * 6} ${32 + i * 4} 238 ${-5 + i * 3}`} />
));

export default function BalanceEngraving({ trend, style }) {
  if (style === 'off' || style === 'bars' || !trend?.length || !trend.every(n => n === trend[0])) return null;
  return <svg aria-hidden="true" className="balance-engraving" viewBox="0 0 220 132"
    preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth=".9">{strokes}</svg>;
}
