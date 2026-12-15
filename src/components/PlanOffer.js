import React, { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { PENDING_REFERRAL_EVENT, activateNativeReferral, clearPendingReferralCode, downloadUrl, pendingReferralCode, savePendingReferralCode, trialReferralCode } from '../lib/referrals';
import { canAnimate } from '../lib/motion';
import { useDocumentVisible } from '../lib/useDocumentVisible';
import { Sheet } from './ui';
import { apiUrl } from '../lib/platform';
import { MovoMark } from './MovoLogo';
import AriesMascot from './AriesMascot';
import { getStoreProducts, isNativePurchasePlatform, purchaseStoreProduct } from '../lib/nativePurchases';
import { STORE_OFFER_CHANGED, STORE_PRODUCT_BY_ID, annualSavingPercent, displayStoreProducts } from '../lib/storeProducts';
import { catalogAction } from '../lib/storeOperationQueue';
import { effectivePlan, PLAN_LABELS, PLUS_FEATURES } from '../lib/planAccess';
import SubscriptionLinks from './SubscriptionLinks';
import { t as tr } from '../lib/i18n';
import { money } from '../lib/format';

/*
 * MOVO plans: a compact comparison (swipe or tap a tab) and the first-month-free offer. Every verified first-time
 * account gets one month of Gold (server rule: claim_movo_trial); App.js starts it automatically after this sheet
 * if the person did not claim it here, so a referral code can still be entered first.
 */
const PLAN_CARDS = [
  { tier: 'free', style: 'plan-free', tagline: 'On this device', features: ['Unlimited records on this device', 'Export & import', 'Receipt attachments', 'NasrinAI answers from your records'] },
  { tier: 'pro', style: 'plan-pro', tagline: 'Sync and insights', features: ['Cloud Sync', 'Insights & briefings', 'Full NasrinAI', 'Receipt scanner', 'Portrait cards & animations', 'Custom Money Flow', 'Premium card styles & uploads', 'Gold badges'] },
  { tier: 'pro_plus', style: 'plan-plus', tagline: 'Everything, automated', features: ['Everything in Gold', 'Automatic logging', 'Glow and motion finish', 'Premium zodiac mascots', 'Platinum badges'], future: 'Advanced widgets arrive in a future release.' },
];
const planLabel = tier => tier === 'free' ? tr(PLAN_LABELS.free) : PLAN_LABELS[tier];
// Aries is included on every plan; the pose celebrates the selection, never an unverified purchase.
const PLAN_ARIES = ['welcome', 'cheering', 'celebrate'];

export function PlanComparison() {
  const rail = useRef(null);
  const [active, setActive] = useState(0);
  const select = index => { setActive(index); rail.current?.children[index]?.scrollIntoView?.({ behavior: canAnimate() ? 'smooth' : 'auto', block: 'nearest', inline: 'center' }); };
  return <div className="plan-selector">
    <div className="plan-comparison-companion" aria-hidden="true"><AriesMascot state={PLAN_ARIES[active]} size={88} /></div>
    <div className="plan-tabs" role="group" aria-label={tr('Compare plans')}>{PLAN_CARDS.map((plan, index) => <button type="button" key={plan.tier} aria-pressed={active === index} onClick={() => select(index)}>{planLabel(plan.tier)}</button>)}</div>
    <div className="plan-comparison" ref={rail} onScroll={event => { const node = event.currentTarget; const index = Math.round(node.scrollLeft / (node.firstElementChild?.getBoundingClientRect().width + 12 || 1)); setActive(Math.max(0, Math.min(2, index))); }} aria-label={tr('MOVO plans')}>
      {PLAN_CARDS.map(plan => <section className={`plan-detail-card ${plan.style}`} key={plan.tier} aria-label={tr('{plan} plan', { plan: planLabel(plan.tier) })}>
        <h3>{planLabel(plan.tier)}</h3><p className="plan-tagline">{tr(plan.tagline)}</p>
        <ul>{plan.features.map(feature => <li key={feature}><Icon name="check" size={14} strokeWidth={2.4} />{tr(feature)}</li>)}</ul>
        {plan.future && <small>{tr(plan.future)}</small>}
      </section>)}
    </div>
  </div>;
}

const PLANS = [
  { tier: 'free', tone: 'color', features: ['Unlimited records on this device', 'Export & import', 'Receipt attachments', 'NasrinAI answers from your records'] },
  { tier: 'pro', tone: 'gold', features: ['Cloud Sync', 'Insights & briefings', 'Full NasrinAI', 'Receipt scanner', 'Custom Money Flow', 'Zodiac & glow Home headers', 'Gold badges & app icons'] },
  { tier: 'pro_plus', tone: 'platinum', features: ['Automatic logging', 'Glow and motion finish', 'Premium card styles & uploads', 'Platinum badges & app icons'] },
];

// The comparison table (owner, 2026-12-14): one row per feature, a column per plan. Rows come from PLANS, so a
// feature added to a plan appears in the table too: Free's rows are in every plan, Gold's in Gold and Platinum.
export const PLAN_TABLE = PLANS.flatMap((plan, from) => plan.features.map(feature => ({ feature, tiers: PLANS.map((_, i) => i >= from) })));

// A generated backdrop (owner, 2026-12-14): four soft glows in the selected plan's colours drift across the sheet
// and fade between colours, plus a few still sparkles. Colours follow the tier through CSS; motion is transform and
// opacity only, pauses while the page is hidden and is off with reduced motion.
function PlanSky() {
  const visible = useDocumentVisible();
  return <div className={`plan-sky${visible ? '' : ' is-paused'}`} aria-hidden="true"><i /><i /><i /><i /><b /><b /><b /><b /></div>;
}

function PlanTable({ selected }) {
  return <table className="plan-table" data-selected={selected}>
    <caption className="sr-only">{tr('Compare plans')}</caption>
    <colgroup><col /><col className="plan-table-tier" /><col className="plan-table-tier" /><col className="plan-table-tier" /></colgroup>
    <thead><tr><td />{PLANS.map((plan, i) => <th scope="col" key={plan.tier} className={`tier-${plan.tier}${i === selected ? ' is-selected' : ''}`}>
      <MovoMark size={18} tone={plan.tone} /><span>{planLabel(plan.tier)}</span>
    </th>)}</tr></thead>
    <tbody>{PLAN_TABLE.map(row => <tr key={row.feature}>
      <th scope="row">{tr(row.feature)}</th>
      {row.tiers.map((included, i) => <td key={PLANS[i].tier} className={i === selected ? 'is-selected' : undefined}>
        {included ? <Icon name="check" size={15} strokeWidth={2.6} /> : <span className="plan-table-none" aria-hidden="true" />}
        <span className="sr-only">{included ? tr('Included') : tr('Not included')}</span>
      </td>)}
    </tr>)}</tbody>
  </table>;
}

/*
 * One compact panel shows the billing period, plan features, and one action. Live store prices take priority over
 * cached prices and the PHP reference prices.
 */
export default function PlanOffer({ session, entitlement, onRefresh, onClose, onSignIn, onPlans, onOpenCloudSettings, onOpenTerms, cloudMode = true, feature, currency = 'PHP' }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [period, setPeriod] = useState('monthly');
  const [products, setProducts] = useState([]);
  const [storeIssue, setStoreIssue] = useState('');
  const [storeLoading, setStoreLoading] = useState(true);
  const [storeTry, setStoreTry] = useState(0);
  const [showStores, setShowStores] = useState(false);
  // A friend's code from a download link (?ref=M78038) is filled in, ready to use.
  // The field is part of the panel from the first frame (owner, 2026-11-12): no "Have a referral code?" step and no
  // waiting for sign-in or the plan check to load.
  const [code, setCode] = useState(() => pendingReferralCode());
  // A code from a Google Play download link can arrive a moment after the app opens; fill it in if the field is empty.
  useEffect(() => {
    const fill = (event) => setCode(current => current || event.detail || '');
    window.addEventListener(PENDING_REFERRAL_EVENT, fill);
    return () => window.removeEventListener(PENDING_REFERRAL_EVENT, fill);
  }, []);
  const eligible = !entitlement || entitlement.trialEligible;
  const plan = effectivePlan(entitlement);
  const onTrial = entitlement?.source === 'trial' && plan === 'pro';
  const requiredTier = PLUS_FEATURES.includes(feature) ? 'pro_plus' : 'pro';
  const [index, setIndex] = useState(() => (requiredTier === 'pro_plus' || plan === 'pro_plus' ? 2 : 1));
  const native = isNativePurchasePlatform();
  useEffect(() => {
    let live = true;
    if (native) {
      setStoreIssue('');
      setStoreLoading(true);
      setProducts([]);
      getStoreProducts()
        .then(items => { if (!live) return; setProducts(items || []); setStoreIssue(items?.length ? '' : 'empty'); })
        .catch(() => { if (live) { setProducts([]); setStoreIssue('failed'); } })
        .finally(() => { if (live) setStoreLoading(false); });
    }
    return () => { live = false; };
  }, [native, storeTry, session?.user?.id]);
  const selected = PLANS[index];
  useEffect(() => {
    setShowStores(false);
    setError('');
  }, [index, period, session?.user?.id]);
  const displayed = displayStoreProducts(products);
  const productFor = (tier, which) => displayed.find(item => item.tier === tier && item.period === which);
  const retryStore = () => { setError(''); setStoreLoading(true); setProducts([]); setStoreTry(n => n + 1); };
  // Fresh store prices take precedence over cached quotes and the approved PHP reference.
  const tilePrice = (tier) => {
    if (tier === 'free') return money(0, currency);
    const item = productFor(tier, period);
    return item ? <>{item.priceString}<wbr />/{tr(period === 'monthly' ? 'mo' : 'yr')}</> : tr('Price in app');
  };
  // "Save 20%" on each paid plan once Annual is chosen (owner, 2026-11-12); worked out from that plan's store prices
  // whenever they are loaded, else the owner's annual pricing.
  const tileSaving = (tier) => tier === 'free' || period !== 'annual' ? 0
    : annualSavingPercent([{ monthly: productFor(tier, 'monthly'), annual: productFor(tier, 'annual') }]);
  const claim = async () => {
    // Signed out: keep the typed code on this device, so it is filled in again after signing in.
    if (!session?.access_token) { savePendingReferralCode(code, { submitAfterSignIn: true }); onSignIn(); return; }
    setBusy(true); setError('');
    try {
      // Short codes such as M78038 (any case, spaces ignored); older 24-character codes still work.
      const entered = trialReferralCode(code);
      if (entered === null) throw new Error(tr('Could not start the free month. Check the referral code, then try again.'));
      const response = await fetch(apiUrl('/api/purchases/trial'), {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
        body: JSON.stringify({ ...(entered ? { referralCode: entered } : {}) }),
      });
      if (response.status === 429) throw new Error(tr('Too many tries. Try the code again in an hour.'));
      if (!response.ok) throw new Error(tr('Could not start the free month. Check the referral code, then try again.'));
      if (entered) {
        if (pendingReferralCode() === entered) clearPendingReferralCode();
        activateNativeReferral(session).catch(() => false);
      }
      await onRefresh(); onClose();
    } catch (cause) { setError(cause.message); } finally { setBusy(false); }
  };
  const purchase = async (product) => {
    if (!session?.access_token) { onSignIn(); return; }
    if (busy || !native || !product) return;
    setBusy(true); setError('');
    try { await purchaseStoreProduct(product, session); await onRefresh(); onClose(); }
    catch (cause) {
      if (cause?.code === STORE_OFFER_CHANGED) {
        setProducts([]);
        setStoreIssue('');
      } else setError(cause?.message || tr('Purchase could not be verified.'));
    } finally { setBusy(false); }
  };
  // A request to write remotely needs the cloud connection.
  if (feature === 'cloudWrite' && !cloudMode) return <Sheet title={tr('Local mode active')} label={tr('Offline feature access')} className="local-mode-sheet" onClose={onClose}>
    <div className="local-mode-content">
      <p>{tr('Saved records and verified plan features are available offline. Sync and purchases need a connection.')}</p>
      <div className="local-mode-detail"><Icon name="check" size={18} /><span>{tr('Local Storage: records stay on this device.')}</span></div>
      <div className="local-mode-detail"><Icon name="shield" size={18} /><span>{tr('Subscriptions are billed and managed by Apple or Google. Cancel in your store account to stop renewal.')}</span></div>
      {onOpenCloudSettings && <button type="button" className="primary-button local-mode-action" onClick={onOpenCloudSettings}>{tr('Cloud Sync settings')}</button>}
    </div>
  </Sheet>;

  // Each plan's action and notes, worked out for every plan so all three detail views can be laid out at once.
  const viewFor = (item) => {
    const name = planLabel(item.tier);
    const current = item.tier === plan && !(item.tier === 'pro' && onTrial);
    const trial = item.tier === 'pro' && eligible && !current && !onTrial;
    const itemProduct = products.find(p => p.priceString && STORE_PRODUCT_BY_ID[p.productIdentifier]?.tier === item.tier && STORE_PRODUCT_BY_ID[p.productIdentifier]?.period === period);
    const itemCatalog = catalogAction({ native, loading: storeLoading, hasProduct: !!itemProduct });
    let act;
    if (current) act = { label: tr('Current plan'), disabled: true };
    else if (item.tier === 'free') act = plan === 'free' ? { label: tr('Current plan'), disabled: true } : { label: tr('Plans & purchases'), run: onPlans };
    else if (trial) act = { label: busy ? tr('Starting…') : session?.access_token ? tr('Start my free month') : tr('Sign in to claim my free month'), run: claim };
    else if (!session?.access_token) act = { label: tr('Sign in to continue'), run: onSignIn };
    else if (itemCatalog === 'purchase') act = { label: busy ? tr('Please wait…') : tr('Continue with {plan}', { plan: name }), run: () => purchase(itemProduct) };
    // The web app can send someone to the official apps. Only a live native offer can start a purchase.
    else if (itemCatalog === 'web') act = { label: tr('Continue with {plan}', { plan: name }), stores: true, run: () => setShowStores(open => !open) };
    // On a phone, say why the store had nothing to sell and let the person ask again, instead of a silent grey button.
    else if (itemCatalog === 'retry') act = { label: tr('Try again'), run: retryStore,
      note: storeIssue === 'failed'
        ? tr('The store could not load MOVO subscriptions. Check your connection and that MOVO was installed from the App Store or Google Play, then try again.')
        : storeIssue === 'empty'
          ? tr('The store has no MOVO subscriptions for this account yet. Install MOVO from its App Store or Google Play listing (testers: use the testing link), then try again.')
          : tr('Store products are not available right now.') };
    else act = { label: tr('Checking…'), disabled: true, loading: true };
    const itemPrice = item.tier === 'free' ? null : productFor(item.tier, period);
    const itemOther = item.tier === 'free' ? null : productFor(item.tier, period === 'monthly' ? 'annual' : 'monthly');
    const itemSaving = item.tier === 'free' ? 0 : annualSavingPercent([{ monthly: productFor(item.tier, 'monthly'), annual: productFor(item.tier, 'annual') }]);
    return { item, current, trial, act, price: itemPrice, other: itemOther, saving: itemSaving };
  };
  const views = PLANS.map(viewFor);
  const view = views[index];
  const action = view.act;

  return <Sheet center label={tr('MOVO plans')} size="wide" className={`plan-offer-sheet plan-panel tier-${selected.tier}`} onClose={onClose}>
    <PlanSky />
    <div className="plan-panel-welcome">
      <AriesMascot className="plan-aries" state={busy ? 'thinking' : error ? 'reminder' : PLAN_ARIES[index]} size={64} />
      <div className="plan-panel-head">
        <h2>{feature ? tr('Unlock with {plan}', { plan: PLAN_LABELS[requiredTier] }) : tr('Upgrade MOVO')}</h2>
      </div>
    </div>
    <div className="plan-offer-scroll">
      <div className="plan-period" role="group" aria-label={tr('Billing period')}>
        {[['monthly', 'Monthly'], ['annual', 'Annual']].map(([id, label]) => <button type="button" key={id} disabled={busy} aria-pressed={period === id} className={period === id ? 'selected' : ''} onClick={() => setPeriod(id)}>{tr(label)}</button>)}
      </div>
      <div className="plan-tiles" role="radiogroup" aria-label={tr('Compare plans')}>
        {PLANS.map((item, i) => <button type="button" role="radio" disabled={busy} aria-checked={index === i} key={item.tier} className={`plan-tile tier-${item.tier}${index === i ? ' selected' : ''}`} onClick={() => setIndex(i)}>
          {item.tier === plan ? <small className="plan-tile-badge">{onTrial && item.tier === 'pro' ? tr('Free month') : tr('Current')}</small>
            : tileSaving(item.tier) > 0 && <small className="plan-tile-badge is-save" key="save">{tr('Save {n}%', { n: tileSaving(item.tier) })}</small>}
          <MovoMark size={26} tone={item.tone} />
          <strong>{planLabel(item.tier)}</strong>
          <span className={`plan-tile-price${item.tier !== 'free' && !productFor(item.tier, period) ? ' is-note' : ''}`}>{tilePrice(item.tier)}</span>
        </button>)}
      </div>
      {/* All three plan views share one grid cell and only the selected one is visible, so the panel keeps the
          height of the tallest plan and does not jump when another plan or billing period is chosen (owner, 2026-12-02). */}
      <PlanTable selected={index} />
      <div className="plan-stage">
        {views.map((v, i) => {
          const on = i === index;
          const free = v.item.tier === 'free';
          return <div className={`plan-view tier-${v.item.tier}${on ? ' is-active' : ''}`} key={v.item.tier} aria-hidden={on ? undefined : 'true'} inert={on ? undefined : ''}>
            <div className="plan-price" aria-live={on ? 'polite' : undefined}>
              {v.trial ? <><MovoMark size={22} tone="white" /><strong>{tr('1 month free')}</strong></>
                : <><strong>{free ? money(0, currency) : v.price ? v.price.priceString : tr('Price in app')}</strong>{(free || v.price) && <span>/ {tr(period === 'monthly' ? 'month' : 'year')}</span>}</>}
              {v.trial ? <small className="plan-trial-note">{tr('No payment, no automatic charge')}</small>
                : !free && v.other ? <small>{tr('or {price} / {period}', { price: v.other.priceString, period: tr(period === 'monthly' ? 'year' : 'month') })}{v.saving > 0 && period === 'monthly' ? <em> {tr('(save {n}%)', { n: v.saving })}</em> : null}</small>
                  : null}
            </div>
            {v.trial && <input className="plan-referral-input" maxLength={24} value={code} onChange={e => setCode(e.target.value)} placeholder={tr('Referral code, e.g. M78038')} aria-label={tr('Referral code')} autoCapitalize="none" autoComplete="off" tabIndex={on ? undefined : -1} />}
            <p className="plan-fine" role={on ? 'status' : undefined}>
              {free ? null : v.trial ? tr('The free month ends on its own; nothing renews.') : tr('Auto-renews unless canceled.')}
              {!free && v.price && v.price.priceSource !== 'store' && <> {tr('Prices may vary by store and region.')}</>}
              {!free && <> {onOpenTerms ? <button type="button" className="link-button" tabIndex={on ? undefined : -1} onClick={onOpenTerms}>{tr('Terms apply.')}</button> : tr('Terms apply.')}</>}
            </p>
          </div>;
        })}
      </div>
    </div>
    <div className="plan-panel-foot">
      {action.note && <p role="status" className="plan-fine plan-store-note">{action.note}</p>}
      {error && <p role="alert" className="form-error">{error}</p>}
      <button type="button" className={`plan-cta tier-${selected.tier}`} disabled={busy || action.disabled} aria-busy={busy || !!action.loading} aria-expanded={action.stores ? showStores : undefined} onClick={action.run}>{action.label}</button>
      {action.stores && showStores && <div className="plan-store-options">
        <p className="plan-fine" role="status">{tr('Subscribe in the MOVO iOS or Android app.')}</p>
        <a href={downloadUrl('ios')} target="_blank" rel="noopener noreferrer">{tr('App Store')}<Icon name="external" size={15} /></a>
        <a href={downloadUrl('android')} target="_blank" rel="noopener noreferrer">{tr('Google Play')}<Icon name="external" size={15} /></a>
      </div>}
      <SubscriptionLinks session={session} onSignIn={onSignIn} onRefresh={() => onRefresh?.()} className="plan-fine" />
    </div>
  </Sheet>;
}
