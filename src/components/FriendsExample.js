import React, { useEffect, useRef, useState } from 'react';
import AriesMascot from './AriesMascot';
import Icon from './Icon';
import { LOGO_TONES, MARK_PATHS } from './MovoLogo';
import { money } from '../lib/format';
import { rich, t as tr } from '../lib/i18n';
import { canAnimate } from '../lib/motion';
import { useDocumentVisible } from '../lib/useDocumentVisible';
import './FriendsExample.css';

function usePlayback() {
  const root = useRef(null);
  const [enabled, setEnabled] = useState(canAnimate);
  const [paused, setPaused] = useState(false);
  const visible = useDocumentVisible();

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const update = () => setEnabled(canAnimate());
    // UIKit can change Reduce Motion independently from the browser's media query.
    const native = new MutationObserver(update);
    native.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    if (media?.addEventListener) media.addEventListener('change', update);
    else media?.addListener?.(update);
    return () => {
      native.disconnect();
      if (media?.removeEventListener) media.removeEventListener('change', update);
      else media?.removeListener?.(update);
    };
  }, []);

  useEffect(() => {
    if (!enabled || !window.IntersectionObserver) return undefined;
    // On a short phone one half can scroll out of view while the other is still visible.
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) entry.target.toggleAttribute('data-offscreen', !entry.isIntersecting);
    });
    root.current.querySelectorAll('.friends-example-art, .friends-example-chat').forEach(part => observer.observe(part));
    return () => observer.disconnect();
  }, [enabled]);

  const motion = !enabled ? 'still' : paused || !visible ? 'paused' : 'running';
  return { root, enabled, paused, motion, toggle: () => setPaused(value => !value) };
}

function Phone() {
  const tone = LOGO_TONES.color;
  return <g transform="translate(237 77) rotate(10 30 51)">
    <rect x="2" y="2" width="61" height="105" rx="13" fill="#132c28" />
    <rect width="61" height="105" rx="13" fill="#46645a" />
    <rect x="3" y="3" width="55" height="99" rx="10" fill="#fafff9" />
    <rect x="22" y="6" width="17" height="3" rx="1.5" fill="#344941" />
    <g transform="translate(15 18) scale(.26)">
      <path d={MARK_PATHS.body} fill={tone.dark} />
      <path d={MARK_PATHS.flapLeft} fill={tone.light} />
      <path d={MARK_PATHS.flapRight} fill={tone.mid} />
      <path d={MARK_PATHS.clasp} fill={tone.mid} />
      <circle cx="94" cy="76" r="5" fill={tone.light} />
    </g>
    <text x="30" y="57" fill="#203f33" fontSize="10" fontWeight="850" textAnchor="middle">MOVO</text>
    <path d="M15 69h31M15 76h19M15 83h25" stroke="#c5e7d8" strokeWidth="4" strokeLinecap="round" />
    <g transform="translate(54 84)">
      <g className="example-check">
        <circle cy="2" r="17" fill="#086542" />
        <circle r="17" fill="#0ea968" />
        <path d="m-7 0 5 5 9-10" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </g>
  </g>;
}

function Coin() {
  return <g>
    <circle cx="2" cy="2" r="17" fill="#c17a23" />
    <circle r="17" fill="#ffdb72" />
    <circle r="13" fill="#e9a43b" />
    <path d="M-15-4Q-11-15 0-15" stroke="#fff4be" strokeWidth="2" strokeLinecap="round" />
    <path d="M-4 7V-7h6a5 5 0 0 1 0 10h-6M-7-4H8M-7-1H8" stroke="#fff2b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </g>;
}

function Receipt({ transform }) {
  return <g transform={transform} strokeLinecap="round">
    <path d="M0 0h46v62l-5-4-6 4-6-4-6 4-6-4-6 4-6-4-5 4z" fill="#decda8" />
    <path d="M0-2h37l9 9v53l-5-4-6 4-6-4-6 4-6-4-6 4-6-4-5 4z" fill="#fffdf4" />
    <path d="M37-2v7q0 2 2 2h7Z" fill="#e6dec6" />
    <path d="M9 8h15M9 46h28" stroke="#768a73" strokeWidth="3.6" />
    <path d="M9 19h14m9 0h5M9 26h11m12 0h5M9 33h16m7 0h5" stroke="#d5cdb5" strokeWidth="3" />
  </g>;
}

function Paperwork() {
  return <g className="example-paper">
    <g className="example-receipts">
      <Receipt transform="translate(32 104) rotate(-21)" />
      <Receipt transform="translate(73 78) rotate(8)" />
      <Receipt transform="translate(270 109) rotate(14)" />
    </g>
    <g transform="translate(47 139) rotate(5 52 24)">
      <path d="M6 6h97l11 38c1 4-1 6-4 6H0c-4 0-5-3-4-7Z" fill="#9c5830" />
      <path d="M7 2q20-6 47 2Q79-4 101 0l10 43q-33-4-57 3Q28 39-1 44Z" fill="#f4deb6" />
      <path d="M7 0q20-6 47 2Q79-6 101-2l9 41q-32-4-56 3Q28 35 0 40Z" fill="#fffdf2" />
      <path d="M54 3v38" stroke="#d5c298" strokeWidth="2" />
      <path d="M15 10h25M14 17h28M13 24h18M12 31h31m22-21h24m-24 7h24m-24 7h14" stroke="#c1b28e" strokeWidth="2.4" strokeLinecap="round" />
    </g>
    <g className="example-pencil">
      <g transform="translate(118 168) rotate(23) scale(.86)">
        <path d="M-5-60h10v49L0 0l-5-11Z" fill="#ffe0a2" />
        <path d="M-5-60h10v50l-5-2-5 2Z" fill="#f9bb44" />
        <path d="M1-60h4v50l-4-2Z" fill="#d7872d" />
        <path d="M-5-60a5 4 0 0 1 10 0v7H-5Z" fill="#dc7d6d" />
        <path d="M-5-53H5" stroke="#94a798" strokeWidth="5" />
        <path d="M-2-5h4L0 0Z" fill="#3e4032" />
      </g>
    </g>
    <g className="example-sigh">
      <path d="M248 77q-3-8 1-16c7 2 13 11 10 16q-6 6-11 0" fill="#7fc8e1" />
      <path d="M264 61q-1-6 3-10c5 3 7 9 4 12q-5 3-7-2" fill="#c4ebf4" />
      <path d="M228 112q8-4 11 2c5-6 14-2 14 3 9-1 10 11 2 12-2 7-11 5-12-1-7 3-10-7-6-9Z" fill="#fffdf5" />
    </g>
  </g>;
}

// The guest vignette shares the Home rig. One CSS clock drives both the poses and the props.
function ExpenseStory({ animated }) {
  return <div className="friends-example-art" role="img" aria-label={tr('Aries gets tired of paper receipts and cheers after logging dinner in MOVO.')}>
    {animated && <>
      <AriesMascot state="welcome" size="60%" animated={false} />
      <AriesMascot state="sad" size="60%" animated={false} />
    </>}
    <AriesMascot state="celebrate" size="60%" animated={false} />
    <svg className="friends-example-props" viewBox="0 0 360 202" fill="none" aria-hidden="true" focusable="false">
      {animated && <>
        <Paperwork />
        <g className="example-toss"><Coin /></g>
      </>}
      <g className="example-logged">
        <Receipt transform="translate(47 127) rotate(-14)" />
        <g transform="translate(108 174) rotate(14)"><Coin /></g>
        <Phone />
        <g className="example-sparks" fill="#f9c154">
          <path d="M77 51q1 12 11 13-10 1-11 13-1-12-11-13 10-1 11-13M288 49q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9" />
          <path d="M52 86q1 7 6 8-5 1-6 8-1-7-6-8 5-1 6-8M312 104q1 9 8 10-7 1-8 10-1-9-8-10 7-1 8-10" fill="#84c59c" />
        </g>
      </g>
    </svg>
  </div>;
}

// A fictional friend, so the example never needs a profile photo or a real name.
function FriendMessage({ children, mine }) {
  return <li className={'friends-example-message' + (mine ? ' mine' : '')}>
    {!mine && <svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true" focusable="false">
      <circle cx="18" cy="18" r="18" fill="#ffda98" />
      <path d="M6 22C6 4 13 5 19 5c10 0 11 10 11 17l-3 6H9Z" fill="#45342a" />
      <path d="M6 31q12-15 24 0a18 18 0 0 1-24 0Z" fill="#4b9374" />
      <path d="M15 22h6v4q-3 4-6 0Z" fill="#c48157" />
      <path d="M9 16q6-1 10-7 2 5 8 6c0 15-18 15-18 1Z" fill="#efa978" />
      <path d="M15 17v1m7-1v1" fill="none" stroke="#432721" strokeWidth="2" strokeLinecap="round" />
      <path d="M16 21q2.5 3 5 0" fill="none" stroke="#8a4336" strokeWidth="1.3" strokeLinecap="round" />
    </svg>}
    <span className="friends-example-bubble">
      <span className="sr-only">{mine ? tr('You') : tr('Friend')} </span>
      {children}
    </span>
  </li>;
}

function DinnerChat() {
  const total = 600;
  const amount = value => <bdi>{money(value, 'PHP')}</bdi>;
  return <figure className="friends-example-chat">
    <figcaption><Icon name="chat" size={16} filled />{tr('Sample data')}</figcaption>
    <ol>
      <FriendMessage>{rich('Dinner was {total}. Split it?', { total: amount(total) })}</FriendMessage>
      <FriendMessage mine>{rich('Deal! I’ll log {share} under {category}.', { share: amount(total / 2), category: tr('Food & Dining') })}</FriendMessage>
      <FriendMessage>{tr('Let’s check our budgets on Sunday.')}</FriendMessage>
    </ol>
  </figure>;
}

export default function FriendsExample({ onSignIn }) {
  const { root, motion, enabled, paused, toggle } = usePlayback();
  return <div className="friends-example" ref={root} data-motion={motion}>
    <ExpenseStory animated={enabled} />
    {enabled && <button className="friends-example-toggle" type="button" onClick={toggle}
      aria-label={paused ? tr('Play animation') : tr('Pause animation')}>
      <Icon name={paused ? 'play' : 'pause'} size={20} strokeWidth={2.6} />
    </button>}
    <h2>{tr('Track expenses together')}</h2>
    <p>{tr('Sign in to send or accept a friend invite.')}</p>
    <button type="button" className="primary-button" onClick={onSignIn}>{tr('Sign in')}</button>
    <DinnerChat />
  </div>;
}
