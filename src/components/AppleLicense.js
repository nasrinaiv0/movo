import React, { useState } from 'react';
import { Browser } from '@capacitor/browser';
import { nativePlatform } from '../lib/platform';
import { t as tr } from '../lib/i18n';

export const APPLE_STANDARD_EULA = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';

// The standard Apple license is separate from MOVO's service terms and consent.
export async function openAppleLicense() {
  return Browser.open({ url: APPLE_STANDARD_EULA });
}
export default function AppleLicense({ tabIndex }) {
  const [failed, setFailed] = useState(false);
  if (nativePlatform() !== 'ios') return null;
  return <>
    <button type="button" className="link-button" tabIndex={tabIndex} onClick={() => {
      setFailed(false);
      openAppleLicense().catch(() => setFailed(true));
    }}>{tr('Terms of Use (EULA)')}</button>
    {failed && <span role="status">{tr('Try again')}</span>}
  </>;
}
