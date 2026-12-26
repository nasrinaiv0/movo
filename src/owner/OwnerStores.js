import React, { useMemo, useState, useRef, useLayoutEffect } from 'react';
import { dayKey } from '../lib/format';
import { usePillGlide } from '../lib/pillGlide';

/*
 * Owner console → Downloads & reviews (2026-12-04). App Store Connect and Google Play Console do not share their
 * figures with MOVO's servers, so the owner copies them here (downloads, average rating, number of ratings and
 * written reviews) and the console keeps the history, the change since the last entry and a trend. Every figure is
 * labelled as owner-entered; nothing is estimated or filled in.
 */
const STORES = {
  apple: { name: 'App Store', console: 'https://appstoreconnect.apple.com/', consoleName: 'App Store Connect' },
  google: { name: 'Google Play', console: 'https://play.google.com/console/', consoleName: 'Play Console' },
};
const fmt = n => (n == null ? '—' : Number(n).toLocaleString('en-US'));
const pretty = d => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const blank = () => ({ platform: 'apple', day: dayKey(new Date()), downloads: '', rating: '', ratingsCount: '', reviewsCount: '', note: '' });

function delta(now, before, digits = 0) {
  if (now == null || before == null) return null;
  const d = Number(now) - Number(before);
  if (!d) return <small className="occ-delta">No change</small>;
  return <small className={'occ-delta ' + (d > 0 ? 'up' : 'down')}>{d > 0 ? '+' : '−'}{Math.abs(d).toLocaleString('en-US', { maximumFractionDigits: digits })} vs last entry</small>;
}

export function StoreSummary({ rows = [], compact = false }) {
  return <div className={'occ-store-summary' + (compact ? ' compact' : '')}>{Object.entries(STORES).map(([id, store]) => {
    const list = rows.filter(r => r.platform === id);
    const [latest, previous] = list;
    return <div key={id} className="occ-store-tile">
      <div className="occ-store-head"><strong>{store.name}</strong><small>{latest ? `As of ${pretty(latest.day)}` : 'No figures yet'}</small></div>
      <div className="occ-store-figures">
        <div><span>Downloads</span><b>{fmt(latest?.downloads)}</b>{delta(latest?.downloads, previous?.downloads)}</div>
        <div><span>Rating</span><b>{latest?.rating == null ? '—' : `${Number(latest.rating).toFixed(2)} ★`}</b>{delta(latest?.rating, previous?.rating, 2)}</div>
        <div><span>Ratings</span><b>{fmt(latest?.ratings)}</b>{delta(latest?.ratings, previous?.ratings)}</div>
        <div><span>Reviews</span><b>{fmt(latest?.reviews)}</b>{delta(latest?.reviews, previous?.reviews)}</div>
      </div>
    </div>;
  })}</div>;
}

function Trend({ rows, field, label }) {
  const series = Object.keys(STORES).map(id => ({ id, points: rows.filter(r => r.platform === id && r[field] != null).slice(0, 24).reverse() }));
  const all = series.flatMap(s => s.points);
  if (all.length < 2) return <p className="occ-chart-note">Add at least two entries to see the {label.toLowerCase()} trend.</p>;
  const days = all.map(p => Date.parse(`${p.day}T00:00:00Z`));
  const minX = Math.min(...days), maxX = Math.max(...days), maxY = Math.max(1, ...all.map(p => Number(p[field])));
  const minY = field === 'rating' ? Math.max(0, Math.min(...all.map(p => Number(p[field]))) - 0.3) : 0;
  const top = field === 'rating' ? Math.min(5, maxY + 0.1) : maxY * 1.08;
  const x = d => 34 + ((Date.parse(`${d}T00:00:00Z`) - minX) / Math.max(1, maxX - minX)) * 552;
  const y = v => 150 - ((Number(v) - minY) / Math.max(0.0001, top - minY)) * 130;
  return <figure className="occ-store-trend">
    <svg viewBox="0 0 600 170" role="img" aria-label={`${label} over time for each store`}>
      {[0, 0.5, 1].map(t => <g key={t}><line x1="34" x2="586" y1={150 - t * 130} y2={150 - t * 130} className="occ-grid-line" />
        <text x="30" y={154 - t * 130} textAnchor="end" className="occ-axis">{field === 'rating' ? (minY + t * (top - minY)).toFixed(1) : Math.round(minY + t * (top - minY)).toLocaleString('en-US', { notation: 'compact' })}</text></g>)}
      {series.map(s => s.points.length > 0 && <g key={s.id} className={`occ-trend-${s.id}`}>
        <polyline fill="none" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" points={s.points.map(p => `${x(p.day).toFixed(1)},${y(p[field]).toFixed(1)}`).join(' ')} />
        {s.points.map(p => <circle key={p.day} cx={x(p.day)} cy={y(p[field])} r="3.2"><title>{`${STORES[s.id].name} · ${pretty(p.day)}: ${field === 'rating' ? Number(p[field]).toFixed(2) : fmt(p[field])}`}</title></circle>)}
      </g>)}
    </svg>
    <figcaption><span className="occ-key apple" />App Store <span className="occ-key google" />Google Play</figcaption>
  </figure>;
}

export default function OwnerStores({ payload, request, refresh }) {
  const rows = useMemo(() => (Array.isArray(payload?.rows) ? payload.rows : []), [payload]);
  const [form, setForm] = useState(blank);
  const formTitle = useRef(null);
  const correcting = useRef(false);
  useLayoutEffect(() => {
    if (correcting.current) formTitle.current?.focus();
    correcting.current = false;
  }, [form]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [metric, setMetric] = useState('downloads');
  const metricRow = usePillGlide(metric);
  const [filter, setFilter] = useState('all');
  const filterRow = usePillGlide(filter);
  const set = patch => setForm(f => ({ ...f, ...patch }));
  const count = v => (v === '' ? null : Number(v));
  const valid = ['downloads', 'ratingsCount', 'reviewsCount'].every(k => form[k] === '' || (Number.isInteger(Number(form[k])) && Number(form[k]) >= 0))
    && (form.rating === '' || (Number(form.rating) >= 0 && Number(form.rating) <= 5))
    && ['downloads', 'rating', 'ratingsCount', 'reviewsCount'].some(k => form[k] !== '') && !!form.day;
  const existing = rows.find(r => r.platform === form.platform && r.day === form.day);
  const submit = async e => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true); setStatus('');
    try {
      await request({ action: 'store_metric_save', platform: form.platform, day: form.day, downloads: count(form.downloads),
        rating: form.rating === '' ? null : Number(form.rating), ratingsCount: count(form.ratingsCount), reviewsCount: count(form.reviewsCount), note: form.note });
      setStatus(existing ? 'Entry corrected.' : 'Entry saved.');
      setForm(f => ({ ...blank(), platform: f.platform }));
      refresh?.({ quiet: true });
    } catch { setStatus('Not saved. Check the figures and try again.'); } finally { setBusy(false); }
  };
  const remove = async row => {
    if (busy || !window.confirm(`Delete the ${STORES[row.platform].name} entry for ${pretty(row.day)}?`)) return;
    setBusy(true); setStatus('');
    try { await request({ action: 'store_metric_delete', id: row.id }); setStatus('Entry deleted.'); refresh?.({ quiet: true }); }
    catch { setStatus('Not deleted. Try again.'); } finally { setBusy(false); }
  };
  const edit = row => setForm({ platform: row.platform, day: row.day, downloads: row.downloads ?? '', rating: row.rating ?? '', ratingsCount: row.ratings ?? '', reviewsCount: row.reviews ?? '', note: row.note || '' });
  const visible = rows.filter(r => filter === 'all' || r.platform === filter);
  return <div className="occ-studio">
    {payload?.status === 'unavailable' && <div className="occ-alert" role="alert">Store figures storage is not available yet: apply migration 20261204090000_owner_app_studio.sql, then refresh.</div>}
    <section className="occ-card occ-studio-card">
      <div className="occ-heading"><div><h3>Store performance</h3><p>Latest figures you entered from each store console, with the change since the entry before.</p></div><span className="occ-tag">Owner-entered</span></div>
      <StoreSummary rows={rows} />
      <div className="occ-segmented" ref={metricRow} role="group" aria-label="Trend">{[['downloads', 'Downloads'], ['rating', 'Rating'], ['ratings', 'Ratings'], ['reviews', 'Reviews']].map(([id, name]) =>
        <button type="button" key={id} aria-pressed={metric === id} className={metric === id ? 'selected' : ''} onClick={() => setMetric(id)}>{name}</button>)}</div>
      <Trend rows={rows} field={metric} label={{ downloads: 'Downloads', rating: 'Rating', ratings: 'Ratings', reviews: 'Reviews' }[metric]} />
    </section>
    <section className="occ-card occ-studio-card">
      <div className="occ-heading"><div><h3 ref={formTitle} tabIndex={-1}>{existing ? 'Correct an entry' : 'Add figures'}</h3><p>Copy the totals shown in {STORES[form.platform].consoleName}. Leave a field empty if you do not have it.</p></div>
        <a className="occ-small-button occ-link-button" href={STORES[form.platform].console} target="_blank" rel="noreferrer noopener">Open {STORES[form.platform].consoleName} ↗</a></div>
      <form className="occ-store-form" onSubmit={submit}>
        <div className="occ-grant-fields occ-three">
          <label>Store<select value={form.platform} onChange={e => set({ platform: e.target.value })}><option value="apple">App Store (iPhone)</option><option value="google">Google Play (Android)</option></select></label>
          <label>Date<input type="date" required value={form.day} max={dayKey(new Date())} onChange={e => set({ day: e.target.value })} /></label>
          <label>Total downloads<input type="number" inputMode="numeric" min="0" step="1" value={form.downloads} onChange={e => set({ downloads: e.target.value })} placeholder="e.g. 12500" /></label>
          <label>Average rating (0–5)<input type="number" inputMode="decimal" min="0" max="5" step="0.01" value={form.rating} onChange={e => set({ rating: e.target.value })} placeholder="e.g. 4.8" /></label>
          <label>Number of ratings<input type="number" inputMode="numeric" min="0" step="1" value={form.ratingsCount} onChange={e => set({ ratingsCount: e.target.value })} /></label>
          <label>Written reviews<input type="number" inputMode="numeric" min="0" step="1" value={form.reviewsCount} onChange={e => set({ reviewsCount: e.target.value })} /></label>
        </div>
        <label>Note (optional)<input maxLength={300} value={form.note} onChange={e => set({ note: e.target.value })} placeholder="e.g. after the holiday update" /></label>
        {existing && <p className="occ-chart-note">An entry for this store and date exists; saving replaces it.</p>}
        <div className="occ-save-bar"><span role="status" aria-live="polite">{status}</span>
          <div>{existing && <button type="button" className="occ-secondary" onClick={() => setForm(blank())}>New entry</button>}
            <button type="submit" className="occ-primary" disabled={!valid || busy}>{busy ? 'Saving…' : existing ? 'Save correction' : 'Save figures'}</button></div></div>
      </form>
    </section>
    <section className="occ-card occ-studio-card">
      <div className="occ-heading"><div><h3>History</h3><p>{rows.length} {rows.length === 1 ? 'entry' : 'entries'} · newest first</p></div>
        <div className="occ-segmented" ref={filterRow} role="group" aria-label="Store filter">{[['all', 'All'], ['apple', 'App Store'], ['google', 'Google Play']].map(([id, name]) =>
          <button type="button" key={id} aria-pressed={filter === id} className={filter === id ? 'selected' : ''} onClick={() => setFilter(id)}>{name}</button>)}</div></div>
      <div className="occ-table-scroll"><table className="occ-records"><thead><tr><th scope="col">Date</th><th scope="col">Store</th><th scope="col">Downloads</th><th scope="col">Rating</th><th scope="col">Ratings</th><th scope="col">Reviews</th><th scope="col">Note</th><th scope="col">Manage</th></tr></thead><tbody>
        {visible.map(r => <tr key={r.id}><td data-label="Date"><strong>{pretty(r.day)}</strong></td><td data-label="Store">{STORES[r.platform]?.name}</td><td data-label="Downloads">{fmt(r.downloads)}</td><td data-label="Rating">{r.rating == null ? '—' : Number(r.rating).toFixed(2)}</td><td data-label="Ratings">{fmt(r.ratings)}</td><td data-label="Reviews">{fmt(r.reviews)}</td><td data-label="Note"><small>{r.note || '—'}</small></td>
          <td data-label="Manage" className="occ-row-actions"><button type="button" className="occ-small-button" disabled={busy} onClick={() => { correcting.current = true; edit(r); }}>Edit</button><button type="button" className="occ-small-button occ-danger-soft" disabled={busy} onClick={() => remove(r)}>Delete</button></td></tr>)}
        {!visible.length && <tr><td colSpan={8}><div className="occ-empty"><strong>No figures yet</strong><p>Add today's totals from each store console to start the history.</p></div></td></tr>}
      </tbody></table></div>
    </section>
  </div>;
}
