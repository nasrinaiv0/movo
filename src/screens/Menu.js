import React from 'react';
import Icon from '../components/Icon';
import { RootHeader } from '../components/ui';
import { money, shown } from '../lib/format';
import { t as tr } from '../lib/i18n';
import { BADGES, TIER_LABEL, nextBadge, badgeEarned, badgeByPlan } from '../lib/streak';
import { MovoMark } from '../components/MovoLogo';
import ProfileAvatar from '../components/ProfileAvatar';
import PlanBadge from '../components/PlanBadge';
import { PLAN_LABELS } from '../lib/planAccess';

/** The fifth tab: profile, subscriptions, savings plans and spending limits in one place. */
export default function Menu({ c }) {
  const { user, go, show, subSummary, prefs } = c;
  const streak = prefs?.streak || { count: 0, best: 0 };
  const next = nextBadge(streak, c.plan);
  const items = [

    { icon: 'userPlus', tone: 'red', title: 'Friends', view: 'Friends', sub: tr('Friend requests'), onClick: c.openFriends },
    { icon: 'renew', tone: 'purple', title: 'Subscriptions', view: 'Subscriptions', sub: subSummary.activeCount ? tr('{n} active · {amount}/month', { n: subSummary.activeCount, amount: shown(show, money(subSummary.monthly, undefined, 0)) }) : tr('Track renewals before they charge'), badge: c.subsBadge || null, onClick: () => go('Subscriptions') },
    { icon: 'cashback', tone: 'pink', title: 'Cashback', view: 'Cashback', sub: tr('Rewards and cashback'), onClick: () => go('Cashback') },
    { icon: 'calendarClock', tone: 'orange', title: 'Scheduled', view: 'ScheduledTransactions', sub: tr('Upcoming payments'), onClick: () => go('ScheduledTransactions') },
    { icon: 'mic', tone: 'teal', title: 'Voice companion', sub: tr('Ask on this device'), onClick: () => c.openVoice?.() },
    { icon: 'layout', tone: 'indigo', title: 'Widget gallery', sub: tr('Preview'), onClick: () => c.openGallery?.() },
    { icon: 'calc', tone: 'teal', title: 'Money lab', sub: tr('Money weather'), onClick: () => c.openLab?.() },
    { guide: 'planning', icon: 'planning', tone: 'blue', title: 'Financial planning', view: 'FinancialPlanning', sub: tr('Plans, limits, bills and debts'), onClick: () => go('FinancialPlanning') },
    { icon: 'limits', tone: 'teal', title: 'Plans & limits', sub: tr('Savings goals and spending limits'), onClick: () => c.openBudgets('plans') },
    { icon: 'exchange', tone: 'teal', title: 'Exchange rates', view: 'ExchangeRates', sub: tr('Convert currencies'), onClick: () => go('ExchangeRates') },
    { icon: 'crypto', tone: 'amber', title: 'Crypto market', view: 'CryptoMarket', sub: tr('Prices and watchlist'), onClick: () => go('CryptoMarket') },
    { icon: 'stocks', tone: 'indigo', title: 'Stocks market', view: 'StocksMarket', sub: tr('Prices and watchlist'), onClick: () => go('StocksMarket') },
    { icon: 'archive', tone: 'gray', title: 'Archive', view: 'Archive', sub: (c.archive || []).length ? tr('{n} item(s) · kept 90 days', { n: (c.archive || []).length }) : tr('Removed items, kept 90 days'), onClick: () => go('Archive') },
  ];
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
    <section className="card streak-card" aria-label={tr('Streak and badges')}>
      <div className="streak-head">
        <span><strong>{tr('{n}-day streak', { n: streak.count || 0 })}</strong><small>{next ? tr('{n} more day(s) to unlock {name}', { n: next.days - (streak.count || 0), name: tr(next.name) }) : tr('Every badge unlocked. Keep going!')}</small></span>
        <small className="streak-best">{tr('Best: {n}', { n: streak.best || 0 })}</small>
      </div>
      <ul className="streak-badges">
        {BADGES.map(b => { const earned = badgeEarned(b, streak, c.plan); const byPlan = badgeByPlan(b, c.plan) && (streak.best || 0) < b.days; const tier = TIER_LABEL[b.tier]; return <li key={b.id} title={tier ? `${tr(b.name)} · ${tier}` : tr(b.name)} className={`tier-${b.tier}`}>
          <span className={`streak-badge tier-${b.tier}${earned ? ' earned' : ''}`} style={{ '--badge': b.color }} aria-hidden="true"><MovoMark size={24} tone={earned ? 'white' : 'mono'} /></span>
          {tier && <i className="badge-tier" aria-hidden="true">{tier}</i>}
          <small className={byPlan ? 'streak-badge-plan' : undefined}>{byPlan ? PLAN_LABELS[c.plan] : tr('{n}d', { n: b.days })}</small>
          <span className="sr-only">{tr(b.name)}{tier ? ` (${tier})` : ''}: {earned ? tr('Earned') : tr('Locked')}</span>
        </li>; })}
      </ul>
      <p className="streak-note">{tr('A day counts when you open Movo. Badges stay earned even if a streak resets.')}</p>
    </section>
  </>;
}
