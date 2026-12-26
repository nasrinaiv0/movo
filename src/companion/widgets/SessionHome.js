import React from 'react';
import Icon from '../../components/Icon';
import { t as tr } from '../../lib/i18n';
import { endTime, useSession } from './useSession';
import { sessionLabels } from './session';

export default function SessionHome({c}){
  const s=useSession(c);
  if(!s||!c.show||!c.profileCurrent())return null;
  return <button type="button" className="secondary-button home-activity" onClick={()=>c.openGallery('session')}>
    <Icon name="clock" size={18}/><b>{sessionLabels()[s.kind]}</b>
    <span>{tr('End time')} {endTime(c,s.expires)}</span>
    <Icon name="chevron" size={16}/>
  </button>;
}
