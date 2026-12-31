import { Capacitor } from '@capacitor/core';
import { supabase } from './supabaseClient';
import { apiUrl, isNativeApp } from './platform';
import { STORE_OFFER_CHANGED, STORE_PRODUCTS, productsForPlatform } from './storeProducts';
import { createStoreOperationQueue } from './storeOperationQueue';
import { recoverCatalogRead, inspectCatalog, safeBillingDiagnostic, createCheckoutGuard } from './billingCatalog';
import { withTimeout, CLOUD_READ_TIMEOUT_MS } from './networkFailure';

// The store plugin loads on first use (every call goes through ensureConfigured), keeping it out of the startup bundle.
let NativePurchases;
let PURCHASE_TYPE;
let configurationPromise;
const androidQueue = createStoreOperationQueue();
const nativeOperation = task => Capacitor.getPlatform() === 'android' ? androidQueue(task) : Promise.resolve().then(task);
let catalogFlight;
const checkoutGuard = createCheckoutGuard();
function logBilling(code, counts) {
  // Local, fixed schema only; never log raw SDK payloads or credentials.
  console.info('[movo-billing]', safeBillingDiagnostic(Capacitor.getPlatform(), code, counts));
}
function ensureConfigured() {
  if (!configurationPromise) configurationPromise = import('@capgo/native-purchases').then(plugin => {
    ({ NativePurchases, PURCHASE_TYPE } = plugin);
    return nativeOperation(() => NativePurchases.configure({ autoFinishTransactions: false }));
  }).catch(error => { configurationPromise = undefined; throw error; });
  return configurationPromise;
}

async function accountToken(userId) {
  const input = new TextEncoder().encode('movo-store-account:' + userId);
  const digest = await window.crypto.subtle.digest('SHA-256', input);
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('').slice(0, 32).split('');
  hex[12] = '5';
  hex[16] = ((parseInt(hex[16], 16) & 3) | 8).toString(16);
  const value = hex.join('');
  return value.slice(0, 8) + '-' + value.slice(8, 12) + '-' + value.slice(12, 16) + '-' + value.slice(16, 20) + '-' + value.slice(20);
}

async function sessionDetails(session) {
  const active = supabase ? (await supabase.auth.getSession())?.data?.session : session;
  if (session?.user?.id && active?.user?.id !== session.user.id) throw new Error('Your session changed. Please try again.');
  if (!active?.access_token || !active?.user?.id) throw new Error('Sign in to MOVO before purchasing or restoring a subscription.');
  return active;
}

function pendingVerification() {
  return Object.assign(new Error('MOVO could not confirm your purchase. Try Restore purchases in a moment.'), { code: 'verification_unavailable' });
}

async function postPurchase(session, transaction) {
  const active = await sessionDetails(session);
  const platform = Capacitor.getPlatform();
  if (platform !== 'ios' && platform !== 'android') throw new Error('Purchases are available in the iOS and Android apps.');
  const body = platform === 'ios'
    ? { platform: 'apple', jwsRepresentation: transaction?.jwsRepresentation }
    : { platform: 'google', productIdentifier: transaction?.productIdentifier, purchaseToken: transaction?.purchaseToken };
  if (platform === 'ios' && !body.jwsRepresentation) throw new Error('The App Store did not provide a verifiable signed transaction. Try restoring again.');
  if (platform === 'android' && !body.purchaseToken) throw new Error('Google Play did not provide a purchase token. Try restoring again.');

  // An interrupted verification is recoverable with the original receipt. Never
  // initiate a second checkout or finish the transaction on a network error.
  const { response, result } = await withTimeout(fetch(apiUrl('/api/purchases/verify'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + active.access_token },
    body: JSON.stringify(body),
  }).then(async response => ({ response, result: await response.json() })), CLOUD_READ_TIMEOUT_MS)
    .catch(() => { throw pendingVerification(); });
  if (response.status >= 500 || response.status === 429 || result?.error === 'verification_unavailable') throw pendingVerification();
  if (!response.ok) {
    if (['purchase_already_linked', 'purchase_account_mismatch'].includes(result?.error)) {
      throw Object.assign(new Error('This store purchase is already linked to another MOVO account. Sign in to the original account or contact support.'), { code: result.error });
    }
    throw new Error('MOVO could not verify this store purchase. Your purchase has not been unlocked. Please try again or contact support.');
  }
  if (result?.verified !== true || result.error) throw pendingVerification();
  return result;
}

async function finishVerifiedTransaction(transaction, verified) {
  const platform = Capacitor.getPlatform();
  if (platform === 'ios' && transaction.needsFinish === true) {
    if (!transaction.transactionId) throw new Error('The App Store transaction could not be finished. Restore purchases to retry.');
    await NativePurchases.finishTransaction({ transactionId: String(transaction.transactionId) });
  }
  if (platform === 'android' && verified?.acknowledged !== true) {
    throw new Error('Google Play acknowledgement is pending. Restore purchases to retry.');
  }
}

async function verifyAndFinishPurchases(session, purchases, finishedReceipts) {
  // Restore pre-migration StoreKit receipts without offering those IDs at checkout.
  const ids = new Set(STORE_PRODUCTS.map(item => item.productIdentifier));
  if (Capacitor.getPlatform() === 'ios') {
    for (const item of productsForPlatform('ios')) ids.add(item.productIdentifier);
  }
  for (const transaction of purchases || []) {
    if (!ids.has(transaction.productIdentifier)) continue;
    // StoreKit may list the exact same signed transaction in both results.
    // A new JWS for the same ID can carry a revocation and must still be checked.
    const receipt = Capacitor.getPlatform() === 'ios' && transaction.jwsRepresentation;
    if (receipt && finishedReceipts.has(receipt)) continue;
    try {
      const verified = await postPurchase(session, transaction);
      await finishVerifiedTransaction(transaction, verified);
      if (receipt && transaction.needsFinish) finishedReceipts.add(receipt);
    } catch (error) {
      // Play can return receipts for several MOVO owners using the same store account.
      if (Capacitor.getPlatform() !== 'android' || !['purchase_already_linked', 'purchase_account_mismatch'].includes(error?.code)) throw error;
    }
  }
}

async function loadStoreProducts() {
  const platform = Capacitor.getPlatform();
  const configured = productsForPlatform(platform);
  try {
    const { products } = await recoverCatalogRead(async () => {
      await ensureConfigured();
      return nativeOperation(async () => {
        const { isBillingSupported } = await NativePurchases.isBillingSupported();
        if (!isBillingSupported) throw Object.assign(new Error('Store billing is not available on this device.'), { code: 'MB-UNSUPPORTED' });
        return NativePurchases.getProducts({
          productIdentifiers: configured.map(item => item.productIdentifier),
          productType: PURCHASE_TYPE.SUBS,
        });
      });
    });
    const { products: matched, diagnostic } = inspectCatalog(configured, products, platform);
    logBilling(diagnostic.code, diagnostic);
    return matched;
  } catch (error) {
    const code = error?.code === 'MB-UNSUPPORTED' ? 'MB-UNSUPPORTED' : 'MB-READ-FAILED';
    logBilling(code);
    throw Object.assign(new Error('Store products are not available right now.'), { code });
  }
}

export async function getStoreProducts() {
  if (!isNativeApp()) return [];
  // Coalesce catalog requests. A UI timeout cannot release an active native callback.
  if (!catalogFlight) catalogFlight = loadStoreProducts().finally(() => { catalogFlight = undefined; });
  return withTimeout(catalogFlight, CLOUD_READ_TIMEOUT_MS);
}

export async function getStoreEntitlements(session) {
  const active = await sessionDetails(session);
  const response = await fetch(apiUrl('/api/purchases/entitlements'), {
    headers: { Authorization: 'Bearer ' + active.access_token },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error('Could not load your verified subscription status.');
  return result;
}

function offerChanged() {
  const message = Capacitor.getPlatform() === 'android'
    ? 'The selected Google Play offer changed. Refresh prices and try again.'
    : 'The selected App Store offer changed. Refresh prices and try again.';
  return Object.assign(new Error(message), { code: STORE_OFFER_CHANGED });
}

export function purchaseStoreProduct(selection, session) {
  return checkoutGuard(() => purchaseStoreProductOnce(selection, session));
}

async function purchaseStoreProductOnce(selection, session) {
  // Android checkout uses the exact ephemeral offer token from the displayed price.
  const productIdentifier = typeof selection === 'string' ? selection : selection?.productIdentifier;
  if (!isNativeApp()) throw new Error('Please use the MOVO iOS or Android app to subscribe.');
  const platform = Capacitor.getPlatform();
  if (platform !== 'ios' && platform !== 'android') throw new Error('Official native app required for checkout.');
  const provider = platform === 'android' ? 'google' : 'apple';
  const readiness = await withTimeout(fetch(apiUrl('/api/purchases/config?platform=' + provider), { cache: 'no-store' }), CLOUD_READ_TIMEOUT_MS);
  const configuration = await readiness.json().catch(() => ({}));
  if (!readiness.ok || configuration.enabled !== true) throw new Error('Subscriptions are not available yet. Please try again later.');
  await ensureConfigured();
  const active = await sessionDetails(session);
  const product = productsForPlatform(platform).find((item) => item.productIdentifier === productIdentifier);
  if (!product) throw new Error('This subscription is not configured.');
  const selected = selection && typeof selection === 'object' ? selection : null;
  // The offer token is tied to one specific product query. A rejected/stale
  // token must fail closed in the native plugin, never fall back to another price.
  const offerToken = platform === 'android' && selected && typeof selected.offerToken === 'string'
    && selected.offerToken.trim() ? selected.offerToken : null;
  if (platform === 'android' && (!offerToken || selected?.basePlanId !== product.basePlanId)) {
    throw offerChanged();
  }
  // Account eligibility and offer tokens can change while the paywall is open.
  // Never retry a trial as a full-price purchase. Store confirmation remains mandatory.
  if (selected?.freeMonth) {
    const fresh = (await getStoreProducts()).find(row => row.productIdentifier === productIdentifier);
    if (!fresh?.freeMonth || fresh.price !== selected.price || fresh.currencyCode !== selected.currencyCode ||
        fresh.priceString !== selected.priceString || (platform === 'android' &&
          (fresh.offerToken !== offerToken || fresh.offerId !== selected.offerId))) throw offerChanged();
  }
  const appAccountToken = await accountToken(active.user.id);
  const transaction = await nativeOperation(async () => {
    await sessionDetails(active);
    return NativePurchases.purchaseProduct({
      productIdentifier,
      productType: PURCHASE_TYPE.SUBS,
      ...(platform === 'android' ? { planIdentifier: product.basePlanId, offerToken } : {}),
      appAccountToken,
      autoAcknowledgePurchases: false,
    }).catch(error => {
      logBilling('MB-CHECKOUT-FAILED');
      if (platform === 'android' && (error?.code === 'MB-OFFER-CHANGED' || error?.code === STORE_OFFER_CHANGED
        || error?.message === `Offer token not found for product: ${productIdentifier}`
        || error?.message === `No subscription offer details found for product: ${productIdentifier}`)) throw offerChanged();
      throw new Error('Purchase could not be verified.');
    });
  });
  const verified = await postPurchase(active, transaction);
  await finishVerifiedTransaction(transaction, verified);
  return verified;
}

/** Re-check current native entitlements without showing a store restore dialog. */
export async function syncStorePurchases(session) {
  if (!isNativeApp()) return getStoreEntitlements(session);
  await ensureConfigured();
  const active = await sessionDetails(session);
  // Recover purchases interrupted by an app crash before StoreKit finish / Play acknowledgement.
  const { transactions: unfinished } = await nativeOperation(() => NativePurchases.getUnfinishedTransactions());
  const finishedReceipts = new Set();
  await verifyAndFinishPurchases(active, unfinished, finishedReceipts);
  const { purchases } = await nativeOperation(() => NativePurchases.getPurchases({
    productType: PURCHASE_TYPE.SUBS,
    onlyCurrentEntitlements: true,
  }));
  await verifyAndFinishPurchases(active, purchases, finishedReceipts);
  return getStoreEntitlements(active);
}

export async function restoreStorePurchases(session) {
  if (!isNativeApp()) throw new Error('Restore purchases is available in the MOVO iOS and Android apps.');
  const active = await sessionDetails(session);
  if (Capacitor.getPlatform() === 'ios') {
    await ensureConfigured();
    await nativeOperation(() => NativePurchases.restorePurchases());
  }
  // Play restore is a current-purchases query. The plugin's restore hook starts
  // a separate background query that can outlive its returned promise.
  const entitlement = await syncStorePurchases(active);
  const activeCount = (entitlement.entitlements || []).filter((item) =>
    ['active', 'grace_period', 'canceled'].includes(item.status) && Date.parse(item.expiresAt) > Date.now()
  ).length;
  return { restoredCount: activeCount, entitlement };
}

export async function manageStoreSubscriptions() {
  if (!isNativeApp()) throw new Error('Subscription management is available in the MOVO iOS and Android apps.');
  await ensureConfigured();
  return nativeOperation(() => NativePurchases.manageSubscriptions());
}

export function isNativePurchasePlatform() {
  return isNativeApp() && ['ios', 'android'].includes(Capacitor.getPlatform());
}
