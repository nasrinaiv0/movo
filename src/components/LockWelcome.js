import React, { memo, useId } from 'react';
import { t as tr } from '../lib/i18n';
import { MovoMark } from './MovoLogo';
import Icon from './Icon';
import aries from '../assets/plush-zodiac/aries.webp';
import taurus from '../assets/plush-zodiac/taurus-happy.webp';
import aquarius from '../assets/plush-zodiac/aquarius-happy.webp';
import leo from '../assets/plush-zodiac/leo-happy.webp';
import libra from '../assets/plush-zodiac/libra.webp';
import './LockWelcome.css';

// Fixed, offline composition. No account, balance, plan or personalized artwork
// should be identifiable before verification.
const LockGroup = memo(function LockGroup() {
  const ribbon = useId().replace(/:/g, '');
  return <div className="lock-mascot" aria-hidden="true">
    <svg className="lock-ribbon" viewBox="0 0 400 300" fill="none" focusable="false">
      <defs>
        <linearGradient id={ribbon} x1="0" y1="0" x2=".9" y2="1">
          <stop stopColor="#ff9ca7"/><stop offset=".28" stopColor="#fb647d"/>
          <stop offset=".55" stopColor="#8f0030"/><stop offset=".82" stopColor="#ff7790"/>
          <stop offset="1" stopColor="#a2033a"/>
        </linearGradient>
      </defs>
      <g strokeLinejoin="round">
        <path id={ribbon + 'tree'} d="M202 15 104 99h44L49 188h54L-1 277h402L297 188h54L252 99h44Z"
          stroke={'url(#' + ribbon + ')'} strokeWidth="8"/>
        <use href={'#' + ribbon + 'tree'} y="-3" stroke="#ffd3ca" opacity=".58" strokeWidth="1.5"/>
      </g>
      <g fill="#ffdf98">
        <path d="M200 0l4.4 10.5 11.4 1-8.7 7.5 2.7 11-9.8-6-9.8 6 2.7-11-8.7-7.5 11.4-1Z"/>
        <path d="M71 86q1 13 11 14-10 1-11 14-1-13-11-14 10-1 11-14M336 65q1 10 9 11-8 1-9 11-1-10-9-11 8-1 9-11M371 183q1 12 10 13-9 1-10 13-1-12-10-13 9-1 10-13"/>
        <circle cx="96" cy="50" r="2"/><circle cx="306" cy="123" r="3"/>
        <circle cx="45" cy="138" r="2.5"/><circle cx="33" cy="216" r="3"/>
      </g>
    </svg>
    <img className="lock-taurus" src={taurus} alt="" />
    <img className="lock-leo" src={leo} alt="" />
    <img className="lock-libra" src={libra} alt="" />
    <img className="lock-aquarius" src={aquarius} alt="" />
    <span className="lock-aries">
      <img src={aries} alt="" />
      <svg className="lock-glasses" viewBox="0 0 320 320" fill="none" stroke="#323b36"
        strokeWidth="5" strokeLinecap="round" focusable="false">
        <g transform="rotate(-7 191 127)">
          <circle cx="161" cy="127" r="26" /><ellipse cx="228" cy="127" rx="21" ry="24"/>
          <path d="M187 126q10-8 20 0m-72-3-22-9m136 8 8-6"/>
          <path d="M144 124q2-10 11-13m60 11q2-8 10-10" stroke="#fff" strokeWidth="3"/>
        </g>
      </svg>
    </span>
  </div>;
});

// Each caller supplies only the methods available under its own lock policy.
export default function LockWelcome({ busy, biometricType, onBiometric, passcodeLabel, onPasscode, message, children }) {
  const biometricLabel = biometricType === 'faceId' ? tr('Unlock with Face ID')
    : biometricType === 'touchId' ? tr('Unlock with Touch ID') : undefined;
  const biometricName = biometricType === 'faceId' ? tr('Face ID')
    : biometricType === 'touchId' ? tr('Touch ID') : tr('Biometrics');
  return <section className="lock-welcome" aria-busy={busy}>
    <div className="lock-brand" aria-hidden="true"><MovoMark size={76} tone="white" />MOVO</div>
    <h1 id="profile-lock-title"><Icon name="lock" size={22} />{tr('Movo is locked')}</h1>
    <LockGroup />
    <div className="lock-choices">
      {onBiometric && <button type="button" className="lock-choice" aria-label={biometricLabel} disabled={busy} onClick={onBiometric}>
        {biometricType === 'faceId' ? <Icon name="face" size={42} strokeWidth={1.65} /> :
          <svg viewBox="0 0 36 36" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" aria-hidden="true" focusable="false">
            <path d="M4 17a14 14 0 0 1 28 0m-1 6q-3-1-3-6a10 10 0 0 0-20 0q0 6-3 9" />
            <path d="M9 30q4-5 4-13a5 5 0 0 1 10 0q0 8 6 11M18 17q0 10 7 15m-11 1 2-5m3 3 3 3" />
          </svg>}
        <span>{biometricName}</span>
      </button>}
      {onPasscode && <button type="button" className="lock-choice lock-passcode" aria-label={passcodeLabel} disabled={busy} onClick={onPasscode}>
        <svg viewBox="0 0 36 36" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="2"
          aria-hidden="true" focusable="false">
          {Array.from({length: 9}, (_, i) => <circle key={i} cx={8 + (i % 3) * 10} cy={8 + Math.floor(i / 3) * 10} r="3" />)}
        </svg>
        <span>{tr('Passcode')}</span>
      </button>}
    </div>
    <p role="status">{busy ? tr('Please wait…') : message}</p>
    {children}
  </section>;
}
