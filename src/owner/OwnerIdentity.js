import React from 'react';
import AriesMascot from '../components/AriesMascot';

// The owner's version of the wallet keeps MOVO's V-shaped flap and adds an
// inset card. All of the artwork is inline so signing in needs no image host.
export function OwnerBrand() {
  return <div className="occ-brand">
    <svg width="48" height="44" viewBox="0 0 56 50" fill="none" aria-hidden="true">
      <path d="M4 18Q4 11 11 9L39 2Q45 1 46 7V19Z" fill="#036247"/>
      <rect x="10" y="11" width="34" height="14" rx="3" transform="rotate(-10 10 11)" fill="#baf3c5"/>
      <rect x="3" y="11" width="49" height="36" rx="10" fill="#067658"/>
      <path d="M3 21Q3 11 13 11H21L28 22V30H3Z" fill="#48c982"/>
      <path d="M28 22L35 11H42Q52 11 52 21V30H28Z" fill="#10aa72"/>
      <path d="M43 25H51Q55 25 55 29V34Q55 38 51 38H43A6.5 6.5 0 0 1 43 25" fill="#084c3d"/>
      <circle cx="44" cy="31.5" r="2.6" fill="#adf7bd"/>
    </svg>
    <div><strong>MOVO</strong><small>Owner Console</small></div>
  </div>;
}

// Layered ridges also form the smaller horizon behind the workspace header.
export function OwnerLandscape({ mascot = false }) {
  return <div className={'occ-landscape' + (mascot ? ' occ-meadow' : '')} aria-hidden="true">
    <svg viewBox="0 0 480 440" preserveAspectRatio="none" focusable="false">
      <g className="occ-daylight">
        <circle cx="344" cy="103" r="78" fill="#fffecc" opacity=".24"/>
        <circle cx="344" cy="103" r="53" fill="#fffecc" opacity=".45"/>
        <circle cx="344" cy="103" r="40" fill="#fffde3"/>
        <path d="M30 109h123c-2-8-16-12-29-12-14-29-51-27-63-2-14 0-28 4-31 14Zm256 32h150c-5-11-21-14-32-14-9-21-49-29-68-1-17-2-41 2-50 15Z" fill="white" opacity=".7"/>
        <path d="M173 54q11-2 17 7 6-11 17-11m-57 27q7-1 11 4 5-7 12-7" fill="none" stroke="#3f8477" strokeWidth="2.4" strokeLinecap="round"/>
      </g>
      <g className="occ-moonlight" fill="#f8f8dc">
        <path d="M355 60a43 43 0 1 0 30 63 39 39 0 0 1-30-63"/>
        {[[35,90],[89,42],[121,138],[155,74],[180,17],[207,119],[252,63],[292,16],[406,34],[425,131],[458,72]].map(([x,y],i)=>
          <path key={x} transform={`translate(${x} ${y}) scale(${i%3===0?1:.52})`} d="M0-8Q1 0 7 0Q1 0 0 8Q-1 0-7 0Q-1 0 0-8"/>)}
      </g>
      <path d="M0 178L48 148Q58 142 71 151L125 187L215 126Q222 121 232 129L284 162L304 151L378 194L480 124V440H0Z" fill="var(--ridge-far)"/>
      <path d="M0 135C101 162 139 242 261 252Q345 179 480 152V440H0Z" fill="var(--ridge-mid)"/>
      <path d="M0 211Q105 203 198 268C299 259 404 179 480 207V440H0Z" fill="var(--ridge-near)"/>
      <g fill="var(--pine)">
        {[[10,281,.9],[42,289,1.2],[74,288,.77],[104,298,.58],[365,296,.6],[391,306,.95],[438,318,1.5],[471,309,1.1]].map(([x,y,s])=>
          <path key={x} transform={`translate(${x} ${y}) scale(${s})`} d="M0-94L-16-55H-9L-22-26H-13L-28 2H28L13-26H22L9-55H16Z"/>)}
      </g>
      <path d="M0 252Q94 269 260 320Q362 261 480 267V440H0Z" fill="var(--grass)"/>
      <path d="M0 324Q236 259 480 331V440H0Z" fill="var(--hill)"/>
      <path d="M0 355Q198 420 480 346V440H0Z" fill="var(--ground)"/>
      <path d="M-10 373Q95 353 250 440H0Zm500-44Q360 358 314 440H480Z" fill="var(--pine)"/>
      {[[38,337],[64,350],[117,338],[154,371],[355,350],[386,331],[418,346],[446,314],[273,406]].map(([x,y])=>
        <g key={x} transform={`translate(${x} ${y})`}><path d="M0 11L-3 0M0 10L4 4" stroke="var(--pine)" strokeWidth="2"/><circle cx="-3" r="3.3" fill="#ffe49b"/></g>)}
    </svg>
    {mascot && <AriesMascot state="welcome" size="49%" className="occ-guide" />}
  </div>;
}
