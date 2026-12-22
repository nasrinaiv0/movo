/*
 * iPhone Duo, open: which half shows a list and which shows its detail. Only used when lib/layout.js reports
 * `columns`, which needs the geometry an iPhone Duo host sends.
 */
const SETTINGS_PAGES = new Set(['Settings', 'Appearance', 'NotificationSettings', 'HelpCenter', 'TermsOfService', 'PrivacyPolicy']);

/** The screen that stays beside `view` as its list, or null when `view` has none. `root` is the view's tab. */
export function listBeside(view, root) {
  if (SETTINGS_PAGES.has(view)) return 'Settings';
  return root === 'Menu' ? 'Menu' : null;
}

/** Screens whose selected record opens in the second column instead of a sheet. */
export const hasDetailColumn = view => view === 'Transactions' || view === 'Wallet';

/** The record beside the list. An edit form opens over it, so the record stays while it is edited. */
export function columnRecord(sheet) {
  if (sheet?.name === 'tx' || (sheet?.name === 'transaction' && sheet.id)) return { kind: 'tx', id: sheet.id };
  if (sheet?.name === 'cardDetails' || (sheet?.name === 'account' && sheet.id)) return { kind: 'account', id: sheet.id };
  return null;
}

/** The sheet to return to when an edit form over a column closes. */
export function sheetAfterEdit(sheet) {
  const record = columnRecord(sheet);
  return record ? { name: record.kind === 'tx' ? 'tx' : 'cardDetails', id: record.id } : null;
}
