import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useConfirmController } from '../../components/ConfirmDialog';
import { nativeAuthenticate, nativeAuthenticateDeviceOwner, nativeBiometricStatus } from '../../lib/native';
import { t as tr } from '../../lib/i18n';
import { unlockProfile } from './protection';
import LockScreen from '../../components/LockScreen';
import LockWelcome from '../../components/LockWelcome';
import { lockState } from '../../lib/appLock';
import '../companion.css';

export default function ProfileGate({owner, logout, onUnlockApp}) {
  const { confirm, element } = useConfirmController();
  const [phase, setPhase] = useState('ready');
  const [status, setStatus] = useState(null);
  const deviceOwner = status?.deviceOwnerAvailable === true;
  const biometric = status?.available || !deviceOwner;
  const activePrompt = useRef(null);
  const attempted = useRef(false);
  const [profileFirst, setProfileFirst] = useState(false);
  const appLock = onUnlockApp && lockState();
  const sharedPad = !profileFirst && deviceOwner && status?.available && appLock?.enabled &&
    appLock.biometric && appLock.ownerId === owner;
  const pending = phase === 'biometric' || phase === 'owner';

  useEffect(() => {
    let active = true;
    attempted.current = false;
    setProfileFirst(false);
    setPhase('ready');
    setStatus(null);
    nativeBiometricStatus().then(value => {
      if (active) setStatus(value);
    }).catch(() => {});
    return () => { active = false; activePrompt.current = null; };
  }, [owner]);

  const verify = useCallback(async (policy, automatic = false) => {
    if (document.hidden || activePrompt.current || element) return;
    attempted.current = true;
    const prompt = {};
    activePrompt.current = prompt;
    setPhase(policy);
    const authenticate = policy === 'owner' ? nativeAuthenticateDeviceOwner : nativeAuthenticate;
    const verified = await authenticate(tr('Verify your identity')).catch(() => false);
    if (activePrompt.current !== prompt) return;
    activePrompt.current = null;
    if (verified && !document.hidden) {
      setPhase('ready');
      unlockProfile(owner);
    } else setPhase(automatic ? 'ready' : 'retry');
  }, [owner, element]);

  // One system challenge per locked session. Cancelling returns control to
  // the person, even if the system prompt causes a visibility change.
  useEffect(() => {
    if (sharedPad || !deviceOwner || !status?.available || status.type !== 'faceId') return;
    const start = () => { if (!attempted.current) verify('owner', true); };
    start();
    document.addEventListener('visibilitychange', start);
    return () => document.removeEventListener('visibilitychange', start);
  }, [sharedPad, deviceOwner, status, verify]);

  // Both locks have opted into the same native biometric policy. The MOVO
  // PIN alone clears only App Lock. Recovery must first pass the profile gate.
  if (sharedPad) return <LockScreen biometricType={status?.type} onUnlock={onUnlockApp} onProfileFirst={() => setProfileFirst(true)}
    onBiometricUnlock={() => { unlockProfile(owner); onUnlockApp(); }} />;

  return <main className="profile-safety" aria-labelledby="profile-lock-title">
    <LockWelcome busy={pending} biometricType={status?.type}
      onBiometric={biometric ? () => verify('biometric') : undefined}
      onPasscode={deviceOwner ? () => verify('owner') : undefined}
      passcodeLabel={tr('Use device passcode')}
      message={phase === 'retry' ? tr('Still locked. Try again.') : deviceOwner
        ? tr('MOVO never sees your device passcode.') : tr('Unlock Movo with your face or fingerprint.')}>
      <button type="button" className="link-button" disabled={pending} onClick={()=>confirm({
        title:tr('Log out of MOVO?'),message:tr('Saved financial records stay on this device.'),
        confirmLabel:tr('Log out'),danger:true,action:logout,
      })}>{tr('Log out')}</button>
    </LockWelcome>
    {element}
  </main>;
}
