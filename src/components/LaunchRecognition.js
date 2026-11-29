import React from 'react';
import { Sheet } from './ui';
import { MovoMark } from './MovoLogo';
import { t as tr } from '../lib/i18n';
import aries from '../assets/plush-zodiac/aries-happy.webp';
import taurus from '../assets/plush-zodiac/taurus-happy.webp';
import leo from '../assets/plush-zodiac/leo-happy.webp';
import pisces from '../assets/plush-zodiac/pisces-happy.webp';
import './LaunchRecognition.css';

// Owner-provided acknowledgements. Names are displayed verbatim and in supplied order.
export const LAUNCH_CONTRIBUTORS = Object.freeze([
  "El John Aranas Tindogan",
  "John Sheldon Medalla",
  "Greg Calibo Lidasan",
  "Rasty Pacultad",
  "Herbert Baylon",
  "Zoren Gales",
  "Edel Vise Cordero",
  "Queenie Rose Vaporoso",
  "Ashley Andre Candido",
  "Kashmier Abubakar",
  "Malaija Abubakar"
]);

export default function LaunchRecognition({ onClose }) {
  return <Sheet title={tr('Launch Contributors')} className="launch-recognition-sheet" onClose={onClose}>
    <div className="launch-recognition">
      <header className="launch-celebration">
        <div className="launch-celebration-art" aria-hidden="true">
          <img className="launch-mascot launch-mascot-outer" src={taurus} alt="" width="320" height="320" decoding="async" draggable={false} />
          <img className="launch-mascot" src={aries} alt="" width="320" height="320" decoding="async" draggable={false} />
          <span className="launch-celebration-mark"><MovoMark size={44} /><span className="launch-spark launch-spark-one">✦</span><span className="launch-spark launch-spark-two">✧</span></span>
          <img className="launch-mascot" src={leo} alt="" width="320" height="320" decoding="async" draggable={false} />
          <img className="launch-mascot launch-mascot-outer" src={pisces} alt="" width="320" height="320" decoding="async" draggable={false} />
        </div>
        <p className="launch-celebration-kicker">{tr('MOVO Launch Recognition')}</p>
        <h3>{tr('Thank you for being part of MOVO’s beginning.')}</h3>
        <p>{tr('Celebrating the people who helped bring MOVO to life.')}</p>
      </header>
      <div className="launch-roster-heading"><h3>{tr('Launch Contributors')}</h3><span className="launch-roster-count">{LAUNCH_CONTRIBUTORS.length.toLocaleString()}</span></div>
      <ul className="launch-roster" aria-label={tr('Launch Contributors')}>
        {LAUNCH_CONTRIBUTORS.map(name => <li key={name}>
          <span className="launch-initials" aria-hidden="true">{name.split(' ').filter(Boolean).map(part => part[0]).filter((_, i, all) => i === 0 || i === all.length - 1).join('')}</span>
          <span className="launch-name" dir="auto">{name}</span>
          <span className="launch-roster-star" aria-hidden="true">✧</span>
        </li>)}
      </ul>
      <footer className="launch-recognition-footer"><MovoMark size={20} tone="mono" /><span>{tr('With appreciation, MOVO.')}</span></footer>
    </div>
  </Sheet>;
}
