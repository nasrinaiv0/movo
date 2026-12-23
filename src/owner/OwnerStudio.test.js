import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import OwnerExperience, { SeasonPreview } from './OwnerExperience';
import OwnerStores from './OwnerStores';
import OwnerSettings from './OwnerSettings';
import OwnerWorkBoard from './OwnerWorkBoard';
import SeasonalDecor from '../components/SeasonalDecor';
import { DEFAULTS } from '../lib/appConfigRules';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let mounted = [];
function render(ui) {
  const node = document.createElement('div'); document.body.appendChild(node);
  const root = createRoot(node); act(() => root.render(ui));
  mounted.push(() => { act(() => root.unmount()); node.remove(); });
  return node;
}
afterEach(() => { mounted.forEach(f => f()); mounted = []; });
const click = el => act(() => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const type = (el, value) => act(() => {
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
});
const button = (node, text) => [...node.querySelectorAll('button')].find(b => b.textContent.trim() === text);
const settings = () => Object.fromEntries(['seasonal_theme', 'announcement', 'review_prompt', 'loading_screen'].map(k => [k, { value: DEFAULTS[k], updatedAt: null }]));

test('editing a queued task takes keyboard focus to the form and Cancel returns to that task', () => {
  const items = ['First task', 'Second task'].map((title, id) => ({
    id, title, status: 'pending', priority: 'medium', notes: '', updated_at: '2026-12-01T00:00:00Z',
  }));
  const node = render(<OwnerWorkBoard area="support" items={items} />);
  const edit = node.querySelectorAll('article button')[1];
  edit.focus();
  click(edit);
  const title = node.querySelector('form h3');
  expect(document.activeElement).toBe(title);
  expect(title.parentElement.textContent).toContain('Second task');
  click(button(node, 'Cancel'));
  expect(node.querySelector('form')).toBeNull();
  expect(document.activeElement).toBe(edit);
});

test('editing store history focuses the correction form for the chosen entry', () => {
  const rows = [{id: 'one', day: '2026-10-15', platform: 'apple', downloads: 52}];
  const node = render(<OwnerStores payload={{status: 'ready', rows}} />);
  const edit = button(node, 'Edit');
  edit.focus();
  click(edit);
  const heading = node.querySelector('.occ-store-form').closest('section').querySelector('h3');
  expect(document.activeElement).toBe(heading);
  expect(heading.textContent).toBe('Correct an entry');
  expect(node.querySelector('input[type=date]').value).toBe('2026-10-15');
});

test('holiday decorations are decorative only', () => {
  const node = render(<SeasonalDecor season={{ id: 'christmas' }} />);
  const svg = node.querySelector('svg.season-decor');
  expect(svg.getAttribute('aria-hidden')).toBe('true');
  expect(svg.getAttribute('data-season')).toBe('christmas');
  expect(render(<SeasonalDecor season={null} />).innerHTML).toBe('');
});

test('App experience: choose a holiday theme with a preview and publish it', async () => {
  const request = jest.fn().mockResolvedValue({ ok: true, updatedAt: '2026-12-04T03:00:00.000Z', value: {} });
  const refresh = jest.fn();
  const node = render(<OwnerExperience payload={{ status: 'ready', settings: settings() }} request={request} refresh={refresh} />);
  expect(node.textContent).toContain('Not showing today');
  click([...node.querySelectorAll('[role=radio]')].find(b => b.textContent === 'Choose a theme'));
  click([...node.querySelectorAll('.occ-theme-option')].find(b => b.textContent.includes('Lunar New Year')));
  expect(node.querySelector('#owner-holiday-theme .occ-preview-wrap [data-season]').getAttribute('data-season')).toBe('lunar_new_year');
  await act(async () => { button(node.querySelector('#owner-holiday-theme'), 'Save and publish').click(); });
  expect(request).toHaveBeenCalledWith({ action: 'config_set', key: 'seasonal_theme', expectedUpdatedAt: null,
    value: { mode: 'theme', theme: 'lunar_new_year', startsOn: '', endsOn: '', holidays: DEFAULTS.seasonal_theme.holidays } });
  expect(node.textContent).toContain('Published');
  expect(refresh).toHaveBeenCalled();
});

test('App experience: an announcement needs a message, and a conflicting save is reported', async () => {
  const request = jest.fn().mockRejectedValue(Object.assign(new Error('setting_changed_reload'), { status: 409 }));
  const node = render(<OwnerExperience payload={{ status: 'ready', settings: settings() }} request={request} refresh={jest.fn()} />);
  const card = [...node.querySelectorAll('.occ-studio-card')].find(c => c.querySelector('h3').textContent === 'Home announcement');
  click(card.querySelector('input[type=checkbox]'));
  await act(async () => { button(card, 'Save and publish').click(); });
  expect(request).not.toHaveBeenCalled();
  expect(card.textContent).toContain('Write the message');
  type(card.querySelector('textarea'), 'Spending limits now work by week.');
  expect(card.querySelector('.occ-announcement-preview').textContent).toContain('Spending limits now work by week.');
  await act(async () => { button(card, 'Save and publish').click(); });
  expect(request).toHaveBeenCalledWith(expect.objectContaining({ key: 'announcement', value: expect.objectContaining({ enabled: true, body: 'Spending limits now work by week.' }) }));
  expect(card.textContent).toContain('Another owner changed this setting');
});

test('App experience: design the loading screen with a live preview and publish it', async () => {
  const request = jest.fn().mockResolvedValue({ ok: true, updatedAt: '2026-12-04T03:00:00.000Z', value: {} });
  const node = render(<OwnerExperience payload={{ status: 'ready', settings: settings() }} request={request} refresh={jest.fn()} />);
  const card = [...node.querySelectorAll('.occ-studio-card')].find(c => c.querySelector('h3').textContent === 'Loading screen');
  expect(card.textContent).toContain('Standard screen');
  const preview = () => card.querySelector('.occ-splash-preview');
  expect(preview().textContent).toContain('MOVO');
  expect(card.querySelector('input[placeholder="MOVO"]').disabled).toBe(true);
  click(card.querySelector('input[type=checkbox]'));
  type(card.querySelector('input[placeholder="MOVO"]'), 'MOVO Holidays');
  type(card.querySelector('input[maxlength="80"]'), 'Happy holidays from the MOVO team');
  click([...card.querySelectorAll('.occ-palette')].find(b => b.textContent.includes('Midnight')));
  expect(preview().textContent).toContain('MOVO Holidays');
  expect(preview().textContent).toContain('Happy holidays from the MOVO team');
  expect(preview().style.getPropertyValue('--mv-splash-bg')).toBe('#0e1630');
  type(card.querySelector('.occ-preview-select select'), 'christmas');
  expect(preview().getAttribute('data-season')).toBe('christmas');
  expect(preview().querySelector('svg.season-decor')).toBeNull();
  expect(preview().querySelectorAll('svg')).toHaveLength(1);
  expect(preview().textContent).toContain('Merry Christmas');
  expect(preview().textContent).not.toContain('MOVO Holidays');
  type(card.querySelector('.occ-preview-select select'), 'none');
  expect(preview().getAttribute('data-season')).toBe('none');
  expect(preview().textContent).toContain('MOVO Holidays');
  type(card.querySelector('.occ-preview-select select'), 'christmas');
  await act(async () => { button(card, 'Save and publish').click(); });
  expect(request).toHaveBeenCalledWith({ action: 'config_set', key: 'loading_screen', expectedUpdatedAt: null,
    value: { enabled: true, title: 'MOVO Holidays', tagline: 'Happy holidays from the MOVO team', palette: 'midnight', holiday: true, startsOn: '', endsOn: '' } });
  expect(card.textContent).toContain('Published');
});

test('publishing hats preserves a loading screen draft through the settings refresh', async () => {
  const value = settings();
  const request = jest.fn().mockResolvedValue({ updatedAt: '2026-12-10T03:00:00.000Z' });
  function Fixture() {
    const [current, setCurrent] = React.useState(value);
    const refresh = () => setCurrent({ ...settings(), seasonal_theme: {
      value: { ...DEFAULTS.seasonal_theme, christmasBonnets: true }, updatedAt: '2026-12-10T03:00:00.000Z',
    } });
    return <OwnerExperience payload={{ status: 'ready', settings: current }} request={request} refresh={refresh} />;
  }
  const node = render(<Fixture />);
  const loading = node.querySelector('#owner-loading-screen');
  const holiday = node.querySelector('#owner-holiday-theme');
  click(loading.querySelector('input[type=checkbox]'));
  type(loading.querySelector('input[placeholder="MOVO"]'), 'Winter MOVO');
  click(holiday.querySelector('.occ-bonnet-toggle input'));
  await act(async () => { button(holiday, 'Save and publish').click(); });
  expect(loading.querySelector('input[placeholder="MOVO"]').value).toBe('Winter MOVO');
  expect(holiday.querySelector('.occ-bonnet-toggle input').checked).toBe(true);
});

test('Downloads & reviews: summary with changes, validated entry form and history', async () => {
  const rows = [
    { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', platform: 'apple', day: '2026-12-03', downloads: 1500, rating: 4.8, ratings: 320, reviews: 90, note: '' },
    { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', platform: 'apple', day: '2026-11-26', downloads: 1200, rating: 4.7, ratings: 300, reviews: 80, note: 'first' },
  ];
  const request = jest.fn().mockResolvedValue({ ok: true });
  const node = render(<OwnerStores payload={{ status: 'ready', rows }} request={request} refresh={jest.fn()} />);
  expect(node.querySelector('.occ-store-summary').textContent).toContain('1,500');
  expect(node.querySelector('.occ-store-summary').textContent).toContain('+300 vs last entry');
  expect(node.querySelector('.occ-store-trend svg')).not.toBeNull();
  const form = node.querySelector('form.occ-store-form');
  const submit = form.querySelector('button[type=submit]');
  expect(submit.disabled).toBe(true); // no figures yet
  type(form.querySelectorAll('input[type=number]')[1], '6');
  expect(submit.disabled).toBe(true); // rating above 5
  type(form.querySelectorAll('input[type=number]')[1], '4.9');
  type(form.querySelector('select'), 'google');
  await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  expect(request).toHaveBeenCalledWith(expect.objectContaining({ action: 'store_metric_save', platform: 'google', rating: 4.9, downloads: null }));
  expect(node.querySelectorAll('tbody tr')).toHaveLength(2);
});

test('Owner Settings: reorder and hide Overview cards, then save', async () => {
  const request = jest.fn(async ({ value }) => ({ ok: true, value, updatedAt: '2026-12-04T03:00:00Z' }));
  const onSaved = jest.fn();
  const node = render(<OwnerSettings setting={{ value: DEFAULTS.owner_dashboard, updatedAt: null }} request={request} onSaved={onSaved} />);
  click(node.querySelector('[aria-label="Move Daily activity up"]'));
  click([...node.querySelectorAll('.occ-card-order input')].find(i => i.closest('li').textContent.includes('Capture channels')));
  type(node.querySelectorAll('select')[1], '5');
  await act(async () => { button(node, 'Save settings').click(); });
  expect(request).toHaveBeenCalledWith({ action: 'config_set', key: 'owner_dashboard', expectedUpdatedAt: null,
    value: { cards: ['activity', 'kpis', 'plans', 'signups', 'stores'], landing: 'overview', refreshMinutes: 5 } });
  expect(onSaved).toHaveBeenCalled();
});

test('profile ornaments preview and save separately from the classic Aries hat', async () => {
  const request = jest.fn().mockResolvedValue({ ok: true, updatedAt: '2026-12-05T03:00:00.000Z' });
  const node = render(<OwnerExperience payload={{ status: 'ready', settings: settings() }} request={request} refresh={jest.fn()} />);
  const card = node.querySelector('#owner-holiday-theme');
  const toggle = card.querySelector('.occ-profile-toggle input');
  const preview = () => card.querySelector('[data-profile-holiday]');
  expect(toggle.checked).toBe(false);
  click(toggle);
  expect(preview()).toBeNull();
  click(button(card, 'Choose a theme'));
  for (const option of card.querySelectorAll('.occ-theme-option')) {
    click(option);
    expect(preview().dataset.profileHoliday).toBe(option.querySelector('[data-season]').dataset.season);
    expect(preview().getAttribute('aria-hidden')).toBe('true');
  }
  expect(card.querySelector('.occ-bonnet-toggle input').checked).toBe(false);
  await act(async () => { button(card, 'Save and publish').click(); });
  expect(request).toHaveBeenCalledWith(expect.objectContaining({ key:'seasonal_theme', value:expect.objectContaining({profileDecorations:true}) }));
  click(toggle);
  expect(preview()).toBeNull();
});

test('Owner can preview and save Christmas bonnets independently of the holiday mode', async () => {
  const request = jest.fn().mockResolvedValue({ ok: true, updatedAt: '2026-12-05T03:00:00.000Z' });
  const node = render(<OwnerExperience payload={{ status: 'ready', settings: settings() }} request={request} refresh={jest.fn()} />);
  const card = node.querySelector('#owner-holiday-theme');
  const checkbox = card.querySelector('input[type=checkbox]');
  expect(checkbox.checked).toBe(false);
  expect(card.querySelector('[data-christmas-bonnet]')).toBeNull();
  click(checkbox);
  expect(card.querySelector('[data-christmas-bonnet]')).not.toBeNull();
  expect(card.textContent).toContain('Live: bonnets disabled');
  expect(card.textContent).toContain('Preview: enabled. Save to apply.');
  await act(async () => { button(card, 'Save and publish').click(); });
  expect(request).toHaveBeenCalledWith({ action: 'config_set', key: 'seasonal_theme', expectedUpdatedAt: null,
    value: { ...DEFAULTS.seasonal_theme, christmasBonnets: true } });
  click(checkbox);
  expect(card.querySelector('[data-christmas-bonnet]')).toBeNull();
});

test('costumes can be previewed, discarded and independently saved without changing snow or older phones', async () => {
  const request = jest.fn().mockResolvedValue({ ok:true, updatedAt: '2026-12-13T05:00:00.000Z' });
  const values = settings();
  const initial = { ...DEFAULTS.seasonal_theme, mode: 'theme', theme: 'halloween', snow: true, christmasBonnets: false };
  const version = '2026-12-13T04:00:00.000Z';
  values.seasonal_theme = { value: initial, updatedAt: version };
  const node = render(<OwnerExperience payload={{ status:'ready', settings: values }} request={request} refresh={jest.fn()} />);
  const card = node.querySelector('#owner-holiday-theme');
  const witch = card.querySelector('input[data-costume-choice="halloween"]');
  expect(!!witch).toBe(true);
  expect(card.querySelectorAll('input[data-costume-choice]')).toHaveLength(7);
  click(witch);
  expect(card.querySelector('[data-costume-preview] [data-mascot-costume="halloween"]')).not.toBeNull();
  expect(request).not.toHaveBeenCalled();
  click(button(card, 'Discard'));
  expect(witch.checked).toBe(false);
  expect(card.querySelector('[data-costume-preview] [data-mascot-costume]')).toBeNull();
  click(witch);
  click(card.querySelector('input[data-costume-choice="eid"]'));
  await act(async () => button(card, 'Save and publish').click());
  expect(request).toHaveBeenCalledWith({ action: 'config_set', key: 'seasonal_theme', expectedUpdatedAt: version,
    value: { ...initial, mascotCostumes: ['eid', 'halloween'] } });
});

test('the owner can turn the fireworks behind the app icon off and on again', async () => {
  const request = jest.fn().mockResolvedValue({ ok: true, updatedAt: '2026-12-23T05:00:00.000Z' });
  const node = render(<OwnerExperience payload={{ status: 'ready', settings: settings() }} request={request} refresh={jest.fn()} />);
  const card = node.querySelector('#owner-holiday-theme');
  const toggle = card.querySelector('.occ-icon-toggle input');
  const picture = () => card.querySelector('.occ-icon-toggle img').getAttribute('src');
  expect(toggle.checked).toBe(true);
  expect(picture()).toBe('/icon-192.png');
  click(toggle);
  expect(picture()).toBe('/shadow/color-plain.png');
  await act(async () => { button(card, 'Save and publish').click(); });
  expect(request).toHaveBeenLastCalledWith({ action: 'config_set', key: 'seasonal_theme', expectedUpdatedAt: null,
    value: { ...DEFAULTS.seasonal_theme, iconFireworks: false } });
  click(toggle);
  await act(async () => { button(card, 'Save and publish').click(); });
  expect(request.mock.calls.at(-1)[0].value.iconFireworks).toBe(true);
});

test('Home preview keeps the regular greeting and no holiday art for every theme', () => {
  for (const id of DEFAULTS.seasonal_theme.holidays) {
    const preview = render(<SeasonPreview id={id} />);
    expect(preview.querySelector('.home-glimmer, .season-decor')).toBeNull();
    expect(preview.querySelector('.occ-season-hello small').textContent).toBe('Good evening,');
    expect(preview.querySelector('.sd-swing, .sd-near')).toBeNull();
  }
  expect(render(<SeasonPreview />).querySelector('.home-glimmer')).toBeNull();
});
