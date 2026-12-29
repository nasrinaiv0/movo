import { maskEmail, profileDisplayName } from './emailPrivacy';
test('hides most characters without exposing the full identity', () => {
  expect(maskEmail('nasrin.abubakar@gmail.com')).toBe('na••••@g••••.com');
  expect(maskEmail('a@example.org')).toBe('a••••@e••••.org');
  expect(maskEmail('')).toBe('••••');
  expect(maskEmail('invalid address')).toBe('••••');
});
test('never changes the original authentication address', () => {
  const full = 'test.user+alias@example.com';
  expect(maskEmail(full)).not.toBe(full);
  expect(full).toBe('test.user+alias@example.com');
});

test('the display name never defaults to an email prefix or an Apple relay ID', () => {
  const email = 'example123@privaterelay.appleid.com';
  expect(profileDisplayName('', { email })).toBe('');
  expect(profileDisplayName('', { email, user_metadata: { full_name: email } })).toBe('');
  expect(profileDisplayName('', { email, user_metadata: { full_name: 'example123' } })).toBe('');
  expect(profileDisplayName('', { email, user_metadata: { full_name: 'Robin Lee' } })).toBe('Robin Lee');
  expect(profileDisplayName('Robin', { email })).toBe('Robin');
});
