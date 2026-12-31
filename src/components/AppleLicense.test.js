import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import LegalLinks from './LegalLinks';
import { SubscriptionPolicies } from './SubscriptionLinks';

jest.mock('@capacitor/browser', () => ({ Browser: { open: jest.fn().mockResolvedValue(undefined) } }));
global.IS_REACT_ACT_ENVIRONMENT = true;
const URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';

test.each([LegalLinks, SubscriptionPolicies])('iOS legal links open Apple’s license independently of MOVO service terms', async Component => {
  Browser.open.mockResolvedValue(undefined);
  jest.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
  jest.spyOn(Capacitor, 'getPlatform').mockReturnValue('ios');
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const action = jest.fn();
  try {
    await act(async () => root.render(<Component onOpenLegal={action} onOpenTerms={action} onOpenPrivacy={action} />));
    const license = [...host.querySelectorAll('button')].find(b => b.textContent === 'Terms of Use (EULA)');
    expect(license).toBeDefined();
    await act(async () => license.click());
    expect(Browser.open).toHaveBeenCalledWith({ url: URL });
    expect(action).not.toHaveBeenCalled();
    expect(host.textContent).toContain('Privacy Policy');
    expect(host.textContent).toContain('Terms of Service');
  } finally { act(() => root.unmount()); host.remove(); jest.restoreAllMocks(); }
});
