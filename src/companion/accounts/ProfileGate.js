import React, { useEffect, useRef, useState } from 'react';
import { useConfirmController } from '../../components/ConfirmDialog';
import { nativeAuthenticate, nativeBiometricStatus } from '../../lib/native';
import { t as tr } from '../../lib/i18n';
import { unlockProfile } from './protection';
import { MovoMark } from '../../components/MovoLogo';
import Icon from '../../components/Icon';
import '../companion.css';

export default function ProfileGate({owner, logout}) {
  const { confirm, element } = useConfirmController();
  const [phase, setPhase] = useState('ready');
  const [method, setMethod] = useState('');
  const activePrompt = useRef(null);
  const pending = phase === 'checking';

  useEffect(() => {
    let active = true;
    nativeBiometricStatus().then(status => {
      if (!active || !status?.available) return;
      if (status.type === 'faceId') setMethod('Face ID');
      if (status.type === 'touchId') setMethod('Touch ID');
    }).catch(() => {});
    return () => { active = false; activePrompt.current = null; };
  }, [owner]);

  async function verify() {
    if (activePrompt.current || element) return;
    const prompt = {};
    activePrompt.current = prompt;
    setPhase('checking');
    const verified = await nativeAuthenticate(tr('Verify your identity')).catch(() => false);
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
        {phase === 'retry' ? tr('Still locked. Try again.') : tr('Unlock Movo with your face or fingerprint.')}
      </p>
      <button type="button" className="primary-button" disabled={pending} onClick={verify}>
        <Icon name={method === 'Face ID' ? 'face' : 'lock'} size={21} />
        {pending ? tr('Please wait…') : method ? tr('Unlock with {method}', { method }) : tr('Verify your identity')}
      </button>
      <button type="button" className="link-button" disabled={pending} onClick={()=>confirm({
        title:tr('Log out of MOVO?'),message:tr('Saved financial records stay on this device.'),
        confirmLabel:tr('Log out'),danger:true,action:logout,
      })}>{tr('Log out')}</button>
    </section>
    {element}
  </main>;
}
