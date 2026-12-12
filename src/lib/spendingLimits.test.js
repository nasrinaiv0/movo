import { categoryMatches, limitName, normalizeMerchant, periodRange, spendingLimitProgress } from './spendingLimits';

test('tracks account limits only against expenses from that account', () => {
  const result = spendingLimitProgress(
    [{ id: 'a', scope: 'account', account_id: 'bank-1', monthly_limit: 1000, alert_percent: 80 }],
    [
      { type: 'expense', account_id: 'bank-1', amount: 500 },
      { type: 'expense', account_id: 'bank-2', amount: 800 },
      { type: 'income', account_id: 'bank-1', amount: 400 },
    ],
    [{ id: 'bank-1', name: 'Main Bank' }],
  );
  expect(result[0]).toMatchObject({ account_name: 'Main Bank', spent: 500, left: 500, percent: 50, level: 'ok' });
});

test('matches merchant limits by normalized exact merchant name, not substrings', () => {
  const result = spendingLimitProgress(
    [{ id: 'm', scope: 'merchant', merchant: 'Coffee & Co.', monthly_limit: 1000, alert_percent: 80 }],
    [
      { type: 'expense', merchant: 'Coffee-Co', amount: 850 },
      { type: 'expense', merchant: 'Coffee Company', amount: 900 },
      { type: 'expense', merchant: 'Coffee & Co.', amount: 50 },
    ],
  );
  expect(result[0]).toMatchObject({ spent: 900, percent: 90, level: 'warn' });
  expect(normalizeMerchant('Coffee & Co.')).toBe(normalizeMerchant('Coffee-Co'));
});

test('marks limits over budget and ignores malformed or non-expense amounts', () => {
  const result = spendingLimitProgress(
    [{ id: 'm', scope: 'merchant', merchant: 'Store', monthly_limit: 100, alert_percent: 80 }],
    [{ type: 'expense', merchant: 'Store', amount: 125 }, { type: 'expense', merchant: 'Store', amount: -10 }],
  );
  expect(result[0]).toMatchObject({ spent: 125, left: -25, percent: 125, level: 'over' });
});

test('category limits cover the whole compact category, one group, one subcategory or typed text', () => {
  expect(categoryMatches('food', 'food:groceries')).toBe(true);
  expect(categoryMatches('food', 'Food & drinks')).toBe(true);
  expect(categoryMatches('food', 'transport:taxi')).toBe(false);
  expect(categoryMatches('bills', 'digital:ai_subscriptions')).toBe(true); // Digital Services sits under Bills
  expect(categoryMatches('other', 'pets:pet_food')).toBe(true);
  expect(categoryMatches('other', 'Bad debt')).toBe(true); // typed categories live under Other
  expect(categoryMatches('pets', 'pets:veterinary_care')).toBe(true);
  expect(categoryMatches('pets', 'family:toys')).toBe(false);
  expect(categoryMatches('transport:ride_hailing', 'transport:ride_hailing')).toBe(true);
  expect(categoryMatches('transport:ride_hailing', 'transport:taxi')).toBe(false);
  expect(categoryMatches('Café Trips', 'cafe trips')).toBe(true);
  expect(categoryMatches('Café Trips', 'Cafe trips!')).toBe(true);
  expect(categoryMatches('Café Trips', 'food:coffee_and_tea')).toBe(false);
  expect(categoryMatches('', 'food')).toBe(false);
  expect(limitName({ scope: 'category', category: 'food' })).toBe('Food & Dining');
  expect(limitName({ scope: 'category', category: 'pets' })).toBe('Pets');
  expect(limitName({ scope: 'category', category: 'food:groceries' })).toBe('Groceries');
  expect(limitName({ scope: 'category', category: ' Café Trips ' })).toBe('Café Trips');
});

test('category limits add up only expenses in that category', () => {
  const [row] = spendingLimitProgress(
    [{ id: 'c', scope: 'category', category: 'food', monthly_limit: 1000, alert_percent: 80 }],
    [
      { type: 'expense', category: 'food:groceries', amount: 300 },
      { type: 'expense', category: 'food:fast_food', amount: 200 },
      { type: 'expense', category: 'transport:taxi', amount: 999 },
      { type: 'income', category: 'food', amount: 999 },
    ],
  );
  expect(row).toMatchObject({ scope: 'category', period: 'monthly', spent: 500, percent: 50, level: 'ok' });
});

test('periods: daily, weekly from Monday, monthly and yearly use their own date range', () => {
  const now = new Date(2026, 11, 3, 12); // Thursday 3 Dec 2026
  expect(periodRange('daily', now)).toEqual({ start: '2026-12-03', end: '2026-12-03', key: '2026-12-03' });
  expect(periodRange('weekly', now)).toMatchObject({ start: '2026-11-30', end: '2026-12-06' });
  expect(periodRange('weekly', new Date(2026, 10, 30, 12)).start).toBe('2026-11-30'); // Monday is its own week
  expect(periodRange('weekly', new Date(2026, 11, 6, 12)).start).toBe('2026-11-30'); // Sunday ends it
  expect(periodRange('monthly', now)).toMatchObject({ start: '2026-12-01', key: '2026-12' });
  expect(periodRange('yearly', now)).toMatchObject({ start: '2026-01-01', end: '2026-12-31', key: '2026' });
  expect(periodRange('fortnightly', now).key).toBe('2026-12'); // unknown periods stay monthly

  const at = (y, m, d) => new Date(y, m - 1, d, 10).toISOString();
  const transactions = [
    { type: 'expense', merchant: 'Store', amount: 10, date: at(2026, 12, 3) },
    { type: 'expense', merchant: 'Store', amount: 20, date: at(2026, 12, 1) },
    { type: 'expense', merchant: 'Store', amount: 40, date: at(2026, 11, 29) }, // Sunday of last week
    { type: 'expense', merchant: 'Store', amount: 80, date: at(2026, 2, 14) },
    { type: 'expense', merchant: 'Store', amount: 160, date: at(2025, 12, 31) },
  ];
  const limits = ['daily', 'weekly', 'monthly', 'yearly'].map(period => ({ id: period, scope: 'merchant', merchant: 'Store', period, monthly_limit: 1000 }));
  const spent = Object.fromEntries(spendingLimitProgress(limits, [], [], { transactions, now }).map(r => [r.id, r.spent]));
  expect(spent).toEqual({ daily: 10, weekly: 30, monthly: 30, yearly: 150 });
});

test('merchant names in any script are compared, not dropped', () => {
  expect(normalizeMerchant('スターバックス')).toBe('スターバックス');
  expect(normalizeMerchant('スターバックス')).not.toBe(normalizeMerchant('ローソン'));
  expect(normalizeMerchant('Café  Ñandú')).toBe('cafe nandu');
  const [row] = spendingLimitProgress(
    [{ id: 'k', scope: 'merchant', merchant: '이마트', monthly_limit: 100 }],
    [{ type: 'expense', merchant: '이마트', amount: 40 }, { type: 'expense', merchant: '롯데마트', amount: 50 }],
  );
  expect(row.spent).toBe(40);
});

test('matches subcategories in display records and preserves meaningful vowel marks', () => {
  const [row] = spendingLimitProgress([{ scope: 'category', category: 'food:groceries', monthly_limit: 200 }], [
    { type: 'expense', category: 'Food & Dining', categoryId: 'food:groceries', amount: 20 },
    { type: 'expense', category: 'Food & Dining', categoryId: 'food:fast_food', amount: 60 },
  ]);
  expect(row.spent).toBe(20);
  expect(categoryMatches('कल', 'कला')).toBe(false);
  expect(categoryMatches('🎁', '🎂')).toBe(false);
});
