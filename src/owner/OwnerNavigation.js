import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { OwnerBrand } from './OwnerIdentity';
import Icon from '../components/Icon';

// [id, name, icon, description, group]. The sidebar shows the groups in this order.
export const MODULES = [
  ['overview','Overview','grid','Account activity, growth and plan usage','Insights'],
  ['analytics','Analytics','chart','Growth and engagement over time','Insights'],
  ['stores','Downloads & Reviews','star','App Store and Google Play downloads, ratings and reviews','Insights'],
  ['users','Users & Access','user','Find any account, check its plan and grant access','People & access'],
  ['grants','Plans & Promotions','gift','Complimentary grants','People & access'],
  ['security','Security & Audit','shield','Owner action history','People & access'],
  ['billing','Billing & Credits','card','Store entitlements','Revenue'],
  ['withdrawals','Referral Withdrawals','bank','Review and reconcile payout requests','Revenue'],
  ['experience','App Experience','palette','Loading screen, mascot hats, holiday theme and web releases','App'],
  ['branding','App Branding','layers','Seasonal icons and release assets','App'],
  ['promotions','Release Planning','calendar','Plan feature releases','App'],
  ['sync','Cloud & Local Sync','cloud','Reconciliation','Operations'],
  ['support','Support Center','message','Customer operations','Operations'],
  ['compliance','Compliance & Release','doc','App-store readiness','Operations'],
  ['health','System Health','limits','Services and checks','Operations'],
  ['settings','Owner Settings','sliders','Console layout, landing page and refresh','Settings'],
];
const GROUPS=[...new Set(MODULES.map(m=>m[4]))];

const COMPACT = '(max-width: 960px)';

export default function OwnerNavigation({ view, open }) {
  const [filter, setFilter] = useState('');
  const [compact, setCompact] = useState(() => window.matchMedia?.(COMPACT).matches ?? false);
  const [expanded, setExpanded] = useState(false);
  const search = useRef(null);
  const drawer = useRef(null);
  const toggle = useRef(null);
  const restoreNavigation = useRef(false);
  useLayoutEffect(() => {
    if (restoreNavigation.current) (compact ? toggle : search).current?.focus();
    restoreNavigation.current = false;
  }, [compact]);
  const query = filter.trim().toLowerCase();
  const matches = MODULES.filter(([id, name, icon, description, group]) =>
    !query || [name, description, group].join(' ').toLowerCase().includes(query));

  useEffect(() => {
    const media = window.matchMedia?.(COMPACT);
    const resize = () => {
      restoreNavigation.current = search.current?.closest('.occ-sidebar')?.contains(document.activeElement);
      setCompact(media.matches);
      setExpanded(false);
    };
    media?.addEventListener('change', resize);
    return () => media?.removeEventListener('change', resize);
  }, []);
  useEffect(() => {
    function shortcut(e) {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || e.target?.isContentEditable ||
          /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      if (compact) {
        drawer.current.showModal();
        setExpanded(true);
      }
      search.current?.focus();
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [compact]);
  const choose = id => {
    setFilter('');
    drawer.current?.close();
    open(id);
  };
  const sidebar = <aside className={'occ-sidebar' + (compact ? ' expanded' : '')} aria-label="Console navigation">
    <div className="occ-nav-top">
      <OwnerBrand />
      {compact && <button className="occ-icon-button" aria-label="Close navigation" onClick={() => drawer.current.close()}><Icon name="close"/></button>}
    </div>
    <label className="occ-search occ-nav-search">
      <Icon name="search" size={18}/>
      <input ref={search} type="search" aria-label="Jump to a module" placeholder="Find a page" value={filter}
        onChange={e => setFilter(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && matches.length) choose(matches[0][0]);
          if (e.key === 'Escape' && filter) { e.preventDefault(); setFilter(''); }
        }}/>
      {!compact && !filter && <kbd>/</kbd>}
    </label>
    <nav aria-label="Owner modules">
      {GROUPS.map(group => {
        const items = matches.filter(m => m[4] === group);
        return items.length ? <div className="occ-nav-group" key={group}>
          <p className="occ-nav-label">{group}</p>
          {items.map(([id, name, icon]) => <button type="button" key={id}
            className={'occ-nav-item' + (view === id ? ' active' : '')}
            aria-current={view === id ? 'page' : undefined} onClick={() => choose(id)}>
            <Icon name={icon} size={19}/><span>{name}</span>
          </button>)}
        </div> : null;
      })}
      {!matches.length && <p className="occ-nav-empty" role="status">No page matches “{filter}”.</p>}
    </nav>
    <div className="occ-sidebar-foot"><a href="/" className="occ-side-back"><Icon name="back" size={16}/> Return to MOVO</a></div>
  </aside>;
  if (!compact) return sidebar;
  return <>
    <button ref={toggle} type="button" className="occ-mobile-toggle occ-icon-button" aria-label="Toggle owner navigation"
      aria-haspopup="dialog" aria-expanded={expanded} aria-controls="owner-navigation" onClick={() => {
        drawer.current.showModal();
        setExpanded(true);
      }}>
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M4 6h16M4 12h16M4 18h11"/>
      </svg>
    </button>
    <dialog className="occ-drawer" id="owner-navigation" ref={drawer} aria-label="Owner navigation"
      onClick={e => { if (e.target === drawer.current) drawer.current.close(); }}
      onClose={() => { setExpanded(false); setFilter(''); if (document.activeElement === document.body) toggle.current?.focus(); }}>
      {sidebar}
    </dialog>
  </>;
}
