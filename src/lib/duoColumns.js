/*
 * Which half shows a list and which shows its detail. Used when lib/layout.js reports `columns`: an open iPhone Duo or
 * fold phone, a tablet with room beside its rail, and a desktop window.
 */
const SETTINGS_PAGES = new Set(['Settings', 'Appearance', 'NotificationSettings', 'HelpCenter', 'TermsOfService', 'PrivacyPolicy']);

/**
 * The screen that stays beside `view` as its list, or null when `view` has none. `root` is the view's tab.
 * The desktop sidebar already lists Menu's pages. A half-folded phone has a second half to fill on every page but Home.
 */
export function listBeside(view, root, { desktop = false, folded = false } = {}) {
  if (SETTINGS_PAGES.has(view)) return 'Settings';
  if (desktop) return null;
  return root === 'Menu' || (folded && view !== 'Home' && !hasDetailColumn(view)) ? 'Menu' : null;
}

/** What a list shows beside it before anything is chosen. */
export const previewBeside = list => (list === 'Settings' ? 'Appearance' : 'Profile');

/** Screens whose selected record opens in the second column instead of a sheet. */
export const hasDetailColumn = view => view === 'Transactions' || view === 'Wallet';

/** The record beside the list. An edit form opens over it, so the record stays while it is edited. */
export function columnRecord(sheet) {
  if (sheet?.name === 'tx' || (sheet?.name === 'transaction' && sheet.id)) return { kind: 'tx', id: sheet.id };
  if (sheet?.name === 'cardDetails' || (sheet?.name === 'account' && sheet.id)) return { kind: 'account', id: sheet.id };
  return null;
}

/** The record to show beside a list: the open one, else the last one while it is still listed, else the first. */
export function recordBeside(kind, open, last, rows) {
  if (open) return open;
  const row = (last?.kind === kind && rows.find(item => item.id === last.id)) || rows[0];
  return row ? { kind, id: row.id } : null;
}

/** The sheet to return to when an edit form over a column closes. */
export function sheetAfterEdit(sheet) {
  const record = columnRecord(sheet);
  return record ? { name: record.kind === 'tx' ? 'tx' : 'cardDetails', id: record.id } : null;
}
