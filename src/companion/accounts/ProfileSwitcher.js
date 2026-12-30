import React, { useEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Sheet, Toggle } from '../../components/ui';
import { useConfirm } from '../../components/ConfirmDialog';
import { getStoreProducts, purchaseStoreProduct } from '../../lib/nativePurchases';
import { STORE_PRODUCT_BY_ID, STORE_PRODUCTS } from '../../lib/storeProducts';
import { t as tr } from '../../lib/i18n';
import { nativeBiometricStatus } from '../../lib/native';
import { canAnimate } from '../../lib/motion';
import { editionOf } from '../access';
import Companion from '../Companion';
import { biometric, enroll, forgetOthers, listProfiles, removeProfile, sendLoginCode, switchProfile } from './sessions';
import { clearSurfaces } from '../widgets/bridge';
import './profiles.css';

function failure(error) {
  switch (error?.message) {
    case 'offline_expired': return tr('Reconnect to verify these accounts.');
    case 'platinum_required': return tr('Platinum 2.0 is required to add or switch accounts.');
    case 'account_changed': case 'reauthenticate': return tr('Sign in again');
    case 'already_added': return tr('This account is already on this device.');
    case 'code_invalid': return tr('That code was not found. Check it and try again.');
    case 'authentication_required': return tr('Verify your identity');
    case 'pending_changes': return tr('Wait for your changes to finish saving.');
    default: return tr('Could not save. Please try again.');
  }
}

export default function ProfileSwitcher({c, close}) {
  const owner = c.session.user.id;
  const confirm = useConfirm();
  const [profiles,setProfiles] = useState(null);
  const [auth,setAuth] = useState(null);
  const authLabel = auth?.deviceOwnerAvailable
    ? tr('Unlock with biometrics or device passcode') : tr('Use biometrics for this account');
  const [busy,setBusy] = useState(false);
  const [mask,setMask] = useState(false);
  const [problem,setProblem] = useState('');
  const [form,setForm] = useState(null);
  const [email,setEmail] = useState('');
  const [code,setCode] = useState('');
  const [offers,setOffers] = useState([]);
  const [sent,setSent] = useState(false);
  const guard = useRef(null);
  const pending = useRef(false);
  const latest = useRef(c);
  latest.current = c;
  const sponsor = profiles?.sponsor === owner;
  const paid = editionOf(c.entitlement) === 'platinum';
  const mine = profiles?.slots.find(slot=>slot.id===owner);
  useEffect(() => {
    const controller = new AbortController();
    guard.current = controller;
    const live = () => !controller.signal.aborted;
    listProfiles(owner).then(value=>{ if (live()) setProfiles(value); }).catch(error=>{ if (live()) setProblem(failure(error)); });
    nativeBiometricStatus().then(value=>{ if (live()) setAuth(value); });
    if (!paid && STORE_PRODUCTS.some(p=>p.edition === 'platinum')) getStoreProducts().then(items=>{
      if (live()) setOffers(items.filter(p=>p.priceString && STORE_PRODUCT_BY_ID[p.productIdentifier]?.edition==='platinum'));
    }).catch(()=>{});
    return () => controller.abort();
  },[owner,paid]);

  const start = ref => { setForm(ref); setCode(''); setEmail(''); setSent(false); setProblem(''); };
  const run = async operation => {
    if (pending.current || !guard.current) return;
    const {signal} = guard.current;
    const alive = () => !signal.aborted && latest.current.workspaceReady && !document.hidden &&
      latest.current.session?.user?.id === owner && latest.current.profileCurrent();
    if (!alive()) return;
    pending.current=true; setBusy(true); setProblem('');
    try { await operation({owner,alive,signal,reason:tr('Verify your identity')}); }
    catch (error) { if (!signal.aborted) { setMask(false); setProblem(failure(error)); } }
    finally { pending.current=false; if (!signal.aborted) setBusy(false); }
  };
  const select = id => run(options => switchProfile({...options,id,
    beforeSwitch: async () => {
      flushSync(()=>setMask(true));
      if (canAnimate() && !c.prefs.mascotPaused && !document.documentElement.classList.contains('movo-low-power')) {
        await new Promise(resolve=>setTimeout(resolve,160));
      }
      latest.current.prepareProfileSwitch();
      await clearSurfaces();
      latest.current.prepareProfileSwitch();
    },
    reload:()=>{ window.history.replaceState(null,'',window.location.pathname); window.location.reload(); },
  }));
  const submit = e => {
    e.preventDefault();
    run(async options=>{
      if (!sent) { await sendLoginCode(email.trim()); if (options.alive()) setSent(true); return; }
      const value=await enroll({...options,email:email.trim(),code,reauth:form.id});
      if (options.alive()) { setProfiles(value); start(null); }
    });
  };
  const remove = slot => confirm({
    title:tr('Remove account'),message:tr('Remove this sign-in from this device? Your records will stay in your account.'),
    danger:true,confirmLabel:tr('Remove'),icon:'logout',
    action:()=>run(async options=>{
      const result = await removeProfile({...options,id:slot.id});
      setProfiles(result.profiles);
      if (result.localOnly) c.notify(tr('Logged out on this device. You were offline, so other devices were not signed out.'));
    }),
  });
  const logout = () => confirm({
    title:tr('Sign out of all accounts'),message:tr('Saved financial records stay on this device.'),
    danger:true,confirmLabel:tr('Sign out'),icon:'logout',
    action:()=>run(async options=>{
      latest.current.prepareProfileSwitch();
      await clearSurfaces();
      const revoked = await forgetOthers(options);
      if (!revoked) c.notify(tr('Logged out on this device. You were offline, so other devices were not signed out.'));
      await latest.current.endActiveProfile();
    }),
  });
  return <>
    <Sheet title={tr('MOVO accounts')} onClose={()=>{if(!busy) close();}} className="profile-switcher">
      <div aria-busy={busy} className="profile-vault">
        {!profiles && !problem && <p>{tr('Please wait…')}</p>}
        {profiles && !form && <>
          <div className="profile-vault-head">
            <strong>{paid ? 'Platinum 2.0' : tr('Saved on this device')}</strong><span>{profiles.slots.length} / 3</span>
          </div>
          <ul>
            {profiles.slots.map(slot=><li key={slot.id} aria-current={slot.id===owner?'true':undefined}>
              <span className="profile-initial" aria-hidden="true">{slot.label.slice(0,1).toUpperCase()}</span>
              <strong dir="auto">{slot.label}</strong>
              {slot.id===owner ? <span>{tr('Current')}</span> : <>
                {slot.signedIn && <button type="button" disabled={busy} onClick={()=>select(slot.id)}>{tr('Switch account')}</button>}
                <button type="button" disabled={busy} onClick={()=>start({id:slot.id})}>{tr('Sign in again')}</button>
                {sponsor && <button type="button" disabled={busy} onClick={()=>remove(slot)}>{tr('Remove')}</button>}
              </>}
            </li>)}
          </ul>
          {auth?.available && mine && <div className="profile-vault-head">
            <span>{authLabel}</span>
            <Toggle label={authLabel} checked={mine.biometric} disabled={busy}
              onChange={()=>run(async options=>setProfiles(await biometric(options)))} />
          </div>}
          {sponsor && paid && profiles.slots.length<3 && <button className="primary-button" disabled={busy} onClick={()=>start({})}>{tr('Add account')}</button>}
          {sponsor && !paid && <p>{tr('Platinum 2.0 is required to add or switch accounts.')}</p>}
          {sponsor && !paid && offers.map(item=><button className="primary-button" key={item.productIdentifier} disabled={busy}
            onClick={()=>run(async options=>{
              await purchaseStoreProduct(item,c.session);
              const entitlement=await c.refreshEntitlement();
              if (editionOf(entitlement)!=='platinum') throw new Error('unavailable');
              if (options.alive()) { c.celebrate('Platinum 2.0'); close(); }
            })}>Platinum 2.0 · {STORE_PRODUCT_BY_ID[item.productIdentifier].period==='annual'?tr('Annual'):tr('Monthly')} · {item.priceString}</button>)}
          <p>{tr('Each sign-in keeps its own records and subscription.')}</p>
          {profiles.slots.length>1 && <>
            <button className="secondary-button" disabled={busy} onClick={c.signOutNow}>{tr('Log out')}</button>
            <button className="link-button danger" disabled={busy} onClick={logout}>{tr('Sign out of all accounts')}</button>
          </>}
        </>}
        {form && <form className="sheet-form" onSubmit={submit}>
          <label>{tr('Email address')}<input type="email" required autoComplete="email" inputMode="email" dir="ltr"
            maxLength={254} value={email} readOnly={busy||sent} onChange={e=>setEmail(e.target.value)} /></label>
          {sent && <label>{tr('Enter the code from your email.')}<input type="text" required autoComplete="one-time-code"
            maxLength={10} minLength={6} pattern="[0-9]{6,10}" inputMode="numeric" dir="ltr" value={code} onChange={e=>setCode(e.target.value)} /></label>}
          <p>{tr('MOVO verifies each sign-in before saving it on this device.')}</p>
          <button className="primary-button" disabled={busy}>{sent?tr('Verify code'):tr('Email me a code')}</button>
          <button type="button" className="secondary-button" disabled={busy} onClick={()=>start(null)}>{tr('Cancel')}</button>
        </form>}
        {problem && <p role="alert">{problem}</p>}
      </div>
    </Sheet>
    {mask && createPortal(<div className="profile-transition" role="status" aria-live="polite">
      <Companion plan={c.plan} prefs={c.prefs} premium={c.can('premiumMascots')} size={180} action="goodbye" />
      <strong>{tr('Preparing your secure MOVO space…')}</strong>
    </div>,document.body)}
  </>;
}
