import React from 'react';
import { canAnimate } from '../lib/motion';

const FILLED = {
  home: <path d="M3.6 11.4 10.9 4.5a1.5 1.5 0 0 1 2.2 0l7.3 6.9a1.5 1.5 0 0 1 .5 1.1V19a2.2 2.2 0 0 1-2.2 2.2h-3.2a.9.9 0 0 1-.9-.9v-3.6a2.2 2.2 0 0 0-2.2-2.2h-.0a2.2 2.2 0 0 0-2.2 2.2v3.6a.9.9 0 0 1-.9.9H5.3A2.2 2.2 0 0 1 3.1 19v-6.5a1.5 1.5 0 0 1 .5-1.1Z" />,
  wallet: <path fillRule="evenodd" d="M6.2 5.3 16 3.2a2 2 0 0 1 2.4 2v1.2h.4A3.2 3.2 0 0 1 22 9.6v7.2a3.2 3.2 0 0 1-3.2 3.2H5.2A3.2 3.2 0 0 1 2 16.8V8.9a3.1 3.1 0 0 1 2.4-3.1Zm10.3 8.2a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2Z" />,
  list: <path fillRule="evenodd" d="M8.2 2.6h7.6a4.1 4.1 0 0 1 4.1 4.1v10.6a4.1 4.1 0 0 1-4.1 4.1H8.2a4.1 4.1 0 0 1-4.1-4.1V6.7a4.1 4.1 0 0 1 4.1-4.1Zm.5 5.1a1 1 0 0 0 0 2h6.6a1 1 0 0 0 0-2Zm0 4.1a1 1 0 0 0 0 2h6.6a1 1 0 0 0 0-2Zm0 4.1a1 1 0 0 0 0 2h3.6a1 1 0 0 0 0-2Z" />,
  user: <><circle cx="12" cy="7.6" r="4.4" /><path d="M4 19.6C4 16.5 7.6 14.6 12 14.6s8 1.9 8 5a1.4 1.4 0 0 1-1.4 1.4H5.4A1.4 1.4 0 0 1 4 19.6Z" /></>,
  bell: <path d="M12 2.6a6.4 6.4 0 0 0-6.4 6.4c0 4.7-1.7 6.3-2.5 7a.9.9 0 0 0 .6 1.5h16.6a.9.9 0 0 0 .6-1.5c-.8-.7-2.5-2.3-2.5-7A6.4 6.4 0 0 0 12 2.6Zm-2.2 16.2a2.3 2.3 0 0 0 4.4 0Z" />,
  // Owner, 2026-12-14: solid Quick add glyphs. A 1.4px gap separates the front shape from the one behind it.
  chat: <><path d="M10.11 16.6A6.6 6.6 0 0 1 7.21 15.98L3.4 17.6l.88-4.3A6.6 6.6 0 1 1 16.6 9.9a6.3 6.3 0 0 0-6.49 6.7Z" /><path d="M18.85 20.44A4.9 4.9 0 1 1 21 17.88l.6 3.52Z" /></>,
  receiptAdd: <><path fillRule="evenodd" d="M6.6 2.6h7.8a2 2 0 0 1 2 2v7.33a5.8 5.8 0 0 0-3.76 8.67l-2.04-1.4-2 1.4-2-1.4-2 1.4V4.6a2 2 0 0 1 2-2Zm1.8 4.2a.8.8 0 0 0 0 1.6h4.2a.8.8 0 0 0 0-1.6Zm0 3.6a.8.8 0 0 0 0 1.6h3.4a.8.8 0 0 0 0-1.6Zm0 3.6a.8.8 0 0 0 0 1.6h1.6a.8.8 0 0 0 0-1.6Z" /><path fillRule="evenodd" d="M13.2 17.6a4.4 4.4 0 1 0 8.8 0 4.4 4.4 0 1 0-8.8 0Zm3.6-2.2a.8.8 0 0 1 1.6 0v1.4h1.4a.8.8 0 0 1 0 1.6h-1.4v1.4a.8.8 0 0 1-1.6 0v-1.4h-1.4a.8.8 0 0 1 0-1.6h1.4Z" /></>,

};
// Vector traced from the user-provided Limits gauge, with transparent background.
// currentColor follows MOVO's theme and accent settings, including selected buttons.
const LIMITS_GAUGE_PATH = 'M19.55 15.01 L18.20 15.23 L17.98 16.32 L17.49 17.51 L17.49 17.95 L17.60 18.16 L17.87 18.38 L18.36 18.38 L18.68 18.16 L19.34 16.42 Z M8.63 14.63 L8.96 15.50 L9.28 15.88 L10.10 16.37 L10.91 16.48 L11.51 16.37 L11.95 16.15 L12.54 15.61 L12.71 15.34 L21.84 13.87 L21.95 13.65 L21.78 13.54 L12.60 13.05 L12.00 12.46 L11.57 12.24 L11.13 12.13 L10.42 12.13 L9.77 12.35 L9.07 12.95 L8.68 13.71 Z M10.53 13.11 L11.02 13.11 L11.51 13.33 L11.84 13.71 L12.00 14.25 L11.95 14.63 L11.78 14.96 L11.29 15.39 L10.86 15.50 L10.32 15.39 L9.99 15.17 L9.61 14.52 L9.61 14.03 L9.77 13.65 L10.15 13.27 Z M18.52 10.07 L17.60 8.71 L16.29 7.40 L15.26 6.70 L14.28 6.21 L13.03 5.77 L11.29 5.50 L9.66 5.55 L8.20 5.88 L6.62 6.53 L5.04 7.62 L3.85 8.87 L3.03 10.12 L2.38 11.70 L2.05 13.16 L2.00 14.85 L2.27 16.53 L2.87 18.11 L3.20 18.38 L3.68 18.38 L4.01 18.11 L4.12 17.84 L4.07 17.46 L3.63 16.42 L3.36 15.07 L3.41 13.11 L3.58 12.35 L4.01 11.15 L4.66 10.01 L5.10 9.47 L5.97 8.60 L7.33 7.67 L8.47 7.18 L9.99 6.86 L11.95 6.91 L12.92 7.13 L13.68 7.40 L15.21 8.27 L15.80 8.76 L16.62 9.63 L17.54 11.10 L18.09 12.62 L19.45 12.67 L19.12 11.42 Z';
const P = {
  drop: <path d="M12 3.2c3.6 4.2 6 7.2 6 10.3a6 6 0 0 1-12 0c0-3.1 2.4-6.1 6-10.3Z M9 14.2a3 3 0 0 0 2.4 2.7" />,
  home: <path d="M3.6 11.4 10.9 4.5a1.5 1.5 0 0 1 2.2 0l7.3 6.9a1.5 1.5 0 0 1 .5 1.1V19a2.2 2.2 0 0 1-2.2 2.2h-3.2a.9.9 0 0 1-.9-.9v-3.6a2.2 2.2 0 0 0-2.2-2.2 2.2 2.2 0 0 0-2.2 2.2v3.6a.9.9 0 0 1-.9.9H5.3A2.2 2.2 0 0 1 3.1 19v-6.5a1.5 1.5 0 0 1 .5-1.1Z" />,
  wallet: <><path d="M6.2 5.3 16 3.2a2 2 0 0 1 2.4 2v1.2" /><rect x="2.9" y="6.4" width="18.2" height="13.6" rx="3.4" /><circle cx="16.5" cy="13.2" r="1.1" /></>,
  list: <><rect x="4.4" y="2.9" width="15.2" height="18.2" rx="4.2" /><path d="M8.7 8.7h6.6M8.7 12.4h6.6M8.7 16.1h3.6" /></>,
  userPlus: <><circle cx="9" cy="7.7" r="3.7" /><path d="M2.8 19.5c0-2.8 2.8-4.7 6.2-4.7 1.5 0 2.9.4 4 1M18 8.5v7m-3.5-3.5h7" /></>,
  key: <><path d="M10.1 10.4a5.7 5.7 0 1 1 3.5 3.5L11 16.5H8v3H4.5v-3.5Z" /><circle cx="16.9" cy="7.1" r="1" fill="currentColor" stroke="none" /></>,
  user: <><circle cx="12" cy="7.8" r="4.2" /><path d="M4.2 19.8c0-2.8 3.5-4.8 7.8-4.8s7.8 2 7.8 4.8" /></>,
  gearSolid: <path fill="currentColor" stroke="none" fillRule="evenodd" d="M9.2 1.6C9.2.7 9.9 0 10.8 0h2.4c.9 0 1.6.7 1.6 1.6v1.5c1.2.4 2.2 1 3.1 1.8l1.4-.5c.8-.3 1.7 0 2.1.8l1.2 2.1c.5.8.2 1.7-.6 2.2l-1.3.8c.2 1.2.2 2.4 0 3.6l1.3.8c.8.5 1.1 1.4.6 2.2l-1.2 2.1c-.4.8-1.3 1.1-2.1.8l-1.4-.5c-.9.8-1.9 1.4-3.1 1.8v1.5c0 .9-.7 1.6-1.6 1.6h-2.4c-.9 0-1.6-.7-1.6-1.6v-1.5c-1.2-.4-2.2-1-3.1-1.8l-1.4.5c-.8.3-1.7 0-2.1-.8l-1.2-2.1c-.5-.8-.2-1.7.6-2.2l1.3-.8a10 10 0 0 1 0-3.6l-1.3-.8c-.8-.5-1.1-1.4-.6-2.2l1.2-2.1c.4-.8 1.3-1.1 2.1-.8l1.4.5c.9-.8 1.9-1.4 3.1-1.8V1.6ZM12 16.2a4.2 4.2 0 1 0 0-8.4 4.2 4.2 0 0 0 0 8.4Z" />,
  // Owner, 2026-11-12: a bigger lens and a shorter handle.
  search: <><circle cx="10.4" cy="10.4" r="7.4" /><path d="m15.9 15.9 3.4 3.4" /></>,
  bell: <><path d="M5.4 9.6a6.6 6.6 0 0 1 13.2 0c0 3.1 1 4.6 2 6.1.5.8.1 1.7-.9 1.8a70 70 0 0 1-15.4 0c-1-.1-1.4-1-.9-1.8 1-1.5 2-3 2-6.1Z" /><path d="M9.8 20.4a2.4 2.4 0 0 0 4.4 0" /></>,
  chevron: <path d="m9.5 5.5 6.5 6.5-6.5 6.5" />,
  // Disclosure arrows; callers asked for these names before they existed and got the spark fallback.
  'chevron-down': <path d="m5.5 9.5 6.5 6.5 6.5-6.5" />,
  'chevron-up': <path d="m5.5 14.5 6.5-6.5 6.5 6.5" />,
  back: <path d="M14.5 5.5 8 12l6.5 6.5" />,
  down: <path d="m5.5 9.5 6.5 6.5 6.5-6.5" />,
  eye: <><path d="M2.6 12c1.9-3.7 5.3-6 9.4-6s7.5 2.3 9.4 6c-1.9 3.7-5.3 6-9.4 6s-7.5-2.3-9.4-6Z" /><circle cx="12" cy="12" r="3" /></>,
  arrowUp: <path d="M12 19.5v-15M6 10.5l6-6 6 6" />,
  arrowDown: <path d="M12 4.5v15M6 13.5l6 6 6-6" />,
  arrow: <path d="M4.5 12h15M13.5 6l6 6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="m17.5 6.5-11 11M6.5 6.5l11 11" />,
  check: <path d="m5 12.8 4.4 4.4L19 7.4" />,
  copy: <><rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.8" /><path d="M15.5 8.5V6.3a2.3 2.3 0 0 0-2.3-2.3H6.3A2.3 2.3 0 0 0 4 6.3v6.9a2.3 2.3 0 0 0 2.3 2.3h2.2" /></>,
  card: <><rect x="2.8" y="5" width="18.4" height="14" rx="4" /><path d="M2.8 10h18.4M7 15h3" /></>,
  bank: <><path d="m3.5 9.6 7.6-5.1a1.6 1.6 0 0 1 1.8 0l7.6 5.1" /><path d="M6.2 11.5v5.8M10.1 11.5v5.8M13.9 11.5v5.8M17.8 11.5v5.8M3.8 20h16.4" /></>,
  send: <path d="M20.6 3.4 3.8 9.9a.9.9 0 0 0 0 1.7l6.4 2.5 2.5 6.4a.9.9 0 0 0 1.7 0L20.9 4.5a.9.9 0 0 0-.3-1.1ZM10.2 14.1l5.6-5.6" />,
  transfer: <><path d="m16.5 4 3.5 3.5-3.5 3.5M20 7.5H8.5" /><path d="m7.5 20-3.5-3.5L7.5 13M4 16.5h11.5" /></>,
  more: <><circle cx="5" cy="12" r="2.15" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="2.15" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="2.15" fill="currentColor" stroke="none" /></>,
  spark: <path d="M12 3c.9 5.4 2.6 7.1 8 8-5.4.9-7.1 2.6-8 8-.9-5.4-2.6-7.1-8-8 5.4-.9 7.1-2.6 8-8Z" />,
  sun: <><circle cx="12" cy="12" r="4.2" /><path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M5.5 18.5l1.4-1.4M17.1 6.9l1.4-1.4" /></>,
  moon: <path d="M20.2 14.4A8.4 8.4 0 0 1 9.6 3.8a8.4 8.4 0 1 0 10.6 10.6Z" />,
  contrast: <><circle cx="12" cy="12" r="8.8" /><path d="M12 3.2v17.6a8.8 8.8 0 0 0 0-17.6Z" /></>,
  palette: <><path d="M12 3.2a8.8 8.8 0 1 0 0 17.6c1.3 0 1.9-.9 1.9-1.9 0-1.4-1.2-1.6-1.2-2.7 0-1 .8-1.7 1.8-1.7H17a3.9 3.9 0 0 0 3.9-3.9c0-4-3.9-7.4-8.9-7.4Z" /><circle cx="7.6" cy="11" r="1" /><circle cx="10" cy="7.4" r="1" /><circle cx="14.4" cy="7.4" r="1" /></>,
  cloud: <path d="M7.5 18.5a4.5 4.5 0 0 1-.9-8.9 5.8 5.8 0 0 1 11 1.4 3.8 3.8 0 0 1-.6 7.5Z" />,
  database: <><ellipse cx="12" cy="5.8" rx="7.2" ry="2.8" /><path d="M4.8 5.8v12.4c0 1.5 3.2 2.8 7.2 2.8s7.2-1.3 7.2-2.8V5.8M4.8 12c0 1.5 3.2 2.8 7.2 2.8s7.2-1.3 7.2-2.8" /></>,
  refresh: <><path d="M20 12a8 8 0 0 1-13.9 5.4M4 12a8 8 0 0 1 13.9-5.4" /><path d="M18.4 3.2v4.2h-4.2M5.6 20.8v-4.2h4.2" /></>,
  mail: <><rect x="2.8" y="5" width="18.4" height="14" rx="4" /><path d="m4.4 7.8 7.6 5.4 7.6-5.4" /></>,
  shield: <><path d="M12 3.2 5 5.8v5.6c0 4.4 2.8 7.7 7 9.4 4.2-1.7 7-5 7-9.4V5.8Z" /><path d="m9 12 2.2 2.2L15.5 10" /></>,
  lock: <><rect x="4.8" y="10.5" width="14.4" height="10" rx="3.4" /><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5" /></>,
  trash: <path d="M4.5 6.8h15M9.5 6.8V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v1.8M6.5 6.8l.8 11.6a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9l.8-11.6M10 11v5M14 11v5" />,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" /></>,
  layout: <><rect x="3.5" y="3.5" width="7.5" height="7.5" rx="2.6" /><rect x="13" y="3.5" width="7.5" height="7.5" rx="2.6" /><rect x="3.5" y="13" width="7.5" height="7.5" rx="2.6" /><rect x="13" y="13" width="7.5" height="7.5" rx="2.6" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="4" /><path d="M8 3v3.6M16 3v3.6M3.5 10h17" /></>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" /></>,
  coin: <><circle cx="12" cy="12" r="9" /><path d="M9.5 8.5h4a2 2 0 0 1 0 4h-4m0-4v8m0-4h4.5" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.6 9.6a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1.1 1-1.1 1.7M12 17h.01" /></>,
  face: <><path d="M4 8.5V7a3 3 0 0 1 3-3h1.5M15.5 4H17a3 3 0 0 1 3 3v1.5M20 15.5V17a3 3 0 0 1-3 3h-1.5M8.5 20H7a3 3 0 0 1-3-3v-1.5" /><path d="M9 10v1M15 10v1M12 10v3h-1M9.5 15.5c1.4 1 3.6 1 5 0" /></>,
  limits: <path d={LIMITS_GAUGE_PATH} fill="currentColor" fillRule="evenodd" stroke="none" />,
  // Solid filter mark (owner reference, 2026-11-11): three thick bars, each with a round knob set off by a small gap.
  filterBars: <path d="M4.1 4h15.8c1.1 0 1.65 1.3.9 2.1l-6.35 6.8a1.8 1.8 0 0 0-.48 1.23v4.03a1 1 0 0 1-.53.88l-2.55 1.36a.6.6 0 0 1-.89-.53v-5.74c0-.46-.17-.9-.48-1.23L3.2 6.1C2.45 5.3 3 4 4.1 4Z" strokeWidth="2" />,
  sliders: <><path d="M3.5 5.2h17M3.5 12h17M3.5 18.8h17" /><circle cx="9" cy="5.2" r="2.4" /><circle cx="16" cy="12" r="2.4" /><circle cx="7" cy="18.8" r="2.4" /></>,
  transactionFilter: <><circle cx="12" cy="12" r="12" fill="#1e1e1e" stroke="none" /><g fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 4h11M18 4h3M3 12h7M14 12h7M3 20h13M20 20h1M14 1v6M10 9v6M16 17v6" /></g></>,
  // Page-specific reference-matched header glyphs. currentColor inherits the accent/theme ink.
  walletHeaderEdit: <>
    <path d="M11.4 4.2H5.7a2.5 2.5 0 0 0-2.5 2.5v11.6a2.5 2.5 0 0 0 2.5 2.5h11.6a2.5 2.5 0 0 0 2.5-2.5v-6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    <path d="m10.1 13.8 7.3-7.3 3.1 3.1-7.3 7.3-4.2 1.2c-.6.2-1.1-.3-.9-.9zM18.3 5.6l1.4-1.4a1.9 1.9 0 0 1 2.7 2.7L21 8.3Z" fill="currentColor" stroke="none" />
  </>,
  quickActionShare: <>
    <path d="M5.2 4.1h5.5v2.7H6.5v11.6h11.4v-5.2h2.7v5.5a2.4 2.4 0 0 1-2.4 2.4H5.9a2.4 2.4 0 0 1-2.4-2.4V6a1.9 1.9 0 0 1 1.7-1.9Z" fill="currentColor" stroke="none" />
    <path d="M9.1 16.5C9.1 9.6 13 5.7 18.4 5.7V3.4a1 1 0 0 1 1.7-.7l3.7 3.7a1.5 1.5 0 0 1 0 2.1l-3.7 3.7a1 1 0 0 1-1.7-.7V9.4c-4.6 0-7.1 2.1-8 7.2-.2 1-1.3 1-1.3-.1Z" fill="currentColor" stroke="none" />
  </>,
  chart: <><rect x="4.4" y="11" width="3.6" height="8.6" rx="1.5" /><rect x="10.2" y="4.4" width="3.6" height="15.2" rx="1.5" /><rect x="16" y="8" width="3.6" height="11.6" rx="1.5" /></>,
  cart: <><path d="M3 4.2h2.2a1 1 0 0 1 1 .8l1.6 8.6a1.8 1.8 0 0 0 1.8 1.5h7.2a1.8 1.8 0 0 0 1.8-1.4l1.2-5.3H7" /><circle cx="9.6" cy="19" r="1.4" /><circle cx="17" cy="19" r="1.4" /></>,
  briefcase: <><rect x="3" y="7.5" width="18" height="12.5" rx="3.6" /><path d="M9 7.5V6.2A2.2 2.2 0 0 1 11.2 4h1.6A2.2 2.2 0 0 1 15 6.2v1.3M3 13h18" /></>,
  gift: <><rect x="3.5" y="9" width="17" height="11" rx="3" /><path d="M12 9v11M3 13.2h18M12 9c-1-3.4-5-3.9-5-1.4 0 1.4 2 1.4 5 1.4Zm0 0c1-3.4 5-3.9 5-1.4 0 1.4-2 1.4-5 1.4Z" /></>,
  doc: <><path d="M6.5 3h7.2L18 7.3V18a3 3 0 0 1-3 3H8.5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Z" /><path d="M13.5 3.2V7a.6.6 0 0 0 .6.6H18M9 12.5h6M9 16.2h6" /></>,
  message: <path d="M20.5 11.5a7.5 7.5 0 0 1-7.5 7.5H6.8c-.4 0-.8.2-1 .5L4 21.4a.5.5 0 0 1-.9-.3V11.5a7.5 7.5 0 0 1 7.5-7.5H13a7.5 7.5 0 0 1 7.5 7.5Z" />,
  tag: <><path d="M3.5 12.2V6a2.5 2.5 0 0 1 2.5-2.5h6.2a2 2 0 0 1 1.4.6l7.2 7.2a2 2 0 0 1 0 2.8l-5.6 5.6a2 2 0 0 1-2.8 0l-7.2-7.2a2 2 0 0 1-.6-1.4Z" /><circle cx="8.4" cy="8.4" r="1.3" /></>,
  camera: <><path d="M4.6 8h2.7l1.2-2h7l1.2 2h2.7A1.6 1.6 0 0 1 21 9.6v8A2.4 2.4 0 0 1 18.6 20H5.4A2.4 2.4 0 0 1 3 17.6v-8A1.6 1.6 0 0 1 4.6 8Z" /><circle cx="12" cy="13.2" r="3.4" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.2 2" /></>,
  pin: <><path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.6" /></>,
  star: <path d="m12 3.6 2.5 5.2 5.7.8-4.1 4 1 5.7L12 16.6l-5.1 2.7 1-5.7-4.1-4 5.7-.8z" />,
  alert: <><circle cx="12" cy="12" r="9" /><path d="M12 7.4v5.2M12 16.2h.01" /></>,
  checkCircle: <><circle cx="12" cy="12" r="9" /><path d="m8.2 12.3 2.6 2.6 5-5.4" /></>,
  image: <><rect x="3.4" y="4.4" width="17.2" height="15.2" rx="4" /><circle cx="8.9" cy="9.6" r="1.6" /><path d="m4 16.6 4.2-3.7a1.6 1.6 0 0 1 2.1 0l4.6 4.2M13.4 15.6l1.9-1.7a1.6 1.6 0 0 1 2.1 0l3 2.6" /></>,
  skip: <><path d="M5.6 6.3a1 1 0 0 1 1.6-.8l7.3 5.7a1 1 0 0 1 0 1.6l-7.3 5.7a1 1 0 0 1-1.6-.8Z" /><path d="M18.6 5.6v12.8" /></>,
  undo: <><path d="M8.6 4.8 4.4 9l4.2 4.2" /><path d="M4.8 9h9.4a5.2 5.2 0 0 1 0 10.4H9" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.8h.01" /></>,
  download: <path d="M12 3.8v11.4m-5-5 5 5 5-5M5 20h14" />,
  logout: <><path d="m10 16.5 4.5-4.5L10 7.5M14.5 12H3.5" /><path d="M12.5 3.5h5a2.5 2.5 0 0 1 2.5 2.5v12a2.5 2.5 0 0 1-2.5 2.5h-5" /></>,
  edit: <path d="M4 20h3.6L19 8.6a2.3 2.3 0 0 0-3.2-3.2L4.4 16.8zM14.5 7.2l3.3 3.3" />,
  phone: <><rect x="6.8" y="2.6" width="10.4" height="18.8" rx="3.2" /><path d="M11 18.4h2" /></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></>,
  speakerOff: <path d="M4 9.5h3l4.5-4v13L7 14.5H4z M16 10l5 5m0-5-5 5" />,
  speaker: <><path d="M4 9.5h3l4.5-4v13L7 14.5H4z" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /></>,
  stop: <rect x="7" y="7" width="10" height="10" rx="2.5" />,
  play: <path d="M8.5 6.2v11.6a1 1 0 0 0 1.5.86l9.2-5.8a1 1 0 0 0 0-1.72L10 5.34a1 1 0 0 0-1.5.86Z" />,
  pause: <path d="M8.5 6v12M15.5 6v12" />,
  enlarge: <path d="M4 9V5a1 1 0 0 1 1-1h4m6 0h4a1 1 0 0 1 1 1v4m0 6v4a1 1 0 0 1-1 1h-4m-6 0H5a1 1 0 0 1-1-1v-4" />,
  shrink: <path d="M9 3v5a1 1 0 0 1-1 1H3m18 0h-5a1 1 0 0 1-1-1V3m0 18v-5a1 1 0 0 1 1-1h5M3 15h5a1 1 0 0 1 1 1v5" />,
  replayStep: <path d="M4 10a8.3 8.3 0 1 1 .7 6.2M4 4.5V10h5.5" />,
  scan: <><path d="M4 8V6.5A2.5 2.5 0 0 1 6.5 4H8M16 4h1.5A2.5 2.5 0 0 1 20 6.5V8M20 16v1.5a2.5 2.5 0 0 1-2.5 2.5H16M8 20H6.5A2.5 2.5 0 0 1 4 17.5V16M7.5 12h9" /></>,
  grid: <><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></>,
  rows: <><rect x="4" y="4.5" width="16" height="6" rx="2" /><rect x="4" y="13.5" width="16" height="6" rx="2" /></>,
  receipt: <><path d="M6 3.5h12v17l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z" /><path d="M9 8h6M9 11.5h6M9 15h3.5" /></>,
  // Quick add (owner, 2026-12-14): two overlapping speech bubbles for NasrinAI chat, and a receipt with a small Plus.
  chat: <><path d="M14.9 8.2a6 6 0 1 0-9.6 6.4L4.4 17h3.4" /><path d="M20 18.6a4.6 4.6 0 1 0-3.4 1.4h3.6l-.9-1.6" /></>,
  receiptAdd: <><path d="M16 10.6V3.5H5v17l1.8-1.3 1.8 1.3 1.8-1.3 1.8 1.3 1.2-.9" /><path d="M8 8h5M8 11.5h5M8 15h2.5" /><circle cx="17.6" cy="17.6" r="4" /><path d="M17.6 15.9v3.4M15.9 17.6h3.4" /></>,
  target: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" /></>,
  calc: <><path d="M5 7h5M7.5 4.5v5M14 7h5M5.5 15.5l4 4M9.5 15.5l-4 4M14 15.5h5M14 19h5" /></>,
  backspace: <><path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7z" /><path d="m11.5 9.5 5 5M16.5 9.5l-5 5" /></>,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  sort: <path d="M7 4.5v15M3.5 16 7 19.5l3.5-3.5M17 19.5v-15M13.5 8 17 4.5 20.5 8" />,
  upload: <path d="M12 15.5V4M7 9l5-5 5 5M5 20h14" />,
  archive: <><rect x="3.5" y="4.5" width="17" height="4.5" rx="1.5" /><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" /></>,
  // Menu tools (owner, 2026-11-16): one distinct glyph per tool, same rounded 24px grid and round caps.
  renew: <><path d="M19.6 10.2a7.9 7.9 0 0 0-13.9-3.6" /><path d="M4.4 13.8a7.9 7.9 0 0 0 13.9 3.6" /><path d="M5.5 2.9v3.9h3.9" /><path d="M18.5 21.1v-3.9h-3.9" /><rect x="8.6" y="9.4" width="6.8" height="5.2" rx="1.3" /></>,
  goal: <><circle cx="11" cy="13" r="7.6" /><circle cx="11" cy="13" r="3.4" /><path d="M11 13 18.6 5.4" /><path d="M16.2 3.6v2.6h2.6M18.6 5.4h2.4M18.6 5.4V3" /></>,
  cashback: <><circle cx="14.6" cy="11" r="6.4" /><circle cx="14.6" cy="11" r="2.6" /><path d="M3.4 9.6a8.4 8.4 0 0 0 9.8 10.6" /><path d="M10.9 18.2l2.3 2-2 2.3" /></>,
  calendarClock: <><path d="M20.5 10.4V8.6A3.6 3.6 0 0 0 16.9 5H7.1a3.6 3.6 0 0 0-3.6 3.6v8.3a3.6 3.6 0 0 0 3.6 3.6h3.3" /><path d="M8 3v3.6M16 3v3.6M3.6 10h8.6" /><circle cx="17" cy="16.9" r="4.6" /><path d="M17 14.8v2.2l1.5 1" /></>,
  planning: <><path d="M10.6 4.3a8.4 8.4 0 1 0 9.1 9.1h-9.1Z" /><path d="M14 2.9a7.1 7.1 0 0 1 7.1 7.1H14Z" /></>,
  exchange: <><path d="M4 8.2h15.2" /><path d="m15.4 4.4 3.8 3.8-3.8 3.8" /><path d="M20 15.8H4.8" /><path d="m8.6 12-3.8 3.8 3.8 3.8" /></>,
  crypto: <><path d="M12 2.9 19.6 7.2v9.6L12 21.1l-7.6-4.3V7.2Z" /><path d="M4.6 7.4 12 11.6l7.4-4.2M12 11.6v9.3" /></>,
  stocks: <><path d="M3.6 16.4 9 11l3.4 3.4 7.8-7.8" /><path d="M15.4 6.6h4.8v4.8" /><path d="M3.6 20.4h16.8" /></>,
  food: <path d="M7 3v8M4.8 3v4.2a2.2 2.2 0 0 0 4.4 0V3M7 11.4V21M17 3c-2.2 1.3-3 4-3 7.5h3V21" />,
  grip: <><circle cx="9" cy="6" r="1.3" /><circle cx="15" cy="6" r="1.3" /><circle cx="9" cy="12" r="1.3" /><circle cx="15" cy="12" r="1.3" /><circle cx="9" cy="18" r="1.3" /><circle cx="15" cy="18" r="1.3" /></>,
  minus: <path d="M6 12h12" />,
  external: <path d="M14 4.5h5.5V10M19.5 4.5 11 13M18 14v3.5a2 2 0 0 1-2 2H6.5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2H10" />,
  shuffle: <><path d="M3.5 7.5h2.7c1.7 0 3 .8 3.9 2.2l3 4.6c.9 1.4 2.2 2.2 3.9 2.2h3.3" /><path d="M3.5 16.5h2.7c1.7 0 3-.8 3.9-2.2M13.1 9.7c.9-1.4 2.2-2.2 3.9-2.2h3.3" /><path d="m17.8 4.9 2.6 2.6-2.6 2.6M17.8 13.9l2.6 2.6-2.6 2.6" /></>,
  // Category icons (docs/TRANSACTION_CATEGORIES.md): fork & spoon, car, plane, bag, pill, scissors, ticket, book.
  utensils: <path d="M7 3v7M5 3v4a2 2 0 0 0 4 0V3M7 10v11M17 3c-1.7 0-3 2-3 4.3S15.3 11 17 11s3-1.4 3-3.7S18.7 3 17 3ZM17 11v10" />,
  car: <path d="M3.5 13.5 5.2 8.6a2 2 0 0 1 1.9-1.3h9.8a2 2 0 0 1 1.9 1.3l1.7 4.9V17a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1ZM3.5 13.5h17M7 18v1.5M17 18v1.5M7 15.6h.01M17 15.6h.01" />,
  plane: <path d="M21 15.5 13.5 11V5.5a1.5 1.5 0 0 0-3 0V11L3 15.5v2l7.5-2.3v3.6L8.5 20v1.5l3.5-1 3.5 1V20l-2-1.2v-3.6l7.5 2.3Z" />,
  bag: <path d="M5.8 8h12.4l-1 12.2H6.8ZM9 8V6.6a3 3 0 0 1 6 0V8" />,
  pill: <path d="M10.6 20.4a5 5 0 0 1-7-7l6-6a5 5 0 0 1 7 7ZM7.6 10.4l6 6" />,
  scissors: <path d="M8 6.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM8 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM7.4 8.1 20 18M7.4 15.9 20 6" />,
  ticket: <path d="M4 7.5h16v3a1.5 1.5 0 0 0 0 3v3H4v-3a1.5 1.5 0 0 0 0-3ZM14.5 7.5v1.5M14.5 11v2M14.5 15v1.5" />,
  book: <path d="M5 4.5h9.5A2.5 2.5 0 0 1 17 7v13H7.5A2.5 2.5 0 0 1 5 17.5ZM5 17.5A2.5 2.5 0 0 1 7.5 15H17" />,
  diamond: <path d="M7 4h10l4 5.3a1 1 0 0 1 0 1.3l-8.4 9.8a1 1 0 0 1-1.2 0L2.6 10.6a1 1 0 0 1 0-1.3Z M2.8 9.8h18.4M9 4l-.8 5.8L12 20M15 4l.8 5.8L12 20" />,
};

export default function Icon({ name, size = 20, strokeWidth = 1.7, filled = false, className = '' }) {
  // Keep legacy gear callers identical to the canonical solid Settings artwork.
  const glyph = name === 'gear' ? 'gearSolid' : name;
  const solid = filled && FILLED[glyph];
  return (
    <svg className={`movo-icon ${className}`.trim()} width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'}
      stroke={solid ? 'none' : 'currentColor'} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {solid || P[glyph] || P.spark}
    </svg>
  );
}

/** NasrinAI mark: a 3D sphere of dots. Static by default; pass `state` to animate it. */
const SPHERE = (() => {
  const n = 64; const golden = Math.PI * (3 - Math.sqrt(5)); const out = [];
  for (let i = 0; i < n; i += 1) {
    const y = 1 - (i / (n - 1)) * 2; const r = Math.sqrt(1 - y * y); const t = golden * i;
    out.push({ x: Math.cos(t) * r, y, z: Math.sin(t) * r });
  }
  return out;
})();
const TILT = -0.38;
/* Per-state motion targets: spin speed (rad/s), scan band, ripple and contraction. */
const STATES = {
  idle: { speed: 0.3, scan: 0, ripple: 0, pull: 0 },
  reading: { speed: 0.7, scan: 1, ripple: 0, pull: 0 },
  thinking: { speed: 1.5, scan: 0, ripple: 1, pull: 0 },
  almost: { speed: 2.3, scan: 0, ripple: 0.35, pull: 1 },
};

function project(p, angle, time, m) {
  const ca = Math.cos(angle); const sa = Math.sin(angle);
  const x1 = p.x * ca + p.z * sa; const z1 = -p.x * sa + p.z * ca;
  const ct = Math.cos(TILT); const st = Math.sin(TILT);
  const y2 = p.y * ct - z1 * st; const z2 = p.y * st + z1 * ct;
  const depth = (z2 + 1) / 2;
  const scanY = Math.sin(time * 2.4) * 0.85;
  const lit = m.scan * Math.max(0, 1 - Math.abs(y2 - scanY) / 0.24);
  const scale = (1 + m.ripple * 0.07 * Math.sin(time * 4.2 + p.y * 5)) * (1 - m.pull * (0.1 + 0.04 * Math.sin(time * 7)));
  return {
    cx: 12 + x1 * 9.4 * scale, cy: 12 + y2 * 9.4 * scale,
    r: (0.45 + depth * 1.05) * (1 + lit * 0.45),
    o: Math.min(1, 0.16 + depth * 0.84 + lit * 0.6 + m.pull * 0.15),
  };
}
const STILL = SPHERE.map(p => project(p, 0.6, 0, STATES.idle));

export function NasrinMark({ size = 26, className = '', state }) {
  const ref = React.useRef(null);
  const target = STATES[state];
  const live = React.useRef({ ...STATES.idle, angle: 0.6, time: 0 });
  React.useEffect(() => {
    const svg = ref.current;
    if (!target || !svg || !canAnimate()) return undefined;
    const dots = svg.children; const m = live.current; let raf; let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const k = 1 - Math.exp(-dt * 4);
      ['speed', 'scan', 'ripple', 'pull'].forEach(key => { m[key] += (target[key] - m[key]) * k; });
      m.angle += m.speed * dt; m.time += dt;
      for (let i = 0; i < SPHERE.length; i += 1) {
        const d = project(SPHERE[i], m.angle, m.time, m);
        dots[i].setAttribute('cx', d.cx.toFixed(2)); dots[i].setAttribute('cy', d.cy.toFixed(2));
        dots[i].setAttribute('r', d.r.toFixed(2)); dots[i].setAttribute('opacity', d.o.toFixed(2));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return (
    <svg ref={ref} className={`nasrin-mark ${className}`.trim()} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true" focusable="false">
      {STILL.map((d, i) => <circle key={i} cx={d.cx.toFixed(2)} cy={d.cy.toFixed(2)} r={d.r.toFixed(2)} opacity={d.o.toFixed(2)} />)}
    </svg>
  );
}
