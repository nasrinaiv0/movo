/*
 * The pages Siri and Shortcuts can open by name (`MOVOCompanionDestination` in ios/App/App/MOVOAppIntents.swift).
 * Siri never gets an amount: the page opens in the unlocked app, with its own rules for hidden balances and plans.
 */
const WAIT = 1500;

/** Opens Home at one of its cards. A card the person took off Home opens its own page instead. */
const homeCard = (box, otherwise) => c => {
  c.go('Home');
  const until = performance.now() + WAIT;
  const look = () => {
    const page = document.querySelector('main[data-view]');
    if (page && page.dataset.view !== 'Home' && performance.now() < until) { requestAnimationFrame(look); return; }
    const card = page?.dataset.view === 'Home' && page.querySelector(`[data-box="${box}"]`);
    if (card) card.scrollIntoView?.({ block: 'center', inline: 'nearest', behavior: 'instant' });
    else if (page?.dataset.view === 'Home') otherwise(c);
  };
  requestAnimationFrame(look);
};

const pages = {
  moneyFlow: homeCard('flow', c => c.go('Transactions')),
  recent: homeCard('recent', c => c.go('Transactions')),
  breakdown: homeCard('spending', c => c.go('Transactions', { filter: 'Expenses' })),
  renewals: c => c.go('Subscriptions'),
  planning: c => c.go('FinancialPlanning'),
  netWorth: c => c.go('FinancialPlanning'),
  goals: c => c.go('FinancialPlanning', { tab: 'goals' }),
  limits: c => c.openBudgets(),
  widgets: c => c.openGallery(),
  hideBalances: c => c.setShow(false),
};
export const shortcutPages = Object.keys(pages);

/** Opens the page for one request. False when the request is about something else. */
export function openShortcutPage(kind, c) {
  if (!shortcutPages.includes(kind)) return false;
  pages[kind](c);
  return true;
}
