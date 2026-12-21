import { guideStep } from './liveGuideSteps';

test('unrelated sheets and editing existing accounts never get a creation prompt', () => {
  expect(guideStep({ id: 'expense', view: 'Wallet', picker: true, step: 0 })).toBeNull();
  expect(guideStep({ id: 'bank', sheet: { name: 'account', type: 'bank', id: 'existing' }, step: 0 })).toBeNull();
  expect(guideStep({ id: 'card', sheet: { name: 'account', type: 'card' }, accountType: 'cash', step: 1 })).toBeNull();
});

test('credit cards include a limit step and a debit card needs a linked bank', () => {
  const card = { id: 'card', sheet: { name: 'account', type: 'card' }, accountType: 'card' };
  expect(guideStep({ ...card, step: 1, hasBank: false }).selector).toBe('.acct-add-bank');
  expect(guideStep({ ...card, step: 1, hasBank: true }).advance).toBe('#acct-linked-bank');
  expect(guideStep({ ...card, step: 3, credit: true }).selector).toBe('#acct-limit');
  expect(guideStep({ ...card, step: 3, credit: false }).selector).toBe('.acct-save');
});

test('changing the transaction kind returns to the requested type before describing another entry', () => {
  const state = { id: 'transfer', sheet: { name: 'transaction' }, hasAccounts: true, step: 2 };
  const reset = guideStep({ ...state, transactionType: 'expense' });
  expect(reset.selector).toBe('[data-guide-type="transfer"]');
  expect(guideStep({ ...state, transactionType: 'transfer', step: reset.resume }).selector).toBe('.tx-note');
  expect(guideStep({ ...state, transactionType: 'transfer' }).advance).toBe('#tx-to-account');
});

test('planning offers every cloud tab in order and a sign-in explanation in local mode', () => {
  const screen = { view: 'FinancialPlanning', id: 'planning' };
  ['overview', 'cards', 'bills', 'loans', 'owed', 'goals'].forEach((key, i) => {
    const prompt = guideStep({ ...screen, step: i + 1, cloud: true });
    expect(prompt.advance).toBe('.fp-sections [data-guide-tab="' + key + '"]');
  });
  expect(guideStep({ ...screen, step: 1, cloud: false }).selector).toBe('[data-guide="cloud-plans"]');
  expect(guideStep({ ...screen, step: 2, cloud: false }).selector).toBe('.fp-plans-limits');
});

test('automation offers both previews and only guides setup inside the actual setup sheet', () => {
  const settings = { view: 'Settings', id: 'automation', step: 0 };
  expect(guideStep(settings)).toMatchObject({ films: true, finish: true });
  expect(guideStep({ ...settings, sheet: { name: 'planOffer' } })).toBeNull();
  const setup = { ...settings, canAutomate: true, sheet: { name: 'autolog' } };
  expect([0, 1, 2, 3].map(step => guideStep({ ...setup, step }).selector))
    .toEqual(['.al-status', '.al-modes', '.al-recipe-head', '.autolog-sheet .sheet-close']);
});
