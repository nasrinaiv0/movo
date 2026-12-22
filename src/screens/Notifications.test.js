import { buildNotifications } from './Notifications';
import { t } from '../lib/i18n';

describe('buildNotifications', () => {
  test('includes transfers and labels them as transfer records', () => {
    const result = buildNotifications([{
      id: 'transfer-1',
      type: 'transfer',
      amount: 2000,
      merchant: 'Transfer to BPI',
      date: '2026-10-29T10:00:00.000Z',
      currency: 'PHP',
    }], []);
    expect(result).toHaveLength(1);
    expect(result[0].title).toBe('Transfer Recorded');
    const body = t(result[0].body, result[0].vars);
    expect(body).toContain('Transfer to BPI');
    expect(body).toContain('transfer recorded');
  });

  test('describes income and expense as recorded entries rather than verified payments', () => {
    const result = buildNotifications([
      { id: 'income-1', type: 'income', amount: 500, merchant: 'Salary', date: '2026-10-29T11:00:00.000Z' },
      { id: 'expense-1', type: 'expense', amount: 125, merchant: 'Coffee', date: '2026-10-29T09:00:00.000Z' },
    ], []);
    expect(result.map(item => item.title)).toEqual(['Income Recorded', 'Expense Recorded']);
    expect(result[0].body).toContain('income recorded');
    expect(result[1].body).toContain('expense recorded');
  });
});

test('masked system notices hide translated amounts and names while security notices remain available', () => {
  const { notificationBody } = require('../lib/alerts');
  const note = {cat:'catTransactions', body:'{name} {amount}',vars:{name:'Example',amount:'١٢٣'}};
  expect(notificationBody(note,t,false)).toBe('••••••');
  expect(notificationBody(note,t,true)).toContain('١٢٣');
  expect(notificationBody({cat:'catAccount',body:'New sign-in'},t,false)).toBe('New sign-in');
});

test('the notifications list header has Back, which returns to the screen the person came from', () => {
  const React = require('react');
  const { act } = React;
  const { createRoot } = require('react-dom/client');
  const Notifications = require('./Notifications').default;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const goBack = jest.fn();
  const go = jest.fn();
  const c = { notifications: [], readIds: [], nFilter: 'All', setNFilter: () => {}, refDate: new Date('2026-12-21T00:00:00Z'), go, goBack, markAllRead: () => {}, openNotification: () => {}, show: true, notificationsEnabled: true, openSearch: () => {} };
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(React.createElement(Notifications, { c })));
  const back = host.querySelector('.screen-header .back-button');
  expect(back).not.toBeNull();
  expect(back.getAttribute('aria-label')).toBe('Back');
  act(() => back.click());
  expect(goBack).toHaveBeenCalledWith('Home');
  expect(host.querySelector('[aria-label="Settings"]')).not.toBeNull();
  act(() => root.unmount());
  host.remove();
});
