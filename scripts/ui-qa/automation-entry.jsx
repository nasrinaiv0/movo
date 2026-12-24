// Synthetic presentation only. No session, credentials or native writes.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import '../../src/App.css';
import '../../src/Elevation.css';
import '../../src/AdaptiveLayout.css';
import '../../src/Workspace.css';
import AutoLogSheet from '../../src/components/AutoLogSheet';
import { setLanguage } from '../../src/lib/i18n';

const options = new URLSearchParams(location.search);
if (options.has('android')) {
  Capacitor.isNativePlatform = () => true;
  Capacitor.getPlatform = () => 'android';
}
setLanguage(options.has('rtl') ? 'ar' : 'en');
document.documentElement.dir = options.has('rtl') ? 'rtl' : 'ltr';
const theme = options.has('dark') ? 'dark' : 'light';
const layout = innerWidth >= 1100 ? 'desktop' : innerWidth >= 768 ? 'tablet' : 'phone';
const noop = () => {};
createRoot(document.getElementById('root')).render(
  <div className={`movo-app glass-on theme-${theme} accent-green layout-${layout}`}>
    <main className="screen" />
    <AutoLogSheet prefs={{ autoLog:true }} setPref={noop} status="needs-signin"
      accounts={[{ id:'gcash', name:'GCash', account_type:'e_wallet', currency:'PHP' }, { id:'bank', name:'Everyday', institution_name:'A regional bank with a long name', account_type:'bank', currency:'PHP' }]} cloudMode={false} notify={noop} onResetKey={noop} onClose={noop} />
  </div>
);
