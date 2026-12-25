import React, { useEffect, useMemo, useRef, useState } from 'react';
import ProfileDecoration from '../components/ProfileDecoration';
import SeasonalDecor from '../components/SeasonalDecor';
import AriesMascot from '../components/AriesMascot';
import { ChristmasBonnetContext, CostumeSample } from '../components/ChristmasBonnet';
import { activeMascotCostume } from '../lib/christmasBonnet';
import LoadingScreen from '../components/LoadingScreen';
import { ANNOUNCEMENT_TONES, DEFAULTS, LOADING_PALETTES as PALETTE_IDS, REVIEW_BOUNDS, SEASON_IDS, validateConfig } from '../lib/appConfigRules';
import { LoadingMark } from '../components/MovoLogo';
import { DEFAULT_TAGLINE, DEFAULT_TITLE, LOADING_PALETTES, launchSeason, loadingScreenFor, splashStyle } from '../lib/loadingScreen';
import { SEASONS, activeSeason, upcomingHolidays } from '../lib/seasonalThemes';
import { activeAnnouncement } from '../lib/appConfig';
import { ANNOUNCEMENT_POSE } from '../lib/updateNotices';
import { dayKey } from '../lib/format';
import { APP_ICONS, iconFireworksOn, iconPicture } from '../lib/appIcons';
import OwnerWebRelease from './OwnerWebRelease';
import { usePillGlide } from '../lib/pillGlide';

/*
 * Owner console → App experience (2026-12-04). Changes here reach every MOVO app within about 15 minutes of the next
 * launch or return to the app, with no release: the holiday theme, the loading screen, the announcement and the
 * rating request rules. Each card saves on its own and refuses to overwrite a change another owner made meanwhile.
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
  const previous = useRef(setting);
  useEffect(() => {
    const prior = previous.current;
    previous.current = setting;
    if (prior?.updatedAt === setting?.updatedAt && JSON.stringify(prior?.value) === JSON.stringify(setting?.value)) return;
    setDraft(setting?.value);
    setVersion(setting?.updatedAt || null);
  }, [setting]);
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

export function SeasonPreview({ profileDecorations = false, id, name = 'Alex', compact = false }) {
  const season = id ? { id, ...SEASONS[id] } : null;
  // Thumbnails show the decoration alone; the full preview is a phone-width Home header.
  if (compact) return <div className="occ-season-preview compact" data-season={id || 'none'}>{season && <SeasonalDecor season={season} aspect="xMidYMid meet" flat />}</div>;
  return <div className="occ-season-preview" data-season={id || 'none'}>
    <span className="occ-season-avatar" aria-hidden="true">{name.slice(0, 1)}{profileDecorations && <ProfileDecoration id={id} />}</span>
    <div className="occ-season-hello"><small>Good evening,</small><strong>{name}</strong></div>
  </div>;
}

const COSTUME_NAMES = {
  christmas: 'Holly bonnet', new_year: 'Star crown', lunar_new_year: 'Lantern cap',
  valentines: 'Heart bow', eid: 'Crescent crown', halloween: 'Witch hat', diwali: 'Marigold wreath',
};

function CostumeCalendar({ value, set, published, live, draftLive, disabled }) {
  const selected = value.mascotCostumes || [];
  const preview = activeMascotCostume(value, draftLive);
  const current = activeMascotCostume(published, live);
  const pick = (id, checked) => {
    const next = SEASON_IDS.filter(key => key === id ? checked : selected.includes(key));
    set({ mascotCostumes: !next.length && !published?.mascotCostumes ? undefined : next });
  };
  return <fieldset className="occ-costumes" disabled={disabled}>
    <legend>Mascot costumes</legend>
    <label className="occ-check occ-bonnet-toggle" id="owner-mascot-hats">
      <input type="checkbox" checked={value.christmasBonnets === true} onChange={e => set({ christmasBonnets: e.target.checked })} />
      Christmas hat on classic Aries
    </label>
    <p className="occ-evergreen"><strong>{published?.christmasBonnets ? 'Live: bonnets enabled' : 'Live: bonnets disabled'}</strong>
      {Boolean(value.christmasBonnets) !== Boolean(published?.christmasBonnets) &&
        (value.christmasBonnets ? ' Preview: enabled. Save to apply.' : ' Preview: disabled. Save to apply.')}
      {' '}This switch works year-round, including on older versions with bonnets. A scheduled costume takes its place during that holiday.</p>
    <strong className="occ-costume-label">Follow the holiday theme</strong>
    <p id="occ-costume-help">Select the looks to show when each holiday is active. Dates follow the holiday mode above.</p>
    <div className="occ-costume-grid">
      {SEASON_IDS.map(id => <label key={id} className={'occ-check occ-costume-choice' + (selected.includes(id) ? ' selected' : '')}>
        <CostumeSample id={id} />
        <span><strong>{SEASONS[id].name}</strong><small>{COSTUME_NAMES[id]}</small></span>
        <input data-costume-choice={id} aria-describedby="occ-costume-help" type="checkbox" checked={selected.includes(id)}
          onChange={e => pick(id, e.target.checked)} />
      </label>)}
    </div>
    <div className="occ-bonnet-preview occ-costume-today" data-costume-preview="">
      <ChristmasBonnetContext.Provider value={preview}><AriesMascot animated={false} size={84} /></ChristmasBonnetContext.Provider>
      <span aria-live="polite"><strong>Today’s preview · {COSTUME_NAMES[preview] || 'No costume'}</strong>
        <small>Published · {COSTUME_NAMES[current] || 'No costume'}</small></span>
    </div>
    <p>These styles need a compatible app version. After that, changes arrive on launch, reconnect or refresh. People can turn them off in Appearance.</p>
  </fieldset>;
}

function HolidayTheme({ setting, request, refresh, today }) {
  const [draft, setDraft, version, setVersion] = useSetting(setting);
  const value = draft || DEFAULTS.seasonal_theme;
  const modeRow = usePillGlide(value.mode);
  const { busy, status, save } = useSaver('seasonal_theme', request, refresh, version, setVersion);
  const dirty = JSON.stringify(value) !== JSON.stringify(setting?.value);
  const set = patch => setDraft({ ...value, ...patch });
  const live = activeSeason(setting?.value, today);
  const draftLive = activeSeason(value, today);
  const calendar = useMemo(() => upcomingHolidays(today, value.holidays), [today, value.holidays]);
  const shown = value.mode === 'theme' ? value.theme : draftLive?.id || '';
  return <section className="occ-card occ-studio-card" id="owner-holiday-theme">
    <div className="occ-heading"><div><h3>Holiday theme</h3><p>Choose holiday artwork for the loading screen, classic Aries and Home profile photos.</p></div>
      <span className={'occ-tag ' + (live ? 'occ-good' : '')}>{live ? `Live: ${live.name}` : 'Not showing today'}</span></div>
    <div className="occ-segmented occ-mode" ref={modeRow} role="radiogroup" aria-label="Holiday theme mode">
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
    <CostumeCalendar value={value} set={set} published={setting?.value} live={live} draftLive={draftLive} disabled={busy} />
    <label className="occ-check occ-snow-toggle"><input type="checkbox" checked={value.snow === true} onChange={e => set({ snow: e.target.checked })} /> Falling snow on Home and other pages</label>
    <p className="occ-chart-note">{setting?.value?.snow === true ? 'Live: snow is falling' : 'Live: no snow'}. Snow stays off with automatic seasonal scenery and reduced motion. People can turn it off in Settings.</p>
    <label className="occ-check occ-icon-toggle">
      <input type="checkbox" checked={iconFireworksOn(value)} onChange={e => set({ iconFireworks: e.target.checked })} />
      <img src={iconPicture(APP_ICONS[0], iconFireworksOn(value))} alt="" width="40" height="40" />
      Fireworks behind the app icon
    </label>
    <p className="occ-chart-note">{iconFireworksOn(setting?.value) ? 'Live: fireworks' : 'Live: plain icon'}. The website follows at the next launch or return, within about 15 minutes. Apple and Google do not let an app change its own icon silently, so phones ask once in the middle of the screen, keep the offer in Notifications, and each person switches with one tap. The watch and store pictures change with an app update.</p>
    <label className="occ-check occ-profile-toggle">
      <input type="checkbox" checked={value.profileDecorations === true} onChange={e => set({ profileDecorations: e.target.checked })} />
      Holiday decorations on Home profile photos
    </label>
    <p className="occ-chart-note">The corner decoration follows the active holiday and each person’s holiday setting. The preview uses a sample initial.</p>
    <div className="occ-preview-wrap"><span className="occ-preview-label">Preview of Home {value.mode === 'auto' ? 'today' : ''}</span><SeasonPreview profileDecorations={value.profileDecorations} id={value.mode === 'off' ? '' : shown} /></div>
    <SaveBar dirty={dirty} busy={busy} status={status} onSave={() => save(value)} onReset={() => setDraft(setting?.value)} />
  </section>;
}

export function SplashPreview({ value, season }) {
  const colors = value.enabled ? LOADING_PALETTES[value.palette]?.colors : null;
  const christmas = season?.id === 'christmas';
  return <div className={'occ-splash-preview' + (colors ? '' : ' system')} data-palette={colors ? 'owner' : undefined} style={splashStyle(colors)} data-season={season?.id || 'none'}>
    {season && !christmas && <SeasonalDecor season={season} className="occ-splash-decor" viewBox="200 0 200 100" aspect="xMidYMin meet" />}
    <LoadingMark size={64} />
    <strong>{christmas ? DEFAULT_TITLE : ((value.enabled && value.title.trim()) || DEFAULT_TITLE)}</strong>
    <small>{christmas ? 'Merry Christmas' : ((value.enabled && value.tagline.trim()) || DEFAULT_TAGLINE)}</small>
  </div>;
}

function LoadingScreenSettings({ setting, holidaySetting, request, refresh, today }) {
  const [draft, setDraft, version, setVersion] = useSetting(setting);
  const value = draft || DEFAULTS.loading_screen;
  const { busy, status, save } = useSaver('loading_screen', request, refresh, version, setVersion);
  const dirty = JSON.stringify(value) !== JSON.stringify(setting?.value);
  const set = patch => setDraft({ ...value, ...patch });
  const [previewSeason, setPreviewSeason] = useState('today');
  const [previewTheme, setPreviewTheme] = useState('light');
  const [previewOpen, setPreviewOpen] = useState(false);
  const dialog = useRef(null);
  const published = loadingScreenFor({ loading_screen: setting?.value, seasonal_theme: holidaySetting?.value }, today);
  const todaySeason = launchSeason(value, holidaySetting?.value, today);
  const season = !value.enabled || !value.holiday || previewSeason === 'none' ? null
    : previewSeason === 'today' ? todaySeason : { id: previewSeason, ...SEASONS[previewSeason] };
  const screen = value.enabled ? {
    title: value.title.trim() || DEFAULT_TITLE, tagline: value.tagline.trim() || DEFAULT_TAGLINE,
    colors: LOADING_PALETTES[value.palette]?.colors, season,
  } : null;
  return <section className="occ-card occ-studio-card" id="owner-loading-screen">
    <div className="occ-heading"><div><h3>Loading screen</h3><p>What everyone sees while MOVO opens. MOVO saves the screen on each device for offline launches.</p></div>
      <span className={'occ-tag ' + (published ? 'occ-good' : '')}>{published?.season?.name || (published ? 'On today' : 'Standard screen')}</span></div>
    <label className="occ-check"><input type="checkbox" checked={value.enabled} onChange={e => set({ enabled: e.target.checked })} /> Use a custom loading screen</label>
    <div className="occ-splash-layout">
      <div className="occ-studio-fields">
        <label>Name line<input value={value.title} maxLength={24} disabled={!value.enabled} onChange={e => set({ title: e.target.value })} placeholder={DEFAULT_TITLE} /><small className="occ-counter">{value.title.length}/24 · empty shows {DEFAULT_TITLE}</small></label>
        <label>Tagline<input value={value.tagline} maxLength={80} disabled={!value.enabled} onChange={e => set({ tagline: e.target.value })} placeholder={DEFAULT_TAGLINE} /><small className="occ-counter">{value.tagline.length}/80 · shown exactly as written in every language</small></label>
        <fieldset className="occ-fieldset" disabled={!value.enabled}>
          <legend>Colours</legend>
          <div className="occ-palette-grid" role="radiogroup" aria-label="Loading screen colours">
            {PALETTE_IDS.map(id => <button type="button" key={id} role="radio" aria-checked={value.palette === id} className={'occ-palette' + (value.palette === id ? ' selected' : '')} onClick={() => set({ palette: id })}>
              <span className={'occ-swatch' + (LOADING_PALETTES[id].colors ? '' : ' system')} style={LOADING_PALETTES[id].colors ? { background: LOADING_PALETTES[id].colors.bg, color: LOADING_PALETTES[id].colors.title } : undefined} aria-hidden="true">Aa</span>
              {LOADING_PALETTES[id].name}
            </button>)}
          </div>
        </fieldset>
        <label className="occ-check"><input type="checkbox" checked={value.holiday} disabled={!value.enabled} onChange={e => set({ holiday: e.target.checked })} /> Show holiday decorations on the loading screen</label>
        {value.enabled && value.holiday && holidaySetting?.value?.mode === 'off' &&
          <small>The holiday theme is off. Set both dates to use the selected holiday calendar on the loading screen only.</small>}
        <div className="occ-grant-fields">
          <label>Show from (optional)<input type="date" value={value.startsOn} disabled={!value.enabled} onChange={e => set({ startsOn: e.target.value })} /></label>
          <label>Show until (optional)<input type="date" value={value.endsOn} disabled={!value.enabled} min={value.startsOn || undefined} onChange={e => set({ endsOn: e.target.value })} /></label>
        </div>
      </div>
      <div className="occ-preview-wrap">
        <span className="occ-preview-label">Preview</span>
        <SplashPreview value={value} season={season} />
        {season?.id === 'christmas' && <small>Christmas uses the approved full-screen artwork and fixed greeting in both colour modes. Your saved name, tagline and colours apply again outside Christmas.</small>}
        {value.enabled && value.holiday && <label className="occ-preview-select">Preview only
          <select value={previewSeason} onChange={e => setPreviewSeason(e.target.value)}>
            <option value="today">{todaySeason ? `Today: ${todaySeason.name}` : 'Today: no holiday'}</option>
            {SEASON_IDS.map(id => <option key={id} value={id}>{SEASONS[id].name}</option>)}
            <option value="none">None</option>
          </select></label>}
        <button type="button" className="occ-secondary" onClick={() => { dialog.current.showModal(); setPreviewOpen(true); }}>Preview full screen</button>
      </div>
    </div>
    <dialog className="occ-launch-dialog" ref={dialog} aria-label="Loading screen preview" onClose={() => setPreviewOpen(false)}>
      <div className="occ-launch-dialog-tools">
        <button type="button" className="occ-secondary" onClick={() => dialog.current.close()}>Close preview</button>
        <div role="group" aria-label="Preview appearance">
          {['light', 'dark'].map(theme => <button type="button" key={theme} className="occ-secondary" aria-pressed={previewTheme === theme}
            onClick={() => setPreviewTheme(theme)}>{theme === 'light' ? 'Light' : 'Dark'}</button>)}
        </div>
      </div>
      {previewOpen && <LoadingScreen screen={screen} theme={previewTheme} status="Loading screen preview" />}
    </dialog>
    <SaveBar dirty={dirty} busy={busy} status={status} onSave={() => save({ ...value, title: value.title.trim(), tagline: value.tagline.trim() })} onReset={() => setDraft(setting?.value)} />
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
    <div className="occ-heading"><div><h3>Announcement</h3><p>One message in the middle of the screen, once Home is quiet. It also goes to Notifications, and to a device alert for people who allow those. Phones pick up changes at the next launch or return, at most every 15 minutes. Closing it is remembered; saving a new version shows it again.</p></div>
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
      <div className={`occ-announcement-preview tone-${value.tone}`} dir="auto"><AriesMascot state={ANNOUNCEMENT_POSE[value.tone]} size={72} animated={false} /><strong>{value.title || 'Announcement'}</strong><p>{value.body || 'Your message appears here.'}</p><span aria-hidden="true">Got it</span></div>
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

export default function OwnerExperience({ payload, request, refresh, readRelease }) {
  const today = dayKey(new Date());
  const settings = payload?.settings;
  if (!settings) return <section className="occ-card"><p role="status">Loading app settings…</p></section>;
  const published = loadingScreenFor({ loading_screen: settings.loading_screen?.value, seasonal_theme: settings.seasonal_theme?.value }, today);
  return <div className="occ-studio">
    {payload.status === 'unavailable' && <div className="occ-alert" role="alert">App settings storage is not available yet: apply migration 20261204090000_owner_app_studio.sql, then refresh. Defaults are shown and nothing can be saved.</div>}
    <section className="occ-card occ-studio-card" aria-labelledby="owner-startup-title">
      <div className="occ-heading"><div><h3 id="owner-startup-title">Startup and holidays</h3><p>Preview and publish what customers see when MOVO opens.</p></div></div>
      <dl className="occ-launch-status">
        <div><dt>Loading screen settings</dt><dd>{payload.status === 'unavailable' ? 'Unavailable' : (published?.season?.name || (published ? 'Custom screen on today' : 'Standard screen today'))}</dd></div>
        <div><dt>Christmas hats setting</dt><dd>{payload.status === 'unavailable' ? 'Unavailable' : (settings.seasonal_theme?.value?.christmasBonnets === true ? 'On' : 'Off')}</dd></div>
      </dl>
      <div className="occ-launch-actions">
        <a className="occ-primary occ-release-link" href="#owner-loading-screen">Edit loading screen</a>
        <a className="occ-secondary occ-release-link" href="#owner-mascot-hats">Edit mascot hats</a>
        {readRelease && <a className="occ-secondary occ-release-link" href="#owner-web-release">Web release</a>}
      </div>
    </section>
    <LoadingScreenSettings setting={settings.loading_screen} holidaySetting={settings.seasonal_theme} request={request} refresh={refresh} today={today} />
    <HolidayTheme setting={settings.seasonal_theme} request={request} refresh={refresh} today={today} />
    {readRelease && <OwnerWebRelease readRelease={readRelease} />}
    <Announcement setting={settings.announcement} request={request} refresh={refresh} today={today} />
    <ReviewPrompt setting={settings.review_prompt} request={request} refresh={refresh} />
  </div>;
}
