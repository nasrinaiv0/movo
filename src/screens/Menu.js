import React from 'react';
import Icon from '../components/Icon';
import { RootHeader } from '../components/ui';
import { t as tr } from '../lib/i18n';
import ProfileAvatar from '../components/ProfileAvatar';
import { menuItems } from '../lib/menuItems';
import PlanBadge from '../components/PlanBadge';
import StreakCard from '../components/StreakCard';

/** The fifth tab: profile, subscriptions, savings plans and spending limits in one place. */
export default function Menu({ c }) {
  const { user, go, prefs } = c;
  const streak = prefs?.streak || { count: 0, best: 0 };
  const items = menuItems(c);
  return <>
    <RootHeader title={tr('Menu')} onSearch={c.openSearch} onBell={() => go('Notifications')} onSettings={() => go('Settings')} unread={c.unread} />
    <button type="button" className="card menu-hero" aria-current={c.columnView === 'Profile' || undefined} onClick={e => c.openProfiles && e.target.closest('.avatar') ? c.openProfiles() : go('Profile')}>
      <ProfileAvatar user={user} />
      <span className="menu-main"><strong>{user.name}</strong><small>{tr('View profile')}</small></span>
      <PlanBadge plan={c.plan} trial={c.entitlement?.source === 'trial'} size={30} />
      {streak.count > 1 && <span className="streak-chip" aria-label={tr('{n}-day streak', { n: streak.count })}><Icon name="spark" size={13} strokeWidth={2.2} />{streak.count}</span>}
      <Icon name="chevron" size={16} />
    </button>
    <section className="menu-grid" aria-label={tr('Menu')}>
      {items.map(it => <button type="button" key={it.title} data-guide={it.guide} className="card menu-tile" aria-current={(it.view && c.columnView === it.view) || undefined} onClick={it.onClick}>
        <span className={`menu-tile-icon mt-${it.tone}`}><Icon name={it.icon} size={it.icon === 'limits' ? 26 : 22} strokeWidth={1.9} />{it.badge ? <i>{it.badge}</i> : null}</span>
        <strong>{tr(it.title)}</strong><small>{it.sub}</small>
      </button>)}
    </section>
    <StreakCard streak={streak} plan={c.plan} />
  </>;
}
