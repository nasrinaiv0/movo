import { usePlan } from '../lib/PlanContext';
import { PLAN_LABELS } from '../lib/planAccess';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon';
import CardArt from './CardArt';
import { Sheet, Chips } from './ui';
import { THEMES, GENRES, WALLPAPER_THEMES, WALLPAPER_GENRES, useCustomStickers, addCustomSticker, removeCustomSticker } from '../lib/stickers';
import { t as tr } from '../lib/i18n';
import { useConfirm } from './ConfirmDialog';
import { listPremiumStickers } from '../lib/premiumStickers';
import { FINISHES, FINISH_PREFIX } from '../lib/cardFaces';

const ALL = [...WALLPAPER_THEMES, ...THEMES];

const PAGE = 18;
/* Display names follow the app language: collection names and palette/motif words are translated. */
const nameOf = (t) => (t.title ? tr(t.title) : t.storage || t.custom || t.video ? t.name : t.wallpaper ? `${tr(t.genre)} ${t.name.split(' ').pop()}` : `${tr(t.palette.n)} ${tr(t.motif.n)}`);

export default function CardStyleSheet({ account, show, holder, current, onPick, onClose }) {
  const { can, requireFeature } = usePlan();
  const custom = useCustomStickers();
  const [remote, setRemote] = useState([]);
  useEffect(() => { let active = true; (can('premiumStickers') ? listPremiumStickers() : Promise.resolve([])).then(items => { if (active) setRemote(items); }).catch(() => { if (active) setRemote([]); }); return () => { active = false; }; }, [can('premiumStickers')]);
  const [genre, setGenre] = useState('All');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [error, setError] = useState('');
  const confirm = useConfirm();
  const file = useRef(null);
  const remoteGenres = [...new Set(remote.map(item => item.genre))];
  // Finishes are a collection of their own so Gold, Platinum and Silver can be found directly.
  const genres = ['All', 'Finishes', ...(custom.length ? ['Mine'] : []), ...remoteGenres, ...WALLPAPER_GENRES, ...GENRES];
  const q = query.trim().toLowerCase();
  const finishesShown = genre === 'All' || genre === 'Finishes';
  const stickersShown = genre !== 'Finishes';
  const matches = (...words) => !q || words.join(' ').toLowerCase().includes(q);
  const classicShown = finishesShown && matches('Classic', tr('Classic'));
  const finishes = finishesShown ? Object.entries(FINISHES).filter(([, f]) => matches(f.name, tr(f.name), 'finish', tr('Finishes'))) : [];
  const list = useMemo(() => {
    if (!stickersShown) return [];
    const base = genre === 'Mine' ? custom : genre === 'All' ? [...custom, ...remote, ...ALL] : [...remote, ...ALL].filter(t => t.genre === genre);
    return q ? base.filter(t => `${t.name} ${nameOf(t)} ${t.genre || ''} ${tr(t.genre || '')}`.toLowerCase().includes(q)) : base;
  }, [genre, q, custom, remote, stickersShown]);
  const nothing = !classicShown && !finishes.length && !list.length;
  const upload = async (e) => {
    if (!requireFeature('styleUploads')) return;
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    setError('');
    try { const s = await addCustomSticker(f); onPick(s.id); } catch (err) { setError(tr(err.message)); }
  };
  const mine = (t) => t.custom;
  const locked = (t) => t.premium && !can('premiumStickers');
  return <Sheet title={tr('Card Style')} subtitle={tr('Pick a sticker. Your bank name, chip and number always stay clear.')} onClose={onClose} label={tr('Card style')}>
    <div className="style-preview"><CardArt key={current || 'classic'} a={account} show={show} holder={holder} styleId={current} /></div>
    <label className="style-search"><Icon name="search" size={18} /><input type="search" placeholder={tr('Search {n}+ stickers', { n: ALL.length })} aria-label={tr('Search card stickers')} value={query} onChange={e => { setQuery(e.target.value); setLimit(PAGE); }} /></label>
    <Chips label={tr('Sticker collections')} items={genres.map(g => ({ key: g, label: tr(g) }))} value={genre} onChange={g => { setGenre(g); setLimit(PAGE); }} />
    {(stickersShown || classicShown || finishes.length > 0) && <div className="style-grid" role="list">
      {/* Upload comes first (owner, 2026-12-07): your own picture is the quickest way to make a card yours. */}
      {stickersShown && <button type="button" role="listitem" className="style-tile upload" onClick={() => { if (requireFeature('styleUploads')) file.current?.click(); }} aria-label={tr('Upload your own sticker')}>
        <span className="upload-box"><Icon name="plus" size={26} /></span><span>{tr('Upload yours')}</span>
      </button>}
      {classicShown && <button type="button" role="listitem" className={`style-tile${!current ? ' selected' : ''}`} onClick={() => onPick('')} aria-label={tr('Classic, no sticker')} aria-pressed={!current}>
        <CardArt a={account} show={show} styleId="" /><span>{tr('Classic')}</span>{!current && <i className="style-check"><Icon name="check" size={14} strokeWidth={2.6} /></i>}
      </button>}
      {finishes.map(([key, f]) => { const id = `${FINISH_PREFIX}${key}`; return <button type="button" role="listitem" key={id} className={`style-tile${current === id ? ' selected' : ''}`} onClick={() => onPick(id)} aria-label={tr('{name} finish', { name: tr(f.name) })} aria-pressed={current === id}>
        <CardArt a={account} show={show} styleId={id} compact /><span>{tr(f.name)}</span>{current === id && <i className="style-check"><Icon name="check" size={14} strokeWidth={2.6} /></i>}
      </button>; })}
    </div>}
    {list.length > 0 && <h3 className="mini-title style-section-title" id="style-stickers-title">{tr('Stickers')} <span className="style-section-count">{list.length}</span></h3>}
    {list.length > 0 && <div className="style-grid" role="list" aria-labelledby="style-stickers-title">
      {list.slice(0, limit).map(t => <div className="style-cell" role="listitem" key={t.id}>
        <button type="button" className={`style-tile${current === t.id ? ' selected' : ''}`} onClick={() => { if ((t.storage || t.premium) && !requireFeature('premiumStickers')) return; if (t.custom && !requireFeature('styleUploads')) return; onPick(t.id); }} aria-label={locked(t) ? tr('{name} ({plan})', { name: nameOf(t), plan: PLAN_LABELS.pro }) : tr('{name} sticker', { name: nameOf(t) })} aria-pressed={current === t.id}>
          <CardArt a={account} show={show} styleId={t.id} compact styleSample /><span>{nameOf(t)}</span>{locked(t) && <i className="style-lock" aria-hidden="true"><Icon name="lock" size={11} /> {PLAN_LABELS.pro}</i>}{current === t.id && !locked(t) && <i className="style-check"><Icon name="check" size={14} strokeWidth={2.6} /></i>}
        </button>
        {mine(t) && <button type="button" className="style-remove" aria-label={tr('Remove {name}', { name: t.name })} onClick={async () => {
          if (!(await confirm({ title: tr('Remove this sticker?'), name: t.name, message: tr('Your uploaded sticker image is removed from MOVO.'), detail: tr('This cannot be undone.'), confirmLabel: tr('Remove'), danger: true }))) return;
          const removed = removeCustomSticker(t.id);
          if (!removed) { setError(tr('Could not remove this sticker because browser storage is unavailable or full. Free storage and try again.')); return; }
          if (current === t.id) onPick('');
        }}><Icon name="close" size={14} strokeWidth={2.4} /></button>}
      </div>)}
    </div>}
    {nothing && <p className="empty">{tr('No stickers match “{query}”.', { query })}</p>}
    {list.length > limit && <button type="button" className="manage-button" onClick={() => setLimit(limit + PAGE)}><Icon name="down" size={18} /> {tr('Show more ({n} left)', { n: list.length - limit })}</button>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" hidden onChange={upload} aria-label={tr('Choose a sticker image')} />
  </Sheet>;
}
