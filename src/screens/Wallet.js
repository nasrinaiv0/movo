import BalanceEngraving from '../components/BalanceEngraving';
import { usePlan } from '../lib/PlanContext';
import { PLAN_LABELS } from '../lib/planAccess';
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import Icon from '../components/Icon';
import CardArt from '../components/CardArt';
import LoyaltyCardFace from '../components/LoyaltyCardFace';
import CardDeck, { CardPile, LANDSCAPE_FX, PORTRAIT_FX } from '../components/CardDeck';
import CardStyleSheet from '../components/CardStyleSheet';
import EmptyState from '../components/EmptyState';
import { RootHeader, Chips, SectionTitle, Sparkline, MiniBars, Tile, TransactionRow, Sheet, Money, Trend, EmptyAction } from '../components/ui';
import AccountTile, { styleFor } from '../components/AccountTile';
import AccountBrandMark from '../components/AccountBrandMark';
import EditableBoxes from '../components/EditableBoxes';
import { money, shown } from '../lib/format';
import { accountSpendingHistory } from '../lib/accountSpending';
import { creditInfo } from '../lib/creditCard';
import { walletAssetTotal, walletTypePercentage } from '../lib/walletTotals';
import { visibleLoyaltyCards, estimateLoyaltyRewards, estimatedLoyaltyTotals } from '../lib/loyaltyCards';
import { WALLET_FILTERS, WALLET_ACCOUNT_TYPES, matchesWalletAccountFilter } from '../lib/walletAccountFilters';
import { loyaltyTypeLabel } from '../lib/loyaltyBranding';
import { t as tr } from '../lib/i18n';
import { originalOnlyAssets } from '../lib/assetRights';
import { BrandNotice } from './Subscriptions';
import { usePillGlide } from '../lib/pillGlide';

const FILTERS = WALLET_FILTERS;
const typeOf = WALLET_ACCOUNT_TYPES;
/* Others includes cash, investments, miscellaneous accounts and non-cash loyalty/rewards cards. Older saved filter remains an alias. */
const FILTER_LABEL = { 'Bank Accounts': 'Banks' };
const ADD_CHOICES = [
  ['card', 'card', 'Card', 'Credit or debit card'],
  ['bank', 'bank', 'Bank account', 'Savings or checking'],
  ['e_wallet', 'wallet', 'E-wallet', 'GCash, Maya and others'],
  ['cash', 'coin', 'Cash', 'Cash on hand'],
  ['other', 'coin', 'Other asset', 'Investments and more'],
  ['loyalty', 'gift', 'Loyalty', 'Store loyalty and stamps'],
  ['membership', 'gift', 'Membership', 'Club and store memberships'],
  ['rewards', 'star', 'Rewards', 'Rewards points and perks'],
  ['tokens', 'star', 'Tokens', 'Tokens, stamps and vouchers'],
  ['other_card', 'card', 'Other card type', 'Enter a custom card type'],
];
const SORTS = [['balance-desc', 'Highest balance'], ['balance-asc', 'Lowest balance'], ['name', 'Name (A–Z)'], ['type', 'Account type']];
const VIEWS = [['list', 'rows', 'List'], ['tiles', 'card', 'Card'], ['grid', 'grid', 'Grid']];
const FORMATS = [['landscape', 'Landscape'], ['portrait', 'Portrait']];

/*
 * Card format preview: the card is laid out at the size it really has in the Wallet (340px landscape, 160px
 * portrait) and scaled down to fit the option, so the logo, chip, type, amount and network sit exactly as they do
 * on the applied card instead of collapsing at thumbnail size.
 */
const REAL_WIDTH = { landscape: 340, portrait: 160 };
function ScaledCard({ orientation, children }) {
  const box = useRef(null);
  const [scale, setScale] = useState(0.4);
  const real = REAL_WIDTH[orientation] || 340;
  const ratio = orientation === 'portrait' ? 85.6 / 54 : 54 / 85.6;
  useLayoutEffect(() => {
    const el = box.current; if (!el) return undefined;
    const fit = () => { const w = el.clientWidth; if (w) setScale(Math.min(1, w / real)); };
    fit();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  }, [real]);
  return <span ref={box} className={`format-scaled is-${orientation}`} style={{ height: real * ratio * scale }}>
    <span className="format-scaled-inner" style={{ width: real, transform: `scale(${scale})` }}>{children}</span>
  </span>;
}
export const WALLET_VIEW = { view: 'tiles', sort: 'balance-desc', cardFormat: 'portrait', fxLandscape: 'stack', fxPortrait: 'cylinder' };
const sorters = { 'balance-desc': (a, b) => b.balance - a.balance, 'balance-asc': (a, b) => a.balance - b.balance, name: (a, b) => a.name.localeCompare(b.name), type: (a, b) => a.account_type.localeCompare(b.account_type) || a.name.localeCompare(b.name) };
const mask = (a) => (a.mask ? `•••• ${a.mask}` : '');
const subtitle = (a) => (a.account_type === 'bank' ? 'Savings' : a.account_type === 'e_wallet' ? 'Balance' : a.institution_name || 'Account');

function AccountRow({ a, show, onClick, selected = false }) {
  return <button type="button" className="account-row" aria-current={selected || undefined} onClick={onClick}>
    <AccountBrandMark account={a} size={46} />
    <span className="account-main"><strong>{a.name}</strong><small>{tr(subtitle(a))} {mask(a)}</small></span>
    <b>{shown(show, money(a.balance, a.currency))}</b>
  </button>;
}


/** Ten-day spending bars shown inside the selected card's balance summary. */
function SpendingBars({ days = [] }) {
  const values = days.slice(-10);
  const max = Math.max(0, ...values.map(day => Number(day.total) || 0));
  return <div className="wallet-spending-bars" aria-hidden="true">
    <div className="wallet-spending-bars-title">{tr('Last 10 days spent')}</div>
    <div className="wallet-spending-bars-plot">
      {values.map((day, index) => {
        const amount = Math.max(0, Number(day.total) || 0);
        const height = max > 0 && amount > 0 ? Math.max(8, (amount / max) * 100) : 0;
        return <div className="wallet-spending-bar-column" key={day.key || index}>
          <span className="wallet-spending-bar-track">
            <span className="wallet-spending-bar-fill" style={{ height: `${height}%` }} />
          </span>
          <span className="wallet-spending-bar-date">{day.key ? Number(day.key.slice(-2)) : ''}</span>
        </div>;
      })}
    </div>
  </div>;
}

const BALANCE_STYLES = [['line', 'Line'], ['bars', 'Bars'], ['off', 'Off']];

export default function Wallet({ c }) {
  const { prefs, setPref, show, setShow, stats, accountsByType, walletFilter, setWalletFilter, accountsView, refDate, selectedCard, setSelectedCardId, txs, go, openForm, sheet, setSheet } = c;
  const [editing, setEditing] = useState(false);
  const [addAmount, setAddAmount] = useState(null);
  const [addPick, setAddPick] = useState(false);
  const loyaltyCards = visibleLoyaltyCards(prefs).slice().sort((a, b) => a.name.localeCompare(b.name));
  const loyaltyEstimates = useMemo(() => estimatedLoyaltyTotals(estimateLoyaltyRewards(txs, accountsView, loyaltyCards, prefs.loyaltyRewardRules || {})), [txs, accountsView, prefs.membershipCards, prefs.loyaltyRewardRules]);
  const { can, requireFeature } = usePlan();
  const wv = { ...WALLET_VIEW, ...(prefs.walletView || {}), ...(!can('portraitCards') ? { cardFormat: 'landscape', fxLandscape: 'slide' } : {}) };
  const viewRow = usePillGlide(wv.view);
  const setWv = (patch) => {
    if (patch.cardFormat === 'portrait' && !requireFeature('portraitCards')) return;
    if ((patch.fxLandscape || patch.fxPortrait) && !requireFeature('cardAnimations')) return;
    setPref('walletView', { ...wv, ...patch });
  };
  const live = accountsView.filter(a => !a.is_archived);
  const sorted = [...live].sort(sorters[wv.sort] || sorters['balance-desc']);
  const list = sorted.filter(a => matchesWalletAccountFilter(a, walletFilter));
  // Percentages compare account groups against liquid/deposit balances, not card limits or card liabilities.
  const total = walletAssetTotal(live, c.toBase) || 1;
  // Card carousel includes e-wallets as display cards, without changing ledger account types.
  const cards = [...accountsByType.card, ...accountsByType.e_wallet].filter(a => !a.is_archived);
  const cardTx = selectedCard ? txs.filter(t => t.account_id === selectedCard.id || t.transfer_to_account_id === selectedCard.id).slice(0, 4) : [];
  const selectedCardSpending = useMemo(() => accountSpendingHistory({
    account: selectedCard,
    accounts: accountsView,
    prefs,
    transactions: txs,
    days: 10,
  }), [selectedCard, accountsView, prefs.cardBankLinks, prefs.accountStyles, txs]);
  const recent = txs.slice(0, 3);
  const styleOf = (a) => prefs.cardStyles?.[a?.id] || '';
  const displayModeOf = (a) => prefs.cardDisplayModes?.[a?.id] || 'details';
  const fieldsOf = (a) => ({ accountName: true, cardNumber: true, holderName: false, balance: true, ...(prefs.cardDisplayFields?.[a?.id] || {}) });
  const updateCardPreference = (key, value) => { if (!selectedCard) return; setPref(key, { ...(prefs[key] || {}), [selectedCard.id]: value }); };
  const holder = c.user?.name;
  const pickStyle = (id) => { if (!selectedCard) return; const next = { ...(prefs.cardStyles || {}) }; if (id) next[selectedCard.id] = id; else delete next[selectedCard.id]; setPref('cardStyles', next); };
  const groups = [['Bank Accounts', live.filter(a => a.account_type === 'bank'), 'bank'], ['Cash & Other', live.filter(a => typeOf['Cash & Other'].includes(a.account_type)), 'bank'], ['E-Wallets', live.filter(a => a.account_type === 'e_wallet'), 'wallet']];
  // Selecting an account/card should reveal the card display first. Details and editing are explicit follow-up actions.
  const openAccount = (a) => { setSelectedCardId(a.id); setSheet({ name: 'cardDetails', id: a.id }); };
  // Keyed by style so a new look eases in when the card is edited.
  const cardVisual = (a, orientation = wv.cardFormat === 'portrait' ? 'portrait' : 'landscape', formatSample = false) => <CardArt key={`${a.id}:${styleOf(a)}:${displayModeOf(a)}:${orientation}`} orientation={orientation} formatSample={formatSample} a={a} show={show} styleId={styleOf(a)} holder={holder} displayMode={displayModeOf(a)} visibleFields={fieldsOf(a)} cardNetwork={prefs.cardNetworks?.[a.id] || a.cardNetwork || ''} qrCode={c.accountQrDisplay?.[a.id] || ''} />;
  const renderLoyaltyCards = () => loyaltyCards.map(card => <button
    type="button" className="wallet-card-item loyalty-wallet-item" key={'loyalty-' + card.id}
    aria-label={card.name + ' · ' + loyaltyTypeLabel(card)}
    onClick={() => setSheet({ name: 'loyaltyDetails', id: card.id })}
  ><LoyaltyCardFace card={card} show={show} estimate={loyaltyEstimates[card.id] || 0} /></button>);
  const renderAccounts = (items, withLoyalty = false) => (wv.view === 'list'
    ? <>
        {!!items.length && <section className="account-list">{items.map(a => <AccountRow key={a.id} a={a} show={show} selected={c.columnAccountId === a.id} onClick={() => openAccount(a)} />)}</section>}
        {withLoyalty && !!loyaltyCards.length && <section className="wallet-card-grid" aria-label={tr('Memberships & rewards')}>{renderLoyaltyCards()}</section>}
      </>
    : <section className={'wallet-card-grid at-' + wv.view} aria-label={tr('Wallet accounts')}>
        {items.map(a => <button type="button" className="wallet-card-item" key={a.id} aria-current={c.columnAccountId === a.id || undefined} onClick={() => openAccount(a)}><span className="sr-only">{tr('Open {name}', { name: a.name })}</span>{cardVisual(a, 'landscape')}</button>)}
        {withLoyalty && renderLoyaltyCards()}
      </section>);
  const actions = [['plus', 'Add Transaction', () => openForm('expense')], ['transfer', 'Record Transfer', () => openForm('transfer')], ['card', 'Add Card', () => setSheet({ name: 'account', type: 'card' })], c.openScanner ? ['scan', 'Scan Receipt', c.openScanner] : null].filter(Boolean);

  const boxes = [
    { id: 'balance', label: tr('Total balance'), styles: BALANCE_STYLES, node: ({ size, style }) => <section className={`card balance-card compact size-${size}`} aria-label={tr('Total balance')}>
      <div className="balance-label">{tr('Total Balance')} <button type="button" className="plain-icon" aria-label={show ? tr('Hide balances') : tr('Show balances')} onClick={() => setShow(!show)}><Icon name="eye" size={16} /></button></div>
      <div className="balance-amount"><Money value={stats.balance} show={show} /></div>
      {stats.balanceExcluded > 0 && <small className="balance-note">{tr('Excludes {n} account(s) without an exchange rate.', { n: stats.balanceExcluded })}</small>}
      <Trend value={c.deltas.balance} chip />
      <BalanceEngraving trend={stats.trend} style={style} />
      {style !== 'off' && <div className="balance-art">{style === 'bars' ? <MiniBars values={stats.trend} width={200} height={90} /> : <Sparkline values={stats.trend} width={200} height={90} />}</div>}
    </section> },
    { id: 'actions', sizes: ['M'], label: tr('Quick actions'), node: <section aria-label={tr('Quick actions')}>
      <SectionTitle action={tr('More')} onAction={() => setSheet({ name: 'actions' })}>{tr('Quick Actions')}</SectionTitle>
      <div className="qa-grid">{actions.map(([icon, label, fn]) => <button type="button" key={label} className="qa-button" onClick={fn}><span className={icon === 'plus' ? 'qa-icon qa-plus' : 'qa-icon'}><Icon name={icon} size={20} strokeWidth={2} /></span>{tr(label)}</button>)}</div>
    </section> },
    { id: 'types', sizes: ['M'], label: tr('Balance by type'), node: <section className="mini-grid" aria-label={tr('Balance by account type')}>
      {groups.map(([label, items, icon]) => {
        const sum = items.reduce((s, a) => s + (c.toBase ? c.toBase(a.balance, a.currency) : a.balance), 0);
        return <button type="button" key={label} className="card mini-card" onClick={() => setWalletFilter(label === 'Bank Accounts' ? 'Bank Accounts' : label)}>
          <span className="mini-head"><span className={`tile tone-${icon === 'card' ? 'green' : icon === 'bank' ? 'blue' : 'teal'} small`}><Icon name={icon} size={14} /></span><small>{tr({ 'Bank Accounts': 'Banks', 'Cash & Other': 'Cash' }[label] || label)}</small></span>
          <strong className={sum < 0 ? 'neg' : ''}><Money value={sum} show={show} /></strong>
          {sum > 0 && total > 0 && <em className="pct">{walletTypePercentage(sum, total)}%</em>}{sum < 0 && <em className="pct owed">{tr('Owed')}</em>}
        </button>;
      })}
    </section> },
    { id: 'cards', sizes: ['M'], label: tr('My cards'), node: cards.length > 0 && <section aria-label={tr('My cards')}>
      <SectionTitle action={tr('See All')} onAction={() => setWalletFilter('Cards')}>{tr('My Cards')}</SectionTitle>
      <CardPile cards={cards} renderCard={(a) => cardVisual(a, 'landscape')} onOpen={(a) => { setSelectedCardId(a.id); setWalletFilter('Cards'); }} />
    </section> },
    { id: 'accounts', sizes: ['M'], label: tr('Accounts'), node: <section aria-label={tr('Accounts')}>
      <SectionTitle>{tr('Accounts')}</SectionTitle>
      {(list.some(a => a.account_type !== 'card') || loyaltyCards.length) ? renderAccounts(list.filter(a => a.account_type !== 'card'), true) : <EmptyAction text={tr('No bank, e-wallet or cash accounts yet.')} action={tr('Add account')} onAction={() => setAddPick(true)} />}
    </section> },
    { id: 'recent', label: tr('Recent activity'), node: ({ size }) => <section aria-label={tr('Recent activity')}>
      <SectionTitle action={tr('See All')} onAction={() => go('Transactions')}>{tr('Recent Activity')}</SectionTitle>
      <div className="card list-card">{(size === 'M' ? recent : txs.slice(0, size === 'S' ? 2 : 8)).map(t => <TransactionRow key={t.id} t={t} afterBalances={c.prefs?.showBalanceAfterTransaction !== false ? c.transactionBalances?.get(t.id) : undefined} show={show} refDate={refDate} selected={c.columnTxId === t.id} onOpen={c.openTx} />)}
        {!txs.length && <p className="empty">{tr('No transactions yet.')}</p>}</div>
    </section> },
  ];

  return <>
    <RootHeader title={tr('Wallet')} unread={c.unread} headerActions={[
      { icon: 'walletHeaderEdit', label: tr('Sort and view options'), onClick: () => setSheet({ name: 'walletView' }) },
      { icon: 'bell', label: tr('Notifications'), onClick: () => go('Notifications'), dot: c.unread },
      { icon: 'plus', label: tr('New account'), onClick: () => setAddPick(true), className: 'accent' },
    ]} />
    <div className="chip-bar wallet-chip-bar">
      <Chips adaptive label={tr('Filter wallet accounts')} items={FILTERS.map(key => ({ key, label: tr(FILTER_LABEL[key] || key) }))} value={walletFilter === 'Cash & Other' ? 'Others' : walletFilter} onChange={setWalletFilter} />
    </div>

    {walletFilter === 'All' && <EditableBoxes title={tr('Wallet')} boxes={boxes} layout={prefs.layouts?.wallet} editing={editing} onEdit={() => setEditing(true)} onDone={() => setEditing(false)} onChange={(l) => setPref('layouts', { ...(prefs.layouts || {}), wallet: l })} />}


    {walletFilter === 'Cards' && (cards.length ? <div className="adaptive-wallet-cards">
      <div>
        <CardDeck cards={cards} selectedId={selectedCard?.id} onSelect={setSelectedCardId} renderCard={cardVisual} orientation={wv.cardFormat === 'portrait' ? 'portrait' : 'landscape'} effect={wv.cardFormat === 'portrait' ? wv.fxPortrait : wv.fxLandscape} />
        <section className="card action-strip">
          {[['info', 'View Details', () => setSheet({ name: 'cardDetails' })], ['plus', 'Add amount', () => setAddAmount(selectedCard)], ['limits', 'Limits', () => c.openBudgets?.('budgets')], ['more', 'More', () => setSheet({ name: 'actions' })]].map(([icon, label, fn]) =>
            <button type="button" key={label} onClick={fn}><Icon name={icon} size={26} />{tr(label)}</button>)}
        </section>
        {selectedCard && (() => {
          const isCredit = selectedCard.cardKind === 'credit';
          const info = isCredit ? creditInfo(selectedCard) : null;
          const label = isCredit ? tr('Remaining credit') : tr('Available Balance');
          const amount = isCredit
            ? (info ? shown(show, money(info.available, selectedCard.currency)) : '—')
            : shown(show, money(selectedCard.balance, selectedCard.currency));
          return <button
            type="button"
            className={`card wallet-balance-spending-card${isCredit ? ' is-credit' : ' is-debit'}`}
            onClick={() => setSheet({ name: 'cards' })}
            aria-label={label}
          >
            <span className="wallet-balance-spending-copy">
              <small>{label}</small>
              <strong>{amount}</strong>
            </span>
            <span className="wallet-balance-spending-divider" aria-hidden="true" />
            <SpendingBars days={selectedCardSpending} />
            <Icon name="chevron" size={22} />
          </button>;
        })()}
      </div>
      <div>
        <SectionTitle action={tr('See All')} onAction={() => go('Transactions')}>{tr('Recent Transactions')}</SectionTitle>
        <section className="card list-card">{cardTx.map(t => <TransactionRow key={t.id} t={t} afterBalances={c.prefs?.showBalanceAfterTransaction !== false ? c.transactionBalances?.get(t.id) : undefined} show={show} refDate={refDate} selected={c.columnTxId === t.id} onOpen={c.openTx} />)}{!cardTx.length && <p className="empty">{tr('No transactions for this card yet.')}</p>}</section>
      </div>
    </div> : <EmptyState title={tr('No cards yet')} body={tr('Add a card, then dress it with any of 270+ stickers.')} preview={<div className="empty-preview" aria-hidden="true">
        <CardArt preview show a={{ id: 'sample-card', name: 'Your Bank', institution_name: 'Visa', mask: '1234', balance: 0, currency: 'PHP' }} />
      </div>}><button type="button" className="primary-button" onClick={() => setSheet({ name: 'account', type: 'card' })}>{tr('Add card')}</button></EmptyState>)}

    {(walletFilter === 'Bank Accounts' || walletFilter === 'E-Wallets' || walletFilter === 'Others' || walletFilter === 'Cash & Other') && <>
      {!['Others','Cash & Other'].includes(walletFilter) && <SectionTitle>{tr(walletFilter)}</SectionTitle>}
      {(list.length > 0 || (['Others', 'Cash & Other'].includes(walletFilter) && loyaltyCards.length > 0)) && renderAccounts(list, ['Others', 'Cash & Other'].includes(walletFilter))}
      {!list.length && !loyaltyCards.length && <EmptyState mascot="welcome" title={tr(`No ${walletFilter.toLowerCase()} yet`)} body={tr('Add an account to start organizing your finances.')}><button type="button" className="primary-button" onClick={() => setAddPick(true)}>{tr('Add account')}</button></EmptyState>}
    </>}


    {sheet?.name === 'walletView' && <Sheet title={tr('Sort & view')} subtitle={tr('Choose how accounts and cards appear in your wallet.')} onClose={() => setSheet(null)} label={tr('Sort and view')} className="wallet-menu-motion">
      <p className="mini-title wallet-sort-title">{tr('Sort accounts by')}</p>
      <div className="wallet-sort-row" role="group" aria-label={tr('Sort accounts by')}>{SORTS.map(([key, label]) => {
        const compactLabel = { 'balance-desc': 'High balance', 'balance-asc': 'Low balance', name: 'Name A–Z', type: 'Type' }[key];
        return <button type="button" key={key} className={`wallet-sort-option${wv.sort === key ? ' selected' : ''}`} aria-label={tr(label)} title={tr(label)} aria-pressed={wv.sort === key} onClick={() => setWv({ sort: key })}><span>{tr(compactLabel)}</span>{wv.sort === key && <Icon name="check" size={14} />}</button>;
      })}</div>
      <p className="mini-title wallet-view-title">{tr('Layout')}</p>
      <div className="seg-control wallet-view-control" ref={viewRow}>{VIEWS.map(([key, icon, label]) => <button type="button" key={key} className={wv.view === key ? 'selected' : ''} aria-pressed={wv.view === key} onClick={() => setWv({ view: key })}><Icon name={icon} size={17} /><span>{tr(label)}</span></button>)}</div>
      <p className="mini-title wallet-format-title">{tr('Card format')}</p>
      <div className="format-pick wallet-format-pick" role="group" aria-label={tr('Card format')}>{FORMATS.map(([key, label]) => {
        const locked = key === 'portrait' && !can('portraitCards');
        return <button type="button" key={key} className={`${wv.cardFormat === key ? 'selected' : ''}${locked ? ' locked' : ''}`} aria-pressed={wv.cardFormat === key} aria-label={locked ? `${tr(label)} (${PLAN_LABELS.pro})` : tr(label)} onClick={() => setWv({ cardFormat: key })}>
          <ScaledCard orientation={key}>{selectedCard ? cardVisual(selectedCard, key, true) : <CardArt orientation={key} formatSample a={{ id: 'fmt', name: 'Your Bank', institution_name: 'Your Bank', account_type: 'bank', mask: '1234', balance: 12500, currency: 'PHP', contactless: true, brand: 'blue' }} show={show} styleId="" cardNetwork="visa" />}</ScaledCard>
          {locked && <span className="format-lock" aria-hidden="true"><Icon name="lock" size={11} />{PLAN_LABELS.pro}</span>}
          <span className="wallet-format-label">{tr(label)}{wv.cardFormat === key && <Icon name="check" size={14} />}</span></button>;
      })}</div>
      {[['fxLandscape', 'Landscape animation', LANDSCAPE_FX], ['fxPortrait', 'Portrait animation', PORTRAIT_FX]].map(([key, title, list]) => <React.Fragment key={key}>
        <p className="mini-title wallet-fx-title">{tr(title)}</p>
        <div className="wallet-fx-row" role="group" aria-label={tr(title)}>{list.map(([fx, label]) => <button type="button" key={fx} className={`wallet-fx-option fx-${fx}${wv[key] === fx ? ' selected' : ''}`} aria-pressed={wv[key] === fx} onClick={() => setWv({ [key]: fx })}><span className="fx-glyph" aria-hidden="true"><i /><i /><i /></span><span>{tr(label)}</span></button>)}</div>
      </React.Fragment>)}
      {selectedCard && <button type="button" className="manage-button wallet-change-card-style" onClick={() => setSheet({ name: 'cardStyle' })}><Icon name="palette" size={17} /> {tr('Change card style')}</button>}
      <button type="button" className="manage-button wallet-edit-layout" onClick={() => { setEditing(true); setSheet(null); }}><Icon name="edit" size={18} /> {tr('Customize wallet')}</button>
    </Sheet>}

    {sheet?.name === 'cardStyle' && selectedCard && <CardStyleSheet account={selectedCard} show={show} holder={holder} current={styleOf(selectedCard)} onPick={pickStyle} onClose={() => setSheet(null)} />}

    {sheet?.name === 'cards' && <Sheet title={tr('Your Cards')} onClose={() => setSheet(null)}>
      <div className="sheet-list">{cards.map(a => <button type="button" key={a.id} className={`sheet-card${a.id === selectedCard?.id ? ' selected' : ''}`} onClick={() => { setSelectedCardId(a.id); setSheet(null); }}>
        <AccountBrandMark account={a} size={46} /><span className="account-main"><strong>{a.name}</strong><small>{mask(a)}</small></span><b>{shown(show, money(a.balance, a.currency))}</b>{a.id === selectedCard?.id && <Icon name="check" size={18} />}
      </button>)}</div>

    </Sheet>}
    {addAmount && <Sheet title={tr('Add amount')} subtitle={tr('Record money coming into {name}.', { name: addAmount.name })} onClose={() => setAddAmount(null)} label={tr('Add amount')}>
      <div className="sheet-list">
        <button type="button" className="sheet-card" onClick={() => { const id = addAmount.id; setAddAmount(null); c.openTransferTo(id); }}><Tile icon="transfer" tone="blue" size={42} radius={13} /><span className="account-main"><strong>{tr('Transfer')}</strong><small>{tr('Moved in from another of your accounts')}</small></span><Icon name="chevron" size={16} /></button>
        <button type="button" className="sheet-card" onClick={() => { const id = addAmount.id; setAddAmount(null); openForm('income', id); }}><Tile icon="edit" tone="green" size={42} radius={13} /><span className="account-main"><strong>{tr('Manual')}</strong><small>{tr('Cash deposit, salary, refund or any top-up')}</small></span><Icon name="chevron" size={16} /></button>
      </div>
      <p className="fineprint">{tr('MOVO records the amount; it does not move real money.')}</p>
    </Sheet>}
    {addPick && <Sheet className="new-account-sheet" title={tr('New account')} onClose={() => setAddPick(false)} label={tr('New account')}>
      <div className="sheet-list">{ADD_CHOICES.map(([type, icon, title, sub]) => <button type="button" data-guide-account={type} key={type} className="sheet-card" onClick={() => { setAddPick(false); setSheet({ name: ['loyalty', 'membership', 'rewards', 'tokens', 'other_card'].includes(type) ? 'loyalty' : 'account', type: type === 'other_card' ? 'other' : type }); }}><Tile icon={icon} tone="blue" size={42} radius={13} /><span className="account-main"><strong>{tr(title)}</strong><small>{tr(sub)}</small></span><Icon name="chevron" size={16} /></button>)}</div>
    </Sheet>}
    {/* Bank and card network icons show under every filter on iPhone, so the notice does too. */}
    {originalOnlyAssets() && accountsView.length > 0 && <BrandNotice />}
  </>;
}
