import React from 'react';

// Local corner artwork only. The profile image stays untouched underneath.
const ornaments = {
  christmas: <g>
    <path fill="#14734b" d="M16 21Q10 13 2 15L4 21 1 24 7 25 9 30Q16 27 16 21M16 21Q12 10 20 2L22 7 27 6 26 12 31 14Q27 21 16 21"/>
    <path stroke="#87cc85" strokeWidth="1.6" d="M7 21L17 22 23 12"/>
    <g fill="#e73542"><circle cx="13" cy="17" r="4.5"/><circle cx="21" cy="20" r="5"/><circle cx="15" cy="25" r="5"/></g>
    <path fill="#ffbdb0" d="M11 15h3v2h-3zM19 18h3v2h-3zM13 23h3v2h-3z"/>
  </g>,
  new_year: <path fill="#ffc44f" d="M16 1 20 11 31 12 23 20 25 31 16 25 6 31 9 20 1 12 12 11Z"/>,
  lunar_new_year: <g><path stroke="#ffca49" strokeWidth="4" d="M16 1V31M9 5H23M9 25H23"/><ellipse cx="16" cy="15" rx="14" ry="9" fill="#d52231"/><ellipse cx="16" cy="15" rx="7" ry="9" fill="#ff5747" stroke="#ffc748" strokeWidth="2"/></g>,
  valentines: <path fill="#f44470" d="M16 30C-12 13 6 -4 16 8 26 -4 44 13 16 30"/>,
  eid: <path fill="#ffd46a" d="M18 1A15 15 0 1 0 31 20 13 13 0 0 1 18 1M24 3 26 8 31 10 26 12 24 17 22 12 17 10 22 8Z"/>,
  halloween: <g><path stroke="#5c973e" strokeWidth="4" d="M16 11Q15 4 21 2"/><rect x="1" y="8" width="30" height="22" rx="11" fill="#ff912d"/><path fill="#492039" d="M6 18 10 12 14 18ZM18 18 22 12 26 18ZM8 21Q16 30 24 21Z"/></g>,
  diwali: <g><path fill="#ffb933" d="M16 1Q3 18 16 18 28 18 16 1"/><path fill="#e85533" d="M1 18H31Q16 44 1 18"/><path stroke="#ffcf58" strokeWidth="3" d="M1 19H31"/></g>,
};

export default function ProfileDecoration({ id }) {
  if (!Object.hasOwn(ornaments, id)) return null;
  return <svg data-profile-holiday={id} aria-hidden="true" focusable="false" viewBox="0 0 32 32"
    style={{ position: 'absolute', width: '38%', height: '38%', right: '-2%', bottom: '-2%', pointerEvents: 'none', filter: 'drop-shadow(0 1px 1px #0005)' }}>
    {ornaments[id]}
  </svg>;
}
