import React from 'react';
import { Toggle } from '../components/ui';
import { t as tr } from '../lib/i18n';
import { accents, companionSettings, displayName } from './policy';
import './companion.css';

export default function CompanionControls({ prefs, setPref }) {
  const { enabled, paused, accent, name } = companionSettings(prefs);
  const labels = [tr('Green'), tr('Blue'), tr('Orange'), tr('Purple')];
  return <section className="companion-controls" aria-label={tr('3D companion')}>
    <div><strong>{tr('3D companion')}</strong>
      <Toggle label={tr('3D companion')} checked={enabled} onChange={on => setPref('companionMode', on ? 'studio' : 'classic')} />
    </div>
    {enabled && <>
      <div>
        <input aria-label={tr('Name')} placeholder={tr('Name')} maxLength={36} defaultValue={name} dir="auto"
          onBlur={e => { const value = displayName(e.target.value); e.target.value = value; setPref('companionName', value); }} />
        <div className="companion-swatches" role="group" aria-label={tr('Color')}>
          {accents.map((id,i) => <button type="button" key={id} aria-pressed={accent === id} aria-label={labels[i]}
            onClick={() => setPref('companionAccent', id)} className={'swatch-' + id} />)}
        </div>
      </div>
      <div><span>{tr('Pause animation')}</span><Toggle label={tr('Pause animation')} checked={paused} onChange={value => setPref('mascotPaused', value)} /></div>
    </>}
  </section>;
}
