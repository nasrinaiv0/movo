import React, {act} from 'react';
import { createRoot } from 'react-dom/client';
import { observeProtection, useProfileGate, unlockProfile } from './protection';
import { encode, ownedDirectory } from './record';
global.IS_REACT_ACT_ENVIRONMENT=true;
test('cold launch and backgrounding conceal a protected login, even when a different profile unlocks',()=>{
  const id='11111111-1111-4111-8111-111111111111';
  const d=ownedDirectory(JSON.stringify({user:{id},access_token:'synthetic',refresh_token:'fixture',expires_at:1800000000}),id);
  d.slots[0].biometric=true;
  const node=document.createElement('div'),root=createRoot(node);
  function Gate() { return useProfileGate(id)?'locked':'open'; }
  observeProtection(encode(d));
  act(()=>root.render(<Gate/>));
  expect(node.textContent).toBe('locked');
  act(()=>unlockProfile('another-profile'));
  expect(node.textContent).toBe('locked');
  act(()=>unlockProfile(id));
  act(()=>observeProtection(encode(d)));
  expect(node.textContent).toBe('open');
  act(()=>window.dispatchEvent(new Event('pagehide')));
  expect(node.textContent).toBe('locked');
  act(()=>root.unmount());
  observeProtection(null);
});
