// Actual Settings and recognition sheet; no account or network services.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import Settings from '../../src/screens/Settings';
import '../../src/App.css';
import '../../src/Elevation.css';
import '../../src/AdaptiveLayout.css';
import '../../src/screens/Settings.css';
const params = new URLSearchParams(location.search);
const theme = params.get('mode') === 'dark' ? 'dark' : 'light';
document.documentElement.dir = params.has('rtl') ? 'rtl' : 'ltr';
function Fixture() {
  const [query, setQuery] = useState('');
  const c = { prefs: {}, query, setQuery, setPref: () => {}, go: () => {}, session: null, cloudMode: false };
  const width = innerWidth;
  const layout = width >= 1100 ? 'desktop' : width >= 768 ? 'tablet' : 'phone';
  return <div className={'movo-app theme-' + theme + ' accent-green layout-' + layout} style={{ '--font-scale': params.has('large') ? 1.3 : 1, '--accent-ink': theme === 'dark' ? '#a5d8b5' : '#086b3a' }}><div className="app-shell"><main className="screen"><Settings c={c} /></main></div></div>;
}
createRoot(document.getElementById('root')).render(<Fixture />);
