import { columnRecord, hasDetailColumn, listBeside, previewBeside, recordBeside, sheetAfterEdit } from './duoColumns';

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

test('the desktop sidebar replaces the Menu list, and a half-folded phone fills its second half on every page but Home', () => {
  expect(['Menu', 'Cashback', 'Settings', 'Appearance'].map(view => listBeside(view, 'Menu', { desktop: true }))).toEqual([null, null, 'Settings', 'Settings']);
  expect(['Home', 'Wallet', 'Transactions', 'NasrinAI', 'Notifications'].map(view => listBeside(view, 'Home', { folded: true })))
    .toEqual([null, null, null, 'Menu', 'Menu']);
  expect(['Menu', 'Settings'].map(previewBeside)).toEqual(['Profile', 'Appearance']);
});

test('the detail half always has a record while its list has one', () => {
  const rows = [{ id: 'a' }, { id: 'b' }];
  expect(recordBeside('tx', { kind: 'tx', id: 'z' }, null, rows)).toEqual({ kind: 'tx', id: 'z' });
  expect(recordBeside('tx', null, { kind: 'tx', id: 'b' }, rows)).toEqual({ kind: 'tx', id: 'b' });
  expect(recordBeside('tx', null, { kind: 'tx', id: 'deleted' }, rows)).toEqual({ kind: 'tx', id: 'a' });
  expect(recordBeside('tx', null, { kind: 'account', id: 'b' }, rows)).toEqual({ kind: 'tx', id: 'a' });
  expect(recordBeside('tx', null, null, [])).toBeNull();
});
