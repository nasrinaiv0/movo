import { money, shown } from './format';
import { t as tr } from './i18n';

/** Everything Menu opens, in Menu's order. The desktop sidebar lists the same entries by `group`. */
export function menuItems(c) {
  const { go, show, subSummary } = c;
  return [
    { icon: 'userPlus', tone: 'red', group: 'more', title: 'Friends', view: 'Friends', sub: tr('Friend requests'), onClick: c.openFriends },
    { icon: 'renew', tone: 'purple', group: 'plan', title: 'Subscriptions', view: 'Subscriptions', sub: subSummary.activeCount ? tr('{n} active · {amount}/month', { n: subSummary.activeCount, amount: shown(show, money(subSummary.monthly, undefined, 0)) }) : tr('Track renewals before they charge'), badge: c.subsBadge || null, onClick: () => go('Subscriptions') },
    { icon: 'cashback', tone: 'pink', group: 'more', title: 'Cashback', view: 'Cashback', sub: tr('Rewards and cashback'), onClick: () => go('Cashback') },
    { icon: 'calendarClock', tone: 'orange', group: 'plan', title: 'Scheduled', view: 'ScheduledTransactions', sub: tr('Upcoming payments'), onClick: () => go('ScheduledTransactions') },
    { icon: 'mic', tone: 'teal', group: 'more', title: 'Voice companion', sub: tr('Ask on this device'), onClick: () => c.openVoice?.() },
    { icon: 'layout', tone: 'indigo', group: 'more', title: 'Widget gallery', sub: tr('Preview'), onClick: () => c.openGallery?.() },
    { icon: 'calc', tone: 'teal', group: 'more', title: 'Money lab', sub: tr('Money weather'), onClick: () => c.openLab?.() },
    { guide: 'planning', icon: 'planning', tone: 'blue', group: 'plan', title: 'Financial planning', view: 'FinancialPlanning', sub: tr('Plans, limits, bills and debts'), onClick: () => go('FinancialPlanning') },
    { icon: 'limits', tone: 'teal', group: 'plan', title: 'Plans & limits', sub: tr('Savings goals and spending limits'), onClick: () => c.openBudgets('plans') },
    { icon: 'exchange', tone: 'teal', group: 'market', title: 'Exchange rates', view: 'ExchangeRates', sub: tr('Convert currencies'), onClick: () => go('ExchangeRates') },
    { icon: 'crypto', tone: 'amber', group: 'market', title: 'Crypto market', view: 'CryptoMarket', sub: tr('Prices and watchlist'), onClick: () => go('CryptoMarket') },
    { icon: 'stocks', tone: 'indigo', group: 'market', title: 'Stocks market', view: 'StocksMarket', sub: tr('Prices and watchlist'), onClick: () => go('StocksMarket') },
    { icon: 'archive', tone: 'gray', group: 'more', title: 'Archive', view: 'Archive', sub: (c.archive || []).length ? tr('{n} item(s) · kept 90 days', { n: (c.archive || []).length }) : tr('Removed items, kept 90 days'), onClick: () => go('Archive') },
  ];
}
