import React, { useEffect, useRef, useState } from 'react';
import { useConfirmController } from '../../components/ConfirmDialog';
import { nativeAuthenticate, nativeAuthenticateDeviceOwner, nativeBiometricStatus } from '../../lib/native';
import { t as tr } from '../../lib/i18n';
import { unlockProfile } from './protection';
import { MovoMark } from '../../components/MovoLogo';
import Icon from '../../components/Icon';
import '../companion.css';

export default function ProfileGate({owner, logout}) {
  const { confirm, element } = useConfirmController();
  const [phase, setPhase] = useState('ready');
  const [status, setStatus] = useState(null);
  const deviceOwner = status?.deviceOwnerAvailable === true;
  const biometric = status?.available || !deviceOwner;
  const method = status?.type === 'faceId' ? 'Face ID' : status?.type === 'touchId' ? 'Touch ID' : '';
  const activePrompt = useRef(null);
  const pending = phase === 'biometric' || phase === 'owner';

  useEffect(() => {
    let active = true;
    setPhase('ready');
    setStatus(null);
    nativeBiometricStatus().then(value => {
      if (active) setStatus(value);
    }).catch(() => {});
    return () => { active = false; activePrompt.current = null; };
  }, [owner]);

  async function verify(policy) {
    if (document.hidden || activePrompt.current || element) return;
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
    } else setPhase('retry');
  }

  return <main className="profile-safety" aria-labelledby="profile-lock-title">
    <section className="profile-unlock" aria-busy={pending}>
      <div className="profile-lock-mark" aria-hidden="true">
        <MovoMark size={76} />
        <span><Icon name="lock" size={17} /></span>
      </div>
      <h1 id="profile-lock-title">{tr('Movo is locked')}</h1>
      <p role="status" aria-live="polite">
        {phase === 'retry' ? tr('Still locked. Try again.') : deviceOwner
          ? tr('MOVO never sees your device passcode.') : tr('Unlock Movo with your face or fingerprint.')}
      </p>
      {biometric && <button type="button" className="primary-button" disabled={pending} onClick={() => verify('biometric')}>
        <Icon name={method === 'Face ID' ? 'face' : 'lock'} size={21} />
        {phase === 'biometric' ? tr('Please wait…') : method ? tr('Unlock with {method}', { method }) : tr('Verify your identity')}
      </button>}
      {deviceOwner && <button type="button" className={biometric ? 'secondary-button device-passcode' : 'primary-button'}
        disabled={pending} onClick={() => verify('owner')}>
        <Icon name="lock" size={20} />
        {phase === 'owner' ? tr('Please wait…') : tr('Use device passcode')}
      </button>}
      <button type="button" className="link-button" disabled={pending} onClick={()=>confirm({
        title:tr('Log out of MOVO?'),message:tr('Saved financial records stay on this device.'),
        confirmLabel:tr('Log out'),danger:true,action:logout,
      })}>{tr('Log out')}</button>
    </section>
    {element}
  </main>;
}
