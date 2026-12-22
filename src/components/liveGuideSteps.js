import { t as tr } from '../lib/i18n';

// Only stable identifiers and UI state reach this module. It never sees a
// balance, transaction description, membership number or automation key.
export const GUIDE_TOPICS = [
  ['bank', 'Add a bank account'], ['card', 'Add a card'], ['e_wallet', 'E-wallet'], ['rewards', 'Rewards'],
  ['expense', 'Expense'], ['income', 'Income'], ['transfer', 'Transfer'],
  ['automation', 'Automatic Logging'], ['appearance', 'Appearance'], ['planning', 'Financial planning'],
];

const open = name => tr('Open {name}', { name: tr(name) });
const tap = (selector, name) => ({ selector, text: tr('Tap {name}', { name: tr(name) }) });
const nav = name => ({ selector: 'nav [data-nav-target="' + name + '"]', text: open(name) });
const field = (selector, text, advance, event = 'click') => ({ selector, text, advance, event, next: true });
const save = selector => ({ selector, text: tr('Save only real entries. Close the form to skip.') });
const account = id => ['bank', 'card', 'e_wallet', 'rewards'].includes(id);
const payment = id => ['expense', 'income', 'transfer'].includes(id);

export function guidedForm(id, sheet) {
  if (!sheet || sheet.id) return false;
  if (account(id)) return sheet.name === (id === 'rewards' ? 'loyalty' : 'account') && sheet.type === id;
  if (payment(id)) return sheet.name === 'transaction';
  return (id === 'automation' && sheet.name === 'autolog') || (id === 'planning' && sheet.name === 'budgets');
}

function inForm(id, { credit, hasBank, hasAccounts, transactionType, step }) {
  if (id === 'bank' || id === 'e_wallet') return [
    field('.acct-institution-search', tr('Search for your institution. Pick a match or enter its name manually.'), '.acct-institution-options button'),
    field('#acct-balance', tr('Enter the balance you want to start tracking.')),
    save('.acct-save'),
  ];
  if (id === 'card') return [
    field('.acct-panel .seg-control', tr('Choose debit or credit.'), '.acct-panel .seg-control button'),
    hasBank ? field('.acct-bank-pick', tr('Choose the bank that issued the card.'), '#acct-linked-bank', 'change')
      : field('.acct-add-bank', tr('Add the linked bank first for a debit card.')),
    field('.acct-mask', tr('Optional. Last 4 digits only — never a full number, CVV or PIN.')),
    ...(credit ? [field('#acct-limit', tr('Enter the credit limit and any amount already owed.'))] : []),
    save('.acct-save'),
  ];
  if (id === 'rewards') return [
    field('[data-guide="provider"]', tr('Choose a provider'), '[data-guide="provider"] select', 'change'),
    field('.loyalty-two', tr('Enter your points and choose their unit.')),
    save('.loyalty-actions [type="submit"]'),
  ];
  if (payment(id)) {
    const type = '[data-guide-type="' + id + '"]';
    const pick = { ...tap(type, GUIDE_TOPICS.find(([key]) => key === id)[1]), advance: type, event: 'click' };
    if (step && transactionType !== id) return [{ ...pick, resume: 1 }];
    return [
      pick, field('.tx-note', tr('Describe this transaction.')),
      ...(hasAccounts ? [field('.tx-accounts', id === 'transfer' ? tr('Choose two different accounts in the same currency.')
        : tr('Choose the account for this entry.'), id === 'transfer' ? '#tx-to-account' : '#tx-account', 'change')] : []),
      ...(id === 'expense' ? [field('.tx-cats', tr('Choose the spending category.'))] : []),
      field('.tx-pad, .tx-pad-show', tr('Enter the amount on the keypad.')),
      save('.tx-save'),
    ];
  }
  if (id === 'automation') return [
    field('.al-status', tr('Check registration before enabling automatic logging.')),
    field('.al-modes', tr('Choose which payment alerts to send to MOVO.'), '.al-mode'),
    field('.al-recipe-head', tr('Follow the setup steps on your phone. Keep your device key private.')),
    { selector: '.autolog-sheet .sheet-close', text: tr('Close to continue.') },
  ];
  return [
    field('[data-guide-budget="plans"]', tr('Plans track how much you need to save by a target date.'), '[data-guide-budget="plans"]'),
    field('[data-guide-budget="budgets"]', tr('Limits warn you when spending reaches a threshold.'), '[data-guide-budget="budgets"]'),
    { selector: '.planning-limits-sheet .sheet-close', text: tr('Close to continue.') },
  ];
}

function planning(cloud) {
  const tab = (key, text) => {
    const selector = '.fp-sections [data-guide-tab="' + key + '"]';
    return field(selector, text, selector);
  };
  return [
    field('.fp-hero', tr('Net worth is your assets minus your liabilities.')),
    ...(cloud ? [
      tab('overview', tr('Overview brings your upcoming payments and goals together.')),
      tab('cards', tr('Check card balances and upcoming payments.')),
      tab('bills', tr('See which bills are due and which are overdue.')),
      tab('loans', tr('Track what you owe and your repayments.')),
      tab('owed', tr('Track money people owe you and payments received.')),
      tab('goals', tr('Set savings targets and follow your progress.')),
    ] : [field('[data-guide="cloud-plans"]', tr('Sign in to track bills, loans, money owed to you and goals here.'))]),
    tap('.fp-plans-limits', 'Plans & limits'),
  ];
}

const indexed = (steps, index) => ({ ...steps[Math.min(index, steps.length - 1)], count: steps.length });

export function guideStep(state) {
  const { id, view, sheet, picker, step, canAutomate, cloud } = state;
  if (picker) {
    if (!account(id)) return null;
    const name = { bank: 'Bank account', card: 'Card', e_wallet: 'E-wallet', rewards: 'Rewards' }[id];
    return tap('[data-guide-account="' + id + '"]', name);
  }
  if (sheet) {
    if (!guidedForm(id, sheet)) return null;
    // The type can still be changed inside an open new-account form.
    if (sheet.name === 'account' && state.accountType !== id) return null;
    return indexed(inForm(id, state), step);
  }
  if (account(id)) return view === 'Wallet' ? tap('.header-add-action', 'New account') : nav('Wallet');
  if (payment(id)) return view === 'Transactions' ? tap('.transaction-header-add', 'Add transaction') : nav('Transactions');
  if (id === 'planning') {
    if (view === 'FinancialPlanning') return indexed(planning(cloud), step);
    return view === 'Menu' ? tap('[data-guide="planning"]', 'Financial planning') : nav('Menu');
  }
  if (id === 'appearance' && view === 'Appearance') return indexed([
    field('.theme-segments', tr('Choose light, dark or your device setting.'), '.theme-segments button'),
    field('.accent-row', tr('Choose an accent color.'), '.accent-row button'),
    field('.glass-settings .glass-head', tr('Adjust Liquid Glass and its clarity.')),
    field('.scenery-row', tr('Pick a background or use your own photo.')),
    { ...field('.text-settings input[type="range"]', tr('Set the text size and font for MOVO.')), finish: true },
  ], step);
  if (view === 'Settings') {
    if (id === 'appearance') return tap('[data-guide="appearance"]', 'Theme');
    return { selector: '[data-guide="automation"]', films: true, next: true, finish: true,
      text: canAutomate ? open('Set Up Phone Automation') : tr('Setup needs Platinum, sign-in and Cloud Sync. Preview either phone below.') };
  }
  if (view === 'Menu') return tap('.header-settings-action', 'Settings');
  return nav('Menu');
}
