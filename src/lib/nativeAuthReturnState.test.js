import fs from 'fs';
import path from 'path';
import { viewAfterAuthenticatedSession, safeNativeOAuthStage } from './nativeAuthReturnState';

test.each([
  ['Sign in', 'owner-id', 'Home'],
  ['Sign in', 'same-owner-id', 'Home'],
  ['Home', 'owner-id', 'Home'],
  ['Wallet', 'owner-id', 'Wallet'],
  ['Transactions', 'owner-id', 'Transactions'],
  ['Sign in', null, 'Sign in'],
  ['Sign in', '', 'Sign in'],
])('authenticated session chooses safe destination for %s / %s', (view, userId, expected) => {
  expect(viewAfterAuthenticatedSession(view, userId)).toBe(expected);
});

test.each([
  ['provider', 'OA-PROVIDER'],
  ['no-code', 'OA-NO-CODE'],
  ['exchange', 'OA-EXCHANGE'],
  ['private OAuth error access_token=never-print-me', 'OA-OTHER'],
])('native OAuth diagnostics return fixed non-secret label for %s', (stage, expected) => {
  expect(safeNativeOAuthStage(stage)).toBe(expected);
});

test('both a repeated auth callback and a new login route through the safe destination helper', () => {
  const app = fs.readFileSync(path.join(process.cwd(), 'src/App.js'), 'utf8');
  const apply = app.slice(app.indexOf('const apply=(next,'),app.indexOf('openSession.current=apply;'));
  const fast = apply.indexOf('owner===previous');
  const end = apply.indexOf('return;',fast);
  expect(fast).toBeGreaterThan(0);
  expect(apply.slice(fast,end)).toContain('viewAfterAuthenticatedSession(current,owner)');
  expect(apply.slice(end)).toContain('viewAfterAuthenticatedSession(current,owner)');
});

test('native callback failures show fixed stages without echoing provider details', () => {
  const app = fs.readFileSync(path.join(process.cwd(), 'src/App.js'), 'utf8');
  expect(app).toContain("safeNativeOAuthStage(failure ? 'provider' : 'no-code')");
  expect(app).toContain("safeNativeOAuthStage('exchange')");
  expect(app).not.toContain('setError(failure)');
});
