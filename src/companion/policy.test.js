import { companionSettings, renderMode } from './policy';
import { savePreferenceScope, readPreferenceScope } from '../lib/ownerPreferences';
import { applyIosInterface } from '../lib/iosInterface';

const running = { visible: true, foreground: true };
test('pauses before allocation when hidden and uses still art when motion is limited', () => {
  expect(renderMode(running)).toBe('live');
  for (const flag of ['lowPower', 'reduced', 'paused', 'saveData']) {
    expect(renderMode({ ...running, [flag]: true })).toBe('still');
    expect(renderMode({ ...running, [flag]: true, suspended: true })).toBe('suspended');
  }
  for (const flag of ['foreground', 'visible']) expect(renderMode({ ...running, [flag]: false })).toBe('suspended');
});
test('legacy defaults, unknown payloads and unrelated accounts do not opt in', () => {
  const prefs = { companionMode: 'studio', companionName: ' Clover\u202e ', companionAccent: 'sea' };
  expect(companionSettings({ companionMode: true, companionName: {}, companionAccent: 'url(x)' }))
    .toEqual({ name: '', enabled: false, paused: false, accent: 'leaf' });
  localStorage.clear();
  savePreferenceScope('one', prefs, []);
  for (const owner of ['two', null, 'one']) {
    const settings = companionSettings(readPreferenceScope({}, owner).prefs);
    expect(settings.enabled).toBe(owner === 'one');
    expect(settings.name).toBe(owner === 'one' ? 'Clover' : '');
  }
  localStorage.clear();
});
test('iOS power mode is ephemeral', () => {
  const root = document.createElement('div');
  applyIosInterface({ lowPower: true }, root);
  expect(root.classList.contains('movo-low-power')).toBe(true);
  applyIosInterface({ lowPower: false }, root);
  expect(root.classList.contains('movo-low-power')).toBe(false);
});
