import React, { useEffect, useMemo, useState } from 'react';
import SeasonalDecor from '../components/SeasonalDecor';
import { ANNOUNCEMENT_TONES, DEFAULTS, REVIEW_BOUNDS, SEASON_IDS, validateConfig } from '../lib/appConfigRules';
import { SEASONS, activeSeason, upcomingHolidays } from '../lib/seasonalThemes';
import { activeAnnouncement } from '../lib/appConfig';
import { dayKey } from '../lib/format';

/*
 * Owner console → App experience (2026-12-04). Changes here reach every MOVO app within about 15 minutes of the next
 * launch or return to the app, with no release: the holiday theme, the Home announcement and the rating request
 * rules. Each card saves on its own and refuses to overwrite a change another owner made meanwhile.
 */
const ERRORS = {
  setting_changed_reload: 'Another owner changed this setting. The latest version is loaded; review it and save again.',
  invalid_dates: 'The end date must be on or after the start date.',
  announcement_body_required: 'Write the message before switching the announcement on.',
};
const pretty = d => (d ? new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
const TONE_NAMES = { info: 'Information', celebrate: 'Celebration', notice: 'Important notice' };
const REVIEW_LABELS = {
  minDays: ['Days since first use', 'Wait at least this many days after someone starts using MOVO.'],
  minActiveDays: ['Days MOVO was opened', 'Count of different days with MOVO open.'],
  minRecords: ['Records saved', 'Only ask people who already use MOVO regularly.'],
  gapDays: ['Days between requests', 'Never ask again sooner than this.'],
  maxPerYear: ['Requests per year', 'Apple allows at most 3; the stores may still show nothing.'],
};

function useSetting(setting) {
  const [draft, setDraft] = useState(setting?.value);
  const [version, setVersion] = useState(setting?.updatedAt || null);
  useEffect(() => { setDraft(setting?.value); setVersion(setting?.updatedAt || null); }, [setting]);
  return [draft, setDraft, version, setVersion];
}

function SaveBar({ dirty, busy, onSave, onReset, status }) {
  return <div className="occ-save-bar">
    <span role="status" aria-live="polite">{status}</span>
    <div>
      <button type="button" className="occ-secondary" disabled={!dirty || busy} onClick={onReset}>Discard</button>
      <button type="button" className="occ-primary" disabled={!dirty || busy} onClick={onSave}>{busy ? 'Saving…' : 'Save and publish'}</button>
    </div>
  </div>;
}

function useSaver(settingKey, request, refresh, version, setVersion) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const save = async value => {
    const checked = validateConfig(settingKey, value);
    if (!checked.ok) { setStatus(ERRORS[checked.error] || 'Check the highlighted values and try again.'); return; }
    setBusy(true); setStatus('');
    try {
      const result = await request({ action: 'config_set', key: settingKey, value: checked.value, expectedUpdatedAt: version });
      setVersion(result.updatedAt);
      setStatus(`Published ${new Date(result.updatedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}. Apps pick it up on their next launch or return.`);
      refresh?.({ quiet: true });
    } catch (e) {
      setStatus(ERRORS[e.message] || 'Not saved. Nothing changed in the app. Try again.');
      if (e.status === 409) refresh?.({ quiet: true });
    } finally { setBusy(false); }
  };
  return { busy, status, setStatus, save };
}

export function SeasonPreview({ id, name = 'Alex', compact = false }) {
  const season = id ? { id, ...SEASONS[id] } : null;
  // Thumbnails show the decoration alone; the full preview is a phone-width Home header.
  if (compact) return <div className="occ-season-preview compact" data-season={id || 'none'}>{season && <SeasonalDecor season={season} aspect="xMidYMid meet" />}</div>;
  return <div className="occ-season-preview" data-season={id || 'none'}>
    {season && <SeasonalDecor season={season} />}
    <span className="occ-season-avatar" aria-hidden="true">{name.slice(0, 1)}</span>
    <div className="occ-season-hello"><small>{season ? season.greeting : 'Good evening'},</small><strong>{name}</strong></div>
  </div>;
}

function HolidayTheme({ setting, request, refresh, today }) {
  const [draft, setDraft, version, setVersion] = useSetting(setting);
  const value = draft || DEFAULTS.seasonal_theme;
  const { busy, status, save } = useSaver('seasonal_theme', request, refresh, version, setVersion);
  const dirty = JSON.stringify(value) !== JSON.stringify(setting?.value);
  const set = patch => setDraft({ ...value, ...patch });
  const live = activeSeason(setting?.value, today);
  const draftLive = activeSeason(value, today);
  const calendar = useMemo(() => upcomingHolidays(today, value.holidays), [today, value.holidays]);
  const shown = value.mode === 'theme' ? value.theme : draftLive?.id || '';
  return <section className="occ-card occ-studio-card">
    <div className="occ-heading"><div><h3>Holiday theme</h3><p>Decorations and a holiday greeting on everyone's Home screen. People can turn them off in Settings → Appearance.</p></div>
      <span className={'occ-tag ' + (live ? 'occ-good' : '')}>{live ? `Live: ${live.name}` : 'Not showing today'}</span></div>
    <div className="occ-segmented occ-mode" role="radiogroup" aria-label="Holiday theme mode">
      {[['off', 'Off'], ['auto', 'Holiday calendar'], ['theme', 'Choose a theme']].map(([id, label]) =>
        <button key={id} type="button" role="radio" aria-checked={value.mode === id} className={value.mode === id ? 'selected' : ''} onClick={() => set({ mode: id })}>{label}</button>)}
    </div>
    {value.mode === 'theme' && <div className="occ-theme-grid" role="radiogroup" aria-label="Theme">
      {SEASON_IDS.map(id => <button type="button" key={id} role="radio" aria-checked={value.theme === id} className={'occ-theme-option' + (value.theme === id ? ' selected' : '')} onClick={() => set({ theme: id })}>
        <SeasonPreview id={id} compact /><span>{SEASONS[id].name}<small>{SEASONS[id].greeting}</small></span>
      </button>)}
    </div>}
    {value.mode === 'auto' && <>
      <p className="occ-chart-note">MOVO switches themes by itself on these holidays. Untick any you do not want to celebrate.</p>
      <div className="occ-holiday-list">{calendar.map(h => <label key={h.id} className="occ-check occ-holiday">
        <input type="checkbox" checked={value.holidays.includes(h.id)} onChange={e => set({ holidays: e.target.checked ? [...value.holidays, h.id] : value.holidays.filter(x => x !== h.id) })} />
        <span><strong>{h.name}</strong><small>{h.start ? `${h.now ? 'Now · ' : ''}${pretty(h.start)} – ${pretty(h.end)}` : 'No date listed'}</small></span>
      </label>)}
        {SEASON_IDS.filter(id => !value.holidays.includes(id)).map(id => <label key={id} className="occ-check occ-holiday off">
          <input type="checkbox" checked={false} onChange={() => set({ holidays: [...value.holidays, id] })} />
          <span><strong>{SEASONS[id].name}</strong><small>Not celebrated</small></span>
        </label>)}
      </div>
      <p className="occ-chart-note">Lunar New Year, Eid al-Fitr and Diwali dates are the commonly published ones; set exact dates with “Choose a theme” if your region differs.</p>
    </>}
    {value.mode !== 'off' && <div className="occ-grant-fields">
      <label>Show from (optional)<input type="date" value={value.startsOn} onChange={e => set({ startsOn: e.target.value })} /></label>
      <label>Show until (optional)<input type="date" value={value.endsOn} min={value.startsOn || undefined} onChange={e => set({ endsOn: e.target.value })} /></label>
    </div>}
    <div className="occ-preview-wrap"><span className="occ-preview-label">Preview of Home {value.mode === 'auto' ? 'today' : ''}</span><SeasonPreview id={value.mode === 'off' ? '' : shown} /></div>
    <SaveBar dirty={dirty} busy={busy} status={status} onSave={() => save(value)} onReset={() => setDraft(setting?.value)} />
  </section>;
}

function Announcement({ setting, request, refresh, today }) {
  const [draft, setDraft, version, setVersion] = useSetting(setting);
  const value = draft || DEFAULTS.announcement;
  const { busy, status, save } = useSaver('announcement', request, refresh, version, setVersion);
  const dirty = JSON.stringify(value) !== JSON.stringify(setting?.value);
  const set = patch => setDraft({ ...value, ...patch });
  const live = activeAnnouncement({ announcement: setting?.value, versions: {} }, today);
  return <section className="occ-card occ-studio-card">
    <div className="occ-heading"><div><h3>Home announcement</h3><p>One message card at the top of Home. People can dismiss it; saving a new version shows it again.</p></div>
      <span className={'occ-tag ' + (live ? 'occ-good' : '')}>{live ? 'Live' : 'Off'}</span></div>
    <label className="occ-check"><input type="checkbox" checked={value.enabled} onChange={e => set({ enabled: e.target.checked })} /> Show this announcement</label>
    <label>Title (optional)<input value={value.title} maxLength={60} onChange={e => set({ title: e.target.value })} placeholder="New in MOVO" /><small className="occ-counter">{value.title.length}/60</small></label>
    <label>Message<textarea value={value.body} maxLength={240} rows={3} onChange={e => set({ body: e.target.value })} placeholder="Spending limits now work by day, week, month or year." /><small className="occ-counter">{value.body.length}/240 · shown exactly as written in every language</small></label>
    <div className="occ-grant-fields occ-three">
      <label>Style<select value={value.tone} onChange={e => set({ tone: e.target.value })}>{ANNOUNCEMENT_TONES.map(t => <option key={t} value={t}>{TONE_NAMES[t]}</option>)}</select></label>
      <label>From (optional)<input type="date" value={value.startsOn} onChange={e => set({ startsOn: e.target.value })} /></label>
      <label>Until (optional)<input type="date" value={value.endsOn} min={value.startsOn || undefined} onChange={e => set({ endsOn: e.target.value })} /></label>
    </div>
    <div className="occ-preview-wrap"><span className="occ-preview-label">Preview</span>
      <div className={`occ-announcement-preview tone-${value.tone}`} dir="auto"><span aria-hidden="true">{value.tone === 'celebrate' ? '🎁' : value.tone === 'notice' ? 'ℹ' : '✦'}</span><div>{value.title && <strong>{value.title}</strong>}<p>{value.body || 'Your message appears here.'}</p></div><span aria-hidden="true">✕</span></div>
    </div>
    <SaveBar dirty={dirty} busy={busy} status={status} onSave={() => save({ ...value, title: value.title.trim(), body: value.body.trim() })} onReset={() => setDraft(setting?.value)} />
  </section>;
}

function ReviewPrompt({ setting, request, refresh }) {
  const [draft, setDraft, version, setVersion] = useSetting(setting);
  const value = draft || DEFAULTS.review_prompt;
  const { busy, status, save } = useSaver('review_prompt', request, refresh, version, setVersion);
  const dirty = JSON.stringify(value) !== JSON.stringify(setting?.value);
  const set = patch => setDraft({ ...value, ...patch });
  return <section className="occ-card occ-studio-card">
    <div className="occ-heading"><div><h3>Rate MOVO request</h3><p>When the iPhone and Android apps ask the store's own rating dialog to appear, right after someone saves a record. The stores decide whether it actually shows.</p></div>
      <span className={'occ-tag ' + (setting?.value?.enabled ? 'occ-good' : '')}>{setting?.value?.enabled ? 'On' : 'Off'}</span></div>
    <label className="occ-check"><input type="checkbox" checked={value.enabled} onChange={e => set({ enabled: e.target.checked })} /> Ask for ratings in the phone apps</label>
    <div className="occ-review-grid">{Object.entries(REVIEW_BOUNDS).map(([field, [min, max]]) => <label key={field}>
      {REVIEW_LABELS[field][0]}
      <input type="number" inputMode="numeric" min={min} max={max} step={1} value={value[field]} disabled={!value.enabled}
        onChange={e => set({ [field]: e.target.value === '' ? '' : Math.round(Number(e.target.value)) })} />
      <small className="occ-counter">{REVIEW_LABELS[field][1]} ({min}–{max})</small>
    </label>)}</div>
    <SaveBar dirty={dirty} busy={busy} status={status} onSave={() => save(value)} onReset={() => setDraft(setting?.value)} />
  </section>;
}

export default function OwnerExperience({ payload, request, refresh }) {
  const today = dayKey(new Date());
  const settings = payload?.settings;
  if (!settings) return <section className="occ-card"><p role="status">Loading app settings…</p></section>;
  return <div className="occ-studio">
    {payload.status === 'unavailable' && <div className="occ-alert" role="alert">App settings storage is not available yet: apply migration 20261204090000_owner_app_studio.sql, then refresh. Defaults are shown and nothing can be saved.</div>}
    <HolidayTheme setting={settings.seasonal_theme} request={request} refresh={refresh} today={today} />
    <Announcement setting={settings.announcement} request={request} refresh={refresh} today={today} />
    <ReviewPrompt setting={settings.review_prompt} request={request} refresh={refresh} />
  </div>;
}
