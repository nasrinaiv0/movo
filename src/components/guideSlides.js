/*
 * The MOVO guide's slides (owner, 2026-12-07). Two decks share one player (MovoGuide.js):
 *  - WELCOME: the short first-run deck before the welcome choices (sign in, sign up, continue on this device).
 *  - FEATURES: "Explore features" from the Get started checklist and Settings → MOVO guide: every part of MOVO.
 * Titles and texts reuse the earlier guide's reviewed copy (already translated) wherever it still holds; `art` picks the
 * code-generated illustration in GuideArt.js. Copy must never imply bank connections or verified balances.
 */
export const WELCOME_SLIDES = [
  { id: 'welcome', art: 'aries', title: 'Welcome to MOVO', text: 'Your money, in one calm place. This short tour shows you around.' },
  { id: 'wallet', art: 'cards', title: 'Your cards in Wallet', text: 'Add your banks, cards, e-wallets and cash. You enter the balances. MOVO never connects to your bank.' },
  { id: 'add', art: 'amount', title: 'Log in seconds', text: 'Tap Add transaction, enter the amount and pick a category. You can add a receipt too.' },
  { id: 'planning', art: 'planning', title: 'Know where you stand', text: 'Net worth, bills due, loans and goals sit together in Financial planning.' },
  { id: 'start', art: 'checklist', title: 'Get started with MOVO', text: 'A short checklist on Home walks you through your first account, card and record.' },
];

export const FEATURE_SLIDES = [
  { id: 'balance', art: 'balance', title: 'Your balance at a glance', text: 'Home shows your total balance, with this month’s income, expenses and savings.' },
  { id: 'wallet', art: 'cards', title: 'Your cards in Wallet', text: 'Add your banks, cards, e-wallets and cash. You enter the balances. MOVO never connects to your bank.' },
  { id: 'accounts', art: 'loyalty', title: 'Accounts and store cards', text: 'Every account has its own card. Keep loyalty and membership cards here too, with their points.' },
  { id: 'add', art: 'amount', title: 'Log in seconds', text: 'Tap Add transaction, enter the amount and pick a category. You can add a receipt too.' },
  { id: 'chat', art: 'chat', title: 'Or tell NasrinAI', text: 'Type “Mang Inasal 250” and it is logged for you. Ask about your spending any time.' },
  { id: 'scan', art: 'scan', title: 'Scan receipts with AI', text: 'With your permission, AI reads the store, total and items from a photo. Check them, choose the account and log it. Included in Gold.' },
  { id: 'automation', art: 'automation', title: 'Automatic logging', text: 'Phone automations can log your Apple Pay and Google Pay payments, bank app messages and voice entries. Included in Platinum.' },
  { id: 'transactions', art: 'rows', title: 'Every record in one list', text: 'Search and filter your transactions. Each row shows the balance after it.' },
  { id: 'flow', art: 'bars', title: 'See where it goes', text: 'Money Flow charts what came in and what went out, by day, week, month or year.' },
  { id: 'budgets', art: 'budgets', title: 'Budgets and goals', text: 'Set monthly budgets and savings goals, and watch your progress.' },
  { id: 'planning', art: 'planning', title: 'Know where you stand', text: 'Net worth, bills due, loans and goals sit together in Financial planning.' },
  { id: 'subscriptions', art: 'renewals', title: 'Never miss a renewal', text: 'Track your subscriptions and see what renews next.' },
  { id: 'menu', art: 'grid', title: 'More tools in Menu', text: 'Cashback, scheduled payments, exchange rates, crypto and stock watchlists, spending limits and your archive.' },
  { id: 'appearance', art: 'swatches', title: 'Make it yours', text: 'Choose a theme, text size, language and home currency in Settings.' },
  { id: 'security', art: 'lock', title: 'Your data stays yours', text: 'Lock the app with a passcode. Clear your data or delete your account any time.' },
  { id: 'sync', art: 'sync', title: 'Sync across devices', text: 'Cloud Sync keeps your records up to date on every device you sign in to.' },
  { id: 'logos', art: 'logos', title: 'About logos', text: 'Bank and brand logos only help you recognise your accounts. MOVO is not affiliated with them, and never moves your money.' },
  { id: 'done', art: 'aries-happy', title: 'You’re all set', text: 'Replay this tour any time from Settings.' },
];

export const GUIDE_DECKS = { welcome: WELCOME_SLIDES, features: FEATURE_SLIDES };
