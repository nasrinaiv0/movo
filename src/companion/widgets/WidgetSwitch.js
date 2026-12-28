import React, { useId, useSyncExternalStore } from 'react';
import { Toggle } from '../../components/ui';
import { t as tr } from '../../lib/i18n';
import { protection } from './bridge';

function listen(refresh) {
  window.addEventListener('movo-privacy-change',refresh);
  return ()=>window.removeEventListener('movo-privacy-change',refresh);
}

export function useWidgetMask(c,f) {
  const reason=useSyncExternalStore(listen,()=>protection(c));
  return reason || (f?.offline ? 'offline' : '');
}

// One switch, with the whole text area as a label. WebKit's switch already has
// its own touch label, so associate this one by ID instead of nesting labels.
export default function WidgetSwitch({label,value,onChange,disabled=false,description}) {
  const id=useId();
  return <div className="wg-switch">
    <label htmlFor={id} className="wg-switch-label">{label}</label>
    <Toggle id={id} label={label} checked={value} disabled={disabled} onChange={onChange} describedBy={description}/>
  </div>;
}

export function AmountSwitch({value,onChange,mask,disabled=false}) {
  const description=useId();
  return <>
    <WidgetSwitch label={tr('Show amounts')} value={value} onChange={onChange} disabled={disabled} description={description}/>
    <p id={description} aria-live="polite">
      {mask==='lock'&&tr('App lock is on.')+' '}
      {mask==='offline'&&tr('Offline copy')+' · '}
      {mask&&!disabled?tr('Amounts stay hidden until protection is off and your data is up to date.'):
        mask==='offline'?tr('Hidden'):mask?tr('Protected accounts always hide widget data.'):
          tr('Anyone who sees this screen can read visible amounts. The system may keep a preview after you hide them.')}
    </p>
  </>;
}
