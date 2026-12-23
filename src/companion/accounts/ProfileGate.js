import React, { useState } from 'react';
import { useConfirmController } from '../../components/ConfirmDialog';
import { nativeAuthenticate } from '../../lib/native';
import { t as tr } from '../../lib/i18n';
import { unlockProfile } from './protection';
import { MovoMark } from '../../components/MovoLogo';
import '../companion.css';

export default function ProfileGate({owner, logout}) {
  const { confirm, element } = useConfirmController();
  const [pending, setPending] = useState(false);
  async function verify() {
    if (pending) return;
    setPending(true);
    try { if (await nativeAuthenticate(tr('Verify your identity'))) unlockProfile(owner); }
    finally { setPending(false); }
  }
  return <main className="profile-safety" aria-busy={pending}>
    <MovoMark size={62} />
    <button type="button" className="primary-button" disabled={pending} onClick={verify}>{tr('Verify your identity')}</button>
    <button type="button" className="link-button" disabled={pending} onClick={()=>confirm({
      title:tr('Log out of MOVO?'),message:tr('Saved financial records stay on this device.'),
      confirmLabel:tr('Log out'),danger:true,action:logout,
    })}>{tr('Log out')}</button>
    {element}
  </main>;
}
