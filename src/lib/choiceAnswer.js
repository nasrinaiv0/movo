import { categoryOf } from './categories';
import { postedTransactions } from './financeCalculations';
import { dayKey, formatDate } from './format';
import { t as tr } from './i18n';
import { periodOf } from './localAnswer';
import { categoryMatches } from './spendingLimits';

const DAY_MS = 86400000;
const WORDS = { today: 'today', yesterday: 'yesterday', thisWeek: 'this week', lastWeek: 'last week', thisMonth: 'this month', lastMonth: 'last month', thisYear: 'this year' };
const bullets = (rows) => rows.map(([label, value]) => `- ${label}: ${value}`);

/**
 * The chat's reply to a question the model on this iPhone sorted (lib/questionReader.js). The choice only says which
 * records to add up; every figure is counted here. Returns null for what chat has no records for, such as savings
 * plans and debts, so nothing is guessed. `total` is the total balance as shown in Wallet.
 */
export function answerChoiceInChat(choice, { txs = [], accounts = [], total = null, budgets = [], upcoming = [], fmt = String, now = new Date() } = {}) {
  if (!choice) return null;
  const { topic, category } = choice;
  const period = periodOf(WORDS[choice.period] || '', now);
  const label = tr(period.label);
  const rows = postedTransactions(txs).filter(row => dayKey(row.date) <= dayKey(now));
  const inPeriod = rows.filter(row => period.test(row.date));
  const add = (type) => inPeriod.filter(row => row.type === type && (!category || categoryMatches(category, row.categoryId || row.category)))
    .reduce((sum, row) => sum + row.amount, 0);

  switch (topic) {
    case 'spending':
    case 'topCategories': {
      const groups = new Map();
      if (!category) {
        inPeriod.filter(row => row.type === 'expense').forEach(row => {
          const name = categoryOf(row.categoryId || row.category).label;
          groups.set(name, (groups.get(name) || 0) + row.amount);
        });
      }
      if (topic === 'topCategories' && !groups.size) return tr('{period}: no spending recorded yet.', { period: label });
      const title = [tr('Spending'), category && tr(categoryOf(category).label), label].filter(Boolean).join(' · ');
      const largest = [...groups].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name, value]) => [tr(name), fmt(value)]);
      return [`**${title}: ${fmt(add('expense'))}**`, ...bullets(largest)].join('\n');
    }
    case 'income': return `**${tr('Income')} · ${label}: ${fmt(add('income'))}**`;
    case 'summary': {
      const earned = add('income'); const spent = add('expense');
      return [`**${label}**`, ...bullets([[tr('Income'), fmt(earned)], [tr('Spending'), fmt(spent)], [tr('Net'), fmt(earned - spent)]])].join('\n');
    }
    case 'latest': {
      const newest = rows.filter(row => row.type !== 'transfer').sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 3);
      if (!newest.length) return tr('No transactions yet.');
      return [`**${tr('Recent transactions')}**`, ...newest.map(row =>
        `- ${formatDate(row.date, { month: 'short', day: 'numeric' })} · ${row.merchant || tr(categoryOf(row.category).label)}: ${row.type === 'income' ? '+' : '−'}${fmt(row.amount)}`)].join('\n');
    }
    case 'balance': {
      const open = accounts.filter(account => !account.is_archived);
      if (!open.length || total == null) return null;
      return [`**${tr('Total balance')}: ${fmt(total)}**`, ...bullets(open.slice(0, 6).map(account => [account.name, fmt(account.baseBalance)]))].join('\n');
    }
    case 'budget': {
      if (!budgets.length) return tr('No spending limits yet.');
      const own = category ? budgets.filter(limit => categoryMatches(category, limit.category)) : budgets;
      if (!own.length) return null;
      return [`**${tr('Spending limits')} · ${tr('Remaining')}**`, ...bullets(own.slice(0, 6).map(limit => [tr(categoryOf(limit.category).label), `${fmt(limit.left)} / ${fmt(limit.monthly_limit)}`]))].join('\n');
    }
    case 'bills': {
      const days = { thisWeek: 7, thisMonth: 30 }[choice.period];
      const end = days ? dayKey(new Date(now.getTime() + (days - 1) * DAY_MS)) : '';
      const due = upcoming.filter(item => !end || item.next <= end);
      if (!due.length) return tr('No upcoming renewals.');
      const title = [tr('Upcoming renewals'), days && tr(days === 7 ? 'Next 7 days' : 'Next 30 days')].filter(Boolean).join(' · ');
      return [`**${title}**`, ...bullets(due.slice(0, 6).map(item => [`${formatDate(`${item.next}T12:00:00`, { month: 'short', day: 'numeric' })} · ${item.name}`, fmt(item.amount)]))].join('\n');
    }
    default: return null;
  }
}
