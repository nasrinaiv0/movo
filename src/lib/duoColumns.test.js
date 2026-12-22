import { columnRecord, hasDetailColumn, listBeside, sheetAfterEdit } from './duoColumns';

test('Menu pages sit beside Menu, Settings pages beside Settings, and other tabs have no list', () => {
  expect(['Menu', 'Cashback', 'Profile', 'FriendConversation'].map(view => listBeside(view, 'Menu'))).toEqual(Array(4).fill('Menu'));
  expect(['Settings', 'Appearance', 'HelpCenter', 'PrivacyPolicy'].map(view => listBeside(view, 'Menu'))).toEqual(Array(4).fill('Settings'));
  expect(['Home', 'Wallet', 'Transactions', 'NasrinAI'].map(view => listBeside(view, view))).toEqual(Array(4).fill(null));
  expect(['Transactions', 'Wallet', 'Home', 'Menu'].map(hasDetailColumn)).toEqual([true, true, false, false]);
});

test('a record stays in its column while it is edited, and a new record has none', () => {
  expect(columnRecord({ name: 'tx', id: 'a' })).toEqual({ kind: 'tx', id: 'a' });
  expect(columnRecord({ name: 'transaction', id: 'a' })).toEqual({ kind: 'tx', id: 'a' });
  expect(columnRecord({ name: 'transaction' })).toBeNull();
  expect(columnRecord({ name: 'account', id: 'b' })).toEqual({ kind: 'account', id: 'b' });
  expect(columnRecord({ name: 'account', type: 'card' })).toBeNull();
  expect(columnRecord(null)).toBeNull();
  expect(sheetAfterEdit({ name: 'transaction', id: 'a' })).toEqual({ name: 'tx', id: 'a' });
  expect(sheetAfterEdit({ name: 'account', id: 'b' })).toEqual({ name: 'cardDetails', id: 'b' });
  expect(sheetAfterEdit({ name: 'account' })).toBeNull();
});
