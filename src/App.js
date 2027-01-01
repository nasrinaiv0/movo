import { clearSurfaces, supportsWidgets } from './companion/widgets/bridge';
import useWidgetLaunch from './companion/widgets/launch';
import { useProfileGate } from './companion/accounts/protection';
import ProfileGate from './companion/accounts/ProfileGate';
import { maskEmail, profileDisplayName } from './lib/emailPrivacy';
import { sameProviderLogin } from './lib/authIdentity';
import { watchWebAppUpdates } from './lib/webAppUpdate';
import WebUpdateDialog, { OTHER_DIALOG } from './components/WebUpdateDialog';
import { useProfilePhoto } from './lib/useProfilePhoto';
import { keepChosenCardStyles } from './lib/cardStyleDownloads';
import { rawLedgerTimestamp, sharedCalendarDate, sharedLedgerDisplayDate, sharedLedgerEditedTimestamp } from './lib/sharedLedgerDate';
import { Preferences } from '@capacitor/preferences';
import FriendsWorkspace from './components/FriendsWorkspace';
import { useFriendInbox } from './components/FriendMessages';
import { useFriendsController } from './components/FriendsController';
import FriendFinanceSummary from './components/FriendFinanceSummary';
import NavTierDefs from './components/NavTierDefs';
import { captureFriendInvite, saveFriendInvite } from './lib/friends';
import { recoverHybridWorkspace, persistHybridLocalRows, persistHybridLocalImport } from './lib/hybridWorkspaceRecovery';
import { listOwnerSyncOperations, acknowledgeReconciledWorkspace, approveHybridOperations } from './lib/hybridLocalStore';
import FinanceBackupSheet from './components/FinanceBackupSheet';
import { prepareFinanceBackupRestore } from './lib/financeBackupRestore';
import { planPreferenceRestore } from './lib/backupPreferences';
import { putLocalAttachment, getLocalAttachment, removeLocalAttachments } from './lib/localAttachments';
import { PlanProvider } from './lib/PlanContext';
import { usePlanEntitlement } from './lib/usePlanEntitlement';
import { canUseFeatureInMode, effectiveAccessPlan, effectivePlan } from './lib/planAccess';
import { loggedAt } from './lib/loggedAt';
import { closeTopBackLayer, createScreenTrail, hasBackLayer, listenForDeviceBack } from './lib/backNavigation';
import { startEdgeSwipeBack } from './lib/edgeSwipeBack';
import { appIconById, appIconUnlocked, applyWebIcons, iconFireworksOn, nativeIconName } from './lib/appIcons';
import { setNativeAppIcon } from './lib/native';
import PlanOffer from './components/PlanOffer';
import { activateNativeReferral, pendingReferralSubmission, submitPendingReferral } from './lib/referrals';
import { UsageSheet } from './screens/Settings';
import './components/Plans.css';
import { applyCardPayments } from './lib/creditCard';
import { invalidateChatHistoryWrites } from './lib/chatHistory';
import { buildIndexedBalances } from './lib/indexedBalance';
import { clearHybridOwner } from './lib/hybridLocalStore';
import { clearPendingLoanOwner } from './lib/pendingLoanStore';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AccountOptions } from './components/AccountPicker';
import { flushSync } from 'react-dom';
import './App.css';
import './components/Onboarding.css';
import './AdaptiveLayout.css';
import './DeviceLayout.css';
import { appScrollTop, scrollAppTo } from './lib/appScroll';
import './screens/Settings.css';
import './Workspace.css';
import './Responsive.css';
import './DuoLayout.css';
import './DeviceDesigns.css';
import './LiquidGlass.css';
import './Elevation.css';
import DockRefraction, { PillRefraction, LensContext } from './components/DockRefraction';
import { barFrost } from './glass/AndroidGlass';
import GlassLayer from './glass/GlassLayer';
import SelectMenus from './glass/SelectMenu';
import SessionDevices, {deviceName} from './components/SessionDevices';
import AuthPanel from './components/AuthPanel';
import Icon, { NasrinMark } from './components/Icon';
import { Sheet, SubHeader, BellActivity, TransactionBalanceChange } from './components/ui';
import ReconnectSyncPrompt from './components/ReconnectSyncPrompt';
import { startAndroidPower } from './companion/androidPower';
import Home from './screens/Home';
import Wallet from './screens/Wallet';
import ScheduledDuePrompt from './components/ScheduledDuePrompt';
import Transactions from './screens/Transactions';
import Profile, { EditProfile } from './screens/Profile';
import Menu from './screens/Menu';
import Subscriptions from './screens/Subscriptions';
import { useBriefingActions } from './components/BriefingActions';
import { useDocumentVisible } from './lib/useDocumentVisible';
import { canOfferBriefing, matchesWorkspace } from './lib/habitInsights';
import { BriefingSheet } from './components/Briefing';
import MovoGuide from './components/MovoGuide';
import LiveGuide from './components/LiveGuide';
import Walkthrough from './components/Walkthrough';
import SetupAgreement from './components/SetupAgreement';
import CloudPlanNotice from './components/CloudPlanNotice';
import legalCore from './lib/legalCore.json';
import { setAIConsent } from './lib/aiConsent';
import { LEGAL_VERSION, LEGAL_ACCEPTANCE_DATE, hasAcceptedLegal } from './lib/legalVersion';
import LockScreen from './components/LockScreen';
import CardArt from './components/CardArt';
import AccountTile from './components/AccountTile';
import LoggedBurst from './components/LoggedBurst';
import { layoutForText, useLayout } from './lib/layout';
import { columnRecord, hasDetailColumn, listBeside, previewBeside, recordBeside, sheetAfterEdit } from './lib/duoColumns';
import DesktopSidebar from './components/DesktopSidebar';
import { useSystemBars } from './lib/systemBars';
import { markFresh } from './lib/freshRecords';
import { answerLocally } from './lib/localAnswer';
import { answerChoiceInChat } from './lib/choiceAnswer';
import { buildChatChart, chartSummary, CHART_PROMPTS } from './lib/chatCharts';
import { updateStreak, newlyEarned } from './lib/streak';
import { MovoMark } from './components/MovoLogo';
import { findDuplicate, refOf } from './lib/duplicates';
import { sameValue, cloudSafePreferences } from './lib/prefsMerge';
import { checkpointFor, combineArtwork, isOlderSettings, isSettingsDirty, preferenceRetryDelay, publishSettings,
  readAccountSettings, restoreSettings, shareSettings } from './lib/preferenceReplication';
import { sameTransferCurrency } from './lib/transferCurrency';
import { buildSystemNotices, notificationBody, isQuiet, showSystemNotification, pushGranted } from './lib/alerts';
import { lockState } from './lib/appLock';
import { buildBriefing } from './lib/insights';
import { summarize as summarizeSubscriptions, billingDate, subscriptionPaymentAccountId, revertSubscriptionPayment, restoreSubscriptionPayment } from './lib/subscriptions';
import Settings, { Appearance, NotificationSettings, ThemeSheet } from './screens/Settings';
import AriesMascot from './components/AriesMascot';
import PlanGate from './components/PlanGate';
import Notifications, { NotificationDetail, buildNotifications } from './screens/Notifications';
import { supabase, supabaseConfigured } from './lib/supabaseClient';
import { viewAfterAuthenticatedSession, safeNativeOAuthStage } from './lib/nativeAuthReturnState';
import { uploadAccountQr, getAccountQrSignedUrl, cacheSignedAccountQr, removeAccountQr, isAccountQrDataUrl } from './lib/accountQrStorage';
import { supportsAccountQr } from './lib/accountQrEligibility';
import LoyaltySheet from './components/LoyaltySheet';
import { isLoyaltyType, normalizeLoyaltyCard, visibleLoyaltyCards } from './lib/loyaltyCards';
import { saveLocalAccountQr, getLocalAccountQr, removeLocalAccountQr, clearOwnedAccountQr } from './lib/accountQrLocalStore';
import { afterPaint, canAnimate, revealChange, showInstantly } from './lib/motion';
import { clickEndsSlide, glideDockPill, holdDockPill, releaseDockPill, trackDockPill } from './lib/dockGlide';
import { convert, loadRates, refreshRates, CURRENCIES, currencyName } from './lib/fx';
import { LANGUAGES, detectLanguage, setLanguage, loadLanguage, t as tr } from './lib/i18n';
import LanguageSheet from './components/LanguageSheet';
import { COUNTRIES, countryName, regionalLocale } from './lib/regions';
import SearchOverlay from './components/SearchOverlay';
import TransactionSheet from './components/TransactionSheet';
import ShortcutReview from './components/ShortcutReview';
import useShortcutInbox from './lib/useShortcutInbox';
import { openShortcutPage } from './lib/shortcutPages';
import { readShortcutDraft, shortcutForm, shortcutAccounts, validShortcutAccounts } from './lib/shortcutDraft';
import AccountSheet from './components/AccountSheet';
import AccountDetailsSheet from './components/AccountDetailsSheet';
import LoyaltyDetailsSheet from './components/LoyaltyDetailsSheet';
import { readLogLink, sameKey, isRepeat, matchAccount, newKey } from './lib/autoLog';
import { guessCategory } from './lib/ocr';
import { PRIMARY, categoryOf, categoryId, categoryFullLabel, buildCategoryMemory } from './lib/categories';
import { evaluate } from './lib/calc';
import { limitName, limitCategoryName, limitPeriod, spendingLimitProgress } from './lib/spendingLimits';
import { accountBalance, accountAvailableBalance, savingsBalance } from './lib/financeCalculations';
import { buildTransactionRunningBalances } from './lib/transactionRunningBalances';
import { reverseAllocationEvent, listLoans, listReceivables, createLoan, createReceivable } from './lib/obligationsRepository';
import { getCurrentSession, listAccounts, listTransactions, createAccount, updateAccount, createTransaction, updateTransaction, deleteTransaction, restoreTransactionLinks, signOut, createBudget, updateBudget, removeBudget, deleteAllCloudData, deleteMyAccount, loadPreferences, savePreferencesIfUnchanged, resolveAutomationInboxItem, listArchivedAutomations, deleteAutomationInboxItem, purgeArchivedAutomations, finishOAuth } from './lib/financeRepository';
import { addToArchive, archiveEntry, purgeArchive, removeFromArchive } from './lib/archive';
import { listenForAndroidBack, listenForAppUrls, listenForWearActions } from './lib/native';
import { startNativeChrome } from './lib/nativeChrome';
import { positiveMoney } from './lib/moneyMath';
import { startIosInterface } from './lib/iosInterface';
import { enableFontScaling, fontScaleCss, fontScaleOf, fontStyleOf, isSmallScreen, loadFontStyle, SMALL_SCREEN_QUERY } from './lib/fontPrefs';
import RecentLogsSheet, { SOURCE_LABEL } from './components/RecentLogsSheet';
import { inboxLogPayload, reviewInboxMatch } from './lib/inboxLog';
import { AUTOMATION_SOURCES } from './lib/transactionSources';
import { BudgetsSheet, SpendingLimitsSheet, budgetProgress } from './components/Budgets';
import { monthOverMonth } from './lib/trend';
import { totalBalance, balanceAsOf } from './lib/totalBalance';
import { mascotTheme, mascotClasses, appearancePatch } from './lib/mascotTheme';
import { MascotAtmosphere } from './components/GalaxyMascots';
import { readableAccent, contrastTextForAccent, shadeForAccent } from './lib/accentContrast';
import { DEFAULT_DEPTH, reliefFor } from './lib/depth';
import { isWinter, scenerySrc, veilFor, loadSceneryPhoto, saveSceneryPhoto } from './lib/scenery';
import { effectiveScenery, seasonalOn } from './lib/seasonalScenery';
import { loadLocalTransactions, saveLocalTransactions, loadLocalAccounts, saveLocalAccounts, clearLocalFinanceData } from './lib/localFinanceStore';
import { loadOfflineWorkspace, saveOfflineWorkspace, updateOfflineWorking, clearOfflineWorkspace, recordOfflineDeletions, restoreOfflineRows, holdOfflineWorkspaceForApproval } from './lib/offlineWorkspaceStore';
import { observeCloudChanges } from './lib/cloudEvents';
import { checkedWorkspace } from './lib/checkedWorkspace';
import { unsyncedChangeCount } from './lib/unsyncedChanges';
import { ConfirmProvider, deleteRecord, useConfirmController } from './components/ConfirmDialog';
import { lazyScreen, preloadScreens } from './lib/lazyScreen';
import { minor } from './companion/units';
import { newRecordId } from './lib/recordId';
import { CLOUD_READ_TIMEOUT_MS, CLOUD_WRITE_TIMEOUT_MS, isNetworkFailure, withTimeout } from './lib/networkFailure';
import { deviceList, isRevoked, readPulse, samePulse } from './lib/liveSessions';
import { matchesConfirmedOfflineHandoff, planOfflineNetworkTransition } from './lib/offlineHandoffSafety';
import { offlineUploadProblem } from './lib/offlineSyncCloudAdapter';
import { canUseFeature } from './lib/planAccess';
import { monitorWorkspace } from './lib/workspaceMonitor';
import { parseCsvTransactions, transactionFingerprint, findUniqueCsvAccount } from './lib/csvImport';
import { IMPORT_MAX_BYTES, parseImportFile, planImport } from './lib/dataImport';
import { money, shown, dayKey, monthKey, monthLabel, longDate, timeLabelFull, BUCKETS, bucketOf, setFormatLocale, setBaseCurrency, formatDate } from './lib/format';
import { ACCENTS } from './screens/Settings';
import { buildCsv } from './lib/csvExport';
import { addLedgerRows } from './lib/ledgerIdentity';
import { hasUnassignedPreferences, readPreferenceScope, savePreferenceScope, saveAcknowledgedPreferenceScope, persistOwnerArtwork } from './lib/ownerPreferences';
import { collectDeviceFiles, preserveDeviceCopy } from './lib/deviceCleanup';
import { activateCustomStickers, clearCustomStickers, displaySyncedStickers, getCustomStickers, removedStickerIds, replaceCustomStickers, resetCustomStickerView, subscribeCustomStickers } from './lib/stickers';
import { apiUrl, isNativeApp, nativePlatform } from './lib/platform';
import { noteActiveDay, readReviewState, requestStoreReview, reviewRules, shouldAskForReview, writeReviewState } from './lib/reviewPrompt';
import { useAppConfig } from './lib/appConfig';
import { useAppUpdates } from './components/useAppUpdates';
import UpdateSheet from './components/UpdateSheet';
import { activeSeason, snowEnabled } from './lib/seasonalThemes';
import SnowLayer from './components/SnowLayer';
import { ChristmasBonnetContext } from './components/ChristmasBonnet';
import { activeMascotCostume } from './lib/christmasBonnet';
import { loadingScreenFor } from './lib/loadingScreen';
import { useLaunchSplash } from './lib/useLaunchSplash';
import LoadingScreen from './components/LoadingScreen';
import StatusNotice from './components/StatusNotice';
import { nativeAutomationKey, sanitizeNativePreferenceCache, saveNativeAutomationKey, selectAutomationOwner } from './lib/nativeAutomationKey';
import { recordPaymentAttempt } from './lib/paymentAttempts';
import { createBill } from './lib/billsRepository';
// Small and opened from the dock, so it ships with the shell and opens on the first frame.
import QuickAddSheet from './components/QuickAddSheet';


/* Loaded on demand (lib/lazyScreen.js): none of these is needed for the first screen; all are preloaded once idle. */
const ProfileSwitcher = lazyScreen(() => import('./companion/accounts/ProfileSwitcher'));
const FinancialPlanning = lazyScreen(() => import('./screens/FinancialPlanning'));
const Cashback = lazyScreen(() => import('./screens/Cashback'));
const ScheduledTransactions = lazyScreen(() => import('./screens/ScheduledTransactions'));
const ExchangeRates = lazyScreen(() => import('./screens/ExchangeRates'));
const CryptoMarket = lazyScreen(() => import('./screens/CryptoMarket'));
const StocksMarket = lazyScreen(() => import('./screens/StocksMarket'));
const Archive = lazyScreen(() => import('./screens/Archive'));
const MoneyLab = React.lazy(() => import('./companion/lab/Lab'));
const WidgetGallery = React.lazy(() => import('./companion/widgets/Gallery'));
const WidgetPublisher = React.lazy(() => import('./companion/widgets/Publisher'));
const VoiceRoom = React.lazy(() => import('./companion/voice/VoiceRoom'));
const NasrinAIChat = lazyScreen(() => import('./components/NasrinAIChat'));
const TermsOfService = lazyScreen(() => import('./screens/Legal'), { pick: 'TermsOfService' });
const PrivacyPolicy = lazyScreen(() => import('./screens/Legal'), { pick: 'PrivacyPolicy' });
const HelpCenter = lazyScreen(() => import('./screens/HelpCenter'));
const GrocerySheet = lazyScreen(() => import('./components/GrocerySheet'), { placeholder: null });
const ScannerSheet = lazyScreen(() => import('./components/ScannerSheet'), { placeholder: null });
const AutoLogSheet = lazyScreen(() => import('./components/AutoLogSheet'), { placeholder: null });

const accountTypes = [{ value: 'bank', label: 'Bank account' }, { value: 'card', label: 'Credit / debit card' }, { value: 'e_wallet', label: 'E-wallet' }, { value: 'cash', label: 'Cash' }, { value: 'investment', label: 'Investment' }, { value: 'other', label: 'Other' }];
/* Changing these fills the new look in from the tap point. */
const APPEARANCE_KEYS = new Set(['theme', 'accent', 'glass']);
export { readableAccent, contrastTextForAccent };
// When a record reached MOVO (created_at), falling back to when it happened for older local rows.
const logStamp = (t) => Date.parse(t.created_at || t.occurred_at || t.date || '') || 0;
/** Duplicate warning for a record already logged. */
const dupText = (d) => tr('Already logged: {merchant} · {amount} on {date}.', { merchant: d.merchant, amount: money(d.amount, d.currency), date: formatDate(d.occurred_at, { month: 'short', day: 'numeric' }, 'md') });
const DEFAULTS = {
  theme: 'system', glass: true, clarity: 55, glassEffect: false, depth: DEFAULT_DEPTH, scenery: '', sceneryVisibility: 45, accent: 'green', customColor: '#13b45f', navAccent: 'app', showBalance: true, showBalanceAfterTransaction: true, compact: false, fontStyle: 'default', fontSize: 'default', categoryColors: true, iconColors: true,
  notifications: true, push: false, email: false, inapp: true, cloudSyncEnabled: true, autoSyncOnReconnect: true, catTransactions: true, catAccount: true, catAi: true, catPromo: true, catReports: true,
  biometrics: true, cloudSync: true, localStorage: false, autocat: true, profileName: '', phone: '', location: '', readIds: [], notifSeenAt: '', logsSeenAt: '', subsSeen: '', quietOn: false, quietStart: '22:00', quietEnd: '07:00', pushed: [], devices: [], streak: null, cardStyles: {},
  accountStyles: {}, accountQrCodes: {}, accountQrPending: {}, membershipCards: [], loyaltyRewardRules: {}, layouts: {}, budgets: [], plans: [], spendingLimits: [], subscriptions: [], archive: [], briefing: true, briefingDay: '', onboarded: false, tutorialSeen: false, legalAccepted: '', legalAcceptedRevision: '', legalAcceptedAt: '', homeHero: 'plain', homeHeroDefaultNone: true, seasonalDecor: true, cloudPlanNoticeDay: '', mascot: '', mascotStyle: 'ram',  mascotPaused: false, appIcon: 'default', autoLog: false, autoLogKey: '', autoLogAccount: '', language: '', currency: 'PHP', country: '', cryptoWatchlist: ['btc-bitcoin', 'eth-ethereum', 'sol-solana'], stockWatchlist: ['AAPL', 'MSFT', 'NVDA'], cryptoAlerts: [], cryptoHoldings: [], fxPairs: ['USD:PHP', 'EUR:PHP', 'SGD:PHP', 'JPY:PHP', 'GBP:PHP', 'AUD:PHP'],
};
const NO_SECTION = { section: '' };
const ROOT_FOR = { ScheduledTransactions: 'Menu', Archive: 'Menu', FinancialPlanning: 'Menu', Cashback: 'Menu', ExchangeRates: 'Menu', CryptoMarket: 'Menu', StocksMarket: 'Menu', Home: 'Home', Notifications: 'Home', NotificationDetail: 'Home', NotificationSettings: 'Home', Wallet: 'Wallet', Transactions: 'Transactions', NasrinAI: 'NasrinAI', Menu: 'Menu', Profile: 'Menu', Friends: 'Menu', FriendConversation: 'Menu', FriendProfile: 'Menu', FriendsProfile: 'Menu', FriendsDiscovery: 'Menu', FriendsInvite: 'Menu', FriendsJoin: 'Menu', FriendsSettings: 'Menu', FriendSummary: 'Menu', Subscriptions: 'Menu', Settings: 'Menu', Appearance: 'Menu', EditProfile: 'Menu', HelpCenter: 'Menu', TermsOfService: 'Menu', PrivacyPolicy: 'Menu' };
// Screens reachable while setup is unfinished (see setupDone in App).
const SETUP_SCREENS = new Set(['Home', 'Sign in', 'TermsOfService', 'PrivacyPolicy']);
const SETUP_READING = new Set(['Sign in', 'TermsOfService', 'PrivacyPolicy']);
const DEPTH = { ScheduledTransactions: 1, Archive: 1, FinancialPlanning: 1, Cashback: 1, ExchangeRates: 1, CryptoMarket: 1, StocksMarket: 1, Home: 0, Wallet: 0, NasrinAI: 0, Transactions: 0, Menu: 0, Profile: 1, Friends: 2, FriendConversation: 3, FriendProfile: 4, FriendsProfile: 3, FriendsDiscovery: 3, FriendsInvite: 4, FriendsJoin: 4, FriendsSettings: 4, FriendSummary: 5, Subscriptions: 1, Notifications: 1, Settings: 1, EditProfile: 1, 'Sign in': 1, Appearance: 2, NotificationDetail: 2, NotificationSettings: 2 };
const ORDER = { Home: 0, Wallet: 1, NasrinAI: 2, Transactions: 3, Menu: 4 };
const NAV = [['Home', 'home', 'Home'], ['Wallet', 'wallet', 'Wallet'], ['NasrinAI', 'spark', 'NasrinAI'], ['Transactions', 'list', 'Transactions'], ['Menu', 'grid', 'Menu']];
const BLANK_ACCOUNT = { name: '', account_type: 'bank', institution_name: '', opening_balance: '', creditLimit: '', owedNow: '', currency: '', mask: '', color: '', icon: '', chip: 'gold', contactless: true, cardKind: 'debit', linkedBankId: '' };
const today = () => new Date().toLocaleDateString('en-CA');

function activateArtwork(owner,scope){
  activateCustomStickers(scope.stickers,(images,removed)=>persistOwnerArtwork(owner,images,removed),scope.removed);
}
function readPrefs(onFailure) {
  try {
    const saved = readPreferenceScope(DEFAULTS, null);
    activateArtwork(null,saved);
    return saved.prefs;
  } catch { resetCustomStickerView(); onFailure?.(); return { ...DEFAULTS }; }
}

const hexToRgb = (hex) => { const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex || ''); return m ? `${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)}` : '47,107,255'; };
const monthsBack = (key, n) => { const [y, m] = key.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 - n, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
/* Each record keeps its original amount and currency; `amount` is converted to the home currency for totals. */
const normalize = (t, accountsById, base, rates) => {
  const account = accountsById.get(t.account_id);
  const transferTarget = accountsById.get(t.transfer_to_account_id);
  const origCurrency = t.origCurrency || t.currency || account?.currency || 'PHP';
  const origAmount = Number(t.origAmount ?? t.amount);
  // category: the stored value is kept as categoryId (stable id, or custom text); `category` becomes the compact
  // category's label so totals, budgets and insights group consistently (docs/TRANSACTION_CATEGORIES.md).
  const cat = categoryOf(t.category);
  return {
    ...t,
    categoryId: categoryId(t.category) || t.category || '',
    category: cat.label,
    subcategory: cat.subLabel,
    type: t.transaction_type || t.type,
    date: sharedLedgerDisplayDate(t),
    origAmount, origCurrency, currency: base,
    amount: convert(origAmount, origCurrency, base, rates),
    accountName: account?.name || t.account || 'Manual entry',
    transferToAccountName: transferTarget?.name || (t.transfer_to_account_id ? 'Unknown account' : ''),
  };
};

function useSystemDark() {
  const query = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const [dark, setDark] = useState(!!query?.matches);
  useEffect(() => {
    if (!query?.addEventListener) return undefined;
    const fn = (e) => setDark(e.matches); query.addEventListener('change', fn); return () => query.removeEventListener('change', fn);
  }, [query]);
  return dark;
}

function CountrySheet({ value, locale, onPick, onClose }) {
  const [q, setQ] = useState('');
  const list = COUNTRIES.map(row => ({ row, name: countryName(row[0], locale) })).sort((a, b) => a.name.localeCompare(b.name, locale)).filter(c => !q || `${c.row[0]} ${c.name} ${countryName(c.row[0], 'en')}`.toLowerCase().includes(q.trim().toLowerCase()));
  return <Sheet title={tr('Country or region')} subtitle={tr('Sets the language, home currency and local date and number style. You can still change each one separately.')} onClose={onClose} label={tr('Country or region')} className="sheet-search">
    <label className="search-field"><Icon name="search" size={18} /><input aria-label={tr('Search countries')} placeholder={tr('Search countries')} value={q} onChange={e => setQ(e.target.value)} /></label>
    {!list.length && <p className="empty sheet-empty">{tr('No matches for “{q}”.', { q: q.trim() })}</p>}
    <div className="sheet-list">{list.map(({ row, name }) => <button type="button" key={row[0]} className={`sheet-card${value === row[0] ? ' selected' : ''}`} aria-pressed={value === row[0]} onClick={() => onPick(row)}><span className="currency-code">{row[0]}</span><span className="account-main"><strong>{name}</strong><small>{LANGUAGES.find(l => l.code === row[1])?.name} · {row[2]}</small></span>{value === row[0] && <Icon name="check" size={18} />}</button>)}</div>
  </Sheet>;
}

function CurrencySheet({ value, fx, locale, onPick, onClose }) {
  const [q, setQ] = useState('');
  const list = CURRENCIES.map(code => ({ code, name: currencyName(code, locale) })).filter(c => !q || `${c.code} ${c.name}`.toLowerCase().includes(q.trim().toLowerCase()));
  return <Sheet title={tr('Home currency')} subtitle={tr('Totals, budgets and charts are shown in this currency. Each account keeps its own currency.')} onClose={onClose} label={tr('Home currency')} className="sheet-search">
    <label className="search-field"><Icon name="search" size={18} /><input aria-label={tr('Search currencies')} placeholder={tr('Search currencies')} value={q} onChange={e => setQ(e.target.value)} /></label>
    {!list.length && <p className="empty sheet-empty">{tr('No matches for “{q}”.', { q: q.trim() })}</p>}
    <div className="sheet-list">{list.map(c => <button type="button" key={c.code} className={`sheet-card${value === c.code ? ' selected' : ''}`} aria-pressed={value === c.code} onClick={() => onPick(c.code)}><span className="currency-code">{c.code}</span><span className="account-main"><strong>{c.name}</strong><small>{money(1234.5, c.code)}</small></span>{value === c.code && <Icon name="check" size={18} />}</button>)}</div>
    <p className="fineprint">{fx.live ? tr('Exchange rates updated {date}. Conversions are estimates for tracking only.', { date: formatDate(fx.at, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) }) : tr('Using approximate built-in exchange rates until live rates load. Conversions are estimates for tracking only.')}</p>
  </Sheet>;
}

/*
 * A device copy with no pending changes holds nothing the cloud does not (every row came from a complete,
 * owner-checked cloud read), so the cloud's current rows replace it: new and edited rows, and rows deleted in the
 * cloud (online on this device, or on another one). Any device-only change, invalid row or owner mismatch still
 * stops here for review; pending changes always go through the reconciliation instead.
 */
/** A backup attachment (base64 data URL) as a Blob for the device's attachment store. */
function dataUrlToBlob(dataUrl) {
  const [head, body = ''] = String(dataUrl).split(',', 2);
  const type = (/^data:([^;]+);base64$/.exec(head) || [])[1] || 'application/octet-stream';
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
}
function App() {
  const [session, setSession] = useState(null);
  // One confirmation dialog for log out and every destructive action (components/ConfirmDialog.js).
  const { confirm, cancel:cancelConfirmation, element: confirmDialog } = useConfirmController();
  const { entitlement, refreshEntitlement, entitlementReady } = usePlanEntitlement(session);
  const [authReady, setAuthReady] = useState(!supabaseConfigured);
  const [cloudMode, setCloudMode] = useState(false);
  const [offlineOwnerId, setOfflineOwnerId] = useState(null);
  const [syncState, setSyncState] = useState({status:'idle',message:'',uploaded:0,downloaded:0});
  const [restoredConnection, setRestoredConnection] = useState(false);
  // "Not now" on the reconnect pop-up: keep the small reminder instead until the changes sync (owner, 2026-11-12).
  const [reconnectDeferred, setReconnectDeferred] = useState(false);
  // One automatic sync attempt per reconnection (see the reconnect effect below).
  const autoSyncTriedRef = useRef(false);
  const [autoSyncFailed, setAutoSyncFailed] = useState(false);
  const syncActiveRef = useRef(null);
  // The clean device copy a sync has just saved, until the screen shows it. Until then an effect from an earlier render
  // still holds the rows from before the sync and must not write them back over that copy.
  const syncedCopyRef = useRef(null);
  const lastSyncRetryRef = useRef(false); // the last failed sync only needs the connection back
  const [view, setView] = useState('Home');
  // After each screen change, or a cancelled touch, the bottom bar's touch-down marking (pressNav) is put back in step
  // with the real screen: the active tab and the highlight position.
  const syncNavToView = useCallback(() => {
    const root = ROOT_FOR[viewRef.current];
    document.querySelectorAll('.bottom-nav .nav-item').forEach(item => item.classList.toggle('nav-active', item.dataset.navTarget === root));
    const pill = document.querySelector('.bottom-nav .nav-pill');
    if (pill) { glideDockPill(pill, lastTab.current); pill.classList.toggle('hidden', root === 'NasrinAI'); }
  }, []);
  useLayoutEffect(() => { syncNavToView(); }, [view, syncNavToView]);
  // Keep the current contact and the last release that already selected a
  // destination. A compatibility click must not activate that tab twice.
  const navHoldRef = useRef(null);
  const navReleaseRef = useRef(null);
  const viewRef = useRef('Home');
  const [motion, setMotion] = useState('fade');
  const [scrolled, setScrolled] = useState(false);
  const lastTab = useRef(0);
  const [legalReturnView, setLegalReturnView] = useState('Profile');
  const preferenceBlockedRef = useRef(new Set());
  const [prefs, setPrefsState] = useState(() => readPrefs(() => preferenceBlockedRef.current.add(null)));
  const [stickerTick,setStickerTick]=useState(0);
  const [preferenceOwner, setPreferenceOwner] = useState(null);
  const preferenceOwnerRef = useRef(null);
  const preferenceRecoveryRef = useRef(new Map());
  const preferenceErasureRef = useRef(false);
  const preferenceEpochRef = useRef(0);
  const preferenceEpoch = preferenceEpochRef.current;
  // The walkthrough belongs to this visit and this owner. No progress, form
  // values or identifiers are saved or synchronized.
  const [tourEpoch, setTourEpoch] = useState(null);
  const touring = tourEpoch === preferenceEpoch;
  const closeLiveGuide = useCallback(() => setTourEpoch(null), []);
  const [preferencePersistenceWarning, setPreferencePersistenceWarning] = useState(() => preferenceBlockedRef.current.has(null));
  const prefsRef = useRef(prefs);
  const setPrefs = useCallback(update => {
    const owner = preferenceOwner;
    if (preferenceEpochRef.current !== preferenceEpoch || preferenceOwnerRef.current !== owner || preferenceErasureRef.current || preferenceBlockedRef.current.has(owner)) return;
    // Keep the owner-scoped working value current even before React commits a
    // batched render. A cloud acknowledgement can land in the same batch.
    const current=prefsRef.current;
    const next=typeof update === 'function' ? update(current) : update;
    prefsRef.current=next;
    setPrefsState(next);
  }, [preferenceOwner, preferenceEpoch]);
  // Cloud Sync paused for lack of a plan: shown as a panel (components/CloudPlanNotice.js), at most once a day.
  const [cloudPlanNotice, setCloudPlanNotice] = useState(false);
  /*
   * Paid features follow the server-verified plan. Offline-first: while Cloud Sync is on but the connection is down
   * (or a sync is waiting), a signed-in owner keeps them on this account's device copy; the entitlement is still the
   * last one the server verified for this person and still expires on time. Turning Cloud Sync off preserves
   * on-device features; remote writes still require a connection and current server authorization.
   */
  const deviceCopyAccess = !cloudMode && !!session?.user?.id && offlineOwnerId === session.user.id;
  const cloudBudgetCopyAccess = deviceCopyAccess && prefs.cloudSyncEnabled !== false;
  const safeCloudAccess = (cloudMode || deviceCopyAccess) && syncState.status !== 'blocked';
  const can = feature => canUseFeatureInMode(entitlement, feature, cloudMode);
  const premiumMascots = can('premiumMascots');
  const plan = effectiveAccessPlan(entitlement, safeCloudAccess);
  const cloudSyncRequestedRef = useRef(prefs.cloudSyncEnabled !== false);
  const cloudLoadEpochRef = useRef(0);
  const [accountQrDisplay, setAccountQrDisplay] = useState({});
  const [qrRetryTick, setQrRetryTick] = useState(0);
  const [fx, setFx] = useState(loadRates);
  const [cloudAccounts, setCloudAccounts] = useState([]);
  const [cloudPostings, setCloudPostings] = useState([]);
  const [cloudActivities, setCloudActivities] = useState([]);
  const [cloudBudgets, setCloudBudgets] = useState([]);
  const [cloudBills, setCloudBills] = useState([]);
  const [cloudBillOccurrences, setCloudBillOccurrences] = useState([]);
  const [localAccounts, setLocalAccounts] = useState(loadLocalAccounts);
  const [rawTxs, setRawTxs] = useState(() => loadLocalTransactions());
  const [sceneryPhoto, setSceneryPhotoState] = useState(loadSceneryPhoto);
  const setSceneryPhoto = useCallback((url) => { if (!saveSceneryPhoto(url)) return false; setSceneryPhotoState(url); return true; }, []);
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchOpener = useRef(null);
  const [query, setQuery] = useState('');
  const [txFilter, setTxFilter] = useState('All');
  const [sortKey, setSortKey] = useState('Date');
  const [expanded, setExpanded] = useState(false);
  const [month, setMonth] = useState('');
  const [homeMonthKey, setHomeMonthKey] = useState('');
  const [walletFilter, setWalletFilter] = useState('All');
  const [selectedCardId, setSelectedCardId] = useState('');
  const [nFilter, setNFilter] = useState('All');
  const [activeNotificationId, setActiveNotificationId] = useState('');
  const [sheet, setSheet] = useState(null);
  const [friendInvite, setFriendInvite] = useState('');
  useEffect(() => { setFriendInvite(captureFriendInvite()); }, []);
  const openedFriendInvite = useRef('');
  const [inbox, setInbox] = useState([]); // phone automations that could not be logged (cloud only)
  const [pendingLog, setPendingLog] = useState(null);
  const nativeLog = useRef(null);
  const [nativeLogTick, setNativeLogTick] = useState(0);
  const [widgetRequest,setWidgetRequest]=useState(null);
  const [wearLogRequested, setWearLogRequested] = useState(''); // one of WEAR_ACTIONS; no watch financial data
  const [automationStatus, setAutomationStatus] = useState('idle');
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const noticeIndex = useRef(0);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);
  const [localPersistenceWarning, setLocalPersistenceWarning] = useState(() => preferenceBlockedRef.current.has(null));
  const pendingLocalDataRef = useRef(null);
  // Prevent duplicate cloud loads on INITIAL_SESSION, SIGNED_IN and TOKEN_REFRESHED.
  // This guard also prevents an older user's cloud response from replacing local records.
  const cloudAuthUserRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [recoveryNoticeDismissed, setRecoveryNoticeDismissed] = useState(false);
  const [accountForm, setAccountForm] = useState(BLANK_ACCOUNT);
  const [form, setForm] = useState({ merchant: '', amount: '', transaction_type: 'expense', category: 'food:groceries', account_id: '', transfer_to_account_id: '', occurred_at: today(), time: '', note: '', payment_reference: '', receipt_note: '', receipt_path: '', receipt_path_to_delete: '', receipt_file: null });
  const [csvRows, setCsvRows] = useState([]);
  const [csvErrors, setCsvErrors] = useState([]);
  const [csvFileName, setCsvFileName] = useState('');
  const [importAccountId, setImportAccountId] = useState('');
  const [csvImportSummary, setCsvImportSummary] = useState('');
  const [csvConfirmAction, setCsvConfirmAction] = useState('');
  const systemDark = useSystemDark();

  useEffect(() => {
    const onScroll = () => {
      const top = appScrollTop();
      if (navHoldRef.current) navHoldRef.current.scroll = top;
      setScrolled(top > 6);
    };
    window.addEventListener('scroll', onScroll, { passive: true, capture: true }); return () => window.removeEventListener('scroll', onScroll, true);
  }, []);
  const setPref = useCallback((key, value) => {
    const capturedOwner = preferenceOwner;
    const apply = () => setPrefs(cur => {
      if (preferenceOwnerRef.current !== capturedOwner) return cur;
      return { ...cur, ...appearancePatch(cur, key, value, premiumMascots) };
    });
    if (key === 'autoLogKey' && isNativeApp()) {
      // Never activate a new shortcut device key until Keychain/Keystore
      // confirms it is durably protected on this device.
      saveNativeAutomationKey(value, capturedOwner).then(apply).catch(() =>
        setError(tr('Could not save. Please try again.')));
      return;
    }
    if (APPEARANCE_KEYS.has(key)) revealChange(apply, flushSync); else apply();
  }, [preferenceOwner, setPrefs, premiumMascots]);
  const lang = setLanguage(prefs.language || detectLanguage());
  const [, setI18nTick] = useState(0);
  useEffect(() => {
    let live = true;
    loadLanguage(lang.code).then(changed => { if (live && changed) setI18nTick(n => n + 1); }).catch(() => { /* offline: keep cached or English text */ });
    return () => { live = false; };
  }, [lang.code]);
  setFormatLocale(regionalLocale(lang, prefs.country));
  setBaseCurrency(/^[A-Z]{3}$/.test(prefs.currency || '') ? prefs.currency : 'PHP');
  useEffect(() => {
    if (process.env.NODE_ENV === 'test') return undefined;
    let live = true;
    refreshRates(fx).then(next => { if (live && next) setFx(next); }).catch(() => { /* offline: keep cached or built-in rates */ });
    return () => { live = false; };
  }, []);
  const show = prefs.showBalance !== false;
  const setShow = useCallback((v) => setPref('showBalance', !!v), [setPref]);
  useEffect(() => {
    try {
      // The local automation credential stays only in the native vault.
      // Preferences mirroring may persist harmless theme/notification settings.
      if (preferenceErasureRef.current || preferenceBlockedRef.current.has(preferenceOwner) || preferenceOwnerRef.current !== preferenceOwner) return;
      savePreferenceScope(preferenceOwner, sanitizeNativePreferenceCache(prefsRef.current), getCustomStickers(),localStorage,prefsSync.current.confirmed);
      setPreferencePersistenceWarning(false);
    } catch { setPreferencePersistenceWarning(true); }
  }, [prefs, preferenceOwner, stickerTick]);
  const windowLayout = useLayout();
  const measured = useMemo(() => layoutForText(windowLayout, fontScaleOf(prefs.fontSize)), [windowLayout, prefs.fontSize]);
  // Chosen picture, Live and premium card styles are downloaded once to this device and shown from there (owner, 2026-12-07).
  const keepPremiumStyles = can('premiumStickers');
  useEffect(() => { keepChosenCardStyles(prefs.cardStyles, { premium: keepPremiumStyles }); }, [prefs.cardStyles, keepPremiumStyles]);
  const [burst, setBurst] = useState(null);
  const celebrate = useCallback((label, badge) => {
    if (preferenceOwnerRef.current !== preferenceOwner || preferenceEpochRef.current !== preferenceEpoch) return;
    setBurst({ id: Date.now(), label, badge, epoch: preferenceEpoch });
  }, [preferenceOwner, preferenceEpoch]);
  // Rate MOVO (lib/reviewPrompt.js): after a new record is saved, at a good moment, the phone apps ask the store's own
  // rating dialog to appear. It waits for the save celebration to finish and never shows over a sheet or the lock.
  const reviewGateRef = useRef({ ready: false, sheet: false });
  // Owner-managed settings (lib/appConfig.js): holiday theme, announcement and the rating request rules.
  const { config: appConfig, launchPending } = useAppConfig();
  const iconFireworks = iconFireworksOn(appConfig.seasonal_theme);
  useEffect(() => { if (!isNativeApp()) applyWebIcons(iconFireworks); }, [iconFireworks]);
  const reviewRulesRef = useRef(null);
  reviewRulesRef.current = reviewRules(appConfig.review_prompt);
  const maybeAskForReview = useCallback((records) => {
    if (!shouldAskForReview({ platform: nativePlatform(), state: readReviewState(), records, rules: reviewRulesRef.current })) return;
    window.setTimeout(() => { const gate = reviewGateRef.current; if (gate.ready && !gate.sheet) requestStoreReview(); }, 1800);
  }, []);
  const endBurst = useCallback(() => setBurst(null), []);
  const dupAck = useRef('');
  const shortcutWrite = useRef(null);
  const notify = useCallback(msg => {
    window.clearTimeout(toastTimer.current);
    // A second save can have identical wording. Give it a full presentation.
    const next = msg ? { message: msg, id: ++noticeIndex.current } : null;
    setToast(next);
    if (next) toastTimer.current = window.setTimeout(() => setToast(value => value === next ? null : value), 2800);
  }, []);
  const loadOwnedLocal = useCallback((ownerId,{create=false}={}) => {
    if(cloudAuthUserRef.current!==ownerId)return false;
    const stored=loadOfflineWorkspace(ownerId);
    if(!create&&!stored?.lastConfirmedAt&&!stored?.dirty&&!stored?.deviceOnly)return false;
    if (!stored) {
      // A new signed-in owner starts with a separate empty workspace. Never
      // silently attach guest records to this account.
      const empty={financial_accounts:[],transactions:[]};
      if (!saveOfflineWorkspace(ownerId,{version:2,owner:ownerId,baseline:empty,working:empty,dirty:false,deviceOnly:true}))
        return false;
    }
    const next=loadOfflineWorkspace(ownerId);
    if (!next) return false;
    setOfflineOwnerId(ownerId);
    setLocalAccounts(next.working.financial_accounts);
    setRawTxs(next.working.transactions);
    setCloudPostings(next.working.accounting_postings||[]);
    setCloudActivities(next.working.accounting_activities||[]);
    // A subscriber's budgets and bills come from the same synced device copy offline (owner, 2026-11-12).
    setCloudBills(next.working.financial_bills||[]);
    setCloudBillOccurrences(next.working.bill_occurrences||[]);
    setCloudBudgets(next.working.budgets||[]);
    setCloudMode(false);
    return true;
  }, []);
  /*
   * Badge app icon: native launcher follows the active owner and verified subscription, independently of Cloud Sync.
   * Reconcile default too so a previous owner's badge cannot remain selected after account change.
   */
  const subscriptionPlan = effectivePlan(entitlement);
  useEffect(() => {
    if (!authReady || preferenceOwner !== (session?.user?.id || null)) return;
    const icon = appIconById(prefs.appIcon);
    // Either look of the right icon may stay. Only the person changes the look (AppIconOffer).
    const reconcile = wanted => setNativeAppIcon(nativeIconName(wanted, iconFireworks), nativeIconName(wanted, !iconFireworks));
    if (icon.id === 'default') { if (isNativeApp()) reconcile(icon); return; }
    if (appIconUnlocked(icon, prefs.streak, subscriptionPlan)) { reconcile(icon); return; }
    reconcile(appIconById('default'));
    if (entitlementReady || !session?.user) setPrefs(p => ({ ...p, appIcon: 'default' }));
  }, [prefs.appIcon, prefs.streak, subscriptionPlan, entitlementReady, authReady, session?.user?.id, preferenceOwner, setPrefs, iconFireworks]);
  useEffect(() => {
    if (syncedCopyRef.current?.transactions===rawTxs) syncedCopyRef.current=null;
    if (cloudMode) {
      if (!pendingLocalDataRef.current) setLocalPersistenceWarning(false);
      return;
    }
    let saved=false;
    const ownerId=session?.user?.id;
    if (ownerId) {
      if (offlineOwnerId!==ownerId) return; // auth-transition guard
      const stored=loadOfflineWorkspace(ownerId);
      const synced=syncedCopyRef.current;
      // Rows from a render before the sync's clean save are out of date: the sync's own render follows with the new copy.
      if (synced&&synced.ownerId===ownerId&&stored&&!stored.dirty&&stored.lastConfirmedAt===synced.at)return;
      const data={...(stored?.working||{}),financial_accounts:localAccounts,transactions:rawTxs};
      if (stored) {
        const unchanged=JSON.stringify(data)===JSON.stringify(stored.working);
        saved=unchanged||updateOfflineWorking(ownerId,data);
      }
    } else {
      const transactionsSaved=saveLocalTransactions(rawTxs,false);
      const accountsSaved=saveLocalAccounts(localAccounts);
      saved=transactionsSaved&&accountsSaved;
    }
    if (saved) pendingLocalDataRef.current=null;
    else pendingLocalDataRef.current={ownerId:ownerId||null,transactions:rawTxs,accounts:localAccounts};
    setLocalPersistenceWarning(!saved);
  }, [rawTxs,localAccounts,cloudMode,session?.user?.id,offlineOwnerId]);
  const retryLocalPersistence = useCallback(() => {
    const owner = preferenceOwnerRef.current;
    try {
      if (preferenceBlockedRef.current.has(owner)) {
        const restored = readPreferenceScope(DEFAULTS, owner);
        activateArtwork(owner,restored);
        prefsSync.current.confirmed=restored.confirmed;
        preferenceBlockedRef.current.delete(owner);
        preferenceRecoveryRef.current.delete(owner);
        clearSurfaces().catch(()=>{});
        ++preferenceEpochRef.current;
        prefsRef.current = restored.prefs;
        setPrefsState(restored.prefs);
      }
      savePreferenceScope(owner, sanitizeNativePreferenceCache(prefsRef.current), getCustomStickers(),localStorage,prefsSync.current.confirmed);
      livePulse.current=null;
      syncMonitor.current?.wake();
      setPreferencePersistenceWarning(false);
    } catch {
      setPreferencePersistenceWarning(true);
      notify(tr('Browser storage is unavailable or full. Export your records and retry.'));
      return;
    }
    const pending=pendingLocalDataRef.current;
    if(cloudMode&&!pending){setLocalPersistenceWarning(false);return;}
    const ownerId=session?.user?.id;
    let saved=false;
    if(ownerId){
      const previous=loadOfflineWorkspace(ownerId);
      saved=!!previous&&updateOfflineWorking(ownerId,{...previous.working,
        financial_accounts:pending?.accounts||localAccounts,transactions:pending?.transactions||rawTxs});
    }else{
      const txSaved=saveLocalTransactions(pending?.transactions||rawTxs,false);
      saved=txSaved&&saveLocalAccounts(pending?.accounts||localAccounts);
    }
    if(saved)pendingLocalDataRef.current=null;
    setLocalPersistenceWarning(!saved);
    notify(saved?tr('Local records saved on this device. Pending changes will sync after verification.'):
      tr('Browser storage is unavailable or full. Export your records and retry.'));
  }, [rawTxs,localAccounts,cloudMode,session?.user?.id,notify]);

  // Every callback is scoped to both the selected account and the particular
  // login. A slow sign-in, upload, or previous sign-out cannot settle a newer one.
  const sessionRef=useRef(null);
  const authEpoch=useRef(0);
  // Capture the initiating login, not just the account. A successful old-owner
  // journal write may remain durable, but must never project into another login.
  const captureOperation=useCallback(expected=>{
    const owner=expected?.user?.id||null,cycle=authEpoch.current;
    const admitted=sameProviderLogin(expected,sessionRef.current);
    return ()=>admitted&&cycle===authEpoch.current&&owner===cloudAuthUserRef.current&&!logoutRef.current;
  },[]);
  const livePulse=useRef(null);
  const syncMonitor=useRef(null);
  const logoutRef=useRef(false);
  const openSession=useRef(null);
  const invalidateSession=useRef(null);
  const refreshAttempt=useRef({failures:0,after:0});
  const localRevision=useRef(0);
  const [startupProblem,setStartupProblem]=useState(null);
  const [sessionDevices,setSessionDevices]=useState([]);
  const [workspaceRevision,setWorkspaceRevision]=useState(0);
  const prefsSync = useRef({user:'',ready:false,timer:0});
  const cloudWritesInFlight=useRef(0);
  const uploadsInFlightRef=useRef(0);
  const [preferenceIssue,setPreferenceIssue]=useState('');
  const receivePreferences=useCallback((owner,row)=>{
    if(preferenceOwnerRef.current!==owner||preferenceBlockedRef.current.has(owner))return false;
    const sync=prefsSync.current;
    if(sync.busy){sync.refreshPending=true;return false;}
    let remote,art;
    try{
      const durable=sync.confirmed||readPreferenceScope(DEFAULTS,owner).confirmed;
      remote=readAccountSettings(row,owner);
      if(sync.ready&&sync.user===owner&&durable?.stamp===remote.stamp&&
        sameValue(durable?.base,remote.base)&&sameValue(durable?.stickerIds,remote.stickerIds))return true;
      if(isOlderSettings(remote.stamp,durable?.stamp)){
        // A replica may briefly lag a successful write. Try the marker again.
        return false;
      }
      if(!remote.base&&durable?.base)throw Error('preference_revision');
      art=combineArtwork(durable?.stickerIds,getCustomStickers(),remote.art,removedStickerIds());
      const merged=restoreSettings(DEFAULTS,prefsRef.current,durable?.base,remote.base);
      try{
        const clean=sanitizeNativePreferenceCache(merged);
        if(remote.base&&remote.stamp){
          saveAcknowledgedPreferenceScope(owner,clean,art,remote.base,remote.stamp,localStorage,remote.stickerIds);
        }else{
          savePreferenceScope(owner,clean,art,localStorage,checkpointFor(remote));
        }
      }catch{
        sync.ready=false;
        setPreferencePersistenceWarning(true);
        return false;
      }
      // Store the acknowledged ancestor and in-flight edits as one encrypted
      // owner record, before letting a later login replace the view.
      prefsRef.current=merged;
      sync.confirmed=checkpointFor(remote);
      sync.ready=true;sync.user=owner;
      setPrefsState(merged);
      setPreferenceIssue('');
      displaySyncedStickers(art,remote.stickerIds);
      return true;
    }catch{
      sync.ready=false;
      setPreferenceIssue('review');
      return false;
    }
  },[]);
  const refreshCloud=useCallback(async(user,{allowOffline=false,opening=false,pulse=null,silent=false}={})=>{
    const owner=user?.id,login=sessionRef.current,cycle=authEpoch.current;
    const valid=()=>!!owner&&cloudAuthUserRef.current===owner&&sessionRef.current?.user?.id===owner&&
      authEpoch.current===cycle&&!logoutRef.current&&cloudSyncRequestedRef.current;
    if(!valid()||syncActiveRef.current)return false;
    const request={owner,cycle,revision:localRevision.current,epoch:++cloudLoadEpochRef.current,allowOffline};
    syncActiveRef.current=request;
    const current=()=>valid()&&syncActiveRef.current===request&&cloudLoadEpochRef.current===request.epoch;
    const stable=()=>current()&&request.revision===localRevision.current&&!cloudWritesInFlight.current&&!uploadsInFlightRef.current;
    const later=()=>Object.assign(Error('sync_changed_during_read'),{retryable:true});
    const online=()=>navigator.onLine!==false;
    if(!silent){
      setError('');
      setSyncState({status:'checking',message:'Checking offline and cloud changes…',uploaded:0,downloaded:0});
    }
    let checked=false;
    try{
      await withTimeout(recoverHybridWorkspace(owner),CLOUD_READ_TIMEOUT_MS);
      if(!stable())throw later();
      const captured=(await withTimeout(listOwnerSyncOperations(owner),CLOUD_READ_TIMEOUT_MS)).map(op=>op.id);
      if(!stable())throw later();
      let previous=loadOfflineWorkspace(owner);
      // The encrypted settings acknowledgement can update its compatibility
      // copy while a ledger upload is in flight. Every other field, including
      // the approval flag and deletion journal, must still match exactly.
      const checkedCopy = () => {
        if (!stable()) throw later();
        const latest = loadOfflineWorkspace(owner);
        if (!sameValue(previous, latest && { ...latest, preferenceBase: previous?.preferenceBase })) throw later();
        return latest;
      };
      if(!online())throw later();
      const before=pulse||await readPulse(owner);
      if(!stable())throw later();
      checked=true;
      const held=!!(previous?.dirty&&previous.requiresManualSync&&!allowOffline);
      // A verified session with a complete saved copy can resume locally
      // if a store lookup stalls. The foreground monitor retries hydration.
      // Never let this timer bypass the session probe or open a blank ledger.
      const entitlementTimeout=opening&&previous&&Number(login?.expires_at)*1000>Date.now()?4000:CLOUD_READ_TIMEOUT_MS;
      const verified=await withTimeout(refreshEntitlement({forSession:login}),entitlementTimeout);
      if(!stable())throw later();
      if(verified?.owner&&verified.owner!==owner)throw Error('wrong_owner');
      // Owner SELECT policies and a checked session allow recovery of existing
      // rows. Only a live plan AND the required consent may authorize mutations.
      const writable=canUseFeature(verified,'cloudWrite');
      const canUpload=writable&&!held;
      if(canUpload&&allowOffline&&previous?.requiresManualSync){
        await approveHybridOperations(owner,captured);
        if(!saveOfflineWorkspace(owner,{...checkedCopy(),requiresManualSync:false}))throw Error('sync_approval_failed');
        previous=loadOfflineWorkspace(owner);
      }
      const result=await checkedWorkspace({owner,previous,before,current:stable,canUpload,preferencesReady:!preferenceBlockedRef.current.has(owner)});
      if(pendingLocalDataRef.current?.ownerId===owner)throw later();
      const latest = checkedCopy();
      const {accountsTransactions:confirmed,postings,activities,inbox,bills,billOccurrences,budgets,preferences}=result;
      const shared={...previous?.working,...confirmed,accounting_postings:postings,accounting_activities:activities,
        financial_bills:bills,bill_occurrences:billOccurrences,budgets};
      const pending=!canUpload&&!!previous?.dirty;
      const working=result.workingLedger?{...shared,...result.workingLedger}:shared;
      const synced={version:2,owner,baseline:shared,working,dirty:pending,
        requiresManualSync:pending&&previous.requiresManualSync,
        lastConfirmedAt:new Date().toISOString(),pendingDeletions:pending?previous.pendingDeletions:{},
        deletedRows:pending?previous.deletedRows:{},
        preferenceBase:!sameValue(previous?.preferenceBase, latest?.preferenceBase) ? latest.preferenceBase :
          preferences?.prefs ? cloudSafePreferences(preferences.prefs) : previous?.preferenceBase || null};
      if(!saveOfflineWorkspace(owner,synced))throw Error('sync_storage_unavailable');
      syncedCopyRef.current={ownerId:owner,at:synced.lastConfirmedAt,transactions:working.transactions};
      // Keep this verified owner's settings and ledger together before the
      // journal acknowledgement yields to sign-out or an account change.
      const preferencesApplied=receivePreferences(owner,preferences);
      if(canUpload)await withTimeout(acknowledgeReconciledWorkspace(owner,confirmed,captured),CLOUD_READ_TIMEOUT_MS);
      if(!stable()||!sameValue(loadOfflineWorkspace(owner)?.working,working))throw later();
      livePulse.current=preferencesApplied===false?null:result.pulse;
      refreshAttempt.current={failures:0,after:0};
      setOfflineOwnerId(owner);setLocalAccounts(working.financial_accounts);setRawTxs(working.transactions);
      setCloudAccounts(confirmed.financial_accounts);setCloudPostings(postings);setCloudActivities(activities);
      setCloudBills(bills);setCloudBillOccurrences(billOccurrences);setCloudBudgets(budgets);
      setInbox(inbox);setCloudMode(canUpload);
      if(canUpload){
        setSyncState({status:'synced',message:'Account and transaction changes reconciled.',uploaded:result.uploaded,downloaded:result.downloaded});
      }else{
        const message=held?'Offline changes are saved. Tap Sync local to cloud to upload them.':
          'Cloud Sync requires verified active access. Local records remain on this device.';
        setSyncState({status:'pending',readOnly:true,held,writable,retry:!verified,message,uploaded:0,downloaded:result.downloaded});
        if(!writable&&verified&&(previous?.dirty||confirmed.transactions.length||confirmed.financial_accounts.length))setCloudPlanNotice(true);
      }
      setRestoredConnection(held&&writable);setWorkspaceRevision(v=>v+1);
      lastSyncRetryRef.current=!verified;
      if(opening){setStartupProblem(null);setAuthReady(true);}
      return canUpload;
    }catch(cause){
      if(!current())return false;
      if(isRevoked(cause)){invalidateSession.current?.(owner,cycle);return false;}
      syncedCopyRef.current=null;
      const retry=isNetworkFailure(cause)||cause?.retryable===true;
      const plan=!!cause?.planRequired;
      const failures=refreshAttempt.current.failures+1;
      refreshAttempt.current={failures,after:Date.now()+(retry?Math.min(60000,5000*2**Math.min(4,failures-1)):60000)};
      lastSyncRetryRef.current=retry;
      const message=retry?'No connection to the cloud. Changes are saved on this device. Sync when connection is restored.':
        plan?'Cloud Sync requires verified active access. Local records remain on this device.':
          'Cloud and device history differ unexpectedly. Existing offline records were preserved for review.';
      setSyncState({status:'pending',retry,message,uploaded:0,downloaded:0});
      if(plan)setCloudPlanNotice(true);
      else if(!retry&&!silent)setError(message);
      // Never reset a running view to an older snapshot during a background
      // retry. Network-loss handoff uses the verified device copy separately.
      if(!opening&&silent&&!plan)return false;
      try{
        const canRestore=checked||(retry&&Number(login?.expires_at)*1000>Date.now());
        if(canRestore&&loadOwnedLocal(owner)){
          if(opening)setAuthReady(true);
        }else if(opening)setStartupProblem(retry?'network':'verify');
      }catch{if(opening)setStartupProblem('storage');setLocalPersistenceWarning(true);}
      return false;
    }finally{
      if(syncActiveRef.current===request){
        syncActiveRef.current=null;
        if(valid()&&request.epoch===cloudLoadEpochRef.current)request.followUp?.();
      }
    }
  },[loadOwnedLocal,refreshEntitlement,receivePreferences]);

  const setCloudSyncEnabled=useCallback(async (enabled)=>{
    if(!enabled){
      // Persist the latest confirmed account/transaction copy BEFORE hiding
      // cloud records. Decline switch if browser quota prevents the copy.
      if(session?.user?.id&&cloudMode){
        const ownerId=session.user.id;
        const rows={financial_accounts:cloudAccounts,transactions:rawTxs};
        const previous=loadOfflineWorkspace(ownerId);
        if(!matchesConfirmedOfflineHandoff(ownerId,previous,rows)){
          notify(tr('Cloud and device history differ unexpectedly. Existing offline records were preserved for review.'));
          return false;
        }
        // Reuse the last VERIFIED baseline instead of certifying possibly
        // stale in-memory UI rows as a fresh cloud backup. Preserve extras.
        if(!saveOfflineWorkspace(ownerId,previous)){
          notify(tr('Device storage is full. Cloud Sync remains on; export a backup before trying again.'));
          return false;
        }
        setOfflineOwnerId(ownerId);
        setLocalAccounts(previous.working.financial_accounts);
        setRawTxs(previous.working.transactions);
      }else if(session?.user?.id&&offlineOwnerId!==session.user.id&&!loadOwnedLocal(session.user.id)){
        notify(tr('Unable to open this account’s offline workspace. Cloud settings were not changed.'));
        return false;
      }
      cloudSyncRequestedRef.current=false;++cloudLoadEpochRef.current;
      setPref('cloudSyncEnabled',false);
      setCloudMode(false);setCloudAccounts([]);setCloudBudgets([]);
      setCloudBills([]);setCloudBillOccurrences([]);setInbox([]);
      const cached=loadOfflineWorkspace(session.user.id);
      setCloudPostings(cached?.working.accounting_postings||[]);setCloudActivities(cached?.working.accounting_activities||[]);
      setSyncState({status:'offline',message:'Offline mode. Local changes will be reconciled after reconnecting.',uploaded:0,downloaded:0});
      return true;
    }
    if(!session?.user?.id){notify(tr('Sign in before enabling Cloud Sync. Guest records stay on this device.'));return false;}
    const cycle=authEpoch.current;
    const verified=await refreshEntitlement();
    if(authEpoch.current!==cycle||session.user.id!==cloudAuthUserRef.current)return false;
    if(!canUseFeature(verified,'cloudWrite')){
      notify(tr('Cloud Sync requires an active verified cloud plan. Local records are preserved.'));
      return false;
    }
    cloudSyncRequestedRef.current=true;++cloudLoadEpochRef.current;
    // Reconciliation determines if cloud can be enabled. A failed sync cannot
    // overwrite the dirty working set or falsely mark it as uploaded.
    const ok=await refreshCloud(session.user);
    if(authEpoch.current!==cycle||session.user.id!==cloudAuthUserRef.current)return false;
    // A lost connection keeps Cloud Sync on (it uploads on reconnect); a conflict or plan problem turns it off.
    const keep=!!ok||lastSyncRetryRef.current;
    setPref('cloudSyncEnabled',keep);
    cloudSyncRequestedRef.current=keep;
    return ok;
  },[session,cloudMode,cloudAccounts,rawTxs,offlineOwnerId,refreshCloud,refreshEntitlement,loadOwnedLocal,setPref,notify]);

  /*
   * Offline-first hand-off. When the connection drops, or a cloud save cannot reach the server, a signed-in owner
   * keeps working on this account's own device copy (never guest records, never another person's), and every change
   * is uploaded automatically once the connection is back. Returns true when the device copy is active.
   * Browser network loss must not discard a confirmed owner-specific cloud copy or cancel a subscription.
   */
  const switchToDeviceCopy = useCallback(() => {
    if(!session?.user?.id||cloudAuthUserRef.current!==session.user.id||prefsRef.current.cloudSyncEnabled===false)return false;
    if(!cloudMode)return offlineOwnerId===session.user.id;
    const ownerId=session.user.id,previous=loadOfflineWorkspace(ownerId);
    const rows={financial_accounts:cloudAccounts,transactions:rawTxs};
    const choice=planOfflineNetworkTransition(ownerId,previous,rows);
    const block = message => {
      cloudSyncRequestedRef.current=false;++cloudLoadEpochRef.current;
      setLocalPersistenceWarning(true);
      setSyncState({status:'blocked',message,uploaded:0,downloaded:0});
      notify(message);
      return false;
    };
    // Never turn an unverified empty device cache into an apparent copy of live cloud finances.
    if(choice==='blocked')return block('Signed-in account workspace is unavailable. No records were changed.');
    if(choice==='reuse_confirmed'){
      if(!saveOfflineWorkspace(ownerId,{...previous,requiresManualSync:true}))return block('Offline switch stopped: device storage is full. Export your records before editing.');
      setOfflineOwnerId(ownerId);
      setLocalAccounts(previous.working.financial_accounts);
      setRawTxs(previous.working.transactions);
      setCloudMode(false);
    }else if(!loadOwnedLocal(ownerId)){
      // Restoring a previously verified device copy preserves both the owner journal and newer cloud rows.
      return block('Signed-in account workspace is unavailable. No records were changed.');
    }
    holdOfflineWorkspaceForApproval(ownerId);
    cloudSyncRequestedRef.current=false;++cloudLoadEpochRef.current;
    setSyncState({status:'offline',retry:true,
      message:choice==='restore_stale'
        ? 'No internet. Showing the last saved device copy; you can sync when the connection returns.'
        : 'No internet. Changes are saved on this device; approve sync after reconnection.',
      uploaded:0,downloaded:0});
    return true;
  },[cloudMode,cloudAccounts,rawTxs,session?.user?.id,offlineOwnerId,loadOwnedLocal,notify]);
  // Explicit approval for held offline records. Auth and CAS are still verified by refreshCloud.
  const syncNow = useCallback(() => {
    if(prefsRef.current.cloudSyncEnabled===false||!session?.user||session.user.id!==cloudAuthUserRef.current)return;
    const cycle=authEpoch.current,revision=localRevision.current;
    cloudSyncRequestedRef.current=true;
    const start=()=>{
      if(logoutRef.current||cycle!==authEpoch.current||session.user.id!==cloudAuthUserRef.current||
        !cloudSyncRequestedRef.current||prefsRef.current.cloudSyncEnabled===false)return;
      if(revision!==localRevision.current){setRestoredConnection(true);return;}
      setRestoredConnection(false);
      refreshCloud(session.user,{allowOffline:true}).then(ok=>{
        if(cycle===authEpoch.current&&!ok&&loadOfflineWorkspace(session.user.id)?.requiresManualSync)setRestoredConnection(true);
      }).catch(()=>{if(cycle===authEpoch.current)setRestoredConnection(true);});
    };
    // An automatic, read-only refresh may be finishing at the moment the
    // person approves the upload. Serialize one approval behind that read.
    const active=syncActiveRef.current;
    if(!active)start();
    else if(!active.allowOffline&&active.owner===session.user.id&&active.cycle===cycle)active.followUp=start;
  },[session?.user,refreshCloud]);
  // Online import is allowed to upload automatically only when there are no held offline changes.
  const showDeviceCopyAndSync = (ownerId) => {
    if(cloudAuthUserRef.current!==ownerId)return false;
    const cycle=authEpoch.current;
    const copy=loadOfflineWorkspace(ownerId);
    if(!copy)return false;
    cloudSyncRequestedRef.current=false;++cloudLoadEpochRef.current;
    setOfflineOwnerId(ownerId);setLocalAccounts(copy.working.financial_accounts);setRawTxs(copy.working.transactions);
    setCloudMode(false);
    const manual=copy.requiresManualSync===true || (typeof navigator!=='undefined' && navigator.onLine===false);
    if(manual)holdOfflineWorkspaceForApproval(ownerId);
    setSyncState({status:'pending',retry:!manual,
      message:manual?'Saved on device. Tap Sync local to cloud after reconnecting.':'Saved on device. Uploading to your MOVO account…',
      uploaded:0,downloaded:0});
    if(manual){ if(typeof navigator!=='undefined' && navigator.onLine!==false)setRestoredConnection(true); }
    else window.setTimeout(()=>{
      if(cycle!==authEpoch.current||ownerId!==cloudAuthUserRef.current||prefsRef.current.cloudSyncEnabled===false)return;
      cloudSyncRequestedRef.current=true;
      refreshCloud({id:ownerId}).catch(()=>{});
    },0);
    return true;
  };
  useEffect(() => {
    const wentOffline=()=>{setRestoredConnection(false);autoSyncTriedRef.current=false;setAutoSyncFailed(false);if(cloudMode)switchToDeviceCopy();};
    const cameOnline=()=>{
      const ownerId=session?.user?.id;
      if(ownerId!==cloudAuthUserRef.current)return;
      refreshAttempt.current={failures:0,after:0};
      const workspace=ownerId?loadOfflineWorkspace(ownerId):null;
      if(ownerId&&prefsRef.current.cloudSyncEnabled!==false&&workspace?.dirty&&workspace.requiresManualSync)
        setRestoredConnection(true);
    };
    window.addEventListener('offline',wentOffline);
    window.addEventListener('online',cameOnline);
    return ()=>{
      window.removeEventListener('offline',wentOffline);
      window.removeEventListener('online',cameOnline);
    };
  },[cloudMode,switchToDeviceCopy,session?.user?.id]);
  /*
   * Back online with changes made offline (owner, 2026-11-12). With "Sync automatically when back online" on, they
   * upload silently once the connection has settled; otherwise MOVO asks first (ReconnectSyncPrompt below). Either
   * way the upload goes through the same verified path as "Sync now" (sign-in, plan and conflict checks).
   */
  // One automatic attempt per reconnection: if it does not finish (server busy, plan or conflict check), MOVO asks
  // with the pop-up instead of retrying in a loop. A new offline period or a completed sync allows the next one.
  useEffect(() => {
    if (syncState.status === 'synced') { autoSyncTriedRef.current = false; setAutoSyncFailed(false); }
  }, [syncState.status]);
  useEffect(() => {
    if (!restoredConnection) { setReconnectDeferred(false); return undefined; }
    if (prefs.autoSyncOnReconnect !== true || busy || reconnectDeferred) return undefined;
    if (autoSyncTriedRef.current) { setAutoSyncFailed(true); return undefined; }
    const timer = setTimeout(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      autoSyncTriedRef.current = true;
      syncNow();
    }, 1500);
    return () => clearTimeout(timer);
  }, [restoredConnection, prefs.autoSyncOnReconnect, busy, reconnectDeferred, syncNow]);
  /*
   * Run a cloud write with a deadline. If the server cannot be reached, switch to this account's device copy and
   * return { offline: true } so the caller saves the same change there (it uploads on reconnect). Server answers
   * (validation, permissions) are rethrown unchanged. New records carry their own UUID, so a write that timed out
   * but still reached the cloud is matched on reconnect instead of duplicated.
   */
  const cloudWrite = useCallback(async (run) => {
    const owner=cloudAuthUserRef.current,cycle=authEpoch.current;
    const current=()=>owner&&owner===cloudAuthUserRef.current&&cycle===authEpoch.current&&!logoutRef.current;
    if(!current())throw Error('session_changed');
    ++localRevision.current;
    cloudWritesInFlight.current += 1;
    try {
      const value=await withTimeout(run(),CLOUD_WRITE_TIMEOUT_MS);
      if(!current())throw Error('session_changed');
      livePulse.current=null;
      return {value};
    }
    catch (cause) {
      if(current()&&isRevoked(cause))invalidateSession.current?.(owner,cycle);
      if (current() && isNetworkFailure(cause) && switchToDeviceCopy()) return { offline: true };
      throw cause;
    } finally { cloudWritesInFlight.current -= 1; if(current())syncMonitor.current?.wake(); }
  },[switchToDeviceCopy]);
  /*
   * Online saves, local first (owner, 2026-11-12): input → this device → dashboard → silent cloud sync. `start` gets
   * an onLocal callback; this resolves as soon as the change is committed on this device, with { local, upload },
   * while the cloud upload (`upload`, a cloudWrite result) carries on in the background. Mistakes caught before the
   * device commit (validation, sign-in) still reject here, so the form can show them. A write with no device step
   * resolves with cloudWrite's own result, exactly as before.
   */
  const localFirstWrite = useCallback((start) => new Promise((resolve, reject) => {
    const holder = { settled: false, upload: null };
    holder.upload = cloudWrite(() => start(record => {
      if (holder.settled) return;
      holder.settled = true;
      uploadsInFlightRef.current += 1;
      const upload = Promise.resolve().then(() => holder.upload).finally(() => { uploadsInFlightRef.current -= 1; });
      resolve({ local: record, upload });
    }));
    holder.upload.then(result => { if (!holder.settled) { holder.settled = true; resolve(result); } },
      error => { if (!holder.settled) { holder.settled = true; reject(error); } });
  }), [cloudWrite]);
  /*
   * Local-first create for the quick inputs (NasrinAI chat logging, card purchases, card payments). Resolves with
   * { row } to show now, or { offline: true } when the cloud could not be reached (the caller then saves on the device
   * copy as before). The upload finishes silently: a confirmed save swaps in the server copy, a dropped connection
   * keeps the record on this device for the next sync, and a refusal removes it from the screen and says why.
   */
  const createLocalFirst = useCallback(async (payload) => {
    const ownerId = session.user.id,cycle=authEpoch.current;
    const written = await localFirstWrite(onLocal => createTransaction(payload, ownerId, { onLocal }));
    if (written.offline) return { offline: true };
    if (!written.local) return { row: written.value };
    const row = { ...written.local, created_at: written.local.created_at || new Date().toISOString() };
    written.upload.then(async (result) => {
      if(cycle!==authEpoch.current||cloudAuthUserRef.current!==ownerId)return;
      if (result?.offline) { await persistHybridLocalRows(ownerId, 'transactions', [row]).catch(() => {}); return; }
      if (result?.value) setRawTxs(cur => cur.map(x => x.id === row.id ? result.value : x));
    }, (cause) => {
      if(cycle!==authEpoch.current||cloudAuthUserRef.current!==ownerId)return;
      setRawTxs(cur => cur.filter(x => x.id !== row.id));
      notify(tr('This change could not be saved to your MOVO account: {reason}', { reason: cause?.message || tr('Please try again.') }));
    });
    return { row };
  }, [localFirstWrite, session, notify]);
  // Writes wake the same guarded monitor as Realtime. There is no second
  // timer allowed to certify a partial account/transaction-only snapshot.
  useEffect(()=>{
    if(!session?.user?.id||!authReady||busy||prefs.cloudSyncEnabled===false)return;
    if(syncActiveRef.current||uploadsInFlightRef.current||cloudWritesInFlight.current)return;
    if(cloudMode&&syncedCopyRef.current?.transactions===rawTxs)return;
    syncMonitor.current?.wake();
  },[cloudMode,cloudAccounts,localAccounts,rawTxs,session?.user?.id,authReady,busy,prefs.cloudSyncEnabled]);

  useEffect(() => {
    if (sheet?.name === 'account' && sheet.type) setAccountForm(current => current.account_type === sheet.type ? current : { ...current, account_type: sheet.type });
    if (sheet?.name === 'transaction' && sheet.type) setForm(current => current.transaction_type === sheet.type ? current : { ...current, transaction_type: sheet.type });
  }, [sheet?.name, sheet?.type]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const searchParams = new URLSearchParams(window.location.search);
    const oauthError = hashParams.get('error') || hashParams.get('error_code')
      || searchParams.get('error') || searchParams.get('error_code');
    if (!oauthError) return;
    setView('Sign in');
    setError(tr('Google sign-in could not be completed. Check the Google provider and redirect URL settings, then try again.'));
    const url = new URL(window.location.href);
    ['error', 'error_code', 'error_description'].forEach((key) => url.searchParams.delete(key));
    url.hash = '';
    window.history.replaceState({}, document.title, url.pathname + url.search);
  }, []);

  /* iOS app: the native Liquid Glass top bar and dock mirror the web header and dock (no-op on the web). */
  useEffect(() => startIosInterface(), []);
  useEffect(() => startAndroidPower(), []);
  // The coach highlights the actual DOM buttons. Temporarily use the web
  // controls where iOS would otherwise replace them with native ones.
  useEffect(() => touring ? undefined : startNativeChrome(), [touring]);

  // Keep a cold-start payment in memory while the initial session restores. A URL
  // fragment would also trigger device Back and could dismiss the sheet it opens.
  useEffect(() => listenForAppUrls({
    onLog: hash => {
      if (logoutRef.current) return;
      const bound = currentState.current.authReady || preferenceOwnerRef.current;
      nativeLog.current = { hash, epoch: bound ? preferenceEpochRef.current : null };
      setNativeLogTick(tick => tick + 1);
    },
    onFriend: token => setFriendInvite(saveFriendInvite(token)),
    onAuth: ({ code, error: failure }) => {
      if (failure || !code) {
        setView('Sign in');
        // Never echo OAuth callback parameters or error descriptions.
        setError(`${tr('Sign-in could not be completed. Please try again.')} (${safeNativeOAuthStage(failure ? 'provider' : 'no-code')})`);
        return;
      }
      finishOAuth(code).catch(() => {
        setView('Sign in');
        setError(`${tr('Sign-in could not be completed. Please try again.')} (${safeNativeOAuthStage('exchange')})`);
      });
    },
    onWear: setWearLogRequested,
    onWidget: request => setWidgetRequest({...request,epoch:preferenceOwnerRef.current?preferenceEpochRef.current:null}),
  }), []);

  /* One-shot Apple Watch requests arrive only through the native iPhone bridge. */
  useEffect(() => listenForWearActions(setWearLogRequested), []);

  const activatePreferenceOwner = useCallback((nextOwner) => {
      if (preferenceOwnerRef.current !== nextOwner) {
        clearSurfaces().catch(()=>{});
        ++preferenceEpochRef.current;
        const previousOwner = preferenceOwnerRef.current;
        const previous = { prefs: prefsRef.current, stickers: getCustomStickers(), confirmed:prefsSync.current.confirmed, removed:removedStickerIds() };
        if (!preferenceErasureRef.current && !preferenceBlockedRef.current.has(previousOwner)) {
          preferenceRecoveryRef.current.set(previousOwner, previous);
          try { savePreferenceScope(previousOwner, sanitizeNativePreferenceCache(previous.prefs), previous.stickers,localStorage,previous.confirmed); }
          catch { setPreferencePersistenceWarning(true); }
        }
        preferenceErasureRef.current = false;
        setSheet(null); setPendingLog(null); setSearch(''); setQuery('');
        setAccountForm({ ...BLANK_ACCOUNT });
        setForm({ merchant: '', amount: '', transaction_type: 'expense', category: 'food:groceries', account_id: '', transfer_to_account_id: '', occurred_at: today(), time: '', note: '', payment_reference: '', receipt_note: '', receipt_path: '', receipt_path_to_delete: '', receipt_file: null });
        setCsvRows([]); setCsvErrors([]); setCsvFileName(''); setImportAccountId(''); setCsvImportSummary(''); setCsvConfirmAction('');
        clearTimeout(prefsSync.current.timer); clearTimeout(prefsSync.current.retry);
        prefsSync.current={user:'',ready:false,timer:0};setPreferenceIssue('');
        preferenceOwnerRef.current = nextOwner;
        try {
          const scoped = preferenceRecoveryRef.current.get(nextOwner)
            || readPreferenceScope(DEFAULTS, nextOwner);
          activateArtwork(nextOwner,scoped);
          prefsSync.current.confirmed=scoped.confirmed;
          preferenceBlockedRef.current.delete(nextOwner);
          prefsRef.current = scoped.prefs;
          setPrefsState(scoped.prefs);
          setPreferenceOwner(nextOwner);
        } catch {
          preferenceBlockedRef.current.add(nextOwner);
          // No account's data may remain visible under a different identity.
          setPrefsState({ ...DEFAULTS }); prefsRef.current = { ...DEFAULTS };
          setPreferenceOwner(nextOwner);
          resetCustomStickerView(); setPreferencePersistenceWarning(true);
        }
      }
  }, []);

  // Synchronous identity transitions close protected views in the auth event.
  // Provider calls run outside Supabase's callback and are tied to one epoch.
  const [authRetry,retryAuth]=useState(0);
  useEffect(()=>{
    let mounted=true,events=0,scheduled;
    if(!supabaseConfigured||!supabase){setAuthReady(true);return undefined;}
    const apply=(next,event='RESTORE',force=false)=>{
      if(!mounted)return;
      const owner=next?.user?.id||null;
      const previous=cloudAuthUserRef.current;
      const sameLogin=sameProviderLogin(sessionRef.current,next);
      const replaced=!!previous&&!sameLogin;
      if (replaced || event === 'SIGNED_OUT' || event === 'REVOKED') nativeLog.current = null;
      if(logoutRef.current&&owner&&sameLogin)return;
      if(replaced&&owner)logoutRef.current=false;
      const recovery=event==='PASSWORD_RECOVERY';
      if(!force&&!recovery&&owner&&owner===previous&&sameLogin){
        sessionRef.current=next;setSession(next);
        if(owner)setView(current=>viewAfterAuthenticatedSession(current,owner));
        return;
      }
      const cycle=++authEpoch.current;
      const active=()=>mounted&&cycle===authEpoch.current&&cloudAuthUserRef.current===owner;
      clearTimeout(scheduled);
      syncMonitor.current?.stop();syncMonitor.current=null;
      syncActiveRef.current=null;++cloudLoadEpochRef.current;
      livePulse.current=null;syncedCopyRef.current=null;
      refreshAttempt.current={failures:0,after:0};
      cloudAuthUserRef.current=owner;sessionRef.current=next;
      if(isNativeApp())selectAutomationOwner(owner);
      if(!owner)logoutRef.current=false;
      setStartupProblem(null);setAuthReady(false);
      if(replaced){
        if(owner===previous){
          ++preferenceEpochRef.current;
          clearTimeout(prefsSync.current.timer); clearTimeout(prefsSync.current.retry);
          prefsSync.current={user:'',ready:false,timer:0};setPreferenceIssue('');
          setAccountForm({...BLANK_ACCOUNT});
          setForm({merchant:'',amount:'',transaction_type:'expense',category:'food:groceries',account_id:'',transfer_to_account_id:'',occurred_at:today(),time:'',note:'',payment_reference:'',receipt_note:'',receipt_path:'',receipt_path_to_delete:'',receipt_file:null});
          setCsvRows([]);setCsvErrors([]);setCsvFileName('');setImportAccountId('');setCsvImportSummary('');setCsvConfirmAction('');
        }
        cancelConfirmation(false);
        invalidateChatHistoryWrites();
        setSheet(null);setPendingLog(null);setSearch('');setQuery('');setSelectedCardId('');
        setActiveNotificationId('');setAccountQrDisplay({});setSessionDevices([]);setArchivedAutomations([]);
        setBurst(null);window.clearTimeout(toastTimer.current);setToast(null);setError('');setCloudPlanNotice(false);
        nativeReferralAttempt.current='';referralSubmissionRef.current='';
        setView(owner?'Home':'Sign in');setAuthMode('signin');
        clearFriendInvite();
      }
      activatePreferenceOwner(owner);
      // Bind an early launch to the first restored workspace, including a guest.
      if (nativeLog.current?.epoch === null) nativeLog.current.epoch = preferenceEpochRef.current;
      // No already-persisted account data is retained in a signed-out recovery map.
      if(previous&&previous!==owner&&!preferenceBlockedRef.current.has(previous))preferenceRecoveryRef.current.delete(previous);
      cloudSyncRequestedRef.current=!!owner&&prefsRef.current.cloudSyncEnabled!==false;
      setSession(next);
      setBusy(false);setRestoredConnection(false);autoSyncTriedRef.current=false;setAutoSyncFailed(false);
      setSyncState({status:'idle',message:'',uploaded:0,downloaded:0});
      setCloudMode(false);setCloudAccounts([]);setInbox([]);setCloudBills([]);setCloudBillOccurrences([]);setCloudBudgets([]);
      setCloudPostings([]);setCloudActivities([]);setOfflineOwnerId(null);
      const pending=pendingLocalDataRef.current;
      if(!owner){
        setRawTxs(!pending?.ownerId&&pending?.transactions?pending.transactions:loadLocalTransactions());
        setLocalAccounts(!pending?.ownerId&&pending?.accounts?pending.accounts:loadLocalAccounts());
        if(event==='SIGNED_OUT'||event==='REVOKED'){setView('Sign in');setAuthMode('signin');}
        setAuthReady(true);
        return;
      }
      setRawTxs([]);setLocalAccounts([]);
      setView(current=>viewAfterAuthenticatedSession(current,owner));
      const start=async()=>{
        if(!active())return;
        if(recovery){invalidateSession.current?.(owner,cycle);return;}
        if(cloudSyncRequestedRef.current){
          await refreshCloud(next.user,{opening:true});
          return;
        }
        await withTimeout(recoverHybridWorkspace(owner),CLOUD_READ_TIMEOUT_MS);
        if(!active())return;
        const online=navigator.onLine!==false;
        if(online)await readPulse(owner);
        if(!active())return;
        if(!online&&!(Number(next.expires_at)*1000>Date.now()))throw Error('expired');
        if(!loadOwnedLocal(owner,{create:online}))throw Error('workspace_missing');
        setAuthReady(true);
      };
      const fail=cause=>{
        if(!active())return;
        if(isRevoked(cause))invalidateSession.current?.(owner,cycle);
        else setStartupProblem('verify');
      };
      if(event==='RESTORE')start().catch(fail);
      else scheduled=setTimeout(()=>start().catch(fail),0);
    };
    openSession.current=apply;
    invalidateSession.current=(owner,cycle)=>{
      if(!mounted||cycle!==authEpoch.current||cloudAuthUserRef.current!==owner)return;
      apply(null,'REVOKED',true);
      const cleared=authEpoch.current;
      signOut().catch(()=>{
        if(mounted&&cleared===authEpoch.current&&!sessionRef.current){
          setAuthReady(false);setStartupProblem('logout');
        }
      });
    };
    const restore=async()=>{
      const startEvent=events;
      try{
        const next=await withTimeout(getCurrentSession(),CLOUD_READ_TIMEOUT_MS);
        if(mounted&&startEvent===events)apply(next,'RESTORE',true);
      }catch(cause){
        if(!mounted||startEvent!==events)return;
        if(isRevoked(cause))apply(null,'SIGNED_OUT',true);
        else setStartupProblem('session');
      }
    };
    restore();
    const {data}=supabase.auth.onAuthStateChange((event,next)=>{
      if(!mounted)return;
      ++events;
      apply(next,event);
    });
    return ()=>{
      mounted=false;clearTimeout(scheduled);
      data?.subscription?.unsubscribe();openSession.current=null;invalidateSession.current=null;
      syncActiveRef.current=null;++authEpoch.current;++cloudLoadEpochRef.current;
    };
  },[refreshCloud,loadOwnedLocal,activatePreferenceOwner,cancelConfirmation,authRetry]);

  const currentState=useRef({});
  currentState.current={cloudMode,restoredConnection,authReady,syncState,session,workspaceRevision,entitlement};
  useEffect(()=>{
    const owner=session?.user?.id,cycle=authEpoch.current;
    if(!owner||!authReady||owner!==preferenceOwner||logoutRef.current)return undefined;
    const current=()=>authEpoch.current===cycle&&cloudAuthUserRef.current===owner&&!logoutRef.current;
    const canSync=()=>current()&&prefsRef.current.cloudSyncEnabled!==false;
    const monitor=monitorWorkspace({
      owner,current,canSync,
      onRevoked:()=>invalidateSession.current?.(owner,cycle),
      onPulse:pulse=>{
        if(!current()||!canSync()||syncActiveRef.current||cloudWritesInFlight.current||uploadsInFlightRef.current)return;
        const state=currentState.current;
        if(!state.authReady||pendingLocalDataRef.current?.ownerId===owner||state.syncState.status==='blocked')return;
        if(Date.now()<refreshAttempt.current.after)return;
        const writable=canUseFeature(state.entitlement,'cloudWrite');
        if(samePulse(pulse,livePulse.current)){
          if(state.cloudMode&&writable)return;
          if(state.syncState.readOnly&&state.syncState.writable===writable&&!state.syncState.retry)return;
        }
        const workspace=loadOfflineWorkspace(owner);
        if(workspace?.dirty&&workspace.requiresManualSync&&writable&&!state.restoredConnection)setRestoredConnection(true);
        cloudSyncRequestedRef.current=true;
        // Keep checking session validity even while a slow ledger is loading.
        refreshCloud({id:owner},{pulse,silent:true}).catch(()=>{});
      },
    });
    syncMonitor.current=monitor;
    const unsubscribe=observeCloudChanges(monitor.wake);
    return ()=>{unsubscribe();monitor.stop();if(syncMonitor.current===monitor)syncMonitor.current=null;};
  },[session?.user?.id,preferenceOwner,authReady,refreshCloud,prefs.cloudSyncEnabled]);

  // The launch gate can be retried without reloading or deleting caches.
  const retryStartup=()=>{
    if(startupProblem==='logout'){
      signOut().then(()=>openSession.current?.(null,'SIGNED_OUT',true)).catch(()=>setStartupProblem('logout'));
      return;
    }
    setStartupProblem(null);
    if(sessionRef.current)openSession.current?.(sessionRef.current,'RETRY',true);
    else retryAuth(value=>value+1);
  };
  useEffect(()=>{
    if(authReady||!startupProblem||startupProblem==='logout')return undefined;
    const reconnect=()=>{
      if(sessionRef.current)openSession.current?.(sessionRef.current,'RETRY',true);
      else {setStartupProblem(null);retryAuth(value=>value+1);}
    };
    window.addEventListener('online',reconnect);
    return ()=>window.removeEventListener('online',reconnect);
  },[authReady,startupProblem]);

  // A protected device credential is not proof that it belongs to this account.
  // The registration endpoint verifies the captured JWT and rejects another owner's key.
  const automationOpen = sheet?.name === 'autolog';
  const automationEntitled = canUseFeature(entitlement, 'automation');
  const automationAvailable = can('automation');
  useEffect(() => {
    const owner = session?.user?.id;
    const candidate = isNativeApp() ? nativeAutomationKey() : '';
    if (!owner || !session?.access_token || !candidate || (!prefs.autoLog && !automationOpen) || prefs.autoLogKey
      || !automationEntitled || preferenceOwner !== owner) return undefined;
    const controller = new AbortController();
    let live = true;
    if (automationOpen) setAutomationStatus('registering');
    const timeout = setTimeout(() => controller.abort(), CLOUD_WRITE_TIMEOUT_MS);
    fetch(apiUrl('/api/log'), {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ action: 'register', deviceKey: candidate, ...(prefs.autoLogAccount ? { defaultAccountId: prefs.autoLogAccount } : {}) }),
      signal: controller.signal,
    }).then(async response => {
      if (!response.ok) throw new Error('registration_failed');
      const result = await response.json();
      if (result.registered !== true) throw new Error('registration_failed');
      if (live && preferenceOwnerRef.current === owner
        && nativeAutomationKey() === candidate) setPrefs(current => ({ ...current, autoLogKey: candidate }));
    }).catch(() => {
      if (live && automationOpen && preferenceOwnerRef.current === owner) setAutomationStatus('error');
    }).finally(() => clearTimeout(timeout));
    return () => { live = false; clearTimeout(timeout); controller.abort(); };
  }, [automationOpen, session?.user?.id, session?.access_token, preferenceOwner, prefs.autoLog, prefs.autoLogKey, prefs.autoLogAccount, automationEntitled, setPrefs]);

  /* ---------- derived data ---------- */
  const baseAccounts = cloudMode ? cloudAccounts : localAccounts;
  const base = /^[A-Z]{3}$/.test(prefs.currency || '') ? prefs.currency : 'PHP';
  const rates = fx.rates;
  const toBase = useCallback((value, from) => convert(value, from || 'PHP', base, rates), [base, rates]);
  const useOwnerAccounting=cloudMode||Boolean(session?.user?.id&&offlineOwnerId===session.user.id);
  const visiblePostings=useMemo(()=>{
    if(!useOwnerAccounting)return [];
    const deleted=new Set(loadOfflineWorkspace(session?.user?.id)?.pendingDeletions?.transactions||[]);
    return cloudPostings.filter(row=>!row.transaction_id||!deleted.has(row.transaction_id));
  },[useOwnerAccounting,cloudPostings,session?.user?.id,rawTxs]);
  const txs = useMemo(() => {
    const accountsById = new Map(baseAccounts.map(a => [a.id, a]));
    const regular = rawTxs.map(t => normalize(t, accountsById, base, rates));
    const accounting = (useOwnerAccounting ? cloudActivities : []).map(t => ({
      ...t,
      id: t.transaction_type === 'allocation' ? `allocation-${t.id}` : t.id,
      type: t.transaction_type === 'allocation' ? 'allocation' : 'expense',
      date: t.occurred_at, origAmount: Number(t.amount), origCurrency: t.currency || base,
      currency: base, amount: convert(Number(t.amount), t.currency || base, base, rates),
      accountName: t.source_account_id ? (accountsById.get(t.source_account_id)?.name || tr('Account')) : tr('Accounting event'),
    }));
    // A record whose currency has no exchange rate keeps its own amount on screen but adds 0 to home-currency totals,
    // so one such record can no longer blank a whole month's income, expenses and charts (audit 2026-11-23).
    return [...regular, ...accounting].filter(t => Number.isFinite(new Date(t.date).getTime()))
      .map(t => (Number.isFinite(t.amount) ? t : { ...t, amount: 0, unconvertible: true }))
      .sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [rawTxs, useOwnerAccounting, cloudActivities, baseAccounts, base, rates]);
  const accountsView = useMemo(() => {
    const ledger = [...txs, ...visiblePostings];
    const links = prefs.cardBankLinks || {};
    const cardKindOf = (account) => prefs.accountStyles?.[account.id]?.cardKind || account.cardKind || 'debit';
    const indexed = buildIndexedBalances(baseAccounts, ledger, links, prefs.accountStyles,
      (amount, from, to) => convert(amount, from || 'PHP', to || 'PHP', rates), cloudMode);
    const byAccountId = new Map(baseAccounts.map(account => [account.id, account]));
    return baseAccounts.map(a => {
      const st = prefs.accountStyles?.[a.id] || {};
      const currency = a.currency || 'PHP';
      const linkedBankId = a.account_type === 'card' && cardKindOf(a) === 'debit' ? links[a.id] || '' : '';
      const linkedBank = linkedBankId ? (byAccountId.get(linkedBankId)?.account_type === 'bank' ? byAccountId.get(linkedBankId) : null) : null;
      const ledgerBalances = indexed.get(linkedBank?.id || a.id) || { settled: NaN, available: NaN };
      const ledgerBalance = ledgerBalances.settled;
      const adjusted = applyCardPayments({ ...a, cardKind: st.cardKind || a.cardKind, balance: ledgerBalance }, prefs.creditCardPayments?.[a.id] || []);
      const balance = adjusted.balance;
      return { ...a, chip: st.chip || a.chip, contactless: st.contactless ?? a.contactless ?? (a.account_type === 'card'), cardKind: st.cardKind || a.cardKind, cardNetwork: st.cardNetwork || a.cardNetwork || '', creditLimit: Number(st.creditLimit) || 0, issuerBankId: st.issuerBankId || '', mask: a.mask || st.mask || '', brand: a.brand || 'blue', balance, available_balance: ledgerBalances.available, recordedPaymentsApplied: adjusted.recordedPaymentsApplied, currency: linkedBank ? (linkedBank.currency || currency) : currency, linkedAccountId: linkedBank ? linkedBank.id : '' };
    });
  }, [baseAccounts, txs, cloudMode, visiblePostings, prefs.accountStyles, prefs.cardBankLinks, prefs.creditCardPayments, rates]);
  // Pure derived ledger display: does not write or modify any transaction rows.
  const transactionBalances = useMemo(() => buildTransactionRunningBalances({
    transactions: txs, postings: visiblePostings, accounts: baseAccounts,
    cardBankLinks: prefs.cardBankLinks || {}, accountStyles: prefs.accountStyles || {},
    creditCardPayments: prefs.creditCardPayments || {},
    convertAmount: (amount, from, to) => convert(amount, from, to, rates),
  }), [txs, visiblePostings, baseAccounts, prefs.cardBankLinks, prefs.accountStyles, prefs.creditCardPayments, rates]);
  const accountsByType = useMemo(() => ({ card: accountsView.filter(a => a.account_type === 'card'), bank: accountsView.filter(a => a.account_type === 'bank'), e_wallet: accountsView.filter(a => a.account_type === 'e_wallet') }), [accountsView]);
  const refDate = useMemo(() => (cloudMode || !txs.length ? new Date() : new Date(txs[0].date)), [cloudMode, txs]);
  const refMonth = monthKey(refDate);
  const activeMonth = month || refMonth;
  const months = useMemo(() => Array.from(new Set([refMonth, ...txs.map(t => monthKey(t.date))])).sort().reverse(), [txs, refMonth]);

  const statsFor = useCallback((key) => {
    const list = key === 'all' ? txs : txs.filter(t => monthKey(t.date) === key);
    const sum = (type) => list.filter(t => t.type === type).reduce((s, t) => s + t.amount, 0);
    const [y, m] = key === 'all' ? [new Date().getFullYear(), new Date().getMonth() + 1] : key.split('-').map(Number);
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const buckets = Array(12).fill(0);
    if (key === 'all') {
      const [ry, rm] = monthKey(new Date()).split('-').map(Number);
      list.filter(t => t.type === 'expense').forEach(t => {
        const [ty, tm] = monthKey(t.date).split('-').map(Number);
        const offset = (ry - ty) * 12 + rm - tm;
        if (offset >= 0 && offset < 12) buckets[11 - offset] += t.amount;
      });
    } else {
      list.filter(t => t.type === 'expense').forEach(t => { const d = Number(dayKey(t.date).slice(8, 10)); buckets[Math.min(11, Math.floor(((d - 1) / days) * 12))] += t.amount; });
    }
    const income = sum('income'); const expenses = sum('expense');
    return { income, expenses, transfers: sum('transfer'), transferCount: list.filter(t => t.type === 'transfer').length, incomeCount: list.filter(t => t.type === 'income').length, net: income - expenses, days, bars: buckets, count: list.length, list };
  }, [txs]);
  const breakdownFor = useCallback((key) => {
    const totals = {}; statsFor(key).list.filter(t => t.type === 'expense').forEach(t => { const b = bucketOf(t.category); totals[b] = (totals[b] || 0) + t.amount; });
    const total = Object.values(totals).reduce((s, v) => s + v, 0);
    return { total, data: BUCKETS.filter(b => totals[b.key]).map(b => ({ ...b, amount: totals[b.key], percent: Math.round((totals[b.key] / total) * 100) })) };
  }, [statsFor]);
  const activeHomeMonth = homeMonthKey || monthKey(new Date());
  const homeRefDate = useMemo(() => { const [y, m] = activeHomeMonth.split('-').map(Number); return new Date(y, m, 0, 12); }, [activeHomeMonth]);
  const homeYears = useMemo(() => Array.from(new Set([new Date().getFullYear(), ...txs.map(t => Number(monthKey(t.date).slice(0, 4)))] )).sort((a, b) => b - a), [txs]);
  const homeStats = useMemo(() => statsFor(activeHomeMonth), [statsFor, activeHomeMonth]);
  const monthStats = useMemo(() => statsFor(activeMonth), [statsFor, activeMonth]);
  // Total balance (lib/totalBalance.js): open accounts, linked debit cards once, card payments that moved no money
  // left out, unconvertible accounts listed instead of breaking the total.
  const balanceTotals = useMemo(() => totalBalance(accountsView, toBase, prefs.creditCardPayments || {}), [accountsView, toBase, prefs.creditCardPayments]);
  // Home's month filter sits on the balance card: a past month shows the total at the end of that month.
  const homeMonthEnd = `${activeHomeMonth}-${String(new Date(Number(activeHomeMonth.slice(0, 4)), Number(activeHomeMonth.slice(5, 7)), 0).getDate()).padStart(2, '0')}`;
  const homeIsPast = homeMonthEnd < dayKey(new Date());
  const stats = useMemo(() => {
    const current = accountsView.length ? balanceTotals.total : txs.reduce((s, t) => s + (t.type === 'income' ? t.amount : t.type === 'expense' ? -t.amount : 0), 0);
    const balance = homeIsPast ? balanceAsOf(current, txs, homeMonthEnd) : current;
    // The line runs through the selected month: only income and expenses change the total (transfers and
    // allocations stay inside it).
    let running = balance - homeStats.net; const daily = new Map();
    homeStats.list.slice().reverse().forEach(t => { if (t.type === 'income' || t.type === 'expense') { running += t.type === 'income' ? t.amount : -t.amount; daily.set(dayKey(t.date), running); } });
    let points = [balance - homeStats.net, ...daily.values()];
    for (let pass = 0; pass < 3; pass += 1) points = points.map((v, i) => { const w = points.slice(Math.max(0, i - 1), i + 2); return w.reduce((s, x) => s + x, 0) / w.length; });
    const savings = savingsBalance(accountsView, toBase, prefs.accountStyles);
    return { balance, balanceExcluded: balanceTotals.excluded.length, income: homeStats.income, expenses: homeStats.expenses, savings, netCashFlow: homeStats.net, trend: points.length > 1 ? points : [balance, balance] };
  }, [accountsView, balanceTotals, homeIsPast, homeMonthEnd, txs, homeStats, toBase, prefs.accountStyles]);
  // Savings is an account-balance measure (cash excluded), not monthly net cash flow. Until a historical
  // savings-balance snapshot is available, do not display a misleading cash-flow trend beside that balance.
  // The current month compares like with like (1st–today against the same days last month); a past month
  // compares that whole month with the one before.
  const deltas = useMemo(() => ({ ...monthOverMonth(txs, homeIsPast ? homeRefDate : new Date(), stats.balance, homeIsPast ? homeMonthEnd : undefined), savings: null }), [txs, homeIsPast, homeRefDate, homeMonthEnd, stats.balance]);
  const homeBreakdown = useMemo(() => breakdownFor(activeHomeMonth), [breakdownFor, activeHomeMonth]);
  const txBreakdown = useMemo(() => breakdownFor(activeMonth), [breakdownFor, activeMonth]);
  const monthTxs = useMemo(() => {
    const type = { Income: 'income', Expenses: 'expense', Transfers: 'transfer' }[txFilter];
    const q = search.trim().toLowerCase();
    return monthStats.list.filter(t => (!type || t.type === type) && (!q || [t.merchant, t.category, t.accountName, t.type].join(' ').toLowerCase().includes(q)));
  }, [monthStats, txFilter, search]);
  const recent = useMemo(() => homeStats.list.filter(t => t.type !== 'transfer' || t.transaction_type === 'allocation').slice(0, 4), [homeStats]);
  // Offline, a signed-in subscriber keeps their synced budgets (the device copy), not this device's guest list.
  const budgets = useMemo(() => (cloudMode || cloudBudgetCopyAccess ? cloudBudgets : (prefs.budgets || [])).map(b => ({ ...b, category: limitCategoryName(b.category), categoryId: categoryId(b.category) || b.category, monthly_limit: toBase(Number(b.monthly_limit), b.currency || 'PHP'), currency: base })), [cloudMode, cloudBudgetCopyAccess, cloudBudgets, prefs.budgets, toBase, base]);
  const budgetList = useMemo(() => budgetProgress(budgets, homeStats.list), [budgets, homeStats]);
  const todayKey = dayKey(new Date());
  // Each limit counts its own day, week (from Monday), month or year, from today's date, whichever month Home shows.
  const spendingLimitList = useMemo(() => spendingLimitProgress((prefs.spendingLimits || []).map(l => ({ ...l, monthly_limit: toBase(Number(l.monthly_limit), l.currency || 'PHP'), currency: base })), [], accountsView, { transactions: txs, now: new Date(`${todayKey}T12:00:00`) }), [prefs.spendingLimits, txs, todayKey, accountsView, toBase, base]);
  // How the person categorised each description before; auto-categorization repeats their own choice first.
  const categoryMemory = useMemo(() => buildCategoryMemory(txs), [txs]);
  const categorySuggestions = useMemo(() => {
    const names = [
      ...budgets.map(b => b.categoryId),
      ...spendingLimitList.filter(l => l.scope === 'category').map(l => l.category),
      ...txs.filter(t => t.type === 'expense').map(t => t.categoryId || t.category),
    ];
    return Array.from(new Set(names.map(categoryOf).filter(c => c.custom).map(c => c.label))).slice(0, 50);
  }, [budgets, spendingLimitList, txs]);
  /* ---------- subscriptions (saved on this device) and NasrinAI's daily briefing ---------- */
  const subscriptions = useMemo(() => (Array.isArray(prefs.subscriptions) ? prefs.subscriptions.filter(s => s && typeof s === 'object' && typeof s.name === 'string' && s.id) : []), [prefs.subscriptions]);
  // Holiday theme set by the owner (lib/seasonalThemes.js, lib/appConfig.js); people can turn the
  // holiday decorations off in Settings → Appearance.
  const season = useMemo(() => (prefs.seasonalDecor === false ? null : activeSeason(appConfig.seasonal_theme, todayKey)), [prefs.seasonalDecor, appConfig.seasonal_theme, todayKey]);
  /* The background follows the seasons unless the person picked one (owner, 2026-12-14). Seasonal landscapes are still images. */
  const seasonalScene = seasonalOn(prefs);
  const sceneryId = effectiveScenery(prefs);
  const snowOn = !seasonalScene && snowEnabled(appConfig.seasonal_theme, prefs.seasonalDecor, prefs.fallingSnow, isWinter(prefs.scenery));
  // Updates (components/useAppUpdates.js): the owner's message and a new icon look. In the middle of the screen, in
  // Notifications and as a device alert; never a card on Home.
  const updates = useAppUpdates({ appConfig, todayKey, appIcon: prefs.appIcon, fireworks: iconFireworks, check: view });
  const [duePromptOpen, setDuePromptOpen] = useState(false);
  // The owner's loading screen (lib/loadingScreen.js): drawn here while the session opens, and saved on the device so
  // public/splash.js shows it from the very first frame of the next launch.
  const loadingScreen = useMemo(() => loadingScreenFor(appConfig, todayKey, { decor: prefs.seasonalDecor !== false }), [appConfig, todayKey, prefs.seasonalDecor]);
  const splashVisible=useLaunchSplash(appConfig, todayKey, prefs.seasonalDecor !== false, (authReady||!!startupProblem)&&!launchPending);
  const subSummary = useMemo(() => summarizeSubscriptions(subscriptions, new Date(`${todayKey}T12:00:00`), toBase), [subscriptions, toBase, todayKey]);
  const plans = useMemo(() => (prefs.plans || []).map(p => { const currency = p.currency || 'PHP'; const target = p.target ?? p.target_amount ?? p.amount; const saved = p.saved ?? p.saved_amount ?? 0; return { ...p, target: toBase(Number(target) || 0, currency), saved: toBase(Number(saved) || 0, currency), fundingAllocations: (Array.isArray(p.fundingAllocations) ? p.fundingAllocations : []).map(a => ({ ...a, amount: toBase(Number(a.amount) || 0, a.currency || currency), currency: base })), due: p.due || p.due_date || p.target_date || p.date || '', currency: base }; }), [prefs.plans, toBase, base]);
  const briefing = useMemo(() => buildBriefing({ txs, refDate, deltas, budgets: budgetList, plans, subs: subSummary }), [txs, refDate, deltas, budgetList, plans, subSummary]);
  const profileLocked = useProfileGate(session?.user?.id);
  const [deviceLocked, setLocked] = useState(() => lockState().enabled && process.env.NODE_ENV !== 'test');
  const locked = deviceLocked || profileLocked;
  const briefingScopeReady = authReady && !locked && matchesWorkspace(session?.user?.id || null, preferenceOwner, offlineOwnerId, cloudMode);
  const briefingActions = useBriefingActions({
    owner: preferenceOwner, generation: preferenceEpoch, today: todayKey,
    permitted: briefingScopeReady && can('insights') && prefs.briefing !== false,
    visible: show, open: sheet?.name === 'briefing', renewals: subSummary.dueSoon,
    limits: spendingLimitList, plans,
  });
  const allowTips = briefingScopeReady && show && prefs.briefing !== false && briefingActions.options.enabled && can('insights');
  // Keep card selection shared by Wallet card carousel and e-wallet display cards.
  const walletCards = [...accountsByType.card, ...accountsByType.e_wallet].filter(a => !a.is_archived);
  const selectedCard = walletCards.find(a => a.id === selectedCardId) || walletCards[0];

  // The provider is the source of active sessions. Never let a stale preference
  // row manufacture a sign-in notification or pretend to revoke credentials.
  const deviceId=sessionDevices.find(d=>d.current)?.id;
  const signInNotices=useMemo(()=>sessionDevices.filter(d=>d.started).map(d=>({
    id:d.id,label:deviceName(d),at:d.started,
  })),[sessionDevices]);
  useEffect(()=>{
    const owner=session?.user?.id,cycle=authEpoch.current;
    if(!owner||!authReady||!prefs.notifications)return undefined;
    let live=true;
    const read=()=>{
      if(!live||document.hidden||navigator.onLine===false||authEpoch.current!==cycle)return;
      deviceList(owner).then(devices=>{
        if(live&&cycle===authEpoch.current)setSessionDevices(devices);
      }).catch(cause=>{
        if(live&&isRevoked(cause))invalidateSession.current?.(owner,cycle);
      });
    };
    read();
    const timer=setInterval(read,60000);
    return ()=>{live=false;clearInterval(timer);};
  },[session?.user?.id,authReady,prefs.notifications]);
  const systemNotices = useMemo(() => buildSystemNotices({ txs, now: new Date(`${todayKey}T12:00:00`), subs: subSummary, budgets: budgetList, spendingLimits: spendingLimitList, bills: cloudBills, billOccurrences: cloudBillOccurrences, tips: allowTips ? briefing.tips : [], devices: signInNotices, deviceId, fmt: (v, cur) => money(v, cur) }), [txs, todayKey, subSummary, budgetList, spendingLimitList, cloudBills, cloudBillOccurrences, briefing.tips, signInNotices, deviceId, plan, allowTips]);
  const allNotifications = useMemo(() => buildNotifications(txs, [...systemNotices.filter(n => can('insights') || !['catReports','catAi'].includes(n.cat)), ...updates.notices]), [txs, systemNotices, updates.notices]);
  const notifications = useMemo(() => {
    if (!prefs.notifications || !prefs.inapp) return [];
    return allNotifications.filter(n => {
      if (n.cat) return prefs[n.cat] !== false;
      if (n.kind === 'Transactions') return prefs.catTransactions;
      if (n.kind === 'Account') return prefs.catAccount;
      if (n.kind === 'System' && /nasrinai/i.test(n.title)) return prefs.catAi;
      if (n.kind === 'System' && /offer|promotion/i.test(n.title)) return prefs.catPromo;
      if (n.kind === 'System' && /summary|report/i.test(n.title)) return prefs.catReports;
      return true;
    });
  }, [allNotifications, prefs.notifications, prefs.inapp, prefs.catTransactions, prefs.catAccount, prefs.catAi, prefs.catPromo, prefs.catReports]);
  // The bell / Home dot means "something new since you last opened Notifications"; row dots clear when each is opened.
  const seenAt = Date.parse(prefs.notifSeenAt || '') || 0;
  const bellActivity = useMemo(() => {
    const read = new Set(prefs.readIds);
    const fresh = notifications.filter(n => !read.has(n.id) && (Date.parse(n.at) || 0) > seenAt);
    return { ids: new Set(notifications.map(n => n.id)), fresh, owner: preferenceOwner };
  }, [notifications, prefs.readIds, seenAt, preferenceOwner]);
  const unread = bellActivity.fresh.length > 0;
  useEffect(() => {
    if (view !== 'Notifications') return;
    // Mark everything currently visible as seen, even if a notification's
    // timestamp is slightly ahead of the device clock.
    const latestVisibleAt = notifications.reduce((latest, n) => Math.max(latest, Date.parse(n.at) || 0), Date.now());
    setPref('notifSeenAt', new Date(latestVisibleAt).toISOString());
  }, [view, notifications.length, setPref]);
  // The Subscriptions badge clears once the person has opened Subscriptions, until a different renewal comes due.
  const dueKey = subSummary.dueSoon.map(s => `${s.id}:${s.next}`).join(',');
  useEffect(() => { if (view === 'Subscriptions' && dueKey && prefs.subsSeen !== dueKey) setPref('subsSeen', dueKey); }, [view, dueKey, prefs.subsSeen, setPref]);
  const subsBadge = dueKey && prefs.subsSeen !== dueKey ? subSummary.dueSoon.length : 0;
  const activeNotification = notifications.find(n => n.id === activeNotificationId);
  const markAllRead = () => setPref('readIds', Array.from(new Set([...prefs.readIds, ...allNotifications.map(n => n.id)])));

  const email = session?.user?.email || tr('Local-only session');
  const name = profileDisplayName(prefs.profileName, session?.user) || tr('Friend');
  const profilePhoto = useProfilePhoto(session, prefs.profilePhoto, setPref, authReady && process.env.NODE_ENV !== 'test');
  const user = { name, email, firstName: name.split(' ')[0], initial: name.slice(0, 1).toUpperCase(), photo: profilePhoto.photo };

  /* ---------- actions ---------- */
  const [planTab, setPlanTab] = useState('overview');
  const [appearanceVisit, setAppearanceVisit] = useState(NO_SECTION); // which Appearance section a Settings row asked for
  const [planVisit, setPlanVisit] = useState(0); // asking for a tab also works while planning is already open
  // Device Back (lib/backNavigation.js): the screens visited, and a flag while Back itself is moving between them.
  const screenTrailRef = useRef(null);
  if (!screenTrailRef.current) screenTrailRef.current = createScreenTrail();
  const backMoveRef = useRef(false);
  /* iPhone edge swipe: a snapshot of each page as it is left, shown blurred under the swipe back to it. */
  const edgeSwipeOnRef = useRef(false);
  const pageSnapsRef = useRef(new Map());
  const swipeBackRef = useRef(false);
  // Back shows the previous page at once, where it was left (owner, 2026-11-12).
  const scrollMemoRef = useRef(new Map());
  const backPaintRef = useRef(null);
  /*
   * Setup gate (owner, 2026-11-11): until the MOVO guide, the walkthrough, signing in (or choosing this device only)
   * and accepting the Terms and Privacy Policy are done, only those steps show. The dashboard stays hidden and the
   * navigation is locked. Tests skip it like the first-run tour unless they set window.__MOVO_SETUP_GATE__.
   */
  const setupGateOn = process.env.NODE_ENV !== 'test' || (typeof window !== 'undefined' && window.__MOVO_SETUP_GATE__ === true);
  const legalAccepted = hasAcceptedLegal(prefs);
  // A restored session or successful sign-in is itself a workspace choice.
  // Consent still has to come from this account's own preferences.
  const workspaceChosen = Boolean(session?.user?.id || prefs.onboarded);
  const setupDone = !setupGateOn || (workspaceChosen && legalAccepted);
  // The app is confirmed with Apple or Google only after the terms are accepted.
  const nativeReferralAttempt = useRef('');
  useEffect(() => {
    const id = session?.user?.id;
    if (!id || !session?.access_token || !setupDone || nativeReferralAttempt.current === id) return;
    nativeReferralAttempt.current = id;
    activateNativeReferral(session).catch(() => { /* Server retains pending verification; no local reward. */ });
  }, [session?.user?.id, session?.access_token, setupDone]);
  // Sign-in may complete a scanned or submitted referral, never subscription checkout.
  const referralSubmissionRef = useRef('');
  useEffect(() => {
    const id = session?.user?.id;
    if (!id || !session?.access_token || !setupDone || !prefs.planWelcomeSeen || !entitlement || referralSubmissionRef.current === id) return;
    if (!pendingReferralSubmission()) return;
    referralSubmissionRef.current = id;
    submitPendingReferral({ access_token: session.access_token }).then(result => {
      if (result === 'awarded') notify(tr('Referral verified. Your signup points are available.'));
      if (result === 'device_used') notify(tr('This device was already used for referral points, so no points were added.'));
    }).catch(() => { referralSubmissionRef.current = ''; });
  }, [session?.user?.id, session?.access_token, setupDone, prefs.planWelcomeSeen, entitlement, notify]);
  const setupDoneRef = useRef(setupDone);
  // Counts the days MOVO is used (device only) for the Rate MOVO timing.
  useEffect(() => { if (setupDone) writeReviewState(noteActiveDay(readReviewState(), todayKey)); }, [setupDone, todayKey]);
  setupDoneRef.current = setupDone;
  const [selectedFriend, setSelectedFriend] = useState(null);
  const go = useCallback((next, params = {}) => {
    if (!setupDoneRef.current && !SETUP_SCREENS.has(next)) return;
    if (params.filter) setTxFilter(params.filter);
    if (['FriendSummary', 'FriendConversation', 'FriendProfile'].includes(next) && params.friend) setSelectedFriend(params.friend);
    if (next === 'FinancialPlanning') { setPlanTab(params.tab || 'overview'); setPlanVisit(visit => visit + 1); }
    if (next === 'Appearance') setAppearanceVisit(params.section ? { section: params.section } : NO_SECTION);
    const prev = viewRef.current; const dPrev = DEPTH[prev] ?? 0; const dNext = DEPTH[next] ?? 0;
    // A return to the page below (device Back, swipe, or an on-screen back arrow to the previous page).
    const isBack = prev !== next && (backMoveRef.current || swipeBackRef.current || screenTrailRef.current.peek() === next);
    const priorScroll = params.dockScroll ?? appScrollTop();
    if (prev !== next) {
      const memo = scrollMemoRef.current; memo.delete(prev); memo.set(prev, priorScroll);
      while (memo.size > 20) memo.delete(memo.keys().next().value);
    }
    setMotion(dNext > dPrev ? 'push' : dNext < dPrev ? 'pop' : (ORDER[next] ?? 0) > (ORDER[prev] ?? 0) ? 'tab-right' : (ORDER[next] ?? 0) < (ORDER[prev] ?? 0) ? 'tab-left' : 'fade');
    if (!backMoveRef.current) screenTrailRef.current.visit(prev, next);
    if (edgeSwipeOnRef.current && prev !== next && !prev.startsWith('Friend') && typeof document !== 'undefined') {
      const snaps = pageSnapsRef.current; const main = document.querySelector('main.screen');
      if (main) {
        snaps.delete(prev);
        snaps.set(prev, { node: main.cloneNode(true), className: main.className.replace(/\benter-\S+/g, '').trim(), scroll: priorScroll });
        while (snaps.size > 6) snaps.delete(snaps.keys().next().value);
      }
    }
    if (isBack) {
      // No entrance motion, amounts at their value, and the scroll where the page was left (applied before paint).
      setMotion('back'); showInstantly(500);
      backPaintRef.current = { scroll: scrollMemoRef.current.get(next) || 0 };
    } else backPaintRef.current = null;
    viewRef.current = next;
    setSheet(null); setError(''); setView(next);
    if (next !== 'Settings') setQuery('');
    if (priorScroll) scrollAppTo(0);
  }, []);
  // An on-screen back arrow that returns to the screen the person came from (e.g. Profile opened from Settings goes back
  // to Settings), or to `fallback` when there is no earlier screen. go() treats the trail's top as a return.
  const goBack = useCallback((fallback) => go(screenTrailRef.current.peek() || fallback), [go]);
  /*
   * The device's own Back (Android button or gesture, browser Back) closes the open sheet first, then returns to the
   * previous screen, then to Home; from Home with nothing open it leaves the app as usual.
   */
  const sheetOpenRef = useRef(false);
  // With room for two panes a selected record sits beside its list, so it is not an open sheet for Back or alerts.
  // Half-folded, a list and its detail already keep to their own halves; other screens use the pane layout.
  const layout = measured.book && setupDone && !locked && view !== 'Sign in' && (measured.book.fold || hasDetailColumn(view) || listBeside(view, ROOT_FOR[view])) ? measured.book : measured;
  const columnsOpen = layout.columns === true && setupDone && !locked;
  const listDetail = columnsOpen && !layout.panel && hasDetailColumn(view);
  const listView = columnsOpen ? listBeside(view, ROOT_FOR[view], { desktop: layout.mode === 'desktop', folded: layout.fold && layout.folded }) : null;
  const pageView = listView === view ? previewBeside(view) : view;
  const openRecord = listDetail ? columnRecord(sheet) : null;
  // Nothing chosen yet: the detail half shows a record of its list. It is not an open sheet and takes no focus.
  const lastRecord = useRef(null);
  if (openRecord) lastRecord.current = openRecord;
  const record = !listDetail ? null : view === 'Transactions' ? recordBeside('tx', openRecord, lastRecord.current, monthTxs)
    : recordBeside('account', openRecord, lastRecord.current, selectedCard ? [selectedCard, ...accountsView] : accountsView);
  const modalSheet = openRecord && ['tx', 'cardDetails'].includes(sheet.name) ? null : sheet;
  sheetOpenRef.current = !!modalSheet;
  const listDetailRef = useRef(false);
  listDetailRef.current = listDetail;
  const closeEditSheet = () => setSheet(open => (listDetailRef.current ? sheetAfterEdit(open) : null));
  // Another record starts at its top.
  const recordKey = record ? `${record.kind}:${record.id}` : '';
  useLayoutEffect(() => { const column = document.querySelector('.detail-column'); if (column) column.scrollTop = 0; }, [recordKey]);
  // Folding on a list moves it from its own column to the page, and back: keep the place either way.
  const listScroll = useRef(0);
  const listColumnRef = useRef(null);
  const [listScrolled, setListScrolled] = useState(false);
  const lastListView = useRef(null);
  useLayoutEffect(() => {
    const previous = lastListView.current; lastListView.current = listView;
    if (previous === listView) return;
    if (listView && listColumnRef.current) {
      if (!previous && viewRef.current === listView) listScroll.current = appScrollTop();
      else if (previous) listScroll.current = 0;
      listColumnRef.current.scrollTop = listScroll.current;
      setListScrolled(listScroll.current > 6);
    } else if (previous && viewRef.current === previous) scrollAppTo(listScroll.current);
  }, [listView]);
  const deviceBack = useCallback(() => {
    // Any open sheet first (each one registers itself, wherever its state lives), then App-level ones.
    if (closeTopBackLayer()) return true;
    if (sheetOpenRef.current) { setSheet(null); return true; }
    const current = viewRef.current;
    const previous = screenTrailRef.current.back() || (current !== 'Home' ? 'Home' : '');
    if (!previous || previous === current) return false;
    backMoveRef.current = true;
    try { go(previous); } finally { backMoveRef.current = false; }
    return true;
  }, [go]);
  /*
   * After Back, before the page is painted: finish every one-off entrance animation inside it (looping ones keep
   * running) and put the scroll back where the page was left. Content that mounts a frame later is caught once more.
   */
  useLayoutEffect(() => {
    const back = backPaintRef.current; if (!back) return undefined;
    backPaintRef.current = null;
    const settle = () => {
      const main = document.querySelector('main.screen');
      try {
        main?.getAnimations?.({ subtree: true }).forEach(a => {
          const timing = a.effect?.getTiming?.();
          if (timing && timing.iterations !== Infinity && a.playState !== 'finished') a.finish();
        });
      } catch { /* older engines: the short entrance plays */ }
      if (back.scroll && Math.abs(appScrollTop() - back.scroll) > 2) { scrollAppTo(back.scroll); }
    };
    settle();
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(settle) : null;
    return () => { if (raf !== null) cancelAnimationFrame(raf); };
  }, [view]);
  useEffect(() => listenForDeviceBack(deviceBack), [deviceBack]);
  // Android: the system back gesture and button come straight to deviceBack (lib/native.js).
  useEffect(() => listenForAndroidBack(deviceBack), [deviceBack]);
  /* iPhone app: swipe in from the left (or right) edge to go back, the screen following the finger
     (lib/edgeSwipeBack.js). Browsers and Android have their own gesture, which arrives as Back above. */
  useEffect(() => {
    if (nativePlatform() !== 'ios' && !(typeof window !== 'undefined' && window.__MOVO_EDGE_SWIPE__ === true)) return undefined;
    edgeSwipeOnRef.current = true;
    const backTarget = () => screenTrailRef.current.peek() || (viewRef.current !== 'Home' ? 'Home' : '');
    const stop = startEdgeSwipeBack({
      onBack: () => {
        swipeBackRef.current = true;
        try { return deviceBack(); } finally { swipeBackRef.current = false; }
      },
      canGoBack: () => hasBackLayer() || sheetOpenRef.current || viewRef.current !== 'Home',
      surface: () => (hasBackLayer() || sheetOpenRef.current || document.querySelector('[aria-modal="true"]') ? null : document.querySelector('main.screen')),
      preview: () => pageSnapsRef.current.get(backTarget()) || null,
      animate: canAnimate(),
    });
    return () => { edgeSwipeOnRef.current = false; pageSnapsRef.current.clear(); stop(); };
  }, [deviceBack]);
  const openLegal = useCallback((next) => {
    if (!['TermsOfService', 'PrivacyPolicy'].includes(view)) setLegalReturnView(view);
    go(next);
  }, [view, go]);
  const openNotification = (n) => {
    setPref('readIds', Array.from(new Set([...prefs.readIds, n.id])));
    if (n.action === 'appIcon') { updates.openIcon(); return; }
    setActiveNotificationId(n.id); go('NotificationDetail');
  };
  const openTx = (t) => setSheet({ name: 'tx', id: t.id });
  const openForm = (type = 'expense', accountId = '') => { setError(''); setForm(f => ({ ...f, transaction_type: type, account_id: accountId || f.account_id, occurred_at: today(), time: '', source: '', ref: '', payment_reference: '', receipt_note: '', receipt_path: '', receipt_path_to_delete: '', receipt_file: null })); setSheet({ name: 'transaction', type }); };
  const openGrocery = () => { setError(''); setSheet({ name: 'grocery' }); };
  const saveGroceryDraft = (draft) => { setPref('groceryDraft', draft); notify(tr('Grocery list saved as draft.')); };
  const logGroceryExpense = ({ merchant, amount, accountId, note }) => { setForm(f => ({ ...f, merchant, amount:String(amount), transaction_type:'expense', category:'food:groceries', account_id:accountId, occurred_at:today(), time:'', note, source:'', ref:'', payment_reference:'', receipt_note:'', receipt_path:'', receipt_path_to_delete:'', receipt_file:null })); setPref('groceryDraft', null); setSheet({ name:'transaction', type:'expense' }); };
  /* "Add amount" on a card or account: a transfer into it from another account, or a manual top-up (income). */
  const openTransferTo = (accountId) => { setError(''); setForm(f => ({ ...f, transaction_type: 'transfer', account_id: '', transfer_to_account_id: accountId, occurred_at: today(), time: '', payment_reference:'', receipt_note:'', receipt_path:'', receipt_path_to_delete:'', receipt_file:null })); setSheet({ name: 'transaction', type: 'transfer' }); };
  const openEditAccount = (account) => {
    setError('');
    setAccountForm({
      name: account.name || '', account_type: account.account_type || 'other',
      institution_name: account.institution_name || '', opening_balance: String(account.opening_balance ?? account.balance ?? 0),
      currency: account.currency || 'PHP', mask: prefs.accountStyles?.[account.id]?.mask || account.mask || '', color: prefs.accountStyles?.[account.id]?.color || '', icon: prefs.accountStyles?.[account.id]?.icon || '',
      chip: prefs.accountStyles?.[account.id]?.chip || 'gold', contactless: prefs.accountStyles?.[account.id]?.contactless ?? true, cardKind: prefs.accountStyles?.[account.id]?.cardKind || 'debit', cardNetwork: prefs.accountStyles?.[account.id]?.cardNetwork || account.cardNetwork || '',
      qrCode: prefs.accountQrCodes?.[account.id] || '',
      linkedBankId: prefs.accountStyles?.[account.id]?.cardKind === 'credit' ? (prefs.accountStyles?.[account.id]?.issuerBankId || '') : (prefs.cardBankLinks?.[account.id] || ''),
      creditLimit: prefs.accountStyles?.[account.id]?.creditLimit ? String(prefs.accountStyles[account.id].creditLimit) : '',
      owedNow: Number(account.opening_balance) < 0 ? String(-Number(account.opening_balance)) : '',
    });
    setSheet({ name: 'account', type: account.account_type, id: account.id });
  };
  const openEditTransaction = (t) => {
    setError('');
    setForm({
      merchant: t.merchant || '', amount: String(t.origAmount ?? t.amount ?? ''), transaction_type: t.type || t.transaction_type || 'expense',
      category: t.categoryId || t.category || 'other', account_id: t.account_id || '', transfer_to_account_id: t.transfer_to_account_id || '',
      occurred_at: sharedCalendarDate(t) || new Date(t.date || t.occurred_at).toLocaleDateString('en-CA'), time: sharedCalendarDate(t) ? '12:00:00' : new Date(t.date || t.occurred_at).toTimeString().slice(0, 8), note: t.note || '', payment_reference: t.payment_reference || '', receipt_note: t.receipt_note || '', receipt_path: t.receipt_path || '', receipt_path_to_delete: '', receipt_file: null,
    });
    setSheet({ name: 'transaction', id: t.id });
  };

  const submittingTransaction=useRef(null);
  const saveTransaction = async (e, receiptDraft = null) => {
    const draft = receiptDraft || form;
    e.preventDefault();
    if(submittingTransaction.current?.epoch===authEpoch.current)return false;
    setError('');
    if (locked || !setupDone || busy || !briefingScopeReady || preferenceEpoch !== preferenceEpochRef.current ||
        preferenceOwnerRef.current !== (session?.user?.id || null)) return false;
    if (cloudMode && !can('cloudWrite')) { setError(tr('Cloud records are read-only. Use local mode or upgrade to Gold.')); return false; }
    const amount = positiveMoney(draft.amount); const type = draft.transaction_type;
    if (!draft.merchant.trim() || !Number.isFinite(amount)) { setError(tr('Enter a description and a valid positive amount.')); return false; }
    // Every record belongs to an account: nothing is logged until an account or card exists.
    if (!formAccounts.length) { setError(tr('Add an account or card in Wallet first, then log this transaction.')); return false; }
    if (!draft.account_id) { setError(tr('Choose an account before saving this transaction.')); return false; }
    if (type === 'transfer' && (!draft.account_id || !draft.transfer_to_account_id || draft.transfer_to_account_id === draft.account_id)) { setError(tr('Choose two different accounts for a transfer.')); return false; }
    // A transfer stores one amount, so both accounts must use the same currency; otherwise the receiving account's
    // balance would be re-converted at each day's rate (audit 2026-11-23).
    if (type === 'transfer' && !sameTransferCurrency(formAccounts, draft.account_id, draft.transfer_to_account_id)) { setError(tr('Transfers move money between accounts in the same currency. For another currency, record an expense from one account and an income in the other.')); return false; }
    if (sheet?.name === 'shortcutReview') {
      const manual = sheet.manualReview && draft.source === 'Manual' && ['income','expense'].includes(type);
      if (locked || !setupDone || busy || shortcutWrite.current || (!manual && (!can('automation') || !safeCloudAccess))
        || sheet.epoch !== preferenceEpochRef.current || preferenceOwnerRef.current !== (session?.user?.id || null)) {
        setError(tr('Could not save. Please try again.')); return false;
      }
      if (!validShortcutAccounts(draft, formAccounts, sheet.currency)) {
        setError(tr('Choose an account before saving this transaction.')); return false;
      }
    }
    const category = type === 'income' ? 'Income' : type === 'transfer' ? 'Transfer' : draft.category;
    // Time is recorded automatically (hour, minute, second) at the moment of saving unless one was set.
    const clock = /^\d{2}:\d{2}(:\d{2})?$/.test(draft.time || '') ? (draft.time.length === 5 ? `${draft.time}:00` : draft.time) : new Date().toTimeString().slice(0, 8);
    const stamp = new Date(`${draft.occurred_at}T${clock}`);
    if (Number.isNaN(stamp.getTime())) { setError(tr('Enter a valid date and time.')); return false; }
    const editingId = sheet?.name === 'transaction' ? sheet.id : null;
    const occurred_at = sharedLedgerEditedTimestamp(editingId ? rawTxs.find(x => x.id === editingId) : null, draft.occurred_at, clock, stamp.toISOString());
    const txCurrency = formAccounts.find(a => a.id === draft.account_id)?.currency || base;
    // Duplicate guard (receipts, notifications, chat and manual entries): warn once, a second Save logs it anyway.
    const dup = editingId ? null : findDuplicate({ merchant: draft.merchant, amount, type, date: occurred_at, account_id: draft.account_id, currency: txCurrency, transfer_to_account_id: draft.transfer_to_account_id, ref: draft.ref || '' }, rawTxs);
    const sig = JSON.stringify([type, amount, draft.merchant.trim().toLowerCase(), draft.occurred_at,
      draft.account_id, draft.transfer_to_account_id, txCurrency, draft.ref, dup?.id]);
    if (dup && dupAck.current !== sig) { dupAck.current = sig; setError(`${dupText(dup)} ${tr('Save again to log it anyway.')}`); return false; }
    dupAck.current = '';
    const submission={epoch:authEpoch.current};
    const visible=captureOperation(session);
    if(!visible())return false;
    submittingTransaction.current=submission;
    ++localRevision.current;
    if (sheet?.name === 'shortcutReview') shortcutWrite.current = sheet;
    setBusy(true);
    let uploadedReceiptPath = '';
    const oldReceiptPath = draft.receipt_path_to_delete || (draft.receipt_file ? draft.receipt_path : '');
    // Offline-first: `online` turns false when the cloud cannot be reached; the same change is then saved on this
    // account's device copy and uploads automatically on reconnect.
    let online = cloudMode;
    // A new record gets its UUID here, so the cloud save and any device fallback describe the same record.
    const newId = editingId ? null : (sheet?.name === 'shortcutReview' ? sheet.recordId : newRecordId());
    try {
      let receiptPath = draft.receipt_path || null;
      if (draft.receipt_file) {
        const file = draft.receipt_file;
        if (file.size > 10 * 1024 * 1024 || !['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type)) throw new Error(tr('Use a JPG, PNG, WebP or PDF receipt smaller than 10 MB.'));
        if (online) {
          if (!can('cloudWrite')) throw new Error(tr('Cloud records are read-only. Use local mode to attach a receipt.'));
          const extension = ({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'})[file.type];
          const path = `${session.user.id}/${window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`}.${extension}`;
          const upload = await cloudWrite(() => supabase.storage.from('movo-receipts').upload(path,file,{contentType:file.type,upsert:false}).then(result => { if (result.error) throw result.error; return result; }));
          if (upload.offline) online = false; else { uploadedReceiptPath = path; receiptPath = path; }
        }
        if (!online) receiptPath = await putLocalAttachment(file);
        if(!visible())return false;
      }
      const paidSub = !editingId && type === 'expense' && draft.subscriptionPaymentId
        ? subscriptions.find(item => item.id === draft.subscriptionPaymentId) : null;
      let subscriptionNextDue = '';
      if (paidSub && paidSub.status !== 'cancelled' && paidSub.status !== 'paused') {
        subscriptionNextDue = billingDate(paidSub.start, paidSub.cycle, 1);
        const paidOn = String(occurred_at || today()).slice(0, 10);
        let advanceGuard = 0;
        while (subscriptionNextDue && subscriptionNextDue <= paidOn && advanceGuard < 400) {
          subscriptionNextDue = billingDate(subscriptionNextDue, paidSub.cycle, 1);
          advanceGuard += 1;
        }
      }
      const subscriptionReference = paidSub && subscriptionNextDue
        ? `movo-subscription:${paidSub.id}:${paidSub.start}:${subscriptionNextDue}` : undefined;
      const subscriptionPaymentState = paidSub && subscriptionNextDue ? {
        previous: {
          start: paidSub.start,
          lastPaidAt: paidSub.lastPaidAt ?? null,
          lastPaidAmount: paidSub.lastPaidAmount ?? null,
          lastPaidCurrency: paidSub.lastPaidCurrency ?? null,
        },
        next: {
          start: subscriptionNextDue,
          lastPaidAt: occurred_at,
          lastPaidAmount: Number(paidSub.amount) || amount,
          lastPaidCurrency: paidSub.currency || txCurrency,
        },
      } : null;
      let savedTransaction = null;
      // Resolves true once a local-first save is confirmed by the cloud (false when it stayed on this device).
      let backgroundUpload = null;
      if (online) {
        const auto = !editingId && AUTOMATION_SOURCES.includes(draft.source) ? { source: draft.source, external_reference: draft.ref || undefined } : {};
        const payload = { id: newId || undefined, merchant: draft.merchant.trim(), amount, currency: txCurrency, transaction_type: type, category, account_id: draft.account_id, transfer_to_account_id: type === 'transfer' ? draft.transfer_to_account_id : undefined, occurred_at, note: draft.note, payment_reference: draft.payment_reference, receipt_note: draft.receipt_note, receipt_path: receiptPath, external_reference: subscriptionReference };
        // Local first (owner, 2026-11-12): the change is committed on this device and shown at once; the cloud upload
        // finishes silently. A subscription payment also records the payment attempt, which needs the cloud row
        // first, so it keeps waiting for the cloud as before.
        const write = (onLocal) => editingId ? updateTransaction(editingId, payload, { onLocal }) : auto.source ? createAutomated({ ...payload, ...auto }) : createTransaction(payload, session.user.id, { onLocal });
        const before = editingId ? rawTxs.find(x => x.id === editingId) : null;
        const written = paidSub ? await cloudWrite(() => write()) : await localFirstWrite(write);
        if(!visible())return false;
        if (written.offline) online = false;
        else {
          const row = written.local
            ? { ...(before || {}), ...written.local, ...(editingId ? {} : { created_at: written.local.created_at || new Date().toISOString() }) }
            : written.value;
          const transactionRow = subscriptionPaymentState ? { ...row, subscription_payment_state: subscriptionPaymentState } : row;
          savedTransaction = transactionRow;
          if (!editingId) markFresh(row.id);
          setRawTxs(cur => editingId ? cur.map(x => x.id === editingId ? transactionRow : x) : addLedgerRows(cur,[transactionRow]));
          notify(written.local ? (editingId ? tr('Transaction updated.') : tr('Transaction saved.'))
            : editingId ? tr('Transaction updated in your MOVO account.') : tr('Transaction saved to your MOVO account.'));
          if (!editingId) { celebrate(); maybeAskForReview(rawTxs.length + 1); }
          if (written.local) {
            const recordId = transactionRow.id;
            const ownerId = session.user.id;
            backgroundUpload = written.upload.then(async (result) => {
              if(!visible())return false;
              if (result?.offline) {
                // The connection dropped mid-upload: the change stays on this device and syncs when back online.
                await persistHybridLocalRows(ownerId, 'transactions', [transactionRow]).catch(() => {});
                return false;
              }
              const server = result?.value;
              if (server) setRawTxs(cur => cur.map(x => x.id === recordId ? (subscriptionPaymentState ? { ...server, subscription_payment_state: subscriptionPaymentState } : server) : x));
              return true;
            }, (cause) => {
              if(!visible())return false;
              // The server refused the change (permission or a rule the form cannot check): undo it on screen.
              setRawTxs(cur => editingId ? cur.map(x => x.id === recordId ? (before || x) : x) : cur.filter(x => x.id !== recordId));
              notify(tr('This change could not be saved to your MOVO account: {reason}', { reason: cause?.message || tr('Please try again.') }));
              if (uploadedReceiptPath && supabase) supabase.storage.from('movo-receipts').remove([uploadedReceiptPath]).catch(() => {});
              return false;
            });
          }
        }
      }
      if (!online) {
        // An edit keeps the record's own fields (source, import reference, schedule, revision) and changes only what
        // the form edits, the same as an edit made online.
        const ownerCopy = session?.user?.id ? loadOfflineWorkspace(session.user.id) : null;
        const existing = editingId ? (cloudMode ? ownerCopy?.working.transactions : rawTxs)?.find(x => x.id === editingId) : null;
        if (editingId && !existing) throw new Error(tr('This record is not on this device yet. Try again when you are back online.'));
        const auto = !editingId && AUTOMATION_SOURCES.includes(draft.source);
        const row = { ...(existing || {}), id: editingId || newId, merchant: draft.merchant.trim().slice(0, 160), amount, currency: txCurrency, transaction_type: type, category, account_id: draft.account_id || 'local', transfer_to_account_id: type === 'transfer' ? draft.transfer_to_account_id : undefined, occurred_at, note: draft.note.trim().slice(0, 1000), payment_reference: String(draft.payment_reference||'').trim().slice(0,120)||null, receipt_note: String(draft.receipt_note||'').trim().slice(0,500)||null, receipt_path: receiptPath, ...(existing ? {} : { external_reference: auto ? (draft.ref || undefined) : subscriptionReference, source: auto ? draft.source : 'Manual', created_at: new Date().toISOString() }) };
        const transactionRow = subscriptionPaymentState ? { ...row, subscription_payment_state: subscriptionPaymentState } : row;
        if(session?.user?.id) await persistHybridLocalRows(session.user.id,'transactions',[transactionRow]);
        if(!visible())return false;
        savedTransaction = transactionRow;
        if (!editingId) markFresh(row.id);
        setRawTxs(cur => editingId ? cur.map(x => x.id === editingId ? transactionRow : x) : addLedgerRows(cur,[transactionRow]));
        notify(cloudMode ? tr('No connection. Saved on this device; it uploads automatically when you are back online.') : editingId ? tr('Transaction updated on this device.') : tr('Saved on this device only.'));
        if (!editingId) { celebrate(); maybeAskForReview(rawTxs.length + 1); }
      }
      if (paidSub && subscriptionNextDue) {
        if (online && session?.user?.id && savedTransaction?.id) {
          await recordPaymentAttempt(session.user.id, {
            source_type: 'subscription', source_id: String(paidSub.id), due_date: paidSub.start,
            next_due_date: subscriptionNextDue, transaction_id: savedTransaction.id, status: 'paid',
            attempted_at: occurred_at, previous_state: subscriptionPaymentState?.previous,
            amount: Number(paidSub.amount) || amount, currency: paidSub.currency || txCurrency,
            account_id: draft.account_id, note: 'Subscription renewal recorded',
          }).catch(() => null);
        }
        if(!visible())return false;
        setPref('subscriptions', subscriptions.map(item => item.id === paidSub.id
          ? { ...item, ...subscriptionPaymentState.next }
          : item));
        notify(tr('Subscription payment recorded. Next billing date updated.'));
      }
      // After a local-first save these run silently once the cloud has confirmed it; otherwise as before.
      if (!editingId && online && session?.user) {
        const user = session.user;
        if (backgroundUpload) backgroundUpload.then(done => { if (done && visible()) refreshCloud(user).catch(() => {}); });
        else await refreshCloud(user);
      }
      if (visible() && online && oldReceiptPath && oldReceiptPath !== receiptPath) {
        const removeOld = () => supabase.storage.from('movo-receipts').remove([oldReceiptPath]).catch(() => {});
        if (backgroundUpload) backgroundUpload.then(done => { if (done && visible()) removeOld(); });
        else await removeOld();
      }
      if(!visible())return false;
      if (sheet?.name !== 'shortcutReview') setForm({ ...draft, merchant: '', amount: '', note: '', time: '', occurred_at: today(), source: '', ref: '', subscriptionPaymentId: '', payment_reference: '', receipt_note: '', receipt_path: '', receipt_path_to_delete: '', receipt_file: null });
      closeEditSheet(); return true;
    } catch (err) {
      if(!visible())return false;
      if (uploadedReceiptPath && supabase) await supabase.storage.from('movo-receipts').remove([uploadedReceiptPath]).catch(() => {});
      if(!visible())return false;
      setError(err?.message || (editingId ? tr('Could not update this transaction. Check the details and try again.') : tr('Could not save this transaction. Check the selected account and try again.')));
      return false;
    } finally {
      if (shortcutWrite.current === sheet) shortcutWrite.current = null;
      if(submittingTransaction.current===submission)submittingTransaction.current=null;
      if(visible())setBusy(false);
    }
  };
  const handleCsvFile = (file) => {
    const current=captureOperation(session);
    if (!file||!current()) return;
    setCsvConfirmAction('');
    setCsvFileName(file.name || 'transactions.csv');
    setCsvRows([]); setCsvErrors([]); setCsvImportSummary('');
    if (file.size > 5 * 1024 * 1024) { setCsvErrors([{ line: 1, message: tr('CSV file must be 5 MB or smaller.') }]); return; }
    if (!/\.csv$/i.test(file.name || '') && !['text/csv', 'application/vnd.ms-excel'].includes(file.type)) { setCsvErrors([{ line: 1, message: tr('Choose a CSV file.') }]); return; }
    setCsvRows([]); setCsvErrors([]); setCsvImportSummary('');
    const reader = new FileReader();
    reader.onload = () => {
      if(!current())return;
      try {
        const result = parseCsvTransactions(String(reader.result || ''));
        setCsvRows(result.transactions);
        setCsvErrors(result.errors);
        if (!result.transactions.length && !result.errors.length) setCsvErrors([{ line: 1, message: tr('No transactions were found in this file.') }]);
      } catch (err) {
        setCsvRows([]);
        setCsvErrors([{ line: 1, message: err?.message || 'Could not read this CSV file.' }]);
      }
    };
    reader.onerror = () => {if(current())setCsvErrors([{ line: 1, message: tr('Could not read this file. Please try another CSV.') }]);};
    reader.readAsText(file);
  };

  const discardCsvPreview = () => {
    if (busy || csvConfirmAction !== 'discard') return;
    setCsvRows([]); setCsvErrors([]); setCsvImportSummary('');
    setCsvFileName(''); setImportAccountId(''); setCsvConfirmAction('');
    notify(tr('Uploaded preview discarded. Existing local records were not changed.'));
  };
  const confirmCsvImport = async () => {
    const current=captureOperation(session);
    if (!current()||busy || !csvRows.length || csvConfirmAction !== 'save') return;
    // CSV and backup imports are saved on this device first and never sent to a cloud API directly. With Cloud Sync
    // on, they go into this account's device copy, show on every page at once, and upload through the same verified
    // offline sync as any other device change (now, or when the connection is back).
    const signedOwner=session?.user?.id;
    const viaCloud=cloudMode&&!!signedOwner;
    setBusy(true); setCsvConfirmAction(''); setCsvImportSummary('');
    const created = []; const errors = [...csvErrors];
    const fingerprints = new Set(rawTxs.map(t => transactionFingerprint(t)));
    const ownerSnapshot=signedOwner?loadOfflineWorkspace(signedOwner):null;
    const persistedBefore=signedOwner?ownerSnapshot?.working.transactions:loadLocalTransactions();
    if(signedOwner&&(!ownerSnapshot||(!viaCloud&&offlineOwnerId!==signedOwner)))
      {setBusy(false);setCsvImportSummary(tr('Unable to access the signed-in account’s local workspace. Nothing was imported.'));return;}
    try {
      for (let i = 0; i < csvRows.length; i += 1) {
        const row = csvRows[i];
        const matchingSource = findUniqueCsvAccount(formAccounts, row.account_name);
        if (matchingSource.ambiguous) {
          errors.push({ line: i + 2, message: tr('Multiple wallet accounts match “{name}”. Rename them before importing.', { name: row.account_name }) });
          continue;
        }
        // A signed-in account's records always belong to a real wallet account, so they can sync.
        const accountId = matchingSource.account?.id || importAccountId || (formAccounts.length === 0 && !signedOwner ? 'local' : '');
        if (!accountId) { errors.push({ line: i + 2, message: tr('Choose a default account or match the account name for “{merchant}”.', { merchant: row.merchant }) }); continue; }
        const matchingDestination = findUniqueCsvAccount(formAccounts, row.to_account_name);
        if (row.transaction_type === 'transfer' && matchingDestination.ambiguous) {
          errors.push({ line: i + 2, message: tr('Multiple wallet accounts match “{name}”. Rename them before importing.', { name: row.to_account_name }) }); continue;
        }
        const destinationId = row.transaction_type === 'transfer' ? (matchingDestination.account?.id || '') : undefined;
        if (row.transaction_type === 'transfer' && (!destinationId || destinationId === accountId)) {
          errors.push({ line: i + 2, message: tr('Transfer “{merchant}” needs a different destination account that matches the CSV.', { merchant: row.merchant }) }); continue;
        }
        const fingerprint = transactionFingerprint({ ...row, account_id: accountId });
        if (fingerprints.has(fingerprint)) { errors.push({ line: i + 2, message: tr('Possible duplicate skipped: “{merchant}”.', { merchant: row.merchant }) }); continue; }
        const record = {
          id: newRecordId(),
          merchant: row.merchant, amount: row.amount, transaction_type: row.transaction_type, category: row.category,
          account_id: accountId, transfer_to_account_id: destinationId, currency: row.currency,
          occurred_at: row.occurred_at, note: row.note, source: 'CSV Import', external_reference: fingerprint,
          ...(row.payment_reference ? { payment_reference: row.payment_reference } : {}),
        };
        // A row the sync could never upload stays out, so it cannot hold back every later upload.
        const problem = viaCloud ? offlineUploadProblem('transactions', record, signedOwner) : '';
        if (problem) { errors.push({ line: i + 2, message: `${row.merchant}: ${problem}` }); continue; }
        created.push(record);
        fingerprints.add(fingerprint);
      }
      if (created.length) {
        // Prevent another browser tab or interrupted persistence effect from
        // being overwritten by an import based on an outdated local snapshot.
        const currentStored=signedOwner?loadOfflineWorkspace(signedOwner)?.working.transactions:loadLocalTransactions();
        if (JSON.stringify(currentStored) !== JSON.stringify(persistedBefore)
          || (!viaCloud && JSON.stringify(persistedBefore) !== JSON.stringify(rawTxs))) {
          throw new Error(tr('Local financial records changed during import. Reopen the file and review the latest records before saving.'));
        }
        // Commit before the React render changes; a failed localStorage write
        // never announces success or alters the visible financial ledger.
        const next=[...created,...(viaCloud?currentStored:rawTxs)];
        if(signedOwner)await persistHybridLocalImport(signedOwner,[],created,viaCloud?'online':'offline');
        if(!current())return;
        // The durable journal has already replayed these rows into the device
        // copy. Writing the pre-journal rows again would change the copy under
        // a sync that started meanwhile and push its retry past the backoff.
        const recovered=signedOwner?loadOfflineWorkspace(signedOwner)?.working.transactions:null;
        const journaled=!!recovered&&created.every(row=>recovered.some(item=>item.id===row.id));
        const saved=signedOwner
          ? journaled||updateOfflineWorking(signedOwner,{...loadOfflineWorkspace(signedOwner).working,transactions:next})
          : saveLocalTransactions(next,false);
        if (!saved) {
          throw new Error(tr('This device could not save the imported records. Free storage and retry; your preview is still available.'));
        }
        if (viaCloud) showDeviceCopyAndSync(signedOwner);
        else setRawTxs(cur => addLedgerRows(cur,created));
      }
      setCsvRows([]); setCsvErrors(errors);
      const summary = viaCloud
        ? tr('Saved {saved} transaction(s) on this device. {skipped} row(s) skipped or needing review. They upload to your MOVO account automatically.', { saved: created.length, skipped: errors.length })
        : tr('Saved {saved} transaction(s) locally. {skipped} row(s) skipped or needing review. Cloud data was not changed.', { saved: created.length, skipped: errors.length });
      setCsvImportSummary(summary);
      notify(summary);
    } catch (cause) {
      if(!current())return;
      setCsvImportSummary(cause?.message || tr('Could not save locally. Review your file and retry.'));
    } finally { if(current())setBusy(false); }
  };

  const saveAccount = async (e) => {
    e.preventDefault();
    const current=captureOperation(session);
    const owner=session?.user?.id||null;
    const assertCurrent=()=>{if(!current())throw Error('session_changed');};
    if(!current())return false;
    setError('');
    // Accounts are named after their bank or institution (or their type when there is none); no separate name field.
    const name = (accountForm.institution_name || '').trim() || accountForm.name.trim() || tr((accountTypes.find(type => type.value === accountForm.account_type) || {}).label || 'Account');
    const isCredit = accountForm.account_type === 'card' && accountForm.cardKind === 'credit';
    // A credit card starts at minus what is already owed; its limit is stored with the card, never a bank balance.
    const owedNow = isCredit && String(accountForm.owedNow || '').trim() ? evaluate(String(accountForm.owedNow)) : 0;
    const creditLimit = isCredit ? evaluate(String(accountForm.creditLimit || '')) : 0;
    const openingBalance = accountForm.account_type === 'card' && !isCredit ? 0 : isCredit ? -owedNow : evaluate(String(accountForm.opening_balance || '').replace(/-/g, '−'));
    const currency = /^[A-Z]{3}$/.test(accountForm.currency || '') ? accountForm.currency : base;
    const saveStyle = (id) => { const { color, icon, mask, chip, contactless, cardKind, cardNetwork } = accountForm; setPref('accountStyles', { ...(prefs.accountStyles || {}), [id]: { color, icon, mask, ...(accountForm.account_type === 'card' ? { chip, contactless, cardKind, cardNetwork: cardNetwork && cardNetwork !== 'other' ? cardNetwork : '' } : {}), ...(isCredit ? { creditLimit: Math.round(creditLimit * 100) / 100, issuerBankId: accountForm.linkedBankId || '' } : {}) } }); };
    const saveQrCode = async (id) => {
      assertCurrent();
      const next = { ...(prefs.accountQrCodes || {}) };
      const previous = next[id] || '';
      let value = supportsAccountQr(accountForm.account_type) ? (accountForm.qrCode || '') : '';
      if (value && isAccountQrDataUrl(value)) {
        const qrDataUrl = value;
        const cacheKey = owner ? `${owner}:${id}` : `local:${id}`;
        let localCached = false;
        try { await saveLocalAccountQr(cacheKey, qrDataUrl); localCached = true; } catch { /* cloud upload may still succeed; local fallback is best-effort */ }
        assertCurrent();
        if (localCached) setAccountQrDisplay(cur => ({ ...cur, [id]: value }));
        if (cloudMode && session?.user?.id) {
          try {
            const path = await uploadAccountQr(session.user.id, id, qrDataUrl);
            assertCurrent();
            value = path;
            try { const signedUrl = await getAccountQrSignedUrl(owner, path); assertCurrent(); setAccountQrDisplay(cur => ({ ...cur, [id]: signedUrl })); } catch { assertCurrent(); setAccountQrDisplay(cur => ({ ...cur, [id]: qrDataUrl })); /* IndexedDB cache remains available offline */ }
          } catch {
            assertCurrent();
            value = previous || (localCached ? `localqr:${cacheKey}` : '');
            if (localCached) {
              setPref('accountQrPending', { ...(prefs.accountQrPending || {}), [id]: true });
              notify(tr('Account QR saved on this device. Cloud sync will retry when available.'));
            } else notify(tr('QR upload failed and offline storage is unavailable. Please retry while connected.'));
          }
          if (value && !isAccountQrDataUrl(value) && !value.startsWith('localqr:')) {
            const pending = { ...(prefs.accountQrPending || {}) }; delete pending[id]; setPref('accountQrPending', pending);
          }
        } else value = localCached ? `localqr:${cacheKey}` : accountForm.qrCode;
      }
      assertCurrent();
      if (value) next[id] = value; else delete next[id];
      setPref('accountQrCodes', next);
      if (!value) {
        const pending = { ...(prefs.accountQrPending || {}) }; delete pending[id]; setPref('accountQrPending', pending);
        removeLocalAccountQr(owner ? `${owner}:${id}` : `local:${id}`).catch(() => {});
      }
      if (previous.startsWith('localqr:') && previous !== value) {
        const activeCacheKey = owner ? `${owner}:${id}` : `local:${id}`;
        if (previous.slice(8) !== activeCacheKey) removeLocalAccountQr(previous.slice(8)).catch(() => {});
      }
      if (isAccountQrDataUrl(value)) setAccountQrDisplay(cur => ({ ...cur, [id]: value }));
      else if (!value) setAccountQrDisplay(cur => { const copy = { ...cur }; delete copy[id]; return copy; });
    };
    if (!name) { setError(tr('Enter an account name.')); return; }
    if (accountForm.mask && !/^\d{4}$/.test(accountForm.mask)) { setError(tr('Enter exactly 4 digits for the last 4 numbers, or leave it empty.')); return; }
    if (isCredit && (!Number.isFinite(creditLimit) || creditLimit <= 0 || creditLimit >= 1e15)) { setError(tr('Enter the card’s credit limit.')); return; }
    if (isCredit && (!Number.isFinite(owedNow) || owedNow < 0)) { setError(tr('Enter what you owe on this card, or leave it empty.')); return; }
    if (!Number.isFinite(openingBalance) || Math.abs(openingBalance) >= 1e17) { setError(tr('Enter a valid opening balance.')); return; }
    if (!accountTypes.some(type => type.value === accountForm.account_type)) { setError(tr('Choose a valid account type.')); return; }
    const editingId = sheet?.name === 'account' ? sheet.id : null;
    const activeBankAccounts = baseAccounts.filter(a => a.account_type === 'bank' && !a.is_archived && a.id !== editingId);
    const linkedBankId = accountForm.account_type === 'card' && accountForm.cardKind !== 'credit' ? accountForm.linkedBankId : '';
    if (accountForm.account_type === 'card' && accountForm.cardKind !== 'credit' && (!linkedBankId || !activeBankAccounts.some(a => a.id === linkedBankId))) { setError(tr('A debit card must be linked to an existing bank account. Add a bank account first, then select it here.')); return; }
    setBusy(true);
    try {
      // Offline-first: when the cloud cannot be reached the account is saved on this account's device copy instead.
      let online = cloudMode && !!session?.user;
      const newId = editingId ? null : newRecordId();
      if (online) {
        const written = await cloudWrite(() => editingId
          ? updateAccount(editingId, { name, account_type: accountForm.account_type, institution_name: accountForm.institution_name, opening_balance: openingBalance })
          : createAccount({ id: newId, name, account_type: accountForm.account_type, institution_name: accountForm.institution_name, currency, opening_balance: openingBalance }, session.user.id));
        assertCurrent();
        if (written.offline) online = false;
        else if (editingId) {
          const a = written.value;
          setCloudAccounts(cur => cur.map(item => item.id === editingId ? a : item)); saveStyle(editingId); if (isAccountQrDataUrl(accountForm.qrCode)) await saveQrCode(editingId); else saveQrCode(editingId); assertCurrent();
          const nextLinks = { ...(prefs.cardBankLinks || {}) }; if (linkedBankId) nextLinks[editingId] = linkedBankId; else delete nextLinks[editingId]; setPref('cardBankLinks', nextLinks);
          notify(tr('Account updated in your MOVO account.'));
        } else {
          const a = written.value;
          setCloudAccounts(cur => [...cur, a]); saveStyle(a.id); if (isAccountQrDataUrl(accountForm.qrCode)) await saveQrCode(a.id); else saveQrCode(a.id); assertCurrent();
          if (linkedBankId) setPref('cardBankLinks', { ...(prefs.cardBankLinks || {}), [a.id]: linkedBankId });
          notify(tr('Account added to your signed-in MOVO account.'));
        }
      }
      if (!online) {
        const deviceAccounts = cloudMode && session?.user?.id ? loadOfflineWorkspace(session.user.id)?.working.financial_accounts : localAccounts;
        const existing = (deviceAccounts || []).find(a => a.id === editingId);
        if (editingId && !existing) throw new Error(tr('This record is not on this device yet. Try again when you are back online.'));
        const a = {
          ...(existing || {}),
          id: editingId || newId,
          name: name.slice(0, 100),
          account_type: accountForm.account_type || sheet?.type || 'other',
          institution_name: accountForm.institution_name.trim().slice(0, 100),
          currency, opening_balance: Math.round(openingBalance * 100) / 100,
          balance: Math.round(openingBalance * 100) / 100, is_archived: existing?.is_archived || false, mask: accountForm.mask || existing?.mask || '', brand: existing?.brand || 'blue', source: 'Manual',
        };
        if(owner){
          a.user_id=owner;
          await persistHybridLocalRows(owner,'financial_accounts',[a]);
        }
        assertCurrent();
        saveStyle(a.id); if (isAccountQrDataUrl(accountForm.qrCode)) await saveQrCode(a.id); else saveQrCode(a.id); assertCurrent();
        setLocalAccounts(cur => editingId ? cur.map(item => item.id === editingId ? a : item) : addLedgerRows(cur,[a],true));
        const nextLinks = { ...(prefs.cardBankLinks || {}) }; if (linkedBankId) nextLinks[a.id] = linkedBankId; else delete nextLinks[a.id]; setPref('cardBankLinks', nextLinks);
        notify(cloudMode ? tr('No connection. Saved on this device; it uploads automatically when you are back online.') : editingId ? tr('Account updated on this device.') : tr('Account saved on this device only.'));
      }
      setAccountForm(BLANK_ACCOUNT);
      closeEditSheet();
    } catch (cause) { if(!current())return false; setError(cause?.message === tr('This record is not on this device yet. Try again when you are back online.') ? cause.message : editingId ? tr('Could not update account. Please review the details and try again.') : tr('Could not add account. Please review the details and try again.')); }
    finally { if(current())setBusy(false); }
  };
  const archiveAccount = (account) => {
    const current=captureOperation(session);
    if(!current())return Promise.resolve(false);
    return confirm({
    title: tr('Archive this account?'), name: account.name, icon: 'archive', confirmLabel: tr('Archive'),
    message: tr('It leaves your wallet and totals. Its transaction history will remain available.'),
    failure: tr('Could not archive this account. Please try again.'),
    action: async () => {
      if(!current())throw Error('session_changed');
      const written = cloudMode ? await cloudWrite(() => updateAccount(account.id, { is_archived: true })) : { offline: true };
      if(!current())return false;
      if (!written.offline) setCloudAccounts(cur => cur.map(item => item.id === account.id ? (written.value || { ...item, is_archived: true }) : item));
      else {
        if(session?.user?.id) await persistHybridLocalRows(session.user.id,'financial_accounts',[{...account,user_id:session.user.id,is_archived:true}]);
        if(!current())return false;
        setLocalAccounts(cur => cur.map(item => item.id === account.id ? { ...item, is_archived: true } : item));
      }
      setSheet(null); notify(tr('Account archived. Its transaction history was kept.'));
    },
    });
  };
  /* Removing moves the item to the Archive for 90 days (Menu → Archive), where it can be restored. */
  const archiveItem = useCallback((kind, item) => setPrefs(p => ({ ...p, archive: addToArchive(p.archive, archiveEntry(kind, item)) })), [setPrefs]);
  /* Deleting or reversing always asks first; the change runs only after the person confirms, and a failure is shown in
     the dialog with nothing removed on screen. Returns true when it was done. */
  const removeTransaction = async (t) => {
    const current=captureOperation(session);
    if(!current())return false;
    const raw = rawTxs.find(x => x.id === t.id) || t;
    if (String(t.id).startsWith('allocation-')) {
      if (t.event_type !== 'allocated') {
        notify(tr('Allocation release history is kept for audit purposes.'));
        return false;
      }
      return confirm({
        title: tr('Reverse this allocation?'), name: t.merchant, icon: 'refresh', confirmLabel: tr('Reverse'), danger: true,
        message: tr('The money is released back to its account and your balances update. The allocation history is kept.'),
        failure: tr('Could not reverse this allocation. Nothing was changed. Please try again.'),
        action: async () => {
          if(!current())throw Error('session_changed');
          await reverseAllocationEvent(String(t.id).slice('allocation-'.length));
          if(!current())throw Error('session_changed');
          await refreshCloud(session?.user);
          if(!current())throw Error('session_changed');
          setSheet(null);
          notify(tr('Allocation reversed and released from its account.'));
        },
      });
    }
    const impact = [
      t.type === 'transfer' ? tr('Both accounts in this transfer are updated.') : tr('Your balances and reports update straight away.'),
      /^movo-subscription:/.test(String(raw.external_reference || '')) ? tr('The linked subscription payment is reversed too.') : '',
      tr('It stays in the Archive for 90 days, where you can restore it.'),
    ].filter(Boolean).join(' ');
    return confirm({
      ...deleteRecord(t.merchant || raw.merchant, { impact }),
      failure: tr('Could not delete this transaction or reverse its linked payment.'),
      action: async () => {
          if(!current())throw Error('session_changed');
        const written = cloudMode ? await cloudWrite(() => deleteTransaction(t.id)) : { offline: true };
        if(!current())throw Error('session_changed');
        if (!written.offline) {
          const saved = session?.user?.id ? await loadPreferences(session.user.id).catch(() => null) : null;
          if(!current())throw Error('session_changed');
          if (saved?.prefs) setPrefs(cur => ({ ...cur, ...saved.prefs, archive: cur.archive }));
          if(!current())throw Error('session_changed');
          await refreshCloud(session?.user);
          if(!current())throw Error('session_changed');
        } else {
          // A signed-in owner's deletion is remembered (tombstone) and applied to the cloud on reconnect, with the same
          // server procedure, only if the cloud row is still unchanged.
          if(session?.user?.id) await persistHybridLocalRows(session.user.id,'transactions',[raw],'delete');
          if(!current())throw Error('session_changed');
          if (session?.user?.id && !recordOfflineDeletions(session.user.id, [{ group: 'transactions', id: t.id, row: raw }])) throw new Error('device_copy_unavailable');
          const restoredSubscriptions = revertSubscriptionPayment(prefsRef.current.subscriptions || [], raw);
          if (restoredSubscriptions !== (prefsRef.current.subscriptions || [])) setPref('subscriptions', restoredSubscriptions);
        }
        archiveItem('transaction', raw);
        setRawTxs(cur => cur.filter(x => x.id !== t.id)); setSheet(null);
        notify(tr('Moved to Archive. You can restore it for 90 days.'));
      },
    });
  };
  const saveSpendingLimit = async ({ id, scope, period, account_id, merchant, category, monthly_limit, alert_percent }) => {
    const row = { id: id || window.crypto?.randomUUID?.() || `limit-${Date.now()}`, scope, period: limitPeriod(period), account_id: account_id || '', merchant: merchant || '', category: category || '', monthly_limit, alert_percent: Number(alert_percent) || 80, currency: base };
    setPref('spendingLimits', [...(prefs.spendingLimits || []).filter(item => item.id !== row.id), row]);
    notify(tr('Budget saved.'));
  };
  const deleteSpendingLimit = (id) => {
    const row = (prefs.spendingLimits || []).find(item => item.id === id);
    if (!row) return Promise.resolve(false);
    return confirm({
      ...deleteRecord(row.merchant || (row.scope === 'category' && row.category ? tr(limitName(row)) : '') || accountsView.find(a => a.id === row.account_id)?.name || tr('Spending limit'), { impact: tr('Only the limit is removed. Your transactions and balances stay the same.'), permanent: true }),
      action: () => { setPref('spendingLimits', (prefsRef.current.spendingLimits || []).filter(item => item.id !== id)); notify(tr('Budget removed.')); },
    });
  };
  const saveBudget = async ({ id, category: picked, monthly_limit }) => {
    const current=captureOperation(session);
    if(!current())return false;
    // Keep the selected scope intact, including a specific subcategory or a personal label.
    const category = categoryId(picked) || picked;
    // Budgets of a cloud account are changed in the cloud; offline they stay readable until the connection returns.
    if (!cloudMode && cloudBudgetCopyAccess) { notify(tr('You can change budgets again when you’re back online.')); return; }
    if (cloudMode && session?.user) {
      const row = id ? await updateBudget(id, { category, monthly_limit, currency: base }) : await createBudget({ category, monthly_limit, currency: base }, session.user.id);
      if(!current())return false;
      setCloudBudgets(cur => [...cur.filter(b => b.id !== row.id), row]);
    } else {
      const row = { id: id || window.crypto?.randomUUID?.() || `budget-${Date.now()}`, category, monthly_limit, currency: base };
      setPref('budgets', [...(prefs.budgets || []).filter(b => b.id !== row.id), row]);
    }
    notify(tr('Budget saved.'));
  };
  const deleteBudget = (id) => {
    const current=captureOperation(session);
    if(!current())return Promise.resolve(false);
    if (!cloudMode && cloudBudgetCopyAccess) { notify(tr('You can change budgets again when you’re back online.')); return Promise.resolve(false); }
    const row = (cloudMode ? cloudBudgets : (prefs.budgets || [])).find(b => b.id === id);
    return confirm({
      ...deleteRecord(row ? categoryFullLabel(row.category) : '', { impact: [tr('Your transactions are not changed.'), tr('It stays in the Archive for 90 days, where you can restore it.')].join(' ') }),
      failure: tr('Could not remove it. Please try again.'),
      action: async () => {
        if(!current())throw Error('session_changed');
        if (cloudMode) { await removeBudget(id); if(!current())return false; setCloudBudgets(cur => cur.filter(b => b.id !== id)); } else setPref('budgets', (prefsRef.current.budgets || []).filter(b => b.id !== id));
        if (row) archiveItem('budget', row);
        notify(tr('Moved to Archive. You can restore it for 90 days.'));
      },
    });
  };
  const savePlan = (plan) => { const target = Number(plan.target ?? plan.target_amount ?? plan.amount); const saved = Number(plan.saved ?? plan.saved_amount ?? 0); const row = { ...plan, target: Number.isFinite(target) && target > 0 ? target : 0, saved: Number.isFinite(saved) && saved > 0 ? saved : 0, annual_rate: Math.max(0, Math.min(100, Number(plan.annual_rate) || 0)), compounding: ['monthly', 'quarterly', 'annually'].includes(plan.compounding) ? plan.compounding : 'monthly', due: plan.due || plan.due_date || plan.target_date || plan.date || '', currency: base, id: plan.id || window.crypto?.randomUUID?.() || `plan-${Date.now()}` }; setPref('plans', [...plans.filter(p => p.id !== row.id), row]); notify(tr('Plan saved.')); };
  const deletePlan = (id) => {
    const row = (prefs.plans || []).find(p => p.id === id);
    return confirm({
      ...deleteRecord(row?.name || row?.title || '', { impact: [tr('Money you set aside in your accounts is not moved.'), tr('It stays in the Archive for 90 days, where you can restore it.')].join(' ') }),
      action: () => { setPref('plans', (prefsRef.current.plans || []).filter(p => p.id !== id)); if (row) archiveItem('plan', row); notify(tr('Moved to Archive. You can restore it for 90 days.')); },
    });
  };
  const saveSubscription = (sub) => {
    const row = { ...sub, id: sub.id || window.crypto?.randomUUID?.() || `sub-${Date.now()}` };
    setPref('subscriptions', [...subscriptions.filter(x => x.id !== row.id), row]);
    notify(sub.id ? tr('Subscription updated.') : tr('{name} added to your subscriptions.', { name: row.name }));
  };
  const deleteSubscription = (id) => {
    const row = subscriptions.find(x => x.id === id);
    return confirm({
      ...deleteRecord(row?.name || '', { impact: [tr('Payments you already logged are kept.'), tr('It stays in the Archive for 90 days, where you can restore it.')].join(' ') }),
      action: () => { setPref('subscriptions', (prefsRef.current.subscriptions || []).filter(x => x.id !== id)); if (row) archiveItem('subscription', row); notify(tr('Moved to Archive. You can restore it for 90 days.')); },
    });
  };
  /* Opens the add-transaction sheet pre-filled with this renewal, converted to the home currency. */
  const logCreditCardPayment = (card, amount) => {
    const value=Number(amount);
    if(!Number.isFinite(value)||value<=0) throw new Error(tr('Enter an amount greater than zero.'));
    const date=today();
    const current=prefs.creditCardPayments||{};
    const payments=current[card.id]||[];
    setPref('creditCardPayments',{...current,[card.id]:[...payments,{id:window.crypto?.randomUUID?.()||String(Date.now()),amount:Math.round(value*100)/100,date,month:date.slice(0,7)}]});
    notify(tr('Card payment recorded.'));
  };
  const logSubscription = (sub) => {
    const amount = Math.round(toBase(Number(sub.amount) || 0, sub.currency) * 100) / 100;
    const paymentAccountId = subscriptionPaymentAccountId(sub, accountsView);
    setError('');
    setForm(f => ({ ...f, transaction_type: 'expense', merchant: sub.name, amount: String(amount), account_id: paymentAccountId, category: 'Subscriptions', occurred_at: today(), time: '', subscriptionPaymentId: sub.id, payment_reference:'', receipt_note:'', receipt_path:'', receipt_path_to_delete:'', receipt_file:null, note: sub.currency && sub.currency !== base ? `${tr('Subscription')} · ${money(Number(sub.amount), sub.currency)}` : tr('Subscription') }));
    setSheet({ name: 'transaction', type: 'expense' });
  };
  const exportCsv = () => {
    // Every column MOVO's CSV import reads back (exact time, both accounts of a transfer, note, reference), plus a
    // stable category id; accounting activity is not a transaction and is left out.
    const rows = [['Date', 'Description', 'Category', 'Category ID', 'Type', 'Amount', 'Currency', 'Account', 'To Account', 'Note', 'Payment Reference'],
      ...txs.filter(t => ['income', 'expense', 'transfer'].includes(t.type)).map(t => [rawLedgerTimestamp(t), t.merchant, categoryFullLabel(t.categoryId || t.category), t.categoryId || '', t.type, t.origAmount, t.origCurrency || 'PHP', t.accountName, t.type === 'transfer' ? t.transferToAccountName : '', t.note || '', t.payment_reference || ''])];
    const csv = buildCsv(rows);
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a'); a.href = url; a.download = 'movo-transactions.csv'; a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSheet(null); notify(tr('CSV export prepared.'));
  };
  const [clearText, setClearText] = useState('');
  const openDeleteAccount = () => setSheet({ name: 'deleteAccount', ownerId: preferenceOwner, ownerEpoch: preferenceEpoch });
  const clearAll = async () => {
    if (clearText.trim().toUpperCase() !== 'DELETE') return;
    const ownerId = preferenceOwner;
    const epoch = preferenceEpoch;
    if (preferenceOwnerRef.current !== ownerId || preferenceEpochRef.current !== epoch) return;
    setBusy(true); setError('');
    try {
      const files = collectDeviceFiles(ownerId, { accounts: [...localAccounts, ...cloudAccounts], transactions: rawTxs, prefs: prefsRef.current, workspace: ownerId ? loadOfflineWorkspace(ownerId) : null });
      await clearSurfaces();
      if(preferenceOwnerRef.current!==ownerId||preferenceEpochRef.current!==epoch)throw new Error('account_changed');
      if (cloudMode && session?.user) await deleteAllCloudData(ownerId);
      if (preferenceOwnerRef.current !== ownerId || preferenceEpochRef.current !== epoch) throw new Error('account_changed');
      await Promise.all([
        clearOwnedAccountQr(ownerId, files.accountIds), removeLocalAttachments(files.receiptKeys),
        ...(ownerId && typeof indexedDB !== 'undefined' ? [clearHybridOwner(ownerId), clearPendingLoanOwner(ownerId)] : []),
      ]);
      if (preferenceOwnerRef.current !== ownerId || preferenceEpochRef.current !== epoch) throw new Error('account_changed');
      if (cloudMode && session?.user) { setCloudAccounts([]); setCloudBudgets([]); setCloudBills([]); setCloudBillOccurrences([]); }
      invalidateChatHistoryWrites();
      setAIConsent(session?.user?.id, false);
      const wipe = (store) => { Object.keys(store).filter(k => k.startsWith('movo.') && !preserveDeviceCopy(k, ownerId)).forEach(k => store.removeItem(k)); };
      ++preferenceEpochRef.current; clearTimeout(prefsSync.current.timer); clearTimeout(prefsSync.current.retry); prefsSync.current.ready = false;
      wipe(localStorage); wipe(sessionStorage); if (ownerId === null && !clearLocalFinanceData()) throw new Error('local_cleanup_failed');
      if (!clearCustomStickers()) throw new Error('sticker_cleanup_failed');
      preferenceRecoveryRef.current.delete(ownerId); preferenceBlockedRef.current.delete(ownerId); prefsRef.current = { ...DEFAULTS };
      setSceneryPhotoState(''); pendingLocalDataRef.current = null; setLocalPersistenceWarning(false);
      setPrefsState({ ...DEFAULTS }); setRawTxs([]); setLocalAccounts([]); setPendingLog(null); setSheet(null); setClearText('');
      notify(tr('Records cleared.'));
    } catch { setError(tr('Some records could not be cleared. Review your data and try again.')); }
    finally { setBusy(false); }
  };
  /* Delete the MOVO account itself (App Store 5.1.1(v)): server deletes the account and its cloud data, then this
     device is cleared and signed out. */
  const deleteAccount = async () => {
    if (busy || sheet?.accountDeleted || clearText.trim().toUpperCase() !== 'DELETE') return;
    const ownerId = sheet?.ownerId;
    const epoch = sheet?.ownerEpoch;
    const stillOwnsDeviceSession = () => preferenceOwnerRef.current === ownerId && preferenceEpochRef.current === epoch;
    if (!ownerId || session?.user?.id !== ownerId || !stillOwnsDeviceSession()) {
      setError(tr('The signed-in account changed. Close this window and open Delete Account again.'));
      return;
    }
    setBusy(true); setError('');
    let accountDeleted = false;
    try {
      const files = collectDeviceFiles(ownerId, { accounts: [...localAccounts, ...cloudAccounts], transactions: rawTxs, prefs: prefsRef.current, workspace: loadOfflineWorkspace(ownerId) });
      await clearSurfaces();
      if(!stillOwnsDeviceSession())return;
      await deleteMyAccount(ownerId);
      accountDeleted = true;
      if (!stillOwnsDeviceSession()) return;
      invalidateChatHistoryWrites();
      setAIConsent(ownerId, false);
      const cleanup = [
        Promise.resolve().then(() => { if (!clearOfflineWorkspace(ownerId)) throw new Error('workspace_cleanup_failed'); }),
        clearOwnedAccountQr(ownerId, files.accountIds), removeLocalAttachments(files.receiptKeys),
      ];
      if (typeof indexedDB !== 'undefined') cleanup.push(clearHybridOwner(ownerId), clearPendingLoanOwner(ownerId));
      const results = await Promise.allSettled(cleanup);
      if (!stillOwnsDeviceSession()) return;
      if (results.every(result => result.status === 'fulfilled')) {
        preferenceErasureRef.current = true;
        preferenceRecoveryRef.current.delete(ownerId);
        prefsRef.current = { ...DEFAULTS };
        const wipe = store => Object.keys(store).filter(key => key.startsWith('movo.') && !preserveDeviceCopy(key, ownerId)).forEach(key => store.removeItem(key));
        wipe(localStorage); wipe(sessionStorage);
        if (!clearCustomStickers()) results.push({ status: 'rejected' });
        if (isNativeApp()) {
          try {
            const { keys } = await Preferences.keys();
            if (!stillOwnsDeviceSession()) return;
            const nativeCleanup = await Promise.allSettled([
              ...keys.filter(key => key.startsWith('movo.') && !preserveDeviceCopy(key, ownerId)).map(key => Preferences.remove({ key })),
              saveNativeAutomationKey('', ownerId),
            ]);
            results.push(...nativeCleanup);
          } catch { results.push({ status: 'rejected' }); }
        }
      }
      if (!stillOwnsDeviceSession()) return;
      let signedOut = false;
      try {
        const activeOwner = (await getCurrentSession())?.user?.id;
        if (!stillOwnsDeviceSession()) return;
        if (!activeOwner) signedOut = true;
        else if (activeOwner === ownerId) { await signOut(); signedOut = true; }
      } catch { /* Keep a verified-server-deletion, partial-device-cleanup notice. */ }
      if (signedOut && results.every(result => result.status === 'fulfilled')) {
        if (preferenceOwnerRef.current && preferenceOwnerRef.current !== ownerId) return;
        setSheet(null); setClearText(''); window.location.reload(); return;
      }
      if (stillOwnsDeviceSession()) {
        setSheet(current => current?.name === 'deleteAccount' ? { ...current, ownerId, accountDeleted: true } : current);
        setClearText('');
        setError(tr('Some data may remain on this device. Contact support for help clearing the remaining copy.'));
      }
    } catch {
      if (!stillOwnsDeviceSession()) return;
      if (accountDeleted) {
        setSheet(current => current?.name === 'deleteAccount' ? { ...current, ownerId, accountDeleted: true } : current);
        setClearText('');
        setError(tr('Some data may remain on this device. Contact support for help clearing the remaining copy.'));
      } else setError(tr('Could not confirm account deletion. Try again or contact support.'));
    }
    finally { setBusy(false); }
  };
  /* ---------- automation links (Apple Pay / Google Pay / notifications) ---------- */
  // Saves with the real channel (applepay, googlepay, bank, notification). Until migration 20261102010000 is applied the
  // database only accepts 'notification', so a rejected source is retried once as 'notification' instead of losing the record.
  const createAutomated = useCallback(async (payload) => {
    const current=captureOperation(session);
    if(!current())throw Error('session_changed');
    try { return await createTransaction(payload, session.user.id); }
    catch (cause) {
      if(!current())throw Error('session_changed');
      if (payload.source !== 'notification' && /transactions_source_check/.test(String(cause?.message || ''))) return createTransaction({ ...payload, source: 'notification' }, session.user.id);
      throw cause;
    }
  }, [session,captureOperation]);
  const recordCreditSpend = useCallback(async (entry) => {
    const current=captureOperation(session);
    if(!current())throw Error('session_changed');
    const account = (accountsView || []).find(a => String(a.id) === String(entry.account_id));
    if (!account || account.account_type !== 'card' || account.cardKind !== 'credit') throw new Error(tr('Choose a valid credit card.'));
    const amount = Number(entry.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount >= 1e17) throw new Error(tr('Enter a valid purchase amount.'));
    // Today's purchase records the device's current time; a chosen earlier day keeps that day (lib/loggedAt.js).
    const occurred_at = loggedAt(entry.date);
    const note = `Credit purchase · APR ${Number(entry.annual_rate) || 0}% · ${Number(entry.months) || 1} month payoff estimate · estimated total ${Number(entry.after_interest_amount) || amount} ${account.currency || base}`;
    const payload = { merchant: String(entry.merchant || '').trim().slice(0, 160), amount: Math.round(amount * 100) / 100, currency: account.currency || base, transaction_type: 'expense', category: 'Shopping', account_id: account.id, occurred_at, note };
    if (!payload.merchant) throw new Error(tr('Enter the merchant name.'));
    const id = newRecordId();
    const written = cloudMode ? await createLocalFirst({ ...payload, id }) : { offline: true };
    if(!current())throw Error('session_changed');
    const row = written.offline ? { ...payload, id, source: 'Manual', created_at: new Date().toISOString() } : written.row;
    if(written.offline) if(session?.user?.id) await persistHybridLocalRows(session.user.id,'transactions',[row]);
    if(!current())throw Error('session_changed');
    setRawTxs(cur => addLedgerRows(cur,[row]));
    return row;
  }, [accountsView, base, cloudMode, createLocalFirst, session, captureOperation]);
  /*
   * A credit-card payment paid from one of the person's accounts is a transfer (account → card): the card owes less
   * and the account holds less, so the total balance stays right. Without a source account it is only noted on the
   * card (the total leaves it out; lib/totalBalance.js).
   */
  const recordCardPayment = useCallback(async ({ cardId, amount, date, fromAccountId }) => {
    const current=captureOperation(session);
    if(!current())throw Error('session_changed');
    const value = Math.round(Number(amount) * 100) / 100;
    if (!Number.isFinite(value) || value <= 0 || value >= 1e15) throw new Error(tr('Enter an amount greater than zero.'));
    const day = /^\d{4}-\d{2}-\d{2}$/.test(date || '') ? date : today();
    const payment = { id: newRecordId(), amount: value, date: day, month: day.slice(0, 7) };
    if (fromAccountId) {
      const card = accountsView.find(a => a.id === cardId);
      const from = accountsView.find(a => a.id === fromAccountId && !a.is_archived && a.id !== cardId);
      if (!card || !from) throw new Error(tr('Choose the account you paid from.'));
      if ((from.currency || 'PHP') !== (card.currency || 'PHP')) throw new Error(tr('Transfers move money between accounts in the same currency. For another currency, record an expense from one account and an income in the other.'));
      const id = newRecordId();
      const payload = { merchant: `${tr('Card payment')} · ${card.institution_name || card.name}`.slice(0, 160), amount: value, currency: from.currency || base, transaction_type: 'transfer', category: 'Transfer', account_id: from.id, transfer_to_account_id: card.id, occurred_at: loggedAt(day), note: '' };
      const written = cloudMode ? await createLocalFirst({ ...payload, id }) : { offline: true };
      if(!current())throw Error('session_changed');
      const row = written.offline ? { ...payload, id, source: 'Manual' } : written.row;
      if(written.offline) if(session?.user?.id) await persistHybridLocalRows(session.user.id,'transactions',[row]);
      if(!current())throw Error('session_changed');
      setRawTxs(cur => addLedgerRows(cur,[row]));
      payment.transaction_id = String(row.id);
    }
    setPrefs(p => ({ ...p, creditCardPayments: { ...(p.creditCardPayments || {}), [cardId]: [...(p.creditCardPayments?.[cardId] || []), payment] } }));
    return payment;
  }, [accountsView, base, cloudMode, createLocalFirst, session, setPrefs, captureOperation]);
  const autoLogFor = useCallback(async (entry) => {
    const current=captureOperation(session);
    if(!current())return;
    const account = matchAccount(entry.card, accountsView.filter(a => !a.is_archived));
    if (!account) { notify(tr('Add an account or card in Wallet first, then log this transaction.')); return; }
    const payload = { merchant: entry.merchant, amount: entry.amount, transaction_type: 'expense', category: guessCategory(entry.merchant, { memory: categoryMemory }), account_id: account.id, occurred_at: entry.at || new Date().toISOString(), note: `${tr('Logged from {source}', { source: entry.source })}${entry.card ? ` · ${entry.card}` : ''}${entry.ref ? ` · Ref ${entry.ref}` : ''}` };
    const dup = findDuplicate({ ...payload, currency: account.currency, ref: entry.ref }, rawTxs);
    if (dup) {
      if (!entry.ref || refOf(dup) !== entry.ref) setPendingLog({ ...entry, trusted: true });
      notify(`${dupText(dup)} ${tr('The {source} notification was not added twice.', { source: tr(entry.source) })}`);
      return;
    }
    try {
      const id = newRecordId();
      const source = AUTOMATION_SOURCES.includes(entry.src) ? entry.src : 'notification';
      const written = cloudMode ? await cloudWrite(() => createAutomated({ ...payload, id, source, external_reference: entry.ref || undefined })) : { offline: true };
      if(!current())return;
      const row = written.offline ? { ...payload, id, source, external_reference: entry.ref || undefined } : written.value;
      if(written.offline) if(session?.user?.id) await persistHybridLocalRows(session.user.id,'transactions',[row]);
      if(!current())return;
      markFresh(row.id); setRawTxs(cur => addLedgerRows(cur,[row]));
      notify(tr('Logged {amount} at {merchant} from {source}.', { amount: money(entry.amount), merchant: entry.merchant, source: tr(entry.source) }));
      celebrate();
    } catch { if(current())setPendingLog(entry); }
  }, [accountsView, cloudMode, cloudWrite, notify, rawTxs, celebrate, createAutomated, categoryMemory, session, captureOperation]);
  /* ---------- logging from the NasrinAI chat (parsed on this device; see lib/chatLog.js) ---------- */
  const chatScope = useRef(null);
  useLayoutEffect(() => {
    chatScope.current = { epoch:preferenceEpoch, accounts:accountsView, rows:rawTxs,
      ready:briefingScopeReady && show && setupDone && can('fullAI') && (!cloudMode || can('cloudWrite')) };
    return () => { chatScope.current = null; };
  });
  const logFromChat = useCallback(async (entries, force = false) => {
    // Reviewing needs the chat on screen. Once a record is being written, only a changed session may stop it: a
    // saved record must still appear when the person leaves the chat or MOVO.
    const sameSession = captureOperation(session);
    const current = () => sameSession() && chatScope.current?.ready && chatScope.current.epoch === preferenceEpoch
      && preferenceEpochRef.current === preferenceEpoch && preferenceOwnerRef.current === (session?.user?.id || null)
      && !document.hidden && viewRef.current === 'NasrinAI';
    if (!current() || !entries.length) return null;
    const open = accountsView.filter(a => !a.is_archived);
    const drafts = entries.map(e => {
      const choices = open.filter(a => !e.currency || a.currency === e.currency);
      const account = matchAccount(e.accountHint || '', choices);
      if (!account) throw new Error('account_required');
      const currency = account.currency || base;
      if (!['expense', 'income'].includes(e.type) || minor(e.amount, currency) <= 0 ||
          !e.merchant?.trim() || /[\u202a-\u202e\u2066-\u2069]/.test(e.merchant)) throw new Error('invalid_draft');
      const stamp = new Date(e.date); const now = new Date();
      stamp.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
      const payload = { merchant: e.merchant, amount: e.amount, currency, transaction_type: e.type, category: e.category,
        account_id: account.id, occurred_at: stamp.toISOString(), note: tr('Logged from NasrinAI chat') };
      return { e, payload, account, stamp };
    });
    const approved = await confirm({
      title: force ? tr('Log this payment?') : tr('Review transactions'),
      name: session?.user ? maskEmail(session.user.email) : tr('On this device'),
      message: <>{drafts.map(({ e, payload, account, stamp }, index) => <span key={index} style={{display:'block',marginBlock:'0.6em'}}>
        {e.type === 'expense' ? tr('Expense') : tr('Income')} · <bdi>{money(payload.amount,payload.currency)} {payload.currency}</bdi>
        <br/><bdi>{e.merchant}</bdi> · <bdi>{account.name}</bdi> · {dayKey(stamp)}
      </span>)}</>, confirmLabel: force ? tr('Log anyway') : tr('Save'),
    });
    if (!approved || !current() || !drafts.every(({account}) => chatScope.current.accounts.some(
      a => a.id === account.id && !a.is_archived && a.name === account.name && a.currency === account.currency))) return null;
    const saved = []; const skipped = [];
    let online = cloudMode;
    for (const { e, payload, account } of drafts) {
      if (!current()) break;
      const dup = force ? null : findDuplicate(payload, [...saved, ...chatScope.current.rows]);
      if (dup) { skipped.push({ ...payload, id: `dup-${skipped.length}-${dup.id}`, duplicateOf: dup, entry: e, accountName: account?.name || '' }); continue; }
      const id = newRecordId();
      // Offline-first: once the cloud cannot be reached, the rest of the entries are saved on the device copy.
      const written = online ? await createLocalFirst({ ...payload, id }) : { offline: true };
      if(!sameSession())throw Error('session_changed');
      if (written.offline) online = false;
      const row = written.offline ? { ...payload, id, source: 'Manual' } : written.row;
      if(written.offline) if(session?.user?.id) await persistHybridLocalRows(session.user.id,'transactions',[row]);
      if(!sameSession())throw Error('session_changed');
      saved.push({ ...row, accountName: account?.name || '' });
    }
    if (!sameSession()) return null;
    if (saved.length) {
      saved.forEach(r => markFresh(r.id));
      setRawTxs(cur => addLedgerRows(cur,saved));
      notify(saved.length === 1 ? tr('{name} added to your transactions.', { name: saved[0].merchant }) : tr('{n} transactions added.', { n: saved.length }));
      celebrate();
    } else if (skipped.length) notify(dupText(skipped[0].duplicateOf));
    return [...saved, ...skipped];
  }, [accountsView, cloudMode, createLocalFirst, session, base, notify, preferenceEpoch, confirm, celebrate, captureOperation]);
  /* Chat shortcuts: one tap to log, scan or read a MOVO section; summaries are worked out on this device. */
  const chatSummary = (range) => {
    const label = range === 'today' ? tr('Today') : tr('This month');
    const list = txs.filter(t => (range === 'today' ? dayKey(t.date) === todayKey : monthKey(t.date) === monthKey(new Date())));
    if (!list.length) return range === 'today' ? tr('No records yet today.') : tr('No records yet this month.');
    const spent = list.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const earned = list.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const byCat = {}; list.filter(t => t.type === 'expense').forEach(t => { byCat[t.category] = (byCat[t.category] || 0) + t.amount; });
    const [top, topAmount] = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0] || [];
    const lines = [tr('**{period}**: you spent {spent} and earned {earned} across {n} records.', { period: label, spent: shown(show, money(spent)), earned: shown(show, money(earned)), n: list.length })];
    if (top) lines.push(tr('Most went to {category} ({amount}).', { category: tr(top), amount: shown(show, money(topAmount)) }));
    return lines.join('\n\n');
  };
  const localChart = (q) => {
    const chart = buildChatChart(q, { txs, budgets: budgetList, locale: lang.locale });
    return chart ? { chart, text: chartSummary(chart, (v) => shown(show, money(v)), tr) } : null;
  };
  const chatRecords = () => ({
    txs, budgets: budgetList, fmt: (v) => shown(show, money(v)),
    accounts: accountsView.map(a => ({ ...a, baseBalance: toBase ? toBase(a.balance, a.currency) : a.balance })),
    upcoming: (subSummary.upcoming || []).map(s => ({ ...s, amount: toBase ? toBase(Number(s.amount) || 0, s.currency) : Number(s.amount) || 0 })),
  });
  const localAnswer = (q) => answerLocally(q, chatRecords());
  const choiceAnswer = (choice) => answerChoiceInChat(choice, { ...chatRecords(), total: balanceTotals.total });
  const chatShortcuts = [
    { id: 'expense', icon: 'minus', label: 'Expense', run: () => openForm('expense') },
    { id: 'income', icon: 'plus', label: 'Income', run: () => openForm('income') },
    { id: 'transfer', icon: 'transfer', label: 'Transfer', run: () => openForm('transfer') },
    { id: 'scan', icon: 'scan', label: 'Scan receipt', run: () => setSheet({ name: can('receiptScan') ? 'scanner' : 'planOffer', feature: 'receiptScan' }) },
    { id: 'today', icon: 'calendar', label: 'Today', say: () => chatSummary('today') },
    { id: 'month', icon: 'chart', label: 'This month', say: () => chatSummary('month') },
    { id: 'spendChart', icon: 'planning', label: 'Spending chart', draw: () => localChart(CHART_PROMPTS.categories) },
    { id: 'flowChart', icon: 'chart', label: 'Income vs expenses', draw: () => localChart(CHART_PROMPTS.flow) },
    { id: 'budgets', icon: 'target', label: 'Budgets', run: () => setSheet({ name: 'budgets', tab: 'budgets' }) },
    { id: 'renewals', icon: 'clock', label: 'Renewals', run: () => go('Subscriptions') },
    { id: 'activity', icon: 'list', label: 'Transactions', run: () => go('Transactions') },
    { id: 'accounts', icon: 'wallet', label: 'Accounts', run: () => go('Wallet') },
  ];
  const undoChatLog = useCallback((id) => {
    const current=captureOperation(session);
    if(!current())return Promise.resolve(false);
    const raw = rawTxs.find(x => x.id === id);
    return confirm({
      ...deleteRecord(raw?.merchant || '', { impact: [tr('Your balances and reports update straight away.'), tr('It stays in the Archive for 90 days, where you can restore it.')].join(' ') }),
      failure: tr('That record could not be removed. Please try again.'),
      action: async () => {
        if(!current())throw Error('session_changed');
        const written = cloudMode ? await cloudWrite(() => deleteTransaction(id)) : { offline: true };
        if(!current())throw Error('session_changed');
        if (written.offline && raw) if(session?.user?.id) await persistHybridLocalRows(session.user.id,'transactions',[raw],'delete');
        if(!current())throw Error('session_changed');
        if (written.offline && session?.user?.id && !recordOfflineDeletions(session.user.id, [{ group: 'transactions', id, ...(raw ? { row: raw } : {}) }])) throw new Error('device_copy_unavailable');
        if (raw) archiveItem('transaction', raw);
        setRawTxs(cur => cur.filter(x => x.id !== id));
        notify(tr('Moved to Archive. You can restore it for 90 days.'));
      },
    });
  }, [rawTxs, confirm, cloudMode, cloudWrite, session, archiveItem, notify, captureOperation]);
  /* ---------- preferences follow the signed-in person across devices ----------
     On sign-in the account's saved preferences (card styles, layouts, theme, subscriptions, plans…) and custom
     sticker artwork are merged with what this device already has cached (nothing local is dropped), and the merged
     result is saved back; after that every change is saved back, debounced. If the cloud table
     is unavailable MOVO keeps working with this device's preferences only. */
  const qrMigrationRef = useRef(new Set());
  useEffect(() => subscribeCustomStickers(() => setStickerTick(t => t + 1)), []);
  const userId = session?.user?.id || '';
  useEffect(() => {
    const retry = () => setQrRetryTick(value => value + 1);
    const onVisibility = () => { if (document.visibilityState === 'visible') retry(); };
    window.addEventListener('online', retry);
    window.addEventListener('focus', retry);
    document.addEventListener('visibilitychange', onVisibility);
    return () => { window.removeEventListener('online', retry); window.removeEventListener('focus', retry); document.removeEventListener('visibilitychange', onVisibility); };
  }, []);
  useEffect(() => {
    const current=captureOperation(session);
    if(!current())return;
    let live = true;
    setAccountQrDisplay({});
    const entries = Object.entries(prefs.accountQrCodes || {});
    Promise.all(entries.map(async ([accountId, value]) => {
      if (isAccountQrDataUrl(value)) return [accountId, value];
      if (userId && prefs.accountQrPending?.[accountId]) {
        try { return [accountId, await getLocalAccountQr(`${userId}:${accountId}`) || '']; } catch { return [accountId, '']; }
      }
      if (typeof value === 'string' && value.startsWith('localqr:')) {
        const cacheKey = value.slice(8);
        if (cacheKey !== `local:${accountId}` && (!userId || cacheKey !== `${userId}:${accountId}`)) return [accountId, ''];
        try { return [accountId, await getLocalAccountQr(cacheKey) || '']; } catch { return [accountId, '']; }
      }
      if (!userId || typeof value !== 'string') return [accountId, ''];
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        try { return [accountId, await getLocalAccountQr(`${userId}:${accountId}`) || '']; }
        catch { return [accountId, '']; }
      }
      try { const signedUrl = await getAccountQrSignedUrl(userId, value); if(current())cacheSignedAccountQr(userId, accountId, signedUrl).catch(() => {}); return [accountId, signedUrl]; }
      catch {
        try { return [accountId, await getLocalAccountQr(`${userId}:${accountId}`) || '']; }
        catch { return [accountId, '']; }
      }
    })).then(rows => { if (live && current()) setAccountQrDisplay(Object.fromEntries(rows.filter(([, value]) => value))); });
    return () => { live = false; };
  }, [userId, prefs.accountQrCodes, prefs.accountQrPending, cloudAccounts, qrRetryTick, stickerTick, session, captureOperation]);
  useEffect(() => {
    const current=captureOperation(session);
    if (!current() || !userId || !cloudMode || !can('cloudWrite') || !prefsSync.current.ready || !prefs.accountQrCodes) return;
    const pendingMap = new Map(Object.entries(prefs.accountQrCodes).filter(([id, value]) => isAccountQrDataUrl(value)));
    Object.keys(prefs.accountQrPending || {}).forEach(id => pendingMap.set(id, { cacheKey: `${userId}:${id}` }));
    Object.entries(prefs.accountQrCodes).forEach(([id, value]) => {
      if (typeof value === 'string' && value.startsWith('localqr:')) {
        const cacheKey = value.slice(8);
        if (cacheKey === `local:${id}` || cacheKey === `${userId}:${id}`) pendingMap.set(id, { cacheKey });
      }
    });
    const pending = [...pendingMap.entries()].filter(([id]) => cloudAccounts.some(account => account.id === id) && !qrMigrationRef.current.has(`${userId}:${id}`));
    if (!pending.length) return;
    let live = true;
    pending.forEach(([id]) => qrMigrationRef.current.add(`${userId}:${id}`));
    Promise.all(pending.map(async ([id, pendingValue]) => {
      try {
        const dataUrl = isAccountQrDataUrl(pendingValue) ? pendingValue : await getLocalAccountQr(pendingValue.cacheKey);
        if(!current())throw Error('session_changed');
        if (!dataUrl) throw new Error('local_qr_missing');
        const path = await uploadAccountQr(userId, id, dataUrl);
        await saveLocalAccountQr(`${userId}:${id}`, dataUrl);
        if(!current())throw Error('session_changed');
        const previous = prefs.accountQrCodes?.[id] || '';
        return [id, dataUrl, path, previous];
      } catch { qrMigrationRef.current.delete(`${userId}:${id}`); return [id, null, null, null]; }
    })).then(rows => {
      if (!live || !current()) { pending.forEach(([id]) => qrMigrationRef.current.delete(`${userId}:${id}`)); return; }
      const migrated = rows.filter(([, , path]) => path);
      if (!migrated.length) return;
      setPrefs(cur => {
        const next = { ...(cur.accountQrCodes || {}) };
        migrated.forEach(([id, dataUrl, path, previous]) => { if (next[id] === dataUrl || next[id] === previous || !next[id]) next[id] = path; });
        const pending = { ...(cur.accountQrPending || {}) }; migrated.forEach(([id]) => { delete pending[id]; });
        return { ...cur, accountQrCodes: next, accountQrPending: pending };
      });
      migrated.forEach(([id]) => qrMigrationRef.current.delete(`${userId}:${id}`));
    });
    return () => { live = false; };
  }, [userId, prefs.accountQrCodes, prefs.accountQrPending, cloudAccounts, qrRetryTick, entitlement, cloudMode, setPrefs, session, captureOperation]);
  const mayUploadPreferences=!!userId&&preferenceOwner===userId&&cloudMode&&
    prefs.cloudSyncEnabled!==false&&can('cloudWrite')&&!preferencePersistenceWarning;
  const preferenceAccess=useRef(false);
  preferenceAccess.current=mayUploadPreferences;
  const retrySettings=useCallback(()=>{
    const sync=prefsSync.current;
    if(preferenceOwnerRef.current!==cloudAuthUserRef.current||logoutRef.current)return;
    clearTimeout(sync.retry);
    sync.retryAt=0;
    if(!sync.ready){livePulse.current=null;syncMonitor.current?.wake();}
    else setStickerTick(value=>value+1);
  },[]);
  useEffect(()=>{
    if(!userId)return undefined;
    const retry=()=>{if(prefsSync.current.failures)retrySettings();};
    window.addEventListener('online',retry);
    return ()=>window.removeEventListener('online',retry);
  },[userId,retrySettings]);
  useEffect(()=>{
    const sync=prefsSync.current;
    if(!mayUploadPreferences||!sync.ready||sync.user!==userId||preferenceBlockedRef.current.has(userId))return undefined;
    const cycle=authEpoch.current,active=captureOperation(session);
    const current=()=>active()&&prefsSync.current===sync&&sync.ready&&preferenceAccess.current&&sync.user===userId&&
      preferenceEpochRef.current===preferenceEpoch&&preferenceOwnerRef.current===userId&&cloudAuthUserRef.current===userId&&
      !preferenceBlockedRef.current.has(userId)&&authEpoch.current===cycle&&!logoutRef.current&&
      !preferenceErasureRef.current&&cloudSyncRequestedRef.current;
    const queueRetry=code=>{
      if(!current())return;
      const capacity=['sticker_quota','preference_quota','23514'].includes(code);
      const review=['preference_format','preference_revision','sticker_conflict'].includes(code);
      sync.failures=(sync.failures||0)+1;
      setPreferenceIssue(capacity?'capacity':review?'review':'retry');
      sync.retryAt=Date.now()+(review||capacity?120000:preferenceRetryDelay(sync.failures));
      clearTimeout(sync.retry);
      sync.retry=setTimeout(()=>{if(current())retrySettings();},sync.retryAt-Date.now());
    };
    const send=async()=>{
      if(!current()||Date.now()<sync.retryAt)return;
      if(sync.busy){sync.again=true;return;}
      const local=prefsRef.current,art=getCustomStickers(),removed=removedStickerIds();
      if(!isSettingsDirty(sync.confirmed,local,art,removed)){
        sync.failures=0;sync.retryAt=0;
        clearTimeout(sync.retry);setPreferenceIssue('');return;
      }
      if(navigator.onLine===false){queueRetry();return;}
      sync.busy=true;
      try{
        const snapshot=await publishSettings({owner:userId,baseline:sync.confirmed,local,art,removed,
          current,read:loadPreferences,save:savePreferencesIfUnchanged});
        if(!current()||!snapshot)return;
        // Preserve edits and explicit removals made while the request was in flight.
        const images=combineArtwork(art.map(row=>row.id),getCustomStickers(),snapshot.art,removedStickerIds());
        const before=shareSettings(local,sync.confirmed?.base);
        const latest=prefsRef.current;
        const next=sameValue(snapshot.base,before)?latest:restoreSettings(DEFAULTS,latest,before,snapshot.base);
        try{
          saveAcknowledgedPreferenceScope(userId,sanitizeNativePreferenceCache(next),snapshot.oversize?getCustomStickers():images,
            snapshot.base,snapshot.stamp,localStorage,snapshot.stickerIds);
        }catch{
          sync.ready=false;
          setPreferencePersistenceWarning(true);
          return;
        }
        // Keep compatibility with existing encrypted offline workspaces. Only
        // the atomic owner preference pair can serve as an edit ancestor.
        const workspace=loadOfflineWorkspace(userId);
        if(workspace&&!sameValue(workspace.preferenceBase,snapshot.base)){
          if(!saveOfflineWorkspace(userId,{...workspace,preferenceBase:snapshot.base}))setPreferencePersistenceWarning(true);
        }
        sync.confirmed=checkpointFor(snapshot);
        for(const path of snapshot.retiredQr||[]){
          if(current()&&!Object.values(prefsRef.current.accountQrCodes||{}).includes(path)){
            removeAccountQr(userId,path).catch(()=>{}); // account cleanup also handles private orphans
          }
        }
        if(next!==latest)setPrefs(next);
        if(!snapshot.oversize)displaySyncedStickers(images,snapshot.stickerIds);
        else setStickerTick(value=>value+1);
        clearTimeout(sync.retry);
        if(snapshot.oversize)queueRetry('sticker_quota');
        else{sync.failures=0;sync.retryAt=0;setPreferenceIssue('');}
        // A successful CAS is already authoritative. Ask for a pulse and
        // only re-read the ledger if the server's revision actually changed.
        syncMonitor.current?.wake();
      }catch(error){
        if(!current())return;
        if(isRevoked(error))invalidateSession.current?.(userId,cycle);
        else queueRetry(error?.code);
      }finally{
        sync.busy=false;
        if((sync.again||sync.refreshPending)&&current()){
          sync.refreshPending=false;
          sync.again=false;
          setStickerTick(value=>value+1);
          livePulse.current=null;
          syncMonitor.current?.wake();
        }
      }
    };
    // Debounce edits, but never reschedule beyond the retry deadline.
    clearTimeout(sync.timer);
    sync.timer=setTimeout(send,Math.max(800,(sync.retryAt||0)-Date.now()));
    return ()=>clearTimeout(sync.timer);
  },[userId,prefs,stickerTick,preferenceEpoch,mayUploadPreferences,retrySettings,setPrefs,captureOperation,session]);
  /* ---------- alerts delivered by the browser (Push Notifications), held during quiet hours ---------- */
  useEffect(() => {
    if (!prefs.push || !prefs.notifications || !pushGranted()) return;
    if (prefs.quietOn && isQuiet(new Date(), prefs.quietStart, prefs.quietEnd)) return;
    const fresh = notifications.filter(n => n.kind !== 'Transactions' && !prefs.pushed.includes(n.id) && Date.now() - (Date.parse(n.at) || 0) < 2 * 86400000 && Date.parse(n.at) <= Date.now());
    if (!fresh.length) return;
    fresh.slice(0, 3).forEach(n => showSystemNotification(tr(n.title), notificationBody(n, tr, show && !locked), n.id));
    setPref('pushed', [...fresh.map(n => n.id), ...prefs.pushed].slice(0, 200));
  }, [notifications, show, locked, prefs.push, prefs.notifications, prefs.pushed, prefs.quietOn, prefs.quietStart, prefs.quietEnd, setPref]);

  /* ---------- app lock: on open, and again after MOVO has been in the background for a minute ---------- */
  reviewGateRef.current = { ready: setupDone && !locked, sheet: !!sheet || !!updates.kind };
  const friendIdentity = session?.user?.id || 'guest';
  useEffect(() => { setSelectedFriend(null); }, [friendIdentity, locked]);
  const friendsRoutes = { chats: 'Friends', list: 'Friends', chat: 'FriendConversation', detail: 'FriendProfile', profile: 'FriendsProfile', search: 'FriendsDiscovery', invite: 'FriendsInvite', join: 'FriendsJoin', settings: 'FriendsSettings' };
  const friendsMode = Object.keys(friendsRoutes).find(mode => friendsRoutes[mode] === view) || 'chats';
  const navigateFriends = (mode, friend) => go(friendsRoutes[mode] || 'Friends', friend ? { friend: { ...friend, owner: friendIdentity } } : {});
  const friendsActive = !locked && (Object.values(friendsRoutes).includes(view) || view === 'FriendSummary');
  const friendInbox = useFriendInbox(locked ? null : session, friendsActive);
  function clearFriendInvite() { saveFriendInvite(''); setFriendInvite(''); openedFriendInvite.current = ''; }
  const friendDrafts = useRef({ owner: friendIdentity, values: new Map() });
  if (friendDrafts.current.owner !== friendIdentity || locked || !friendsActive) friendDrafts.current = { owner: friendIdentity, values: new Map() };
  const removeFriendLocally = id => {
    if (!id) return;
    friendInbox.remove(id);
    friendDrafts.current.values.delete(`${friendIdentity}:${id}`);
    setSelectedFriend(current => current?.id === id ? null : current);
  };
  useEffect(() => {
    if (selectedFriend?.owner === friendIdentity && Array.isArray(friendInbox.friends)
      && !friendInbox.friends.some(friend => friend.id === selectedFriend.id)) {
      friendDrafts.current.values.delete(`${friendIdentity}:${selectedFriend.id}`);
      setSelectedFriend(null);
    }
  }, [friendIdentity, selectedFriend, friendInbox.friends]);
  const friendsController = useFriendsController({ session: locked ? null : session, enabled: friendsActive,
    routeMode: friendsMode, onNavigate: navigateFriends, inviteToken: view === 'FriendsJoin' ? friendInvite : '',
    onConnectionRemoved: removeFriendLocally, onConnectionsChanged: friendInbox.reload, confirmAction: confirm, onInviteHandled: clearFriendInvite });
  // Explicit staging build opt-in; never enable on an existing production preview.
  const fullConversation = view === 'FriendConversation' && selectedFriend?.owner === friendIdentity
    && friendsController.signedIn && !friendsController.sessionExpired && !friendInbox.sessionExpired;
  const friendImportEnabled = process.env.REACT_APP_MOVO_ATOMIC_FRIEND_IMPORT === 'true'
    && Boolean(session?.user?.id && session.access_token && cloudMode && can('cloudWrite') && !locked);
  async function importFriendTransaction(mapping) {
    const owner = session?.user?.id;
    if (!friendImportEnabled || !owner || owner !== mapping.ownerId || cloudAuthUserRef.current !== owner
      || !cloudSyncRequestedRef.current || syncActiveRef.current || uploadsInFlightRef.current > 0
      || loadOfflineWorkspace(owner)?.dirty || !supabase) throw new Error('friend_import_not_ready');
    const { data: current, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || current?.session?.user?.id !== owner || cloudAuthUserRef.current !== owner)
      throw new Error('friend_import_owner_changed');
    // Do NOT use cloudWrite/localFirstWrite: their offline fallback is unsuitable
    // for a remote consent decision. A lost response must retry this same RPC.
    const { data, error: rpcError } = await withTimeout(supabase.rpc('movo_import_friend_transaction', {
      p_expected_user_id: owner, p_connection_id: mapping.connectionId, p_message_id: mapping.messageId,
      p_account_id: mapping.accountId, p_transfer_to_account_id: mapping.destinationId || null,
      p_shared_date: mapping.date,
    }), CLOUD_WRITE_TIMEOUT_MS);
    if (rpcError) throw rpcError;
    if (data?.ownerId !== owner || data?.messageId !== mapping.messageId
      || data?.transactionId !== mapping.messageId || data?.status !== 'imported'
      || cloudAuthUserRef.current !== owner) throw new Error('friend_import_receipt_unverified');
    let refreshed = false;
    try { refreshed = await refreshCloud({ id: owner }); } catch { /* confirmed receipt; refresh later */ }
    return { ...data, refreshed: Boolean(refreshed) };
  }
  useEffect(() => {
    if (!friendInvite || !authReady || !setupDone || locked || sheet || view === 'Sign in') return;
    const visit = friendIdentity + ':' + friendInvite;
    if (openedFriendInvite.current === visit) return;
    openedFriendInvite.current = visit;
    go('FriendsJoin');
  }, [friendInvite, authReady, setupDone, locked, sheet, view, friendIdentity, go]);


  useEffect(() => {
    let hiddenAt = 0;
    const onVis = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 60000 && lockState().enabled) setLocked(true);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  const unlock = useCallback(() => setLocked(false), []);
  // Watch handoffs cannot bypass setup, sign-in or local App Lock. They wait
  // until the phone is ready. They open a blank entry or a page; only the person saves.
  useEffect(() => {
    if (!wearLogRequested || !authReady || locked || !setupDone || sheet || view === 'Sign in') return;
    setWearLogRequested('');
    // A page's own open form is not in `sheet`. Drop the request: never leave what the person is typing.
    if (['bills', 'ask'].includes(wearLogRequested) && document.querySelector(OTHER_DIALOG)) return;
    if (wearLogRequested === 'bills') go('FinancialPlanning', { tab: 'bills' });
    else if (wearLogRequested === 'ask') go('NasrinAI');
    else setSheet({ name: 'transaction', type: wearLogRequested === 'income' ? 'income' : 'expense' });
  }, [wearLogRequested, authReady, locked, setupDone, sheet, view, go]);

  /* ---------- "While you were away": what was logged since MOVO was last open, and automations that failed ---------- */
  // Checked once the app is ready, and again when MOVO comes back after 2+ minutes in the background (cloud records
  // are refreshed first). Only items that arrived while the person was away open the sheet.
  const [logsCheck, setLogsCheck] = useState(null);
  useEffect(() => { if (authReady) setLogsCheck({ since: 0 }); }, [authReady]);
  useEffect(() => {
    let awayAt = 0;
    const onVis = () => {
      if (document.hidden) { awayAt = Date.now(); return; }
      const since = awayAt; awayAt = 0;
      if (!since || Date.now() - since < 120000) return;
      const check = () => setLogsCheck({ since });
      if (cloudMode && session?.user) refreshCloud(session.user).then(check, check); else check();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [cloudMode, session, refreshCloud]);
  useEffect(() => {
    // Keep the pending check through the last frame of the launch artwork.
    // Otherwise iOS can freeze that frame behind the recap until dismissal.
    if (!logsCheck || !authReady || locked || splashVisible) return;
    setLogsCheck(null);
    if (!prefs.logsSeenAt) { setPref('logsSeenAt', new Date().toISOString()); return; } // first run: start counting from now
    if (!prefs.onboarded || !setupDone || sheet) return;
    const since = Math.max(Date.parse(prefs.logsSeenAt) || 0, logsCheck.since || 0);
    if (rawTxs.some(t => logStamp(t) > since) || inbox.some(i => Date.parse(i.created_at) > since)) setSheet({ name: 'recentLogs', since });
  }, [logsCheck, authReady, locked, splashVisible, prefs.logsSeenAt, prefs.onboarded, setupDone, sheet, rawTxs, inbox, setPref]);
  const closeRecentLogs = () => { setPref('logsSeenAt', new Date().toISOString()); setSheet(null); };
  const dismissInboxItem = async (item) => {
    const current=captureOperation(session);
    if(!current())return;
    try { await resolveAutomationInboxItem(item.id, { status: 'dismissed' }); if(!current())return; setInbox(cur => cur.filter(i => i.id !== item.id)); notify(tr('Moved to Archive. You can restore it for 90 days.')); }
    catch { if(current())notify(tr('Could not update this item. Please try again.')); }
  };
  /* ---------- Archive (Menu → Archive): 90 days to restore, then gone ---------- */
  const [archivedAutomations, setArchivedAutomations] = useState([]);
  const loadArchivedAutomations = useCallback(async () => {
    const current=captureOperation(session);
    if(!current())return;
    if (!cloudMode) { setArchivedAutomations([]); return; }
    try { const rows=await listArchivedAutomations(); if(current())setArchivedAutomations(rows); } catch { if(current())setArchivedAutomations([]); }
  }, [cloudMode, session, captureOperation]);
  // Expired entries are removed when MOVO opens (and archived automations older than 90 days on the server).
  useEffect(() => {
    if ((prefs.archive || []).length && purgeArchive(prefs.archive).length !== prefs.archive.length) setPrefs(p => ({ ...p, archive: purgeArchive(p.archive) }));
  }, [prefs.archive, setPrefs]);
  useEffect(() => { if (cloudMode) purgeArchivedAutomations().catch(() => {}); }, [cloudMode]);
  const restoreArchived = async (entry) => {
    const current=captureOperation(session);
    if(!current())return;
    const it = entry.item;
    try {
      if (entry.kind === 'automation') {
        await resolveAutomationInboxItem(it.id, { status: 'failed' });
        if(!current())throw Error('session_changed');
        setArchivedAutomations(cur => cur.filter(a => a.id !== it.id)); setInbox(cur => [{ ...it, status: 'failed' }, ...cur.filter(i => i.id !== it.id)]);
      } else if (entry.kind === 'transaction') {
        const open = new Set(formAccounts.map(a => a.id));
        if (!open.has(it.account_id) || (it.transfer_to_account_id && !open.has(it.transfer_to_account_id))) { notify(tr('Its account is no longer in your wallet. Add the account again, then restore.')); return; }
        if (cloudMode && session?.user) {
          const row = await createTransaction({ ...it, id:newRecordId(), transaction_type: it.transaction_type || it.type }, session.user.id);
          if(!current())throw Error('session_changed');
          try {
            await restoreTransactionLinks(it.id, row.id);
          } catch (restoreError) {
            if(!current())throw Error('session_changed');
            await deleteTransaction(row.id).catch(() => {});
            throw restoreError;
          }
          if(!current())throw Error('session_changed');
          const restoredPrefs = await loadPreferences(session.user.id).catch(() => null);
          if(!current())throw Error('session_changed');
          if (restoredPrefs?.prefs) setPrefs(cur => ({ ...cur, ...restoredPrefs.prefs, archive: cur.archive }));
          setRawTxs(cur => addLedgerRows(cur,[row]));
          await refreshCloud(session.user);
        } else {
          // A signed-in owner's restore also drops the pending deletion, in the same device write.
          if(session?.user?.id) await persistHybridLocalRows(session.user.id,'transactions',[it]);
          if(!current())throw Error('session_changed');
          if (session?.user?.id && !restoreOfflineRows(session.user.id, 'transactions', [it])) throw new Error('device_copy_unavailable');
          const restoredSubscriptions = restoreSubscriptionPayment(prefs.subscriptions || [], it);
          if (restoredSubscriptions !== (prefs.subscriptions || [])) setPref('subscriptions', restoredSubscriptions);
          setRawTxs(cur => [it, ...cur.filter(x => x.id !== it.id)]);
        }
      } else if (entry.kind === 'budget') {
        await saveBudget({ category: it.category, monthly_limit: it.monthly_limit });
      } else if (entry.kind === 'plan') {
        setPref('plans', [...(prefs.plans || []).filter(p => p.id !== it.id), it]);
      } else if (entry.kind === 'subscription') {
        setPref('subscriptions', [...subscriptions.filter(x => x.id !== it.id), it]);
      }
      if(!current())throw Error('session_changed');
      if (entry.kind !== 'automation') setPrefs(p => ({ ...p, archive: removeFromArchive(p.archive, entry.id) }));
      notify(tr('Restored.'));
    } catch { if(current())notify(tr('Could not restore this item. Please try again.')); }
  };
  const deleteArchived = async (entry) => {
    const current=captureOperation(session);
    if(!current())return;
    try {
      if (entry.kind === 'automation') { await deleteAutomationInboxItem(entry.item.id); if(!current())return; setArchivedAutomations(cur => cur.filter(a => a.id !== entry.item.id)); }
      else setPrefs(p => ({ ...p, archive: removeFromArchive(p.archive, entry.id) }));
      notify(tr('Deleted for good.'));
    } catch { if(current())notify(tr('Could not delete this item. Please try again.')); }
  };
  const emptyArchive = async () => {
    const current=captureOperation(session);
    if(!current())return;
    try {
      await Promise.all(archivedAutomations.map(a => deleteAutomationInboxItem(a.id)));
      if(!current())return;
      setArchivedAutomations([]); setPrefs(p => ({ ...p, archive: [] }));
      notify(tr('Archive emptied.'));
    } catch { if(current())notify(tr('Could not delete this item. Please try again.')); }
  };
  // The person chooses what a failed automation was (owner, 2026-12-14): expense, income or transfer (lib/inboxLog.js).
  const logInboxItem = async (item, choice) => {
    const current=captureOperation(session);
    if(!current())return;
    const { amount, merchant } = choice;
    const built = inboxLogPayload(item, choice, formAccounts, { base, categoryFor: name => guessCategory(name, { memory: categoryMemory }),
      note: tr('Logged from {source}', { source: tr(SOURCE_LABEL[item.source] || 'Notification') }) });
    if (built.error) { notify(tr(built.error)); return; }
    const { payload } = built;
    const review = await reviewInboxMatch(payload, rawTxs, match => confirm({
      title: tr('Log this payment?'), message: dupText(match), confirmLabel: tr('Log anyway'),
    }));
    if (!current()||review.cancelled) return;
    const dup = review.existing;
    try {
      let row = null;
      if (!dup) {
        row = await createAutomated(payload);
        if(!current())return;
        markFresh(row.id); setRawTxs(cur => addLedgerRows(cur,[row]));
      }
      await resolveAutomationInboxItem(item.id, { status: 'logged', transactionId: (row || dup).id });
      if(!current())return;
      setInbox(cur => cur.filter(i => i.id !== item.id));
      notify(dup ? `${dupText(dup)} ${tr('It was not added twice.')}` : tr('Logged {amount} at {merchant}.', { amount: money(amount, row.currency), merchant }));
      if (row) celebrate();
    } catch { if(current())notify(tr('Could not log this payment. Please try again.')); }
  };

  /* Once the first screen is up, fetch the on-demand screens while the device is idle, so later pages open at once
     (and still open offline if the connection drops after launch). */
  useEffect(() => {
    if (!authReady) return undefined;
    const idle = typeof window.requestIdleCallback === 'function';
    const id = idle ? window.requestIdleCallback(() => { preloadScreens(); }, { timeout: 4000 }) : window.setTimeout(() => { preloadScreens(); }, 2500);
    return () => { if (idle) window.cancelIdleCallback(id); else window.clearTimeout(id); };
  }, [authReady]);
  // Showing the guide is separate from choosing a workspace and accepting the terms.
  // Remember presentation even when the first launch is interrupted during playback.
  const setupVisible = setupGateOn && authReady && !locked && !SETUP_READING.has(view) &&
    !preferenceBlockedRef.current.has(preferenceOwner);
  const showTour = setupVisible && !workspaceChosen && !sheet;
  const [firstLaunch, setFirstLaunch] = useState(() => !prefs.onboarded && !prefs.tutorialSeen);
  const [replayGuide, setReplayGuide] = useState(false);
  const firstGuide = showTour && firstLaunch;
  const guideOpen = firstGuide || !!replayGuide;
  useEffect(() => {
    if (firstGuide && !splashVisible && !prefs.tutorialSeen) setPref('tutorialSeen', true);
  }, [firstGuide, splashVisible, prefs.tutorialSeen, setPref]);
  const closeGuide = useCallback(() => {
    setFirstLaunch(false);
    setReplayGuide(false);
  }, []);
  const finishTour = useCallback(() => {
    setPrefs(cur => cur.onboarded ? cur : { ...cur, onboarded: true, tutorialSeen: true, briefingDay: todayKey });
  }, [todayKey, setPrefs]);
  const [authMode, setAuthMode] = useState('signin');
  const startAccount = useCallback(mode => {
    // Back from sign-in returns to the welcome choices until an identity is known.
    setAuthMode(mode);
    go('Sign in');
  }, [go]);
  useEffect(() => {
    if (!SETUP_READING.has(view)) setAuthMode('signin');
  }, [view]);
  useEffect(() => { if (locked) closeLiveGuide(); }, [locked, closeLiveGuide]);
  /* Reads a CSV or JSON file on this device and adds what is new; nothing already saved is overwritten. */
  const importDataFile = useCallback(async (file) => {
    const importEpoch = preferenceEpochRef.current;
    if (file.size > IMPORT_MAX_BYTES) return { ok: false, message: tr('The file must be 5 MB or smaller.') };
    if (!/\.(csv|json)$/i.test(file.name || '')) return { ok: false, message: tr('Choose a CSV or JSON file.') };
    const parsed = parseImportFile(file.name, await file.text());
    if (preferenceEpochRef.current !== importEpoch) return { ok: false, message: tr('Could not save. Please try again.') };
    if (parsed.errors.length) return { ok: false, message: tr(parsed.errors[0]) };
    const hasObligations = parsed.loans.length || parsed.receivables.length || parsed.bills.length;
    const hasOtherRecords = parsed.accounts.length || parsed.transactions.length || parsed.subscriptions.length || parsed.budgets.length || parsed.plans.length;
    if (hasObligations && hasOtherRecords) return { ok: false, message: tr('Import loans, receivables and bills in a separate file from accounts, transactions and plans.') };
    if (hasObligations && !cloudMode) return { ok: false, message: tr('Sign in to MOVO to import loans, receivables and bills securely.') };
    if(cloudMode)return {ok:false,message:tr('Turn Cloud Sync off before importing. File uploads never update cloud records.')};
    // First-run onboarding import never inserts loan/bill/receivable rows in
    // cloud without complete reversible-accounting verification.
    const batchId = `import-${Date.now().toString(36)}`;
    const plan = planImport(parsed, { accounts: localAccounts, transactions: rawTxs, subscriptions, budgets: prefs.budgets || [], plans: prefs.plans || [] },
      { base, batchId, fingerprint: transactionFingerprint, newId: () => window.crypto?.randomUUID?.() });
    if (plan.accounts.length) setLocalAccounts(cur => addLedgerRows(cur,plan.accounts,true));
    if (plan.transactions.length) setRawTxs(cur => addLedgerRows(cur,plan.transactions));
    setPrefs(cur => ({
      ...cur,
      subscriptions: [...(cur.subscriptions || []), ...plan.subscriptions],
      budgets: [...(cur.budgets || []), ...plan.budgets],
      plans: [...(cur.plans || []), ...plan.plans],
      accountStyles: { ...(cur.accountStyles || {}), ...Object.fromEntries(plan.accounts.filter(a => a.mask).map(a => [a.id, { mask: a.mask }])) },
    }));
    const added = plan.accounts.length + plan.transactions.length + plan.subscriptions.length + plan.budgets.length + plan.plans.length;
    const skipped = plan.skipped.duplicates + plan.skipped.conflicts + plan.skipped.invalid;
    const summary = tr('Added {items}.', { items: [['{n} accounts', plan.accounts], ['{n} transactions', plan.transactions], ['{n} subscriptions', plan.subscriptions], ['{n} budgets', plan.budgets], ['{n} goals', plan.plans]].filter(([, list]) => list.length).map(([label, list]) => tr(label, { n: list.length })).join(', ') });
    if (!added) return { ok: false, message: tr('Nothing new to add: everything in this file is already in MOVO.') };
    return { ok: true, message: skipped ? `${summary} ${tr('{n} rows were skipped as duplicates or incomplete.', { n: skipped })}` : summary };
  }, [cloudMode, session, refreshCloud, localAccounts, rawTxs, subscriptions, prefs.budgets, prefs.plans, base, setPrefs]);
  /* Usage streak: today counts once Movo is open; a new badge gets its own moment. */
  useEffect(() => {
    if (!authReady) return;
    let unlocked = null;
    setPrefs(cur => {
      const next = updateStreak(cur.streak, todayKey);
      if (next === cur.streak) return cur;
      unlocked = newlyEarned(cur.streak, next);
      return { ...cur, streak: next };
    });
    if (unlocked) { const badge = unlocked; setTimeout(() => celebrate(tr('Badge unlocked: {name}', { name: tr(badge.name) }), badge), 900); }
  }, [authReady, todayKey, celebrate, setPrefs]);
  useEffect(() => {
    if (sheet?.name !== 'autolog') return undefined;
    if (!prefs.autoLogKey && isNativeApp() && nativeAutomationKey()) return undefined;
    if (!automationAvailable || !session?.access_token || !prefs.autoLogKey) {
      setAutomationStatus('needs-signin');
      return undefined;
    }
    let cancelled = false;
    setAutomationStatus('registering');
    fetch(apiUrl('/api/log'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ action: 'register', deviceKey: prefs.autoLogKey, ...(prefs.autoLogAccount ? { defaultAccountId: prefs.autoLogAccount } : {}) }),
    }).then(async response => {
      if (!response.ok) throw new Error('registration_failed');
      return response.json();
    }).then(() => {
      if (!cancelled) setAutomationStatus('ready');
    }).catch(() => {
      if (!cancelled) setAutomationStatus('error');
    });
    return () => { cancelled = true; };
  }, [sheet?.name, automationAvailable, session?.access_token, prefs.autoLogKey, prefs.autoLogAccount]);

  useEffect(() => {
    if (!authReady || (session?.user && !cloudMode)) return undefined;
    const handle = entry => {
      if (!can('automation')) { setSheet({ name: 'planOffer', feature: 'automation' }); return; }
      if (entry.invalid) { notify(tr('That payment link had no valid amount, so nothing was logged.')); return; }
      const trusted = sameKey(entry.key, prefs.autoLogKey);
      delete entry.key;
      // Untrusted links cannot prime the replay filter for a trusted payment.
      if (trusted && isRepeat(entry, session?.user?.id)) {
        if (!entry.ref) setPendingLog({ ...entry, trusted });
        return;
      }
      if (trusted && prefs.autoLog) autoLogFor(entry);
      else setPendingLog({ ...entry, trusted });
    };
    const handleWeb = () => {
      const entry = readLogLink(window.location.hash);
      if (!entry) return;
      window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
      handle(entry);
    };
    // Consume before opening a sheet or posting, even if the effect runs again.
    const request = nativeLog.current;
    nativeLog.current = null;
    if (request && (request.epoch === null || request.epoch === preferenceEpochRef.current)) {
      const entry = readLogLink(request.hash);
      if (entry) handle(entry);
    }
    handleWeb();
    window.addEventListener('hashchange', handleWeb);
    return () => window.removeEventListener('hashchange', handleWeb);
  }, [authReady, session, cloudMode, prefs.autoLog, prefs.autoLogKey, autoLogFor, notify, entitlement, nativeLogTick]);
  /*
   * NasrinAI's briefing opens once a day (not in unit tests). It never opens over another sheet: when
   * "While you were away" (or anything else) is showing, it waits and opens once that is closed, e.g. after Done.
   * It also waits for the unlock screen and for the launch check for new logs, so the logs come first.
   */
  const briefingShownDay = useRef('');
  const cadence = briefingActions.options.cadence;
  const briefingKey = preferenceEpoch + '/' + todayKey;
  const foreground = useDocumentVisible();
  const briefingDue = foreground && !splashVisible && !pendingLog && !confirmDialog && !guideOpen && view !== 'Sign in'
    && briefing.hasData && briefingScopeReady && can('insights') && !logsCheck && prefs.onboarded && setupDone
    && prefs.briefing !== false && canOfferBriefing(new Date(), cadence, prefs.briefingDay)
    && briefingShownDay.current !== briefingKey && process.env.NODE_ENV !== 'test';
  useEffect(() => {
    if (!briefingDue || sheet) return undefined;
    const timer = setTimeout(() => setSheet(cur => {
      if (cur || preferenceEpochRef.current !== preferenceEpoch || document.hidden ||
          dayKey(new Date()) !== todayKey || (prefs.quietOn && isQuiet(new Date(), prefs.quietStart, prefs.quietEnd)) ||
          !canOfferBriefing(new Date(), cadence, prefs.briefingDay)) return cur;
      briefingShownDay.current = briefingKey;
      return { name: 'briefing' };
    }), 700);
    return () => clearTimeout(timer);
  }, [briefingDue, sheet, cadence, prefs.briefingDay, preferenceEpoch, briefingKey, todayKey, prefs.quietOn, prefs.quietStart, prefs.quietEnd]);
  const reviewInsight = (action, key) => {
    if (!briefingScopeReady || preferenceEpochRef.current !== preferenceEpoch || !show || !can('insights')) return;
    setPref('briefingDay', todayKey);
    briefingActions.complete(key);
    if (action === 'plans') setSheet({ name:'budgets', tab:'plans' });
    if (action === 'spendingLimits') setSheet({ name:'spendingLimits' });
    if (action === 'Subscriptions') { setSheet(null); go('Subscriptions'); }
  };
  const reviewPending = () => {
    const e = pendingLog; setPendingLog(null); setError('');
    setForm(cur => ({ ...cur, transaction_type: 'expense', merchant: e.merchant, amount: String(e.amount), category: guessCategory(e.merchant, { memory: categoryMemory }), occurred_at: e.at ? new Date(e.at).toLocaleDateString('en-CA') : today(), time: e.at ? new Date(e.at).toTimeString().slice(0, 8) : '', note: `${tr('From {source}', { source: e.source })}${e.card ? ` · ${e.card}` : ''}${e.ref ? ` · Ref ${e.ref}` : ''}`, account_id: matchAccount(e.card, formAccounts)?.id || cur.account_id, source: e.src, ref: e.ref || '' }));
    setSheet({ name: 'transaction', type: 'expense' });
  };

  /*
   * Log out (owner spec 2026-11-09). Nothing happens until the person confirms in the dialog. Records saved on this
   * device are never deleted by logging out: any offline changes are written to this account's device copy first (and
   * logging out stops if that write fails), then the session is ended on the server and removed from this device
   * (still removed when offline), and the app returns to the sign-in screen.
   */
  const performSignOut = async (scope,owner,cycle) => {
    if(owner!==cloudAuthUserRef.current||authEpoch.current!==cycle||logoutRef.current)throw Error('session_changed');
    const pending = pendingLocalDataRef.current;
    if (pending?.ownerId===owner) {
      const workspace = loadOfflineWorkspace(pending.ownerId);
      if (!workspace || !updateOfflineWorking(pending.ownerId, { ...workspace.working, financial_accounts: pending.accounts, transactions: pending.transactions }))
        throw Object.assign(new Error('offline_changes_not_saved'), { userMessage: tr('Your changes on this device could not be saved, so you are still logged in. Free some storage or export your records, then try again.') });
      pendingLocalDataRef.current = null;
    }
    // Home screen cards must be gone before the session ends.
    await clearSurfaces();
    if(owner!==cloudAuthUserRef.current||authEpoch.current!==cycle||logoutRef.current)throw Error('session_changed');
    logoutRef.current=true;
    ++cloudLoadEpochRef.current;syncActiveRef.current=null;
    syncMonitor.current?.stop();
    setAuthReady(false);
    try{
      const result=await signOut({scope});
      if(authEpoch.current!==cycle)return;
      openSession.current?.(null,'SIGNED_OUT',true);
      notify(result?.localOnly?tr('Signed out on this device.'):tr('Signed out securely.'));
    }catch(cause){
      if(authEpoch.current!==cycle)return;
      logoutRef.current=false;setAuthReady(true);
      throw cause;
    }
  };
  const signOutNow = (action) => {
    const all=action==='global',cycle=authEpoch.current;
    if (!captureOperation(session)()||!session?.user) return Promise.resolve(false);
    const ownerId = session.user.id;
    const unsynced = unsyncedChangeCount(loadOfflineWorkspace(ownerId)) || (pendingLocalDataRef.current?.ownerId === ownerId ? 1 : 0);
    return confirm({
      title: all?tr('Sign out of all devices?'):tr('Log out of MOVO?'),
      message: all?tr('You will need to sign in again on every device, including this one. No financial records are deleted.'):tr('Are you sure you want to log out of your account?'),
      warning: unsynced === 1 ? tr('1 change on this device has not synced to your account yet. Logging out keeps it on this device; sign in to this account again to see or sync it.')
        : unsynced > 1 ? tr('{count} changes on this device have not synced to your account yet. Logging out keeps them on this device; sign in to this account again to see or sync them.', { count: unsynced }) : '',
      confirmLabel: tr('Log Out'), danger: true, icon: 'logout',
      failure: tr('Could not log out. You are still signed in. Please try again.'),
      action: () => performSignOut(all?'global':'local',ownerId,cycle),
    });
  };

  /*
   * The rest of a backup: subscriptions, plans, budgets, limits, card looks and payments, loyalty cards, archive,
   * layouts and profile (lib/backupPreferences.js), plus QR codes, the scenery photo and custom stickers from the
   * attachments. Merged into this device; nothing already here is overwritten. Returns how many items were added.
   */
  const restoreBackupExtras = async (backup, accountIdMap, files, assertImportOwner) => {
    assertImportOwner();
    const { patch, counts, qrCodes } = planPreferenceRestore(backup, prefsRef.current, accountIdMap, DEFAULTS);
    let added = Object.values(counts).reduce((sum, n) => sum + n, 0);
    const qrPatch = {}; const qrPending = {};
    for (const { from, to } of qrCodes) {
      const data = files.get('qr:' + from);
      if (!isAccountQrDataUrl(data)) continue;
      const cacheKey = cloudMode && session?.user?.id ? `${session.user.id}:${to}` : `local:${to}`;
      try { await saveLocalAccountQr(cacheKey, data); } catch { assertImportOwner(); continue; }
      assertImportOwner();
      qrPatch[to] = `localqr:${cacheKey}`;
      if (cloudMode && session?.user?.id) qrPending[to] = true;
      added += 1;
    }
    const scenery = files.get('scenery');
    if (scenery && !sceneryPhoto && /^data:image\/(jpeg|png|webp);base64,/.test(scenery)) { setSceneryPhoto(scenery); added += 1; }
    const stickers = [...files.entries()].filter(([path, src]) => path.startsWith('sticker:') && /^data:image\/(jpeg|png|webp);base64,/.test(src || ''));
    if (stickers.length) {
      const mine = getCustomStickers();
      const extra = stickers.map(([path, src]) => ({ id: path.slice(8), src })).filter(item => !mine.some(s => s.id === item.id));
      if (extra.length && replaceCustomStickers([...mine, ...extra])) added += extra.length;
    }
    if (Object.keys(patch).length || Object.keys(qrPatch).length) {
      setPrefs(cur => ({ ...cur, ...patch,
        ...(Object.keys(qrPatch).length ? { accountQrCodes: { ...(cur.accountQrCodes || {}), ...qrPatch } } : {}),
        ...(Object.keys(qrPending).length ? { accountQrPending: { ...(cur.accountQrPending || {}), ...qrPending } } : {}) }));
    }
    return { added, counts };
  };
  const saveFinanceBackupRecords = async (backup) => {
    // A file import is never sent to a cloud API directly. With Cloud Sync on it is saved into this account's
    // device copy, shown everywhere at once, and uploaded by the verified offline sync (now or on reconnect).
    const signedOwner=session?.user?.id;
    const current=captureOperation(session);
    const assertImportOwner = () => {
      if (!current() || preferenceOwnerRef.current !== (signedOwner || null) || preferenceEpochRef.current !== preferenceEpoch
        || preferenceErasureRef.current || preferenceBlockedRef.current.has(signedOwner || null))
        throw new Error(tr('Could not save. Please try again.'));
    };
    assertImportOwner();
    const viaCloud=cloudMode&&!!signedOwner;
    const priorWorkspace=signedOwner?loadOfflineWorkspace(signedOwner):null;
    if(viaCloud&&!priorWorkspace)throw new Error('Signed-in account workspace is unavailable. No records were changed.');
    const deviceAccounts=viaCloud?priorWorkspace.working.financial_accounts:localAccounts;
    const deviceTransactions=viaCloud?priorWorkspace.working.transactions:rawTxs;
    const existing = { accounts: deviceAccounts, transactions: deviceTransactions };
    const planned = prepareFinanceBackupRestore(backup, existing, {
      base, fingerprint: transactionFingerprint, newId: newRecordId,
    });
    // Receipts travel as attachments: store each one on this device and point the restored row at it.
    const files = new Map((Array.isArray(backup?.attachments) ? backup.attachments : []).map(item => [item.path, item.dataUrl]));
    for (const row of planned.transactions) {
      if (!row.receipt_source_path) continue;
      const data = files.get(row.receipt_source_path);
      delete row.receipt_source_path;
      row.receipt_path = data && /^data:(image\/(jpeg|png|webp)|application\/pdf);base64,/.test(data)
        ? await putLocalAttachment(dataUrlToBlob(data)).catch(() => null) : null;
      assertImportOwner();
    }
    const hasRows = planned.accounts.length > 0 || planned.transactions.length > 0;
    if (hasRows && viaCloud) {
      const problem = [...planned.accounts.map(row => offlineUploadProblem('financial_accounts', row, signedOwner)),
        ...planned.transactions.map(row => offlineUploadProblem('transactions', row, signedOwner))].find(Boolean);
      if (problem) throw new Error(`Some records in this file cannot be uploaded to your MOVO account (${problem}). Nothing was saved.`);
    }
    const result = { accounts: planned.accounts.length, transactions: planned.transactions.length, failed: 0, skipped: planned.skipped, unsupported: planned.unsupported };
    // Preferences point at the restored accounts, so they are applied only after those are safely saved.
    const withExtras = async () => {
      assertImportOwner();
      const other = await restoreBackupExtras(backup, planned.accountIdMap || {}, files, assertImportOwner);
      assertImportOwner();
      return { ...result, other };
    };
    if (!hasRows) return { ...(await withExtras()), accounts: 0, transactions: 0 };
    const nextAccounts = [...deviceAccounts, ...planned.accounts];
    const nextTransactions = [...planned.transactions, ...deviceTransactions];
    if(signedOwner && ((!viaCloud&&offlineOwnerId!==signedOwner)||!priorWorkspace))
      throw new Error('Signed-in account workspace is unavailable. No records were changed.');
    const beforeAccounts=signedOwner?priorWorkspace.working.financial_accounts:loadLocalAccounts();
    const beforeTransactions=signedOwner?priorWorkspace.working.transactions:loadLocalTransactions();
    if (JSON.stringify(beforeAccounts)!==JSON.stringify(deviceAccounts)
      || JSON.stringify(beforeTransactions)!==JSON.stringify(deviceTransactions))
      throw new Error('Local records changed in another tab or are still saving. Reopen the backup and review before importing.');
    if(signedOwner){
      await persistHybridLocalImport(signedOwner,planned.accounts,planned.transactions,viaCloud?'online':'offline');
      assertImportOwner();
      if(!updateOfflineWorking(signedOwner,{...priorWorkspace.working,financial_accounts:nextAccounts,transactions:nextTransactions}))
        throw new Error('Device storage could not save the imported records; no visible records were changed.');
      const verifiedWorkspace=loadOfflineWorkspace(signedOwner);
      if(JSON.stringify(verifiedWorkspace?.working?.financial_accounts)!==JSON.stringify(nextAccounts)
        ||JSON.stringify(verifiedWorkspace?.working?.transactions)!==JSON.stringify(nextTransactions))
        throw new Error('This device could not save the imported records. Free storage and retry.');
      // Render exactly what storage confirmed; all derived Home/Wallet/Menu/Transactions
      // selectors read these states on the same React commit.
      if(viaCloud)showDeviceCopyAndSync(signedOwner);
      else{
        setLocalAccounts(verifiedWorkspace.working.financial_accounts);
        setRawTxs(verifiedWorkspace.working.transactions);
      }
      return withExtras();
    }
    const accountsOk = saveLocalAccounts(nextAccounts);
    const transactionsOk = accountsOk && saveLocalTransactions(nextTransactions, false);
    if (!accountsOk || !transactionsOk) {
      // Best-effort rollback; never update the live UI with partially saved data.
      const accountsReverted = saveLocalAccounts(beforeAccounts);
      const transactionsReverted = saveLocalTransactions(beforeTransactions, false);
      if (!accountsReverted || !transactionsReverted) {
        throw new Error('Storage failed and recovery could not be verified. Do not import again until you export and inspect existing local records.');
      }
      throw new Error('This device could not save the imported records. Free storage and retry.');
    }
    if(JSON.stringify(loadLocalAccounts())!==JSON.stringify(nextAccounts)
      ||JSON.stringify(loadLocalTransactions())!==JSON.stringify(nextTransactions))
      throw new Error('This device could not save the imported records. Free storage and retry.');
    setLocalAccounts(loadLocalAccounts());
    setRawTxs(loadLocalTransactions());
    return withExtras();
  };

  const refreshFx = useCallback(async (force = false) => { const next = await refreshRates(fx, force); if (next) setFx(next); return next || fx; }, [fx]);

  const openFriendSummary = friend => go('FriendSummary', { friend: { ...friend, owner: friendIdentity } });
  const c = {
    openLab: (key='index') => {
      if (!briefingScopeReady || !setupDone || preferenceEpochRef.current !== preferenceEpoch || busy || document.hidden) return;
      if (!show) { notify(tr('Show balances to use this tool.')); return; }
      setSheet({name:'moneyLab',key,epoch:preferenceEpoch});
    },
    openGallery: (key='gallery') => {
      if (!briefingScopeReady || !setupDone || preferenceEpochRef.current !== preferenceEpoch) return;
      if (!show) { notify(tr('Show balances to use this tool.')); return; }
      setSheet({name:'widgetGallery',key,epoch:preferenceEpoch});
    },
    blankEntry: (type,wallet,category) => {
      if(!briefingScopeReady||!setupDone||preferenceEpochRef.current!==preferenceEpoch||busy||document.hidden)return;
      if(wallet&&!accountsView.some(a=>a.id===wallet&&!a.is_archived)){notify(tr('Choose an account'));return;}
      if(!['expense','income'].includes(type))return;
      const picked=type==='expense'&&PRIMARY.some(p=>p.id===category)?category:'';
      dupAck.current='';
      setError('');
      setForm({merchant:'',amount:'',transaction_type:type,category:type==='income'?'Income':picked||'food:groceries',
        account_id:wallet||'',transfer_to_account_id:'',occurred_at:today(),time:'',note:'',source:'',ref:'',
        payment_reference:'',receipt_note:'',receipt_path:'',receipt_path_to_delete:'',receipt_file:null});
      setSheet({name:'transaction',type,picked});
    },
    openVoice: (kind='voiceRoom', question='') => {
      if (!briefingScopeReady || !setupDone || preferenceEpochRef.current !== preferenceEpoch) return;
      if (!show) { notify(tr('Show balances to use this tool.')); return; }
      const input = typeof question === 'string' && question.length<=300 && !/[\p{Cc}<>\u202a-\u202e\u2066-\u2069]/u.test(question) ? question.trim() : '';
      setSheet({name:'voiceRoom',epoch:preferenceEpoch,kind,question:input});
    },
    openProfiles: isNativeApp() && !!session?.user && briefingScopeReady ? () => setSheet({name:'profiles',epoch:preferenceEpoch}) : null,
    endActiveProfile: () => performSignOut('local', session?.user?.id, authEpoch.current),
    profileCurrent: () => preferenceOwnerRef.current === preferenceOwner && preferenceEpochRef.current === preferenceEpoch,
    prepareProfileSwitch: () => {
      if (preferenceOwnerRef.current !== preferenceOwner || preferenceEpochRef.current !== preferenceEpoch ||
          !briefingScopeReady || busy || localPersistenceWarning || preferencePersistenceWarning || syncActiveRef.current ||
          cloudWritesInFlight.current || uploadsInFlightRef.current || pendingLocalDataRef.current ||
          preferenceBlockedRef.current.has(preferenceOwner)) throw new Error('pending_changes');
      savePreferenceScope(preferenceOwner, sanitizeNativePreferenceCache(prefsRef.current), getCustomStickers());
    },
    celebrate, today: todayKey,
    openDeleteAccount, season, iconFireworks,
    profileHoliday: appConfig.seasonal_theme?.profileDecorations === true ? season?.id : undefined,
    openLiveGuide: () => setTourEpoch(preferenceEpoch),
    openFriends: () => go('Friends'),
    saveProfilePhoto: profilePhoto.savePhoto,
    workspaceRevision, workspaceReady:authReady&&briefingScopeReady&&setupDone, workspaceEpoch:preferenceEpoch,
    refreshFinance: () => (session?.user && prefs.cloudSyncEnabled !== false ? refreshCloud(session.user) : Promise.resolve()),
    recordCardPayment, rawTxs, subscriptionPlan,
    entitlement, entitlementReady, refreshEntitlement, can, plan, openPlans: () => setSheet({ name: 'planOffer' }), startAccount, openGuide: () => setReplayGuide(true), setupDone, openBackup: () => setSheet({ name: 'financeBackup' }),
    setCloudSyncEnabled,
    syncState,
    deviceCopyAccess,
    // "Sync now": retries the upload without changing the Cloud Sync choice (a failed try never switches it off).
    retrySync: () => (prefs.cloudSyncEnabled === false ? setCloudSyncEnabled(true) : syncNow()),
    saveFinanceBackupRecords,
    onFinanceBackupSaved: (result) => {
      // Restore views from the same verified local snapshot without reloading
      // or switching on cloud mode. Reset stale filters hiding imported rows.
      if (!((result?.accounts || 0) + (result?.transactions || 0) + (result?.other?.added || 0) > 0)) return;
      setSheet(null);
      setSearch(''); setTxFilter('All'); setWalletFilter('All');
      setMonth(''); setHomeMonthKey('');
      go('Home');
      notify(tr('Local records saved on this device.'));
    },
    openCsvImporter: file => {
      setCsvRows([]); setCsvErrors([]); setCsvImportSummary(''); setCsvFileName(''); setImportAccountId(''); setCsvConfirmAction('');
      setSheet({ name: 'importCsv' });
      if (file) handleCsvFile(file);
    },
    accountQrDisplay,
    fx,
    refreshFx,
    show, setShow, prefs, setPref, stats, deltas, txs, transactionBalances, accountsView, accountsByType, recordCreditSpend, refDate, homeRefDate, homeMonthKey: activeHomeMonth, setHomeMonthKey, homeYears, user, unread, go, goBack, session, cloudMode, supabaseConfigured,
    breakdown: homeBreakdown, recent, homeMonthStats: homeStats, openTx, columnTxId: record?.kind === 'tx' ? record.id : undefined, columnAccountId: record?.kind === 'account' ? record.id : undefined, columnView: listView ? pageView : undefined, notify, sheet, setSheet, signOutNow, exportCsv, openLegal, legalReturnView, notificationsEnabled: prefs.notifications && prefs.inapp, demoAlertsAvailable: false,
    walletFilter, setWalletFilter, selectedCard, setSelectedCardId, openForm, openGrocery, openTransferTo, openEditAccount,
    txFilter, setTxFilter, month: activeMonth, setMonth, months, sortKey, setSortKey, monthTxs, monthStats, expanded, setExpanded, search, setSearch,
    openSearch: (event) => { searchOpener.current = event.currentTarget; setSearchOpen(true); },
    notifications, readIds: prefs.readIds, nFilter, setNFilter, markAllRead, openNotification, activeNotification, query, setQuery,
    sceneryPhoto, setSceneryPhoto, snowOn,
    toBase, base, lang, country: prefs.country, openCountry: () => setSheet({ name: 'country' }), openLanguage: () => setSheet({ name: 'language' }), openCurrency: () => setSheet({ name: 'currency' }),
    planTab, budgetList, spendingLimitList, plans, openBudgets: (tab = 'budgets') => setSheet({ name: 'budgets', tab }),
    subscriptions, subSummary, subsBadge, saveSubscription, deleteSubscription, logSubscription, archive: prefs.archive || [], archivedAutomations, loadArchivedAutomations, restoreArchived, deleteArchived, emptyArchive, briefing: briefingScopeReady && can('insights') ? { ...briefing, tips: allowTips ? briefing.tips : [] } : null, openBriefing: () => setSheet({ name: can('insights') ? 'briefing' : 'planOffer', feature: 'insights' }), openScanner: () => setSheet({ name: can('receiptScan') ? 'scanner' : 'planOffer', feature: 'receiptScan' }), openAutoLog: () => {
      if (!can('automation')) { setSheet({ name: 'planOffer', feature: 'automation' }); return; }
      if (!prefs.autoLogKey && !(isNativeApp() && nativeAutomationKey())) setPref('autoLogKey', newKey());
      setSheet({ name: 'autolog' });
    },
  };
  c.txBreakdown = txBreakdown;
  const txScreen = { ...c, breakdown: txBreakdown };

  /* ---------- theme ---------- */
  const resolved = prefs.theme === 'system' ? (systemDark ? 'dark' : 'light') : prefs.theme === 'dark' ? 'dark' : 'light';
  const tint = ['blue', 'purple', 'orange'].includes(prefs.theme) ? prefs.theme : '';
  const scene = authReady && mascotTheme(prefs, premiumMascots);
  const accentName = scene ? 'custom' : prefs.accent;
  const clarity = Math.min(100, Math.max(0, Number(prefs.clarity) || 0)) / 100; const dark = resolved === 'dark';
  useSystemBars(dark);
  const glassVars = prefs.glass ? { '--glass-blur': `${Math.round(34 - 30 * clarity)}px`, '--glass-fill': (dark ? 0.6 - 0.48 * clarity : 0.78 - 0.64 * clarity).toFixed(2), '--glass-sheet-fill': (dark ? 0.92 - 0.4 * clarity : 0.94 - 0.42 * clarity).toFixed(2), '--glass-edge': (0.16 + 0.18 * clarity).toFixed(2) } : {};
  // The automatic seasonal scene waits until first-run setup is done: the dashboard is covered until then, so painting
  // it would only add work to the welcome, plans and agreement sheets.
  const scenery = scene || (seasonalScene && !setupDone) ? '' : scenerySrc(sceneryId === 'photo' && !can('styleUploads') ? '' : sceneryId, sceneryPhoto);
  const sceneryLayers = seasonalScene && scenery
    ? `url("${scenery}"), url("${scenery.replace('.webp', '-small.webp')}")`
    : `url("${scenery}")`;
  const accentHex = scene?.color || (accentName === 'custom' ? prefs.customColor : (ACCENTS.find(([n]) => n === accentName)?.[1] || '#086b3a'));
  /* Text: size scales every font-size through --font-scale (see lib/fontPrefs.js); the style swaps the font stack. */
  const fontScale = fontScaleOf(prefs.fontSize);
  const fontStack = fontStyleOf(prefs.fontStyle).stack;
  useEffect(() => {
    if (fontScale !== 1 || nativePlatform() === 'ios' || isSmallScreen()) enableFontScaling();
    loadFontStyle(prefs.fontStyle);
    const root = document.documentElement.style;
    root.setProperty('--font-scale', fontScaleCss(fontScale));
    root.setProperty('--app-font', fontStack);
    // A rotation or resize into a small viewport turns the (one-time) stylesheet rewrite on.
    const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(SMALL_SCREEN_QUERY) : null;
    const onChange = () => { if (mq?.matches) enableFontScaling(); };
    mq?.addEventListener?.('change', onChange);
    return () => mq?.removeEventListener?.('change', onChange);
  }, [fontScale, fontStack, prefs.fontStyle]);
  // Press feedback starts on pointerdown. Commit Android's selection in the
  // release event, without queuing a frame and timer behind the WebView.
  const goTab = (target, dockScroll) => {
    if (nativePlatform() === 'android' || !setupDoneRef.current || ROOT_FOR[viewRef.current] === target || !canAnimate()) {
      go(target, { dockScroll });
      return;
    }
    // Preserve the browser's paint opportunity for the web glass effect.
    afterPaint(() => go(target));
  };
  // Keep the same form and page mounted. Older browsers without modal-aware CSS use one pane.
  const companion = setupDone && !locked && view !== 'Sign in' && layout.companion &&
    window.CSS?.supports?.('selector(:has(*))') ? layout.companion : null;
  const rootStyle = {
    ...(companion ? {
      '--companion-left': (companion.x - layout.pane.x) + 'px',
      '--companion-top': (companion.y - layout.pane.y) + 'px',
      '--companion-width': companion.width + 'px',
      '--companion-height': companion.height + 'px',
    } : {}),
    ...(layout.pane ? { '--pane-x': layout.pane.x + 'px', '--pane-y': layout.pane.y + 'px', '--pane-width': layout.pane.width + 'px', '--pane-height': layout.pane.height + 'px' } : {}), ...glassVars, colorScheme: resolved, '--accent-ink': readableAccent(accentHex, resolved === 'dark'), '--on-accent': contrastTextForAccent(accentHex), '--accent-shade': shadeForAccent(accentHex), '--relief': reliefFor(prefs.depth), ...(scenery ? { '--scenery-veil': veilFor(prefs.sceneryVisibility) } : {}), ...(accentName === 'custom' ? { '--accent': accentHex, '--accent-rgb': hexToRgb(accentHex) } : {}) };
  // Navigation uses the theme unless a paid member explicitly chooses their plan colour.
  const navTier = prefs.navAccent === 'plan' && entitlement?.source !== 'trial' ? ({ pro_plus: 'platinum', pro: 'gold' }[subscriptionPlan] || '') : '';
  const platform = nativePlatform();
  const webGlass = platform !== 'ios';
  // A closed iPhone Duo has room beside the camera for the phone's five tabs under the page's own buttons.
  const sideTabs = !!layout.rightRail && !!layout.bars && !layout.columns;
  const rootClass = `movo-app${webGlass ? ' web-glass' : ''} plan-${plan}${navTier ? ` nav-tier-${navTier}` : ''} theme-${resolved}${tint ? ` tint-${tint}` : ''} accent-${accentName}${prefs.glass ? ' glass-on' : ''}${prefs.glass && prefs.glassEffect ? ' glass-fx' : ''}${prefs.compact ? ' compact' : ''}${prefs.categoryColors ? '' : ' no-category-colors'}${prefs.iconColors === false ? ' no-icon-colors' : ''}${scenery ? ' has-scenery' : ''}${scenery && seasonalScene ? ' scenery-seasonal' : ''} layout-${layout.bars && (listDetail || listView) ? 'phone' : layout.mode}${layout.rightRail ? ` layout-right-rail${layout.bars === 'left' ? ' rail-left' : ''}` : ''}${layout.bars ? ' has-bar-guide' : ''}${sideTabs ? ' side-buttons' : ''}${listDetail || listView ? ` has-columns ${listView ? 'list-first' : 'detail-last'}${layout.folded ? ' has-fold' : ''}${layout.mode === 'tablet' ? ' narrow-page' : ''}` : layout.folded ? ` has-fold ${'two-halves'}` : ''}${layout.fold ? ' device-fold' : ''}${layout.panel ? ' side-panels' : ''}${layout.wide ? ' is-wide' : ''}${layout.splitChat ? ' split-chat' : ''}${layout.keyboardCompact ? ' keyboard-compact' : ''}${layout.pane ? ' layout-pane' : layout.dual ? ' layout-dual' : ''}${layout.cover ? ' layout-cover' : layout.expanded && !listDetail && !listView ? ' layout-expanded' : ''}${companion ? ' with-companion fold-' + layout.posture : ''}${nativePlatform() === 'android' ? ' platform-android' : ''}`
    + mascotClasses(scene, prefs.mascotPaused);
  const activeTab = ROOT_FOR[view];
  const navIdx = NAV.findIndex(n => n[2] === activeTab);
  if (navIdx !== 2 && navIdx >= 0) lastTab.current = navIdx;
  const pillIdx = lastTab.current;

  const [webUpdate, setWebUpdate] = useState(null);
  const [deferredWebUpdate, setDeferredWebUpdate] = useState(null);
  const updateBlocked = useRef(true);
  const canShowWebUpdate = setupDone && !locked && ['Home', 'Settings'].includes(view);
  updateBlocked.current = !canShowWebUpdate || touring || !!sheet || !!pendingLog || !!guideOpen ||
    busy || localPersistenceWarning || preferencePersistenceWarning;
  useEffect(() => watchWebAppUpdates(() => updateBlocked.current || syncActiveRef.current ||
    cloudWritesInFlight.current > 0 || uploadsInFlightRef.current > 0 || !!pendingLocalDataRef.current ||
    preferenceBlockedRef.current.has(preferenceOwnerRef.current) ||
    !!document.querySelector(OTHER_DIALOG), setWebUpdate), []);

  const showSetupAgreement = setupVisible && workspaceChosen && !guideOpen &&
    !legalAccepted && sheet?.name !== 'deleteAccount';
  const startupReady = authReady && !splashVisible && !logsCheck;
  const welcomePlans = startupReady && setupDone && workspaceChosen && !prefs.planWelcomeSeen &&
    !sheet && !locked && !SETUP_READING.has(view) && !guideOpen;
  const showRecoveryNotice = startupReady && setupDone && prefs.planWelcomeSeen && !locked && !guideOpen && !sheet &&
    !recoveryNoticeDismissed && preferenceOwner === null && hasUnassignedPreferences();
  const showCloudPlanNotice = cloudPlanNotice && startupReady && setupDone && !welcomePlans && !locked && !sheet && prefs.cloudPlanNoticeDay !== todayKey;
  const showWebUpdate = webUpdate && webUpdate.revision !== deferredWebUpdate && canShowWebUpdate && !sheet;
  // An update waits until nothing else is open or about to open, then takes its turn.
  const clearForUpdates = startupReady && setupDone && workspaceChosen && prefs.planWelcomeSeen && !welcomePlans && !locked && !guideOpen &&
    !showTour && !touring && !showSetupAgreement && !showRecoveryNotice && !showCloudPlanNotice && !showWebUpdate && !duePromptOpen &&
    !sheet && !pendingLog && !confirmDialog && !searchOpen && !wearLogRequested && !widgetRequest;

  const formAccounts = accountsView.filter(a => !a.is_archived);
  const reviewInput = request => {
    if (!c.workspaceReady || !c.profileCurrent() || busy || document.hidden) return;
    const draft = readShortcutDraft(request);
    if (!draft.ok) { notify(tr('No clear transaction found. Check the amount and description.')); return; }
    const basic = ['expense','income','voice'].includes(request.kind) && ['expense','income'].includes(draft.type);
    if (!basic && (!can('automation') || !safeCloudAccess)) { c.openAutoLog(); return; }
    if (!shortcutAccounts(formAccounts, draft.currency).length) {
      notify(draft.currency ? tr('Choose an account in {currency}.', { currency: draft.currency })
        : tr('Add an account or card in Wallet first, then log this transaction.'));
      return;
    }
    dupAck.current = '';
    setError('');
    const initial = shortcutForm(draft, formAccounts, { memory: categoryMemory, categorySuggestions, autoCategory: prefs.autocat !== false });
    const manualReview = basic && (!can('automation') || !safeCloudAccess || request.inApp === true);
    if (manualReview) initial.source = 'Manual';
    setSheet({ name:'shortcutReview', initial, currency:draft.currency, epoch:preferenceEpoch, manualReview, recordId:newRecordId() });
  };
  useWidgetLaunch(c,widgetRequest,setWidgetRequest,c.workspaceReady&&!locked&&!guideOpen&&!showTour&&!showSetupAgreement&&
    !showRecoveryNotice&&!busy&&!modalSheet&&!pendingLog&&!logsCheck&&!confirmDialog&&!wearLogRequested&&view!=='Sign in'&&
    (!session?.user||entitlementReady));
  useShortcutInbox({
    enabled: nativePlatform() === 'ios' && authReady,
    epoch: preferenceEpoch,
    ready: startupReady && c.workspaceReady && !locked && !guideOpen && !showTour && !showSetupAgreement && !showRecoveryNotice && !welcomePlans
      && !busy && !modalSheet && !pendingLog && !confirmDialog && !wearLogRequested && !widgetRequest && view !== 'Sign in'
      && preferenceOwner === (session?.user?.id || null)
      && (!session?.user || (entitlementReady && (safeCloudAccess || !cloudMode))),
    onRequest: request => {
      if (preferenceEpochRef.current !== preferenceEpoch || preferenceOwnerRef.current !== preferenceOwner || sheetOpenRef.current) return;
      if (!c.workspaceReady) return;
      if (request.kind === 'widgetQuick') { c.blankEntry('expense'); return; }
      if (request.kind === 'scanner') { c.openScanner(); return; }
      if (openShortcutPage(request.kind, c)) return;
      if (request.kind === 'accounts') { if (c.openProfiles) c.openProfiles(); else go('Profile'); return; }
      if (['voiceRoom','ask','spending','allowance','bills'].includes(request.kind)) {
        c.openVoice(request.kind, request.question);
        return;
      }
      if (request.kind === 'setup' || (!['expense','income','voice'].includes(request.kind) && !can('automation'))) {
        c.openAutoLog();
        return;
      }
      if (request.kind === 'scheduled') { go('ScheduledTransactions'); return; }
      reviewInput(request);
    },
  });

  if (!authReady) return <div className={rootClass} data-appearance={prefs.theme === 'system' ? 'system' : resolved} style={rootStyle}>
    {startupProblem?<main className="movo-restore" role="alert">
      <Icon name="shield" size={34}/>
      <h1>{startupProblem==='logout'?tr('Could not finish signing out'):tr('Could not verify your saved data')}</h1>
      <p>{startupProblem==='logout'?tr('Your account stays locked until sign-out finishes.'):
        tr('Check your connection and try again. Your saved records have been kept.')}</p>
      <button type="button" className="primary-button" onClick={retryStartup}>{tr('Try again')}</button>
      {session&&startupProblem!=='logout'&&<button type="button" className="secondary-button" onClick={signOutNow}>{tr('Log out')}</button>}
      {confirmDialog}
    </main>:<LoadingScreen screen={loadingScreen} theme={resolved} status={tr('Preparing your secure MOVO space…')} />}
  </div>;
  const showNavigation=authReady&&setupDone&&!splashVisible&&!launchPending&&!locked&&!guideOpen&&!showTour&&!showSetupAgreement&&
    !showRecoveryNotice&&!SETUP_READING.has(view)&&!logoutRef.current&&(!session?.user||offlineOwnerId===session.user.id);
  const syncInProgress = busy || syncState.status === 'checking';
  if (profileLocked && authReady && session?.user) return <div className={rootClass} style={rootStyle}>
    <ProfileGate key={session.user.id} owner={session.user.id} onUnlockApp={deviceLocked ? unlock : undefined} logout={() => performSignOut('local', session.user.id, authEpoch.current)} />
  </div>;
  const actorLabel = session?.user ? (user.name + ' · ' + maskEmail(session.user.email)) : '';
  const detailTx = sheet?.name === 'tx' || record?.kind === 'tx' ? txs.find(t => t.id === (record || sheet).id) : null;
  const rawIds = new Set(rawTxs.map(t => t.id));
  const removeLoyaltyCard = id => {
    setPref('membershipCards', visibleLoyaltyCards(prefs).filter(card => card.id !== id));
    const nextRules = { ...(prefs.loyaltyRewardRules || {}) };
    delete nextRules[id];
    setPref('loyaltyRewardRules', nextRules);
    setSheet(null);
    notify(tr('Membership or rewards removed.'));
  };
  const accountChoice = sheet?.name === 'cardDetails' || record?.kind === 'account' ? accountsView.find(a => a.id === (record || sheet).id) || selectedCard : null;

  const renderScreen = name => {
    // Keep Home unmounted during setup, including a blocked preference read.
    // The storage alert and Retry action remain available outside this screen.
    if (!setupDone && !SETUP_READING.has(view)) return null;
    switch (name) {
      case 'Wallet': return <Wallet c={c} />;
      case 'FinancialPlanning': return <FinancialPlanning key={planVisit} c={c} />;
      case 'Cashback': return <Cashback c={c} />;
      case 'ScheduledTransactions': return can('automation') ? <ScheduledTransactions c={c} /> : <><SubHeader title={tr('Scheduled')} onBack={() => goBack('Menu')} /><PlanGate plan="Platinum" planId="pro_plus" title="Scheduled automation" body="Platinum unlocks scheduled logging and device automations." action="View plans" onAction={c.openAutoLog} /></>;
      case 'ExchangeRates': return <ExchangeRates c={c} />;
      case 'CryptoMarket': return <CryptoMarket c={c} />;
      case 'StocksMarket': return <StocksMarket c={c} dark={dark} />;
      case 'Archive': return <Archive c={c} />;
      case 'Transactions': return <Transactions c={txScreen} />;
      case 'Profile': return <Profile c={c} streak={layout.mode === 'desktop'} />;
      case 'Friends': case 'FriendConversation': case 'FriendProfile': case 'FriendsProfile':
      case 'FriendsDiscovery': case 'FriendsInvite': case 'FriendsJoin': case 'FriendsSettings':
        return <FriendsWorkspace controller={friendsController} session={session}
          friend={selectedFriend?.owner === friendIdentity ? selectedFriend : null} user={user}
          transactions={txs} importAccounts={friendImportEnabled ? accountsView : []} onImport={friendImportEnabled ? importFriendTransaction : undefined}
          inbox={friendInbox} drafts={friendDrafts.current.values} onNavigate={navigateFriends} onBack={() => goBack(view === 'Friends' ? 'Profile' : 'Friends')}
          onSignIn={() => go('Sign in')} onEditProfile={() => go('EditProfile')} onOpenSummary={openFriendSummary}
          onHelp={() => go('HelpCenter')} onPrivacy={() => go('PrivacyPolicy')} onAccountSettings={() => go('Settings')} />;
      case 'FriendSummary': return !locked && selectedFriend?.owner === friendIdentity && session?.access_token
        ? <FriendFinanceSummary key={`${friendIdentity}:${selectedFriend.id}`} friend={selectedFriend} session={session}
          c={c} finance={{ months, statsFor, breakdownFor, budgets, currency: base }} onConnectionRemoved={removeFriendLocally} onClose={() => goBack('Friends')} />
        : <SubHeader title={tr('Summary')} onBack={() => goBack('Friends')} />;
      case 'Menu': return <Menu c={c} />;
      case 'Subscriptions': return <Subscriptions c={c} />;
      case 'EditProfile': return <EditProfile c={c} />;
      case 'Settings': return <Settings c={c} onOpenWebUpdate={webUpdate ? () => setDeferredWebUpdate(null) : undefined} />;
      case 'Appearance': return <Appearance c={c} visit={appearanceVisit} />;
      case 'Notifications': return <Notifications c={c} />;
      case 'NotificationDetail': return <NotificationDetail c={c} />;
      case 'NotificationSettings': return <NotificationSettings c={c} />;
      case 'TermsOfService': return <TermsOfService c={c} />;
      case 'PrivacyPolicy': return <PrivacyPolicy c={c} />;
      case 'HelpCenter': return <HelpCenter c={c} />;
      case 'NasrinAI': return <NasrinAIChat onOpenVoice={() => c.openVoice()} session={session} cloudMode={cloudMode || deviceCopyAccess} onOpenLegal={openLegal} onSignIn={() => go('Sign in')} onLog={can('fullAI') ? logFromChat : undefined} onUndoLog={undoChatLog} onViewLog={openTx} onLocalAnswer={localAnswer} onChoiceAnswer={choiceAnswer} onLocalChart={localChart} shortcuts={chatShortcuts} show={show} />;
      case 'Sign in': return <AuthPanel key={authMode} initialMode={authMode} onBack={() => goBack('Home')} onOpenLegal={openLegal} onContinueLocally={() => { finishTour(); go('Home'); notify(tr('Continuing in local-only mode.')); }} />;
      default: return <Home c={c} columns={layout.dual || layout.cover ? 0 : layout.wide ? 3 : layout.expanded || layout.mode !== 'phone' ? 2 : 0} />;
    }
  };
  const screen = renderScreen(pageView);

  return <LensContext.Provider value={webGlass && Boolean(prefs.glass)}><ChristmasBonnetContext.Provider value={activeMascotCostume(appConfig.seasonal_theme, season, prefs.seasonalDecor)}><PlanProvider entitlement={entitlement} cloudMode={cloudMode} onUpgrade={feature => setSheet({ name: 'planOffer', feature })}><ConfirmProvider value={confirm}><div className={rootClass} data-appearance={prefs.theme === 'system' ? 'system' : resolved} style={rootStyle} dir={lang.dir} lang={lang.code}>
    {webGlass && <><GlassLayer android={platform === 'android'} appearance={resolved} clarity={clarity} /><SelectMenus /></>}
    {scenery && <div className={`scenery${isWinter(sceneryId) ? ' winter-scenery' : seasonalScene ? ' season-scenery' : ''}`} aria-hidden="true" data-lg-ignore="" style={{ backgroundImage: sceneryLayers }} />}
    <div className={`app-shell${snowOn ? ' has-snow' : ''}`}>
      {scene && <MascotAtmosphere scene={scene} paused={prefs.mascotPaused === true} />}
      {snowOn && <SnowLayer />}
      <main className={`screen enter-${listView ? 'fade' : motion}${scrolled ? ' is-scrolled' : ''}`} data-view={pageView} data-preview={pageView === view ? undefined : ''} key={view}
        inert={showTour || guideOpen || showSetupAgreement || showRecoveryNotice ? '' : undefined} aria-hidden={showTour || !!guideOpen || showSetupAgreement || showRecoveryNotice || undefined}>
        {(localPersistenceWarning || preferencePersistenceWarning || preferenceBlockedRef.current.has(preferenceOwner)) && <div className="app-alert storage-warning" role="alert">
          <span><strong>{cloudMode && pendingLocalDataRef.current ? tr('Local-only records were not saved before cloud sign-in.') : tr('Local changes may not be saved.')}</strong> {cloudMode && pendingLocalDataRef.current ? tr('These records are separate from your cloud account. Retry to preserve a local copy on this device; this does not sync them to the cloud.') : tr('Browser storage is unavailable or full. Important records may not survive a reload. Export a copy if possible, free browser storage, then retry. Local records stay on this device and are not cloud-synced.')}</span>
          <button type="button" className="retry-save" onClick={retryLocalPersistence}>{tr('Retry save')}</button>
        </div>}
        {preferenceIssue&&!locked&&!modalSheet&&<div className="app-alert storage-warning" role="status">
          <span>{preferenceIssue==='capacity'?tr('Settings or artwork exceed cloud storage limits. Your saved copies are preserved.'):
            preferenceIssue==='review'?tr('Cloud settings need review. Your device copy has been preserved.'):
              tr('Settings are saved on this device. Cloud sync will retry automatically.')}</span>
          <button type="button" onClick={retrySettings}>{tr('Retry')}</button>
        </div>}
        {error && !modalSheet && <div className="app-alert" role="alert">{error}<button type="button" aria-label={tr('Dismiss error')} onClick={() => setError('')}><Icon name="close" size={16} /></button></div>}
        <BellActivity.Provider value={bellActivity}>{screen}</BellActivity.Provider>
        {can('automation') && setupDone && <ScheduledDuePrompt key={[session?.user?.id,preferenceEpoch,c.workspaceReady].join('/')} receiptContext={c} showBalance={show} session={session} accountsView={accountsView} subscriptions={subscriptions} cardStyles={prefs.accountStyles || {}} cardPayments={prefs.creditCardPayments || {}} onSubscriptionLog={logSubscription} onCreditCardLog={logCreditCardPayment} onOpenChange={setDuePromptOpen} onLogged={() => session?.user ? refreshCloud(session.user) : Promise.resolve()} />}
      </main>

      {listView && <aside key={`list-${listView}`} ref={listColumnRef} className={`screen list-column${listScrolled ? ' is-scrolled' : ''}`} aria-label={tr(listView)} onScroll={e => { listScroll.current = e.currentTarget.scrollTop; setListScrolled(listScroll.current > 6); }}
        inert={showTour || guideOpen || showRecoveryNotice ? '' : undefined}>{renderScreen(listView)}</aside>}
      {showNavigation && !fullConversation && <div className={`bottom-fade${view === 'NasrinAI' ? ' chat' : ''}`} aria-hidden="true" />}
      {navTier && <NavTierDefs />}
      {showNavigation && (layout.mode === 'phone' && !companion && !layout.rightRail ? !fullConversation && <nav className={`bottom-nav${setupDone ? '' : ' is-locked'}`} aria-label={tr('Main navigation')} aria-disabled={setupDone ? undefined : 'true'} inert={showTour || guideOpen || showRecoveryNotice ? '' : undefined}>
        {webGlass && prefs.glass && <DockRefraction frost={platform === 'android' ? barFrost(clarity) : 0} />}
        {webGlass && <PillRefraction />}
        <span className={`nav-pill${activeTab === 'NasrinAI' ? ' hidden' : ''}`} aria-hidden="true" style={{ '--idx': pillIdx }} />
        {webGlass && <span className="nav-pill-core" data-glide-core="" aria-hidden="true" />}
        {NAV.map(([label, icon, target]) => {
          const center = target === 'NasrinAI';
          // The centre Plus is grey like the other icons and takes the accent only while it is selected: Quick add is
          // open, or the chat it leads to is showing (owner, 2026-12-15).
          const active = activeTab === target || (center && sheet?.name === 'quickAdd');
          // Instant feedback on touch-down (owner, 2026-11-12): the highlight starts sliding before the screen renders.
          // Touch-down: the highlight slides and the tapped tab turns active at once, before any React render; the
          // effect on `view` below puts the bar back in step if the screen does not change.
          const pressNav = (e) => {
            if (e.button > 0 || e.isPrimary === false || navHoldRef.current) return;
            // A fresh contact is never the compatibility click from the last slide.
            navReleaseRef.current = null;
            if (center) return;
            const button = e.currentTarget; const bar = button.parentElement; const pill = bar?.querySelector('.nav-pill');
            const items = Array.from(bar?.querySelectorAll('.nav-item') || []); const idx = items.indexOf(button);
            // Read scroll alongside the hit boxes. Reading it after changing the highlight forces
            // Android to restyle the outgoing screen just before it is replaced.
            const scroll = platform === 'android' ? appScrollTop() : undefined;
            // Hold and slide (owner, 2026-12-15): the drop lifts under the finger and follows it while it stays down.
            if (pill && holdDockPill(pill, items, e.clientX)) {
              try { button.setPointerCapture?.(e.pointerId); } catch { /* the drop still follows within the tab */ }
              navHoldRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY, over: idx, moved: false, pill, items, scroll };
            } else if (pill && idx >= 0) { glideDockPill(pill, idx); pill.classList.remove('hidden'); }
            items.forEach(item => item.classList.toggle('nav-active', item === button));
          };
          const slideNav = (e) => {
            const hold = navHoldRef.current;
            if (!hold || hold.id !== e.pointerId) return;
            if (Math.abs(e.clientX - hold.x) > 6) hold.moved = true;
            const over = trackDockPill(hold.pill, e.clientX);
            if (over >= 0 && over !== hold.over) {
              hold.items[hold.over]?.classList.remove('nav-active');
              hold.items[over].classList.add('nav-active');
              hold.over = over;
            }
          };
          const releaseNav = (e) => {
            const hold = navHoldRef.current;
            if (!hold || hold.id !== e.pointerId) return;
            // The final pointer sample can land past the last delivered move.
            if (hold.moved || Math.abs(e.clientX - hold.x) > 6) slideNav(e);
            navHoldRef.current = null;
            const dest = hold.items[hold.over]?.dataset.navTarget;
            const plus = dest === 'NasrinAI';
            // Released over the Plus: Quick add opens and the drop goes back to the tab it came from.
            releaseDockPill(hold.pill, plus ? undefined : hold.over);
            const touchTap = e.pointerType === 'touch' && nativePlatform() === 'android';
            if (!hold.moved && !touchTap) return;
            navReleaseRef.current = performance.now();
            if (touchTap && !hold.moved && Math.abs(e.clientY - hold.y) > 14) {
              syncNavToView();
              return;
            }
            if (plus) { syncNavToView(); setSheet({ name: 'quickAdd' }); } else if (dest) goTab(dest, touchTap ? hold.scroll : undefined);
          };
          const cancelNav = (e) => {
            const hold = navHoldRef.current;
            if (hold && hold.id === e.pointerId) { navHoldRef.current = null; releaseDockPill(hold.pill); }
            syncNavToView();
          };
          const clickNav = (e) => {
            // Keyboard and assistive activation have no pointer press. Consume
            // only the mouse-compatible click paired with this release.
            const released = navReleaseRef.current;
            navReleaseRef.current = null;
            if (e.detail > 0 && clickEndsSlide(performance.now(), released)) return;
            if (center) setSheet({ name: 'quickAdd' }); else goTab(target);
          };
          // The centre Plus opens Quick add (log a transaction or chat with NasrinAI) instead of a screen (owner, 2026-12-14).
          const name = center ? tr('Quick add') : tr(label);
          return <button type="button" key={label} data-nav-target={target} className={`nav-item${center ? ' nav-center' : ''}${active ? ' nav-active' : ''}`} disabled={!setupDone} onPointerDown={pressNav} onPointerMove={slideNav} onPointerUp={releaseNav} onPointerCancel={cancelNav} onLostPointerCapture={e => { if (navHoldRef.current?.id === e.pointerId) cancelNav(e); }} onClick={clickNav} onContextMenu={e => e.preventDefault()} aria-current={active && !center ? 'page' : undefined} aria-haspopup={center ? 'dialog' : undefined} aria-expanded={center ? sheet?.name === 'quickAdd' : undefined} aria-label={name} title={name}>
            <span className="nav-icon">{center ? <span className="quick-add-glyph"><Icon name="plus" size={27} strokeWidth={2.2} /></span> : <><Icon name={icon} size={29} strokeWidth={1.8} className="nav-glyph-off" /><Icon name={icon} size={29} strokeWidth={1.8} filled className="nav-glyph-on" /></>}</span>
            
          </button>;
        })}
      </nav> : layout.mode === 'desktop' && !companion ? <DesktopSidebar c={c} nav={NAV} view={view} activeTab={activeTab} locked={!setupDone} inert={showTour || guideOpen || showRecoveryNotice}
        onOpen={go} onAdd={() => openForm('expense')} /> : <nav className={`${companion ? 'fold-nav' : 'side-nav'}${setupDone ? '' : ' is-locked'}`} aria-label={tr('Main navigation')} aria-disabled={setupDone ? undefined : 'true'} inert={showTour || guideOpen || showRecoveryNotice ? '' : undefined}>
        <span className="side-brand"><MovoMark size={30} /><span>MOVO</span></span>
        {NAV.map(([label, icon, target]) => {
          const active = activeTab === target; const center = target === 'NasrinAI';
          if (center && sideTabs) return <button type="button" key={label} data-nav-target={target} className="side-item nav-center" disabled={!setupDone} onClick={() => setSheet({ name: 'quickAdd' })} aria-haspopup="dialog" aria-expanded={sheet?.name === 'quickAdd'} aria-label={tr('Quick add')} title={tr('Quick add')}>
            <span className="side-icon quick-add-glyph"><Icon name="plus" size={27} strokeWidth={2.2} /></span>
          </button>;
          return <button type="button" key={label} data-nav-target={target} className={`side-item${active ? ' active' : ''}`} disabled={!setupDone} onClick={() => go(target)} aria-current={active ? 'page' : undefined} aria-label={tr(label)} title={tr(label)}>
            <span className="side-icon">{center ? <NasrinMark size={20} /> : <Icon name={icon} size={22} strokeWidth={1.8} filled={active} />}</span>
            <span className="side-label">{tr(label)}</span>
          </button>;
        })}
        {!sideTabs && <><span className="side-spacer" />
        <button type="button" className="side-item side-add" disabled={!setupDone} onClick={() => openForm('expense')} title={tr('Add transaction')}><span className="side-icon"><Icon name="plus" size={22} strokeWidth={2} /></span><span className="side-label">{tr('Add transaction')}</span></button>
        <button type="button" className={`side-item${view === 'Settings' ? ' active' : ''}`} disabled={!setupDone} onClick={() => go('Settings')} title={tr('Settings')}><span className="side-icon"><Icon name="gearSolid" size={22} /></span><span className="side-label">{tr('Settings')}</span></button></>}
      </nav>)}

      {sheet?.name === 'quickAdd' && <QuickAddSheet onLog={() => openForm('expense')} onChat={() => { setSheet(null); go('NasrinAI'); }} onClose={() => setSheet(null)} />}
      {sheet?.name === 'grocery' && <GrocerySheet currency={base} accounts={accountsView} showBalance={show} draft={prefs.groceryDraft} onSaveDraft={saveGroceryDraft} onLogExpense={logGroceryExpense} onClose={() => setSheet(null)} />}
      {supportsWidgets() && <React.Suspense fallback={null}><WidgetPublisher c={c} key={preferenceEpoch}/></React.Suspense>}
      {sheet?.name==='moneyLab' && c.workspaceReady && show && sheet.epoch===preferenceEpoch &&
        <React.Suspense fallback={null}><MoneyLab c={c} key={preferenceEpoch+'/'+base} actorLabel={actorLabel}
          initial={sheet.key} onClose={()=>setSheet(null)}/></React.Suspense>}
      {sheet?.name==='widgetGallery' && c.workspaceReady && show && sheet.epoch===preferenceEpoch &&
        <React.Suspense fallback={null}><WidgetGallery c={c} key={preferenceEpoch} actorLabel={actorLabel}
          initial={sheet.key} onClose={()=>setSheet(null)}/></React.Suspense>}
      {sheet?.name === 'voiceRoom' && c.workspaceReady && show && sheet.epoch === preferenceEpoch &&
        <React.Suspense fallback={null}><VoiceRoom key={preferenceEpoch} c={c} initial={sheet} onClose={() => setSheet(null)}
          onReview={text => reviewInput({ kind:'voice', text, inApp:true })} /></React.Suspense>}
      {sheet?.name === 'shortcutReview' && !locked && sheet.epoch === preferenceEpoch && <ShortcutReview actorLabel={actorLabel}
        initial={sheet.initial} inputCurrency={sheet.currency} base={base} accounts={formAccounts} showBalance={show}
        categorySuggestions={categorySuggestions} autoCategory={prefs.autocat !== false} categoryMemory={categoryMemory}
        cloudMode={cloudMode} busy={busy} error={error} onSave={saveTransaction} onClose={() => { dupAck.current = ''; setSheet(null); setError(''); }} />}
      {sheet?.name === 'transaction' && !locked && <TransactionSheet actorLabel={actorLabel} categorySuggestions={categorySuggestions} autoCategory={prefs.autocat !== false && !sheet.picked} categoryMemory={categoryMemory} currency={formAccounts.find(a => a.id === form.account_id)?.currency || base} form={form} setForm={setForm} editing={!!sheet.id} showBalance={show} accounts={formAccounts} cloudMode={cloudMode} busy={busy} error={error} onSave={saveTransaction} onClose={() => { closeEditSheet(); setError(''); }} onScan={sheet.id ? undefined : c.openScanner} />}
      {sheet?.name === 'scanner' && can('receiptScan') && <ScannerSheet show={show} fx={fx} refreshFx={refreshFx}
        accounts={formAccounts.filter(a => !a.is_archived)} busy={busy} saveError={error}
        onClose={() => { setSheet(null); setError(''); }}
        onLog={async (f) => {
          // One deliberate Log click saves through the same validated, offline-first
          // transaction writer as the manual sheet. No calculator or second screen.
          const acct = formAccounts.find(a => a.id === f.account_id && !a.is_archived);
          if (!acct) { setError(tr('Choose an account before saving this transaction.')); return false; }
          const draft = {
            ...form, merchant: String(f.merchant || '').slice(0,160),
            amount: String(f.amount || ''), transaction_type: f.type,
            category: f.category, account_id: acct.id, transfer_to_account_id: '',
            occurred_at: f.occurred_at || today(), time: f.time || '', note: f.note || '',
            source: '', ref: f.ref || '', payment_reference: f.ref || '',
            receipt_note: f.receipt_note || '', receipt_path: '',
            receipt_path_to_delete: '', receipt_file: null, subscriptionPaymentId: ''
          };
          return saveTransaction({ preventDefault() {} }, draft);
        }} />}

      {sheet?.name === 'loyalty' && <LoyaltySheet
        key={sheet.id || sheet.type}
        existing={visibleLoyaltyCards(prefs).find(card => card.id === sheet.id)}
        initialType={isLoyaltyType(sheet.type) ? sheet.type : 'membership'}
        onClose={() => setSheet(null)}
        onSave={entry => {
          const safe = normalizeLoyaltyCard(entry);
          const cards = visibleLoyaltyCards(prefs);
          const id = safe.id || window.crypto?.randomUUID?.();
          if (!id) { notify(tr('Could not create a secure identifier. Please try again.')); return; }
          const record = { ...safe, id };
          const existed = cards.some(card => card.id === id);
          setPref('membershipCards', existed ? cards.map(card => card.id === id ? record : card) : [...cards, record]);
          // An edit made from the card's details returns there, like other cards.
          setSheet(existed ? { name: 'loyaltyDetails', id } : null);
          notify(tr('Membership or rewards saved.'));
        }}
        onRemove={removeLoyaltyCard}
      />}
      {sheet?.name === 'loyaltyDetails' && (() => {
        // Memberships, loyalty, rewards and custom cards open the same Account details layout as other cards.
        const card = visibleLoyaltyCards(prefs).find(item => item.id === sheet.id);
        if (!card) return null;
        return <LoyaltyDetailsSheet
          key={card.id}
          card={card} transactions={txs} accounts={accountsView} rules={prefs.loyaltyRewardRules || {}} show={show}
          onClose={() => setSheet(null)}
          onEdit={() => setSheet({ name: 'loyalty', id: card.id, type: card.type })}
          onRemove={removeLoyaltyCard}
          onOpenAccount={id => { setSelectedCardId(id); setSheet({ name: 'cardDetails', id }); }}
          onOpenTransaction={item => openTx(item)}
          onOpenRewards={() => { setSheet(null); go('Cashback'); }}
        />;
      })()}

      {sheet?.name === 'account' && <AccountSheet base={base} country={prefs.country || 'PH'} qrCode={prefs.accountQrCodes?.[sheet?.id] || ''} qrCodeDisplay={accountQrDisplay[sheet?.id] || ''} accounts={accountsView} form={accountForm} setForm={setAccountForm} editing={!!sheet.id} cloudMode={cloudMode} busy={busy} error={error} onSave={saveAccount} onSelectLoyalty={type => { setAccountForm(BLANK_ACCOUNT); setSheet({ name: 'loyalty', type }); }} onAddBank={sheet.id ? undefined : () => { setError(''); setAccountForm({ ...BLANK_ACCOUNT, account_type: 'bank' }); setSheet({ name: 'account', type: 'bank' }); }} onClose={() => { closeEditSheet(); setError(''); setAccountForm(BLANK_ACCOUNT); }} />}

      {sheet?.name === 'actions' && <Sheet title={tr('Quick actions')} onClose={() => setSheet(null)}>
        <div className="sheet-menu">
          <button type="button" onClick={() => openForm('expense')}><Icon name="plus" size={20} />{tr('Add transaction')}</button>
          <button type="button" onClick={() => setSheet({ name: 'grocery' })}><Icon name="cart" size={20} />{tr('Add grocery items')}</button>
          <button type="button" onClick={() => setSheet({ name: can('receiptScan') ? 'scanner' : 'planOffer', feature: 'receiptScan' })}><Icon name="scan" size={20} />{tr('Scan receipt')}</button>
          <button type="button" onClick={() => { setCsvRows([]); setCsvErrors([]); setCsvImportSummary(''); setCsvFileName(''); setImportAccountId(''); setSheet({ name: 'importCsv' }); }}><Icon name="upload" size={20} />{tr('Import CSV')}</button>
          <button type="button" onClick={exportCsv}><Icon name="download" size={20} />{tr('Export CSV')}</button>
          <button type="button" onClick={() => setSheet({ name: 'themes' })}><Icon name="palette" size={20} />{tr('Choose theme')}</button>
        </div>
      </Sheet>}

      {sheet?.name === 'themes' && <ThemeSheet c={c} />}
      {sheet?.name === 'language' && <LanguageSheet value={prefs.language || ''} onClose={() => setSheet(null)}
        onPick={code => { setPref('language', code); setSheet(null); }} />}
      {sheet?.name === 'country' && <CountrySheet value={prefs.country} locale={lang.locale} onPick={([code, language, currency]) => { setPrefs(cur => ({ ...cur, country: code, language, currency })); setSheet(null); }} onClose={() => setSheet(null)} />}
      {sheet?.name === 'currency' && <CurrencySheet value={base} fx={fx} locale={lang.locale} onPick={(code) => { setPref('currency', code); setSheet(null); }} onClose={() => setSheet(null)} />}
      {sheet?.name === 'profiles' && c.openProfiles && c.workspaceReady && sheet.epoch === preferenceEpoch &&
        <ProfileSwitcher key={preferenceEpoch} c={c} close={() => setSheet(null)} />}
      {(sheet?.name === 'planOffer' || welcomePlans) && <PlanOffer session={session} entitlement={entitlement} currency={base} cloudMode={safeCloudAccess} onOpenCloudSettings={() => { setPref('planWelcomeSeen', true); setSheet(null); go('Settings'); }} feature={sheet?.feature} onRefresh={refreshEntitlement} onOpenTerms={() => { setPref('planWelcomeSeen', true); setSheet(null); openLegal('TermsOfService'); }} onOpenPrivacy={() => { setPref('planWelcomeSeen', true); setSheet(null); openLegal('PrivacyPolicy'); }} onClose={() => { setPref('planWelcomeSeen', true); setSheet(null); }} onSignIn={() => { setPref('planWelcomeSeen', true); setSheet(null); startAccount('signin'); }} onPlans={() => { setPref('planWelcomeSeen', true); setSheet({ name: 'planUsage' }); }} />}
      {sheet?.name === 'financeBackup' && <FinanceBackupSheet c={c} onClose={() => setSheet(null)} />}
      {sheet?.name === 'planUsage' && <UsageSheet c={c} onClose={() => setSheet(null)} />}
      {showTour && !locked && !guideOpen && <Walkthrough onOpenLegal={openLegal} onGuide={() => setReplayGuide(true)} onDone={finishTour} onAccount={startAccount} onImport={importDataFile} />}
      {guideOpen && !locked && <MovoGuide firstLaunch={firstGuide} initialChapter={typeof replayGuide === 'string' ? replayGuide : undefined} onDone={closeGuide} />}
      {showCloudPlanNotice && <CloudPlanNotice
        onPlans={() => { setCloudPlanNotice(false); setPref('cloudPlanNoticeDay', todayKey); setSheet({ name: 'planOffer', feature: 'cloudWrite' }); }}
        onClose={() => { setCloudPlanNotice(false); setPref('cloudPlanNoticeDay', todayKey); }} />}
      {/* A new scope starts with an unchecked agreement, before any automatic plan offer. */}
      {showSetupAgreement && <SetupAgreement key={preferenceEpoch} onOpenLegal={openLegal}
        onDeleteAccount={session?.user ? openDeleteAccount : undefined}
        onAccept={() => {
          if (!prefs.legalAccepted && !prefs.legalAcceptedRevision && !prefs.legalAcceptedAt) setTourEpoch(preferenceEpoch);
          setPrefs(cur => ({ ...cur, onboarded: true, legalAccepted: LEGAL_ACCEPTANCE_DATE, legalAcceptedRevision: LEGAL_VERSION, legalAcceptedAt: new Date().toISOString() }));
          go('Home');
        }} />}
      {locked && <LockScreen account={session?.user} onUnlock={unlock} onForgot={() => confirm({
        // Only offered for guest or legacy locks with no account to verify. Email recovery does not erase data.
        // Erases every MOVO record on this device, so the person types DELETE first.
        title: tr('Reset MOVO on this device?'), icon: 'trash', danger: true, verify: 'DELETE', confirmLabel: tr('Reset'),
        message: tr('This removes the lock and all MOVO data stored here. Data saved to your account returns after you sign in.'),
        detail: tr('This cannot be undone.'),
        action: async () => {
          await clearSurfaces();
          invalidateChatHistoryWrites();
          const wipe = (store) => { try { Object.keys(store).filter(k => k.startsWith('movo.')).forEach(k => store.removeItem(k)); } catch { /* storage unavailable */ } };
          wipe(localStorage); wipe(sessionStorage); signOut().catch(() => {}).finally(() => window.location.reload());
        },
      })} />}
      {sheet?.name === 'briefing' && can('insights') && briefingScopeReady && <BriefingSheet
        controls={prefs.briefing !== false ? briefingActions : null} onReview={reviewInsight} briefing={briefing} show={show} name={user.firstName} onClose={() => { setPref('briefingDay', todayKey); setSheet(null); }} onAsk={() => { setPref('briefingDay', todayKey); setSheet(null); go('NasrinAI'); }} />}
      {sheet?.name === 'budgets' && <BudgetsSheet categorySuggestions={categorySuggestions} initialTab={sheet.tab} progress={budgetList} plans={plans} show={show} cloudMode={cloudMode} onSaveBudget={saveBudget} onDeleteBudget={deleteBudget} onSavePlan={savePlan} onDeletePlan={deletePlan} onOpenLimits={() => setSheet({ name: 'spendingLimits' })} onClose={() => setSheet(null)} />}
      {sheet?.name === 'spendingLimits' && <SpendingLimitsSheet limits={spendingLimitList} accounts={accountsView} categorySuggestions={categorySuggestions} show={show} onSave={saveSpendingLimit} onDelete={deleteSpendingLimit} onClose={() => setSheet({ name: 'budgets', tab: 'budgets' })} />}


      {sheet?.name === 'importCsv' && <Sheet title={tr('Import transactions')} subtitle={tr('CSV is previewed here. Nothing changes until you confirm a local-only save.')} onClose={() => setSheet(null)} label={tr('Import transactions')} size="wide">
        <div className="sheet-form">
          <div className="movo-import-file-row">
            <label htmlFor="movo-csv-file" className="movo-file-upload-button"><Icon name="upload" size={17} /> {tr('Upload file')}</label>
            <input id="movo-csv-file" className="movo-native-file-input" type="file" accept=".csv,text/csv" onChange={e => { const file = e.target.files?.[0]; if (file) handleCsvFile(file); e.target.value = ''; }} />
            <small className="movo-file-status">{csvFileName || tr('No file selected')}</small>
          </div>
          <p className="form-note">{tr('Required columns: Date, Description, Type, Amount. Optional: Currency, Category, Account, To Account, Note. Review the preview before importing.')}</p>

          {formAccounts.length > 0 && <label>{tr('Default account (used when the CSV account name does not match)')}<select value={importAccountId} onChange={e => setImportAccountId(e.target.value)}><option value="">{tr('Choose account')}</option><AccountOptions accounts={formAccounts} /></select></label>}
          {csvRows.length > 0 && <section className="card pad" aria-label={tr('CSV import preview')}><strong>{tr('Preview · {n} valid row(s)', { n: csvRows.length })}</strong>{csvRows.slice(0, 5).map((row, i) => <div className="detail-row" key={`${row.occurred_at}-${row.merchant}-${i}`}><span className="menu-main"><strong>{row.merchant}</strong><small>{tr(row.transaction_type[0].toUpperCase() + row.transaction_type.slice(1))} · {tr(row.category)} · {row.account_name || tr('default account')}</small></span><b>{money(row.amount, row.currency)}</b></div>)}{csvRows.length > 5 && <p className="form-note">{tr('Showing the first 5 rows. All valid rows will be processed.')}</p>}</section>}
          {csvImportSummary && <p className="form-note" role="status">{csvImportSummary}</p>}
          {csvErrors.length > 0 && <div className="form-error" role="alert"><strong>{tr('Rows needing attention')}</strong><ul>{csvErrors.slice(0, 8).map((item, i) => <li key={`${item.line}-${i}`}>{tr('Row {line}: {message}', { line: item.line, message: tr(item.message, item.vars) })}</li>)}</ul>{csvErrors.length > 8 && <p>{tr('And {n} more row(s).', { n: csvErrors.length - 8 })}</p>}</div>}
          {cloudMode && <p className="form-note" role="note">{tr('Cloud Sync is on. Saved rows appear on this device right away and upload to your MOVO account automatically, now or when you are back online. Existing records are never changed.')}</p>}
          <div className="sheet-actions">
            <button type="button" className="secondary-button" onClick={() => setCsvConfirmAction('discard')} disabled={busy || (!csvRows.length && !csvFileName)}>{tr('Discard records')}</button>
            <button type="button" className="primary-button" onClick={() => setCsvConfirmAction('save')} disabled={busy || !csvRows.length}>{busy ? tr('Saving records…') : tr('Save records')}</button>
          </div>
          {csvConfirmAction && <section className="movo-backup-confirm" role="alertdialog" aria-label={csvConfirmAction === 'save' ? tr('Confirm local CSV import') : tr('Confirm CSV discard')} aria-modal="false">
            <strong>{csvConfirmAction === 'save' ? tr('Save these transactions to this device?') : tr('Discard the uploaded CSV preview?')}</strong>
            <p>{csvConfirmAction === 'save'
              ? (cloudMode
                ? tr('MOVO will save valid non-duplicate transactions on this device, recalculate Home, Wallet and Transactions, and upload them to your MOVO account automatically. Existing records are never changed.')
                : tr('MOVO will add valid non-duplicate transactions to local storage. Home, Wallet and Transactions will recalculate. Cloud records stay unchanged.'))
              : tr('No financial transactions or accounts will be deleted. Only this uploaded preview will be cleared.')}</p>
            <div className="sheet-actions">
              <button type="button" className="secondary-button" disabled={busy} onClick={() => setCsvConfirmAction('')}>{tr('Keep preview')}</button>
              <button type="button" className={csvConfirmAction === 'save' ? 'primary-button' : 'secondary-button'} disabled={busy} onClick={csvConfirmAction === 'save' ? confirmCsvImport : discardCsvPreview}>{csvConfirmAction === 'save' ? tr('Confirm save locally') : tr('Confirm discard')}</button>
            </div>
          </section>}

        </div>
      </Sheet>}
      {sheet?.name === 'deleteAccount' && <Sheet title={sheet.accountDeleted ? tr('Your MOVO account was deleted.') : tr('Delete your account?')} onClose={() => { if (!busy) { setSheet(null); setClearText(''); } }} label={tr('Delete Account')}>
        {!sheet.accountDeleted && <p className="form-hint" lang="en">{legalCore.deleteScope[0]}</p>}
        {sheet.accountDeleted ? <><p className="form-error" role="alert">{error}</p><button type="button" className="secondary-button" onClick={() => setSheet(null)}>{tr('Done')}</button></> : <>
        <p className="form-hint">{tr('Subscriptions are billed and managed by Apple or Google. Cancel in your store account to stop renewal.')}</p>
        <p className="form-hint">{tr('You can request account deletion in MOVO or at movo.nasrinai.com/account-deletion.html. Deleting your MOVO account does not automatically cancel a subscription billed by Apple or Google; cancel it in your store account to stop renewal.')}</p>
        <form className="sheet-form" onSubmit={e => { e.preventDefault(); deleteAccount(); }}>
          <label>{tr('Type DELETE to confirm')}<input aria-label={tr('Type DELETE to confirm')} autoComplete="off" value={clearText} onChange={e => setClearText(e.target.value)} placeholder={tr('DELETE')} /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="sheet-actions"><button type="button" className="secondary-button" disabled={busy} onClick={() => { setSheet(null); setClearText(''); }}>{tr('Cancel')}</button><button type="submit" className="danger-button" disabled={busy || clearText.trim().toUpperCase() !== 'DELETE'}>{busy ? tr('Deleting…') : tr('Delete my account')}</button></div>
        </form>
        </>}
      </Sheet>}
      {sheet?.name === 'clear' && <Sheet title={tr('Clear records')} onClose={() => { setSheet(null); setClearText(''); }} label={tr('Clear records')}>
        <p className="form-note" lang="en">{legalCore.clearScope[0]}</p>
        <form className="sheet-form" onSubmit={e => { e.preventDefault(); clearAll(); }}>
          <p className="form-note">{tr('Export a CSV first if you want a copy. This cannot be undone.')}</p>
          <label>{tr('Type DELETE to confirm')}<input aria-label={tr('Type DELETE to confirm')} autoComplete="off" value={clearText} onChange={e => setClearText(e.target.value)} placeholder={tr('DELETE')} /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="sheet-actions"><button type="button" className="secondary-button" onClick={() => { setSheet(null); setClearText(''); }}>{tr('Cancel')}</button><button type="submit" className="danger-button" disabled={busy || clearText.trim().toUpperCase() !== 'DELETE'}>{busy ? tr('Deleting…') : tr('Clear records')}</button></div>
        </form>
      </Sheet>}

      {accountChoice && <AccountDetailsSheet
        column={listDetail}
        account={accountChoice}
        accounts={accountsView}
        transactions={txs}
        transactionBalances={transactionBalances}
        showBalanceAfterTransaction={prefs.showBalanceAfterTransaction !== false}
        prefs={prefs}
        subscriptions={subscriptions}
        plans={plans}
        cloudMode={cloudMode || deviceCopyAccess}
        toBase={toBase}
        show={show}
        holder={user?.name}
        base={base}
        qrCodeDisplay={accountQrDisplay[accountChoice.id] || ''}
        canEdit={cloudMode || localAccounts.some(account => account.id === accountChoice.id)}
        onClose={() => setSheet(null)}
        onEdit={() => openEditAccount(accountChoice)}
        onArchive={() => archiveAccount(accountChoice)}
        onAddTransaction={() => openForm('expense', accountChoice.id)}
        onOpenTransaction={item => setSheet({ name: 'tx', id: item.id })}
        onOpenAccount={id => { setSelectedCardId(id); setSheet({ name: 'cardDetails', id }); }}
      />}

      {listDetail && !detailTx && !accountChoice && <aside className="detail-column is-empty" aria-label={tr(view === 'Wallet' ? 'Account details' : 'Transaction details')}>
        <AriesMascot state="thinking" size={88} />
        <p>{tr(view === 'Wallet' ? 'Select an account to see its details.' : 'Select a transaction to see its details.')}</p>
      </aside>}
      {detailTx && <Sheet title="" center column={listDetail} onClose={() => setSheet(null)} label={tr('Transaction details')} className="tx-detail-sheet">
        {/* Transaction details (owner, 2026-11-12): a solid, centered pop-up. The name and amount lead, signed by type,
            with its type as a chip; one card holds the rest, including when it was spent and when it was logged. */}
        <div className={`tx-detail-hero type-${detailTx.type}`}>
          <h2 className="tx-detail-name">{detailTx.merchant}</h2>
          <strong className="tx-detail-amount">{detailTx.type === 'expense' ? '−' : detailTx.type === 'income' ? '+' : ''}{shown(show, money(detailTx.origAmount, detailTx.origCurrency))}</strong>
          {detailTx.origCurrency !== base && <small className="fx-note">≈ {shown(show, money(detailTx.amount, base))}</small>}
          <span className="tx-detail-chips"><span className="tx-detail-chip">{tr(detailTx.type[0].toUpperCase() + detailTx.type.slice(1))}</span></span>
        </div>
        <dl className="tx-detail-list">
          <div><dt>{tr('Account')}</dt><dd>{detailTx.accountName}</dd></div>
          <div><dt>{tr('Category')}</dt><dd>{tr(detailTx.category || 'Other')}{detailTx.subcategory ? ` · ${tr(detailTx.subcategory)}` : ''}</dd></div>
          {/* Two times (owner, 2026-11-12): when the money moved, and when the record was logged in MOVO. */}
          <div><dt>{tr(detailTx.type === 'income' ? 'Received' : detailTx.type === 'transfer' ? 'Transferred' : 'Spent')}</dt><dd>{longDate(detailTx.date)}, {timeLabelFull(detailTx.date)}</dd></div>
          {Number.isFinite(Date.parse(detailTx.created_at)) && <div><dt>{tr('Logged')}</dt><dd>{longDate(detailTx.created_at)}, {timeLabelFull(detailTx.created_at)}</dd></div>}
          {detailTx.note && <div className="wide"><dt>{tr('Note')}</dt><dd>{detailTx.note}</dd></div>}
          {refOf(detailTx) && <div><dt>{tr('Reference ID')}</dt><dd className="ref-id">{refOf(detailTx)}</dd></div>}
          {detailTx.payment_reference && <div><dt>{tr('Payment reference')}</dt><dd className="ref-id">{detailTx.payment_reference}</dd></div>}
          {detailTx.receipt_note && <div className="wide"><dt>{tr('Receipt note')}</dt><dd>{detailTx.receipt_note}</dd></div>}
        </dl>
        {prefs.showBalanceAfterTransaction !== false && <TransactionBalanceChange entries={transactionBalances.get(detailTx.id)} show={show} />}
        {detailTx.receipt_path && <button type="button" className="tx-detail-receipt" onClick={async()=>{const popup=window.open('about:blank','_blank');try{if(detailTx.receipt_path.startsWith('localreceipt:')){const file=await getLocalAttachment(detailTx.receipt_path);if(!file)throw new Error('missing');const url=URL.createObjectURL(file);if(popup)popup.location.href=url;else window.location.assign(url);setTimeout(()=>URL.revokeObjectURL(url),60000);return;}const {data,error}=await supabase.storage.from('movo-receipts').createSignedUrl(detailTx.receipt_path,60);if(error)throw error;if(popup)popup.location.href=data.signedUrl;else window.location.assign(data.signedUrl);}catch{popup?.close();notify(tr('Could not open this receipt. Check your connection and sign-in.'));}}}><Icon name="receipt" size={18} /><span>{tr('View receipt')}</span><Icon name="chevron" size={16} /></button>}
        {detailTx.source === 'allocation_event'
          ? detailTx.can_reverse && <div className="sheet-actions tx-detail-actions"><button type="button" className="danger-button" aria-label={tr('Reverse')} onClick={() => removeTransaction(detailTx)}><Icon name="undo" size={16} /> {tr('Reverse')}</button></div>
          : detailTx.source !== 'accounting_event' && <div className="sheet-actions tx-detail-actions"><button type="button" className="secondary-button" onClick={() => openEditTransaction(detailTx)}><Icon name="edit" size={16} /> {tr('Edit')}</button><button type="button" className="danger-button" aria-label={tr('Delete {name}', { name: detailTx.merchant })} onClick={() => removeTransaction(detailTx)}><Icon name="trash" size={16} /> {tr('Delete')}</button></div>}
      </Sheet>}

      {pendingLog && <div className="log-prompt" role="alertdialog" aria-label={tr('Log this payment?')}>
        <span className="log-prompt-icon"><Icon name="card" size={18} /></span>
        <span className="menu-main"><strong>{tr(pendingLog.source)}: {shown(show, money(pendingLog.amount))}</strong><small>{pendingLog.merchant}{pendingLog.trusted ? '' : ` · ${tr('from a link, please confirm')}`}</small></span>
        <button type="button" className="secondary-button" onClick={() => setPendingLog(null)} aria-label={tr('Dismiss payment')}>{tr('Skip')}</button>
        <button type="button" className="primary-button" onClick={reviewPending}>{tr('Log')}</button>
      </div>}
      {sheet?.name==='devices'&&session?.user?.id&&!locked&&<SessionDevices key={preferenceEpoch}
        owner={session.user.id} current={()=>preferenceEpochRef.current===preferenceEpoch&&cloudAuthUserRef.current===session.user.id}
        onRevoked={()=>{if(preferenceEpochRef.current===preferenceEpoch&&sameProviderLogin(session,sessionRef.current))invalidateSession.current?.(session.user.id,authEpoch.current);}} onUpdate={rows=>{if(preferenceEpochRef.current===preferenceEpoch&&sameProviderLogin(session,sessionRef.current))setSessionDevices(rows);}}
        onClose={()=>setSheet(null)} signOutAll={()=>signOutNow('global')}/>}
      {sheet?.name === 'autolog' && can('automation') && <AutoLogSheet showBalance={show} prefs={prefs} setPref={setPref} status={automationStatus} accounts={formAccounts} cloudMode={cloudMode} session={session} notify={notify} onClose={() => setSheet(null)} onResetKey={async () => {
        const oldKey = prefs.autoLogKey;
        const replacement = newKey();
        // Persist the replacement BEFORE revoking the old automation device.
        if (isNativeApp()) {
          try { await saveNativeAutomationKey(replacement, preferenceOwner); }
          catch { notify(tr('Could not save. Please try again.')); return; }
        }
        if (oldKey) {
          try {
            const response = await fetch(apiUrl('/api/log'), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + oldKey },
              body: JSON.stringify({ action: 'revoke' }),
            });
            if (!response.ok) throw new Error('revoke_failed');
          } catch {
            if (isNativeApp()) {
              try { await saveNativeAutomationKey(oldKey, preferenceOwner); }
              catch {
                setAutomationStatus('error');
                notify(tr('Could not register this device'));
                return;
              }
            }
            notify(tr('Could not revoke the old key. No key was changed; try again.'));
            return;
          }
        }
        setPrefs(cur => ({ ...cur, autoLogKey: replacement }));
        setAutomationStatus('registering');
        notify(tr('New device key created. Keep this screen open to register it, then update your Shortcut.'));
      }} />}
      {sheet?.name === 'recentLogs' && <RecentLogsSheet transactionBalances={transactionBalances} showBalanceAfterTransaction={prefs.showBalanceAfterTransaction !== false} logs={txs.filter(t => rawIds.has(t.id) && logStamp(t) > sheet.since)} failed={inbox} accounts={formAccounts} show={show} refDate={refDate} onOpen={openTx} onLog={logInboxItem} onDismiss={dismissInboxItem} onClose={closeRecentLogs} />}
      {searchOpen && !locked && <SearchOverlay txs={txs} show={show} refDate={refDate} opener={searchOpener.current} onOpen={openTx} onClose={() => setSearchOpen(false)} />}
      <LoggedBurst scene={scene} id={burst?.epoch === preferenceEpoch && !locked ? burst?.id : null} label={burst?.label} badge={burst?.badge} onDone={endBurst} />
      {restoredConnection && !!session?.user?.id && !cloudMode && prefs.cloudSyncEnabled !== false && (prefs.autoSyncOnReconnect !== true || autoSyncFailed) && !reconnectDeferred && (
        <ReconnectSyncPrompt busy={busy} count={unsyncedChangeCount(loadOfflineWorkspace(session.user.id))}
          onSync={(always) => { if (always) setPref('autoSyncOnReconnect', true); syncNow(); }}
          onLater={(always) => { if (always) setPref('autoSyncOnReconnect', true); setReconnectDeferred(true); }} />
      )}
      {restoredConnection && !!session?.user?.id && !cloudMode && prefs.cloudSyncEnabled !== false && reconnectDeferred && (
        <div className="movo-sync-restored" role="status" aria-live="polite">
          <span className="movo-sync-restored-icon" aria-hidden="true">↗</span>
          <div className="movo-sync-restored-message">
            <strong>{tr('Your internet connection has been restored')}</strong>
            <span>{tr('Offline records are ready to sync.')}</span>
          </div>
          <button type="button" className="movo-sync-restored-action" onClick={syncNow} disabled={busy}>{tr('Sync local to cloud')}</button>
          <button type="button" className="movo-sync-restored-dismiss" aria-label={tr('Close')} onClick={()=>setRestoredConnection(false)}>×</button>
        </div>
      )}
      {confirmDialog}
      {!locked && !logoutRef.current && (toast || syncInProgress) &&
        <StatusNotice key={toast?.id ?? 'progress'} message={toast?.message} composer={view==='NasrinAI'}
          progress={syncInProgress ? tr('Syncing securely…') : null} />}
    </div>
    {/* Sheets are portaled outside the shell. Keep their coach in the same stacking context. */}
    {touring && authReady && setupDone && !locked && <LiveGuide view={view} sheet={sheet}
      paused={!!guideOpen || welcomePlans || showRecoveryNotice || !!pendingLog || !!confirmDialog || searchOpen || showWebUpdate}
      hasAccounts={cloudMode || formAccounts.length > 0} hasBank={formAccounts.some(a => a.account_type === 'bank')}
      accountType={accountForm.account_type} credit={accountForm.cardKind === 'credit'} transactionType={form.transaction_type}
      canAutomate={automationAvailable && cloudMode} cloud={cloudMode}
      onWatch={setReplayGuide} onClose={closeLiveGuide} />}
    <UpdateSheet updates={updates} clear={clearForUpdates} onHome={view === 'Home'} />
    {showWebUpdate && !guideOpen && !pendingLog && !showRecoveryNotice && (
      <WebUpdateDialog key={webUpdate.revision} update={webUpdate} onDefer={setDeferredWebUpdate} />
    )}
    {showRecoveryNotice && <Sheet center inline className="preference-recovery-sheet" title={tr('Device preferences recovery')} onClose={() => setRecoveryNoticeDismissed(true)}>
      <span className="preference-recovery-art" aria-hidden="true"><i /><i /><i /></span>
      <AriesMascot state="thinking" size={96} className="preference-recovery-aries" />
      <p className="preference-recovery-note">{tr('Older device preferences are saved for recovery and have not been assigned to an account. Contact support for help.')}</p>
      <a href="mailto:support@nasrinai.com">support@nasrinai.com</a>
    </Sheet>}
  </div></ConfirmProvider></PlanProvider></ChristmasBonnetContext.Provider></LensContext.Provider>;
}
export default App;


