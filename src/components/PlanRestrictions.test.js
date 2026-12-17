import React from 'react';
import { act } from 'react-dom/test-utils';
import { createRoot } from 'react-dom/client';
import { PlanProvider } from '../lib/PlanContext';
import MoneyFlow from './MoneyFlow';
import CardArt from './CardArt';
import PlanOffer from './PlanOffer';
import { PlanComparison } from './PlanOffer';

let host, root;
beforeEach(() => { host=document.createElement('div');document.body.append(host);root=createRoot(host); });
afterEach(() => { act(() => root.unmount());host.remove(); });
const paid = tier => ({ tier,active:true,expiresAt:new Date(Date.now()+86400000).toISOString() });
test.each([null, paid('pro'), paid('pro_plus')])('custom Money Flow is gated by current entitlement: %p', entitlement => {
  const upgrade=jest.fn();
  act(() => root.render(<PlanProvider entitlement={entitlement} onUpgrade={upgrade}><MoneyFlow restrictCustom txs={[]} show /></PlanProvider>));
  const custom=[...host.querySelectorAll('button')].find(x=>x.textContent==='Custom');
  act(()=>custom.click());
  expect(!!host.querySelector('.flow-custom')).toBe(!!entitlement);
  expect(upgrade).toHaveBeenCalledTimes(entitlement ? 0 : 1);
});
test('portrait saved preferences stop rendering on expiry', () => {
  const render = value => <PlanProvider entitlement={value}><CardArt a={{id:'card',name:'Test',balance:0}} orientation="portrait" show /></PlanProvider>;
  act(()=>root.render(render(paid('pro'))));
  expect(host.querySelector('.orientation-portrait')).not.toBeNull();
  act(()=>root.render(render(null)));
  expect(host.querySelector('.orientation-portrait')).toBeNull();
  expect(host.querySelector('.orientation-landscape')).not.toBeNull();
});
test('signed-out users need sign-in and never see a guaranteed trial', () => {
  const signIn=jest.fn();
  act(()=>root.render(<PlanOffer onSignIn={signIn} onClose={()=>{}} onPlans={()=>{}} />));
  expect(host.textContent).not.toContain('1 month free');
  act(()=>[...host.querySelectorAll('button')].find(x=>x.textContent.includes('Sign in to continue')).click());
  expect(signIn).toHaveBeenCalledTimes(1);
});
test('Platinum includes zodiac mascots while advanced native widgets remain a future feature', () => {
  act(()=>root.render(<PlanComparison />));
  expect(host.querySelector('.plan-plus').textContent).toContain('Premium zodiac mascots');
  expect(host.querySelector('.plan-plus small').textContent).toBe('Advanced widgets arrive in a future release.');
  expect(host.querySelector('.plan-free').textContent).not.toContain('Premium zodiac mascots');
  expect(host.querySelector('.plan-pro').textContent).not.toContain('Premium zodiac mascots');
  expect(host.textContent).toContain('Gold badges');
  expect(host.textContent).toContain('Platinum badges');
});

test('switching cloud to local preserves verified premium card UI', () => {
  const subscription = paid('pro_plus');
  const show = cloudMode => <PlanProvider entitlement={subscription} cloudMode={cloudMode}>
    <CardArt a={{id:'card',name:'Offline tester',balance:0}} orientation="portrait" show />
  </PlanProvider>;
  act(()=>root.render(show(true)));
  expect(host.querySelector('.orientation-portrait')).toBeTruthy();
  act(()=>root.render(show(false)));
  expect(host.querySelector('.orientation-portrait')).toBeTruthy();
  expect(host.querySelector('.orientation-landscape')).toBeNull();
  expect(subscription.active).toBe(true);
  act(()=>root.render(show(true)));
  expect(host.querySelector('.orientation-portrait')).toBeTruthy();
});
test('cloud sync requests explain the connection requirement', () => {
  const open=jest.fn(), signin=jest.fn();
  act(()=>root.render(<PlanOffer cloudMode={false} feature="cloudWrite" entitlement={paid('pro')} onClose={()=>{}} onOpenCloudSettings={open} onSignIn={signin} />));
  expect(host.textContent).toContain('Sync and purchases need a connection');
  expect(host.textContent).toContain('Cancel in your store account');
  act(()=>[...host.querySelectorAll('button')].find(x=>x.textContent==='Cloud Sync settings').click());
  expect(open).toHaveBeenCalledTimes(1);
  expect(signin).not.toHaveBeenCalled();
  expect(host.textContent).not.toContain('Claim my free month');
});

test.each([
  ['automation', 'Unlock with Platinum', 'Platinum'],
  ['premiumMascots', 'Unlock with Platinum', 'Platinum'],
  ['insights', 'Unlock with Gold', 'Gold'],
])('feature %s displays its correct plan gate and selected tier', (feature, heading, tier) => {
  act(() => root.render(<PlanOffer feature={feature} onClose={() => {}} onSignIn={() => {}} onPlans={() => {}} />));
  expect(host.querySelector('.plan-panel-head h2').textContent).toBe(heading);
  expect(host.querySelector('.plan-tile[aria-checked="true"] strong').textContent).toBe(tier);
});
