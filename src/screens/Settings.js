import { usePlan } from '../lib/PlanContext';
import { MovoMark } from '../components/MovoLogo';
import LaunchRecognition from '../components/LaunchRecognition';
import AppIconPicker from '../components/AppIconPicker';
import { PLAN_LABELS, effectivePlan } from '../lib/planAccess';
import PlanBadge from '../components/PlanBadge';
import { STORE_OFFER_CHANGED, displayStoreProducts } from '../lib/storeProducts';
import { catalogAction } from '../lib/storeOperationQueue';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Browser } from '@capacitor/browser';
import Icon, { NasrinMark } from '../components/Icon';
import { SubHeader, Toggle, Sheet } from '../components/ui';
import { t as tr } from '../lib/i18n';
import { longDate, money } from '../lib/format';
import { scrollAppTo } from '../lib/appScroll';
import { countryName } from '../lib/regions';
import { mascotTheme } from '../lib/mascotTheme';
import { SCENERIES, BACKGROUNDS, WINTER, SEASON_TILES, isWinter, PHOTO, toSceneryPhoto } from '../lib/scenery';
import { effectiveScenery, seasonFor, seasonalOn } from '../lib/seasonalScenery';
import { defaultScenery, GLOWS, HERO_FEATURE, ZODIAC, glowBackground, isPremiumHero, zodiacBackground } from '../lib/homeHero';
import { enablePush, pushSupported, pushGranted } from '../lib/alerts';
import { FONT_SIZES, FONT_STYLES, fontStyleOf } from '../lib/fontPrefs';
import { DEFAULT_DEPTH, depthLabel, depthOf } from '../lib/depth';
import { lockState, setPasscode, removeLock, validPasscode, biometricAvailable, enableBiometric, disableBiometric, verifyPasscode } from '../lib/appLock';
import { getStoreProducts, getStoreEntitlements, purchaseStoreProduct, syncStorePurchases, isNativePurchasePlatform } from '../lib/nativePurchases';
import SubscriptionLinks, { SubscriptionPolicies } from '../components/SubscriptionLinks';
import { openAppleLicense } from '../components/AppleLicense';
import { nativePlatform } from '../lib/platform';
import { accountAIConsent, readAIConsent, setAIConsent, watchAIConsent } from '../lib/aiConsent';
import { hasQuestionReader, questionReaderStatus } from '../lib/questionReader';
import { usePillGlide } from '../lib/pillGlide';

export const ACCENTS = [['green', '#086b3a'], ['blue', '#2f6bff'], ['purple', '#7c4dff'], ['orange', '#ff8a1f'], ['red', '#d32f2f'], ['yellow', '#f4d81c'], ['slate', '#334155']];
export const THEMES = [
  ['system', 'System (Default)', 'Follows your device setting', 'contrast'],
  ['light', 'Light', 'Clean and minimal', 'sun'],
  ['dark', 'Dark', 'Bold and modern', 'moon'],
  ['blue', 'Blue', 'Calm and focused', 'palette'],
  ['purple', 'Purple', 'Creative and fresh', 'palette'],
  ['orange', 'Orange', 'Warm and energetic', 'palette'],
];
const SEGMENTS = [['light', 'Light', 'sun'], ['dark', 'Dark', 'moon'], ['system', 'System', 'contrast'], ['custom', 'Custom', 'palette']];
const segmentOf = (theme) => (['blue', 'purple', 'orange'].includes(theme) ? 'custom' : theme);
const APPLE_MODEL_STATUS = {
  ready: 'Ready. This device works out what you ask, and MOVO adds up your records. Your question stays here.',
  off: 'Turn on Apple Intelligence in the Settings app to ask MOVO in your own words.',
  downloading: 'Apple Intelligence is still downloading on this device. Please try again later.',
  language: 'Apple Intelligence does not support your MOVO language yet.',
  device: 'Apple Intelligence needs iOS 26 or later on a supported iPhone or iPad.',
};
const settingDescriptionId = (title) => `setting-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-description`;

export function applyTheme(c, theme) {
  c.setPref('theme', theme);
  if (['blue', 'purple', 'orange'].includes(theme)) c.setPref('accent', theme);
}

export function ThemePicker({ c, compact }) {
  const { prefs, setPref } = c;
  const { can } = usePlan();
  const activeAccent = mascotTheme(prefs, can('premiumMascots')) ? 'matched' : prefs.accent;
  const current = segmentOf(prefs.theme);
  return <>
    <section className="theme-segments" role="radiogroup" aria-label={tr('App appearance')}>
      {SEGMENTS.map(([key, label, icon]) => <button type="button" key={key} role="radio" aria-checked={current === key} className={current === key ? 'selected' : ''}
        onClick={() => (key === 'custom' ? c.setSheet({ name: 'themes' }) : applyTheme(c, key))}>
        <span className={`seg-art seg-${key}`}><Icon name={icon} size={compact ? 22 : 26} />{current === key && <i className="check-badge"><Icon name="check" size={11} strokeWidth={3} /></i>}</span><span className="seg-label">{tr(label)}</span>
      </button>)}
    </section>
    <h3 className="mini-title">{compact ? tr('App Theme Color') : tr('Accent Color')}</h3>
    <div className="accent-row" role="radiogroup" aria-label={tr('Accent color')}>
      {ACCENTS.map(([key, color]) => <button type="button" key={key} role="radio" aria-checked={activeAccent === key} aria-label={tr('{name} accent', { name: tr(key[0].toUpperCase() + key.slice(1)) })} className={activeAccent === key ? 'selected' : ''} style={{ '--dot': color }} onClick={() => setPref('accent', key)}>{activeAccent === key && <Icon name="check" size={16} strokeWidth={3} />}</button>)}
    </div>
    <NavAccentPicker c={c} />
  </>;
}

/** Gold and Platinum only: the bottom navigation can use the plan colour instead of the app accent. */
export function NavAccentPicker({ c }) {
  const plan = c.subscriptionPlan;
  if (!['pro', 'pro_plus'].includes(plan) || c.entitlement?.source === 'trial') return null;
  const tierName = plan === 'pro_plus' ? tr('Platinum') : tr('Gold');
  const value = c.prefs.navAccent === 'plan' ? 'plan' : 'app';
  return <>
    <h3 className="mini-title">{tr('Navigation accent')}</h3>
    <div className="nav-accent-options" role="radiogroup" aria-label={tr('Navigation accent')}>
      {[['plan', tierName, plan === 'pro_plus' ? 'platinum' : 'gold'], ['app', tr('App accent'), 'app']].map(([key, label, swatch]) => <button type="button" key={key} role="radio" aria-checked={value === key} className={value === key ? 'selected' : ''} onClick={() => c.setPref('navAccent', key)}>
        <span className={`nav-accent-swatch swatch-${swatch}`} aria-hidden="true" />{label}
      </button>)}
    </div>
  </>;
}

export function ThemeSheet({ c }) {
  const { prefs } = c;
  return <Sheet title={tr('Choose Theme')} subtitle={tr('Personalize your app experience.')} onClose={() => c.setSheet(null)}>
    <div className="theme-list">
      {THEMES.map(([key, name, sub]) => <button type="button" key={key} className={`theme-option${prefs.theme === key ? ' selected' : ''}`} onClick={() => { applyTheme(c, key); c.setSheet(null); }} role="radio" aria-checked={prefs.theme === key}>
        <span className={`theme-art art-${key}`} /><span className="account-main"><strong>{tr(name)}</strong><small>{tr(sub)}</small></span>
        <span className="radio">{prefs.theme === key && <Icon name="check" size={13} strokeWidth={3} />}</span>
      </button>)}
    </div>
    <label className="custom-color"><span>{tr('Custom accent')}</span><input type="color" aria-label={tr('Custom accent color')} value={prefs.customColor} onChange={e => { c.setPref('customColor', e.target.value); c.setPref('accent', 'custom'); }} /></label>
  </Sheet>;
}

export function NavPreview({ accentName }) {
  return <div className={`nav-preview accent-${accentName}`} role="group" aria-label={tr('Navigation preview')}>
    {[['home', true], ['wallet'], ['spark'], ['list'], ['user']].map(([icon, on], i) => i === 2
      ? <span key="orb" className="orb small"><NasrinMark size={22} /></span>
      : <span key={icon} className={on ? 'on' : ''}><Icon name={icon} size={22} strokeWidth={1.8} filled={on} /></span>)}
  </div>;
}

function Row({ guide, icon, title, sub, right, onClick, chevron = true, danger, status, titleOnly = false }) {
  const Tag = onClick ? 'button' : 'div';
  const descriptionId = sub ? settingDescriptionId(title) : undefined;
  return <Tag data-guide={guide} type={onClick ? 'button' : undefined} aria-disabled={!onClick && status ? 'true' : undefined}
    aria-label={titleOnly && onClick ? tr(title) : undefined} aria-describedby={titleOnly && onClick ? descriptionId : undefined}
    className={`menu-row${danger ? ' danger' : ''}${status ? ' unavailable-row' : ''}`} onClick={onClick}>
    <span className="menu-icon bare"><Icon name={icon} size={20} /></span>
    <span className="menu-main"><strong>{tr(title)}</strong>{sub && <small id={descriptionId} className={titleOnly ? 'sr-only' : undefined}>{tr(sub)}</small>}</span>{right}{status && <span className="pill tone-gray">{tr(status)}</span>}{chevron && onClick && <Icon name="chevron" size={16} />}
  </Tag>;
}


/** Approximate space MOVO uses in this browser's storage. */
export function storageUsed() {
  try { return Object.keys(localStorage).filter(k => k.startsWith('movo.')).reduce((n, k) => n + k.length + (localStorage.getItem(k) || '').length, 0) * 2; } catch { return 0; }
}
const fmtBytes = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** Turns browser alerts on (asking permission) or off; explains when the browser says no. */
export async function togglePush(c, on) {
  if (!on) { c.setPref('push', false); return; }
  const result = await enablePush();
  if (result === 'granted') { c.setPref('push', true); c.notify(tr('Alerts are on for this device.')); }
  else if (result === 'unsupported') c.notify(tr('This browser cannot show alerts. On iPhone, add Movo to your Home Screen first.'));
  else c.notify(tr('Alerts are blocked in your browser settings for this site.'));
}

/** Set, change or remove the app-lock passcode. */
function AppleModelSheet({ c, status, onClose }) {
  const ready = status === 'ready';
  return <Sheet center title={tr('Apple Intelligence')} subtitle={tr(APPLE_MODEL_STATUS[status])} onClose={onClose} label={tr('Apple Intelligence')}>
    <div className="sheet-actions"><button type="button" className="primary-button" onClick={() => { onClose(); if (ready) c.openVoice?.(); }}>{ready ? tr('Ask on this device') : tr('Done')}</button></div>
  </Sheet>;
}

function LockSheet({ c, onClose }) {
  const state = lockState();
  const [step, setStep] = useState(state.enabled ? 'current' : 'new');
  const [pin, setPin] = useState('');
  const [first, setFirst] = useState('');
  const [error, setError] = useState('');
  const next = async (e) => {
    e.preventDefault(); setError('');
    if (step === 'current') { if (await verifyPasscode(pin)) { setStep('manage'); setPin(''); } else setError(tr('Wrong passcode. Try again.')); return; }
    if (!validPasscode(pin)) { setError(tr('Use 4 to 6 digits.')); return; }
    if (step === 'new') { setFirst(pin); setPin(''); setStep('confirm'); return; }
    if (pin !== first) { setError(tr('The passcodes do not match.')); setPin(''); setStep('new'); return; }
    await setPasscode(pin, c.session?.user?.id); c.notify(tr('App lock is on.')); onClose();
  };
  if (step === 'manage') return <Sheet center title={tr('App Lock')} onClose={onClose} label={tr('App Lock')}>
    <div className="sheet-list">
      <button type="button" className="sheet-card" onClick={() => setStep('new')}><span className="account-main"><strong>{tr('Change passcode')}</strong></span></button>
      <button type="button" className="sheet-card danger-text" onClick={() => { removeLock(); c.notify(tr('App lock is off.')); onClose(); }}><span className="account-main"><strong>{tr('Turn off app lock')}</strong></span></button>
    </div>
  </Sheet>;
  const title = step === 'current' ? tr('Enter current passcode') : step === 'confirm' ? tr('Confirm passcode') : tr('Choose a passcode');
  return <Sheet center title={tr('App Lock')} subtitle={tr('Locks Movo on this device when you open it or come back after a minute. It does not encrypt your records.')} onClose={onClose} label={tr('App Lock')}>
    <form className="sheet-form" onSubmit={next}>
      <label>{title}<input type="password" inputMode="numeric" autoComplete="off" pattern="[0-9]*" maxLength={6} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} autoFocus aria-label={title} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="sheet-actions"><button type="button" className="secondary-button" onClick={onClose}>{tr('Cancel')}</button><button type="submit" className="primary-button">{step === 'confirm' ? tr('Turn on') : tr('Continue')}</button></div>
    </form>
  </Sheet>;
}

/** Store purchases are verified server-side; the store supplies localized price metadata. */
export function UsageSheet({ c, onClose }) {
  const [storeProducts, setStoreProducts] = useState([]);
  const [storeLoading, setStoreLoading] = useState(true);
  const [storeIssue, setStoreIssue] = useState('');
  const [storeTry, setStoreTry] = useState(0);
  // Opens on the plan MOVO already verified at launch (c.entitlement), so the current plan shows at once; the sheet
  // then re-checks in the background and updates quietly. It never shows "Free" for a plan it has not checked yet.
  const [verifiedPlan, setVerifiedPlan] = useState(null);
  const ownerId = c.session?.user?.id;
  const storeEntitlement = verifiedPlan?.ownerId === ownerId ? verifiedPlan?.entitlement : null;
  const setStoreEntitlement = entitlement => setVerifiedPlan({ ownerId, entitlement });
  const shownEntitlement = storeEntitlement || c.entitlement || null;
  const planKnown = !!storeEntitlement || !!c.entitlement || !!c.entitlementReady || !c.session?.access_token;
  const [purchaseBusy, setPurchaseBusy] = useState(false);
  const [checkFailed, setCheckFailed] = useState(false);
  const [purchaseMessage, setPurchaseMessage] = useState('');
  const nativePurchases = isNativePurchasePlatform();
  const signedIn = !!c.session?.access_token;
  const signIn = c.startAccount ? () => { onClose(); c.startAccount('signin'); } : undefined;

  useEffect(() => {
    let live = true;
    if (!c.session?.access_token) return () => { live = false; };
    (nativePurchases ? syncStorePurchases(c.session) : getStoreEntitlements(c.session)).then((entitlement) => {
      if (live) setVerifiedPlan({ ownerId, entitlement });
    }).catch(() => {
      // Keep showing the plan verified at launch; only say so when there is none to show.
      if (live && !c.entitlement) { setCheckFailed(true); setPurchaseMessage(tr('Could not load your verified subscription status.')); }
    });
    return () => { live = false; };
  }, [c.session?.access_token, nativePurchases, ownerId]);

  useEffect(() => {
    let live = true;
    if (!nativePurchases || !c.session?.access_token) return () => { live = false; };
    setStoreProducts([]);
    setStoreIssue('');
    setStoreLoading(true);
    getStoreProducts().then(items => { if (live) { setStoreProducts(items || []); setStoreIssue(items?.length ? 'partial' : 'empty'); } })
      .catch(() => { if (live) { setStoreProducts([]); setStoreIssue('failed'); } })
      .finally(() => { if (live) setStoreLoading(false); });
    return () => { live = false; };
  }, [nativePurchases, c.session?.user?.id, c.session?.access_token, storeTry]);

  const retryStore = () => { setStoreLoading(true); setStoreIssue(''); setStoreProducts([]); setPurchaseMessage(''); setStoreTry(n => n + 1); };

  const runPurchase = async (product) => {
    setPurchaseBusy(true); setPurchaseMessage('');
    try {
      await purchaseStoreProduct(product, c.session);
      const value = await getStoreEntitlements(c.session);
      setStoreEntitlement(value); await c.refreshEntitlement?.();
      setPurchaseMessage(effectivePlan(value) === 'free' ? tr('Could not load your verified subscription status.') : tr('Your subscription is active.'));
    } catch (error) {
      if (error?.code === STORE_OFFER_CHANGED) { setStoreProducts([]); setStoreIssue(''); }
      else setPurchaseMessage(error?.message || tr('Purchase could not be verified.'));
    } finally { setPurchaseBusy(false); }
  };

  const stats = [
    [tr('Transactions'), String(c.txs?.length || 0)],
    [tr('Accounts'), String(c.accountsView?.length || 0)],
    [tr('Subscriptions'), String(c.subscriptions?.length || 0)],
    [tr('Storage'), fmtBytes(storageUsed())],
  ];

  // One compact summary of the current plan; the plan comparison lives in the plans panel only.
  // Free shows no second line: the mode pill already says where records are kept.
  const tier = !planKnown ? 'checking' : effectivePlan(shownEntitlement);
  const priceRows = displayStoreProducts(storeProducts);
  const planName = tier === 'checking' ? (checkFailed ? '—' : tr('Checking…')) : tier === 'free' ? tr('Free') : PLAN_LABELS[tier];
  const planNote = tier === 'checking' || tier === 'free' ? ''
    : shownEntitlement.expiresAt ? tr('Active until {date}', { date: longDate(shownEntitlement.expiresAt) }) : tr('Active');

  return <Sheet center title={tr('Plan & Usage')} onClose={onClose} label={tr('Plan & Usage')} className="plan-usage-sheet">
    {!c.cloudMode && <p className="form-hint" role="status">{tr('Saved records and verified plan features are available offline. Sync and purchases need a connection.')}</p>}
    <div className={`plan-usage-current tier-${tier}`} aria-busy={tier === 'checking' ? 'true' : undefined}>
      <span className="plan-usage-mark" aria-hidden="true"><MovoMark size={24} tone={tier === 'pro_plus' ? 'platinum' : tier === 'pro' ? 'gold' : 'color'} /></span>
      <span className="plan-usage-name"><strong>{planName}</strong>{planNote && <small>{planNote}</small>}</span>
      <span className="plan-usage-mode">{c.cloudMode ? tr('Cloud') : tr('On this device')}</span>
    </div>
    <ul className="plan-usage-stats">{stats.map(([k, v]) => <li key={k}><strong>{v}</strong><small>{k}</small></li>)}</ul>
    {!c.session?.access_token && <p className="form-hint">{tr('Sign in to MOVO to link and restore your store purchases.')}</p>}
    <h3 className="group-title">{tr('Available plans')}</h3>
    <div className="form-hint plan-usage-fineprint">
      {tr('Auto-renews unless canceled.')}
      <SubscriptionPolicies onOpenTerms={() => { onClose(); c.openLegal('TermsOfService'); }}
        onOpenPrivacy={() => { onClose(); c.openLegal('PrivacyPolicy'); }} />
    </div>
    {nativePurchases ? <div className="card plan-store-prices">
      {priceRows.map(product => {
        const liveProduct = storeProducts.find(item => item.productIdentifier === product.productIdentifier);
        const action = catalogAction({ native: nativePurchases, loading: storeLoading, hasProduct: !!liveProduct && product.priceSource === 'store' });
        const trial = action === 'purchase' && liveProduct?.freeMonth === true && tier !== product.tier;
        return <div className="settings-row" key={product.productIdentifier}>
          <span className="plan-tier-logo" aria-hidden="true"><PlanBadge plan={product.tier} size={32} /></span>
          <div className="settings-row-main"><strong>{PLAN_LABELS[product.tier]}</strong><small>{trial && <>{tr('1 month free')} · </>}{product.priceString || tr('Price in app')} · {tr(product.period === 'monthly' ? 'Monthly' : 'Annual')}{trial && <> · {tr('Auto-renews unless canceled.')}</>}</small><small>{(product.tier === 'pro_plus' ? [tr('Everything in Gold'), tr('Automatic logging')] : [tr('Cloud Sync'), tr('Insights & briefings')]).join(' · ')}</small></div>
          <button type="button" className="primary-button" aria-busy={purchaseBusy || action === 'loading'} disabled={purchaseBusy || (signedIn ? action === 'loading' || (tier === product.tier && shownEntitlement?.source === 'store') : !signIn)}
            onClick={() => !signedIn ? signIn?.() : action === 'purchase' ? runPurchase(liveProduct) : retryStore()}>{tr(!signedIn ? 'Sign in to continue' : tier === product.tier && shownEntitlement?.source === 'store' ? 'Current plan' : purchaseBusy ? 'Please wait…' : action === 'loading' ? 'Checking…' : trial ? 'Start my free month' : action === 'purchase' ? 'Subscribe' : 'Try again')}</button>
        </div>;
      })}
    </div> : <ul className="card plan-tier-prices">
      {/* Website: one row per plan with both billing periods; subscribing happens in the apps. */}
      {[...new Set(priceRows.map(product => product.tier))].map(planTier => <li key={planTier} className={tier === planTier ? 'is-current' : undefined}>
        <span className="plan-tier-name">
          <span className="plan-tier-logo" aria-hidden="true"><PlanBadge plan={planTier} size={32} /></span>
          <span className="plan-tier-label"><strong>{PLAN_LABELS[planTier]}</strong>{tier === planTier && <em>{tr('Current plan')}</em>}</span>
        </span>
        <span className="plan-tier-amounts">{priceRows.filter(product => product.tier === planTier).map(product =>
          <span key={product.productIdentifier}><b>{product.priceString || tr('Price in app')}</b> {tr(product.period === 'monthly' ? 'Monthly' : 'Annual')}</span>)}</span>
      </li>)}
    </ul>}
    {priceRows.some(product => product.priceSource !== 'store') && <p className="form-hint plan-usage-fineprint" role="status">{tr('Prices may vary by store and region.')}</p>}
    {nativePurchases && c.session?.access_token && !storeLoading && priceRows.some(product => product.priceSource !== 'store') && <p className="form-hint" role="status" aria-live="polite">{storeIssue === 'failed' ? tr('The store could not load MOVO subscriptions. Check your connection and that MOVO was installed from the App Store or Google Play, then try again.') : storeIssue === 'empty' ? tr('The store has no MOVO subscriptions for this account yet. Install MOVO from its App Store or Google Play listing (testers: use the testing link), then try again.') : tr('Store products are not available right now.')}</p>}
    {/* Always shown, in the apps and on the website, signed in or not (owner, 2026-11-12). */}
    <SubscriptionLinks session={c.session} onSignIn={signIn}
      onRefresh={async (value) => { if (value) setStoreEntitlement(value); await c.refreshEntitlement?.(); }} className="plan-usage-links" />
    {purchaseMessage && <p className="form-hint" role="status" aria-live="polite">{purchaseMessage}</p>}
    <p className="form-hint plan-usage-note">{nativePurchases ? tr('Billed by Apple or Google. Cancel anytime in your store account.') : tr('Subscribe in the MOVO iOS or Android app.')}</p>
    <div className="plan-usage-foot">
      <button type="button" className="primary-button plan-usage-action" onClick={() => { onClose(); c.openPlans?.(); }}>{tier === 'free' ? tr('Upgrade MOVO') : tr('View plans')}</button>
    </div>
  </Sheet>;
}

export default function Settings({ c, onOpenWebUpdate }) {
  const { prefs, setPref, go, query, setQuery } = c;
  const [panel, setPanel] = useState('');
  const [bio, setBio] = useState(false);
  const [modelStatus, setModelStatus] = useState('');
  const [, rerender] = useState(0);
  const aiSession = c.session;
  const [aiSharing, setAiSharing] = useState(() => readAIConsent(aiSession?.user?.id));
  const [aiConsentPending, setAIConsentPending] = useState(false);
  useEffect(() => {
    const owner = aiSession?.user?.id;
    setAiSharing(readAIConsent(owner));
    const unsubscribe = watchAIConsent(owner, setAiSharing);
    if (!aiSession?.access_token || !owner) return unsubscribe;
    let current = true;
    setAIConsentPending(true);
    accountAIConsent(aiSession).then(accepted => {
      if (current) setAIConsent(owner, accepted);
    }).catch(() => {}).finally(() => { if (current) setAIConsentPending(false); });
    return () => { current = false; unsubscribe(); };
  }, [aiSession]);
  const searchInput = useRef(null);
  useEffect(() => { biometricAvailable().then(setBio); }, []);
  const lock = lockState();
  const pushOn = !!prefs.push && pushGranted();
  const toggleValue = (key) => (key === 'aiConsent' ? aiSharing : key === 'push' ? pushOn : key === 'biometrics' ? lock.biometric : key === 'email' ? false : key === 'cloudSync' ? (c.cloudMode || (!!c.deviceCopyAccess && prefs.cloudSyncEnabled !== false)) : prefs[key] !== false && !!prefs[key]);
  const toggleDisabled = (key) => (key === 'email' || (key === 'push' && !pushSupported()) || (key === 'biometrics' && (!bio || !lock.enabled)) || (key === 'aiConsent' && aiConsentPending));
  const toggleChange = async (key, v) => {
    if (key === 'aiConsent') {
      if (v) { go('NasrinAI'); return; } // Consent must be reviewed in chat.
      setAIConsentPending(true);
      try {
        await accountAIConsent(aiSession, false);
        setAIConsent(aiSession.user.id, false);
      } catch { c.notify(tr('Could not save. Please try again.')); }
      finally { setAIConsentPending(false); }
      return;
    }
    if (key === 'push') return togglePush(c, v);
    if (key === 'biometrics') {
      try { if (v) { await enableBiometric(); c.notify(tr('Face ID / Touch ID can now unlock Movo.')); } else disableBiometric(); } catch { c.notify(tr('Face ID / Touch ID was not set up.')); }
      return rerender(n => n + 1);
    }
    if (key === 'cloudSync') { if (v && !c.session?.user) return go('Sign in'); return c.setCloudSyncEnabled?.(v); }
    return setPref(key, v);
  };
  const sections = [
    { title: tr('Account'), rows: [
      { icon: 'user', title: tr('Profile'), sub: tr('Personal information'), onClick: () => go('Profile') },
      { icon: 'download', title: tr('Import & Export'), sub: tr('Read and save your financial backup on any plan'), onClick: () => c.openBackup?.() },
      { icon: 'database', title: tr('Plan & Usage'), sub: tr('Your plan and usage'), onClick: () => setPanel('usage') },
      { icon: 'layout', title: tr('Connected Accounts'), sub: tr('Manually tracked accounts; no bank connection is active.'), onClick: () => go('Wallet') },
    ] },
    { title: tr('Appearance'), rows: [
      { guide: 'appearance', icon: 'palette', title: tr('Theme'), sub: tr('Light, Dark or Custom'), onClick: () => go('Appearance') },
      { icon: 'drop', title: tr('Liquid Glass'), sub: tr('Choose how clear the glass looks'), onClick: () => go('Appearance', { section: 'glass' }) },
      { icon: 'layers', title: tr('Depth and shadows'), sub: `${tr(depthLabel(prefs.depth))} · ${depthOf(prefs.depth)}%`, onClick: () => go('Appearance', { section: 'depth' }) },
      { icon: 'book', title: tr('Text size & font'), sub: `${tr(fontStyleOf(prefs.fontStyle).label)} · ${tr((FONT_SIZES.find(s => s.key === prefs.fontSize) || FONT_SIZES[1]).label)}`, onClick: () => go('Appearance', { section: 'text' }) },
      { icon: 'pin', title: tr('Country or region'), sub: c.country ? countryName(c.country, c.lang?.locale) : tr('Not set'), onClick: () => c.openCountry?.() },
      { icon: 'globe', title: tr('Language'), sub: c.lang?.name || 'English', onClick: () => c.openLanguage?.() },
      { icon: 'coin', title: tr('Home Currency'), sub: `${c.base || 'PHP'} · totals, budgets and charts`, onClick: () => c.openCurrency?.() },
      { icon: 'layout', title: tr('Display & Layout'), sub: tr('Customize your experience'), onClick: () => go('Appearance', { section: 'layout' }) },
    ] },
    { title: tr('Notifications'), rows: [
      { icon: 'bell', title: tr('Push Notifications'), sub: pushSupported() ? tr('Alerts on this device for renewals, limits and monthly reports.') : tr('This browser cannot show alerts. On iPhone, add Movo to your Home Screen first.'), toggle: 'push' },
      { icon: 'mail', title: tr('Email Notifications'), sub: tr('Not available yet; MOVO does not send email alerts.'), toggle: 'email' },
      { icon: 'message', title: tr('In-App Alerts'), sub: tr('Show or hide the in-app notification feed.'), toggle: 'inapp' },
      { icon: 'spark', title: tr('Daily NasrinAI briefing'), sub: tr('A summary and money tips once a day when you open MOVO.'), toggle: 'briefing' },
    ] },
    { title: tr('Security & Privacy'), rows: [
      { icon: 'lock', title: tr('App Lock'), sub: lock.enabled ? tr('On · passcode required to open Movo') : tr('Off · require a passcode to open Movo'), onClick: () => setPanel('lock') },
      { icon: 'face', title: tr('Face ID / Touch ID'), sub: !bio ? tr('This device or browser does not offer Face ID / Touch ID.') : lock.enabled ? tr('Unlock Movo with your face or fingerprint.') : tr('Turn on App Lock first.'), toggle: 'biometrics' },
      { icon: 'shield', title: tr('Privacy & Data'), sub: tr('Read how MOVO handles your information'), onClick: () => c.openLegal?.('PrivacyPolicy') },
      { icon: 'shield', title: tr('Security & Privacy'), sub: tr('Read how MOVO handles your information'), onClick: () => Browser.open({ url: 'https://movo.nasrinai.com/security' }).catch(() => {}) },
      ...(c.session?.user ? [{ icon: 'spark', title: tr('AI data sharing'), sub: tr('Read how MOVO handles your information'), toggle: 'aiConsent' }] : []),
      ...(hasQuestionReader() ? [{ icon: 'message', title: tr('Apple Intelligence'), sub: tr('Ask on this device'),
        onClick: async () => setModelStatus(await questionReaderStatus(c.lang?.locale) || 'device') }] : []),
      { icon: 'trash', title: tr('Clear records'), sub: tr('Read how MOVO handles your information'), onClick: () => c.setSheet({ name: 'clear' }), danger: true },
      ...(c.session?.user ? [{ icon: 'trash', title: tr('Delete Account'), sub: tr('Read how MOVO handles your information'), onClick: c.openDeleteAccount, danger: true }] : []),
    ] },
    { title: tr('Transaction History'), rows: [
      { icon: 'list', title: tr('Show balance after each transaction'),
        sub: tr('Show the calculated account balance or remaining credit in transaction history. Logging always stays on.'),
        toggle: 'showBalanceAfterTransaction' },
    ] },
    { title: tr('Data & Sync'), rows: [
      { icon: 'cloud', title: tr('Cloud Sync'), sub: c.cloudMode ? tr('Cloud Sync is on. Saved records and appearance remain available offline.') : c.deviceCopyAccess && prefs.cloudSyncEnabled !== false ? (c.syncState?.message || tr('Changes are kept on this device until safely reconciled.')) : c.session?.user ? tr('Saved records and verified plan features are available offline. Sync and purchases need a connection.') : tr('Sign in to enable secure cloud sync.'), toggle: 'cloudSync' },
      { icon: 'refresh', title: tr('Sync automatically when back online'),
        sub: tr('On: changes you make offline upload to your MOVO account by themselves once the connection returns. Off: MOVO asks you first.'),
        toggle: 'autoSyncOnReconnect' },
      { icon: 'database', title: tr('Local Storage'), sub: tr('{size} used on this device · {n} records', { size: fmtBytes(storageUsed()), n: c.txs?.length || 0 }) },
      { icon: 'refresh', title: tr('Offline & online sync'), sub: c.syncState?.message || tr('Changes are kept on this device until safely reconciled.'), onClick: c.session?.user ? () => c.retrySync?.() : undefined },
      { icon: 'refresh', title: tr('Auto Categorization'), sub: tr('Picks a category from the description as you type; you can always change it.'), toggle: 'autocat' },
    ] },
    { title: tr('Automatic Logging'), rows: [
      { icon: 'refresh', title: tr('Auto-log wallet payments'), sub: tr('When on, payments from your phone automation are logged instantly; when off, MOVO asks you to confirm each one.'), toggle: 'autoLog' },
      { guide: 'automation', icon: 'link', title: tr('Set Up Phone Automation'), sub: tr('Connect an iPhone Shortcuts or Android automation to MOVO'), onClick: () => c.openAutoLog?.() },
      { icon: 'scan', title: tr('Receipt Scanner'), sub: tr('Scan receipts and payment screenshots; see your scan log'), onClick: () => c.openScanner?.() },
    ] },
    { title: tr('Help & Support'), rows: [
      ...(onOpenWebUpdate ? [{ icon: 'refresh', title: tr('A MOVO update is ready.'), onClick: onOpenWebUpdate }] : []),
      ...(c.openLiveGuide ? [{ guide: 'tour', icon: 'spark', title: tr('Interactive tour'), sub: tr('Learn at your own pace on real MOVO screens.'), onClick: () => { setQuery(''); c.openLiveGuide(); } }] : []),
      { icon: 'play', title: tr('MOVO guide'), sub: tr('Watch the video tutorial'), onClick: () => c.openGuide?.() },
      { icon: 'help', title: tr('Help Center'), sub: tr('Answers about transactions, storage, privacy, and NasrinAI.'), onClick: () => go('HelpCenter') },
    ] },
    { title: tr('Recognition'), rows: [
      { icon: 'star', title: tr('Launch Contributors'), sub: tr('Celebrating the people who helped bring MOVO to life.'), onClick: () => setPanel('recognition') },
    ] },
    { title: tr('Legal'), rows: [
      { icon: 'doc', title: tr('Terms of Service'), sub: tr('Rules for using MOVO'), onClick: () => c.openLegal?.('TermsOfService') },
      ...(nativePlatform() === 'ios' ? [{ icon: 'doc', title: tr('Terms of Use (EULA)'), sub: tr('App Store'), onClick: () => openAppleLicense().catch(() => c.notify?.(tr('Try again'))) }] : []),
      { icon: 'shield', title: tr('Privacy Policy'), sub: tr('How MOVO handles your information'), onClick: () => c.openLegal?.('PrivacyPolicy') },
    ] },
  ];
  const q = query.trim().toLowerCase();
  const shown = sections.map(s => ({
    ...s,
    rows: s.title.toLowerCase().includes(q) ? s.rows : s.rows.filter(r => `${r.title} ${r.sub}`.toLowerCase().includes(q)),
  })).filter(s => s.rows.length);
  const search = <div className="search-field settings-search" role="search">
    <Icon name="search" size={18} />
    <input ref={searchInput} type="search" aria-label={tr('Search settings')} placeholder={tr('Search settings')} value={query} onChange={e => setQuery(e.target.value)} />
    {query && <button type="button" className="settings-search-clear" aria-label={tr('Clear search')} onClick={() => { setQuery(''); searchInput.current?.focus(); }}><Icon name="close" size={16} /></button>}
  </div>;
  return <>
    <SubHeader title={tr('Settings')} onBack={() => go('Menu')} className="settings-toolbar" right={search} />
    {shown.length > 0 && <div className={`settings-groups${q ? ' settings-results' : ''}`}>
      {shown.map(s => <section className="settings-group" key={s.title}>
        <h2 className="group-title">{s.title}</h2>
        <div className="card menu-card">{s.rows.map(r => <Row key={r.title} {...r} titleOnly
          right={r.toggle ? <Toggle checked={toggleValue(r.toggle)} onChange={v => toggleChange(r.toggle, v)} label={r.title} describedBy={settingDescriptionId(r.title)} disabled={toggleDisabled(r.toggle)} reason={r.toggle === 'email' ? tr('Movo does not send email yet.') : tr('Not available on this device.')} /> : undefined} chevron={!r.toggle} />)}</div>
      </section>)}
    </div>}
    {!shown.length && <p className="empty" role="status">{tr('No settings match “{query}”.', { query })}</p>}
    {panel === 'lock' && <LockSheet c={c} onClose={() => { setPanel(''); rerender(n => n + 1); }} />}
    {panel === 'usage' && <UsageSheet c={c} onClose={() => setPanel('')} />}
    {modelStatus && <AppleModelSheet c={c} status={modelStatus} onClose={() => setModelStatus('')} />}
    {panel === 'recognition' && <LaunchRecognition onClose={() => setPanel('')} />}
  </>;
}

const PICKS = 11;

const SEASON_NAMES = { winter: 'Winter', spring: 'Spring', summer: 'Summer', autumn: 'Autumn' };

/**
 * Background scenery: the seasons (the default: winter, then spring, summer and autumn), plain, one of
 * the Scenery wallpapers, or your own photo, with a visibility slider. Picking a background by hand stops the
 * seasonal rotation; the switch brings it back.
 */
export function SceneryPicker({ c }) {
  const { can, requireFeature } = usePlan();
  const { prefs, setPref, sceneryPhoto, setSceneryPhoto } = c;
  const [all, setAll] = useState(false);
  const [error, setError] = useState('');
  const file = useRef(null);
  const companion = mascotTheme({ mascotStyle: prefs.mascotStyle }, can('premiumMascots'));
  const matched = !!companion && prefs.matchMascot !== false;
  const seasonal = seasonalOn(prefs);
  const now = seasonFor(new Date(), prefs.country);
  // Hand-picked tiles show as chosen only while the seasons are off; the slider follows whatever is painted.
  const current = matched || seasonal ? null : prefs.scenery || '';
  const painted = matched ? '' : effectiveScenery(prefs);
  const pick = (id) => { if (id === PHOTO && !requireFeature('styleUploads')) return; setError(''); setPref('scenery', id); };
  const upload = async (e) => {
    if (!requireFeature('styleUploads')) return;
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    setError('');
    try {
      const url = await toSceneryPhoto(f, { type: tr('Choose a photo or image file.'), size: tr('That image is larger than 15 MB.'), read: tr('Could not read that photo.') });
      if (!setSceneryPhoto(url)) throw new Error(tr('This browser could not save the photo. Free up space or try a smaller image.'));
      setPref('scenery', PHOTO); setAll(false);
    } catch (err) { setError(err.message); }
  };
  /* Keep the chosen scenery visible in the short list even when it comes from further down the full set. */
  const shortList = SCENERIES.slice(0, PICKS);
  if (current && !isWinter(current) && current !== PHOTO && !shortList.some(s => s.id === current)) { const chosen = SCENERIES.find(s => s.id === current); if (chosen) shortList.unshift(chosen); }
  const tile = (s) => <button type="button" key={s.id} className={`scenery-tile${current === s.id ? ' selected' : ''}`} aria-pressed={current === s.id} aria-label={tr('{name} background', { name: isWinter(s.id) ? tr(s.name) : s.name })} onClick={() => pick(s.id)}><img src={s.thumb} alt="" loading="lazy" decoding="async" /></button>;
  return <section className="card pad scenery-settings">
    {companion && <div className="glass-head">
      <span className="menu-main"><strong>{tr('Match my mascot')}</strong>
        <small>{tr('Use matching backgrounds, colors and effects.')}</small></span>
      <Toggle checked={prefs.matchMascot !== false} onChange={value => setPref('matchMascot', value)} label={tr('Match my mascot')}/>
    </div>}
    {companion && <div className="glass-head">
      <span className="menu-main"><strong>{tr('Pause animation')}</strong></span>
      <Toggle checked={prefs.mascotPaused === true} onChange={value => setPref('mascotPaused', value)} label={tr('Pause animation')}/>
    </div>}
    <div className="glass-head"><span className="menu-main"><strong>{tr('Seasonal scenery')}</strong>
      <small>{tr('Changes with the seasons where you are.')}</small></span>
      <Toggle checked={seasonal} onChange={value => setPref('seasonalScenery', value)} label={tr('Seasonal scenery')} />
    </div>
    {seasonal && !matched && <ol className="season-picks" aria-label={tr('Seasons')}>
      {SEASON_TILES.map(scene => <li key={scene.season} aria-current={scene.season === now ? 'true' : undefined}>
        <img src={scene.thumb} alt="" loading="lazy" decoding="async" />
        <span>{tr(SEASON_NAMES[scene.season])}{scene.season === now && <em>{tr('Now')}</em>}</span>
      </li>)}
    </ol>}
    {!seasonal && <div className="glass-head"><span className="menu-main"><strong>{tr('Falling snow')}</strong></span>
      <Toggle checked={!!c.snowOn} onChange={value => setPref('fallingSnow', value)} label={tr('Falling snow')} />
    </div>}
    <div className="winter-picks">
      {WINTER.map(scene => <button type="button" key={scene.id} aria-pressed={current === scene.id} onClick={() => pick(scene.id)}>
        <img src={scene.src} alt="" loading="lazy" decoding="async" />
        <span>{tr(scene.name)}</span>
      </button>)}
    </div>
    <div className="scenery-row" role="group" aria-label={tr('Background scenery')}>
      <button type="button" className={`scenery-tile plain${current !== '' ? '' : ' selected'}`} aria-pressed={current === ''} aria-label={`${tr('None')} · ${tr('Plain background')}`} onClick={() => pick('')}><span>{tr('None')}</span></button>
      <button type="button" className={`scenery-tile photo${current === PHOTO ? ' selected' : ''}`} aria-pressed={current === PHOTO} aria-label={tr('Your photo')} title={sceneryPhoto ? undefined : tr('Upload your own background')} onClick={() => { if (requireFeature('styleUploads')) { if (sceneryPhoto) pick(PHOTO); else file.current?.click(); } }}>
        {sceneryPhoto ? <img src={sceneryPhoto} alt="" /> : <span><Icon name="upload" size={18} />{tr('Your photo')}</span>}
      </button>
      {shortList.map(tile)}
      <button type="button" className="scenery-tile more" onClick={() => setAll(true)}><span>{tr('All')}<small>{BACKGROUNDS.length}</small></span></button>
    </div>
    <input ref={file} type="file" accept="image/*" hidden onChange={upload} aria-label={tr('Choose a background photo')} />
    {sceneryPhoto && <button type="button" className="link-button" onClick={() => file.current?.click()}>{tr('Change photo')}</button>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <label className="clarity"><span className="clarity-top"><b>{tr('Scenery visibility')}</b><em>{prefs.sceneryVisibility <= 33 ? tr('Subtle') : prefs.sceneryVisibility >= 67 ? tr('Vivid') : tr('Balanced')} · {prefs.sceneryVisibility}%</em></span>
      <input type="range" min="0" max="100" step="1" value={prefs.sceneryVisibility} disabled={!painted} aria-label={tr('Scenery visibility')} onChange={e => setPref('sceneryVisibility', Number(e.target.value))} style={{ '--fill': `${prefs.sceneryVisibility}%` }} />
      <span className="clarity-ends"><small>{tr('Subtle')}</small><small>{tr('Vivid')}</small></span></label>
    <p className="form-note">{tr('A soft veil in your theme colour keeps text readable. Your own photo stays on this device.')}</p>
    {all && <Sheet title={tr('Background scenery')} subtitle={tr('{n} sceneries', { n: BACKGROUNDS.length })} onClose={() => setAll(false)} label={tr('Background scenery')}>
      <div className="scenery-grid">{BACKGROUNDS.map(tile)}</div>
    </Sheet>}
  </section>;
}

/*
 * Home header background (owner, 2026-11-12): scenery for everyone; the twelve zodiac constellations and glowing
 * colour fields for Gold and Platinum. Premium tiles show their plan; choosing one without it opens MOVO plans.
 */
const HERO_TABS = [['scenery', 'Scenery'], ['zodiac', 'Zodiac'], ['glow', 'Glow']];
export function HomeHeroPicker({ c }) {
  const { can, requireFeature } = usePlan();
  const { prefs, setPref } = c;
  const current = mascotTheme(prefs, can('premiumMascots')) ? 'matched' : prefs.homeHero || 'plain';
  const [tab, setTab] = useState(() => (current.startsWith('zodiac:') ? 'zodiac' : current.startsWith('glow:') ? 'glow' : 'scenery'));
  const tabRow = usePillGlide(tab);
  const [all, setAll] = useState(false);
  const premium = can(HERO_FEATURE);
  const pick = (id) => { if (isPremiumHero(id) && !requireFeature(HERO_FEATURE)) return; setPref('homeHero', id); setAll(false); };
  const lock = !premium && <span className="hero-lock" aria-hidden="true"><Icon name="lock" size={11} /> {PLAN_LABELS.pro}</span>;
  const tile = (id, name, style, extra) => <button type="button" key={id} className={`hero-tile${current === id ? ' selected' : ''}${extra || ''}`} aria-pressed={current === id}
    aria-label={isPremiumHero(id) && !premium ? tr('{name} ({plan})', { name, plan: PLAN_LABELS.pro }) : name} onClick={() => pick(id)}>
    <span className="hero-tile-art" style={style} aria-hidden="true" />{isPremiumHero(id) && lock}<small>{name}</small>
  </button>;
  const sceneryTile = (sc) => tile(`scenery:${sc.id}`, sc.name, { backgroundImage: `url("${sc.thumb}")` });
  const shortList = SCENERIES.slice(0, PICKS);
  const chosen = current.startsWith('scenery:') && SCENERIES.find(sc => `scenery:${sc.id}` === current);
  if (chosen && !shortList.includes(chosen)) shortList.unshift(chosen);
  const defaultThumb = defaultScenery()?.thumb;
  return <section className="card pad hero-settings">
    <div className="seg-control hero-tabs" ref={tabRow} role="tablist" aria-label={tr('Home header style')}>
      {HERO_TABS.map(([key, label]) => <button type="button" role="tab" key={key} aria-selected={tab === key} onClick={() => setTab(key)}>{tr(label)}{key !== 'scenery' && !premium && <Icon name="lock" size={11} />}</button>)}
    </div>
    <div className="hero-row" role="group" aria-label={tr('Home header background')}>
      {tab === 'scenery' && <>
        {tile('auto', tr('Default'), { backgroundImage: defaultThumb ? `url("${defaultThumb}")` : undefined })}
        {tile('plain', tr('None'), undefined, ' plain')}
        {shortList.map(sceneryTile)}
        <button type="button" className="hero-tile more" onClick={() => setAll(true)}><span className="hero-tile-art" aria-hidden="true" /><small>{tr('All')} · {SCENERIES.length}</small></button>
      </>}
      {tab === 'zodiac' && ZODIAC.map(z => tile(`zodiac:${z.id}`, tr(z.name), { background: `${zodiacBackground(z)} 70% top / cover no-repeat` }))}
      {tab === 'glow' && GLOWS.map(g => tile(`glow:${g.id}`, tr(g.name), { background: glowBackground(g) }, ' glow'))}
    </div>
    <p className="form-note">{premium ? tr('The header stays at the top of Home as you scroll.') : tr('Zodiac and glow headers come with Gold and Platinum. The header stays at the top of Home as you scroll.')}</p>
    {all && <Sheet title={tr('Home header scenery')} subtitle={tr('{n} sceneries', { n: SCENERIES.length })} onClose={() => setAll(false)} label={tr('Home header scenery')}>
      <div className="hero-grid">{SCENERIES.map(sceneryTile)}</div>
    </Sheet>}
  </section>;
}

/** Font style and text size. Sizes scale all text without changing the layout (see lib/fontPrefs.js). */
export function TextSettings({ c }) {
  const { prefs, setPref } = c;
  const sizeIndex = Math.max(0, FONT_SIZES.findIndex(s => s.key === (prefs.fontSize || 'default')));
  const size = FONT_SIZES[sizeIndex];
  const style = prefs.fontStyle || 'default';
  return <section className="card pad text-settings">
    <div className="font-styles" role="radiogroup" aria-label={tr('Font style')}>
      {FONT_STYLES.map(f => <button type="button" role="radio" aria-checked={style === f.key} key={f.key} className={`font-style${style === f.key ? ' selected' : ''}`} style={{ fontFamily: f.stack }} onClick={() => setPref('fontStyle', f.key)}>
        <span className="font-style-aa" aria-hidden="true">Aa</span><small>{tr(f.label)}</small>
      </button>)}
    </div>
    <label className="clarity"><span className="clarity-top"><b>{tr('Text size')}</b><em>{tr(size.label)} · {Math.round(size.scale * 100)}%</em></span>
      <input type="range" min="0" max={FONT_SIZES.length - 1} step="1" value={sizeIndex} aria-label={tr('Text size')} aria-valuetext={tr(size.label)} onChange={e => setPref('fontSize', FONT_SIZES[Number(e.target.value)].key)} style={{ '--fill': `${(sizeIndex / (FONT_SIZES.length - 1)) * 100}%` }} />
      <span className="clarity-ends"><small className="text-size-a small" aria-hidden="true">A</small><small className="text-size-a big" aria-hidden="true">A</small></span></label>
    <div className="text-preview" style={{ fontFamily: fontStyleOf(style).stack }} aria-live="polite">
      <strong>{tr('Groceries')}</strong><small>{tr('Today')} · BPI</small><b>−₱1,250.00</b>
    </div>
    {(prefs.fontSize !== 'default' || style !== 'default') && <button type="button" className="link-button" onClick={() => { setPref('fontSize', 'default'); setPref('fontStyle', 'default'); }}>{tr('Reset text')}</button>}
  </section>;
}

function DepthSetting({ c: { prefs, setPref } }) {
  const depth = depthOf(prefs.depth);
  const label = tr(depthLabel(depth));
  return <section className="card pad depth-settings">
    <label className="clarity"><span className="clarity-top"><b>{tr('Cards, sheets and buttons')}</b><em>{label} · {depth}%</em></span>
      <input type="range" min="0" max="100" step="5" value={depth} aria-label={tr('Depth and shadows')} aria-valuetext={`${label}, ${depth}%`} onChange={e => setPref('depth', Number(e.target.value))} style={{ '--fill': `${depth}%` }} />
      <span className="clarity-ends"><small>{tr('Flat')}</small><small>{tr('Deep')}</small></span></label>
    {depth !== DEFAULT_DEPTH && <button type="button" className="link-button" onClick={() => setPref('depth', DEFAULT_DEPTH)}>{tr('Reset depth')}</button>}
  </section>;
}

export function Appearance({ c, visit }) {
  const { prefs, setPref, go } = c;
  const groups = useRef(null);
  // A Settings row opens its own section, placed where the first one sits on an unscrolled page (clear of any header).
  useLayoutEffect(() => {
    const target = visit?.section && groups.current?.querySelector(`[data-section="${visit.section}"]`);
    if (target) scrollAppTo(target.getBoundingClientRect().top - groups.current.firstElementChild.getBoundingClientRect().top);
  }, [visit]);
  return <>
    <SubHeader title={tr('Appearance')} className="settings-toolbar" onBack={() => go('Settings')} />
    <div className="settings-groups appearance-groups" ref={groups}>
      <section className="settings-group">
        <h2 className="group-title">{tr('Theme')}</h2>
        <div className="appearance-theme-section"><ThemePicker c={c} />
          <NavPreview accentName={prefs.accent} />
          <button type="button" className="link-button strong" onClick={() => c.setSheet({ name: 'themes' })}>{tr('All themes')} <Icon name="chevron" size={14} /></button></div>
      </section>
      <section className="settings-group">
        <h2 className="group-title">{tr('App icon')}</h2>
        <AppIconPicker c={c} />
      </section>
      <section className="settings-group" data-section="glass">
        <h2 className="group-title">{tr('Liquid Glass')}</h2>
        <section className="card pad glass-settings">
          <div className="glass-head"><span className="menu-main"><strong>{tr('Liquid Glass')}</strong><small>{tr('Translucent, light-bending surfaces')}</small></span><Toggle checked={prefs.glass} onChange={v => setPref('glass', v)} label={tr('Liquid Glass')} /></div>
          <div className={`glass-preview${prefs.glass ? '' : ' off'}`} aria-hidden="true"><i /><i /><span className="glass-chip"><Icon name="wallet" size={18} /> ₱128,450.00</span></div>
          <label className="clarity"><span className="clarity-top"><b>{tr('Glass clarity')}</b><em>{prefs.clarity <= 33 ? tr('Frosted') : prefs.clarity >= 67 ? tr('Clear') : tr('Balanced')} · {prefs.clarity}%</em></span>
            <input type="range" min="0" max="100" step="1" value={prefs.clarity} disabled={!prefs.glass} aria-label={tr('Glass clarity')} onChange={e => setPref('clarity', Number(e.target.value))} style={{ '--fill': `${prefs.clarity}%` }} />
            <span className="clarity-ends"><small>{tr('Frosted')}</small><small>{tr('Clear')}</small></span></label>
          <div className="glass-head glass-fx-row"><span className="menu-main"><strong>{tr('Glass effect')}</strong><small>{tr('Light along glass edges')}</small></span><Toggle checked={!!(prefs.glass && prefs.glassEffect)} disabled={!prefs.glass} reason={tr('Turn on Liquid Glass first')} onChange={v => setPref('glassEffect', v)} label={tr('Glass effect')} /></div>
        </section>
      </section>
      <section className="settings-group" data-section="depth">
        <h2 className="group-title">{tr('Depth and shadows')}</h2>
        <DepthSetting c={c} />
      </section>
      <section className="settings-group">
        <h2 className="group-title">{tr('Home header')}</h2>
        <HomeHeroPicker c={c} />
      </section>
      <section className="settings-group">
        <h2 className="group-title">{tr('Background')}</h2>
        <SceneryPicker c={c} />
      </section>
      <section className="settings-group" data-section="text">
        <h2 className="group-title">{tr('Text')}</h2>
        <TextSettings c={c} />
      </section>
      <section className="settings-group" data-section="layout">
        <h2 className="group-title">{tr('Display & Layout')}</h2>
        <section className="card menu-card">
          <Row icon="layout" title={tr('Compact Mode')} sub={tr('Show more content')} chevron={false} right={<Toggle checked={prefs.compact} onChange={v => setPref('compact', v)} label={tr('Compact Mode')} />} />
          <Row icon="palette" title={tr('Show Category Colors')} sub={tr('Use colors for transaction categories')} chevron={false} right={<Toggle checked={prefs.categoryColors} onChange={v => setPref('categoryColors', v)} label={tr('Show Category Colors')} />} />
          <Row icon="gift" title={tr('Holiday themes')} chevron={false} right={<Toggle checked={prefs.seasonalDecor !== false} onChange={v => setPref('seasonalDecor', v)} label={tr('Holiday themes')} />} />
          <Row icon="grid" title={tr('Colour-coded icons')} sub={tr('A colour for each tool in Menu and Profile')} chevron={false} right={<Toggle checked={prefs.iconColors !== false} onChange={v => setPref('iconColors', v)} label={tr('Colour-coded icons')} />} />
          <Row icon="card" title={tr('Card View Style')} sub={tr('Bank card or account tile, from Wallet → Sort & view')} onClick={() => go('Wallet')} />
          <Row icon="pin" title={tr('Country or region')} sub={c.country ? countryName(c.country, c.lang?.locale) : tr('Not set')} onClick={() => c.openCountry?.()} />
          <Row icon="globe" title={tr('Language')} sub={c.lang?.name} onClick={() => c.openLanguage?.()} />
          <Row icon="calendar" title={tr('Date Format')} sub={tr('{date} · follows your language', { date: longDate(new Date()) })} />
          <Row icon="coin" title={tr('Home Currency')} sub={`${c.base || 'PHP'} · ${money(1234.5)}`} onClick={() => c.openCurrency?.()} />
        </section>
      </section>
    </div>
  </>;
}

export function NotificationSettings({ c }) {
  const { prefs, setPref, go } = c;
  const pushOn = !!prefs.push && pushGranted();
  const T = (key, label, { checked = prefs[key] !== false && !!prefs[key], onChange = v => setPref(key, v), disabled = false, reason } = {}) => <Toggle checked={!disabled && checked} onChange={onChange} label={tr(label)} describedBy={`notification-setting-${key}-description`} disabled={disabled} reason={reason ? tr(reason) : undefined} />;
  const item = (icon, title, sub, key, tone, opts) => <div className="menu-row" key={key}><span className={`menu-icon ${tone ? `tone-${tone}` : 'bare'}`}><Icon name={icon} size={20} /></span><span className="menu-main"><strong>{tr(title)}</strong><small id={`notification-setting-${key}-description`}>{tr(sub)}</small></span>{T(key, title, opts)}</div>;
  return <>
    <SubHeader title={tr('Notifications')} className="settings-toolbar" onBack={() => go('Notifications')} />
    <section className="card menu-card settings-master">{item('bell', 'Notifications', 'Manage how you receive notifications', 'notifications')}</section>
    <div className="settings-groups notification-groups">
      <section className="settings-group">
        <h2 className="group-title">{tr('Notification Channels')}</h2>
        <div className="card menu-card">
          {item('phone', 'Push Notifications', pushSupported() ? 'Alerts on this device for renewals, limits and monthly reports.' : 'This browser cannot show alerts. On iPhone, add Movo to your Home Screen first.', 'push', undefined, { checked: pushOn, onChange: v => togglePush(c, v), disabled: !pushSupported(), reason: 'This browser cannot show alerts.' })}
          {item('mail', 'Email Notifications', 'Movo does not send email yet.', 'email', undefined, { disabled: true, reason: 'Movo does not send email yet.' })}
          {item('message', 'In-App Alerts', 'Show alerts inside the app', 'inapp')}
        </div>
      </section>
      <section className="card menu-card settings-group" aria-label={tr('Quiet Hours')}>
        {item('moon', 'Quiet Hours', prefs.quietOn ? tr('Alerts wait until {end}', { end: prefs.quietEnd }) : 'Hold device alerts overnight', 'quietOn')}
        {prefs.quietOn && <div className="menu-row quiet-times">
          <label>{tr('From')}<input type="time" value={prefs.quietStart} onChange={e => setPref('quietStart', e.target.value || '22:00')} /></label>
          <label>{tr('To')}<input type="time" value={prefs.quietEnd} onChange={e => setPref('quietEnd', e.target.value || '07:00')} /></label>
        </div>}
      </section>
      <section className="settings-group">
        <h2 className="group-title">{tr('Notification Categories')}</h2>
        <div className="card menu-card">
          {item('card', 'Transactions', 'Payments, transfers, renewals and limits', 'catTransactions', 'blue')}
          {item('shield', 'Account & Security', 'Sign-ins to your account on a new device', 'catAccount', 'orange')}
          {item('spark', 'NasrinAI Updates', 'New features in Movo and NasrinAI', 'catAi', 'violet')}
          {item('tag', 'Money tips', 'One tip a week from your own numbers', 'catPromo', 'green')}
          {item('doc', 'Reports', 'Your monthly summary on the 1st', 'catReports', 'teal')}
        </div>
      </section>
    </div>
  </>;
}
