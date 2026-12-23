import { openShortcutPage, shortcutPages } from './shortcutPages';

const settle = () => new Promise(resolve => setTimeout(resolve, 80));
let c;
beforeEach(() => {
  document.body.innerHTML = '<main data-view="Wallet"></main>';
  const main = document.querySelector('main');
  c = {
    go: jest.fn(view => { main.dataset.view = view; main.innerHTML = view === 'Home' ? '<div data-box="flow"></div>' : ''; }),
    openBudgets: jest.fn(), openGallery: jest.fn(), setShow: jest.fn(),
  };
  Element.prototype.scrollIntoView = jest.fn();
});
afterEach(() => { delete Element.prototype.scrollIntoView; });

test('Siri opens Home at the card', async () => {
  expect(openShortcutPage('moneyFlow', c)).toBe(true);
  await settle();
  expect(c.go.mock.calls).toEqual([['Home']]);
  expect(Element.prototype.scrollIntoView.mock.instances).toEqual([document.querySelector('[data-box=flow]')]);
});
test('a card taken off Home opens its page instead', async () => {
  openShortcutPage('breakdown', c);
  await settle();
  expect(c.go.mock.calls).toEqual([['Home'], ['Transactions', { filter: 'Expenses' }]]);
});
test('leaving Home before the card appears is not undone', async () => {
  openShortcutPage('recent', c);
  c.go('Settings');
  await settle();
  expect(c.go).toHaveBeenLastCalledWith('Settings');
});
test('the other pages open directly', () => {
  for (const kind of ['renewals', 'planning', 'netWorth', 'goals', 'limits', 'widgets', 'hideBalances']) openShortcutPage(kind, c);
  expect(c.go.mock.calls).toEqual([['Subscriptions'], ['FinancialPlanning'], ['FinancialPlanning'], ['FinancialPlanning', { tab: 'goals' }]]);
  expect(c.openBudgets).toHaveBeenCalledTimes(1);
  expect(c.openGallery).toHaveBeenCalledTimes(1);
  expect(c.setShow).toHaveBeenCalledWith(false);
});
test('anything else is left to the other handlers', () => {
  for (const kind of ['expense', 'scanner', 'constructor', undefined]) expect(openShortcutPage(kind, c)).toBe(false);
  expect(c.go).not.toHaveBeenCalled();
  expect(shortcutPages).toHaveLength(10);
});
