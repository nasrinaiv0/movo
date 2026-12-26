import React from 'react';
import Icon, { NasrinMark } from './Icon';
import ProfileAvatar from './ProfileAvatar';
import { MovoMark } from './MovoLogo';
import { menuItems } from '../lib/menuItems';
import { t as tr } from '../lib/i18n';

const GROUPS = [['plan', 'Planning'], ['market', 'Markets'], ['more', 'More']];

/** Desktop only: every destination by name. It stands in for the Menu tab, which phones and tablets keep. */
export default function DesktopSidebar({ c, nav, view, activeTab, locked, inert, onOpen, onAdd }) {
  const entry = ({ key, icon, title, active, mark, target, onClick }) => <button type="button" key={key} data-nav-target={target}
    className={`side-item${active ? ' active' : ''}`} disabled={locked} aria-current={active ? 'page' : undefined} onClick={onClick}>
    <span className="side-icon">{mark || <Icon name={icon} size={20} strokeWidth={1.8} filled={active && !!target} />}</span>
    <span className="side-label">{title}</span>
  </button>;
  const items = menuItems(c);
  return <nav className={`side-nav desktop-sidebar${locked ? ' is-locked' : ''}`} aria-label={tr('Main navigation')} aria-disabled={locked || undefined} inert={inert ? '' : undefined}>
    <span className="side-brand"><MovoMark size={30} /><span>MOVO</span></span>
    <button type="button" className="side-item side-add" disabled={locked} onClick={onAdd}>
      <span className="side-icon"><Icon name="plus" size={20} strokeWidth={2} /></span><span className="side-label">{tr('Add transaction')}</span>
    </button>
    <div className="side-scroll">
      {nav.filter(([, , target]) => target !== 'Menu').map(([label, icon, target]) => entry({ key: target, target, icon, title: tr(label),
        active: activeTab === target, mark: target === 'NasrinAI' ? <NasrinMark size={19} /> : null, onClick: () => onOpen(target) }))}
      {GROUPS.map(([group, name]) => <section key={group} aria-label={tr(name)}>
        <h2>{tr(name)}</h2>
        {items.filter(item => item.group === group).map(item => entry({ key: item.title, icon: item.icon, title: tr(item.title),
          active: !!item.view && (view === item.view || (item.view === 'Friends' && view.startsWith('Friend'))), onClick: item.onClick }))}
      </section>)}
    </div>
    <div className="side-foot">
      <button type="button" className={`side-item side-person${['Profile', 'EditProfile'].includes(view) ? ' active' : ''}`} disabled={locked}
        aria-current={view === 'Profile' ? 'page' : undefined} aria-label={tr('View profile')} onClick={() => onOpen('Profile')}>
        <ProfileAvatar user={c.user} /><span className="side-label">{c.user.name}</span>
      </button>
      {entry({ key: 'Settings', icon: 'gearSolid', title: tr('Settings'), active: view === 'Settings', onClick: () => onOpen('Settings') })}
    </div>
  </nav>;
}
