import { answerChoiceInChat } from './choiceAnswer';

const now = new Date('2026-10-30T15:00:00');
const day = (n) => { const x = new Date(now); x.setDate(x.getDate() - n); x.setHours(10); return x.toISOString(); };
const tx = (id, merchant, amount, type, category, n) => ({ id, merchant, amount, type, category, date: day(n) });
const records = {
  now, fmt: (n) => `₱${n}`, total: 900,
  txs: [
    tx('a', 'Coffee', 165, 'expense', 'Food & drinks', 0), tx('b', 'Ride home', 245, 'expense', 'Transport', 1),
    tx('c', 'Groceries', 2380, 'expense', 'Groceries', 2), tx('d', 'Salary', 42000, 'income', 'Income', 6),
    tx('e', 'Old lunch', 70, 'expense', 'Food & drinks', 40), tx('f', 'To savings', 5000, 'transfer', 'Transfer', 0),
    tx('g', 'Planned', 999, 'expense', 'Food & drinks', -1),
  ],
  accounts: [{ name: 'Main', baseBalance: 900 }, { name: 'Closed', baseBalance: 5, is_archived: true }],
  budgets: [{ category: 'Transport', monthly_limit: 3000, left: 2755 }, { category: 'food', monthly_limit: 2000, left: -545 }],
  upcoming: [{ name: 'Streaming', amount: 149, next: '2026-11-02' }, { name: 'Storage', amount: 99, next: '2026-11-20' }],
};
const reply = (choice, over) => answerChoiceInChat({ period: null, category: null, ...choice }, { ...records, ...over });

test('adds up spending for the time and category asked, without transfers and future records', () => {
  expect(reply({ topic: 'spending' })).toBe('**Spending · This month: ₱2790**\n- Food & Dining: ₱2545\n- Transportation: ₱245');
  expect(reply({ topic: 'spending', period: 'yesterday' })).toContain('Spending · Yesterday: ₱245');
  expect(reply({ topic: 'spending', period: 'thisWeek', category: 'food' })).toBe('**Spending · Food & Dining · This week: ₱2545**');
  expect(reply({ topic: 'spending', period: 'lastMonth', category: 'food' })).toContain('₱70');
  expect(reply({ topic: 'topCategories', period: 'today' })).toContain('- Food & Dining: ₱165');
  expect(reply({ topic: 'topCategories' }, { txs: [] })).toBe('This month: no spending recorded yet.');
});

test('answers income, the summary, the newest records and the balance shown in Wallet', () => {
  expect(reply({ topic: 'income' })).toBe('**Income · This month: ₱42000**');
  expect(reply({ topic: 'summary' })).toBe('**This month**\n- Income: ₱42000\n- Spending: ₱2790\n- Net: ₱39210');
  expect(reply({ topic: 'latest' })).toBe('**Recent transactions**\n- Oct 30 · Coffee: −₱165\n- Oct 29 · Ride home: −₱245\n- Oct 28 · Groceries: −₱2380');
  expect(reply({ topic: 'latest' }, { txs: [] })).toBe('No transactions yet.');
  expect(reply({ topic: 'balance' })).toBe('**Total balance: ₱900**\n- Main: ₱900');
  expect(reply({ topic: 'balance' }, { accounts: [] })).toBeNull();
});

test('answers limits and renewals, and keeps to the days asked', () => {
  expect(reply({ topic: 'budget', category: 'transport' })).toBe('**Spending limits · Remaining**\n- Transportation: ₱2755 / ₱3000');
  expect(reply({ topic: 'budget', category: 'travel' })).toBeNull();
  expect(reply({ topic: 'budget' }, { budgets: [] })).toBe('No spending limits yet.');
  expect(reply({ topic: 'bills' })).toMatch(/Streaming: ₱149[\s\S]+Storage: ₱99/);
  expect(reply({ topic: 'bills', period: 'thisWeek' })).toMatch(/Next 7 days\*\*\n- Nov 2 · Streaming: ₱149$/);
});

test('says nothing about what chat has no records for', () => {
  for (const topic of ['savings', 'debt', 'safeToSpend', 'purchase']) expect(reply({ topic })).toBeNull();
  expect(answerChoiceInChat(null, records)).toBeNull();
});
