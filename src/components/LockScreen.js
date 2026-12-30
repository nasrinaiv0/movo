import React, { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import LockWelcome from './LockWelcome';
import { MovoMark } from './MovoLogo';
import { verifyPasscode, unlockWithBiometric, lockState } from '../lib/appLock';
import { nativeBiometricStatus } from '../lib/native';
import { t as tr } from '../lib/i18n';
import PasscodeRecovery from './PasscodeRecovery';
import { lockPageScroll } from '../lib/scrollLock';

/** Covers the app until the passcode (or Face ID / Touch ID) is confirmed. */
export default function LockScreen({ onUnlock, onForgot, account, biometricType, onBiometricUnlock, onProfileFirst }) {
  // Full-screen overlay: the page underneath stays still while it is open.
  useEffect(() => lockPageScroll(), []);
  const [pin, setPin] = useState('');
  const [entering, setEntering] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [fails, setFails] = useState(0);
  const [waitUntil, setWaitUntil] = useState(0);
  const { biometric, length } = lockState();

  // A profile already knows the biometric type. Standalone App Lock needs
  // only a display label, never a second authentication request.
  const [deviceType, setDeviceType] = useState('');
  useEffect(() => {
    if (!biometric || biometricType !== undefined) return;
    let active = true;
    nativeBiometricStatus().then(status => {
      if (active && status?.available) setDeviceType(status.type);
    }).catch(() => {});
    return () => { active = false; };
  }, [biometric, biometricType]);

  const pending = useRef(null);
  const autoTried = useRef(false);
  useEffect(() => () => { pending.current = null; }, []);

  const tryBio = useCallback(async (automatic = false) => {
    if (pending.current || recovering || document.hidden || !biometric) return;
    autoTried.current = true;
    const prompt = {};
    pending.current = prompt;
    setBusy(true);
    setPin('');
    const ok = await unlockWithBiometric().catch(() => false);
    if (pending.current !== prompt) return;
    pending.current = null;
    setBusy(false);
    if (ok && !document.hidden) (onBiometricUnlock || onUnlock)();
    else if (!automatic) setError(tr('Still locked. Try again.'));
  }, [biometric, recovering, onBiometricUnlock, onUnlock]);

  useEffect(() => {
    if (!biometric) return;
    let live = true;
    const start = () => { if (live && !autoTried.current) tryBio(true); };
    // Start after mount so a discarded Strict Mode render cannot present UI.
    Promise.resolve().then(start);
    document.addEventListener('visibilitychange', start);
    return () => { live = false; document.removeEventListener('visibilitychange', start); };
  }, [biometric, tryBio]);

  const press = async (d) => {
    if (pending.current || document.hidden) return;
    autoTried.current = true;
    if (Date.now() < waitUntil) { setError(tr('Too many attempts. Try again in 30 seconds.')); return; }
    const next = (pin + d).slice(0, length); setPin(next); setError('');
    if (next.length === length) {
      const attempt = {};
      pending.current = attempt;
      setBusy(true);
      const ok = await verifyPasscode(next).catch(() => false);
      if (pending.current !== attempt) return;
      pending.current = null;
      setBusy(false);
      if (document.hidden) { setPin(''); return; }
      if (ok) onUnlock();
      else {
        const n = fails + 1; setFails(n); setPin('');
        if (n % 5 === 0) { setWaitUntil(Date.now() + 30000); setError(tr('Too many attempts. Try again in 30 seconds.')); } else setError(tr('Wrong passcode. Try again.'));
      }
    }
  };

  const recover = () => onProfileFirst ? onProfileFirst() : setRecovering(true);
  if (recovering) return <div className="lock-screen" role="dialog" aria-modal="true" aria-label={tr('Recover MOVO passcode')}>
    <MovoMark size={56}/>
    <PasscodeRecovery account={account} onCancel={() => setRecovering(false)}
      onResetDevice={onForgot} onRecovered={onUnlock}/>
  </div>;

  if (biometric && !entering) return <div className="lock-screen lock-entry" role="dialog" aria-modal="true" aria-labelledby="profile-lock-title">
    <LockWelcome busy={busy} biometricType={biometricType ?? deviceType} onBiometric={() => tryBio()}
      passcodeLabel={tr('Enter MOVO passcode')} onPasscode={() => { setEntering(true); setError(''); }}
      message={error}>
      <button type="button" className="link-button" disabled={busy} onClick={recover}>{tr('Forgot passcode?')}</button>
    </LockWelcome>
  </div>;

  return <div className="lock-screen lock-entry" role="dialog" aria-modal="true" aria-label={tr('Movo is locked')}>
    <div className="lock-keyboard" aria-busy={busy}>
      <MovoMark size={56} tone="white" />
      <h2>{tr('Enter MOVO passcode')}</h2>
      <div className="lock-dots" aria-hidden="true">{Array.from({ length }, (_, i) => <i key={i} className={i < pin.length ? 'on' : ''} />)}</div>
      <p className="lock-error" role="alert">{error}</p>
      <div className="lock-pad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => <button type="button" disabled={busy} key={d} onClick={() => press(d)}>{d}</button>)}
        {biometric ? <button type="button" disabled={busy} className="lock-alt" onClick={() => tryBio()} aria-label={tr('Unlock with Face ID or Touch ID')}><Icon name="face" size={34} strokeWidth={1.8} /></button> : <span />}
        <button type="button" disabled={busy} onClick={() => press('0')}>0</button>
        <button type="button" disabled={busy} className="lock-alt" onClick={() => setPin(pin.slice(0, -1))} aria-label={tr('Delete')}><Icon name="backspace" size={34} strokeWidth={1.8} /></button>
      </div>
      <div className="lock-keyboard-links">
        {biometric && <button type="button" disabled={busy} className="link-button lock-back"
          onClick={() => { setPin(''); setError(''); setEntering(false); }}>{tr('Back')}</button>}
        <button type="button" disabled={busy} className="link-button" onClick={recover}>{tr('Forgot passcode?')}</button>
      </div>
    </div>
  </div>;
}
