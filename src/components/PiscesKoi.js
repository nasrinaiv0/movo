import React, { useId } from 'react';
import './PiscesKoi.css';

// Each fish is rigged independently of the girl's sprite. The tail and the
// near fin pivot where they meet the body. The far fin stays behind the belly.
function Koi({ partner = false }) {
  const id = useId().replace(/:/g, '');
  const pearl = 'url(#' + id + '-pearl)', silk = 'url(#' + id + '-silk)', gold = 'url(#' + id + '-gold)';
  return <span className={'gx-koi' + (partner ? ' gx-koi-partner' : '')}>
    <svg viewBox="0 0 92 66" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={id + '-pearl'} cx=".63" cy=".27" r=".76">
          <stop stopColor="#fff"/><stop offset=".45" stopColor="#fff9ee"/><stop offset=".82" stopColor="#ffdbc7"/><stop offset="1" stopColor="#d9858b"/>
        </radialGradient>
        <linearGradient id={id + '-silk'} x2="0" y2="1">
          <stop stopColor="#fff9f4"/><stop offset=".63" stopColor="#ffb68c"/><stop offset="1" stopColor="#ed835c"/>
        </linearGradient>
        <linearGradient id={id + '-gold'} x2=".48" y2="1">
          <stop stopColor="#ffcf38"/><stop offset=".32" stopColor="#ff8a0f"/><stop offset=".85" stopColor="#f04b04"/><stop offset="1" stopColor="#c62809"/>
        </linearGradient>
      </defs>
      <g stroke="#572038" strokeLinejoin="round" strokeWidth="2.2" strokeLinecap="round">
        <g className="gx-koi-tail">
          <path fill={silk} d="M30 39C18 30 9 33 3 25Q1 42 16 46Q9 50 10 62Q22 60 31 44Z"/>
          <path fill="none" stroke="#ed8551" strokeWidth="1.8" d="M23 43Q13 41 8 34M24 46L15 55"/>
        </g>
        <path fill={silk} d="M41 24Q35 10 20 16Q26 4 52 8Q63 9 64 20M60 40Q62 51 54 54L49 43"/>
        <path fill={pearl} d="M24 39C30 17 51 7 68 11C87 15 93 33 81 40C67 49 48 35 29 46Q21 47 24 39Z"/>
        <path fill={gold} stroke="none" d={partner
          ? 'M27 36Q31 24 45 16Q51 16 49 23Q57 22 56 28Q51 34 41 32Q41 41 33 40L28 44L25 43ZM55 13Q66 9 75 15Q68 17 65 22Q55 23 55 13Z'
          : 'M27 37Q29 28 40 20Q47 20 44 28Q49 36 40 35Q35 43 27 37ZM48 16Q59 10 70 13Q67 19 61 20Q62 29 53 26Q45 24 48 16Z'}/>
        <path fill="none" stroke="#fff" strokeWidth="3" opacity=".8" d="M39 25Q49 15 61 15"/>
        <path fill="none" stroke="#e99784" strokeWidth="1.5" d="M61 27Q59 35 66 38"/>
        <g className="gx-koi-fin">
          <path fill={silk} strokeWidth="1.9" d="M57 31Q43 28 38 50Q57 47 57 31Z"/>
          <path fill="none" stroke="#e89464" strokeWidth="1.7" d="M52 35L44 44"/>
        </g>
        <circle cx="73" cy="25" r="6.8" fill="#221220" stroke="#b16d1c" strokeWidth="1.5"/>
        <circle cx="75" cy="22.5" r="2.6" fill="white" stroke="none"/>
        <path d="M68 29Q71 32 75 30" fill="none" stroke="#ffae4b" strokeWidth="1.4"/>
        <path fill="none" stroke="#913644" strokeWidth="1.8" d="M81 33Q83 35 86 33"/>
      </g>
    </svg>
  </span>;
}

export default function PiscesKoi() {
  return <><Koi/><Koi partner/></>;
}
